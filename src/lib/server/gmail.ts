import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import {
  extractLabels,
  extractMessageRefs,
  extractNextPageToken,
  extractProfile,
  extractSentIds,
  gmailCreateDraft,
  gmailGetMessage,
  gmailGetProfile,
  gmailListLabels,
  gmailListSendAs,
  gmailSearch,
  gmailSendEmail,
  normalizeGmailMessage,
  parseSendAsIdentities,
  queryForDepth,
  type NormalizedGmailMessage,
} from "@/lib/mailpulse/gmail.server";
import {
  audit,
  ensureUser,
  rebuildThreads,
  upsertContactFromEmail,
} from "@/lib/mailpulse/db.server";
import { newId, toIso } from "@/lib/utils";
import type {
  AccountStatus,
  ConnectorUiState,
  SendAsIdentity,
  SyncDepth,
  SyncJob,
} from "@/lib/mailpulse/types";
import { z } from "zod";

const directEmailSchema = z.object({
  to: z.string().trim().toLowerCase().email().max(320),
  subject: z.string().trim().min(1).max(998).refine((value) => !/[\r\n]/.test(value), "Invalid subject."),
  body: z.string().min(1).max(100_000),
  html: z.boolean().optional(),
  mode: z.enum(["send", "draft"]).optional(),
});

const okConnector: ConnectorUiState = { kind: "ok" };

function disconnectedStatus(connector: ConnectorUiState, extra?: Partial<AccountStatus>): AccountStatus {
  return {
    connected: false,
    googleEmail: null,
    displayName: null,
    lastSyncAt: null,
    lastSyncStatus: null,
    lastSyncError: null,
    lastGmailOkAt: null,
    messagesSynced: 0,
    connector,
    ...extra,
  };
}

export const getAccountStatus = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<AccountStatus> => {
    await ensureUser(context.userId);
    const sql = await getSql();
    const rows = await sql<Record<string, unknown>>`
      select * from mp_accounts where user_id = ${context.userId}
    `;
    const row = rows[0];
    const profile = await gmailGetProfile();
    if (!profile.ok) {
      return disconnectedStatus(profile.connector, {
        googleEmail: row?.google_email ? String(row.google_email) : null,
        displayName: row?.display_name ? String(row.display_name) : null,
        lastSyncAt: toIso(row?.last_sync_at),
        lastSyncStatus: row?.last_sync_status ? String(row.last_sync_status) : null,
        lastSyncError: row?.last_sync_error ? String(row.last_sync_error) : null,
        lastGmailOkAt: toIso(row?.last_gmail_ok_at),
        messagesSynced: Number(row?.messages_synced ?? 0),
        connected: Boolean(row?.connected),
      });
    }
    const info = extractProfile(profile.data);
    await sql`
      update mp_accounts
      set google_email = coalesce(${info.email}, google_email),
          display_name = coalesce(${info.displayName}, display_name),
          connected = true,
          connected_at = coalesce(connected_at, now()),
          last_gmail_ok_at = now(),
          last_sync_error = null,
          history_id = coalesce(${info.historyId}, history_id),
          updated_at = now()
      where user_id = ${context.userId}
    `;
    if (info.email) {
      await sql`
        update mp_settings
        set sender_email = coalesce(sender_email, ${info.email}),
            sender_name = coalesce(sender_name, ${info.displayName}),
            updated_at = now()
        where user_id = ${context.userId}
      `;
    }
    const refreshed = await sql<Record<string, unknown>>`
      select * from mp_accounts where user_id = ${context.userId}
    `;
    const r = refreshed[0] ?? row;
    return {
      connected: true,
      googleEmail: r?.google_email ? String(r.google_email) : info.email,
      displayName: r?.display_name ? String(r.display_name) : info.displayName,
      lastSyncAt: toIso(r?.last_sync_at),
      lastSyncStatus: r?.last_sync_status ? String(r.last_sync_status) : null,
      lastSyncError: r?.last_sync_error ? String(r.last_sync_error) : null,
      lastGmailOkAt: toIso(r?.last_gmail_ok_at) ?? new Date().toISOString(),
      messagesSynced: Number(r?.messages_synced ?? 0),
      connector: okConnector,
    };
  });

/**
 * Gmail send-as identities the connected account may send from.
 * Reads the connector where permitted and falls back to the configured
 * sender / connected account address. Never invents identities: when the
 * connector exposes no list, only locally known addresses are offered, so
 * the UI can never claim an identity Gmail did not authorize.
 */
export const listSendAsIdentities = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<{ identities: SendAsIdentity[]; source: "gmail" | "settings" | "none" }> => {
    await ensureUser(context.userId);
    const sql = await getSql();
    const call = await gmailListSendAs();
    if (call.ok) {
      const identities = parseSendAsIdentities(call.data);
      if (identities.length) return { identities, source: "gmail" as const };
    }
    const [settings] = await sql<{ sender_email: string | null; sender_name: string | null }>`
      select sender_email, sender_name from mp_settings where user_id = ${context.userId}
    `;
    const [account] = await sql<{ google_email: string | null; display_name: string | null }>`
      select google_email, display_name from mp_accounts where user_id = ${context.userId}
    `;
    const email = (settings?.sender_email ?? account?.google_email ?? "").trim().toLowerCase();
    if (!email.includes("@")) return { identities: [], source: "none" as const };
    return {
      identities: [
        {
          email,
          displayName: settings?.sender_name ?? account?.display_name ?? null,
          isDefault: true,
        },
      ],
      source: "settings" as const,
    };
  });

async function persistMessage(
  userId: string,
  msg: NormalizedGmailMessage,
  accountEmail: string | null,
) {
  const sql = await getSql();
  const existing = await sql<{ id: string }>`
    select id from mp_email_messages
    where user_id = ${userId} and gmail_message_id = ${msg.gmailMessageId}
  `;
  const toEmails = JSON.stringify(msg.toEmails);
  const ccEmails = JSON.stringify(msg.ccEmails);
  const bccEmails = JSON.stringify(msg.bccEmails);
  const labelIds = JSON.stringify(msg.labelIds);
  if (existing[0]) {
    await sql`
      update mp_email_messages
      set thread_id = ${msg.threadId},
          internal_date = ${msg.internalDate},
          from_email = ${msg.fromEmail},
          from_name = ${msg.fromName},
          to_emails = ${toEmails},
          cc_emails = ${ccEmails},
          bcc_emails = ${bccEmails},
          subject = ${msg.subject},
          snippet = ${msg.snippet},
          body_text = ${msg.bodyText},
          body_html = ${msg.bodyHtml},
          direction = ${msg.direction},
          is_read = ${msg.isRead},
          is_starred = ${msg.isStarred},
          is_important = ${msg.isImportant},
          has_attachments = ${msg.hasAttachments},
          label_ids = ${labelIds},
          size_bytes = ${msg.sizeBytes},
          updated_at = now()
      where id = ${existing[0].id}
    `;
  } else {
    await sql`
      insert into mp_email_messages (
        id, user_id, gmail_message_id, thread_id, internal_date,
        from_email, from_name, to_emails, cc_emails, bcc_emails,
        subject, snippet, body_text, body_html, direction,
        is_read, is_starred, is_important, has_attachments, label_ids, size_bytes
      ) values (
        ${newId()}, ${userId}, ${msg.gmailMessageId}, ${msg.threadId}, ${msg.internalDate},
        ${msg.fromEmail}, ${msg.fromName}, ${toEmails}, ${ccEmails}, ${bccEmails},
        ${msg.subject}, ${msg.snippet}, ${msg.bodyText}, ${msg.bodyHtml}, ${msg.direction},
        ${msg.isRead}, ${msg.isStarred}, ${msg.isImportant}, ${msg.hasAttachments}, ${labelIds}, ${msg.sizeBytes}
      )
    `;
    if (msg.fromEmail && msg.fromEmail !== accountEmail) {
      await upsertContactFromEmail(
        userId,
        msg.fromEmail,
        msg.fromName,
        msg.direction,
        msg.internalDate,
      );
    }
    for (const to of msg.toEmails) {
      if (to && to !== accountEmail) {
        await upsertContactFromEmail(
          userId,
          to,
          null,
          msg.direction === "OUTBOUND" ? "OUTBOUND" : "INBOUND",
          msg.internalDate,
        );
      }
    }
  }
}

async function detectCampaignReplies(userId: string, msg: NormalizedGmailMessage) {
  if (msg.direction !== "INBOUND") return;
  const sql = await getSql();
  await sql`
    update mp_campaign_recipients r
    set status = 'REPLIED',
        reply_detected_at = coalesce(r.reply_detected_at, now()),
        updated_at = now()
    from mp_campaigns c
    where r.campaign_id = c.id
      and c.user_id = ${userId}
      and r.gmail_thread_id = ${msg.threadId}
      and r.status in ('SENT', 'DRAFTED')
      and r.reply_detected_at is null
  `;
  await sql`
    update mp_campaigns c
    set replied_count = (
      select count(*)::int from mp_campaign_recipients r
      where r.campaign_id = c.id and r.status = 'REPLIED'
    ),
    updated_at = now()
    where c.user_id = ${userId}
  `;
}

async function syncPage(
  userId: string,
  accountEmail: string | null,
  query: string,
  maxPages: number,
  maxMessages: number,
): Promise<{ synced: number; error?: ConnectorUiState }> {
  let pageToken: string | undefined;
  let synced = 0;
  const seen = new Set<string>();
  const touchedThreads = new Set<string>();

  for (let page = 0; page < maxPages && synced < maxMessages; page += 1) {
    const listed = await gmailSearch(query, 50, pageToken);
    if (!listed.ok) return { synced, error: listed.connector };
    const refs = extractMessageRefs(listed.data);
    if (refs.length === 0) break;
    for (const ref of refs) {
      if (seen.has(ref.id) || synced >= maxMessages) continue;
      seen.add(ref.id);
      const fetched = await gmailGetMessage(ref.id);
      if (!fetched.ok) {
        if (fetched.connector.kind === "pending" || fetched.connector.kind === "login") {
          return { synced, error: fetched.connector };
        }
        continue;
      }
      const msg = normalizeGmailMessage(fetched.data, accountEmail);
      if (!msg) continue;
      await persistMessage(userId, msg, accountEmail);
      await detectCampaignReplies(userId, msg);
      touchedThreads.add(msg.threadId);
      synced += 1;
    }
    pageToken = extractNextPageToken(listed.data);
    if (!pageToken) break;
  }
  if (touchedThreads.size) {
    await rebuildThreads(userId, [...touchedThreads]);
  }
  return { synced };
}

export const startSync = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { kind?: "full" | "incremental"; depth?: SyncDepth }) => input)
  .handler(async ({ context, data }): Promise<{
    ok: boolean;
    job?: SyncJob;
    connector?: ConnectorUiState;
    messagesSynced: number;
  }> => {
    await ensureUser(context.userId);
    if (data.kind !== undefined && data.kind !== "full" && data.kind !== "incremental") {
      throw new Error("Invalid sync kind.");
    }
    if (data.depth !== undefined && !["30d", "90d", "365d", "all"].includes(data.depth)) {
      throw new Error("Invalid sync depth.");
    }
    const sql = await getSql();
    const kind = data.kind ?? "full";
    const settings = await sql<{ sync_depth: string }>`
      select sync_depth from mp_settings where user_id = ${context.userId}
    `;
    const depth = data.depth ?? (settings[0]?.sync_depth as SyncDepth) ?? "90d";
    if (data.depth) {
      await sql`
        update mp_settings set sync_depth = ${data.depth}, updated_at = now()
        where user_id = ${context.userId}
      `;
    }

    const profile = await gmailGetProfile();
    if (!profile.ok) {
      return { ok: false, connector: profile.connector, messagesSynced: 0 };
    }
    const info = extractProfile(profile.data);
    await sql`
      update mp_accounts
      set google_email = coalesce(${info.email}, google_email),
          display_name = coalesce(${info.displayName}, display_name),
          connected = true,
          connected_at = coalesce(connected_at, now()),
          last_gmail_ok_at = now(),
          last_sync_status = ${"running"},
          last_sync_error = null,
          updated_at = now()
      where user_id = ${context.userId}
    `;

    const jobId = newId();
    await sql`
      insert into mp_sync_jobs (id, user_id, kind, status)
      values (${jobId}, ${context.userId}, ${kind}, ${"running"})
    `;

    const labels = await gmailListLabels();
    if (labels.ok) {
      const parsed = extractLabels(labels.data);
      for (const label of parsed) {
        const existing = await sql<{ id: string }>`
          select id from mp_labels where user_id = ${context.userId} and gmail_label_id = ${label.id}
        `;
        if (existing[0]) {
          await sql`
            update mp_labels
            set name = ${label.name},
                type = ${label.type ?? null},
                messages_total = ${label.messagesTotal ?? null},
                messages_unread = ${label.messagesUnread ?? null}
            where id = ${existing[0].id}
          `;
        } else {
          await sql`
            insert into mp_labels (id, user_id, gmail_label_id, name, type, messages_total, messages_unread)
            values (${newId()}, ${context.userId}, ${label.id}, ${label.name}, ${label.type ?? null}, ${label.messagesTotal ?? null}, ${label.messagesUnread ?? null})
          `;
        }
      }
    }

    const depthQuery = queryForDepth(depth);
    const inboxQuery = ["in:inbox", depthQuery].filter(Boolean).join(" ");
    const sentQuery = ["in:sent", depthQuery].filter(Boolean).join(" ");
    const maxMessages = kind === "incremental" ? 40 : depth === "all" ? 250 : depth === "365d" ? 180 : 120;
    const maxPages = kind === "incremental" ? 2 : 6;

    const inbox = await syncPage(context.userId, info.email, inboxQuery, maxPages, maxMessages);
    const inboxErr = inbox.error;
    if (inboxErr && inboxErr.kind !== "ok" && inboxErr.kind !== "error") {
      await sql`
        update mp_sync_jobs set status = ${"failed"}, error = ${inboxErr.message}, finished_at = now(),
          messages_synced = ${inbox.synced}
        where id = ${jobId}
      `;
      return { ok: false, connector: inboxErr, messagesSynced: inbox.synced };
    }
    const sent = await syncPage(
      context.userId,
      info.email,
      sentQuery,
      maxPages,
      Math.max(20, Math.floor(maxMessages / 2)),
    );
    const total = inbox.synced + sent.synced;

    await rebuildThreads(context.userId);
    await sql`
      update mp_accounts
      set last_sync_at = now(),
          last_sync_status = ${"ok"},
          last_gmail_ok_at = now(),
          messages_synced = messages_synced + ${total},
          updated_at = now()
      where user_id = ${context.userId}
    `;
    await sql`
      update mp_sync_jobs
      set status = ${"ok"}, messages_synced = ${total}, finished_at = now()
      where id = ${jobId}
    `;
    await audit(context.userId, "sync", `${kind} synced ${total} messages`);

    const jobRows = await sql<Record<string, unknown>>`
      select * from mp_sync_jobs where id = ${jobId}
    `;
    const job = jobRows[0];
    return {
      ok: true,
      messagesSynced: total,
      job: {
        id: String(job.id),
        kind: String(job.kind),
        status: String(job.status),
        messagesSynced: Number(job.messages_synced),
        error: job.error ? String(job.error) : null,
        startedAt: toIso(job.started_at) ?? "",
        finishedAt: toIso(job.finished_at),
      },
    };
  });

export const getSyncJobs = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<SyncJob[]> => {
    const sql = await getSql();
    const rows = await sql<Record<string, unknown>>`
      select * from mp_sync_jobs where user_id = ${context.userId}
      order by started_at desc limit 12
    `;
    return rows.map((job) => ({
      id: String(job.id),
      kind: String(job.kind),
      status: String(job.status),
      messagesSynced: Number(job.messages_synced),
      error: job.error ? String(job.error) : null,
      startedAt: toIso(job.started_at) ?? "",
      finishedAt: toIso(job.finished_at),
    }));
  });

export const sendSingleEmail = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const result = directEmailSchema.safeParse(input);
    if (!result.success) throw new Error("Invalid email request.");
    return result.data;
  })
  .handler(async ({ context, data }) => {
    // Validators are passthrough — an unknown mode must not fall through to
    // "send" (fail-open). Only the two real modes reach the Gmail call.
    if (data.mode !== undefined && data.mode !== "send" && data.mode !== "draft") {
      throw new Error("Invalid mode.");
    }
    const send =
      data.mode === "draft"
        ? await gmailCreateDraft(data)
        : await gmailSendEmail(data);
    if (!send.ok) return { ok: false as const, connector: send.connector };
    const ids = extractSentIds(send.data);
    await audit(context.userId, data.mode === "draft" ? "draft" : "send", data.to);
    return { ok: true as const, ...ids };
  });

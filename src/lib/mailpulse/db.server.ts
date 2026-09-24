import { getSql } from "@/lib/db";
import { asBool, asNumber, asString, newId, parseJsonArray, toIso } from "@/lib/utils";
import type {
  AppSettings,
  Campaign,
  CampaignRecipient,
  CampaignStatus,
  Contact,
  ContactList,
  Direction,
  EmailMessage,
  EmailTemplate,
  EmailThread,
  LabelRow,
  RecipientStatus,
  SendMode,
  Signature,
  SyncDepth,
} from "./types";

export async function ensureUser(userId: string, displayName?: string | null) {
  const sql = await getSql();
  await sql`
    insert into mp_settings (user_id)
    values (${userId})
    on conflict (user_id) do nothing
  `;
  await sql`
    insert into mp_accounts (user_id, display_name)
    values (${userId}, ${displayName ?? null})
    on conflict (user_id) do nothing
  `;

  const lists = await sql<{ c: number }>`
    select count(*)::int as c from mp_contact_lists where user_id = ${userId}
  `;
  if ((lists[0]?.c ?? 0) === 0) {
    const defaults = [
      ["Recruiters", "People hiring for roles you care about"],
      ["Companies", "Target companies and hiring teams"],
      ["Clients", "Current and past clients"],
      ["Potential Clients", "Warm outreach pipeline"],
      ["Researchers", "Academic and lab contacts"],
      ["Job Applications", "Roles you have applied to"],
      ["Personal", "Friends and personal network"],
    ];
    for (const [name, description] of defaults) {
      await sql`
        insert into mp_contact_lists (id, user_id, name, description)
        values (${newId()}, ${userId}, ${name}, ${description})
      `;
    }
  }

  const templates = await sql<{ c: number }>`
    select count(*)::int as c from mp_templates where user_id = ${userId}
  `;
  if ((templates[0]?.c ?? 0) === 0) {
    const sender = displayName?.split(" ")[0] || "Mohamed";
    await sql`
      insert into mp_templates (id, user_id, name, subject_template, body_template)
      values (
        ${newId()},
        ${userId},
        ${"Recruiter outreach"},
        ${"Application — AI / Software Engineer at {{company}}"},
        ${`Hello {{first_name}},

I am contacting you regarding opportunities at {{company}}.

{{custom_message}}

Best regards,
${sender}`}
      )
    `;
    await sql`
      insert into mp_templates (id, user_id, name, subject_template, body_template)
      values (
        ${newId()},
        ${userId},
        ${"Role follow-up"},
        ${"Following up — {{position}} at {{company}}"},
        ${`Hello {{first_name}},

I wanted to follow up on my interest in the {{position}} role at {{company}}.

{{custom_message}}

Thank you for your time,
${sender}`}
      )
    `;
    await sql`
      insert into mp_templates (id, user_id, name, subject_template, body_template)
      values (
        ${newId()},
        ${userId},
        ${"Warm introduction"},
        ${"Hello {{first_name}} — quick note"},
        ${`Hello {{first_name}},

{{custom_message}}

Best,
${sender}`}
      )
    `;
  }

  const sigs = await sql<{ c: number }>`
    select count(*)::int as c from mp_signatures where user_id = ${userId}
  `;
  if ((sigs[0]?.c ?? 0) === 0) {
    await sql`
      insert into mp_signatures (id, user_id, name, body, is_default)
      values
        (${newId()}, ${userId}, ${"Professional"}, ${`Best regards,\n${displayName || "Mohamed"}`}, true),
        (${newId()}, ${userId}, ${"Job applications"}, ${`Kind regards,\n${displayName || "Mohamed"}`}, false)
    `;
  }
}

export async function audit(userId: string, action: string, detail?: string) {
  const sql = await getSql();
  await sql`
    insert into mp_audit_logs (id, user_id, action, detail)
    values (${newId()}, ${userId}, ${action}, ${detail ?? null})
  `;
}

type EmailRow = Record<string, unknown>;

export function mapEmail(row: EmailRow): EmailMessage {
  return {
    id: String(row.id),
    gmailMessageId: String(row.gmail_message_id),
    threadId: String(row.thread_id),
    internalDate: toIso(row.internal_date),
    fromEmail: asString(row.from_email),
    fromName: asString(row.from_name),
    toEmails: parseJsonArray(asString(row.to_emails) ?? "[]"),
    ccEmails: parseJsonArray(asString(row.cc_emails) ?? "[]"),
    subject: asString(row.subject),
    snippet: asString(row.snippet),
    bodyText: asString(row.body_text),
    bodyHtml: asString(row.body_html),
    direction: (asString(row.direction) as Direction) || "INBOUND",
    isRead: asBool(row.is_read),
    isStarred: asBool(row.is_starred),
    isImportant: asBool(row.is_important),
    hasAttachments: asBool(row.has_attachments),
    labelIds: parseJsonArray(asString(row.label_ids) ?? "[]"),
  };
}

export function mapThread(row: EmailRow): EmailThread {
  return {
    id: String(row.id),
    gmailThreadId: String(row.gmail_thread_id),
    subject: asString(row.subject),
    participants: parseJsonArray(asString(row.participants) ?? "[]"),
    snippet: asString(row.snippet),
    messageCount: asNumber(row.message_count),
    firstMessageAt: toIso(row.first_message_at),
    lastMessageAt: toIso(row.last_message_at),
    isInbox: asBool(row.is_inbox),
    isRead: asBool(row.is_read),
  };
}

export function mapContact(row: EmailRow): Contact {
  return {
    id: String(row.id),
    email: String(row.email),
    firstName: asString(row.first_name),
    lastName: asString(row.last_name),
    company: asString(row.company),
    position: asString(row.position),
    phone: asString(row.phone),
    linkedinUrl: asString(row.linkedin_url),
    website: asString(row.website),
    notes: asString(row.notes),
    customMessage: asString(row.custom_message),
    source: asString(row.source) ?? "manual",
    lastInteractionAt: toIso(row.last_interaction_at),
    messagesReceived: asNumber(row.messages_received),
    messagesSent: asNumber(row.messages_sent),
  };
}

export function mapList(row: EmailRow): ContactList {
  return {
    id: String(row.id),
    name: String(row.name),
    description: asString(row.description),
    memberCount: asNumber(row.member_count),
    createdAt: toIso(row.created_at) ?? "",
  };
}

export function mapTemplate(row: EmailRow): EmailTemplate {
  return {
    id: String(row.id),
    name: String(row.name),
    subjectTemplate: String(row.subject_template),
    bodyTemplate: String(row.body_template),
    isHtml: asBool(row.is_html),
    signatureId: asString(row.signature_id),
    createdAt: toIso(row.created_at) ?? "",
    updatedAt: toIso(row.updated_at) ?? "",
  };
}

export function mapSignature(row: EmailRow): Signature {
  return {
    id: String(row.id),
    name: String(row.name),
    body: String(row.body),
    isDefault: asBool(row.is_default),
  };
}

export function mapCampaign(row: EmailRow): Campaign {
  return {
    id: String(row.id),
    name: String(row.name),
    templateId: asString(row.template_id),
    listId: asString(row.list_id),
    status: (asString(row.status) as CampaignStatus) ?? "DRAFT",
    sendMode: (asString(row.send_mode) as SendMode) ?? "send",
    fromIdentity: asString(row.from_identity),
    scheduledAt: toIso(row.scheduled_at),
    startedAt: toIso(row.started_at),
    completedAt: toIso(row.completed_at),
    delayMs: asNumber(row.delay_ms),
    maxRecipients: asNumber(row.max_recipients),
    totalRecipients: asNumber(row.total_recipients),
    sentCount: asNumber(row.sent_count),
    failedCount: asNumber(row.failed_count),
    skippedCount: asNumber(row.skipped_count),
    repliedCount: asNumber(row.replied_count),
    lastError: asString(row.last_error),
    createdAt: toIso(row.created_at) ?? "",
    updatedAt: toIso(row.updated_at) ?? "",
  };
}

export function mapRecipient(row: EmailRow): CampaignRecipient {
  return {
    id: String(row.id),
    campaignId: String(row.campaign_id),
    contactId: asString(row.contact_id),
    email: String(row.email),
    firstName: asString(row.first_name),
    lastName: asString(row.last_name),
    company: asString(row.company),
    position: asString(row.position),
    customMessage: asString(row.custom_message),
    personalizedSubject: asString(row.personalized_subject),
    personalizedBody: asString(row.personalized_body),
    gmailMessageId: asString(row.gmail_message_id),
    gmailThreadId: asString(row.gmail_thread_id),
    status: (asString(row.status) as RecipientStatus) ?? "PENDING",
    errorMessage: asString(row.error_message),
    sentAt: toIso(row.sent_at),
    replyDetectedAt: toIso(row.reply_detected_at),
  };
}

export function mapLabel(row: EmailRow): LabelRow {
  return {
    id: String(row.id),
    gmailLabelId: String(row.gmail_label_id),
    name: String(row.name),
    type: asString(row.type),
    messagesTotal: row.messages_total == null ? null : asNumber(row.messages_total),
    messagesUnread: row.messages_unread == null ? null : asNumber(row.messages_unread),
  };
}

export function mapSettings(row: EmailRow): AppSettings {
  return {
    timezone: asString(row.timezone) ?? "Africa/Casablanca",
    sendDelayMs: asNumber(row.send_delay_ms) || 8000,
    maxCampaignSize: asNumber(row.max_campaign_size) || 50,
    retryCount: asNumber(row.retry_count) || 2,
    senderName: asString(row.sender_name),
    senderEmail: asString(row.sender_email),
    autoSync: asBool(row.auto_sync),
    syncIntervalMin: asNumber(row.sync_interval_min) || 15,
    syncDepth: (asString(row.sync_depth) as SyncDepth) ?? "90d",
    theme: asString(row.theme) ?? "dark",
    aiOptIn: asBool(row.ai_opt_in),
  };
}

export async function rebuildThreads(userId: string, threadIds?: string[]) {
  const sql = await getSql();
  const filter = threadIds && threadIds.length
    ? `and thread_id = any($2::text[])`
    : "";
  const params: unknown[] = threadIds && threadIds.length ? [userId, threadIds] : [userId];
  const grouped = await sql.query<{
    thread_id: string;
    subject: string | null;
    snippet: string | null;
    message_count: number;
    first_message_at: string | null;
    last_message_at: string | null;
    is_inbox: boolean;
    is_read: boolean;
    participants: string;
  }>(
    `select
       thread_id,
       (array_agg(subject order by internal_date desc nulls last))[1] as subject,
       (array_agg(snippet order by internal_date desc nulls last))[1] as snippet,
       count(*)::int as message_count,
       min(internal_date) as first_message_at,
       max(internal_date) as last_message_at,
       bool_or(label_ids like '%"INBOX"%') as is_inbox,
       bool_and(is_read) as is_read,
       coalesce(
         json_agg(distinct from_email) filter (where from_email is not null),
         '[]'
       )::text as participants
     from mp_email_messages
     where user_id = $1 ${filter}
     group by thread_id`,
    params,
  );

  for (const row of grouped) {
    const existing = await sql<{ id: string }>`
      select id from mp_email_threads
      where user_id = ${userId} and gmail_thread_id = ${row.thread_id}
    `;
    const participants = row.participants ?? "[]";
    if (existing[0]) {
      await sql`
        update mp_email_threads
        set subject = ${row.subject},
            snippet = ${row.snippet},
            message_count = ${row.message_count},
            first_message_at = ${row.first_message_at},
            last_message_at = ${row.last_message_at},
            is_inbox = ${row.is_inbox},
            is_read = ${row.is_read},
            participants = ${participants},
            updated_at = now()
        where id = ${existing[0].id}
      `;
    } else {
      await sql`
        insert into mp_email_threads (
          id, user_id, gmail_thread_id, subject, snippet, message_count,
          first_message_at, last_message_at, is_inbox, is_read, participants
        ) values (
          ${newId()}, ${userId}, ${row.thread_id}, ${row.subject}, ${row.snippet},
          ${row.message_count}, ${row.first_message_at}, ${row.last_message_at},
          ${row.is_inbox}, ${row.is_read}, ${participants}
        )
      `;
    }
  }
}

export async function upsertContactFromEmail(
  userId: string,
  email: string,
  name: string | null,
  direction: Direction,
  at: string | null,
) {
  if (!email) return;
  const sql = await getSql();
  const parts = (name ?? "").trim().split(/\s+/);
  const first = parts[0] || null;
  const last = parts.length > 1 ? parts.slice(1).join(" ") : null;
  const existing = await sql<{ id: string }>`
    select id from mp_contacts where user_id = ${userId} and email = ${email}
  `;
  if (existing[0]) {
    if (direction === "INBOUND") {
      await sql`
        update mp_contacts
        set messages_received = messages_received + 1,
            last_interaction_at = coalesce(${at}, last_interaction_at),
            first_name = coalesce(first_name, ${first}),
            last_name = coalesce(last_name, ${last}),
            updated_at = now()
        where id = ${existing[0].id}
      `;
    } else {
      await sql`
        update mp_contacts
        set messages_sent = messages_sent + 1,
            last_interaction_at = coalesce(${at}, last_interaction_at),
            updated_at = now()
        where id = ${existing[0].id}
      `;
    }
    return;
  }
  await sql`
    insert into mp_contacts (
      id, user_id, email, first_name, last_name, source,
      last_interaction_at, messages_received, messages_sent
    ) values (
      ${newId()}, ${userId}, ${email}, ${first}, ${last}, ${"gmail"},
      ${at}, ${direction === "INBOUND" ? 1 : 0}, ${direction === "OUTBOUND" ? 1 : 0}
    )
    on conflict (user_id, email) do nothing
  `;
}

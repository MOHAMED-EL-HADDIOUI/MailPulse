import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import {
  audit,
  ensureUser,
  mapCampaign,
  mapRecipient,
  mapSignature,
  mapTemplate,
} from "@/lib/mailpulse/db.server";
import { extractSentIds, gmailCreateDraft, gmailSendEmail } from "@/lib/mailpulse/gmail.server";
import { renderPersonalized } from "@/lib/mailpulse/template";
import { newId } from "@/lib/utils";
import type {
  Campaign,
  CampaignRecipient,
  EmailTemplate,
  Signature,
} from "@/lib/mailpulse/types";
import { z } from "zod";

const idSchema = z.string().trim().min(1).max(200);
const nonEmptyText = (max: number) => z.string().trim().min(1).max(max);
const templateInputSchema = z.object({
  id: idSchema.optional(),
  name: nonEmptyText(200),
  subjectTemplate: nonEmptyText(998),
  bodyTemplate: z.string().min(1).max(100_000),
  isHtml: z.boolean().optional(),
  signatureId: idSchema.nullable().optional(),
});
const idInputSchema = z.object({ id: idSchema });
const signatureInputSchema = z.object({
  id: idSchema.optional(),
  name: nonEmptyText(200),
  body: z.string().min(1).max(100_000),
  isDefault: z.boolean().optional(),
});
const campaignListSchema = z.object({
  q: z.string().trim().max(200).optional(),
  status: z.string().trim().max(40).optional(),
  listId: idSchema.optional(),
  templateId: idSchema.optional(),
  replyStatus: z.enum(["replied", "unreplied", "all"]).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});
const campaignDraftSchema = z.object({
  id: idSchema.optional(),
  name: nonEmptyText(200),
  templateId: idSchema,
  listId: idSchema,
  sendMode: z.enum(["send", "draft"]).optional(),
  delayMs: z.number().finite().min(0).max(3_600_000).optional(),
  maxRecipients: z.number().finite().int().min(0).max(2000).optional(),
  scheduledAt: z.string().datetime().nullable().optional(),
  fromIdentity: z.string().email().nullable().optional(),
});
const controlCampaignSchema = z.object({
  id: idSchema,
  action: z.enum(["send", "draft", "pause", "resume", "cancel", "schedule"]),
  scheduledAt: z.string().datetime().optional(),
});
function parseInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new Error("Invalid request data.");
  return result.data;
}

export const listTemplates = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<EmailTemplate[]> => {
    await ensureUser(context.userId);
    const sql = await getSql();
    const rows = await sql<Record<string, unknown>>`
      select * from mp_templates where user_id = ${context.userId} order by updated_at desc
    `;
    return rows.map(mapTemplate);
  });

export const saveTemplate = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parseInput(templateInputSchema, input))
  .handler(async ({ context, data }): Promise<EmailTemplate> => {
    const sql = await getSql();
    if (data.id) {
      await sql`
        update mp_templates
        set name = ${data.name.trim()},
            subject_template = ${data.subjectTemplate},
            body_template = ${data.bodyTemplate},
            is_html = ${data.isHtml ?? false},
            signature_id = ${data.signatureId ?? null},
            updated_at = now()
        where id = ${data.id} and user_id = ${context.userId}
      `;
      const rows = await sql<Record<string, unknown>>`
        select * from mp_templates where id = ${data.id} and user_id = ${context.userId}
      `;
      return mapTemplate(rows[0]);
    }
    const id = newId();
    await sql`
      insert into mp_templates (id, user_id, name, subject_template, body_template, is_html, signature_id)
      values (${id}, ${context.userId}, ${data.name.trim()}, ${data.subjectTemplate}, ${data.bodyTemplate}, ${data.isHtml ?? false}, ${data.signatureId ?? null})
    `;
    const rows = await sql<Record<string, unknown>>`select * from mp_templates where id = ${id}`;
    return mapTemplate(rows[0]);
  });

export const deleteTemplate = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parseInput(idInputSchema, input))
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await sql`delete from mp_templates where id = ${data.id} and user_id = ${context.userId}`;
    return { ok: true };
  });

export const duplicateTemplate = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parseInput(idInputSchema, input))
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const rows = await sql<Record<string, unknown>>`
      select * from mp_templates where id = ${data.id} and user_id = ${context.userId}
    `;
    if (!rows[0]) throw new Error("Template not found.");
    const src = mapTemplate(rows[0]);
    const copyId = newId();
    await sql`
      insert into mp_templates (id, user_id, name, subject_template, body_template, is_html, signature_id)
      values (
        ${copyId}, ${context.userId}, ${`${src.name} copy`}, ${src.subjectTemplate},
        ${src.bodyTemplate}, ${src.isHtml}, ${src.signatureId}
      )
    `;
    const created = await sql<Record<string, unknown>>`select * from mp_templates where id = ${copyId}`;
    return mapTemplate(created[0]);
  });

export const listSignatures = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<Signature[]> => {
    await ensureUser(context.userId);
    const sql = await getSql();
    const rows = await sql<Record<string, unknown>>`
      select * from mp_signatures where user_id = ${context.userId} order by name
    `;
    return rows.map(mapSignature);
  });

export const saveSignature = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parseInput(signatureInputSchema, input))
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    if (data.isDefault) {
      await sql`update mp_signatures set is_default = false where user_id = ${context.userId}`;
    }
    if (data.id) {
      await sql`
        update mp_signatures
        set name = ${data.name}, body = ${data.body}, is_default = ${data.isDefault ?? false}
        where id = ${data.id} and user_id = ${context.userId}
      `;
      return { ok: true, id: data.id };
    }
    const id = newId();
    await sql`
      insert into mp_signatures (id, user_id, name, body, is_default)
      values (${id}, ${context.userId}, ${data.name}, ${data.body}, ${data.isDefault ?? false})
    `;
    return { ok: true, id };
  });

export const listCampaigns = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parseInput(campaignListSchema, input))
  .handler(async ({ context, data }): Promise<Campaign[]> => {
    await ensureUser(context.userId);
    const sql = await getSql();
    const rows = await sql<Record<string, unknown>>`
      select * from mp_campaigns
      where user_id = ${context.userId}
      order by created_at desc
    `;
    // Validators are passthrough — reject unknown enum-ish values explicitly.
    if (data.replyStatus !== undefined && data.replyStatus !== "replied" && data.replyStatus !== "unreplied" && data.replyStatus !== "all") {
      throw new Error("Invalid reply status.");
    }
    const fromMs = data.from ? Date.parse(data.from) : NaN;
    const toMs = data.to ? Date.parse(data.to) : NaN;
    return rows
      .map(mapCampaign)
      .filter((c) => {
        if (data.status && data.status !== "all" && c.status !== data.status) return false;
        if (data.q && !c.name.toLowerCase().includes(data.q.toLowerCase())) return false;
        if (data.listId && c.listId !== data.listId) return false;
        if (data.templateId && c.templateId !== data.templateId) return false;
        if (data.replyStatus === "replied" && c.repliedCount <= 0) return false;
        if (data.replyStatus === "unreplied" && c.repliedCount > 0) return false;
        if (Number.isFinite(fromMs) && Date.parse(c.createdAt) < (fromMs as number)) return false;
        if (Number.isFinite(toMs) && Date.parse(c.createdAt) > (toMs as number)) return false;
        return true;
      });
  });

export const getCampaign = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parseInput(idInputSchema, input))
  .handler(async ({ context, data }): Promise<{
    campaign: Campaign | null;
    recipients: CampaignRecipient[];
  }> => {
    const sql = await getSql();
    const rows = await sql<Record<string, unknown>>`
      select * from mp_campaigns where id = ${data.id} and user_id = ${context.userId}
    `;
    if (!rows[0]) return { campaign: null, recipients: [] };
    const recips = await sql<Record<string, unknown>>`
      select * from mp_campaign_recipients where campaign_id = ${data.id} order by email
    `;
    return { campaign: mapCampaign(rows[0]), recipients: recips.map(mapRecipient) };
  });

async function knownSendAsEmails(userId: string): Promise<string[]> {
  const sql = await getSql();
  const [settings] = await sql<{ sender_email: string | null }>`
    select sender_email from mp_settings where user_id = ${userId}
  `;
  const [account] = await sql<{ google_email: string | null }>`
    select google_email from mp_accounts where user_id = ${userId}
  `;
  return [settings?.sender_email, account?.google_email]
    .map((v) => (typeof v === "string" ? v.trim().toLowerCase() : ""))
    .filter((v) => v.includes("@"));
}

async function generateRecipients(userId: string, campaignId: string, templateId: string, listId: string) {
  const sql = await getSql();
  // Ownership guard: every statement below keys off campaignId alone, so prove
  // the campaign belongs to the caller before touching any of its rows.
  const owned = await sql<{ id: string }>`
    select id from mp_campaigns where id = ${campaignId} and user_id = ${userId}
  `;
  if (!owned[0]) throw new Error("Campaign not found.");
  const [settings] = await sql<{ sender_name: string | null }>`
    select sender_name from mp_settings where user_id = ${userId}
  `;
  const templates = await sql<Record<string, unknown>>`
    select * from mp_templates where id = ${templateId} and user_id = ${userId}
  `;
  if (!templates[0]) throw new Error("Template not found.");
  const template = mapTemplate(templates[0]);
  const members = await sql<Record<string, unknown>>`
    select c.* from mp_contacts c
    join mp_contact_list_members m on m.contact_id = c.id
    where m.list_id = ${listId} and c.user_id = ${userId}
  `;
  await sql`delete from mp_campaign_recipients where campaign_id = ${campaignId}`;
  let skipped = 0;
  const seen = new Set<string>();
  for (const row of members) {
    const contact = {
      id: String(row.id),
      email: String(row.email).toLowerCase(),
      firstName: row.first_name ? String(row.first_name) : null,
      lastName: row.last_name ? String(row.last_name) : null,
      company: row.company ? String(row.company) : null,
      position: row.position ? String(row.position) : null,
      customMessage: row.custom_message ? String(row.custom_message) : null,
    };
    if (seen.has(contact.email)) {
      skipped += 1;
      continue;
    }
    seen.add(contact.email);
    const rendered = renderPersonalized({
      subject: template.subjectTemplate,
      body: template.bodyTemplate,
      vars: {
        first_name: contact.firstName,
        last_name: contact.lastName,
        company: contact.company,
        position: contact.position,
        email: contact.email,
        custom_message: contact.customMessage,
        sender_name: settings?.sender_name,
      },
    });
    const status = rendered.missing.length ? "SKIPPED" : "PENDING";
    await sql`
      insert into mp_campaign_recipients (
        id, campaign_id, contact_id, email, first_name, last_name, company, position,
        custom_message, personalized_subject, personalized_body, status, error_message
      ) values (
        ${newId()}, ${campaignId}, ${contact.id}, ${contact.email}, ${contact.firstName},
        ${contact.lastName}, ${contact.company}, ${contact.position}, ${contact.customMessage},
        ${rendered.subject}, ${rendered.body}, ${status},
        ${rendered.missing.length ? `Missing ${rendered.missing.join(", ")}` : null}
      )
    `;
    if (status === "SKIPPED") skipped += 1;
  }
  const [counts] = await sql<{ total: number; skipped: number }>`
    select count(*)::int as total,
           count(*) filter (where status = 'SKIPPED')::int as skipped
    from mp_campaign_recipients where campaign_id = ${campaignId}
  `;
  await sql`
    update mp_campaigns
    set total_recipients = ${counts?.total ?? 0},
        skipped_count = ${counts?.skipped ?? skipped},
        sent_count = 0,
        failed_count = 0,
        replied_count = 0,
        updated_at = now()
    where id = ${campaignId}
  `;
}

export const saveCampaign = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parseInput(campaignDraftSchema, input))
  .handler(async ({ context, data }): Promise<Campaign> => {
    const sql = await getSql();
    const [settings] = await sql<{ send_delay_ms: number; max_campaign_size: number }>`
      select send_delay_ms, max_campaign_size from mp_settings where user_id = ${context.userId}
    `;
    // Validators are passthrough — coerce numerics. A non-number maxRecipients
    // (NaN) would sail past the `sentSoFar >= max` completion cap and send
    // unbounded, so fall back to safe defaults on anything non-finite.
    const rawDelay = Number(data.delayMs ?? settings?.send_delay_ms ?? 8000);
    const delay = Number.isFinite(rawDelay) ? Math.max(0, Math.min(3_600_000, rawDelay)) : 8000;
    const rawMax = Number(data.maxRecipients ?? settings?.max_campaign_size ?? 50);
    const max = Number.isFinite(rawMax) ? Math.max(0, Math.min(2000, Math.floor(rawMax))) : 50;
    // Never claim an identity Gmail did not authorize: a From value must be
    // one of the locally known sender addresses (settings sender or connected
    // account). Connector-reported aliases are passed through the same field
    // by the client, so any other value is rejected.
    const fromRaw = typeof data.fromIdentity === "string" ? data.fromIdentity.trim().toLowerCase() : "";
    let fromIdentity: string | null = null;
    if (fromRaw) {
      const known = await knownSendAsEmails(context.userId);
      if (!known.includes(fromRaw)) throw new Error("Unknown sender identity.");
      fromIdentity = fromRaw;
    }
    let id = data.id;
    if (id) {
      const owned = await sql<{ id: string }>`
        select id from mp_campaigns where id = ${id} and user_id = ${context.userId}
      `;
      if (!owned[0]) throw new Error("Campaign not found.");
      await sql`
        update mp_campaigns
        set name = ${data.name.trim()},
            template_id = ${data.templateId},
            list_id = ${data.listId},
            send_mode = ${data.sendMode ?? "send"},
            delay_ms = ${delay},
            max_recipients = ${max},
            scheduled_at = ${data.scheduledAt ?? null},
            from_identity = coalesce(${fromIdentity}, from_identity),
            updated_at = now()
        where id = ${id} and user_id = ${context.userId}
      `;
    } else {
      id = newId();
      await sql`
        insert into mp_campaigns (
          id, user_id, name, template_id, list_id, status, send_mode, delay_ms, max_recipients, scheduled_at, from_identity
        ) values (
          ${id}, ${context.userId}, ${data.name.trim()}, ${data.templateId}, ${data.listId},
          ${"DRAFT"}, ${data.sendMode ?? "send"}, ${delay}, ${max}, ${data.scheduledAt ?? null}, ${fromIdentity}
        )
      `;
    }
    await generateRecipients(context.userId, id, data.templateId, data.listId);
    const rows = await sql<Record<string, unknown>>`
      select * from mp_campaigns where id = ${id} and user_id = ${context.userId}
    `;
    return mapCampaign(rows[0]);
  });

export const dryRunCampaign = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parseInput(idInputSchema, input))
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const rows = await sql<Record<string, unknown>>`
      select * from mp_campaigns where id = ${data.id} and user_id = ${context.userId}
    `;
    if (!rows[0]) throw new Error("Campaign not found.");
    const recips = await sql<Record<string, unknown>>`
      select * from mp_campaign_recipients where campaign_id = ${data.id}
    `;
    const mapped = recips.map(mapRecipient);
    await audit(context.userId, "dry_run", data.id);
    return {
      total: mapped.length,
      valid: mapped.filter((r) => r.status === "PENDING").length,
      skipped: mapped.filter((r) => r.status === "SKIPPED").length,
      invalid: mapped.filter((r) => r.status === "FAILED").length,
      recipients: mapped,
    };
  });

export const controlCampaign = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parseInput(controlCampaignSchema, input))
  .handler(async ({ context, data }): Promise<Campaign> => {
    const sql = await getSql();
    const rows = await sql<Record<string, unknown>>`
      select * from mp_campaigns where id = ${data.id} and user_id = ${context.userId}
    `;
    if (!rows[0]) throw new Error("Campaign not found.");
    // The validator is a passthrough (no schema lib) — reject anything outside
    // the union explicitly. The old `else` branch treated EVERY unknown action
    // as "send", so a crafted request could start sending.
    if (
      data.action !== "pause" &&
      data.action !== "cancel" &&
      data.action !== "resume" &&
      data.action !== "schedule" &&
      data.action !== "send" &&
      data.action !== "draft"
    ) {
      throw new Error("Invalid action.");
    }
    if (data.action === "pause") {
      await sql`update mp_campaigns set status = ${"PAUSED"}, updated_at = now() where id = ${data.id}`;
    } else if (data.action === "cancel") {
      await sql`update mp_campaigns set status = ${"CANCELLED"}, completed_at = now(), updated_at = now() where id = ${data.id}`;
      await sql`
        update mp_campaign_recipients set status = ${"SKIPPED"}, error_message = ${"Cancelled"}
        where campaign_id = ${data.id} and status = 'PENDING'
      `;
    } else if (data.action === "resume") {
      await sql`update mp_campaigns set status = ${"RUNNING"}, updated_at = now() where id = ${data.id}`;
    } else if (data.action === "schedule") {
      await sql`
        update mp_campaigns
        set status = ${"SCHEDULED"}, scheduled_at = ${data.scheduledAt ?? null}, updated_at = now()
        where id = ${data.id}
      `;
    } else {
      // Only "send" | "draft" reach here — anything else threw above.
      const mode = data.action === "draft" ? "draft" : "send";
      await sql`
        update mp_campaigns
        set status = ${"RUNNING"}, send_mode = ${mode}, started_at = coalesce(started_at, now()), updated_at = now()
        where id = ${data.id}
      `;
    }
    await audit(context.userId, `campaign_${data.action}`, data.id);
    const next = await sql<Record<string, unknown>>`select * from mp_campaigns where id = ${data.id}`;
    return mapCampaign(next[0] ?? rows[0]);
  });

export const tickCampaign = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => parseInput(idInputSchema, input))
  .handler(async ({ context, data }): Promise<{
    campaign: Campaign;
    processed: number;
    done: boolean;
  }> => {
    const sql = await getSql();
    const rows = await sql<Record<string, unknown>>`
      select * from mp_campaigns where id = ${data.id} and user_id = ${context.userId}
    `;
    if (!rows[0]) throw new Error("Campaign not found.");
    let campaign = mapCampaign(rows[0]);
    if (campaign.status === "SCHEDULED" && campaign.scheduledAt) {
      if (new Date(campaign.scheduledAt).getTime() <= Date.now()) {
        await sql`update mp_campaigns set status = ${"RUNNING"}, started_at = coalesce(started_at, now()) where id = ${data.id}`;
        campaign = { ...campaign, status: "RUNNING" };
      }
    }
    if (campaign.status !== "RUNNING") {
      return { campaign, processed: 0, done: campaign.status === "COMPLETED" };
    }

    // Check the cap and send-rate gate before claiming a recipient. Claiming first
    // would leave a recipient stuck in PROCESSING whenever the tick is throttled.
    const sentSoFar = campaign.sentCount;
    if (sentSoFar >= campaign.maxRecipients) {
      await sql`
        update mp_campaigns set status = ${"COMPLETED"}, completed_at = now(), last_error = ${"Reached maximum campaign size"}, updated_at = now()
        where id = ${data.id}
      `;
      const next = await sql<Record<string, unknown>>`select * from mp_campaigns where id = ${data.id}`;
      return { campaign: mapCampaign(next[0]), processed: 0, done: true };
    }

    // Server-side send-rate gate: the UI paces itself, but a tight loop of
    // direct tick calls must not bypass the delay (Gmail quota / account ban).
    // Floor of 1s so a stored delayMs of 0 can't become a tight send loop.
    const minDelayMs = Math.max(1000, campaign.delayMs || 0);
    const [lastSent] = await sql<{ last: string | null }>`
      select max(sent_at) as last from mp_campaign_recipients where campaign_id = ${data.id}
    `;
    if (lastSent?.last && Date.now() - new Date(lastSent.last).getTime() < minDelayMs) {
      return { campaign, processed: 0, done: false };
    }

    const pending = await sql<Record<string, unknown>>`
      update mp_campaign_recipients
      set status = 'PROCESSING', updated_at = now()
      where id = (
        select id from mp_campaign_recipients
        where campaign_id = ${data.id} and status = 'PENDING'
        order by email
        limit 1
        for update skip locked
      )
      returning *
    `;
    if (!pending[0]) {
      await sql`
        update mp_campaigns
        set status = ${"COMPLETED"}, completed_at = now(), updated_at = now()
        where id = ${data.id}
      `;
      const next = await sql<Record<string, unknown>>`select * from mp_campaigns where id = ${data.id}`;
      return { campaign: mapCampaign(next[0]), processed: 0, done: true };
    }

    const recip = mapRecipient(pending[0]);
    const payload = {
      to: recip.email,
      subject: recip.personalizedSubject || "",
      body: recip.personalizedBody || "",
      from: campaign.fromIdentity,
    };
    const result =
      campaign.sendMode === "draft"
        ? await gmailCreateDraft(payload)
        : await gmailSendEmail(payload);

    if (!result.ok) {
      const errMsg =
        result.connector.kind === "ok" ? "Gmail request failed" : result.connector.message;
      const pause =
        result.connector.kind === "error" &&
        (result.connector.message.toLowerCase().includes("rate") ||
          result.connector.detail?.toLowerCase().includes("429") ||
          result.connector.detail?.toLowerCase().includes("quota"));
      await sql`
        update mp_campaign_recipients
        set status = ${"FAILED"}, error_message = ${errMsg}, updated_at = now()
        where id = ${recip.id}
      `;
      await sql`
        update mp_campaigns
        set failed_count = failed_count + 1,
            last_error = ${errMsg},
            status = ${pause ? "PAUSED" : "RUNNING"},
            updated_at = now()
        where id = ${data.id}
      `;
      const next = await sql<Record<string, unknown>>`select * from mp_campaigns where id = ${data.id}`;
      return { campaign: mapCampaign(next[0]), processed: 1, done: false };
    }

    const ids = extractSentIds(result.data);
    const status = campaign.sendMode === "draft" ? "DRAFTED" : "SENT";
    await sql`
      update mp_campaign_recipients
      set status = ${status},
          gmail_message_id = ${ids.messageId ?? null},
          gmail_thread_id = ${ids.threadId ?? null},
          sent_at = now(),
          updated_at = now()
      where id = ${recip.id}
    `;
    await sql`
      update mp_campaigns
      set sent_count = sent_count + 1, updated_at = now()
      where id = ${data.id}
    `;
    const next = await sql<Record<string, unknown>>`select * from mp_campaigns where id = ${data.id}`;
    return { campaign: mapCampaign(next[0]), processed: 1, done: false };
  });

import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { mapEmail, mapThread } from "@/lib/mailpulse/db.server";
import { sanitizeEmailHtml } from "@/lib/mailpulse/sanitize";
import type { Direction, EmailMessage, EmailThread } from "@/lib/mailpulse/types";

export type EmailSearchInput = {
  q?: string;
  direction?: Direction | "all";
  isUnread?: boolean;
  isStarred?: boolean;
  hasAttachment?: boolean;
  label?: string;
  from?: string;
  to?: string;
  after?: string;
  before?: string;
  threadId?: string;
  page?: number;
  pageSize?: number;
};

export const searchEmails = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: EmailSearchInput) => input)
  .handler(async ({ context, data }): Promise<{
    items: EmailMessage[];
    total: number;
    page: number;
    pageSize: number;
  }> => {
    const sql = await getSql();
    // Validators are passthrough — coerce pagination to finite numbers so a
    // crafted page/pageSize can't produce `limit NaN` SQL errors (fail-safe,
    // but noisy) or unbounded scans.
    const rawPage = Number(data.page ?? 0);
    const rawSize = Number(data.pageSize ?? 25);
    const page = Number.isFinite(rawPage) ? Math.max(0, Math.min(1000, Math.floor(rawPage))) : 0;
    const pageSize = Number.isFinite(rawSize)
      ? Math.min(50, Math.max(10, Math.floor(rawSize)))
      : 25;
    const offset = page * pageSize;
    const clauses: string[] = ["user_id = $1"];
    const params: unknown[] = [context.userId];
    const add = (sqlPart: string, value: unknown) => {
      params.push(value);
      clauses.push(sqlPart.replace("?", `$${params.length}`));
    };

    if (data.direction && data.direction !== "all") add("direction = ?", data.direction);
    if (data.isUnread) clauses.push("is_read = false");
    if (data.isStarred) clauses.push("is_starred = true");
    if (data.hasAttachment) clauses.push("has_attachments = true");
    if (data.from) add("from_email ilike ?", `%${data.from}%`);
    if (data.to) add("to_emails ilike ?", `%${data.to}%`);
    if (data.label) add("label_ids ilike ?", `%"${data.label}"%`);
    if (data.threadId) add("thread_id = ?", data.threadId);
    if (data.after) add("internal_date >= ?", data.after);
    if (data.before) add("internal_date <= ?", data.before);
    if (data.q) {
      const like = `%${data.q}%`;
      params.push(like, like, like, like, like);
      const n = params.length;
      clauses.push(
        `(subject ilike $${n - 4} or snippet ilike $${n - 3} or from_email ilike $${n - 2} or from_name ilike $${n - 1} or body_text ilike $${n})`,
      );
    }

    const where = clauses.join(" and ");
    const countRows = await sql.query<{ c: number }>(
      `select count(*)::int as c from mp_email_messages where ${where}`,
      params,
    );
    const items = await sql.query<Record<string, unknown>>(
      `select id, user_id, gmail_message_id, thread_id, internal_date, from_email, from_name,
              to_emails, cc_emails, subject, snippet, direction, is_read, is_starred,
              is_important, has_attachments, label_ids, null as body_text, null as body_html
       from mp_email_messages
       where ${where}
       order by internal_date desc nulls last
       limit ${pageSize} offset ${offset}`,
      params,
    );
    return {
      items: items.map(mapEmail),
      total: countRows[0]?.c ?? 0,
      page,
      pageSize,
    };
  });

export const getEmail = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id: string }) => input)
  .handler(async ({ context, data }): Promise<EmailMessage | null> => {
    const sql = await getSql();
    const rows = await sql<Record<string, unknown>>`
      select * from mp_email_messages where user_id = ${context.userId} and id = ${data.id}
    `;
    if (!rows[0]) return null;
    const mapped = mapEmail(rows[0]);
    return {
      ...mapped,
      bodyHtml: mapped.bodyHtml ? sanitizeEmailHtml(mapped.bodyHtml) : null,
    };
  });

export const listThreads = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { q?: string; page?: number }) => input)
  .handler(async ({ context, data }): Promise<{ items: EmailThread[]; total: number }> => {
    const sql = await getSql();
    const rawPage = Number(data.page ?? 0);
    const page = Number.isFinite(rawPage) ? Math.max(0, Math.min(1000, Math.floor(rawPage))) : 0;
    const q = data.q?.trim();
    if (q) {
      const like = `%${q}%`;
      const rows = await sql<Record<string, unknown>>`
        select * from mp_email_threads
        where user_id = ${context.userId}
          and (subject ilike ${like} or snippet ilike ${like} or participants ilike ${like})
        order by last_message_at desc nulls last
        limit 40 offset ${page * 40}
      `;
      const [count] = await sql<{ c: number }>`
        select count(*)::int as c from mp_email_threads
        where user_id = ${context.userId}
          and (subject ilike ${like} or snippet ilike ${like} or participants ilike ${like})
      `;
      return { items: rows.map(mapThread), total: count?.c ?? 0 };
    }
    const rows = await sql<Record<string, unknown>>`
      select * from mp_email_threads
      where user_id = ${context.userId}
      order by last_message_at desc nulls last
      limit 40 offset ${page * 40}
    `;
    const [count] = await sql<{ c: number }>`
      select count(*)::int as c from mp_email_threads where user_id = ${context.userId}
    `;
    return { items: rows.map(mapThread), total: count?.c ?? 0 };
  });

export const getThread = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id: string }) => input)
  .handler(async ({ context, data }): Promise<{
    thread: EmailThread | null;
    messages: EmailMessage[];
  }> => {
    const sql = await getSql();
    const threads = await sql<Record<string, unknown>>`
      select * from mp_email_threads
      where user_id = ${context.userId} and (id = ${data.id} or gmail_thread_id = ${data.id})
    `;
    const thread = threads[0] ? mapThread(threads[0]) : null;
    if (!thread) return { thread: null, messages: [] };
    const messages = await sql<Record<string, unknown>>`
      select * from mp_email_messages
      where user_id = ${context.userId} and thread_id = ${thread.gmailThreadId}
      order by internal_date asc nulls last
    `;
    return {
      thread,
      messages: messages.map((row) => {
        const mapped = mapEmail(row);
        return {
          ...mapped,
          bodyHtml: mapped.bodyHtml ? sanitizeEmailHtml(mapped.bodyHtml) : null,
        };
      }),
    };
  });

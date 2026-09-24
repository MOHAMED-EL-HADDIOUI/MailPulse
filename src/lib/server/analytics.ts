import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { asNumber } from "@/lib/utils";
import type {
  ActivityPoint,
  DashboardSummary,
  HourPoint,
  Insight,
  NamedCount,
  ResponseStats,
  WeekdayPoint,
} from "@/lib/mailpulse/types";

export const getDashboardSummary = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<DashboardSummary> => {
    const sql = await getSql();
    const [totals] = await sql<{
      total: number;
      received: number;
      sent: number;
      unread: number;
      starred: number;
      inbox: number;
      sent_today: number;
      sent_week: number;
      sent_month: number;
      recv_today: number;
      recv_week: number;
      recv_month: number;
      unique_senders: number;
      unique_recipients: number;
    }>`
      select
        count(*)::int as total,
        count(*) filter (where direction = 'INBOUND')::int as received,
        count(*) filter (where direction = 'OUTBOUND')::int as sent,
        count(*) filter (where is_read = false)::int as unread,
        count(*) filter (where is_starred = true)::int as starred,
        count(*) filter (where label_ids like '%"INBOX"%')::int as inbox,
        count(*) filter (where direction = 'OUTBOUND' and internal_date >= date_trunc('day', now()))::int as sent_today,
        count(*) filter (where direction = 'OUTBOUND' and internal_date >= now() - interval '7 days')::int as sent_week,
        count(*) filter (where direction = 'OUTBOUND' and internal_date >= now() - interval '30 days')::int as sent_month,
        count(*) filter (where direction = 'INBOUND' and internal_date >= date_trunc('day', now()))::int as recv_today,
        count(*) filter (where direction = 'INBOUND' and internal_date >= now() - interval '7 days')::int as recv_week,
        count(*) filter (where direction = 'INBOUND' and internal_date >= now() - interval '30 days')::int as recv_month,
        count(distinct from_email) filter (where direction = 'INBOUND')::int as unique_senders,
        count(distinct from_email) filter (where direction = 'OUTBOUND')::int as unique_recipients
      from mp_email_messages
      where user_id = ${context.userId}
    `;
    const [threads] = await sql<{ c: number; avg: number }>`
      select count(*)::int as c,
        coalesce(avg(message_count), 0)::float as avg
      from mp_email_threads where user_id = ${context.userId}
    `;
    const [contacts] = await sql<{ c: number }>`
      select count(*)::int as c from mp_contacts where user_id = ${context.userId}
    `;
    const received = totals?.received ?? 0;
    return {
      totalEmails: totals?.total ?? 0,
      received,
      sent: totals?.sent ?? 0,
      unread: totals?.unread ?? 0,
      threads: threads?.c ?? 0,
      contacts: contacts?.c ?? 0,
      starred: totals?.starred ?? 0,
      inbox: totals?.inbox ?? 0,
      sentToday: totals?.sent_today ?? 0,
      sentWeek: totals?.sent_week ?? 0,
      sentMonth: totals?.sent_month ?? 0,
      receivedToday: totals?.recv_today ?? 0,
      receivedWeek: totals?.recv_week ?? 0,
      receivedMonth: totals?.recv_month ?? 0,
      avgReceivedPerDay: Math.round(((totals?.recv_month ?? 0) / 30) * 10) / 10,
      uniqueSenders: totals?.unique_senders ?? 0,
      uniqueRecipients: totals?.unique_recipients ?? 0,
      avgMessagesPerThread: Math.round((threads?.avg ?? 0) * 10) / 10,
    };
  });

export const getActivity = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { days?: number }) => ({ days: input.days ?? 30 }))
  .handler(async ({ context, data }): Promise<ActivityPoint[]> => {
    const sql = await getSql();
    const rawDays = Number(data.days ?? 30);
    const days = Number.isFinite(rawDays) ? Math.min(366, Math.max(7, Math.floor(rawDays))) : 30;
    const rows = await sql<{ day: string; received: number; sent: number }>`
      select
        to_char(date_trunc('day', internal_date), 'YYYY-MM-DD') as day,
        count(*) filter (where direction = 'INBOUND')::int as received,
        count(*) filter (where direction = 'OUTBOUND')::int as sent
      from mp_email_messages
      where user_id = ${context.userId}
        and internal_date >= now() - (${days} || ' days')::interval
      group by 1
      order by 1
    `;
    return rows.map((r) => ({
      date: r.day,
      received: asNumber(r.received),
      sent: asNumber(r.sent),
      total: asNumber(r.received) + asNumber(r.sent),
    }));
  });

export const getTopPeople = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { direction: "INBOUND" | "OUTBOUND"; limit?: number }) => input)
  .handler(async ({ context, data }): Promise<NamedCount[]> => {
    const sql = await getSql();
    const rawLimit = Number(data.limit ?? 8);
    const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, Math.floor(rawLimit))) : 8;
    if (data.direction === "INBOUND") {
      const rows = await sql<{ email: string; name: string | null; c: number }>`
        select from_email as email,
               (array_agg(from_name) filter (where from_name is not null))[1] as name,
               count(*)::int as c
        from mp_email_messages
        where user_id = ${context.userId} and direction = 'INBOUND' and from_email is not null
        group by from_email
        order by c desc
        limit ${limit}
      `;
      return rows.map((r) => ({
        email: r.email,
        name: r.name || r.email,
        count: asNumber(r.c),
      }));
    }
    const rows = await sql<{ to_emails: string }>`
      select to_emails from mp_email_messages
      where user_id = ${context.userId} and direction = 'OUTBOUND'
    `;
    const counts = new Map<string, number>();
    for (const row of rows) {
      let emails: string[] = [];
      try {
        const parsed: unknown = JSON.parse(row.to_emails || "[]");
        emails = Array.isArray(parsed) ? parsed.filter((e): e is string => typeof e === "string") : [];
      } catch {
        emails = [];
      }
      for (const email of emails) {
        const key = email.toLowerCase();
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([email, count]) => ({ email, name: email, count }));
  });

export const getLabelDistribution = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<NamedCount[]> => {
    const sql = await getSql();
    const rows = await sql<{ name: string; messages_total: number | null; messages_unread: number | null }>`
      select name, messages_total, messages_unread
      from mp_labels
      where user_id = ${context.userId}
        and type = 'user'
      order by coalesce(messages_total, 0) desc
      limit 10
    `;
    if (rows.length) {
      return rows.map((r) => ({
        name: r.name,
        count: asNumber(r.messages_total),
      }));
    }
    const fallback = await sql<{ name: string; c: number }>`
      select
        case
          when label_ids like '%"INBOX"%' then 'Inbox'
          when label_ids like '%"SENT"%' then 'Sent'
          when label_ids like '%"IMPORTANT"%' then 'Important'
          when label_ids like '%"STARRED"%' then 'Starred'
          else 'Other'
        end as name,
        count(*)::int as c
      from mp_email_messages
      where user_id = ${context.userId}
      group by 1
      order by c desc
    `;
    return fallback.map((r) => ({ name: r.name, count: asNumber(r.c) }));
  });

export const getWeekdayHour = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<{ weekdays: WeekdayPoint[]; hours: HourPoint[] }> => {
    const sql = await getSql();
    const weekdays = await sql<{ weekday: string; c: number }>`
      select to_char(internal_date, 'Dy') as weekday, count(*)::int as c
      from mp_email_messages
      where user_id = ${context.userId} and internal_date is not null
      group by 1, extract(dow from internal_date)
      order by extract(dow from internal_date)
    `;
    const hours = await sql<{ hour: number; c: number }>`
      select extract(hour from internal_date)::int as hour, count(*)::int as c
      from mp_email_messages
      where user_id = ${context.userId} and internal_date is not null
      group by 1
      order by 1
    `;
    return {
      weekdays: weekdays.map((r) => ({ weekday: r.weekday, count: asNumber(r.c) })),
      hours: hours.map((r) => ({ hour: asNumber(r.hour), count: asNumber(r.c) })),
    };
  });

export const getResponseStats = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<ResponseStats> => {
    const sql = await getSql();
    const [row] = await sql<{
      outbound: number;
      with_reply: number;
      avg_hours: number | null;
    }>`
      select
        count(*) filter (where t.message_count >= 1 and exists (
          select 1 from mp_email_messages m
          where m.user_id = t.user_id and m.thread_id = t.gmail_thread_id and m.direction = 'OUTBOUND'
        ))::int as outbound,
        count(*) filter (where t.message_count >= 2 and exists (
          select 1 from mp_email_messages m
          where m.user_id = t.user_id and m.thread_id = t.gmail_thread_id and m.direction = 'OUTBOUND'
        ) and exists (
          select 1 from mp_email_messages m
          where m.user_id = t.user_id and m.thread_id = t.gmail_thread_id and m.direction = 'INBOUND'
        ))::int as with_reply,
        avg(extract(epoch from (
          (select min(m.internal_date) from mp_email_messages m
           where m.user_id = t.user_id and m.thread_id = t.gmail_thread_id and m.direction = 'INBOUND'
             and m.internal_date > (
               select min(o.internal_date) from mp_email_messages o
               where o.user_id = t.user_id and o.thread_id = t.gmail_thread_id and o.direction = 'OUTBOUND'
             )
          )
          -
          (select min(o.internal_date) from mp_email_messages o
           where o.user_id = t.user_id and o.thread_id = t.gmail_thread_id and o.direction = 'OUTBOUND')
        )) / 3600.0) as avg_hours
      from mp_email_threads t
      where t.user_id = ${context.userId}
    `;
    const outbound = row?.outbound ?? 0;
    const withReply = row?.with_reply ?? 0;
    return {
      outbound,
      conversationsWithReply: withReply,
      replyRate: outbound ? Math.round((withReply / outbound) * 1000) / 10 : 0,
      avgReplyDelayHours: row?.avg_hours == null ? null : Math.round(Number(row.avg_hours) * 10) / 10,
      inferred: true,
    };
  });

export const getInsights = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<Insight[]> => {
    const sql = await getSql();
    const insights: Insight[] = [];
    const [month] = await sql<{ this_m: number; last_m: number }>`
      select
        count(*) filter (where internal_date >= now() - interval '30 days')::int as this_m,
        count(*) filter (where internal_date >= now() - interval '60 days' and internal_date < now() - interval '30 days')::int as last_m
      from mp_email_messages
      where user_id = ${context.userId} and direction = 'INBOUND'
    `;
    if (month && month.last_m > 0) {
      const delta = Math.round(((month.this_m - month.last_m) / month.last_m) * 100);
      insights.push({
        id: "volume",
        title: delta >= 0 ? `Received ${delta}% more this month` : `Received ${Math.abs(delta)}% fewer this month`,
        body: `${month.this_m} inbound messages in the last 30 days versus ${month.last_m} in the 30 days before.`,
      });
    } else if (month && month.this_m > 0) {
      insights.push({
        id: "volume",
        title: `${month.this_m} emails received this month`,
        body: "Not enough prior history yet to compare against last month.",
      });
    }

    const busy = await sql<{ weekday: string; c: number }>`
      select to_char(internal_date, 'Day') as weekday, count(*)::int as c
      from mp_email_messages
      where user_id = ${context.userId} and internal_date is not null
      group by 1
      order by c desc
      limit 1
    `;
    if (busy[0]) {
      insights.push({
        id: "busy-day",
        title: `Busiest email day is ${busy[0].weekday.trim()}`,
        body: `${busy[0].c} messages landed on that weekday in the synchronized mailbox.`,
      });
    }

    const top = await sql<{ email: string; name: string | null; c: number }>`
      select from_email as email, (array_agg(from_name) filter (where from_name is not null))[1] as name, count(*)::int as c
      from mp_email_messages
      where user_id = ${context.userId} and direction = 'INBOUND' and from_email is not null
      group by from_email
      order by c desc
      limit 1
    `;
    if (top[0]) {
      insights.push({
        id: "top",
        title: `Top correspondent is ${top[0].name || top[0].email}`,
        body: `${top[0].c} inbound messages from ${top[0].email}.`,
      });
    }

    const [unread] = await sql<{ c: number }>`
      select count(*)::int as c from mp_email_messages
      where user_id = ${context.userId} and is_read = false
    `;
    if (unread) {
      insights.push({
        id: "unread",
        title: `You currently have ${unread.c} unread emails`,
        body: unread.c === 0 ? "Inbox is clear among synchronized messages." : "Open Inbox to work through unread mail.",
      });
    }

    const [sent] = await sql<{ c: number }>`
      select count(*)::int as c from mp_email_messages
      where user_id = ${context.userId} and direction = 'OUTBOUND'
        and internal_date >= date_trunc('month', now())
    `;
    if (sent) {
      insights.push({
        id: "sent",
        title: `You sent ${sent.c} emails this month`,
        body: "Counted from outbound messages already synchronized from Gmail.",
      });
    }

    const [replies] = await sql<{ c: number }>`
      select count(*)::int as c
      from mp_email_threads t
      where t.user_id = ${context.userId}
        and exists (
          select 1 from mp_email_messages o
          where o.user_id = t.user_id and o.thread_id = t.gmail_thread_id and o.direction = 'OUTBOUND'
        )
        and exists (
          select 1 from mp_email_messages i
          where i.user_id = t.user_id and i.thread_id = t.gmail_thread_id and i.direction = 'INBOUND'
        )
    `;
    if (replies) {
      insights.push({
        id: "replies",
        title: `${replies.c} outbound conversations received a reply`,
        body: "Inferred from thread direction — labeled as detected, not claimed as intent.",
      });
    }

    return insights;
  });

export const getSystemHealth = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const [account] = await sql<Record<string, unknown>>`
      select * from mp_accounts where user_id = ${context.userId}
    `;
    const [queued] = await sql<{ c: number }>`
      select count(*)::int as c
      from mp_campaign_recipients r
      join mp_campaigns c on c.id = r.campaign_id
      where c.user_id = ${context.userId} and r.status in ('PENDING', 'PROCESSING')
    `;
    const [jobs] = await sql<{ c: number }>`
      select count(*)::int as c from mp_campaigns
      where user_id = ${context.userId} and status in ('RUNNING', 'SCHEDULED')
    `;
    let database: "ok" | "error" = "ok";
    try {
      await sql`select 1`;
    } catch {
      database = "error";
    }
    return {
      gmail: account?.connected ? "ok" : account?.last_sync_error ? "error" : "disconnected",
      database,
      lastSyncAt: account?.last_sync_at ? String(account.last_sync_at) : null,
      lastGmailOkAt: account?.last_gmail_ok_at ? String(account.last_gmail_ok_at) : null,
      lastError: account?.last_sync_error ? String(account.last_sync_error) : null,
      campaignJobs: asNumber(jobs?.c),
      queuedRecipients: asNumber(queued?.c),
    };
  });

export const globalSearch = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { q: string }) => ({ q: input.q.trim() }))
  .handler(async ({ context, data }) => {
    const q = data.q;
    if (!q) return [];
    const like = `%${q}%`;
    const sql = await getSql();
    const emails = await sql<{ id: string; subject: string | null; from_email: string | null; snippet: string | null }>`
      select id, subject, from_email, snippet from mp_email_messages
      where user_id = ${context.userId}
        and (subject ilike ${like} or snippet ilike ${like} or from_email ilike ${like} or from_name ilike ${like} or body_text ilike ${like})
      order by internal_date desc nulls last
      limit 8
    `;
    const contacts = await sql<{ id: string; email: string; first_name: string | null; last_name: string | null; company: string | null }>`
      select id, email, first_name, last_name, company from mp_contacts
      where user_id = ${context.userId}
        and (email ilike ${like} or first_name ilike ${like} or last_name ilike ${like} or company ilike ${like})
      limit 6
    `;
    const campaigns = await sql<{ id: string; name: string; status: string }>`
      select id, name, status from mp_campaigns
      where user_id = ${context.userId} and name ilike ${like}
      limit 5
    `;
    const templates = await sql<{ id: string; name: string }>`
      select id, name from mp_templates
      where user_id = ${context.userId} and name ilike ${like}
      limit 5
    `;
    return [
      ...emails.map((e) => ({
        kind: "email" as const,
        id: e.id,
        title: e.subject || "(no subject)",
        subtitle: e.from_email || e.snippet || "",
        href: `/inbox?id=${e.id}`,
      })),
      ...contacts.map((c) => ({
        kind: "contact" as const,
        id: c.id,
        title: [c.first_name, c.last_name].filter(Boolean).join(" ") || c.email,
        subtitle: [c.email, c.company].filter(Boolean).join(" · "),
        href: `/contacts?id=${c.id}`,
      })),
      ...campaigns.map((c) => ({
        kind: "campaign" as const,
        id: c.id,
        title: c.name,
        subtitle: c.status,
        href: `/campaigns/${c.id}`,
      })),
      ...templates.map((t) => ({
        kind: "template" as const,
        id: t.id,
        title: t.name,
        subtitle: "Template",
        href: `/templates/${t.id}`,
      })),
    ];
  });

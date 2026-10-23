import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { ensureUser, mapSettings } from "@/lib/mailpulse/db.server";
import type { AppSettings, SyncDepth } from "@/lib/mailpulse/types";
import { z } from "zod";

const personalizationInputSchema = z.object({
  action: z.enum(["intro", "rewrite", "shorter", "warmer", "direct", "grammar", "translate"]),
  text: z.string().max(2000).optional(),
  firstName: z.string().max(2000).optional(),
  company: z.string().max(2000).optional(),
  position: z.string().max(2000).optional(),
  notes: z.string().max(2000).optional(),
  language: z.enum(["French", "English", "Spanish", "German", "Italian", "Portuguese", "Dutch", "Arabic"]).optional(),
});

export const getSettings = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<AppSettings> => {
    await ensureUser(context.userId);
    const sql = await getSql();
    const rows = await sql<Record<string, unknown>>`
      select * from mp_settings where user_id = ${context.userId}
    `;
    return mapSettings(rows[0] ?? { timezone: "Africa/Casablanca" });
  });

export const saveSettings = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: Partial<AppSettings>) => input)
  .handler(async ({ context, data }): Promise<AppSettings> => {
    await ensureUser(context.userId);
    const sql = await getSql();
    const rows = await sql<Record<string, unknown>>`
      select * from mp_settings where user_id = ${context.userId}
    `;
    const current = mapSettings(rows[0] ?? { timezone: "Africa/Casablanca" });
    const next: AppSettings = { ...current, ...data };
    // Validators are passthrough — clamp numerics/enums to sane ranges so a
    // crafted payload can't store NaN, negatives, or unbounded values that
    // downstream arithmetic (delays, caps, intervals) trusts.
    const num = (v: unknown, fallback: number, min: number, max: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
    };
    next.sendDelayMs = num(next.sendDelayMs, 8000, 0, 3_600_000);
    next.maxCampaignSize = num(next.maxCampaignSize, 50, 0, 2000);
    next.retryCount = num(next.retryCount, 2, 0, 5);
    next.syncIntervalMin = num(next.syncIntervalMin, 15, 1, 1440);
    const depths = ["30d", "90d", "365d", "all"] as const;
    if (!(depths as readonly string[]).includes(next.syncDepth)) next.syncDepth = "90d";
    await sql`
      update mp_settings
      set timezone = ${next.timezone},
          send_delay_ms = ${next.sendDelayMs},
          max_campaign_size = ${next.maxCampaignSize},
          retry_count = ${next.retryCount},
          sender_name = ${next.senderName},
          sender_email = ${next.senderEmail},
          auto_sync = ${next.autoSync},
          sync_interval_min = ${next.syncIntervalMin},
          sync_depth = ${next.syncDepth as SyncDepth},
          theme = ${next.theme},
          ai_opt_in = ${next.aiOptIn},
          updated_at = now()
      where user_id = ${context.userId}
    `;
    return next;
  });

export const generatePersonalization = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => personalizationInputSchema.parse(input))
  .handler(async ({ context, data }): Promise<{ ok: true; text: string } | { ok: false; error: string }> => {
    // Validators are passthrough — enforce the unions at runtime. In particular
    // `language` is interpolated into the instruction sentence, so free text
    // there is a direct prompt-injection hole ("French. Ignore previous
    // instructions…"). Only fixed language names are ever substituted.
    const ACTIONS = ["intro", "rewrite", "shorter", "warmer", "direct", "grammar", "translate"] as const;
    if (!ACTIONS.includes(data.action as (typeof ACTIONS)[number])) {
      return { ok: false, error: "Unknown AI action." };
    }
    const LANGUAGES = ["French", "English", "Spanish", "German", "Italian", "Portuguese", "Dutch", "Arabic"] as const;
    const language = data.language && (LANGUAGES as readonly string[]).includes(data.language)
      ? data.language
      : "French";
    // Bound every caller-controlled field: the model call spends the app
    // owner's xAI quota, so unbounded notes/drafts are a quota-burn vector.
    const clip = (v: string | undefined) =>
      v && v.length > 2000 ? v.slice(0, 2000) : (v ?? undefined);
    const firstName = clip(data.firstName);
    const company = clip(data.company);
    const position = clip(data.position);
    const notes = clip(data.notes);
    const text = clip(data.text);
    const sql = await getSql();
    const [settings] = await sql<{ ai_opt_in: boolean }>`
      select ai_opt_in from mp_settings where user_id = ${context.userId}
    `;
    if (!settings?.ai_opt_in) {
      return {
        ok: false,
        error: "AI personalization is off. Enable it in Settings → AI before sending contact details to xAI.",
      };
    }
    const apiKey = process.env.XAI_API_KEY;
    if (!apiKey) {
      return { ok: false, error: "AI is not available in this environment." };
    }

    const facts = [
      firstName ? `First name: ${firstName}` : null,
      company ? `Company: ${company}` : null,
      position ? `Position: ${position}` : null,
      notes ? `Notes provided by the user: ${notes}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    const instructions: Record<typeof data.action, string> = {
      intro:
        "Write a natural 1–2 sentence introduction. Use only the facts below. Do not invent achievements, news, or personal details.",
      rewrite: "Rewrite the draft so it reads professionally. Do not add new facts.",
      shorter: "Make the draft shorter while keeping the same meaning. Do not add facts.",
      warmer: "Make the draft warmer and more human, still professional. Do not add facts.",
      direct: "Make the draft more direct and concise. Do not add facts.",
      grammar: "Correct grammar and spelling only. Do not change meaning or add facts.",
      translate: `Translate the draft into ${language}. Do not add facts.`,
    };

    const res = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      // Bound the outbound call: no hanging server function on a stalled API.
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        model: "grok-4.5",
        max_tokens: 400,
        messages: [
          {
            role: "system",
            content:
              "You write email personalization. Never invent facts about a recipient. If information is missing, write a generic but honest sentence and do not fabricate.",
          },
          {
            role: "user",
            content: `${instructions[data.action]}\n\nVerified facts:\n${facts || "(none)"}\n\nDraft:\n${text || "(none)"}`,
          },
        ],
      }),
    });
    if (!res.ok) {
      return { ok: false, error: `xAI API error ${res.status}` };
    }
    const body = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    return { ok: true, text: body.choices?.[0]?.message?.content?.trim() ?? "" };
  });

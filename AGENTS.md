# MailPulse — AGENTS.md

Personal Gmail intelligence + outreach console. TanStack Start (React 19) + Tailwind v4 + Radix + zustand/zod. Gmail is source of truth; Postgres is a local intelligence layer (`mp_*` tables).

## Commands (use exactly these)

- `npm run dev` — dev server on `0.0.0.0:8080`. Never run `vite`/`npx vite` directly: only npm scripts run `scripts/with-app-env.mjs`, which injects `VITE_AUTH_ENABLED` from `.grok/app-env.json`. Direct vite invocation causes auth dev/build divergence (`npm run check:auth` fails). On Windows the wrapper resolves the `vite.cmd` shim itself (shell only for that call) — keep it that way so spaced install paths keep working.
- `npm run build` — `vite build` **then** `npm run db:migrate`. Re-run build after any source edit before smoke-testing prod.
- `npm run typecheck` — `tsc --noEmit`. `npm run lint` / `npm run format` (prettier: double quotes, semicolons, trailing commas, width 100).
- `npm run test` — `node --test 'scripts/**/*.test.mjs'` plus strip-types tests for `app-data.test.ts`, `readiness-schedule.test.ts`, `gate-identity.test.ts`, `sign-in-gate.test.ts`. Pure mail logic has `src/lib/mailpulse/template.test.ts` and `send-as.test.ts` — run explicitly when touching `template.ts`/`sanitize.ts`/`csv.ts`/`send-as.ts`.
- `node scripts/browser-smoke.mjs` — mandatory render check (desktop + mobile, console errors). Output path is enforced by `scripts/browser-guard.mjs` to stay under `/workspace` (default `/workspace/screenshots/app-builder-preview.png`), never `/tmp`. Prod: `npm run preview:restart` (serves build on `127.0.0.1:8081`), then re-run smoke with dev verdict as `--baseline`.
- `sh /workspace/startup.sh` — sandbox-only idempotent restart contract (`cd /workspace`, keeps dev server up). Not for local Windows shells. Keep in sync if start command changes.

## Architecture

- Routes: `src/router.tsx` exports named `getRouter()` (never a default export). Shell in `src/routes/__root.tsx` (keep `AuthProvider`, `<PreviewHostBridge/>`, no `og:*`/`twitter:card` — PWA injector owns them). App layout: `src/routes/_app.tsx` → `AppShell` → `src/routes/_app/*.tsx` (inbox, threads, contacts, lists, templates, campaigns, sync, insights, settings). `@/*` maps to `src/*`.
- Server: `src/lib/server/*.ts` (`gmail.ts`, `mailbox.ts`, `contacts.ts`, `outreach.ts`, `settings.ts`, `analytics.ts`) + `src/lib/mailpulse/*.server.ts`, called via `createServerFn`. Every per-user function uses `authMiddleware` (`src/lib/auth/middleware.ts`) and scopes queries by `context.userId` — never a client-sent id.
- Never import `@/lib/db` or `@/lib/app-data/client.server` from client code (both throw in browser). Import `client.server` only via dynamic import inside a server handler. Types/login helpers come from `@/lib/app-data` (client-safe).
- Frontend: reuse existing types from `src/lib/mailpulse/types.ts` (and `src/lib/app-data/types.ts`) — never substitute `any`/`unknown` or ad-hoc inline literals for them. Shell strings go in `src/lib/i18n.ts` (typed en/fr dictionaries) — never hard-code a second copy in a component.

## Database

- `getSql()` in `src/lib/db.ts` is server-only. Backend: Neon when `DATABASE_URL` is set, else in-memory PGLite fallback (resets on dev restart, survives HMR via `globalThis` chain). Never create `.env`; platform injects `DATABASE_URL`.
- Schema lives **only** in `migrations/*.sql` (non-recursive glob — `migrations/auth/` is opt-in and excluded). Auto-applied on both backends, tracked in `_migrations`. New schema = new `NNNN_*.sql` file, never inline DDL. Deploy migrator (`scripts/migrate.mjs`) skips when no `DATABASE_URL`.
- Driver parity is normalized in `db.ts`: int8/bigint → number, date → `YYYY-MM-DD` string, interval → text. Don't re-parse these.

## MailPulse domain (non-obvious)

- `ensureUser()` (`src/lib/mailpulse/db.server.ts`) seeds default contact lists, 3 templates, 2 signatures — don't duplicate seeding elsewhere. Row mappers (`mapEmail`, `mapThread`, …) convert `mp_*` rows; use them.
- Threads are derived: `rebuildThreads(userId, threadIds?)` aggregates `mp_email_messages`. Call after syncing messages.
- Contacts auto-grow via `upsertContactFromEmail` (INBOUND bumps `messages_received`, OUTBOUND bumps `messages_sent`).
- Gmail access goes through `src/lib/mailpulse/gmail.server.ts`: `callFirstWorking` tries multiple tool-name/arg spellings and `unwrapData` unwraps MCP envelopes — add new Gmail ops there, not ad-hoc `callTool`. Errors classify to `ConnectorUiState` (`pending`/`login`/`not_connected`/`error`); surface `loginUrl` for the login state.
- Template vars `{{first_name}}`/`{{company}}` etc. render in `src/lib/mailpulse/template.ts`. Send-as identities resolve in `src/lib/mailpulse/send-as.ts` (`parseSendAsIdentities`, connector list with settings fallback) and are verified server-side in `saveCampaign` — never accept a client-sent From outside the known set. Sending respects settings (`send_delay_ms` default 8000, `max_campaign_size` 50): delay between sends, size cap, pause on rate-limit, no BCC blasts. OAuth tokens stay server-side; xAI personalization is opt-in (`ai_opt_in`) — never send mail content to AI without it.

## Performance (`AI Coding Agent — Web Performance & Optimization Skill.md` — follow it)

- Search inputs are debounced (300ms) before hitting server functions — keep it that way for any new search box.
- Paginate every list query (`LIMIT` + offset/page); reuse the pooled `getSql()` — never open connections per request. No N+1: batch per-row work.

## Security (verified by audit — don't regress these)

- Every per-user query scopes by `context.userId`, **including** read-backs, deletes of join rows (`mp_contact_list_members`), and foreign ids (`listId`, `contactIds`, campaign `id`) — verify ownership before touching rows keyed by id alone.
- Validators are passthrough (no schema lib): reject unknown enum values explicitly (never fail-open to a default action), coerce numerics with `Number.isFinite` fallbacks (NaN bypasses `>=` caps).
- Email HTML is sanitized server-side (`sanitizeEmailHtml` in `src/lib/mailpulse/sanitize.ts`, applied in `mailbox.ts` `getThread`/`getEmail`) before `dangerouslySetInnerHTML` — never render raw `body_html`.
- Auth rate limiting needs its table: `rateLimit` in `migrations/` must match better-auth's model (verified via `getAuthTables`); a missing table 500s every `/api/auth/*` request.

## Don't break the platform shell

- `vite.config.ts`: keep `grokPwaPlugin()`, `appEnvPlugin()`, `authPopupPlugin()` (`/auth/popup` served by Vite middleware — never create `src/routes/auth/popup.tsx`), `pgliteBootstrapPlugin()`, and the build-only `nitro({ serverDir: "./server" })`. Don't recreate `vite.config.ts`/`tsconfig.json`.
- Never delete `public/__grok/`, `server/`, `scripts/grok-pwa-*`, or pre-wired `src/lib` helpers. Own server routes go in `src/routes/`, never `server/`.
- QA screenshots go under `/workspace/screenshots/` (sandbox; enforced by `scripts/browser-guard.mjs`), never `/tmp`.

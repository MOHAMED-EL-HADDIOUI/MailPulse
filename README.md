<div align="center">

<img src="public/logo.svg" alt="MailPulse logo" width="128" />

# MailPulse

### Personal Gmail Intelligence & Outreach Console

*Your inbox, understood. Your outreach, personal.*

[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=0b0c0d)](https://react.dev)
[![TanStack Start](https://img.shields.io/badge/TanStack-Start-FF4154?logo=react&logoColor=white)](https://tanstack.com/start)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind-v4-38BDF8?logo=tailwindcss&logoColor=0b0c0d)](https://tailwindcss.com)
[![Postgres](https://img.shields.io/badge/Postgres-Neon%20%2F%20PGLite-4169E1?logo=postgresql&logoColor=white)](https://neon.tech)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![License: Private](https://img.shields.io/badge/license-private-0b0c0d)](<#-privacy--security>)

[Features](#-what-it-does) · [Live flow](#-how-it-feels) · [Quickstart](#-quickstart) · [Architecture](#-architecture) · [Privacy](#-privacy--security)

</div>

---

## ✨ What it does

MailPulse connects to **your Gmail**, indexes it locally, and turns it into a mission-control console for understanding your mailbox and running **one-to-one personalized outreach** — never BCC blasts.

```text
Gmail  →  sync  →  analytics  →  contacts  →  templates  →  campaigns  →  replies detected
```

| 💌 **Mailbox intelligence** | 🎯 **Outreach engine** |
|---|---|
| Full + incremental sync (30d / 90d / 1y / everything) | Contact lists + CSV/XLSX import with validation |
| KPI dashboard: received, sent, unread, threads, response rate | `{{first_name}}` `{{company}}` `{{custom_message}}` templating |
| Activity charts, top senders/recipients, label map | Per-recipient preview, dry-run, Gmail drafts |
| Powerful search + conversation timelines | Paced individual sends, pause / resume / cancel / schedule |
| Auto-derived contacts from your mail metadata | Thread-based reply detection ("detected", never guessed) |
| Computed insights — every number traceable to real mail | Optional xAI personalization (off until *you* enable it) |

> **Core principle:** Gmail remains the source of truth. Postgres is the local intelligence layer. Nothing is ever fabricated — no fake stats, no invented replies.

---

## 🖥️ How it feels

A premium dark dashboard in the spirit of Linear, Raycast and Superhuman: command palette (`⌘K`), `g then i` keyboard chords, global search across mail · people · campaigns · templates, live campaign progress, skeletons and empty states everywhere.

| Dashboard | Campaign review |
|---|---|
| ![Dashboard](screenshots/dashboard.png) | ![Campaign review](screenshots/campaign.png) |
| *KPIs, activity, senders, response analytics* | *Per-recipient preview, dry-run, live progress* |

> Screenshots land in `screenshots/` (run `node scripts/browser-smoke.mjs` after `npm run dev`).

---

## 🚀 Quickstart

**Requirements:** Node 22+ · a Grok workspace with the Gmail connector · `DATABASE_URL` for production (without it, an in-memory PGLite database just works).

```bash
# 1. Connect Gmail in Grok Connectors, then:
npm run dev          # → http://localhost:8080

# 2. Pick a sync depth, hit Sync now, explore the dashboard.

# 3. Import contacts → build a list → write a template →
#    generate a campaign → dry-run → review → send. Individually.
```

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on `0.0.0.0:8080` (always via `with-app-env` — never bare `vite`) |
| `npm run build` | Production bundle **then** DB migrate (`vite build && db:migrate`) |
| `npm run typecheck` / `npm run lint` / `npm run format` | `tsc --noEmit` · eslint · prettier |
| `npm run test` | Script + server-logic suites (template, send-as, auth gates…) |
| `node scripts/browser-smoke.mjs` | Desktop + mobile render check with console-error capture |

---

## 🧱 Architecture

**TanStack Start** (React 19) · **Tailwind v4** + Radix · TanStack Query · zustand/zod · **Postgres** via Neon (or PGLite fallback) · Nitro/Vercel deploy.

```text
src/routes/_app/*.tsx        pages — inbox, threads, contacts, lists, templates, campaigns, sync, insights, settings
src/lib/server/*.ts          server functions — gmail, mailbox, contacts, outreach, settings, analytics
src/lib/mailpulse/           connector access · row mappers · thread rebuild · templates · sanitizer · send-as
src/lib/db.ts                server-only SQL client (Neon ↔ PGLite, driver parity normalized)
src/lib/i18n.ts              translatable UI strings (English + Français 🇫🇷, switcher in Settings)
migrations/*.sql             the ONLY schema source — auto-applied, tracked in _migrations
scripts/                     dev & verify tooling (smoke, preview, migrate, auth invariant)
```

Key invariants: every per-user query is scoped by `context.userId` · tokens never touch the browser · inbound HTML is sanitized server-side · new schema = new `NNNN_*.sql`, never inline DDL · `src/router.tsx` exports named `getRouter()`.

---

## 🔒 Privacy & security

- No third-party analytics, ads, tracking or data selling. Ever.
- OAuth tokens stay server-side; AI calls are **opt-in** and only send facts you provide.
- Structured audit log (`mp_audit_logs`) without secrets. Never log tokens or private bodies.
- Rate-respecting sender: configurable delay (8s default) + size cap (50) + auto-pause on quota errors.

---

<div align="center">

Built with obsession for inboxes that deserve better. 💌

**Gmail in → intelligence out.**

</div>

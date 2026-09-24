-- Better Auth database rate-limit table (see `src/lib/auth/server.ts`).
--
-- Shape matches better-auth's `rateLimit` model exactly (verified against
-- `getAuthTables({ rateLimit: { storage: "database" } })` from the installed
-- `@better-auth/core`): model `rateLimit`, unique `key`, `count`, bigint
-- `lastRequest`, plus the standard `id` primary key. Names are camelCase and
-- double-quoted, like `0001_auth.sql` — Postgres must preserve the case Better
-- Auth queries by. Applies to Neon on deploy and PGLite on boot, like the
-- other migration files (tracked in `_migrations`, never re-run).

create table if not exists "rateLimit" (
  "id" text not null primary key,
  "key" text not null unique,
  "count" integer not null,
  "lastRequest" bigint not null
);

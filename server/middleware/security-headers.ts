/**
 * Baseline security response headers (Nitro, auto-registered — see
 * `vite.config.ts` `serverDir`). Runs on every server response, including the
 * TanStack Start handler.
 *
 * Deliberately conservative:
 * - The enforced `Content-Security-Policy` covers only vectors proven absent
 *   from the codebase: no `<object>`/`<embed>` elements and no `<base>` tags
 *   anywhere in `src/` or `public/` (the sanitizer additionally strips them
 *   from inbound email HTML), so `object-src 'none'; base-uri 'self'` cannot
 *   break rendering. Unspecified directives are intentionally left open.
 * - NO `script-src`/`style-src` yet: TanStack Start hydrates with inline
 *   scripts, `skeleton.tsx` uses a React inline `style` attribute, and the
 *   dev-only `/auth/popup` page has inline `<style>`+`<script>`. The rollout
 *   recipe is: nonce transform modeled on the PWA head-injector in
 *   `grok-pwa.ts` (rewrite `<script` → `<script nonce>` in the HTML stream +
 *   `script-src 'nonce-…'` here), move the skeleton width to a CSS variable,
 *   serve `/auth/popup` without the script directives, then browser-verify
 *   with `node scripts/browser-smoke.mjs` before enforcing.
 * - NO `X-Frame-Options` / `frame-ancestors`: the live preview embeds this app
 *   in a cross-origin iframe — framing guards would break the product. Click-
 *   jacking is instead mitigated by the Fetch-Metadata guard
 *   (`src/lib/auth/isolation.server.ts`), which rejects scripted cross-site
 *   requests at the `authMiddleware` chokepoint.
 * - NO blanket `Strict-Transport-Security` in the sandbox preview: HSTS pins
 *   live on the platform's `*.grok-sandbox.com` hosts, which we must not mark.
 *   It is set only when deployed (`GROK_PROJECT_ID` present).
 */
export default async function securityHeadersMiddleware(
  _event: unknown,
  next: () => unknown | Promise<unknown>,
): Promise<unknown> {
  const result = await next();
  // Mirror `grok-pwa.ts`: only transform a returned Response; anything else
  // passes through untouched.
  if (!(result instanceof Response)) return result;
  const headers = new Headers(result.headers);
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  headers.set(
    "permissions-policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  );
  // Only the proven-safe directives (see header comment): everything else is
  // left unrestricted until the nonce-based script/style rollout lands.
  headers.set("content-security-policy", "object-src 'none'; base-uri 'self'");
  if ((process.env.GROK_PROJECT_ID ?? "").trim()) {
    headers.set("strict-transport-security", "max-age=31536000; includeSubDomains");
  }
  return new Response(result.body, {
    status: result.status,
    statusText: result.statusText,
    headers,
  });
}

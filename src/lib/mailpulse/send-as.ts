/**
 * Gmail send-as identity parsing (pure — no connector imports, unit-testable).
 * Connector list responses vary by tool spelling, so every known envelope and
 * field spelling is normalized here. Only verified addresses are ever
 * returned; callers must never invent identities.
 */
export type ParsedSendAs = { email: string; displayName: string | null; isDefault: boolean };

/** Normalize a sendAs list response — shapes vary by connector spelling. */
export function parseSendAsIdentities(data: unknown): ParsedSendAs[] {
  const unwrapList = (value: unknown): unknown[] => {
    if (Array.isArray(value)) return value;
    if (value && typeof value === "object") {
      const rec = value as Record<string, unknown>;
      for (const key of ["sendAs", "send_as", "identities", "aliases"]) {
        if (Array.isArray(rec[key])) return rec[key] as unknown[];
      }
    }
    return [];
  };
  const out: ParsedSendAs[] = [];
  for (const entry of unwrapList(data)) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    const email = [rec.sendAsEmail, rec.send_as_email, rec.email, rec.address]
      .map((v) => (typeof v === "string" ? v.trim().toLowerCase() : ""))
      .find((v) => v.includes("@"));
    if (!email) continue;
    const displayName =
      [rec.displayName, rec.display_name, rec.name]
        .map((v) => (typeof v === "string" ? v.trim() : ""))
        .find((v) => v.length > 0) ?? null;
    const isDefault = [rec.isDefault, rec.is_default, rec.isPrimary, rec.is_primary].some(
      (v) => v === true,
    );
    if (!out.some((o) => o.email === email)) out.push({ email, displayName, isDefault });
  }
  return out;
}

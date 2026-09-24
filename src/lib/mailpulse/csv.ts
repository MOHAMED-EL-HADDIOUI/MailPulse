import { isValidEmail, normalizeEmail } from "../utils.ts";

export const CONTACT_FIELDS = [
  "email",
  "first_name",
  "last_name",
  "company",
  "position",
  "phone",
  "linkedin_url",
  "website",
  "custom_message",
  "notes",
] as const;

export type ContactField = (typeof CONTACT_FIELDS)[number];

export type ImportedContactRow = {
  email: string;
  first_name?: string;
  last_name?: string;
  company?: string;
  position?: string;
  phone?: string;
  linkedin_url?: string;
  website?: string;
  custom_message?: string;
  notes?: string;
};

export type ImportPreview = {
  headers: string[];
  mapping: Record<string, ContactField | "skip">;
  rows: ImportedContactRow[];
  invalid: { row: number; reason: string; raw: Record<string, string> }[];
  duplicatesInFile: string[];
};

function guessMapping(headers: string[]): Record<string, ContactField | "skip"> {
  const mapping: Record<string, ContactField | "skip"> = {};
  for (const header of headers) {
    const key = header.trim().toLowerCase().replace(/[\s-]+/g, "_");
    const aliases: Record<string, ContactField> = {
      email: "email",
      e_mail: "email",
      mail: "email",
      first_name: "first_name",
      firstname: "first_name",
      prenom: "first_name",
      last_name: "last_name",
      lastname: "last_name",
      nom: "last_name",
      company: "company",
      organisation: "company",
      organization: "company",
      position: "position",
      title: "position",
      job: "position",
      role: "position",
      phone: "phone",
      tel: "phone",
      linkedin: "linkedin_url",
      linkedin_url: "linkedin_url",
      website: "website",
      url: "website",
      custom_message: "custom_message",
      message: "custom_message",
      notes: "notes",
      note: "notes",
    };
    mapping[header] = aliases[key] ?? "skip";
  }
  return mapping;
}

export function applyMapping(
  records: Record<string, string>[],
  mapping: Record<string, ContactField | "skip">,
): ImportPreview {
  const rows: ImportedContactRow[] = [];
  const invalid: ImportPreview["invalid"] = [];
  const seen = new Set<string>();
  const duplicatesInFile: string[] = [];

  records.forEach((raw, index) => {
    const next: Record<string, string> = {};
    for (const [header, field] of Object.entries(mapping)) {
      if (field === "skip") continue;
      const value = (raw[header] ?? "").trim();
      if (value) next[field] = value;
    }
    const email = next.email ? normalizeEmail(next.email) : "";
    if (!email || !isValidEmail(email)) {
      invalid.push({ row: index + 2, reason: "Invalid or missing email", raw });
      return;
    }
    if (seen.has(email)) {
      duplicatesInFile.push(email);
      return;
    }
    seen.add(email);
    if (next.first_name) {
      next.first_name =
        next.first_name.charAt(0).toUpperCase() + next.first_name.slice(1);
    }
    if (next.last_name) {
      next.last_name =
        next.last_name.charAt(0).toUpperCase() + next.last_name.slice(1);
    }
    rows.push({ ...next, email } as ImportedContactRow);
  });

  return {
    headers: Object.keys(mapping),
    mapping,
    rows,
    invalid,
    duplicatesInFile,
  };
}

export function previewFromRecords(records: Record<string, string>[]): ImportPreview {
  const headers = records[0] ? Object.keys(records[0]) : [];
  return applyMapping(records, guessMapping(headers));
}

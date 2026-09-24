import { TEMPLATE_VARS } from "./types.ts";

const VAR_RE = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

export type TemplateVars = Partial<Record<(typeof TEMPLATE_VARS)[number], string | null | undefined>>;

export function extractVariables(template: string): string[] {
  const found = new Set<string>();
  for (const match of template.matchAll(VAR_RE)) {
    if (match[1]) found.add(match[1]);
  }
  return [...found];
}

export function knownAndUnknownVariables(template: string): {
  known: string[];
  unknown: string[];
} {
  const vars = extractVariables(template);
  const knownSet = new Set<string>(TEMPLATE_VARS);
  return {
    known: vars.filter((v) => knownSet.has(v)),
    unknown: vars.filter((v) => !knownSet.has(v)),
  };
}

export function missingVariables(template: string, vars: TemplateVars): string[] {
  const needed = extractVariables(template);
  return needed.filter((key) => {
    const value = vars[key as keyof TemplateVars];
    return value == null || String(value).trim() === "";
  });
}

export function renderTemplate(template: string, vars: TemplateVars): string {
  return template.replace(VAR_RE, (_, key: string) => {
    const value = vars[key as keyof TemplateVars];
    if (value == null) return "";
    return String(value);
  });
}

export function renderPersonalized(input: {
  subject: string;
  body: string;
  vars: TemplateVars;
}): {
  subject: string;
  body: string;
  missing: string[];
} {
  const missing = [
    ...new Set([
      ...missingVariables(input.subject, input.vars),
      ...missingVariables(input.body, input.vars),
    ]),
  ];
  return {
    subject: renderTemplate(input.subject, input.vars),
    body: renderTemplate(input.body, input.vars),
    missing,
  };
}

export function highlightVariables(template: string): string {
  return template.replace(VAR_RE, (_, key: string) => `{{${key}}}`);
}

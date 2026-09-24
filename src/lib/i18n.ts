import { useCallback, useEffect, useState } from "react";

/**
 * Translatable UI strings (spec §56: English UI, French-ready architecture).
 *
 * All user-facing shell strings live here — never hard-code a second copy in
 * a component. To add a language: extend `Locale`, add a dictionary entry
 * below (typed against English so missing keys fail typecheck), and the
 * locale switcher in Settings picks it up automatically.
 */
export type Locale = "en" | "fr";

const en = {
  "nav.overview": "Overview",
  "nav.inbox": "Inbox",
  "nav.sent": "Sent",
  "nav.threads": "Threads",
  "nav.contacts": "Contacts",
  "nav.lists": "Lists",
  "nav.templates": "Templates",
  "nav.campaigns": "Campaigns",
  "nav.insights": "Insights",
  "nav.sync": "Sync",
  "nav.settings": "Settings",
  "app.tagline": "Gmail intelligence",
  "app.footer": "Personal console. Gmail stays the source of truth.",
  "search.placeholder": "Search mail, people, campaigns",
  "settings.language": "Language",
  "settings.languageHelp":
    "Interface language. Applies to the app shell; page content follows as strings migrate here.",
} as const;

export type StringKey = keyof typeof en;

const fr: Record<StringKey, string> = {
  "nav.overview": "Aperçu",
  "nav.inbox": "Boîte de réception",
  "nav.sent": "Envoyés",
  "nav.threads": "Conversations",
  "nav.contacts": "Contacts",
  "nav.lists": "Listes",
  "nav.templates": "Modèles",
  "nav.campaigns": "Campagnes",
  "nav.insights": "Analyses",
  "nav.sync": "Synchronisation",
  "nav.settings": "Paramètres",
  "app.tagline": "Intelligence Gmail",
  "app.footer": "Console personnelle. Gmail reste la source de référence.",
  "search.placeholder": "Rechercher mails, contacts, campagnes",
  "settings.language": "Langue",
  "settings.languageHelp":
    "Langue de l'interface. S'applique au shell ; le contenu des pages suit à mesure que les chaînes migrent ici.",
};

const dictionaries: Record<Locale, Record<StringKey, string>> = { en, fr };

export const LOCALES: { id: Locale; label: string }[] = [
  { id: "en", label: "English" },
  { id: "fr", label: "Français" },
];

const STORAGE_KEY = "mailpulse-locale";

function readStoredLocale(): Locale {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === "fr" || raw === "en") return raw;
  } catch {
    // Private mode / no storage — fall back to English.
  }
  return "en";
}

/** Translate a shell string in the active locale. Falls back to English. */
export function translate(locale: Locale, key: StringKey): string {
  return dictionaries[locale][key] ?? en[key];
}

/** Active locale + setter, persisted to localStorage. */
export function useLocale() {
  const [locale, setLocaleState] = useState<Locale>("en");
  useEffect(() => {
    setLocaleState(readStoredLocale());
  }, []);
  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Non-fatal: locale just won't survive reloads.
    }
  }, []);
  const t = useCallback((key: StringKey) => translate(locale, key), [locale]);
  return { locale, setLocale, t };
}

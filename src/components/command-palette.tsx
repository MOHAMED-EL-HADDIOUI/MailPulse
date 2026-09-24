import { useNavigate } from "@tanstack/react-router";
import { Command } from "cmdk";
import { useEffect, useState } from "react";
import { globalSearch } from "@/lib/server/analytics";
import { useTheme } from "@/components/use-theme";
import type { GlobalSearchHit } from "@/lib/mailpulse/types";

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const navigate = useNavigate();
  const { toggle } = useTheme();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<GlobalSearchHit[]>([]);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      if (!q.trim()) {
        setHits([]);
        return;
      }
      void globalSearch({ data: { q } })
        .then(setHits)
        .catch(() => setHits([]));
    }, 180);
    return () => window.clearTimeout(t);
  }, [q, open]);

  const go = (to: string) => {
    onOpenChange(false);
    setQ("");
    void navigate({ to });
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        className="absolute inset-0 bg-black/45"
        aria-label="Close command palette"
        onClick={() => onOpenChange(false)}
      />
      <div className="relative mx-auto mt-[12vh] w-[min(100%-1.5rem,560px)] overflow-hidden rounded-xl border border-border bg-card shadow-[var(--shadow-soft)]">
        <Command label="Command palette" className="bg-transparent">
          <Command.Input
            autoFocus
            value={q}
            onValueChange={setQ}
            placeholder="Search or jump…"
            className="h-12 w-full border-b border-border bg-transparent px-4 text-sm outline-none"
          />
          <Command.List className="max-h-80 overflow-auto p-2">
            <Command.Empty className="px-2 py-6 text-center text-sm text-muted-foreground">
              No matches
            </Command.Empty>
            <Command.Group heading="Go" className="px-1 text-[11px] text-muted-foreground">
              {[
                ["Overview", "/"],
                ["Inbox", "/inbox"],
                ["Campaigns", "/campaigns"],
                ["Create campaign", "/campaigns/new"],
                ["Create template", "/templates/new"],
                ["Import contacts", "/contacts"],
                ["Sync Gmail", "/sync"],
                ["Settings", "/settings"],
              ].map(([label, to]) => (
                <Command.Item
                  key={to + label}
                  value={label}
                  onSelect={() => go(to)}
                  className="flex h-9 cursor-pointer items-center rounded-md px-2 text-sm text-foreground aria-selected:bg-secondary"
                >
                  {label}
                </Command.Item>
              ))}
              <Command.Item
                value="Toggle dark mode"
                onSelect={() => {
                  toggle();
                  onOpenChange(false);
                }}
                className="flex h-9 cursor-pointer items-center rounded-md px-2 text-sm aria-selected:bg-secondary"
              >
                Toggle dark mode
              </Command.Item>
            </Command.Group>
            {hits.length ? (
              <Command.Group heading="Results" className="mt-2 px-1 text-[11px] text-muted-foreground">
                {hits.map((hit) => (
                  <Command.Item
                    key={hit.kind + hit.id}
                    value={`${hit.title} ${hit.subtitle}`}
                    onSelect={() => go(hit.href)}
                    className="flex h-auto cursor-pointer flex-col items-start rounded-md px-2 py-2 text-sm aria-selected:bg-secondary"
                  >
                    <span>{hit.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {hit.kind} · {hit.subtitle}
                    </span>
                  </Command.Item>
                ))}
              </Command.Group>
            ) : null}
          </Command.List>
        </Command>
      </div>
    </div>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Input } from "@/components/ui/input";
import { listThreads } from "@/lib/server/mailbox";
import { formatDateTime } from "@/lib/mailpulse/time";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/_app/threads/")({ component: ThreadsPage });

function ThreadsPage() {
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  const query = useQuery({
    queryKey: ["threads", debouncedQ],
    queryFn: () => listThreads({ data: { q: debouncedQ } }),
  });
  const items = query.data?.items ?? [];
  return (
    <div>
      <PageHeader
        eyebrow="Conversations"
        title="Threads"
        description="Conversation timelines rebuilt from synchronized Gmail messages."
      />
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search threads" className="mb-4 max-w-md" />
      {items.length === 0 ? (
        <EmptyState title="No threads yet" body="Run a Gmail sync to reconstruct conversation threads locally." />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {items.map((t) => (
            <Link
              key={t.id}
              to="/threads/$id"
              params={{ id: t.gmailThreadId }}
              className="flex items-center justify-between gap-4 border-b border-border px-4 py-3 last:border-0 hover:bg-secondary/50"
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{t.subject || "(no subject)"}</div>
                <div className="truncate text-xs text-muted-foreground">
                  {t.messageCount} messages · {t.participants.slice(0, 3).join(", ")}
                </div>
              </div>
              <div className="shrink-0 font-mono text-xs text-muted-foreground">
                {formatDateTime(t.lastMessageAt)}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

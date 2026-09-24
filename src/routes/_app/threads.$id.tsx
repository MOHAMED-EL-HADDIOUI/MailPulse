import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Star } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { getThread } from "@/lib/server/mailbox";
import { formatDateTime } from "@/lib/mailpulse/time";
import { displayName, initials } from "@/lib/utils";

export const Route = createFileRoute("/_app/threads/$id")({
  component: ThreadPage,
});

function ThreadPage() {
  const { id } = Route.useParams();
  const query = useQuery({
    queryKey: ["thread", id],
    queryFn: () => getThread({ data: { id } }),
  });
  const thread = query.data?.thread;
  const messages = query.data?.messages ?? [];

  if (query.isPending) return <Skeleton className="h-80 rounded-xl" />;
  if (!thread) {
    return (
      <div>
        <PageHeader title="Thread not found" />
        <Link to="/threads" className="text-sm underline">
          Back to threads
        </Link>
      </div>
    );
  }

  return (
    <div>
      <Link to="/threads" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Threads
      </Link>
      <PageHeader
        eyebrow="Conversation"
        title={thread.subject || "(no subject)"}
        description={`${thread.messageCount} messages · ${thread.participants.join(" · ")}`}
      />
      <ol className="space-y-3">
        {messages.map((m, index) => (
          <li key={m.id} className="rounded-xl border border-border bg-card p-4">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="grid size-9 place-items-center rounded-full bg-secondary text-xs font-medium">
                  {initials(displayName(m.fromName, null, m.fromEmail))}
                </div>
                <div>
                  <div className="text-sm font-medium">
                    {displayName(m.fromName, null, m.fromEmail)}
                    {index < messages.length - 1 ? (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">↓</span>
                    ) : null}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    to {m.toEmails.join(", ") || "—"} · {formatDateTime(m.internalDate)}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {m.isStarred ? <Star className="size-3.5 text-warn" /> : null}
                <Badge variant="outline">{m.direction === "INBOUND" ? "Received" : "Sent"}</Badge>
              </div>
            </div>
            {m.bodyHtml ? (
              <div
                className="email-body max-w-none text-sm leading-relaxed"
                dangerouslySetInnerHTML={{ __html: m.bodyHtml }}
              />
            ) : (
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">{m.bodyText || m.snippet}</pre>
            )}
            {m.labelIds.length ? (
              <div className="mt-3 flex flex-wrap gap-1">
                {m.labelIds.slice(0, 6).map((l) => (
                  <Badge key={l} variant="outline">
                    {l}
                  </Badge>
                ))}
              </div>
            ) : null}
          </li>
        ))}
      </ol>
    </div>
  );
}

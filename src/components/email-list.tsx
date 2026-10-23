import { useQuery } from "@tanstack/react-query";
import { Paperclip, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { searchEmails } from "@/lib/server/mailbox";
import type { Direction, EmailMessage } from "@/lib/mailpulse/types";
import { formatDateTime } from "@/lib/mailpulse/time";
import { cn, displayName } from "@/lib/utils";

export function EmailExplorer({
  title,
  direction,
  unreadOnly,
}: {
  title: string;
  direction?: Direction;
  unreadOnly?: boolean;
}) {
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  const [unread, setUnread] = useState(Boolean(unreadOnly));
  const navigate = useNavigate();
  const query = useQuery({
    queryKey: ["emails", direction, debouncedQ, unread],
    queryFn: () =>
      searchEmails({
        data: {
          q: debouncedQ || undefined,
          direction: direction ?? "all",
          isUnread: unread || undefined,
          pageSize: 40,
        },
      }),
  });

  const parsed = query.data?.items ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Inbox intelligence"
        title={title}
        description="Search the local index. Gmail remains the source of truth — refresh sync to pull new mail."
      />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="from: to: subject: or any text"
          aria-label="Search messages"
          className="sm:max-w-md"
        />
        <button
          type="button"
          onClick={() => setUnread((v) => !v)}
          aria-pressed={unread}
          className={cn(
            "h-10 rounded-md border px-3 text-sm",
            unread ? "border-primary bg-accent" : "border-border",
          )}
        >
          Unread only
        </button>
      </div>
      {query.isPending ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      ) : parsed.length === 0 ? (
        <EmptyState
          title="No messages in this view"
          body="Synchronize Gmail to populate the local index, or widen your filters."
          actionLabel="Open sync"
          action={() => void navigate({ to: "/sync" })}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {parsed.map((item) => (
            <EmailRow key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}

function EmailRow({ item }: { item: EmailMessage }) {
  return (
    <Link
      to="/threads/$id"
      params={{ id: item.threadId }}
      className={cn(
        "grid grid-cols-[1fr_auto] gap-3 border-b border-border px-4 py-3 last:border-0 hover:bg-secondary/50 md:grid-cols-[minmax(0,220px)_1fr_auto]",
        !item.isRead && "bg-accent/40",
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        {item.isStarred ? <Star className="size-3.5 shrink-0 text-warn" /> : null}
        <span className={cn("truncate text-sm", !item.isRead && "font-medium")}>
          {item.direction === "OUTBOUND"
            ? `To ${item.toEmails[0] || "recipient"}`
            : displayName(item.fromName, null, item.fromEmail)}
        </span>
      </div>
      <div className="col-span-2 min-w-0 md:col-span-1">
        <div className="truncate text-sm">
          {item.subject || "(no subject)"}
          <span className="text-muted-foreground"> — {item.snippet}</span>
        </div>
      </div>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {item.hasAttachments ? <Paperclip className="size-3.5" /> : null}
        <Badge variant="outline">{item.direction === "INBOUND" ? "In" : "Out"}</Badge>
        <span className="tabular-nums">{formatDateTime(item.internalDate)}</span>
      </div>
    </Link>
  );
}

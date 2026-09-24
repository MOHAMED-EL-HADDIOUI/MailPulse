import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { listCampaigns, listTemplates } from "@/lib/server/outreach";
import { listContactLists } from "@/lib/server/contacts";
import { formatDateTime } from "@/lib/mailpulse/time";

const STATUSES = ["all", "DRAFT", "SCHEDULED", "RUNNING", "PAUSED", "COMPLETED", "CANCELLED", "FAILED"];

export const Route = createFileRoute("/_app/campaigns/")({ component: CampaignsPage });

function statusVariant(status: string) {
  if (status === "COMPLETED") return "ok" as const;
  if (status === "FAILED" || status === "CANCELLED") return "danger" as const;
  if (status === "RUNNING" || status === "SCHEDULED") return "accent" as const;
  if (status === "PAUSED") return "warn" as const;
  return "outline" as const;
}

function CampaignsPage() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [status, setStatus] = useState("all");
  const [replyStatus, setReplyStatus] = useState("all");
  const [listId, setListId] = useState("all");
  const [templateId, setTemplateId] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  const lists = useQuery({ queryKey: ["lists"], queryFn: () => listContactLists() });
  const templates = useQuery({ queryKey: ["templates"], queryFn: () => listTemplates() });
  const campaigns = useQuery({
    queryKey: ["campaigns", debouncedQ, status, replyStatus, listId, templateId, from, to],
    queryFn: () =>
      listCampaigns({
        data: {
          q: debouncedQ,
          status,
          replyStatus: replyStatus as "replied" | "unreplied" | "all",
          listId: listId === "all" ? undefined : listId,
          templateId: templateId === "all" ? undefined : templateId,
          from: from || undefined,
          to: to || undefined,
        },
      }),
  });
  const items = campaigns.data ?? [];
  return (
    <div>
      <PageHeader
        eyebrow="Outreach"
        title="Campaigns"
        description="One individualized Gmail message per recipient. Preview, dry-run, draft, then send."
        actions={
          <Button asChild>
            <Link to="/campaigns/new">Create campaign</Link>
          </Button>
        }
      />
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search campaigns" className="mb-3 max-w-md" />
      <div className="mb-4 flex flex-wrap gap-2">
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-36">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {s === "all" ? "Any status" : s.toLowerCase()}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={replyStatus} onValueChange={setReplyStatus}>
          <SelectTrigger className="w-36">
            <SelectValue placeholder="Replies" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any replies</SelectItem>
            <SelectItem value="replied">Replied</SelectItem>
            <SelectItem value="unreplied">No replies</SelectItem>
          </SelectContent>
        </Select>
        <Select value={listId} onValueChange={setListId}>
          <SelectTrigger className="w-44">
            <SelectValue placeholder="Contact list" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any list</SelectItem>
            {(lists.data ?? []).map((l) => (
              <SelectItem key={l.id} value={l.id}>
                {l.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={templateId} onValueChange={setTemplateId}>
          <SelectTrigger className="w-44">
            <SelectValue placeholder="Template" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any template</SelectItem>
            {(templates.data ?? []).map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" aria-label="Created from" />
        <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" aria-label="Created to" />
      </div>
      {items.length === 0 ? (
        <EmptyState
          title="No campaign yet"
          body="Import your contacts and create your first personalized campaign."
          actionLabel="Create campaign"
          action={() => void navigate({ to: "/campaigns/new" })}
        />
      ) : (
        <div className="space-y-3">
          {items.map((c) => {
            const total = Math.max(1, c.totalRecipients);
            const pct = Math.round(((c.sentCount + c.failedCount) / total) * 100);
            return (
              <Link
                key={c.id}
                to="/campaigns/$id"
                params={{ id: c.id }}
                className="block rounded-xl border border-border bg-card px-4 py-4 hover:bg-secondary/40"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-medium">{c.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {c.sentCount} sent · {c.failedCount} failed · {c.repliedCount} replied · {formatDateTime(c.createdAt)}
                    </div>
                  </div>
                  <Badge variant={statusVariant(c.status)}>{c.status}</Badge>
                </div>
                <Progress value={pct} className="mt-3" />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

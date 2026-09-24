import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ConnectorBanner } from "@/components/gmail-status";
import { useGmailAccount } from "@/components/use-gmail-account";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getSyncJobs, startSync } from "@/lib/server/gmail";
import { getSettings, saveSettings } from "@/lib/server/settings";
import { formatDateTime } from "@/lib/mailpulse/time";
import type { SyncDepth } from "@/lib/mailpulse/types";

export const Route = createFileRoute("/_app/sync")({ component: SyncPage });

const DEPTHS: { id: SyncDepth; label: string; hint: string }[] = [
  { id: "30d", label: "Last 30 days", hint: "Fast first look" },
  { id: "90d", label: "Last 90 days", hint: "Recommended" },
  { id: "365d", label: "Last year", hint: "Heavier, still paginated" },
  { id: "all", label: "Everything available", hint: "Respects Gmail quotas" },
];

function SyncPage() {
  const gmail = useGmailAccount();
  const jobs = useQuery({ queryKey: ["sync-jobs"], queryFn: () => getSyncJobs() });
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => getSettings() });
  const client = useQueryClient();
  const sync = useMutation({
    mutationFn: (depth?: SyncDepth) => startSync({ data: { kind: "full", depth } }),
    onSuccess: (res) => {
      void client.invalidateQueries();
      if (!res.ok) return;
    },
  });
  const incremental = useMutation({
    mutationFn: () => startSync({ data: { kind: "incremental" } }),
    onSuccess: () => void client.invalidateQueries(),
  });

  return (
    <div>
      <PageHeader
        eyebrow="Synchronization"
        title="Gmail sync"
        description="Gmail remains the source of truth. PostgreSQL is the local intelligence index — refreshing the dashboard never triggers a full resync."
      />
      <ConnectorBanner />
      <Card className="mb-5">
        <CardHeader>
          <CardTitle>Choose synchronization depth</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2">
          {DEPTHS.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                void saveSettings({ data: { syncDepth: d.id } });
                sync.mutate(d.id);
              }}
              className="rounded-lg border border-border px-4 py-3 text-left hover:bg-secondary"
            >
              <div className="text-sm font-medium">{d.label}</div>
              <div className="text-xs text-muted-foreground">{d.hint}</div>
            </button>
          ))}
        </CardContent>
      </Card>
      <div className="mb-5 flex flex-wrap gap-2">
        <Button onClick={() => sync.mutate(settings.data?.syncDepth)} disabled={sync.isPending}>
          {sync.isPending ? "Syncing…" : "Full sync"}
        </Button>
        <Button variant="outline" onClick={() => incremental.mutate()} disabled={incremental.isPending}>
          Incremental sync
        </Button>
      </div>
      <div className="rounded-xl border border-border bg-card">
        {(jobs.data ?? []).length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">No sync jobs yet.</p>
        ) : (
          (jobs.data ?? []).map((job) => (
            <div key={job.id} className="flex items-center justify-between border-b border-border px-4 py-3 last:border-0">
              <div>
                <div className="text-sm">
                  {job.kind} · {job.messagesSynced} messages
                </div>
                <div className="text-xs text-muted-foreground">{formatDateTime(job.startedAt)}</div>
              </div>
              <Badge variant={job.status === "ok" ? "ok" : job.status === "running" ? "accent" : "danger"}>
                {job.status}
              </Badge>
            </div>
          ))
        )}
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        Connected as {gmail.data?.googleEmail || "—"}. Last Gmail success {formatDateTime(gmail.data?.lastGmailOkAt)}.
      </p>
    </div>
  );
}

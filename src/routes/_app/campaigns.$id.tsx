import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  controlCampaign,
  dryRunCampaign,
  getCampaign,
  tickCampaign,
} from "@/lib/server/outreach";
import { formatDuration } from "@/lib/mailpulse/time";
import type { CampaignRecipient } from "@/lib/mailpulse/types";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/campaigns/$id")({ component: CampaignDetail });

function CampaignDetail() {
  const { id } = Route.useParams();
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["campaign", id],
    queryFn: () => getCampaign({ data: { id } }),
    refetchInterval: (q) => (q.state.data?.campaign?.status === "RUNNING" ? 2500 : 12_000),
  });
  const campaign = query.data?.campaign;
  const recipients = query.data?.recipients ?? [];
  const [filter, setFilter] = useState("all");
  const [preview, setPreview] = useState<CampaignRecipient | null>(null);
  const [schedule, setSchedule] = useState("");

  const control = useMutation({
    mutationFn: (action: "send" | "draft" | "pause" | "resume" | "cancel" | "schedule") =>
      controlCampaign({
        data: { id, action, scheduledAt: schedule ? new Date(schedule).toISOString() : undefined },
      }),
    onSuccess: (c) => {
      void client.invalidateQueries({ queryKey: ["campaign", id] });
      toast(`Campaign ${c.status.toLowerCase()}`);
    },
    onError: (err) => toast(err instanceof Error ? err.message : "Campaign action failed"),
  });
  const dry = useMutation({
    mutationFn: () => dryRunCampaign({ data: { id } }),
    onSuccess: (res) =>
      toast(`Dry run: ${res.valid} valid, ${res.skipped} skipped, ${res.invalid} invalid. No emails sent.`),
  });

  useEffect(() => {
    if (campaign?.status !== "RUNNING") return;
    const t = window.setInterval(() => {
      void tickCampaign({ data: { id } }).then(() => {
        void client.invalidateQueries({ queryKey: ["campaign", id] });
      });
    }, Math.max(2500, campaign.delayMs || 8000));
    return () => window.clearInterval(t);
  }, [campaign?.status, campaign?.delayMs, id, client]);

  if (!campaign) {
    return <PageHeader title="Campaign" description="Loading or not found." />;
  }

  const total = Math.max(1, campaign.totalRecipients);
  const pct = Math.round((campaign.sentCount / total) * 100);
  const filtered = recipients.filter((r) => (filter === "all" ? true : r.status === filter));
  const valid = recipients.filter((r) => r.status === "PENDING" || r.status === "SENT" || r.status === "DRAFTED").length;

  return (
    <div>
      <PageHeader
        eyebrow="Campaign review"
        title={campaign.name}
        description="You must explicitly confirm before any Gmail send. Each row is a separate message."
        actions={
          <>
            <Button variant="outline" onClick={() => dry.mutate()}>
              Dry run
            </Button>
            {campaign.status === "RUNNING" ? (
              <Button variant="outline" onClick={() => control.mutate("pause")}>
                Pause
              </Button>
            ) : campaign.status === "PAUSED" ? (
              <Button onClick={() => control.mutate("resume")}>Resume</Button>
            ) : campaign.status === "COMPLETED" || campaign.status === "CANCELLED" ? null : (
              <>
                <Button variant="outline" onClick={() => control.mutate("draft")}>
                  Generate drafts
                </Button>
                <Button onClick={() => control.mutate("send")}>Send campaign</Button>
              </>
            )}
            {campaign.status !== "CANCELLED" && campaign.status !== "COMPLETED" ? (
              <Button variant="ghost" onClick={() => control.mutate("cancel")}>
                Cancel
              </Button>
            ) : null}
          </>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="Recipients" value={campaign.totalRecipients} />
        <Stat label="Valid / pending" value={valid} />
        <Stat label="Sent" value={campaign.sentCount} />
        <Stat label="Failed" value={campaign.failedCount} />
        <Stat label="Replied" value={campaign.repliedCount} />
      </div>

      <Card className="mb-5">
        <CardHeader>
          <CardTitle>
            {campaign.sentCount} / {campaign.totalRecipients} sent · {pct}%
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Progress value={pct} />
          <p className="mt-2 text-xs text-muted-foreground">
            Delay {Math.round(campaign.delayMs / 1000)}s between messages · max {campaign.maxRecipients} · mode {campaign.sendMode}
            {campaign.fromIdentity ? ` · from ${campaign.fromIdentity}` : ""}
          </p>
          {campaign.status !== "RUNNING" && campaign.status !== "COMPLETED" ? (
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <Input type="datetime-local" value={schedule} onChange={(e) => setSchedule(e.target.value)} />
              <Button variant="outline" onClick={() => control.mutate("schedule")}>
                Schedule
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Tabs value={filter} onValueChange={setFilter}>
        <TabsList>
          {["all", "PENDING", "SENT", "FAILED", "REPLIED", "SKIPPED", "DRAFTED"].map((s) => (
            <TabsTrigger key={s} value={s}>
              {s === "all" ? "All" : s.toLowerCase()}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="mt-3 overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-border text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">Recipient</th>
              <th className="px-4 py-2 font-medium">Subject</th>
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2 font-medium">Preview</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id} className="border-b border-border last:border-0">
                <td className="px-4 py-2">
                  <div>{[r.firstName, r.lastName].filter(Boolean).join(" ") || r.email}</div>
                  <div className="font-mono text-xs text-muted-foreground">{r.email}</div>
                </td>
                <td className="px-4 py-2">{r.personalizedSubject}</td>
                <td className="px-4 py-2">
                  <Badge variant="outline">{r.status}</Badge>
                  {r.replyDetectedAt ? (
                    <div className="mt-1 text-[11px] text-muted-foreground">
                      Detected reply {formatDuration(new Date(r.replyDetectedAt).getTime() - new Date(r.sentAt || r.replyDetectedAt).getTime())} later
                    </div>
                  ) : null}
                  {r.errorMessage ? (
                    <div className="mt-1 max-w-xs text-[11px] text-destructive">{r.errorMessage}</div>
                  ) : null}
                </td>
                <td className="px-4 py-2">
                  <Button size="sm" variant="ghost" onClick={() => setPreview(r)}>
                    Open
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={Boolean(preview)} onOpenChange={() => setPreview(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{preview?.personalizedSubject}</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">{preview?.email}</p>
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap font-sans text-sm leading-relaxed">
            {preview?.personalizedBody}
          </pre>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="mt-1 font-mono text-2xl tabular-nums">{value}</div>
    </div>
  );
}

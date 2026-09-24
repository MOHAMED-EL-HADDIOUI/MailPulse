import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ConnectorBanner } from "@/components/gmail-status";
import { useGmailAccount } from "@/components/use-gmail-account";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getGreeting, formatRelative } from "@/lib/mailpulse/time";
import {
  getActivity,
  getDashboardSummary,
  getLabelDistribution,
  getResponseStats,
  getTopPeople,
} from "@/lib/server/analytics";
import { getSettings } from "@/lib/server/settings";
import { startSync } from "@/lib/server/gmail";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import { useState } from "react";

export const Route = createFileRoute("/_app/")({ component: Overview });

function Overview() {
  const user = useCurrentUser();
  const gmail = useGmailAccount();
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => getSettings(), retry: false });
  const tz = settings.data?.timezone ?? "Africa/Casablanca";
  const name =
    gmail.data?.displayName?.split(" ")[0] ||
    user?.displayName?.split(" ")[0] ||
    "there";
  const [days, setDays] = useState(30);
  const summary = useQuery({ queryKey: ["summary"], queryFn: () => getDashboardSummary(), retry: false });
  const activity = useQuery({
    queryKey: ["activity", days],
    queryFn: () => getActivity({ data: { days } }),
    retry: false,
  });
  const senders = useQuery({
    queryKey: ["people", "INBOUND"],
    queryFn: () => getTopPeople({ data: { direction: "INBOUND" } }),
    retry: false,
  });
  const recipients = useQuery({
    queryKey: ["people", "OUTBOUND"],
    queryFn: () => getTopPeople({ data: { direction: "OUTBOUND" } }),
    retry: false,
  });
  const labels = useQuery({ queryKey: ["labels"], queryFn: () => getLabelDistribution(), retry: false });
  const response = useQuery({ queryKey: ["response"], queryFn: () => getResponseStats(), retry: false });
  const client = useQueryClient();
  const sync = useMutation({
    mutationFn: () => startSync({ data: { kind: "incremental" } }),
    onSuccess: () => void client.invalidateQueries(),
  });
  const s = summary.data;

  return (
    <div>
      <PageHeader
        eyebrow="Gmail intelligence"
        title={`${getGreeting(tz)}, ${name}`}
        description={`Last synchronized: ${formatRelative(gmail.data?.lastSyncAt)} · ${gmail.data?.googleEmail || "Gmail not connected"}`}
        actions={
          <Button onClick={() => sync.mutate()} disabled={sync.isPending}>
            {sync.isPending ? "Syncing…" : "Sync now"}
          </Button>
        }
      />
      <ConnectorBanner />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Total emails" value={s?.totalEmails} href="/inbox" />
        <Kpi label="Received" value={s?.received} href="/inbox" />
        <Kpi label="Sent" value={s?.sent} href="/sent" />
        <Kpi label="Unread" value={s?.unread} href="/inbox" />
        <Kpi label="Threads" value={s?.threads} href="/threads" />
        <Kpi label="Contacts" value={s?.contacts} href="/contacts" />
      </div>

      <Card className="mb-5">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Email activity</CardTitle>
            <p className="text-xs text-muted-foreground">Received vs sent from the local Gmail index</p>
          </div>
          <Tabs value={String(days)} onValueChange={(v) => setDays(Number(v))}>
            <TabsList>
              {[7, 30, 90, 180, 365].map((d) => (
                <TabsTrigger key={d} value={String(d)}>
                  {d < 180 ? `${d}d` : d === 180 ? "6m" : "1y"}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </CardHeader>
        <CardContent className="h-64">
          {activity.isPending ? (
            <Skeleton className="h-full rounded-lg" />
          ) : (activity.data ?? []).length === 0 ? (
            <p className="grid h-full place-items-center text-sm text-muted-foreground">
              No synchronized activity yet.
            </p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={activity.data}>
                <CartesianGrid stroke="var(--mp-border)" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: "var(--mp-fg-subtle)" }} hide={days > 90} />
                <YAxis tick={{ fontSize: 11, fill: "var(--mp-fg-subtle)" }} width={28} />
                <RTooltip
                  contentStyle={{
                    background: "var(--mp-bg-elevated)",
                    border: "1px solid var(--mp-border)",
                    borderRadius: 12,
                  }}
                />
                <Area type="monotone" dataKey="received" stroke="var(--mp-chart-in)" fill="var(--mp-chart-in)" fillOpacity={0.18} />
                <Area type="monotone" dataKey="sent" stroke="var(--mp-chart-out)" fill="var(--mp-chart-out)" fillOpacity={0.16} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <PeopleCard title="Top senders" rows={senders.data} empty="Inbound senders appear after sync." />
        <PeopleCard title="Top recipients" rows={recipients.data} empty="Outbound recipients appear after you send mail." />
        <Card>
          <CardHeader>
            <CardTitle>Labels</CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            {(labels.data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Label distribution is computed from synchronized mail.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={labels.data} layout="vertical" margin={{ left: 24 }}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="name" width={80} tick={{ fontSize: 11, fill: "var(--mp-fg-muted)" }} />
                  <Bar dataKey="count" fill="var(--mp-chart-in)" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Response analytics</CardTitle>
            <p className="text-xs text-muted-foreground">Inferred from thread direction, not Gmail intent.</p>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3">
            <Stat label="Outbound conversations" value={response.data?.outbound} />
            <Stat label="With a detected reply" value={response.data?.conversationsWithReply} />
            <Stat label="Reply rate" value={response.data ? `${response.data.replyRate}%` : "—"} />
            <Stat
              label="Avg reply delay"
              value={
                response.data?.avgReplyDelayHours != null
                  ? `${response.data.avgReplyDelayHours}h`
                  : "—"
              }
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Kpi({ label, value, href }: { label: string; value?: number; href: string }) {
  return (
    <Link
      to={href}
      className="rounded-xl border border-border bg-card px-4 py-3 shadow-[var(--shadow-soft)] transition-colors hover:bg-secondary/50"
    >
      <div className="text-[11px] tracking-wide text-muted-foreground uppercase">{label}</div>
      <div className="mt-1 font-mono text-2xl tabular-nums">
        {value == null ? "—" : value.toLocaleString()}
      </div>
    </Link>
  );
}

function Stat({ label, value }: { label: string; value?: string | number }) {
  return (
    <div className="rounded-lg bg-secondary/70 px-3 py-3">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="mt-1 font-mono text-xl tabular-nums">{value ?? "—"}</div>
    </div>
  );
}

function PeopleCard({
  title,
  rows,
  empty,
}: {
  title: string;
  rows?: { name: string; email?: string; count: number }[];
  empty: string;
}) {
  const navigate = useNavigate();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {!rows?.length ? (
          <p className="text-sm text-muted-foreground">{empty}</p>
        ) : (
          <ul className="space-y-2">
            {rows.map((row) => (
              <li key={row.email || row.name}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between rounded-md px-1 py-1 text-left hover:bg-secondary"
                  onClick={() =>
                    void navigate({
                      to: "/inbox",
                      search: { q: row.email || row.name },
                    })
                  }
                >
                  <span className="min-w-0 truncate text-sm">{row.name}</span>
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">{row.count}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

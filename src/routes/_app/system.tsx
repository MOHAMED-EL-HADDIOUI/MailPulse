import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getSystemHealth } from "@/lib/server/analytics";
import { useGmailAccount } from "@/components/use-gmail-account";
import { formatDateTime } from "@/lib/mailpulse/time";

export const Route = createFileRoute("/_app/system")({ component: SystemPage });

function SystemPage() {
  const health = useQuery({ queryKey: ["health"], queryFn: () => getSystemHealth() });
  const gmail = useGmailAccount();
  const h = health.data;
  return (
    <div>
      <PageHeader title="System health" description="Personal admin surface — Gmail, database, and campaign queue." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Tile title="Gmail API" value={String(h?.gmail ?? "—")} detail={gmail.data?.googleEmail ?? ""} />
        <Tile title="Database" value={String(h?.database ?? "—")} detail="Postgres / PGLite" />
        <Tile title="Last sync" value={formatDateTime(h?.lastSyncAt)} />
        <Tile title="Last Gmail success" value={formatDateTime(h?.lastGmailOkAt)} />
        <Tile title="Campaign jobs" value={String(h?.campaignJobs ?? 0)} />
        <Tile title="Queued recipients" value={String(h?.queuedRecipients ?? 0)} />
      </div>
      {h?.lastError ? (
        <p className="mt-4 text-sm text-destructive">{h.lastError}</p>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">
          Tokens never appear here. Connector credentials stay on the Grok gate.
        </p>
      )}
    </div>
  );
}

function Tile({ title, value, detail }: { title: string; value: string; detail?: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="font-mono text-lg">{value}</div>
        {detail ? <div className="text-xs text-muted-foreground">{detail}</div> : null}
      </CardContent>
    </Card>
  );
}

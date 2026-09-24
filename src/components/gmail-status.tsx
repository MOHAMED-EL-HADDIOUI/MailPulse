import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { redirectToLoginIfRequired } from "@/lib/app-data";
import { startSync } from "@/lib/server/gmail";
import { cn } from "@/lib/utils";
import { formatRelative } from "@/lib/mailpulse/time";
import { Button } from "@/components/ui/button";
import { useGmailAccount } from "@/components/use-gmail-account";

export function GmailStatusChip() {
  const { data, isPending, isError } = useGmailAccount();
  const connected = data?.connected && data.connector.kind === "ok";
  return (
    <div
      className={cn(
        "hidden items-center gap-2 rounded-full border border-border px-2.5 py-1 text-xs sm:flex",
        connected ? "text-ok" : "text-muted-foreground",
      )}
    >
      <span className={cn("size-1.5 rounded-full", connected ? "bg-ok" : "bg-warn")} />
      <Mail className="size-3.5" />
      {isPending ? "Checking Gmail" : isError ? "Sign-in required" : connected ? data.googleEmail : "Gmail offline"}
    </div>
  );
}

export function ConnectorBanner() {
  const { data, refetch } = useGmailAccount();
  const client = useQueryClient();
  const sync = useMutation({
    mutationFn: () => startSync({ data: { kind: "full" } }),
    onSuccess: () => {
      void client.invalidateQueries();
    },
  });

  if (!data) return null;
  const c = data.connector;
  if (c.kind === "ok" && data.connected) return null;

  if (c.kind === "pending") {
    return (
      <div className="mb-4 rounded-xl border border-border bg-card px-4 py-3 text-sm">
        Connecting to your Gmail… the preview is waiting for the connector grant.
      </div>
    );
  }
  if (c.kind === "login") {
    return (
      <div className="mb-4 flex flex-col gap-3 rounded-xl border border-border bg-card px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-sm font-medium">Continue with Grok to load Gmail</div>
          <p className="text-sm text-muted-foreground">{c.message}</p>
        </div>
        <Button
          onClick={() => {
            const redirected = redirectToLoginIfRequired({
              ok: false,
              data: null,
              loginRequired: true,
              loginUrl: c.loginUrl,
            });
            if (!redirected) void refetch();
          }}
        >
          Continue with Grok
        </Button>
      </div>
    );
  }
  if (c.kind === "not_connected") {
    return (
      <div className="mb-4 rounded-xl border border-border bg-card px-4 py-4">
        <div className="text-sm font-medium">Connect Gmail in Grok</div>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          MailPulse reads your mailbox through the Grok Gmail connector. Open Grok Connectors,
          authorize Gmail, then sync from here. Contacts, templates, and dry-run campaigns still work locally.
        </p>
        <Button className="mt-3" variant="secondary" onClick={() => void refetch()}>
          Check connection
        </Button>
      </div>
    );
  }
  return (
    <div className="mb-4 rounded-xl border border-border bg-card px-4 py-4">
      <div className="text-sm font-medium">Gmail is not synchronized yet</div>
      <p className="mt-1 text-sm text-muted-foreground">
        {c.kind === "error" ? c.message : "Connect Gmail, then run the first sync."}
        {data.lastSyncAt ? ` Last attempt ${formatRelative(data.lastSyncAt)}.` : null}
      </p>
      <div className="mt-3 flex gap-2">
        <Button onClick={() => sync.mutate()} disabled={sync.isPending}>
          {sync.isPending ? "Syncing…" : "Sync now"}
        </Button>
        <Button variant="outline" onClick={() => void refetch()}>
          Recheck
        </Button>
      </div>
    </div>
  );
}

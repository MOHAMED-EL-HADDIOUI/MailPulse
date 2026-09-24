import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/tabs";
import { ConnectorBanner } from "@/components/gmail-status";
import { useGmailAccount } from "@/components/use-gmail-account";
import { LOCALES, useLocale } from "@/lib/i18n";
import { getSettings, saveSettings } from "@/lib/server/settings";
import { listSignatures, saveSignature } from "@/lib/server/outreach";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/settings")({ component: SettingsPage });

function SettingsPage() {
  const gmail = useGmailAccount();
  const { locale, setLocale, t } = useLocale();
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => getSettings() });
  const signatures = useQuery({ queryKey: ["signatures"], queryFn: () => listSignatures() });
  const client = useQueryClient();
  const [form, setForm] = useState(settings.data);
  useEffect(() => {
    if (settings.data) setForm(settings.data);
  }, [settings.data]);
  const save = useMutation({
    mutationFn: () => saveSettings({ data: form ?? {} }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["settings"] });
      toast("Settings saved");
    },
  });
  const [sigName, setSigName] = useState("Professional");
  const [sigBody, setSigBody] = useState("");
  const addSig = useMutation({
    mutationFn: () => saveSignature({ data: { name: sigName, body: sigBody, isDefault: true } }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["signatures"] }),
  });

  if (!form) return <PageHeader title="Settings" description="Loading…" />;

  return (
    <div>
      <PageHeader title="Settings" description="Sending limits, sync depth, identity, and privacy. No third-party analytics." />
      <ConnectorBanner />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Gmail</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>Status: {gmail.data?.connected ? "Connected" : "Not connected"}</p>
            <p className="text-muted-foreground">{gmail.data?.googleEmail || "Authorize Gmail in Grok Connectors."}</p>
            <Link to="/sync" className="text-sm underline">
              Open sync
            </Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Sending</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <Num label="Delay between messages (ms)" value={form.sendDelayMs} onChange={(v) => setForm({ ...form, sendDelayMs: v })} />
            <Num label="Maximum campaign size" value={form.maxCampaignSize} onChange={(v) => setForm({ ...form, maxCampaignSize: v })} />
            <Num label="Retry count" value={form.retryCount} onChange={(v) => setForm({ ...form, retryCount: v })} />
            <Field label="Default sender name" value={form.senderName ?? ""} onChange={(v) => setForm({ ...form, senderName: v })} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Synchronization</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <Field label="Sync depth" value={form.syncDepth} onChange={(v) => setForm({ ...form, syncDepth: v as typeof form.syncDepth })} />
            <Num label="Sync interval (minutes)" value={form.syncIntervalMin} onChange={(v) => setForm({ ...form, syncIntervalMin: v })} />
            <div className="flex items-center justify-between">
              <Label>Auto sync</Label>
              <Switch checked={form.autoSync} onCheckedChange={(v) => setForm({ ...form, autoSync: v })} />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>AI & privacy</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <Label>Allow xAI personalization</Label>
                <p className="text-xs text-muted-foreground">
                  Off by default. When on, only the facts you provide are sent, and only when you click Generate.
                </p>
              </div>
              <Switch checked={form.aiOptIn} onCheckedChange={(v) => setForm({ ...form, aiOptIn: v })} />
            </div>
            <Field label="Timezone" value={form.timezone} onChange={(v) => setForm({ ...form, timezone: v })} />
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
          </CardHeader>
          <CardContent className="grid max-w-sm gap-1">
            <Label>{t("settings.language")}</Label>
            <Select value={locale} onValueChange={(v) => setLocale(v as typeof locale)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LOCALES.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{t("settings.languageHelp")}</p>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Signatures</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">
            <div className="space-y-2">
              {(signatures.data ?? []).map((s) => (
                <div key={s.id} className="rounded-lg border border-border px-3 py-2 text-sm">
                  <div className="font-medium">{s.name}{s.isDefault ? " · default" : ""}</div>
                  <pre className="mt-1 whitespace-pre-wrap font-sans text-xs text-muted-foreground">{s.body}</pre>
                </div>
              ))}
            </div>
            <div className="grid gap-2">
              <Input value={sigName} onChange={(e) => setSigName(e.target.value)} />
              <Textarea value={sigBody} onChange={(e) => setSigBody(e.target.value)} />
              <Button variant="outline" onClick={() => addSig.mutate()}>
                Save signature
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
      <Button className="mt-5" onClick={() => save.mutate()}>
        Save settings
      </Button>
      <p className="mt-4 text-sm">
        <Link to="/system" className="underline">
          System health
        </Link>
      </p>
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="grid gap-1">
      <Label>{label}</Label>
      <Input value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
function Num({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="grid gap-1">
      <Label>{label}</Label>
      <Input type="number" value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

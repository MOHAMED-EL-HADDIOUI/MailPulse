import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { listContactLists } from "@/lib/server/contacts";
import { listTemplates, saveCampaign } from "@/lib/server/outreach";
import { listSendAsIdentities } from "@/lib/server/gmail";
import { getSettings } from "@/lib/server/settings";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/campaigns/new")({
  validateSearch: (s: Record<string, unknown>): { listId?: string } => ({
    listId: typeof s.listId === "string" ? s.listId : undefined,
  }),
  component: NewCampaign,
});

function NewCampaign() {
  const { listId: presetList } = Route.useSearch();
  const lists = useQuery({ queryKey: ["lists"], queryFn: () => listContactLists() });
  const templates = useQuery({ queryKey: ["templates"], queryFn: () => listTemplates() });
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => getSettings() });
  const sendAs = useQuery({ queryKey: ["send-as"], queryFn: () => listSendAsIdentities() });
  const [name, setName] = useState("");
  const [listId, setListId] = useState(presetList ?? "");
  const [templateId, setTemplateId] = useState("");
  const [mode, setMode] = useState<"send" | "draft" | "dry_run">("send");
  const [fromIdentity, setFromIdentity] = useState("");
  const navigate = useNavigate();
  const save = useMutation({
    mutationFn: () =>
      saveCampaign({
        data: {
          name,
          listId,
          templateId,
          sendMode: mode === "dry_run" ? "send" : mode,
          delayMs: settings.data?.sendDelayMs,
          maxRecipients: settings.data?.maxCampaignSize,
          fromIdentity: fromIdentity || null,
        },
      }),
    onSuccess: (campaign) => {
      toast("Campaign generated — review every personalized message before sending.");
      void navigate({ to: "/campaigns/$id", params: { id: campaign.id } });
    },
    onError: (err) => toast(err instanceof Error ? err.message : "Could not create campaign"),
  });

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader
        eyebrow="New campaign"
        title="Personalized outreach"
        description="Choose a list and template. MailPulse generates one unique email per contact — never a BCC blast."
      />
      <form
        className="grid gap-4 rounded-xl border border-border bg-card p-5"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <div className="grid gap-1">
          <Label>Campaign name</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Recruiter outreach — September" />
        </div>
        <div className="grid gap-1">
          <Label>Contact list</Label>
          <Select value={listId} onValueChange={setListId}>
            <SelectTrigger>
              <SelectValue placeholder="Select a list" />
            </SelectTrigger>
            <SelectContent>
              {(lists.data ?? []).map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.name} ({l.memberCount})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1">
          <Label>Template</Label>
          <Select value={templateId} onValueChange={setTemplateId}>
            <SelectTrigger>
              <SelectValue placeholder="Select a template" />
            </SelectTrigger>
            <SelectContent>
              {(templates.data ?? []).map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1">
          <Label>From</Label>
          <Select value={fromIdentity} onValueChange={setFromIdentity}>
            <SelectTrigger>
              <SelectValue placeholder="Default sender identity" />
            </SelectTrigger>
            <SelectContent>
              {(sendAs.data?.identities ?? []).map((identity) => (
                <SelectItem key={identity.email} value={identity.email}>
                  {identity.displayName ? `${identity.displayName} <${identity.email}>` : identity.email}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Only identities Gmail authorized for this connection are offered.
          </p>
        </div>
        <div className="grid gap-1">
          <Label>Mode</Label>          <Select value={mode} onValueChange={(v) => setMode(v as typeof mode)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="send">Send individually through Gmail</SelectItem>
              <SelectItem value="draft">Generate Gmail drafts only</SelectItem>
              <SelectItem value="dry_run">Dry run (no Gmail writes)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button type="submit" disabled={save.isPending || !name || !listId || !templateId}>
          Generate personalized emails
        </Button>
      </form>
    </div>
  );
}

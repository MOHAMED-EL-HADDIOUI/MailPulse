import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { TEMPLATE_VARS } from "@/lib/mailpulse/types";
import { knownAndUnknownVariables, renderPersonalized } from "@/lib/mailpulse/template";
import { deleteTemplate, duplicateTemplate, listTemplates, saveTemplate } from "@/lib/server/outreach";
import { generatePersonalization } from "@/lib/server/settings";
import { toast } from "sonner";

export function TemplateEditor({ id }: { id?: string }) {
  const templates = useQuery({ queryKey: ["templates"], queryFn: () => listTemplates() });
  const existing = templates.data?.find((t) => t.id === id);
  const [name, setName] = useState(existing?.name ?? "");
  const [subject, setSubject] = useState(existing?.subjectTemplate ?? "");
  const [body, setBody] = useState(existing?.bodyTemplate ?? "");
  const [preview, setPreview] = useState({
    first_name: "John",
    last_name: "Adeyemi",
    company: "Acme",
    position: "CTO",
    email: "john@example.com",
    custom_message: "I noticed your recent AI initiative.",
    sender_name: "Mohamed",
  });
  const navigate = useNavigate();
  const client = useQueryClient();

  useEffect(() => {
    if (!existing) return;
    setName(existing.name);
    setSubject(existing.subjectTemplate);
    setBody(existing.bodyTemplate);
  }, [existing]);

  const vars = useMemo(() => knownAndUnknownVariables(`${subject}\n${body}`), [subject, body]);
  const rendered = renderPersonalized({ subject, body, vars: preview });

  const save = useMutation({
    mutationFn: () =>
      saveTemplate({
        data: { id, name, subjectTemplate: subject, bodyTemplate: body },
      }),
    onSuccess: (tpl) => {
      void client.invalidateQueries({ queryKey: ["templates"] });
      toast("Template saved");
      if (!id) void navigate({ to: "/templates/$id", params: { id: tpl.id } });
    },
  });
  const dup = useMutation({
    mutationFn: () => duplicateTemplate({ data: { id: id! } }),
    onSuccess: (tpl) => void navigate({ to: "/templates/$id", params: { id: tpl.id } }),
  });
  const remove = useMutation({
    mutationFn: () => deleteTemplate({ data: { id: id! } }),
    onSuccess: () => void navigate({ to: "/templates" }),
  });
  const ai = useMutation({
    mutationFn: () =>
      generatePersonalization({
        data: {
          action: "intro",
          company: preview.company,
          position: preview.position,
          firstName: preview.first_name,
          notes: "Only use these facts.",
        },
      }),
    onSuccess: (res) => {
      if (!res.ok) {
        toast(res.error);
        return;
      }
      setPreview((p) => ({ ...p, custom_message: res.text }));
    },
  });

  return (
    <div>
      <PageHeader
        title={id ? "Edit template" : "New template"}
        description="Each campaign recipient gets a separately rendered Gmail message. Never CC/BCC a list."
        actions={
          <>
            {id ? (
              <>
                <Button variant="outline" onClick={() => dup.mutate()}>
                  Duplicate
                </Button>
                <Button variant="outline" onClick={() => remove.mutate()}>
                  Delete
                </Button>
              </>
            ) : null}
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              Save template
            </Button>
          </>
        }
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-3">
          <div className="grid gap-1">
            <Label htmlFor="template-name">Template name</Label>
            <Input id="template-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="template-subject">Subject</Label>
            <Input id="template-subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="template-body">Body</Label>
            <Textarea id="template-body" className="min-h-72 font-mono text-[13px]" value={body} onChange={(e) => setBody(e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-1">
            {TEMPLATE_VARS.map((v) => (
              <button
                key={v}
                type="button"
                className="rounded-full bg-secondary px-2 py-1 font-mono text-[11px]"
                onClick={() => setBody((b) => `${b}{{${v}}}`)}
              >
                {`{{${v}}}`}
              </button>
            ))}
          </div>
          {vars.unknown.length ? (
            <p className="text-sm text-destructive">Unknown variables: {vars.unknown.join(", ")}</p>
          ) : null}
        </div>
        <div className="space-y-3">
          <Card>
            <CardHeader>
              <CardTitle>Preview sample</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {TEMPLATE_VARS.map((v) => (
                <div key={v} className="grid grid-cols-[140px_1fr] items-center gap-2">
                  <Label>{v}</Label>
                  <Input
                    value={preview[v] ?? ""}
                    onChange={(e) => setPreview((p) => ({ ...p, [v]: e.target.value }))}
                  />
                </div>
              ))}
              <Button variant="outline" onClick={() => ai.mutate()} disabled={ai.isPending}>
                Generate personalization
              </Button>
              <p className="text-xs text-muted-foreground">
                AI only uses the facts you type here. Enable it in Settings first.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{rendered.subject || "Subject preview"}</CardTitle>
            </CardHeader>
            <CardContent>
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">{rendered.body}</pre>
              {rendered.missing.length ? (
                <p className="mt-3 text-sm text-destructive">Missing {rendered.missing.join(", ")}</p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

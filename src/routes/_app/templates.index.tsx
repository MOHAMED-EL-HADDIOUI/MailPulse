import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { listTemplates } from "@/lib/server/outreach";
import { extractVariables } from "@/lib/mailpulse/template";

export const Route = createFileRoute("/_app/templates/")({ component: TemplatesPage });

function TemplatesPage() {
  const templates = useQuery({ queryKey: ["templates"], queryFn: () => listTemplates() });
  return (
    <div>
      <PageHeader
        eyebrow="Writing"
        title="Templates"
        description="Variables such as {{first_name}} and {{company}} render uniquely per recipient."
        actions={
          <Button asChild>
            <Link to="/templates/new">New template</Link>
          </Button>
        }
      />
      {(templates.data ?? []).length === 0 ? (
        <EmptyState title="No templates yet" body="Create a reusable subject and body with personalization variables." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {(templates.data ?? []).map((t) => (
            <Link key={t.id} to="/templates/$id" params={{ id: t.id }}>
              <Card className="h-full hover:bg-secondary/40">
                <CardContent className="py-5">
                  <div className="text-sm font-medium">{t.name}</div>
                  <div className="mt-1 truncate text-sm text-muted-foreground">{t.subjectTemplate}</div>
                  <div className="mt-3 flex flex-wrap gap-1 font-mono text-[11px] text-muted-foreground">
                    {extractVariables(`${t.subjectTemplate} ${t.bodyTemplate}`).map((v) => (
                      <span key={v} className="rounded-full bg-secondary px-2 py-0.5">
                        {`{{${v}}}`}
                      </span>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

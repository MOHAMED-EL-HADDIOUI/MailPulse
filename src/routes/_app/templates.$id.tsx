import { createFileRoute } from "@tanstack/react-router";
import { TemplateEditor } from "@/components/template-editor";

export const Route = createFileRoute("/_app/templates/$id")({
  component: TemplateEditPage,
});

function TemplateEditPage() {
  const { id } = Route.useParams();
  return <TemplateEditor id={id} />;
}

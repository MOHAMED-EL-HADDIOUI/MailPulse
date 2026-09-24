import { createFileRoute } from "@tanstack/react-router";
import { TemplateEditor } from "@/components/template-editor";

export const Route = createFileRoute("/_app/templates/new")({
  component: () => <TemplateEditor />,
});

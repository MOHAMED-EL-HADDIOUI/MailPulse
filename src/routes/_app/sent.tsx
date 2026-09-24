import { createFileRoute } from "@tanstack/react-router";
import { EmailExplorer } from "@/components/email-list";

export const Route = createFileRoute("/_app/sent")({
  component: () => <EmailExplorer title="Sent" direction="OUTBOUND" />,
});

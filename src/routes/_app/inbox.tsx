import { createFileRoute } from "@tanstack/react-router";
import { EmailExplorer } from "@/components/email-list";

export const Route = createFileRoute("/_app/inbox")({
  validateSearch: (search: Record<string, unknown>): { q?: string; unread?: boolean } => ({
    q: typeof search.q === "string" ? search.q : undefined,
    unread: search.unread === "1" || search.unread === true ? true : undefined,
  }),
  component: InboxPage,
});

function InboxPage() {
  const { unread } = Route.useSearch();
  return <EmailExplorer title="Inbox" unreadOnly={unread} />;
}

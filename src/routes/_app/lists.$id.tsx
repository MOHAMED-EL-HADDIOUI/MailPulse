import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { deleteContactList, listContactLists, listContacts, setListMembers } from "@/lib/server/contacts";
import { displayName } from "@/lib/utils";
import { useNavigate } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/lists/$id")({ component: ListDetail });

function ListDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const lists = useQuery({ queryKey: ["lists"], queryFn: () => listContactLists() });
  const members = useQuery({
    queryKey: ["contacts", "list", id],
    queryFn: () => listContacts({ data: { listId: id } }),
  });
  const all = useQuery({ queryKey: ["contacts", ""], queryFn: () => listContacts({ data: {} }) });
  const list = lists.data?.find((l) => l.id === id);
  const remove = useMutation({
    mutationFn: (contactId: string) =>
      setListMembers({ data: { listId: id, contactIds: [contactId], mode: "remove" } }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["contacts"] });
      void client.invalidateQueries({ queryKey: ["lists"] });
    },
  });
  const add = useMutation({
    mutationFn: (contactId: string) =>
      setListMembers({ data: { listId: id, contactIds: [contactId], mode: "add" } }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["contacts"] });
      void client.invalidateQueries({ queryKey: ["lists"] });
    },
  });
  const destroy = useMutation({
    mutationFn: () => deleteContactList({ data: { id } }),
    onSuccess: () => void navigate({ to: "/lists" }),
  });

  const memberIds = new Set((members.data ?? []).map((m) => m.id));

  return (
    <div>
      <PageHeader
        eyebrow="List"
        title={list?.name || "List"}
        description={list?.description || `${members.data?.length ?? 0} members`}
        actions={
          <>
            <Button asChild>
              <Link to="/campaigns/new" search={{ listId: id }}>
                Use in campaign
              </Link>
            </Button>
            <Button variant="outline" onClick={() => destroy.mutate()}>
              Delete list
            </Button>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="mb-2 text-sm font-medium">Members</h2>
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            {(members.data ?? []).map((c) => (
              <div key={c.id} className="flex items-center justify-between border-b border-border px-4 py-2 last:border-0">
                <div>
                  <div className="text-sm">{displayName(c.firstName, c.lastName, c.email)}</div>
                  <div className="font-mono text-xs text-muted-foreground">{c.email}</div>
                </div>
                <Button size="sm" variant="ghost" onClick={() => remove.mutate(c.id)}>
                  Remove
                </Button>
              </div>
            ))}
          </div>
        </section>
        <section>
          <h2 className="mb-2 text-sm font-medium">Add from contacts</h2>
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            {(all.data ?? [])
              .filter((c) => !memberIds.has(c.id))
              .slice(0, 40)
              .map((c) => (
                <div key={c.id} className="flex items-center justify-between border-b border-border px-4 py-2 last:border-0">
                  <div className="text-sm">{displayName(c.firstName, c.lastName, c.email)}</div>
                  <Button size="sm" variant="outline" onClick={() => add.mutate(c.id)}>
                    Add
                  </Button>
                </div>
              ))}
          </div>
        </section>
      </div>
    </div>
  );
}

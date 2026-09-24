import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { listContactLists, saveContactList } from "@/lib/server/contacts";

export const Route = createFileRoute("/_app/lists/")({ component: ListsPage });

function ListsPage() {
  const client = useQueryClient();
  const lists = useQuery({ queryKey: ["lists"], queryFn: () => listContactLists() });
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const save = useMutation({
    mutationFn: () => saveContactList({ data: { name } }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["lists"] });
      setOpen(false);
      setName("");
    },
  });

  return (
    <div>
      <PageHeader
        eyebrow="Segments"
        title="Lists"
        description="Reusable audiences for personalized campaigns."
        actions={<Button onClick={() => setOpen(true)}>New list</Button>}
      />
      {(lists.data ?? []).length === 0 ? (
        <EmptyState title="No lists yet" body="Create lists such as Recruiters, Clients, or Job Applications." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {(lists.data ?? []).map((list) => (
            <Link key={list.id} to="/lists/$id" params={{ id: list.id }}>
              <Card className="h-full transition-colors hover:bg-secondary/40">
                <CardContent className="py-5">
                  <div className="text-sm font-medium">{list.name}</div>
                  <p className="mt-1 text-sm text-muted-foreground">{list.description || "No description"}</p>
                  <div className="mt-3 font-mono text-xs text-muted-foreground tabular-nums">
                    {list.memberCount} contacts
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New list</DialogTitle>
          </DialogHeader>
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
          >
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
            <Button type="submit">Create list</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

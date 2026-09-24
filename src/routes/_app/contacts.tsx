import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import Papa from "papaparse";
import type { Worksheet } from "exceljs";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  importContacts,
  listContactLists,
  listContacts,
  upsertContact,
  type UpsertContactInput,
} from "@/lib/server/contacts";
import { applyMapping, CONTACT_FIELDS, previewFromRecords, type ContactField, type ImportPreview } from "@/lib/mailpulse/csv";
import type { ContactList } from "@/lib/mailpulse/types";
import { formatDateTime } from "@/lib/mailpulse/time";
import { displayName } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/contacts")({ component: ContactsPage });

function ContactsPage() {
  const client = useQueryClient();
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  const contacts = useQuery({ queryKey: ["contacts", debouncedQ], queryFn: () => listContacts({ data: { q: debouncedQ } }) });
  const lists = useQuery({ queryKey: ["lists"], queryFn: () => listContactLists() });
  const [open, setOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const save = useMutation({
    mutationFn: upsertContact,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["contacts"] });
      setOpen(false);
      toast("Contact saved");
    },
  });

  return (
    <div>
      <PageHeader
        eyebrow="People"
        title="Contacts"
        description="Derived from Gmail metadata and from CSV/XLSX imports. Deduplicated by email."
        actions={
          <>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              Import CSV / XLSX
            </Button>
            <Button onClick={() => setOpen(true)}>Add contact</Button>
          </>
        }
      />
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people or companies" className="mb-4 max-w-md" />
      {(contacts.data ?? []).length === 0 ? (
        <EmptyState
          title="No contacts yet"
          body="Import a spreadsheet or sync Gmail to extract senders and recipients."
          actionLabel="Import contacts"
          action={() => setImportOpen(true)}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-border text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 font-medium">Name</th>
                <th className="px-4 py-2 font-medium">Email</th>
                <th className="px-4 py-2 font-medium">Company</th>
                <th className="px-4 py-2 font-medium">In / Out</th>
                <th className="px-4 py-2 font-medium">Last</th>
              </tr>
            </thead>
            <tbody>
              {(contacts.data ?? []).map((c) => (
                <tr key={c.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-2">{displayName(c.firstName, c.lastName, c.email)}</td>
                  <td className="px-4 py-2 font-mono text-xs">{c.email}</td>
                  <td className="px-4 py-2 text-muted-foreground">{c.company || "—"}</td>
                  <td className="px-4 py-2 font-mono text-xs tabular-nums">
                    {c.messagesReceived} / {c.messagesSent}
                  </td>
                  <td className="px-4 py-2 text-xs text-muted-foreground">{formatDateTime(c.lastInteractionAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New contact</DialogTitle>
          </DialogHeader>
          <ContactForm
            onSubmit={(values) => save.mutate({ data: values })}
            pending={save.isPending}
          />
        </DialogContent>
      </Dialog>
      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        lists={lists.data ?? []}
        onImported={() => void client.invalidateQueries({ queryKey: ["contacts"] })}
      />
    </div>
  );
}

function ContactForm({
  onSubmit,
  pending,
}: {
  onSubmit: (v: UpsertContactInput) => void;
  pending?: boolean;
}) {
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [company, setCompany] = useState("");
  const [position, setPosition] = useState("");
  const [customMessage, setCustomMessage] = useState("");
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ email, firstName, lastName, company, position, customMessage });
      }}
    >
      <Field label="Email" value={email} onChange={setEmail} required />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="First name" value={firstName} onChange={setFirstName} />
        <Field label="Last name" value={lastName} onChange={setLastName} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Company" value={company} onChange={setCompany} />
        <Field label="Position" value={position} onChange={setPosition} />
      </div>
      <div className="grid gap-1">
        <Label>Custom message</Label>
        <Textarea value={customMessage} onChange={(e) => setCustomMessage(e.target.value)} />
      </div>
      <Button type="submit" disabled={pending}>
        Save contact
      </Button>
    </form>
  );
}

function Field({
  label,
  value,
  onChange,
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
}) {
  return (
    <div className="grid gap-1">
      <Label>{label}</Label>
      <Input value={value} required={required} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function ImportDialog({
  open,
  onOpenChange,
  lists,
  onImported,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  lists: ContactList[];
  onImported: () => void;
}) {
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [raw, setRaw] = useState<Record<string, string>[]>([]);
  const [listId, setListId] = useState<string>("");
  const importMut = useMutation({
    mutationFn: () =>
      importContacts({
        data: { rows: preview?.rows ?? [], listId: listId || undefined },
      }),
    onSuccess: (res) => {
      toast(`Imported ${res.imported}, updated ${res.updated}`);
      onImported();
      onOpenChange(false);
      setPreview(null);
    },
  });

  async function onFile(file: File) {
    const isXlsx = /\.xlsx?$/i.test(file.name);
    if (isXlsx) {
      const buf = await file.arrayBuffer();
      // Lazy-loaded: exceljs is ~1MB and only needed when an .xlsx is picked.
      const { default: ExcelJS } = await import("exceljs");
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buf);
      const records = wb.worksheets[0] ? sheetToRecords(wb.worksheets[0]) : [];
      setRaw(records);
      setPreview(previewFromRecords(records.map(stringifyRow)));
      return;
    }
    const text = await file.text();
    const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true });
    const records = parsed.data.map(stringifyRow);
    setRaw(records);
    setPreview(previewFromRecords(records));
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-auto">
        <DialogHeader>
          <DialogTitle>Import contacts</DialogTitle>
        </DialogHeader>
        <input
          type="file"
          accept=".csv,.xlsx,.xls,text/csv"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void onFile(file);
          }}
        />
        {preview ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {preview.rows.length} valid · {preview.invalid.length} invalid · {preview.duplicatesInFile.length} duplicates in file
            </p>
            <div className="grid gap-2">
              {preview.headers.map((header) => (
                <div key={header} className="grid grid-cols-[1fr_160px] items-center gap-2 text-sm">
                  <span className="truncate">{header}</span>
                  <Select
                    value={preview.mapping[header]}
                    onValueChange={(value) => {
                      const mapping = {
                        ...preview.mapping,
                        [header]: value as ContactField | "skip",
                      };
                      setPreview(applyMapping(raw, mapping));
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="skip">Skip</SelectItem>
                      {CONTACT_FIELDS.map((f) => (
                        <SelectItem key={f} value={f}>
                          {f}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>
            {lists.length ? (
              <Select value={listId} onValueChange={setListId}>
                <SelectTrigger>
                  <SelectValue placeholder="Add to list (optional)" />
                </SelectTrigger>
                <SelectContent>
                  {lists.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
            <div className="max-h-40 overflow-auto rounded-lg border border-border text-xs">
              {preview.rows.slice(0, 8).map((row) => (
                <div key={row.email} className="border-b border-border px-2 py-1 last:border-0">
                  {row.email} · {row.first_name} · {row.company}
                </div>
              ))}
            </div>
            <Button disabled={importMut.isPending} onClick={() => importMut.mutate()}>
              Import {preview.rows.length} contacts
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Expected columns: email, first_name, last_name, company, position, custom_message, notes.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function cellText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    const v = value as { text?: unknown; result?: unknown; richText?: { text: string }[] };
    if (Array.isArray(v.richText)) return v.richText.map((r) => r.text).join("");
    if (v.result != null) return cellText(v.result);
    if (typeof v.text === "string") return v.text;
  }
  return "";
}

function sheetToRecords(sheet: Worksheet): Record<string, string>[] {
  const headers: string[] = [];
  const records: Record<string, string>[] = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    const cells = (Array.isArray(row.values) ? row.values.slice(1) : []).map(cellText);
    if (rowNumber === 1) {
      headers.push(...cells);
      return;
    }
    const rec: Record<string, string> = {};
    headers.forEach((h, i) => {
      // Skip prototype keys even from local files — defense in depth.
      if (h && h !== "__proto__" && h !== "constructor" && h !== "prototype") {
        rec[h] = cells[i] ?? "";
      }
    });
    records.push(rec);
  });
  return records;
}

function stringifyRow(row: Record<string, unknown>): Record<string, string> {
  const next: Record<string, string> = {};
  for (const [k, v] of Object.entries(row)) {
    if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
    next[k] = v == null ? "" : String(v);
  }
  return next;
}

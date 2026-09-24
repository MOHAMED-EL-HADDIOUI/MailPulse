import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { audit, ensureUser, mapContact, mapList } from "@/lib/mailpulse/db.server";
import type { ImportedContactRow } from "@/lib/mailpulse/csv";
import { isValidEmail, newId, normalizeEmail } from "@/lib/utils";
import type { Contact, ContactList } from "@/lib/mailpulse/types";

export const listContacts = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { q?: string; listId?: string }) => input)
  .handler(async ({ context, data }): Promise<Contact[]> => {
    await ensureUser(context.userId);
    const sql = await getSql();
    if (data.listId) {
      const rows = await sql<Record<string, unknown>>`
        select c.* from mp_contacts c
        join mp_contact_list_members m on m.contact_id = c.id
        where c.user_id = ${context.userId} and m.list_id = ${data.listId}
        order by c.last_interaction_at desc nulls last, c.email
      `;
      return rows.map(mapContact);
    }
    if (data.q) {
      const like = `%${data.q}%`;
      const rows = await sql<Record<string, unknown>>`
        select * from mp_contacts
        where user_id = ${context.userId}
          and (email ilike ${like} or first_name ilike ${like} or last_name ilike ${like} or company ilike ${like})
        order by last_interaction_at desc nulls last, email
        limit 200
      `;
      return rows.map(mapContact);
    }
    const rows = await sql<Record<string, unknown>>`
      select * from mp_contacts
      where user_id = ${context.userId}
      order by last_interaction_at desc nulls last, email
      limit 400
    `;
    return rows.map(mapContact);
  });

export type UpsertContactInput = {
  id?: string;
  email: string;
  firstName?: string;
  lastName?: string;
  company?: string;
  position?: string;
  phone?: string;
  linkedinUrl?: string;
  website?: string;
  notes?: string;
  customMessage?: string;
};

export const upsertContact = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: UpsertContactInput) => input)
  .handler(async ({ context, data }): Promise<Contact> => {
    const email = normalizeEmail(data.email);
    if (!isValidEmail(email)) throw new Error("Enter a valid email address.");
    const sql = await getSql();
    if (data.id) {
      await sql`
        update mp_contacts
        set email = ${email},
            first_name = ${data.firstName ?? null},
            last_name = ${data.lastName ?? null},
            company = ${data.company ?? null},
            position = ${data.position ?? null},
            phone = ${data.phone ?? null},
            linkedin_url = ${data.linkedinUrl ?? null},
            website = ${data.website ?? null},
            notes = ${data.notes ?? null},
            custom_message = ${data.customMessage ?? null},
            updated_at = now()
        where id = ${data.id} and user_id = ${context.userId}
      `;
      const rows = await sql<Record<string, unknown>>`
        select * from mp_contacts where id = ${data.id} and user_id = ${context.userId}
      `;
      return mapContact(rows[0]);
    }
    const id = newId();
    await sql`
      insert into mp_contacts (
        id, user_id, email, first_name, last_name, company, position, phone,
        linkedin_url, website, notes, custom_message, source
      ) values (
        ${id}, ${context.userId}, ${email}, ${data.firstName ?? null}, ${data.lastName ?? null},
        ${data.company ?? null}, ${data.position ?? null}, ${data.phone ?? null},
        ${data.linkedinUrl ?? null}, ${data.website ?? null}, ${data.notes ?? null},
        ${data.customMessage ?? null}, ${"manual"}
      )
      on conflict (user_id, email) do update set
        first_name = coalesce(excluded.first_name, mp_contacts.first_name),
        last_name = coalesce(excluded.last_name, mp_contacts.last_name),
        company = coalesce(excluded.company, mp_contacts.company),
        position = coalesce(excluded.position, mp_contacts.position),
        custom_message = coalesce(excluded.custom_message, mp_contacts.custom_message),
        notes = coalesce(excluded.notes, mp_contacts.notes),
        updated_at = now()
    `;
    const rows = await sql<Record<string, unknown>>`
      select * from mp_contacts where user_id = ${context.userId} and email = ${email}
    `;
    return mapContact(rows[0]);
  });

export const deleteContact = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id: string }) => input)
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const owned = await sql<{ id: string }>`
      select id from mp_contacts where id = ${data.id} and user_id = ${context.userId}
    `;
    if (!owned[0]) throw new Error("Contact not found.");
    await sql`delete from mp_contact_list_members where contact_id = ${data.id}`;
    await sql`delete from mp_contacts where id = ${data.id} and user_id = ${context.userId}`;
    return { ok: true };
  });

export const importContacts = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { rows: ImportedContactRow[]; listId?: string }) => input)
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    if (data.listId) {
      const list = await sql<{ id: string }>`
        select id from mp_contact_lists where id = ${data.listId} and user_id = ${context.userId}
      `;
      if (!list[0]) throw new Error("List not found.");
    }

    // Normalize + validate in JS (single pass). Preview rows are already
    // deduped by email (`applyMapping`), but merge defensively so direct
    // callers get the same last-non-null-wins outcome as a sequential loop.
    const FIELDS = [
      "first_name",
      "last_name",
      "company",
      "position",
      "phone",
      "linkedin_url",
      "website",
      "custom_message",
      "notes",
    ] as const;
    const byEmail = new Map<string, ImportedContactRow>();
    for (const row of data.rows) {
      const email = normalizeEmail(row.email);
      if (!isValidEmail(email)) continue;
      const prev = byEmail.get(email);
      if (!prev) {
        byEmail.set(email, { ...row, email });
        continue;
      }
      const merged: ImportedContactRow = { email };
      for (const f of FIELDS) merged[f] = row[f] ?? prev[f];
      byEmail.set(email, merged);
    }
    const valid = [...byEmail.values()];
    if (valid.length === 0) {
      await audit(context.userId, "import_contacts", "0 new, 0 updated");
      return { imported: 0, updated: 0 };
    }
    const toCols = (list: ImportedContactRow[]) =>
      FIELDS.map((f) => list.map((r) => r[f] ?? null));

    // One lookup for all emails instead of one SELECT per row.
    const existing = await sql.query<{ id: string; email: string }>(
      `select id, email from mp_contacts where user_id = $1 and email = any($2::text[])`,
      [context.userId, valid.map((r) => r.email)],
    );
    const existingByEmail = new Map<string, string>();
    for (const r of existing) existingByEmail.set(r.email, r.id);

    const updates = valid.filter((r) => existingByEmail.has(r.email));
    const inserts = valid.filter((r) => !existingByEmail.has(r.email));

    if (updates.length > 0) {
      await sql.query(
        `update mp_contacts c set
           first_name = coalesce(v.first_name, c.first_name),
           last_name = coalesce(v.last_name, c.last_name),
           company = coalesce(v.company, c.company),
           position = coalesce(v.position, c.position),
           phone = coalesce(v.phone, c.phone),
           linkedin_url = coalesce(v.linkedin_url, c.linkedin_url),
           website = coalesce(v.website, c.website),
           custom_message = coalesce(v.custom_message, c.custom_message),
           notes = coalesce(v.notes, c.notes),
           updated_at = now()
         from unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[],
                     $6::text[], $7::text[], $8::text[], $9::text[], $10::text[])
           as v(id, first_name, last_name, company, position, phone,
                linkedin_url, website, custom_message, notes)
         where c.id = v.id`,
        [updates.map((r) => existingByEmail.get(r.email) as string), ...toCols(updates)],
      );
    }

    const insertIds = inserts.map(() => newId());
    if (inserts.length > 0) {
      await sql.query(
        `insert into mp_contacts (
           id, user_id, email, first_name, last_name, company, position, phone,
           linkedin_url, website, custom_message, notes, source
         )
         select v.id, $12, v.email, v.first_name, v.last_name, v.company,
                v.position, v.phone, v.linkedin_url, v.website,
                v.custom_message, v.notes, 'csv'
         from unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[],
                     $6::text[], $7::text[], $8::text[], $9::text[], $10::text[],
                     $11::text[])
           as v(id, email, first_name, last_name, company, position, phone,
                linkedin_url, website, custom_message, notes)`,
        [
          insertIds,
          inserts.map((r) => r.email),
          ...toCols(inserts),
          context.userId,
        ],
      );
    }

    if (data.listId) {
      const allIds = [
        ...updates.map((r) => existingByEmail.get(r.email) as string),
        ...insertIds,
      ];
      if (allIds.length > 0) {
        await sql.query(
          `insert into mp_contact_list_members (list_id, contact_id)
           select $1, v.id from unnest($2::text[]) as v(id)
           on conflict do nothing`,
          [data.listId, allIds],
        );
      }
    }

    const imported = inserts.length;
    const updated = updates.length;
    await audit(context.userId, "import_contacts", `${imported} new, ${updated} updated`);
    return { imported, updated };
  });

export const listContactLists = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<ContactList[]> => {
    await ensureUser(context.userId);
    const sql = await getSql();
    const rows = await sql<Record<string, unknown>>`
      select l.*, (
        select count(*)::int from mp_contact_list_members m where m.list_id = l.id
      ) as member_count
      from mp_contact_lists l
      where l.user_id = ${context.userId}
      order by l.name
    `;
    return rows.map(mapList);
  });

export const saveContactList = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id?: string; name: string; description?: string }) => input)
  .handler(async ({ context, data }): Promise<ContactList> => {
    const sql = await getSql();
    const name = data.name.trim();
    if (!name) throw new Error("List name is required.");
    if (data.id) {
      await sql`
        update mp_contact_lists
        set name = ${name}, description = ${data.description ?? null}, updated_at = now()
        where id = ${data.id} and user_id = ${context.userId}
      `;
      const rows = await sql<Record<string, unknown>>`
        select l.*, (
          select count(*)::int from mp_contact_list_members m where m.list_id = l.id
        ) as member_count
        from mp_contact_lists l
        where l.id = ${data.id} and l.user_id = ${context.userId}
      `;
      return mapList(rows[0]);
    }
    const id = newId();
    await sql`
      insert into mp_contact_lists (id, user_id, name, description)
      values (${id}, ${context.userId}, ${name}, ${data.description ?? null})
    `;
    return { id, name, description: data.description ?? null, memberCount: 0, createdAt: new Date().toISOString() };
  });

export const deleteContactList = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id: string }) => input)
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const owned = await sql<{ id: string }>`
      select id from mp_contact_lists where id = ${data.id} and user_id = ${context.userId}
    `;
    if (!owned[0]) throw new Error("List not found.");
    await sql`delete from mp_contact_list_members where list_id = ${data.id}`;
    await sql`delete from mp_contact_lists where id = ${data.id} and user_id = ${context.userId}`;
    return { ok: true };
  });

export const setListMembers = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { listId: string; contactIds: string[]; mode: "add" | "remove" }) => input)
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    if (data.mode !== "add" && data.mode !== "remove") throw new Error("Invalid mode.");
    const owned = await sql<{ id: string }>`
      select id from mp_contact_lists where id = ${data.listId} and user_id = ${context.userId}
    `;
    if (!owned[0]) throw new Error("List not found.");
    if (data.mode === "add") {
      // One statement for all ids, restricted to the caller's own contacts —
      // a foreign contact id matches nothing instead of leaking into the list.
      if (data.contactIds.length > 0) {
        await sql.query(
          `insert into mp_contact_list_members (list_id, contact_id)
           select $1, v.id from unnest($2::text[]) as v(id)
           join mp_contacts c on c.id = v.id and c.user_id = $3
           on conflict do nothing`,
          [data.listId, data.contactIds, context.userId],
        );
      }
    } else {
      for (const contactId of data.contactIds) {
        await sql`
          delete from mp_contact_list_members
          where list_id = ${data.listId} and contact_id = ${contactId}
        `;
      }
    }
    return { ok: true };
  });

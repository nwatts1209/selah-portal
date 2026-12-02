"use client";
import { useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { RecordForm, type FormCtx } from "@/components/ui/RecordForm";
import { FORMS } from "@/lib/forms";
import { setContactRoles } from "@/lib/actions";
import type { Contact, Role } from "@/lib/types";
import { fullName, initials } from "@/lib/types";
import { term, pluralOf } from "@/lib/terms";

export function RoleChip({ role }: { role: Role }) {
  return <span className={`chip ${role.is_key ? "r-key" : ""} ${role.is_internal ? "r-int" : ""}`} title={role.description ?? ""}>{role.name}</span>;
}

export function ContactForm({ contact, defaults, roles, ctx, allContacts, onClose, onOpen, hideOpenLink, onSaved }: {
  contact: Contact | null; defaults?: Partial<Contact>; roles: Role[]; ctx: FormCtx; allContacts: Contact[];
  onClose: () => void; onOpen?: (id: string) => void; hideOpenLink?: boolean;
  /** Called with the contact id after it saves (e.g. to pick a new contact in the Start Engagement guide). */
  onSaved?: (id: string) => void;
}) {
  const [picked, setPicked] = useState<string[]>(contact?.role_ids ?? []);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const ct = term("contact"), roleWord = term("role").short;
  const directs = contact ? allContacts.filter((c) => c.reports_to_id === contact.id) : [];
  return (
    <RecordForm
      key={contact?.id ?? "new"}
      table="contacts"
      title={contact ? fullName(contact) : `New ${ct.singular}`}
      fields={FORMS.contacts}
      initial={contact ? (contact as unknown as Record<string, unknown> & { id: string }) : (defaults as Record<string, unknown>)}
      ctx={ctx}
      excludeContactId={contact?.id}
      deletable
      onClose={onClose}
      headerExtra={contact && !hideOpenLink ? <Link className="btn sm primary" href={`/contacts/${contact.id}`}><Icon name="doc" />Open {ct.singular}</Link> : undefined}
      afterSave={async (id) => { await setContactRoles(id, picked); onSaved?.(id); }}
      extra={
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="sect">
            <h4>{pluralOf(roleWord)}</h4>
            <div className="chips">
              {roles.map((r) => (
                <button type="button" key={r.id} className={`chip ${r.is_key ? "r-key" : ""} ${r.is_internal ? "r-int" : ""} ${picked.includes(r.id) ? "on" : ""}`}
                  aria-pressed={picked.includes(r.id)} title={r.description ?? ""} onClick={() => toggle(r.id)}>{r.name}</button>
              ))}
            </div>
            <p className="note" style={{ margin: "6px 0 0" }}>Tap to turn a {roleWord.toLowerCase()} on or off. Dashed {pluralOf(roleWord).toLowerCase()} are internal only and never show in the Client Portal.</p>
          </div>
          {contact && (
            <div className="sect">
              <h4>Direct Reports</h4>
              {directs.length ? (
                <div className="list">{directs.map((d) => (
                  <button type="button" key={d.id} className="li" onClick={() => onOpen?.(d.id)}>
                    <span className="avatar">{initials(d)}</span>
                    <div className="grow"><div className="t ell">{fullName(d)}</div><div className="s ell">{d.job_title}</div></div>
                  </button>
                ))}</div>
              ) : <p className="note" style={{ margin: 0 }}>No direct reports yet. When someone&apos;s Reports To is set to this person, they show up here.</p>}
            </div>
          )}
        </div>
      }
    />
  );
}

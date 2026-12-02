"use client";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import type { CardSize } from "@/components/ui/CardGrid";
import { CompanyLogo } from "./CompanyLogo";
import { CompanyName, DeletedPill } from "./CompanyName";
import { RoleChip } from "./ContactForm";
import { WebsiteLeadPill } from "./WebsiteLeadPill";
import { STATUS_PILL } from "@/lib/forms";
import { isDeleted } from "@/lib/companies";
import { term } from "@/lib/terms";
import type { Company, CompanyLite, Contact, Role } from "@/lib/types";
import { fmtDate, fullName, initials, isWebsiteLead } from "@/lib/types";

const stop = (e: React.SyntheticEvent) => e.stopPropagation();

/** Contact card contents (Cards view on the Contacts page). The card frame, checkbox and ⋯ come from CardGrid. */
export function ContactCardBody({ c, size, company, roles }: { c: Contact; size: CardSize; company?: CompanyLite; roles: Role[] }) {
  const co = term("company");
  const phone = c.phone_mobile || c.phone_office;
  return <>
    <div className="cv-top">
      <span className="cv-av" aria-hidden="true">{initials(c)}</span>
      <div className="cv-nm">
        <b>{fullName(c)}</b>
        {(c.job_title || c.portal_access) && (
          <small>{c.job_title}{c.job_title && c.portal_access && " · "}{c.portal_access && <span className="cv-portal"><Icon name="check" size={13} />Portal</span>}</small>
        )}
      </div>
    </div>
    <div className="cv-lines">
      <span><Icon name="building" size={16} /><CompanyName company={company} className="cv-wrapname" fallback={<span className="cv-none">No {co.singular}</span>} /></span>
      {size !== "S" && <>
        <span><Icon name="mail" size={16} />{c.email ? <span className="cv-email">{c.email}</span> : <span className="cv-none">No Email</span>}</span>
        <span><Icon name="phone" size={16} />{phone ? <span>{phone}</span> : <span className="cv-none">No Phone</span>}</span>
      </>}
    </div>
    {(roles.length > 0 || c.status === "Former" || isWebsiteLead(c)) && (
      <div className="cv-tags" title={roles.map((r) => r.name).join(", ")}>
        {c.status === "Former" && <span className="pill p-mute">Former</span>}
        {isWebsiteLead(c) && <WebsiteLeadPill />}
        {roles.map((r) => <RoleChip key={r.id} role={r} />)}
      </div>
    )}
    {size === "L" && (
      <div className="cv-foot">
        {c.email ? <a className="btn sm" href={`mailto:${c.email}`} onClick={stop}><Icon name="mail" size={16} />Email</a>
          : <button type="button" className="btn sm" disabled title="No Email Yet" onClick={stop}><Icon name="mail" size={16} />Email</button>}
        {phone ? <a className="btn sm" href={`tel:${phone.replace(/[^\d+]/g, "")}`} onClick={stop}><Icon name="phone" size={16} />Call</a>
          : <button type="button" className="btn sm" disabled title="No Phone Yet" onClick={stop}><Icon name="phone" size={16} />Call</button>}
        <Link className="btn sm" href={`/contacts/${c.id}?tab=communications`} onClick={stop} title={`Log An Email Or Meeting (Recent ${term("communication").plural})`}><Icon name="edit" size={16} />Log</Link>
      </div>
    )}
    <div className="cv-date">Updated · {fmtDate(c.updated_at)}</div>
  </>;
}

/** Company card contents (Cards view on the Companies page). */
export function CompanyCardBody({ c, size, logoUrl, poc, contactCount, intake, place }: {
  c: Company; size: CardSize; logoUrl?: string; poc?: Contact; contactCount: number; intake: number; place?: string;
}) {
  const ct = term("contact");
  const sub = [c.industry, place].filter(Boolean).join(" · ");
  return <>
    <div className="cv-top">
      <span className="cv-logo"><CompanyLogo company={c} url={logoUrl} /></span>
      <div className="cv-nm">
        <b>{c.name}</b>
        {sub && <small>{sub}</small>}
      </div>
    </div>
    <div className="cv-tags" title={[c.status, ...c.tags].join(", ")}>
      {isDeleted(c) && <DeletedPill />}
      <span className={`pill ${STATUS_PILL[c.status] ?? "p-mute"}`}>{c.status}</span>
      {isWebsiteLead(c) && <WebsiteLeadPill />}
      {size !== "S" && c.tags.filter((t) => t !== "Website Lead").map((t) => <span key={t} className="pill p-mute">{t}</span>)}
    </div>
    {size !== "S" && (
      <div className="cv-lines">
        <span><Icon name="user" size={16} />{poc ? <span>{fullName(poc)}</span> : <span className="cv-warn">No Primary POC</span>}</span>
      </div>
    )}
    <div className="cv-stats">
      <div><span>{ct.plural}</span><b>{contactCount}</b></div>
      <div><span>Intake</span><b className={intake === 100 ? "cv-ok" : "cv-att"}>{intake}%</b></div>
      <div><span>Updated</span><b className="cv-dt">{fmtDate(c.updated_at)}</b></div>
    </div>
    {size === "L" && (
      <div className="cv-foot">
        <Link className="btn sm" href={`/companies/${c.id}?tab=engagements`} onClick={stop}>{term("engagement").plural}</Link>
        <Link className="btn sm" href={`/companies/${c.id}?tab=billing`} onClick={stop}>{term("document").plural}</Link>
        <Link className="btn sm" href={`/companies/${c.id}?tab=messages`} onClick={stop}>{term("message").plural}</Link>
      </div>
    )}
  </>;
}

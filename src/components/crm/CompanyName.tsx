"use client";
import Link from "next/link";
import { isDeleted } from "@/lib/companies";
import { term } from "@/lib/terms";

/** Small one-line pill shown next to a deleted company's name. */
export function DeletedPill() {
  return <span className="pill p-mute deleted-pill" title={`This ${term("company").inSentence} was deleted. Open it to restore it.`}>Deleted</span>;
}

/**
 * A company's name wherever a related record shows it. Deleted companies keep their original name plus a "Deleted"
 * pill, linking to the company page (where it can be restored).
 */
export function CompanyName({ company, fallback = "—", link = false, className = "ell" }: {
  company: { id: string; name: string; deleted_at?: string | null } | null | undefined;
  fallback?: React.ReactNode; link?: boolean; className?: string;
}) {
  if (!company) return <>{fallback}</>;
  const gone = isDeleted(company);
  const name = <span className={className} title={company.name}>{company.name}</span>;
  const body = gone ? <span className="co-deleted">{name}<DeletedPill /></span> : name;
  if (!link && !gone) return body;
  return <Link href={`/companies/${company.id}`} onClick={(e) => e.stopPropagation()} style={{ minWidth: 0, maxWidth: "100%" }}>{body}</Link>;
}

/** Plain text for sorting / searching / CSV ("Name (Deleted)"). */
export const companyText = (c: { name: string; deleted_at?: string | null } | null | undefined) => (c ? (c.deleted_at ? `${c.name} (Deleted)` : c.name) : "");

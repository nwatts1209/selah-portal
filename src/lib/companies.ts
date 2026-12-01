/**
 * Company soft delete. A deleted company keeps every related record (engagements, contacts, locations, notes,
 * files, documents); it just disappears from lists, pickers, search and counts, and shows a "Deleted" pill wherever
 * a related record names it. Pure helpers, shared by server pages and browser views.
 */
type Soft = { id: string; deleted_at?: string | null };

export const isDeleted = (c: Soft | null | undefined) => !!c?.deleted_at;

/** Companies still in use. `keepId` keeps one deleted company (the one a form already points at) so it still shows. */
export function liveCompanies<T extends Soft>(list: T[], keepId?: string | null): T[] {
  return list.filter((c) => !c.deleted_at || (!!keepId && c.id === keepId));
}

/** Picker options: live companies, plus the currently chosen one (marked deleted) so the form doesn't lose it. */
export function companyPickList<T extends Soft & { name: string }>(list: T[], current?: string | null): (T & { label: string })[] {
  return liveCompanies(list, current).map((c) => ({ ...c, label: c.deleted_at ? `${c.name} (Deleted)` : c.name }));
}

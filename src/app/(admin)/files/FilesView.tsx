"use client";
import { PageHeader } from "@/components/ui/PageHeader";
import { KpiTile } from "@/components/ui/KpiTile";
import { PageBoard, listTile, usePageBoard } from "@/components/ui/PageBoard";
import type { DetailRow } from "@/components/ui/DetailsPanel";
import type { TileDef } from "@/components/ui/Tiles";
import { FileBrowser } from "@/components/crm/FileBrowser";
import { term } from "@/lib/terms";
import type { CompanyLite, FileRow, Folder, PickLists } from "@/lib/types";
import { fmtDate } from "@/lib/types";

/** Files as a tile board: Key Numbers, the folder browser in a tile, and the newest files. */
export function FilesView({ folders, files, pickLists, companies, userName }: { folders: Folder[]; files: FileRow[]; pickLists: PickLists; companies: CompanyLite[]; userName: string }) {
  const board = usePageBoard();
  const fl = term("file"), fo = term("folder");
  const coName = Object.fromEntries(companies.map((c) => [c.id, c.name]));
  const row = (f: FileRow): DetailRow => ({ id: f.id, title: f.name, sub: [f.company_id ? coName[f.company_id] : null, f.visibility].filter(Boolean).join(" · "),
    value: fmtDate(f.created_at), href: f.company_id ? `/companies/${f.company_id}?tab=files` : undefined, group: f.visibility });
  const shared = files.filter((f) => f.visibility !== "Internal");
  const newest = [...files].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const monthAgo = new Date(Date.now() - 30 * 864e5).toISOString();
  const metric = (id: string, title: string, body: React.ReactNode): TileDef => ({ id, title, bare: true, w: 6, body });
  const tiles: TileDef[] = [
    metric("k-files", `All ${fl.plural}`, <KpiTile title={`All ${fl.plural}`} value={files.length} back={`Every ${fl.inSentence} in every ${fo.inSentence}.`} details={() => ({ rows: newest.map(row), groups: ["Internal", "Shared With Client", "Locked Until Paid"] })} />),
    metric("k-shared", "Clients Can See", <KpiTile title="Clients Can See" value={shared.length} color="var(--sl-lime)" back={`${fl.plural} shared with clients (or locked until paid).`} details={() => ({ rows: newest.filter((f) => f.visibility !== "Internal").map(row), empty: "Nothing shared yet." })} />),
    metric("k-new", "Added This Month", <KpiTile title="Added This Month" value={files.filter((f) => f.created_at >= monthAgo).length} color="var(--sl-blue-soft)" back="Uploaded in the last 30 days." details={() => ({ rows: newest.filter((f) => f.created_at >= monthAgo).map(row), empty: "Nothing new this month." })} />),
    metric("k-folders", fo.plural, <KpiTile title={fo.plural} value={folders.length} back={`${fo.plural} across every ${term("company").inSentence}.`} />),
    { id: "browser", title: `${fl.plural} & ${fo.plural}`, w: 24, body: <FileBrowser folders={folders} files={files} pickLists={pickLists} companies={companies} userName={userName} /> },
    listTile({ id: "recent", title: "Recently Added", w: 12, color: "var(--sl-blue-soft)", empty: `No ${fl.inSentencePlural} yet.`, rows: newest.map(row) }),
    listTile({ id: "locked", title: "Locked Until Paid", w: 12, color: "var(--sl-amber)", empty: "None locked.", rows: newest.filter((f) => f.visibility === "Locked Until Paid").map(row) }),
  ];
  return (
    <>
      <PageHeader eyebrow="CRM" title={fl.plural} sub={`${fo.plural}, tags and visibility for everything clients send you and everything you deliver.`} actions={board.button} />
      <PageBoard pageKey="files" board={board} tiles={tiles} />
    </>
  );
}

import { getSessionProfile } from "@/lib/supabase/server";
import { getCompanyLites, getFiles, getPickLists } from "@/lib/data";
import { FilesView } from "./FilesView";

export const dynamic = "force-dynamic";

export default async function FilesPage() {
  const [{ profile }, { folders, files }, pickLists, companies] = await Promise.all([getSessionProfile(), getFiles(), getPickLists(), getCompanyLites()]);
  return <FilesView folders={folders} files={files} pickLists={pickLists} companies={companies} userName={profile?.full_name || profile?.email || ""} />;
}

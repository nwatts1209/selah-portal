import { getSessionProfile } from "@/lib/supabase/server";
import { getCompanyLites, getFiles, getPickLists } from "@/lib/data";
import { PageHeader } from "@/components/ui/PageHeader";
import { FileBrowser } from "@/components/crm/FileBrowser";
import { term } from "@/lib/terms";

export const dynamic = "force-dynamic";

export default async function FilesPage() {
  const [{ profile }, { folders, files }, pickLists, companies] = await Promise.all([getSessionProfile(), getFiles(), getPickLists(), getCompanyLites()]);
  return (
    <>
      <PageHeader eyebrow="CRM" title={term("file").plural} sub={`${term("folder").plural}, tags and visibility for everything clients send you and everything you deliver.`} />
      <FileBrowser folders={folders} files={files} pickLists={pickLists} companies={companies} userName={profile?.full_name || profile?.email || ""} />
    </>
  );
}

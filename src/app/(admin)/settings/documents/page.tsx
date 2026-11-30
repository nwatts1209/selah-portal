import { getClauseLibrary, getDocLookups, getOrgSettings } from "@/lib/docs/data";
import { DocSettingsView } from "./DocSettingsView";

export const dynamic = "force-dynamic";

export default async function DocumentSettingsPage() {
  const [org, library, lookups] = await Promise.all([getOrgSettings(), getClauseLibrary(), getDocLookups()]);
  return <DocSettingsView org={org} library={library} terms={lookups.terms} />;
}

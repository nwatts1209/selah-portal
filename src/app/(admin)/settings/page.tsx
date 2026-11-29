import { getPickLists, getRoles } from "@/lib/data";
import { SettingsView } from "./SettingsView";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const [roles, pickLists] = await Promise.all([getRoles(), getPickLists()]);
  return <SettingsView roles={roles} pickLists={pickLists} />;
}

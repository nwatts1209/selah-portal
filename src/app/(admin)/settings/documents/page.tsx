import { redirect } from "next/navigation";

/** Document settings now live inside Settings (Company Profile, Document Defaults, Clause Library). */
export default function DocumentSettingsPage() {
  redirect("/settings?s=docs");
}

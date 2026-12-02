import { Suspense } from "react";
import { MessagesView } from "@/components/portal/MessagesView";

export default function Page() {
  return <Suspense><MessagesView /></Suspense>;
}

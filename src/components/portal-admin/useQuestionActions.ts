"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { term } from "@/lib/terms";
import { loadStartingQuestions, remindQuestions, saveToLibrary, sendDraftQuestions, setQuestionStatus } from "@/lib/questionActions";

type R = { ok: true; count?: number } | { ok: false; error: string };

/**
 * The everyday actions on one client's questions (Load Starting, Send, Remind, Not Needed / Ask Again, Save To Library),
 * with the busy flag, toasts and refresh. Shared by the Discovery tab and the older questions table.
 */
export function useQuestionActions(engagementId: string, clientName: string) {
  const router = useRouter(); const toast = useToast();
  const Q = term("question");
  const [busy, setBusy] = useState("");
  async function run(key: string, fn: () => Promise<R>, done: (count: number) => string) {
    setBusy(key);
    const r = await fn();
    setBusy("");
    if (!r.ok) { toast(r.error, true); return false; }
    toast(done(r.count ?? 0)); router.refresh(); return true;
  }
  const qs = (n: number) => (n === 1 ? Q.inSentence : Q.inSentencePlural);
  return {
    busy,
    run,
    load: () => run("load", () => loadStartingQuestions(engagementId), (n) => n ? `Loaded ${n} ${qs(n)}. Press Send when ready.` : `Every starting ${Q.inSentence} is already here.`),
    /** Sends drafts (all, or just these). */
    send: (only?: string[]) => run("send", () => sendDraftQuestions(engagementId, only), (n) => n ? `Sent ${n}. They show on ${clientName}'s To-Do.` : "Nothing new to send."),
    /** Records a reminder on waiting questions (all, or just these). */
    remind: (only?: string[]) => run("remind", () => remindQuestions(engagementId, only), (n) => n ? `Reminder recorded for ${n} waiting ${qs(n)}.` : "Nothing is waiting on the client."),
    status: (ids: string[], s: "sent" | "not_needed", msg: string) => run("status", () => setQuestionStatus(engagementId, ids, s), () => msg),
    toLibrary: (id: string) => run("lib", () => saveToLibrary(engagementId, id), () => `Added To The ${Q.singular} Library`),
  };
}

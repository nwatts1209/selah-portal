"use client";
import "./flow.css";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/Modal";
import { Help } from "@/components/ui/Help";
import { Picker } from "@/components/ui/Picker";
import { DataTable } from "@/components/ui/DataTable";
import { useToast } from "@/components/ui/Toast";
import { ContactForm } from "@/components/crm/ContactForm";
import { supabaseBrowser } from "@/lib/supabase/client";
import { companyPickList } from "@/lib/companies";
import { priceText, toService, usd } from "@/lib/services";
import { depositOf, fixedFee, mergeStarting } from "@/lib/process";
import { defaultName, type StartOptions } from "@/lib/startEngagement";
import { startEngagement, type Created } from "@/lib/engagementFlowActions";
import { term } from "@/lib/terms";
import type { CatalogService, CompanyLite, Contact, PickLists, Role } from "@/lib/types";
import { fullName } from "@/lib/types";

/** Question ids in each service's starting set (or its engagement type's questions when it has no set). */
export type StartingSets = Record<string, string[]>;
type Co = { id: string; name: string; dba?: string | null };

const plusDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

/**
 * Start Engagement guide (approved mockup design/mockups/start-engagement.html): Who › What › Review.
 * Opened from the company page (company fixed) or the Engagements list (pick the company in step 1).
 */
export function StartEngagement({ company, initialCompanyId, companies = [], contacts, roles, pickLists, presetTypeId, services: given, sets: givenSets, onClose, onCreated }: {
  company?: Co | null; companies?: CompanyLite[]; contacts: Contact[]; roles: Role[]; pickLists: PickLists;
  /** Engagements list: start with this company picked (it can still be changed). */
  initialCompanyId?: string | null;
  /** Pre-pick the services of this engagement type (from a Recommended Solution). */
  presetTypeId?: string | null;
  /** Sample data (previews); normally loaded when the guide opens. */
  services?: CatalogService[]; sets?: StartingSets;
  onClose: () => void;
  /** After creating. Without it: one engagement opens; several show a toast. */
  onCreated?: (created: Created[]) => void | Promise<void>;
}) {
  const E = term("engagement"), S = term("catalogService"), C = term("contact"), P = term("proposal"), Q = term("question"), CO = term("company");
  const router = useRouter(); const toast = useToast();
  const [step, setStep] = useState(0);
  const [coId, setCoId] = useState<string | null>(company?.id ?? initialCompanyId ?? null);
  const [extra, setExtra] = useState<Contact[]>([]);
  const [contactId, setContactId] = useState<string | null>(null);
  const [newContact, setNewContact] = useState(false);
  const [services, setServices] = useState<CatalogService[]>(given ?? []);
  const [sets, setSets] = useState<StartingSets>(givenSets ?? {});
  const [loaded, setLoaded] = useState(!!given);
  const [picked, setPicked] = useState<string[]>([]);
  const [custom, setCustom] = useState(false);
  const [bundle, setBundle] = useState(true);
  const [name, setName] = useState(""); const [nameTouched, setNameTouched] = useState(false);
  const [start, setStart] = useState(plusDays(7));
  const [opts, setOpts] = useState<StartOptions>({ proposal: true, agreement: true, deposit: true, queue: true });
  const [busy, setBusy] = useState(false);

  // Active services + their starting question sets.
  useEffect(() => {
    if (given) return;
    let cancel = false;
    const sb = supabaseBrowser();
    Promise.all([
      sb.from("services").select("*").eq("active", true).order("sort_order").order("name"),
      sb.from("service_questions").select("service_id, question_id, discovery_questions!inner(archived)"),
      sb.from("discovery_questions").select("id, engagement_type_id").eq("archived", false),
    ]).then(([s, sq, dq]) => {
      if (cancel) return;
      const list = (s.data ?? []).map((r) => toService(r as Record<string, unknown>)).filter((x) => x.kind === "Core Service");
      const by: StartingSets = {};
      for (const r of (sq.data ?? []) as { service_id: string; question_id: string; discovery_questions: { archived: boolean } | { archived: boolean }[] }[]) {
        const q = Array.isArray(r.discovery_questions) ? r.discovery_questions[0] : r.discovery_questions;
        if (q && !q.archived) (by[r.service_id] ??= []).push(r.question_id);
      }
      for (const x of list) if (!by[x.id]?.length && x.engagement_type_id) by[x.id] = ((dq.data ?? []) as { id: string; engagement_type_id: string | null }[]).filter((q) => q.engagement_type_id === x.engagement_type_id).map((q) => q.id);
      setServices(list); setSets(by); setLoaded(true);
    });
    return () => { cancel = true; };
  }, [given]);

  // From a Recommended Solution: start with that type's services picked.
  useEffect(() => {
    if (!presetTypeId || !loaded) return;
    setPicked((p) => (p.length ? p : services.filter((s) => s.engagement_type_id === presetTypeId).slice(0, 1).map((s) => s.id)));
  }, [presetTypeId, loaded, services]);

  const co: Co | null = company ?? (companies.find((c) => c.id === coId) ?? null);
  const people = useMemo(() => [...contacts, ...extra.filter((x) => !contacts.some((c) => c.id === x.id))]
    .filter((x) => x.company_id === coId && x.status !== "Former"), [contacts, extra, coId]);
  const poc = roles.find((r) => r.name === "Primary POC");
  const roleName = (x: Contact) => x.role_ids.map((r) => roles.find((y) => y.id === r)).filter((r) => r && !r.is_internal).map((r) => r!.name);
  // Default main contact: the Primary POC (or the only person there).
  useEffect(() => {
    if (contactId && people.some((x) => x.id === contactId)) return;
    const d = people.find((x) => poc && x.role_ids.includes(poc.id)) ?? (people.length === 1 ? people[0] : null);
    setContactId(d?.id ?? null);
  }, [people, poc, contactId]);

  const chosen = picked.map((id) => services.find((s) => s.id === id)).filter((x): x is CatalogService => !!x);
  const multi = chosen.length > 1;
  const separate = multi && !bundle;
  const fees = chosen.map((s) => fixedFee(s));
  const fixedTotal = fees.reduce((a, n) => a + n, 0);
  const deposit = depositOf(fees);
  const merged = mergeStarting(chosen.map((s) => ({ questions: (sets[s.id] ?? []).map((id) => ({ id })), files: s.starting_files ?? [] })));
  const qn = merged.questions.length, fn = merged.files.length;
  const autoName = co ? defaultName(co, chosen) : "";
  useEffect(() => { if (!nameTouched) setName(autoName); }, [autoName, nameTouched]);
  const ok = step === 0 ? !!co && !!contactId : step === 1 ? chosen.length > 0 || custom : !busy && (separate || !!name.trim());

  const toggle = (id: string) => { setCustom(false); setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id])); };
  const setOpt = (k: keyof StartOptions, v: boolean) => setOpts((o) => ({ ...o, [k]: v }));

  async function create() {
    if (!co) return;
    setBusy(true);
    const r = await startEngagement({ companyId: co.id, contactId, serviceIds: chosen.map((s) => s.id), custom, bundle, name, start: start || null,
      opts: { ...opts, agreement: opts.proposal && opts.agreement, deposit: opts.proposal && opts.deposit && fixedTotal > 0, queue: opts.queue } });
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    r.warnings.forEach((w) => toast(w, true));
    const withDraft = r.created.some((c) => c.proposalId);
    toast(r.created.length === 1 ? `${E.singular} Created${withDraft ? `. Draft ${P.singular} Ready To Review` : ""}` : `${r.created.length} ${E.plural} Created${withDraft ? `, Each With A Draft ${P.singular}` : ""}`);
    if (onCreated) { await onCreated(r.created); return; }
    if (r.created.length === 1) router.push(`/engagements/${r.created[0].id}`);
    else { router.refresh(); onClose(); }
  }

  const names = ["Who", "What", "Review"];
  const svcCard = (s: CatalogService) => {
    const on = picked.includes(s.id);
    const price = priceText(s);
    return (
      <button key={s.id} type="button" className={`se-opt ${on ? "on" : ""}`} aria-pressed={on} onClick={() => toggle(s.id)}>
        <b>{on ? "✓ " : ""}{s.name}</b>
        {(s.summary || s.description) && <small>{s.summary || s.description}</small>}
        {(price || s.duration_label) && <span className="se-meta">{price && <span className="pill p-gold">{price}</span>}{s.duration_label && <span className="pill p-mute">{s.duration_label}</span>}</span>}
      </button>
    );
  };

  const body = step === 0 ? <>
    <div className="field-row">
      {company ? <><span className="fl" id="se-co-l">{CO.singular}</span><div className="se-fixed" aria-labelledby="se-co-l">{company.name}</div></>
        : <label className="fl" htmlFor="se-co">{CO.singular}</label>}
      {company ? null
        : <Picker id="se-co" value={coId} allowEmpty={false} placeholder={`Search ${CO.inSentencePlural} by name, DBA or website`} onChange={(v) => { setCoId(v); setContactId(null); }}
          options={companyPickList(companies, coId).map((c) => ({ value: c.id, label: c.label, sub: [c.dba, c.website].filter(Boolean).join(" · "), search: (c.aliases ?? []).join(" ") }))} />}
    </div>
    {co && <div>
      <div className="se-lab">Main {C.singular} For This {E.singular}</div>
      <div className="se-choice">
        {people.map((x) => {
          const sub = [x.job_title, ...roleName(x)].filter(Boolean).join(" · ");
          return <button key={x.id} type="button" className={`se-opt ${contactId === x.id ? "on" : ""}`} aria-pressed={contactId === x.id} onClick={() => setContactId(x.id)}>
            <b>{fullName(x)}</b>{sub && <small>{sub}</small>}</button>;
        })}
        <button type="button" className="se-opt" onClick={() => setNewContact(true)}><b>+ New {C.singular}</b><small>Someone not listed yet</small></button>
      </div>
    </div>}
  </> : step === 1 ? <div>
    <div className="se-lab">Which {S.plural}? <Help label={`About Picking ${S.plural}`}>Pick one or more. Picked {S.inSentencePlural} can go in one {E.inSentence} with one {P.inSentence}, or each get their own.</Help></div>
    {(chosen.length > 0 || custom) && <div className="se-picked"><b>{custom ? "Custom" : `${chosen.length} Picked`}</b>{!custom && <span>· {chosen.map((s) => s.name).join(" + ")}</span>}</div>}
    {!loaded ? <p className="note">Loading {S.inSentencePlural}…</p> : <div className="se-choice">
      {services.map(svcCard)}
      <button type="button" className={`se-opt ${custom ? "on" : ""}`} aria-pressed={custom} onClick={() => { setCustom((c) => !c); setPicked([]); }}>
        <b>{custom ? "✓ " : ""}Custom</b><small>Not in your portfolio. Starts from a blank {E.inSentence}.</small></button>
    </div>}
  </div> : <>
    {multi && <div>
      <div className="se-lab">How Should These Be Set Up?</div>
      <div className="se-choice">
        <button type="button" className={`se-opt ${bundle ? "on" : ""}`} aria-pressed={bundle} onClick={() => setBundle(true)}>
          <b>One {E.singular}</b><span className="se-meta" style={{ margin: 0 }}><span className="pill p-gold">Recommended</span></span>
          <small>One {P.inSentence} with a section per {S.inSentence}, one signature, one deposit, one tracker for the client.</small></button>
        <button type="button" className={`se-opt ${!bundle ? "on" : ""}`} aria-pressed={!bundle} onClick={() => setBundle(false)}>
          <b>Separate {E.plural}</b><small>Each {S.inSentence} gets its own {E.inSentence}, {P.inSentence} and tracker. Good when they start at different times.</small></button>
      </div>
    </div>}
    {chosen.length > 0 && <div className="se-review">
      <DataTable tableKey="start-engagement-services" rows={chosen} columns={[
        { key: "name", label: S.singular, width: 2.4, text: (s) => s.name, render: (s) => <b>{s.name}</b> },
        { key: "price", label: "Price", width: 1.8, text: (s) => priceText(s) || "—" },
        { key: "timeline", label: "Timeline", width: 1.2, text: (s) => s.duration_label ?? "—" },
      ]} />
      {multi && <div className="se-total"><span>Total Fixed Fees</span><b>{usd(fixedTotal)}</b></div>}
    </div>}
    {custom && <p className="note" style={{ margin: 0 }}>A blank {E.inSentence}: add the scope and fee on its page.</p>}
    <div className="se-row2">
      {!separate && <div className="field-row"><label className="fl" htmlFor="se-n">{E.singular} Name</label>
        <textarea id="se-n" className="inp yp-grow" rows={1} value={name} onChange={(e) => { setName(e.target.value.replace(/\n/g, " ")); setNameTouched(true); }} /></div>}
      <div className="field-row"><label className="fl" htmlFor="se-d">Planned Start</label><input id="se-d" type="date" className="inp" value={start} onChange={(e) => setStart(e.target.value)} /></div>
    </div>
    <div>
      <div className="se-lab">Also Do This Now</div>
      <div className="se-list">
        <label className="se-chk"><input type="checkbox" checked={opts.proposal} onChange={(e) => setOpt("proposal", e.target.checked)} />
          <span><b>{separate ? `Create A Draft ${P.singular} For Each` : `Create A Draft ${P.singular}${multi ? ` With A Section Per ${S.singular}` : custom ? "" : ` From The ${S.singular}`}`}</b>
            <small>Scope, timeline, price and terms filled in. You review before anything is sent.</small></span></label>
        <label className={`se-chk ${opts.proposal ? "" : "off"}`}><input type="checkbox" disabled={!opts.proposal} checked={opts.proposal && opts.agreement} onChange={(e) => setOpt("agreement", e.target.checked)} />
          <span><b>Make The {P.singular} The Agreement Too</b><small>One document to sign instead of two.</small></span></label>
        <label className={`se-chk ${opts.proposal && fixedTotal > 0 ? "" : "off"}`}><input type="checkbox" disabled={!opts.proposal || fixedTotal <= 0} checked={opts.proposal && fixedTotal > 0 && opts.deposit} onChange={(e) => setOpt("deposit", e.target.checked)} />
          <span><b>Add A 50% Deposit {term("invoice").singular} After It&apos;s Signed</b>
            <small>{fixedTotal > 0 ? `${usd(deposit)} (half the fixed fees${separate ? `, split by ${E.inSentence}` : ""}), drafted when the signature comes back. Not sent until you say so.` : custom && !chosen.length ? "Set the fee first; no deposit by default." : "Hourly work: no deposit by default."}</small></span></label>
        <label className={`se-chk ${chosen.length ? "" : "off"}`}><input type="checkbox" disabled={!chosen.length} checked={!!chosen.length && opts.queue} onChange={(e) => setOpt("queue", e.target.checked)} />
          <span><b>Queue Starting {Q.plural} And File Requests</b>
            <small>{`${qn} ${qn === 1 ? Q.inSentence : Q.inSentencePlural}${fn ? ` and ${fn} file ${fn === 1 ? "request" : "requests"}` : ""}${multi ? " (duplicates merged)" : ""}, sent when you invite them to the portal.`}</small></span></label>
      </div>
    </div>
  </>;

  return (
    <>
      <Modal title={`Start ${E.singular}`} wide onClose={onClose}
        footer={<>
          <button type="button" className="btn" onClick={() => (step ? setStep(step - 1) : onClose())}>{step ? "Back" : "Cancel"}</button>
          <button type="button" className="btn primary" disabled={!ok} onClick={() => (step < 2 ? setStep(step + 1) : create())}>
            {busy ? "Creating…" : step < 2 ? "Next" : separate ? `Create ${chosen.length} ${E.plural}` : `Create ${E.singular}`}</button>
        </>}>
        <div className="se-steps" aria-label="Steps">{names.map((n, i) => <span key={n} style={{ display: "contents" }}>{i > 0 && <em aria-hidden="true">›</em>}
          <span className={i === step ? "on" : i < step ? "done" : ""} aria-current={i === step ? "step" : undefined}><i>{i < step ? "✓" : i + 1}</i>{n}</span></span>)}</div>
        {body}
      </Modal>
      {newContact && co && <ContactForm contact={null} defaults={{ company_id: co.id, status: "Active" }} roles={roles} ctx={{ pickLists, companies }} allContacts={contacts}
        onClose={() => setNewContact(false)}
        onSaved={async (id) => {
          const { data } = await supabaseBrowser().from("contacts").select("*").eq("id", id).maybeSingle();
          if (data) setExtra((x) => [...x, { ...(data as Contact), role_ids: [] }]);
          setContactId(id);
        }} />}
    </>
  );
}

/** Success bar after creating several engagements at once (links to each). */
export function CreatedBar({ created, onDismiss }: { created: Created[]; onDismiss: () => void }) {
  if (!created.length) return null;
  const E = term("engagement");
  return (
    <div className="se-done" role="status">
      <b>✓ {created.length === 1 ? `${created[0].name} created` : `${created.length} ${E.inSentencePlural} created`}{created.some((c) => c.proposalId) ? `, with draft ${term("proposal").inSentencePlural} ready to review.` : "."}</b>
      <span className="links">{created.map((c) => <Link key={c.id} className="btn sm primary" href={`/engagements/${c.id}`} title={c.name}>Open {created.length > 1 ? c.name.split(" — ").pop() : "It"}</Link>)}
        <button type="button" className="btn sm ghost" onClick={onDismiss}>Dismiss</button></span>
    </div>
  );
}

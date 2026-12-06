"use client";
import { useEffect, useMemo, useState } from "react";
import { company } from "@/lib/company";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { DataTable } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/Drawer";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { DeleteConfirm } from "@/components/ui/DeleteConfirm";
import { ContentForm, MarkdownField } from "@/components/website/Fields";
import { deleteBlogPost, deleteInquiry, inquiryToCrm, saveBlogPost, saveSiteContent, updateInquiry } from "@/lib/websiteActions";
import { INQUIRY_PILL, INQUIRY_STATUSES, PAGES, SERVICE_SECTIONS, readMinutes, slugify, type BlogPost, type ContentData, type ContentKey, type Inquiry, type WebService } from "@/lib/website";
import { term } from "@/lib/terms";

type Sec = "requests" | "blog" | "home" | "services" | "local" | "about" | "settings" | "seo";
const fmtDate = (iso: string | null) => iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
const fmtWhen = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function WebsiteView({ content, posts, inquiries, siteUrl }: {
  content: Record<ContentKey, unknown>; posts: BlogPost[]; inquiries: Inquiry[]; siteUrl: string;
}) {
  const params = useSearchParams();
  const newCount = inquiries.filter((i) => i.status === "New").length;
  const GROUPS: [string, [Sec, string, number | null][]][] = [
    ["Leads", [["requests", "Consultation Requests", newCount || null]]],
    ["Pages", [["home", "Home Page", null], ["services", "Services", Array.isArray(content.services) ? content.services.length : 0], ["local", "Chattanooga Page", null], ["about", "About Page", null]]],
    ["Content", [["blog", "Blog Posts", posts.length]]],
    ["Setup", [["settings", "Site Settings", null], ["seo", "Google & SEO", null]]],
  ];
  const all = GROUPS.flatMap((g) => g[1]);
  const fromUrl = params.get("s") as Sec | null;
  const [sec, setSec] = useState<Sec>(fromUrl && all.some((x) => x[0] === fromUrl) ? fromUrl : "requests");
  const [dirty, setDirty] = useState(false);
  const go = (k: Sec) => {
    if (dirty && !confirm("You have unsaved changes. Leave without saving?")) return;
    setDirty(false); setSec(k); window.history.replaceState(null, "", `/website?s=${k}`); window.scrollTo({ top: 0 });
  };

  let body: React.ReactNode;
  if (sec === "requests") body = <Requests rows={inquiries} />;
  else if (sec === "blog") body = <Blog posts={posts} siteUrl={siteUrl} setDirty={setDirty} />;
  else if (sec === "services") body = <ServicesEditor initial={(content.services as WebService[]) ?? []} siteUrl={siteUrl} setDirty={setDirty} />;
  else if (sec === "seo") body = <SeoGuide siteUrl={siteUrl} settings={(content.settings as ContentData) ?? {}} posts={posts.length} go={go} />;
  else body = <PageEditor key={sec} k={sec} initial={(content[sec] as ContentData) ?? {}} siteUrl={siteUrl} setDirty={setDirty} />;

  return (
    <>
      <PageHeader eyebrow="Marketing" title="Website" sub={`Edit ${company().domain}, publish blog posts and follow up on consultation requests.`}
        actions={<a className="btn" href={siteUrl} target="_blank" rel="noopener"><Icon name="globe" />Open Website</a>} />
      <div className="phone-pick">
        <label className="fl" htmlFor="web-pick">Section</label>
        <select id="web-pick" className="sel" value={sec} onChange={(e) => go(e.target.value as Sec)}>
          {GROUPS.map(([g, items]) => <optgroup key={g} label={g}>{items.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</optgroup>)}
        </select>
      </div>
      <div className="set">
        <nav className="set-rail" aria-label="Website Sections">
          {GROUPS.map(([g, items]) => (
            <div key={g} className="set-grp">
              <div className="set-grp-h">{g}</div>
              {items.map(([k, l, n]) => (
                <button key={k} type="button" className={sec === k ? "on" : ""} aria-current={sec === k ? "page" : undefined} onClick={() => go(k)}>
                  <span className="ell">{l}</span>{n !== null && <small className={k === "requests" ? "web-new" : ""}>{n}{k === "requests" ? " New" : ""}</small>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="set-pane">{body}</div>
      </div>
    </>
  );
}

const head = (title: string, sub: string, act?: React.ReactNode) => <div className="set-h"><div><h2>{title}</h2><p>{sub}</p></div>{act && <div className="set-acts">{act}</div>}</div>;

/** Sticky bar with Save / Discard whenever there are unsaved edits. */
function SaveBar({ dirty, saving, onSave, onDiscard, label = "Unsaved Changes" }: { dirty: boolean; saving: boolean; onSave: () => void; onDiscard: () => void; label?: string }) {
  if (!dirty) return null;
  return (
    <div className="editbar web-savebar" role="region" aria-label="Unsaved Changes">
      <span><b>{label}.</b> Saving updates the live website within a minute.</span>
      <span style={{ display: "flex", gap: 8 }}>
        <button className="btn sm ghost" onClick={onDiscard} disabled={saving}>Discard</button>
        <button className="btn sm primary" onClick={onSave} disabled={saving}>{saving ? "Saving…" : "Save & Publish"}</button>
      </span>
    </div>
  );
}

function useSave() {
  const toast = useToast(); const router = useRouter();
  const [saving, setSaving] = useState(false);
  async function run(fn: () => Promise<{ ok: boolean; error?: string; live?: boolean }>, done: string) {
    setSaving(true);
    const r = await fn();
    setSaving(false);
    if (!r.ok) { toast(r.error ?? "Could not save.", true); return false; }
    toast(r.live === false ? `${done}. The website will show it within a few minutes.` : `${done}. Live on the website now.`);
    router.refresh();
    return true;
  }
  return { saving, run };
}

/* ---------- Page editors (Home, About, Chattanooga, Settings) ---------- */
function PageEditor({ k, initial, siteUrl, setDirty }: { k: Exclude<ContentKey, "services">; initial: ContentData; siteUrl: string; setDirty: (d: boolean) => void }) {
  const page = PAGES[k];
  const [base, setBase] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(base), [draft, base]);
  useEffect(() => setDirty(dirty), [dirty, setDirty]);
  useLeaveWarning(dirty);
  const { saving, run } = useSave();
  const save = async () => { if (await run(() => saveSiteContent(k, draft), `${page.title} Saved`)) setBase(draft); };
  return (
    <>
      {head(page.title, page.sub, <a className="btn" href={`${siteUrl}${page.path}`} target="_blank" rel="noopener"><Icon name="eye" />View Page</a>)}
      <SaveBar dirty={dirty} saving={saving} onSave={save} onDiscard={() => setDraft(base)} />
      <ContentForm sections={page.sections} data={draft} siteUrl={siteUrl} onChange={(key, v) => setDraft((d) => ({ ...d, [key]: v }))} />
      {dirty && <div className="web-endsave"><button className="btn primary" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save & Publish"}</button></div>}
    </>
  );
}

function useLeaveWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);
}

/* ---------- Services ---------- */
const blankService = (): WebService => ({
  slug: "", visible: true, name: "New Service", icon: "compass", summary: "", bestFor: "", tag: "", photo: "", lookAt: [], howItWorks: [], outcomes: [], deliverables: [],
  duration: "", pricing: "", body: "", faqs: [], seoTitle: "", seoDescription: "",
});

function ServicesEditor({ initial, siteUrl, setDirty }: { initial: WebService[]; siteUrl: string; setDirty: (d: boolean) => void }) {
  const [base, setBase] = useState(initial);
  const [list, setList] = useState(initial);
  const [open, setOpen] = useState<number | null>(null);
  const dirty = useMemo(() => JSON.stringify(list) !== JSON.stringify(base), [list, base]);
  useEffect(() => setDirty(dirty), [dirty, setDirty]);
  useLeaveWarning(dirty);
  const { saving, run } = useSave();
  const save = async () => {
    const fixed = list.map((s) => ({ ...s, slug: s.slug || slugify(s.name) }));
    setList(fixed);
    if (await run(() => saveSiteContent("services", fixed), "Services Saved")) setBase(fixed);
  };
  const move = (from: number, to: number) => setList((l) => { const c = [...l]; const [x] = c.splice(from, 1); c.splice(to, 0, x); return c; });
  const cur = open !== null ? list[open] : null;

  if (cur && open !== null) {
    const set = (k: string, v: unknown) => setList((l) => l.map((s, i) => (i === open ? { ...s, [k]: v } : s)));
    return (
      <>
        <div className="set-h">
          <div><button className="linkbtn" onClick={() => setOpen(null)}>← All Services</button><h2>{cur.name || "Untitled Service"}</h2><p>Web address: {siteUrl.replace(/^https?:\/\//, "")}/services/{cur.slug || slugify(cur.name) || "…"}</p></div>
          <div className="set-acts">
            {base.some((b) => b.slug === cur.slug && cur.slug) && <a className="btn" href={`${siteUrl}/services/${cur.slug}`} target="_blank" rel="noopener"><Icon name="eye" />View Page</a>}
            <button className="btn danger" onClick={() => { if (confirm(`Remove “${cur.name}” from the website? You still need to Save.`)) { setList((l) => l.filter((_, i) => i !== open)); setOpen(null); } }}><Icon name="trash" />Remove</button>
          </div>
        </div>
        <SaveBar dirty={dirty} saving={saving} onSave={save} onDiscard={() => { setList(base); setOpen(null); }} />
        <ContentForm sections={SERVICE_SECTIONS} data={cur as unknown as ContentData} siteUrl={siteUrl} onChange={set} />
        <section className="card size-xl">
          <div className="c-h"><span className="dot" /><h3>Web Address</h3></div>
          <div className="field-row" style={{ maxWidth: 520 }}>
            <label className="fl" htmlFor="svc-slug">Address Ending</label>
            <input id="svc-slug" className="inp" value={cur.slug} placeholder={slugify(cur.name)} onChange={(e) => set("slug", slugify(e.target.value))} />
            <p className="note" style={{ margin: "4px 0 0" }}>Changing this on a live service breaks links people may have saved. Leave it alone unless you need to.</p>
          </div>
        </section>
        {dirty && <div className="web-endsave"><button className="btn primary" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save & Publish"}</button></div>}
      </>
    );
  }

  return (
    <>
      {head("Services", "Each service gets its own page on the website. Use the arrows to change the order they appear in.",
        <button className="btn primary" onClick={() => { setList((l) => [...l, blankService()]); setOpen(list.length); }}><Icon name="plus" />Add Service</button>)}
      <SaveBar dirty={dirty} saving={saving} onSave={save} onDiscard={() => setList(base)} />
      <section className="card size-xl">
        <div className="c-h"><span className="dot" /><h3>Services On The Website</h3><span className="meta">{list.filter((s) => s.visible !== false).length} Showing</span></div>
        <ul className="web-svc-list">
          {list.map((s, i) => (
            <li key={`${s.slug}-${i}`}>
              <button className="web-svc-main" onClick={() => setOpen(i)}>
                <b className="ell">{s.name || "Untitled"}</b>
                <span className="note ell">{s.summary || "No summary yet"}</span>
              </button>
              {s.visible === false ? <span className="pill p-mute">Hidden</span> : <span className="pill p-done">Showing</span>}
              <div className="web-tools">
                <button className="btn icon sm" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label="Move Up" title="Move Up">↑</button>
                <button className="btn icon sm" disabled={i === list.length - 1} onClick={() => move(i, i + 1)} aria-label="Move Down" title="Move Down">↓</button>
                <button className="btn sm" onClick={() => setOpen(i)}><Icon name="edit" />Edit</button>
              </div>
            </li>
          ))}
        </ul>
        <p className="note" style={{ margin: "10px 0 0" }}>These are the website descriptions. Your internal {term("catalogService").inSentencePlural} (with pricing and scope) live on the <Link className="linkbtn" href="/services">{term("catalogService").plural}</Link> page and are never shown publicly.</p>
      </section>
    </>
  );
}

/* ---------- Blog ---------- */
type PostDraft = { title: string; slug: string; excerpt: string; category: string; author: string; content_md: string; read_minutes: number | null; published: boolean; published_at: string | null };
const toDraft = (p?: BlogPost): PostDraft => ({
  title: p?.title ?? "", slug: p?.slug ?? "", excerpt: p?.excerpt ?? "", category: p?.category ?? "", author: p?.author ?? "Nathan Watts",
  content_md: p?.content_md ?? "", read_minutes: p?.read_minutes ?? null, published: p?.published ?? false, published_at: p?.published_at ?? null,
});
const postStatus = (p: { published: boolean; published_at: string | null }) =>
  !p.published ? ["Draft", "p-mute"] : p.published_at && new Date(p.published_at) > new Date() ? ["Scheduled", "p-info"] : ["Published", "p-done"];

function Blog({ posts, siteUrl, setDirty }: { posts: BlogPost[]; siteUrl: string; setDirty: (d: boolean) => void }) {
  const [editing, setEditing] = useState<BlogPost | "new" | null>(null);
  if (editing) return <PostEditor post={editing === "new" ? undefined : editing} siteUrl={siteUrl} setDirty={setDirty} onDone={() => { setDirty(false); setEditing(null); }} />;
  const cats = Array.from(new Set(posts.map((p) => p.category).filter(Boolean)));
  return (
    <>
      {head("Blog Posts", "Helpful articles bring people to your site from Google. Aim for one or two a month that answer questions your clients ask.",
        <button className="btn primary" onClick={() => setEditing("new")}><Icon name="plus" />New Post</button>)}
      <section className="card size-xl">
        <div className="c-h"><span className="dot" /><h3>All Posts</h3><span className="meta">{posts.filter((p) => postStatus(p)[0] === "Published").length} Published · {cats.length} Categories</span></div>
        <DataTable tableKey="web-posts" rows={posts} bulk={{ table: "blog_posts", noun: { singular: "Post", plural: "Posts" }, nameOf: (p) => p.title }} onRowClick={setEditing} empty="No posts yet. Click New Post to write your first one." columns={[
          { key: "title", label: "Title", width: 4, render: (p) => <b>{p.title}</b> },
          { key: "category", label: "Category", width: 1.4, text: (p) => p.category ?? "" },
          { key: "status", label: "Status", width: 1.1, text: (p) => postStatus(p)[0], render: (p) => { const [l, c] = postStatus(p); return <span className={`pill ${c}`}>{l}</span>; } },
          { key: "published_at", label: "Publish Date", width: 1.3, text: (p) => fmtDate(p.published_at), sortValue: (p) => p.published_at ?? "" },
          { key: "updated_at", label: "Last Edited", width: 1.3, text: (p) => fmtDate(p.updated_at), sortValue: (p) => p.updated_at },
        ]} />
      </section>
    </>
  );
}

function PostEditor({ post, siteUrl, setDirty, onDone }: { post?: BlogPost; siteUrl: string; setDirty: (d: boolean) => void; onDone: () => void }) {
  const [base] = useState(toDraft(post));
  const [d, setD] = useState(base);
  const [slugTouched, setSlugTouched] = useState(!!post);
  const dirty = JSON.stringify(d) !== JSON.stringify(base);
  useEffect(() => setDirty(dirty), [dirty, setDirty]);
  useLeaveWarning(dirty);
  const { saving, run } = useSave();
  const toast = useToast(); const router = useRouter();
  const set = <K extends keyof PostDraft>(k: K, v: PostDraft[K]) => setD((x) => ({ ...x, [k]: v }));
  const save = async (publish?: boolean) => {
    const v = { ...d, slug: d.slug || slugify(d.title), read_minutes: readMinutes(d.content_md), published: publish ?? d.published };
    if (await run(() => saveBlogPost(post?.id ?? null, v), publish === false ? "Moved To Drafts" : v.published ? "Post Published" : "Draft Saved")) onDone();
  };
  const [confirmDel, setConfirmDel] = useState(false);
  const removed = () => { setConfirmDel(false); toast("Post Deleted"); router.refresh(); onDone(); };
  const [statusLabel] = postStatus(d);
  const localDate = d.published_at ? new Date(new Date(d.published_at).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10) : "";
  return (
    <>
      <div className="set-h">
        <div><button className="linkbtn" onClick={() => { if (!dirty || confirm("Leave without saving?")) onDone(); }}>← All Posts</button><h2>{post ? "Edit Post" : "New Post"}</h2><p>Status: {statusLabel}{d.content_md ? ` · About ${readMinutes(d.content_md)} min read` : ""}</p></div>
        <div className="set-acts">
          {post?.published && <a className="btn" href={`${siteUrl}/blog/${post.slug}`} target="_blank" rel="noopener"><Icon name="eye" />View Post</a>}
          {post && <button className="btn danger" onClick={() => setConfirmDel(true)}><Icon name="trash" />Delete</button>}
          {post && confirmDel && <DeleteConfirm table="blog_posts" id={post.id} name={post.title || "Post"} note="It comes off the website too."
            onConfirm={() => deleteBlogPost(post.id)} onClose={() => setConfirmDel(false)} onDeleted={removed} />}
          {d.published
            ? <><button className="btn" disabled={saving} onClick={() => save(false)}>Unpublish</button><button className="btn primary" disabled={saving || !dirty} onClick={() => save()}>{saving ? "Saving…" : "Save Changes"}</button></>
            : <><button className="btn" disabled={saving} onClick={() => save(false)}>Save Draft</button><button className="btn primary shimmer" disabled={saving} onClick={() => save(true)}>{saving ? "Saving…" : "Publish"}</button></>}
        </div>
      </div>
      <div className="set-two">
        <section className="card">
          <div className="c-h"><span className="dot" /><h3>Article</h3></div>
          <div className="form-grid">
            <div className="full field-row"><label className="fl" htmlFor="bp-title">Title</label>
              <input id="bp-title" className="inp" value={d.title} onChange={(e) => { set("title", e.target.value); if (!slugTouched) set("slug", slugify(e.target.value)); }} /></div>
            <div className="full field-row"><label className="fl" htmlFor="bp-ex">Short Summary <span className="web-count">{d.excerpt.length} / 160</span></label>
              <textarea id="bp-ex" className="inp" rows={2} value={d.excerpt} onChange={(e) => set("excerpt", e.target.value)} />
              <p className="note" style={{ margin: "4px 0 0" }}>Shown on the blog list and in Google results.</p></div>
            <div className="full"><MarkdownField id="bp-body" label="Article Text" value={d.content_md} onChange={(v) => set("content_md", v as string)} rows={22} /></div>
          </div>
        </section>
        <section className="card">
          <div className="c-h"><span className="dot" /><h3>Details</h3></div>
          <div className="form-grid" style={{ gridTemplateColumns: "1fr" }}>
            <div className="field-row"><label className="fl" htmlFor="bp-cat">Category</label>
              <input id="bp-cat" className="inp" list="bp-cats" value={d.category} onChange={(e) => set("category", e.target.value)} />
              <datalist id="bp-cats">{["Cost Savings", "Operations", "Processes", "Technology", "About Selah", "Chattanooga Business"].map((c) => <option key={c} value={c} />)}</datalist></div>
            <div className="field-row"><label className="fl" htmlFor="bp-author">Author</label><input id="bp-author" className="inp" value={d.author} onChange={(e) => set("author", e.target.value)} /></div>
            <div className="field-row"><label className="fl" htmlFor="bp-date">Publish Date</label>
              <input id="bp-date" className="inp" type="date" value={localDate} onChange={(e) => set("published_at", e.target.value ? new Date(`${e.target.value}T09:00:00`).toISOString() : null)} />
              <p className="note" style={{ margin: "4px 0 0" }}>Pick a future date to schedule a published post. Leave blank to use today.</p></div>
            <div className="field-row"><label className="fl" htmlFor="bp-slug">Web Address</label>
              <input id="bp-slug" className="inp" value={d.slug} onChange={(e) => { setSlugTouched(true); set("slug", slugify(e.target.value)); }} />
              <p className="note" style={{ margin: "4px 0 0" }}>{siteUrl.replace(/^https?:\/\//, "")}/blog/{d.slug || "…"}</p></div>
            <div className="web-tip">
              <b>Tips For Ranking On Google</b>
              <ul>
                <li>Answer one question a business owner would type into Google.</li>
                <li>Use that question (or close to it) in the title.</li>
                <li>Use <code>##</code> headings to break up the article.</li>
                <li>Aim for 600–1,200 words.</li>
                <li>End with a link to <code>/book</code> or a service page.</li>
              </ul>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

/* ---------- Consultation requests ---------- */
function Requests({ rows }: { rows: Inquiry[] }) {
  const [filter, setFilter] = useState<"open" | "all">("open");
  const [open, setOpen] = useState<Inquiry | null>(null);
  const shown = filter === "open" ? rows.filter((r) => !["Won", "Not A Fit"].includes(r.status)) : rows;
  return (
    <>
      {head("Consultation Requests", "People who filled out the Book a Free Consultation form on the website, newest first.")}
      <section className="card size-xl">
        <div className="c-h"><span className="dot" /><h3>Requests</h3>
          <div className="tabs" style={{ margin: 0 }}>
            <button className={`tab ${filter === "open" ? "on" : ""}`} onClick={() => setFilter("open")}>Open <span className="cnt">{rows.filter((r) => !["Won", "Not A Fit"].includes(r.status)).length}</span></button>
            <button className={`tab ${filter === "all" ? "on" : ""}`} onClick={() => setFilter("all")}>All <span className="cnt">{rows.length}</span></button>
          </div>
        </div>
        <DataTable tableKey="web-inquiries" rows={shown} bulk={{ table: "website_inquiries", noun: { singular: "Request", plural: "Requests" }, nameOf: (r) => [r.name, r.company].filter(Boolean).join(" · ") }} onRowClick={setOpen} empty="No requests yet. They'll show up here as soon as someone fills out the form." columns={[
          { key: "created_at", label: "Received", width: 1.3, text: (r) => fmtWhen(r.created_at), sortValue: (r) => r.created_at },
          { key: "name", label: "Name", width: 1.6, render: (r) => <b>{r.name}</b>, text: (r) => r.name },
          { key: "company", label: term("company").singular, width: 1.6, text: (r) => r.company ?? "" },
          { key: "interests", label: "Interested In", width: 2.2, text: (r) => r.interests.join(", ") },
          { key: "status", label: "Status", width: 1.1, text: (r) => r.status, render: (r) => <span className={`pill ${INQUIRY_PILL[r.status] ?? "p-mute"}`}>{r.status}</span> },
        ]} />
      </section>
      {open && <RequestDrawer key={open.id} q={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function RequestDrawer({ q, onClose }: { q: Inquiry; onClose: () => void }) {
  const [status, setStatus] = useState(q.status);
  const [notes, setNotes] = useState(q.internal_notes ?? "");
  const [busy, setBusy] = useState(false);
  const [linked, setLinked] = useState({ company: q.company_id, contact: q.contact_id });
  const toast = useToast(); const router = useRouter();
  const dirty = status !== q.status || notes !== (q.internal_notes ?? "");
  async function save() {
    setBusy(true); const r = await updateInquiry(q.id, { status, internal_notes: notes }); setBusy(false);
    if (!r.ok) return toast(r.error, true);
    toast("Request Updated"); router.refresh(); onClose();
  }
  async function toCrm() {
    setBusy(true); const r = await inquiryToCrm(q.id); setBusy(false);
    if (!r.ok) return toast(r.error, true);
    setLinked({ company: r.companyId ?? null, contact: r.contactId ?? null });
    toast(`Added To ${term("contact").plural}`); router.refresh();
  }
  const [confirmDel, setConfirmDel] = useState(false);
  const removed = () => { setConfirmDel(false); toast("Request Deleted"); router.refresh(); onClose(); };
  const card = q.source === "Digital Card";
  const row = (k: string, v: React.ReactNode) => v ? <div className="field"><div className="k">{k}</div><div className="v" style={{ whiteSpace: "normal" }}>{v}</div></div> : null;
  return (
    <Drawer title={q.name} onClose={onClose} footer={<>
      <button className="btn ghost danger" onClick={() => setConfirmDel(true)} disabled={busy}><Icon name="trash" />Delete</button>
      {confirmDel && <DeleteConfirm table="website_inquiries" id={q.id} name={`Request From ${q.name}`} onConfirm={() => deleteInquiry(q.id)}
        onClose={() => setConfirmDel(false)} onDeleted={removed} />}
      <span style={{ flex: 1 }} />
      <button className="btn" onClick={onClose}>Close</button>
      <button className="btn primary" onClick={save} disabled={busy || !dirty}>Save</button>
    </>}>
      <p className="note" style={{ marginTop: 0 }}>Received {fmtWhen(q.created_at)}{card && <> · <span className="tag">Digital Card</span></>}</p>
      <div className="btn-row web-acts">
        {q.email && <a className="btn primary" href={`mailto:${q.email}?subject=${encodeURIComponent(card ? "Great connecting with you" : "Your free consultation with Selah Consulting")}`}><Icon name="mail" />Email</a>}
        {q.phone && <a className="btn" href={`tel:${q.phone.replace(/[^\d+]/g, "")}`}><Icon name="phone" />Call</a>}
        {linked.contact
          ? <Link className="btn" href={`/contacts/${linked.contact}`}><Icon name="user" />Open {term("contact").singular}</Link>
          : <button className="btn" onClick={toCrm} disabled={busy}><Icon name="plus" />Add To CRM</button>}
        {linked.company && <Link className="btn" href={`/companies/${linked.company}`}><Icon name="building" />Open {term("company").singular}</Link>}
      </div>
      <div className="fields" style={{ margin: "16px 0" }}>
        {row("Email", q.email && <a className="linkbtn" style={{ fontSize: 14 }} href={`mailto:${q.email}`}>{q.email}</a>)}
        {row("Phone", q.phone)}
        {row(term("company").singular, q.company)}
        {row("Role", q.job_title)}
        {row("Employees", q.company_size)}
        {row("Best Times", q.preferred_times)}
        {row("Heard About Us", q.how_heard)}
      </div>
      {q.interests.length > 0 && <><div className="fl">Interested In</div><div className="chips" style={{ marginBottom: 14 }}>{q.interests.map((i) => <span key={i} className="tag">{i}</span>)}</div></>}
      {q.challenge && <><div className="fl">{card ? "Where We Met" : "Biggest Challenge"}</div><p className="web-quote">{q.challenge}</p></>}
      <div className="form-grid" style={{ gridTemplateColumns: "1fr" }}>
        <div className="field-row"><label className="fl" htmlFor="iq-status">Status</label>
          <select id="iq-status" className="sel" value={status} onChange={(e) => setStatus(e.target.value)}>{INQUIRY_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></div>
        <div className="field-row"><label className="fl" htmlFor="iq-notes">Internal Notes</label>
          <textarea id="iq-notes" className="inp" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Only you can see these." /></div>
      </div>
    </Drawer>
  );
}

/* ---------- Google & SEO checklist ---------- */
function SeoGuide({ siteUrl, settings, posts, go }: { siteUrl: string; settings: ContentData; posts: number; go: (s: Sec) => void }) {
  const has = (k: string) => typeof settings[k] === "string" && (settings[k] as string).trim() !== "";
  const items: { done: boolean | null; title: string; text: React.ReactNode }[] = [
    { done: true, title: "Search-Friendly Website", text: "Service pages, a Chattanooga page, questions and answers, a sitemap and business details Google can read are all in place." },
    { done: null, title: "Google Search Console", text: <>Tells Google your site exists and shows which searches find you. Go to <a className="linkbtn" href="https://search.google.com/search-console" target="_blank" rel="noopener">search.google.com/search-console</a>, add <b>{company().domain}</b> as a Domain property, and add the TXT record it gives you in Microsoft 365 (Settings → Domains → {company().domain} → DNS records). Then submit <code>{siteUrl}/sitemap.xml</code> under Sitemaps.</> },
    { done: has("googleBusinessUrl"), title: "Google Business Profile", text: <>The biggest step for showing up on Google Maps and “near me” searches. Create it free at <a className="linkbtn" href="https://business.google.com" target="_blank" rel="noopener">business.google.com</a> as a service-area business in Chattanooga, pick “Business Management Consultant” as the category, add your website, then paste its link in <a className="linkbtn" href="/settings?s=company">Company Profile</a>.</> },
    { done: null, title: "Bing Webmaster Tools", text: <>Covers Bing, Yahoo and DuckDuckGo. At <a className="linkbtn" href="https://www.bing.com/webmasters" target="_blank" rel="noopener">bing.com/webmasters</a> choose “Import from Google Search Console”. It takes about one minute.</> },
    { done: has("linkedinUrl"), title: "LinkedIn Company Page", text: <>Create a Selah Consulting page, link it to your website, and paste its link in <a className="linkbtn" href="/settings?s=company">Company Profile</a>.</> },
    { done: null, title: "Reviews", text: "Ask every happy client for a Google review. Reviews are one of the strongest local ranking signals." },
    { done: null, title: "Local Listings", text: "Join the Chattanooga Area Chamber of Commerce and list the business on the BBB, Yelp, Apple Business Connect and Bing Places, using the exact same name, city, phone and website everywhere." },
    { done: posts >= 6, title: "Blog Regularly", text: <>{posts} posts so far. One or two helpful posts a month, each answering a real question, builds traffic over time. <button className="linkbtn" onClick={() => go("blog")}>Write a Post</button></> },
  ];
  return (
    <>
      {head("Google & SEO", `What helps ${company().domain} show up when Chattanooga business owners search. Work down the list.`)}
      <section className="card size-xl">
        <div className="c-h"><span className="dot" /><h3>Checklist</h3><span className="meta">{items.filter((i) => i.done).length} Of {items.length} Done</span></div>
        <ol className="web-check">
          {items.map((it) => (
            <li key={it.title} className={it.done ? "done" : ""}>
              <span className={`pill ${it.done ? "p-done" : it.done === false ? "p-att" : "p-mute"}`}>{it.done ? "Done" : "To Do"}</span>
              <div><b>{it.title}</b><p>{it.text}</p></div>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

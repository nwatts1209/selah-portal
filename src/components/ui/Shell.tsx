"use client";
import Link from "next/link";
import { BrandMark } from "@/components/ui/BrandMark";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "./Icon";
import { term } from "@/lib/terms";
import { useToast } from "./Toast";
import { useNotifications } from "@/lib/notifications";
import { UnsavedHost } from "./UnsavedHost";
import { CommandPalette } from "./CommandPalette";

type Item = { href: string; label: string; icon: string; soon?: boolean; badge?: "all" | "leads" };
/** Built at render time so renamed terms show up in the menu. */
const sections = (): { label?: string; items: Item[] }[] => [
  { items: [{ href: "/home", label: "Home", icon: "home" }, { href: "/notifications", label: "Notifications", icon: "bell", badge: "all" }] },
  { label: "CRM", items: [
    { href: "/companies", label: term("company").plural, icon: "building", badge: "leads" },
    { href: "/contacts", label: term("contact").plural, icon: "users" },
    { href: "/files", label: term("file").plural, icon: "folder" },
  ] },
  { label: "Work", items: [
    { href: "/engagements", label: term("engagement").plural, icon: "list" },
    { href: "/services", label: term("catalogService").plural, icon: "layers" },
    { href: "/services/questions", label: `${term("question").singular} Library`, icon: "edit" },
    { href: "/documents", label: term("document").plural, icon: "doc" },
    { href: "/tools", label: "Tools", icon: "calc" },
  ] },
  { label: "Marketing", items: [
    { href: "/website", label: "Website", icon: "globe" },
  ] },
];

/** Active menu item: the longest matching menu address wins (so /services/questions doesn't also light up /services). */
const isOn = (path: string, href: string) => path.startsWith(href) && !sections().some((s) => s.items.some((i) => i.href !== href && i.href.startsWith(href) && path.startsWith(i.href)));

export function Shell({ children, userName, userId }: { children: React.ReactNode; userName: string; userId: string }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const { items, unread } = useNotifications();
  const newLeads = items.filter((n) => n.kind === "website_lead" && !n.read_at).length;
  const badge = (it: Item) => it.badge === "all" ? (unread > 0 && <span className="navcnt" aria-label={`${unread} unread`}>{unread > 99 ? "99+" : unread}</span>)
    : it.badge === "leads" ? (newLeads > 0 && <span className="navcnt soft">{newLeads} New {newLeads === 1 ? "Lead" : "Leads"}</span>) : null;
  useEffect(() => setOpen(false), [path]);
  useEffect(() => { // background Outlook sync, at most once per browser session (the server also limits it to every 10 minutes)
    try { if (sessionStorage.getItem("ms-auto-sync")) return; sessionStorage.setItem("ms-auto-sync", "1"); } catch { /* storage blocked */ }
    fetch("/api/microsoft/sync?auto=1", { method: "POST" }).catch(() => {});
  }, []);
  return (
    <div className="app">
      <aside className={`side ${open ? "open" : ""}`} aria-label="Main Menu">
        <Link href="/home" className="brand"><BrandMark size={38} /><div><b>Selah Portal</b><small>Admin</small></div></Link>
        {sections().map((s, i) => (
          <nav className="nav" key={i}>
            {s.label && <div className="navlab">{s.label}</div>}
            {s.items.map((it) =>
              it.soon ? (
                <button key={it.href} className="navitem soon" onClick={() => toast("Coming In A Later Phase")}><Icon name={it.icon} />{it.label}<span className="soon-t">Later</span></button>
              ) : (
                <Link key={it.href} href={it.href} className={isOn(path, it.href) ? "on" : ""}><Icon name={it.icon} />{it.label}{badge(it)}</Link>
              ),
            )}
          </nav>
        ))}
        <div className="spacer" />
        <nav className="nav">
          <Link href="/settings" className={path.startsWith("/settings") ? "on" : ""}><Icon name="gear" />Settings</Link>
          <form action="/auth/signout" method="post"><button className="navitem" type="submit"><Icon name="logout" />Sign Out</button></form>
        </nav>
      </aside>
      <div className="mtop">
        <button className="btn icon" onClick={() => setOpen(true)} aria-label="Open Menu"><Icon name="menu" /></button>
        <BrandMark size={30} />
        <b style={{ fontFamily: "var(--sl-font-display)", fontWeight: 600 }}>Selah Portal</b>
        <Link href="/notifications" className="btn icon mbell" aria-label={unread ? `Notifications, ${unread} Unread` : "Notifications"}><Icon name="bell" />{unread > 0 && <span className="bellcount">{unread > 99 ? "99+" : unread}</span>}</Link>
      </div>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <main className="main" data-user={userName}>{children}</main>
      <UnsavedHost userId={userId} />
      <CommandPalette nav={[...sections().flatMap((s) => s.items).filter((it) => !it.soon), { href: "/settings", label: "Settings", icon: "gear" }]} />
    </div>
  );
}

export function ThemeToggle() {
  function flip() {
    const root = document.documentElement;
    const cur = root.dataset.theme || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
    const nx = cur === "dark" ? "light" : "dark";
    root.dataset.theme = nx;
    try { localStorage.setItem("sl-theme", nx); } catch {}
  }
  return <button className="btn icon" onClick={flip} aria-label="Switch Light Or Dark Mode" title="Switch Light Or Dark Mode"><Icon name="sun" /></button>;
}

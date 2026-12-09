"use client";
import "./portal.css";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/ui/BrandMark";
import { Icon } from "@/components/ui/Icon";
import { company } from "@/lib/company";
import { term } from "@/lib/terms";
import { initialsOf, portalTimeZone, todos, TZ_COOKIE, unreadCount } from "@/lib/portal/derive";
import { usePortal } from "./PortalContext";
import { UnsavedHost } from "@/components/ui/UnsavedHost";

type NavItem = { href: string; label: string; icon: string; also?: string[]; badge?: number };

/** Client Portal frame: navy top bar (desktop tabs) and a bottom tab bar on phones. */
export function PortalShell({ children, userId }: { children: React.ReactNode; userId: string }) {
  const p = usePortal();
  const path = usePathname();
  const router = useRouter();
  useEffect(() => { // show times in this visitor's time zone
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!tz || tz === portalTimeZone()) return;
    document.cookie = `${TZ_COOKIE}=${encodeURIComponent(tz)}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  }, [router]);
  const todoCount = todos(p).length, unread = unreadCount(p.messages);
  const nav: NavItem[] = [
    { href: "/portal", label: "Home", icon: "home" },
    { href: "/portal/todo", label: "To-Do", icon: "check", also: ["/portal/questions", "/portal/choices"], badge: todoCount },
    { href: "/portal/documents", label: term("document").plural, icon: "doc", also: ["/portal/invoices"] },
    { href: "/portal/files", label: term("file").plural, icon: "folder" },
    { href: "/portal/savings", label: "Savings", icon: "money" },
    { href: "/portal/messages", label: "Messages", icon: "mail", badge: unread },
  ];
  const on = (n: NavItem) => (n.href === "/portal" ? path === "/portal" : path.startsWith(n.href) || !!n.also?.some((a) => path.startsWith(a)));
  const badge = (n: NavItem) => (n.badge ? <i className="cp-badge" aria-label={`${n.badge} new`}>{n.badge > 99 ? "99+" : n.badge}</i> : null);

  return (
    <div className="cp">
      <header className="cp-top">
        <div className="cp-top-in">
          <Link href="/portal" className="cp-brand" aria-label={`${company().name} Home`}>
            <BrandMark size={34} label={company().name} />
            <span><b>{company().name}</b><small>{p.company?.name}</small></span>
          </Link>
          <nav className="cp-tnav" aria-label="Portal">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className={on(n) ? "on" : ""} aria-current={on(n) ? "page" : undefined}>{n.label}{badge(n)}</Link>
            ))}
          </nav>
          <UserMenu name={p.contact?.full_name ?? ""} email={p.contact?.email ?? ""} />
        </div>
      </header>
      <main className="cp-main" id="main">{children}</main>
      <nav className="cp-bnav" aria-label="Portal">
        {nav.map((n) => (
          <Link key={n.href} href={n.href} className={on(n) ? "on" : ""} aria-current={on(n) ? "page" : undefined}>
            <Icon name={n.icon} size={22} /><span>{n.label}</span>{badge(n)}
          </Link>
        ))}
      </nav>
      <UnsavedHost userId={userId} />
    </div>
  );
}

function UserMenu({ name, email }: { name: string; email: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", down); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", down); document.removeEventListener("keydown", key); };
  }, [open]);
  function flipTheme() {
    const root = document.documentElement;
    const cur = root.dataset.theme || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
    const nx = cur === "dark" ? "light" : "dark";
    root.dataset.theme = nx;
    try { localStorage.setItem("sl-theme", nx); } catch { /* storage blocked */ }
  }
  return (
    <div className="cp-me" ref={box}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label="Your Account" title={name}>{initialsOf(name)}</button>
      {open && (
        <div className="cp-menu" role="menu">
          <div className="who"><b>{name}</b><small>{email}</small></div>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); router.push("/portal/account"); }}><Icon name="idcard" />Sign-In &amp; Security</button>
          <button type="button" role="menuitem" onClick={flipTheme}><Icon name="sun" />Light Or Dark Mode</button>
          <form action="/auth/signout" method="post"><button type="submit" role="menuitem"><Icon name="logout" />Sign Out</button></form>
        </div>
      )}
    </div>
  );
}

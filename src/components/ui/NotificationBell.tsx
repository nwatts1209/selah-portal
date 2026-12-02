"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { KINDS, markRead, useNotifications, whenText, type Notification } from "@/lib/notifications";

/** One alert row: icon, title, detail, time. Used in the bell dropdown and on the Notifications page. */
export function NotificationRow({ n, onOpen, extra }: { n: Notification; onOpen: (n: Notification) => void; extra?: React.ReactNode }) {
  const k = KINDS[n.kind];
  return (
    <li className={`nitem ${n.read_at ? "" : "unread"}`}>
      <button type="button" className="nitem-b" onClick={() => onOpen(n)}>
        <span className="nic" style={{ "--c": k?.color } as React.CSSProperties}><Icon name={k?.icon ?? "bell"} /></span>
        <span className="nitem-t"><b>{n.title}</b>{n.body && <span>{n.body}</span>}</span>
        <time dateTime={n.created_at}>{whenText(n.created_at)}</time>
      </button>
      {extra}
    </li>
  );
}

export function useOpenNotification() {
  const router = useRouter();
  return (n: Notification) => { if (!n.read_at) markRead([n.id]); if (n.link) router.push(n.link); };
}

/** Bell at the top right of every admin page, with the unread count and a dropdown of recent alerts. */
export function NotificationBell() {
  const { items, unread } = useNotifications();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const openN = useOpenNotification();
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !wrap.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  const label = unread ? `Notifications, ${unread} Unread` : "Notifications";
  return (
    <div className="bellwrap" ref={wrap}>
      <button className="btn icon" aria-label={label} title={label} aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(!open)}>
        <Icon name="bell" />{unread > 0 && <span className="bellcount">{unread > 99 ? "99+" : unread}</span>}
      </button>
      {open && (
        <div className="ndrop" role="dialog" aria-label="Notifications">
          <div className="ndrop-h"><b>Notifications</b>{unread > 0 && <button className="linkbtn" onClick={() => markRead("all")}>Mark All Read</button>}</div>
          {items.length === 0 ? <p className="note ndrop-empty">Nothing yet. Website leads, signing and Client Portal activity show up here.</p>
            : <ul className="nlist">{items.slice(0, 6).map((n) => <NotificationRow key={n.id} n={n} onOpen={(x) => { setOpen(false); openN(x); }} />)}</ul>}
          <div className="ndrop-f"><Link className="linkbtn" href="/notifications" onClick={() => setOpen(false)}>See All Notifications</Link></div>
        </div>
      )}
    </div>
  );
}

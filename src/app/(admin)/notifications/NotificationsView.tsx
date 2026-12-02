"use client";
import { useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { NotificationRow, useOpenNotification } from "@/components/ui/NotificationBell";
import { KINDS, markRead, markUnread, useNotifications, type NotificationKind, type NotifyPrefs } from "@/lib/notifications";
import { saveNotifyPrefs } from "@/lib/notificationActions";

/** Every alert, newest first, plus the switches for which events create one. */
export function NotificationsView({ prefs: initial }: { prefs: NotifyPrefs }) {
  const { items, unread, loaded } = useNotifications();
  const [tab, setTab] = useState<"unread" | "all">("unread");
  const [prefs, setPrefs] = useState<NotifyPrefs>(initial);
  const toast = useToast();
  const openN = useOpenNotification();
  const shown = tab === "unread" ? items.filter((n) => !n.read_at) : items;

  async function flip(k: keyof NotifyPrefs) {
    const on = k === "email_me" ? !prefs[k] : prefs[k] === false;
    const next = { ...prefs, [k]: on };
    setPrefs(next);
    const r = await saveNotifyPrefs(next);
    if (!r.ok) { setPrefs(prefs); toast(r.error ?? "Could not save.", true); }
  }
  const isOn = (k: keyof NotifyPrefs) => (k === "email_me" ? prefs[k] === true : prefs[k] !== false);

  return (
    <>
      <PageHeader eyebrow="Alerts" title="Notifications" sub="Everything that needs your attention, newest first." />
      <div className="notif-grid">
        <section className="card">
          <div className="c-h"><span className="dot" /><h3>All Notifications</h3>
            {unread > 0 && <button className="btn sm ghost" onClick={() => markRead("all")}><Icon name="check" />Mark All Read</button>}</div>
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === "unread"} className={`tab ${tab === "unread" ? "on" : ""}`} onClick={() => setTab("unread")}>Unread <span className="cnt">{unread}</span></button>
            <button role="tab" aria-selected={tab === "all"} className={`tab ${tab === "all" ? "on" : ""}`} onClick={() => setTab("all")}>All <span className="cnt">{items.length}</span></button>
          </div>
          {!loaded ? <p className="note">Loading…</p>
            : shown.length === 0 ? <p className="note">{tab === "unread" ? "You're all caught up." : "No notifications yet. Website leads, signing and Client Portal activity show up here."}</p>
            : <ul className="nlist notif-list">{shown.map((n) => (
              <NotificationRow key={n.id} n={n} onOpen={openN} extra={
                <button className="btn icon sm ghost nitem-x" title={n.read_at ? "Mark Unread" : "Mark Read"} aria-label={n.read_at ? "Mark Unread" : "Mark Read"}
                  onClick={() => (n.read_at ? markUnread(n.id) : markRead([n.id]))}><Icon name={n.read_at ? "eye" : "check"} /></button>} />
            ))}</ul>}
        </section>
        <section className="card" style={{ "--c": "var(--sl-blue-soft)" } as React.CSSProperties}>
          <div className="c-h"><span className="dot" /><h3>What Alerts Me</h3></div>
          <div className="prefs">
            {(Object.keys(KINDS) as NotificationKind[]).map((k) => (
              <div className="pref" key={k}><span>{KINDS[k].pref}</span>
                <button className={`switch ${isOn(k) ? "on" : ""}`} role="switch" aria-checked={isOn(k)} aria-label={KINDS[k].pref} onClick={() => flip(k)} /></div>
            ))}
            <div className="pref"><span>Also email me about each alert</span>
              <button className={`switch ${isOn("email_me") ? "on" : ""}`} role="switch" aria-checked={isOn("email_me")} aria-label="Also email me about each alert" onClick={() => flip("email_me")} /></div>
          </div>
          <p className="note" style={{ margin: "10px 0 0" }}>New website leads already email you; that stays on either way.</p>
        </section>
      </div>
    </>
  );
}

"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ActionMenu } from "@/components/ui/ActionMenu";

export type TabMember = { key: string; label: string; count?: number; badge?: ReactNode };
export type TabGroup = { key: string; label: string; count?: number; badge?: ReactNode; members?: TabMember[] };

/**
 * Record-page tab row that is always visible (Overview included).
 * Groups hold one or more sub-views; a group with several shows small sub-tabs underneath.
 * Desktop: tabs that don't fit fold into "More ▾" (never sideways scrolling).
 * Phones: one "Section" picker (native list). Every view keeps its own ?tab= link.
 */
export function GroupTabs({ groups, current, hrefFor, label }: { groups: TabGroup[]; current: string; hrefFor: (key: string) => string; label: string }) {
  const router = useRouter();
  const membersOf = (g: TabGroup) => g.members ?? [{ key: g.key, label: g.label }];
  const active = groups.find((g) => membersOf(g).some((m) => m.key === current)) ?? groups[0];
  const bar = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState<string[]>([]);

  useLayoutEffect(() => {
    const el = bar.current; if (!el) return;
    const fit = () => {
      const tabs = Array.from(el.querySelectorAll<HTMLElement>("[data-g]"));
      tabs.forEach((t) => (t.hidden = false));
      const more = el.querySelector<HTMLElement>(".gt-more"); if (more) more.hidden = false;
      const out: string[] = [];
      for (let i = tabs.length - 1; i > 0 && el.scrollWidth > el.clientWidth + 1; i--) {
        if (tabs[i].dataset.g === active.key) continue;
        tabs[i].hidden = true; out.unshift(tabs[i].dataset.g!);
      }
      if (more) more.hidden = out.length === 0;
      setHidden((h) => (h.join() === out.join() ? h : out));
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    return () => ro.disconnect();
  }, [active.key, groups.length]);

  const first = (g: TabGroup) => membersOf(g)[0].key;
  const subs = membersOf(active);
  return (
    <div className="gt">
      <div className="tabs gt-row" role="tablist" aria-label={label} ref={bar}>
        {groups.map((g) => (
          <Link key={g.key} data-g={g.key} href={hrefFor(first(g))} scroll={false} role="tab" aria-selected={g.key === active.key} className={`tab ${g.key === active.key ? "on" : ""}`}>
            {g.label}{g.badge ?? (g.count !== undefined ? <span className="cnt">{g.count}</span> : null)}
          </Link>
        ))}
        <span className="gt-more">
          <ActionMenu label="More Sections" trigger={<>More <span aria-hidden="true">▾</span></>} triggerClass="tab"
            items={groups.filter((g) => hidden.includes(g.key)).map((g) => ({ label: g.count !== undefined ? `${g.label} (${g.count})` : g.label, onSelect: () => router.push(hrefFor(first(g)), { scroll: false }) }))} />
        </span>
      </div>
      <label className="gt-pick">
        <span className="gt-pick-l">Section</span>
        <select value={current} aria-label={label} onChange={(e) => router.push(hrefFor(e.target.value), { scroll: false })}>
          {groups.map((g) => membersOf(g).length > 1
            ? <optgroup key={g.key} label={g.label}>{membersOf(g).map((m) => <option key={m.key} value={m.key}>{m.label}{m.count !== undefined ? ` (${m.count})` : ""}</option>)}</optgroup>
            : <option key={g.key} value={first(g)}>{g.label}{g.count !== undefined ? ` (${g.count})` : ""}</option>)}
        </select>
      </label>
      {subs.length > 1 && (
        <div className="gt-sub" role="tablist" aria-label={active.label}>
          {subs.map((m) => (
            <Link key={m.key} href={hrefFor(m.key)} scroll={false} role="tab" aria-selected={m.key === current} className={m.key === current ? "on" : ""}>
              {m.label}{m.badge ?? (m.count !== undefined ? <span className="cnt">{m.count}</span> : null)}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

"use client";
import { useEffect, useState } from "react";
import { RecordForm } from "@/components/ui/RecordForm";
import { useToast } from "@/components/ui/Toast";
import { FORMS } from "@/lib/forms";
import { term } from "@/lib/terms";
import { saveRecord } from "@/lib/actions";
import { supabaseBrowser } from "@/lib/supabase/client";
import { SERVICE_COLUMNS, addWeeks, engagementFeeFromService, phaseWeeks, toService } from "@/lib/services";
import type { CatalogService, CompanyLite, Contact, Engagement, EngagementType, PickLists } from "@/lib/types";

export function EngagementForm({ engagement, defaults, types, companies, contacts, pickLists, services: given, onClose, onSaved }: {
  engagement: Engagement | null; defaults?: Partial<Engagement>; types: EngagementType[]; companies: CompanyLite[]; contacts: Contact[];
  pickLists: PickLists; services?: CatalogService[]; onClose: () => void; onSaved?: (id: string) => void;
}) {
  const [services, setServices] = useState<CatalogService[]>(given ?? []);
  const [picked, setPicked] = useState<{ serviceId: string | null; start: string | null }>({ serviceId: engagement?.service_id ?? defaults?.service_id ?? null, start: engagement?.start_date ?? defaults?.start_date ?? null });
  const [makeTasks, setMakeTasks] = useState(true);
  const [owners, setOwners] = useState<{ value: string; label: string }[]>([]);
  const toast = useToast();
  useEffect(() => {
    if (given) return;
    let cancel = false;
    supabaseBrowser().from("services").select(SERVICE_COLUMNS).eq("active", true).order("sort_order").then(({ data }) => {
      if (!cancel) setServices((data ?? []).map((r) => toService(r as Record<string, unknown>)).filter((s) => s.kind === "Core Service"));
    });
    return () => { cancel = true; };
  }, [given]);
  // Owner choices: the people who run engagements (admin logins).
  useEffect(() => {
    let cancel = false;
    supabaseBrowser().from("profiles").select("id, full_name, email").eq("role", "admin").order("full_name").then(({ data }) => {
      // Skip automation logins (e.g. the sync bot); they never run engagements.
      if (!cancel) setOwners((data ?? []).filter((r) => !/bot@/i.test(String(r.email ?? ""))).map((r) => ({ value: r.id as string, label: (r.full_name as string) || (r.email as string) || "—" })));
    });
    return () => { cancel = true; };
  }, []);
  const svc = services.find((s) => s.id === picked.serviceId);
  const canMakeTasks = !engagement && !!svc && svc.phases.length > 0;

  return (
    <RecordForm table="engagements" title={engagement ? `Edit: ${engagement.name}` : `New ${term("engagement").singular}`} fields={FORMS.engagements}
      initial={(engagement ?? { stage: "Lead", status: "Active", ...defaults }) as unknown as Record<string, unknown> & { id?: string }}
      ctx={{ pickLists, companies, contacts, options: {
        engagement_type_id: types.filter((t) => t.active).map((t) => ({ value: t.id, label: t.name })),
        service_id: services.map((s) => ({ value: s.id, label: s.name })),
        owner_id: owners,
      } }}
      onFieldChange={(name, value, v) => {
        if (name === "service_id") {
          const s = services.find((x) => x.id === value);
          setPicked((p) => ({ ...p, serviceId: (value as string) || null }));
          if (!s) return;
          const start = (v.start_date as string) || "";
          return { ...engagementFeeFromService(s), ...(start && s.duration_max_weeks ? { target_end_date: addWeeks(start, s.duration_max_weeks) } : {}),
            ...(!v.scope_summary && s.summary ? { scope_summary: s.summary } : {}) };
        }
        if (name === "start_date") {
          setPicked((p) => ({ ...p, start: (value as string) || null }));
          const s = services.find((x) => x.id === v.service_id);
          if (s?.duration_max_weeks && value) return { target_end_date: addWeeks(String(value), s.duration_max_weeks) };
        }
      }}
      extra={canMakeTasks ? (
        <label className="check"><input type="checkbox" checked={makeTasks} onChange={(e) => setMakeTasks(e.target.checked)} />
          Create {svc!.phases.length} {term("task").plural}, One Per Phase{picked.start ? " (Due At The End Of Each Phase)" : ""}</label>
      ) : undefined}
      deletable={!!engagement} onClose={onClose}
      afterSave={async (id) => {
        if (engagement) return;
        if (canMakeTasks && makeTasks && svc) {
          for (const p of svc.phases) {
            const r = await saveRecord("engagement_tasks", null, { engagement_id: id, title: `${p.name} (${phaseWeeks(p)})`, status: "To Do",
              due_date: picked.start ? addWeeks(picked.start, Math.max(p.end_week, 1)) : null });
            if (!r.ok) { toast(r.error, true); break; }
          }
        }
        onSaved?.(id);
      }} />
  );
}

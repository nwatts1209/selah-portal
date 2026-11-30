"use client";
import { RecordForm } from "@/components/ui/RecordForm";
import { FORMS } from "@/lib/forms";
import type { CompanyLite, Contact, Engagement, EngagementType, PickLists } from "@/lib/types";

export function EngagementForm({ engagement, defaults, types, companies, contacts, pickLists, onClose, onSaved }: {
  engagement: Engagement | null; defaults?: Partial<Engagement>; types: EngagementType[]; companies: CompanyLite[]; contacts: Contact[];
  pickLists: PickLists; onClose: () => void; onSaved?: (id: string) => void;
}) {
  return (
    <RecordForm table="engagements" title={engagement ? `Edit: ${engagement.name}` : "New Engagement"} fields={FORMS.engagements}
      initial={(engagement ?? { stage: "Lead", status: "Active", ...defaults }) as unknown as Record<string, unknown> & { id?: string }}
      ctx={{ pickLists, companies, contacts, options: { engagement_type_id: types.filter((t) => t.active).map((t) => ({ value: t.id, label: t.name })) } }}
      deletable={!!engagement} onClose={onClose} afterSave={(id) => { if (!engagement) onSaved?.(id); }} />
  );
}

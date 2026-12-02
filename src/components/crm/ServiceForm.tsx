"use client";
import { RecordForm } from "@/components/ui/RecordForm";
import { FORMS } from "@/lib/forms";
import { term } from "@/lib/terms";
import type { CatalogService, EngagementType, PickLists } from "@/lib/types";

/** Add / edit a service in the portfolio (one shared RecordForm). */
export function ServiceForm({ service, services, types, pickLists, onClose, onSaved }: {
  service: Partial<CatalogService> | null; services: CatalogService[]; types: EngagementType[]; pickLists: PickLists;
  onClose: () => void; onSaved?: (id: string) => void;
}) {
  const isNew = !service?.id;
  // Files To Request needs the 20261207 migration; hide it until the column exists so saves never fail.
  const hasFiles = services.some((x) => x.starting_files !== undefined);
  const fields = hasFiles ? FORMS.services : FORMS.services.filter((f) => f.name !== "starting_files");
  return (
    <RecordForm table="services" title={isNew ? `New ${term("catalogService").singular}` : `Edit: ${service?.name}`} fields={fields}
      initial={(service ?? { kind: "Core Service", unit: "Each", active: true, client_visible: true, pricing_model: "Fixed Fee", sort_order: 200 }) as unknown as Record<string, unknown> & { id?: string }}
      ctx={{ pickLists, options: {
        engagement_type_id: types.map((t) => ({ value: t.id, label: t.name })),
        addon_ids: services.filter((x) => x.id !== service?.id && x.kind !== "Core Service" && x.active).map((x) => ({ value: x.id, label: x.name })),
      } }}
      onFieldChange={(name, value) => {
        // Pick a sensible line unit when the pricing model changes.
        const unit: Record<string, string> = { Hourly: "Hour", "Per Day": "Day", "Per Mile": "Mile", Retainer: "Month", "Per Item": "Each", "Fixed Fee": "Each", Contingency: "Each" };
        if (name === "pricing_model" && typeof value === "string" && unit[value]) return { unit: unit[value] };
      }}
      onClose={onClose} afterSave={(id) => { if (isNew) onSaved?.(id); }} />
  );
}

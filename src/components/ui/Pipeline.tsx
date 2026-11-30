"use client";
import { StageFlow } from "@/components/ui/StageFlow";

/** "Where Every ___ Stands": stage dots with counts, joined by animated gold flow lines. Click a stage to filter. */
export function Pipeline({ stages, counts, values, active, onPick, title }: {
  stages: readonly string[]; counts: Record<string, number>; values?: Record<string, number>;
  active?: string | null; onPick?: (stage: string | null) => void; title?: string;
}) {
  return (
    <StageFlow mode="pipeline" stages={stages} counts={counts} values={values} active={active ?? null} label={title ?? "Pipeline"}
      onPick={(s) => onPick?.(active === s ? null : s)} />
  );
}

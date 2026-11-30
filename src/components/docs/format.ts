import { fmtDate } from "@/lib/types";
export const m2 = (n: number | null | undefined) => {
  const v = Number(n ?? 0);
  return `${v < 0 ? "−" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};
export const m0 = (n: number | null | undefined) => {
  const v = Number(n ?? 0);
  return `${v < 0 ? "−" : ""}$${Math.abs(v).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
};
export const qtyFmt = (n: number) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
export const pctFmt = (n: number) => `${Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;
export const d = (s: string | null | undefined) => (s ? fmtDate(s) : "—");
/** Today's date (YYYY-MM-DD) in Selah's home time zone, so server and browser agree. */
export const todayIso = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

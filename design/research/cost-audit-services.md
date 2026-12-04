# Research: How An Expense-Audit Firm Runs Its Services (reference for Selah)

Nathan asked that this be saved and considered while building (Dec 4, 2026). Source: P3 Cost Analysts, https://www.costanalysts.com/auditing-process/ and 11 service pages (all read). Vendor marketing; savings numbers are their claims and not always consistent across pages.

## Their process (4 steps)
1. **Engage + provide invoices** — one-page agreement "one sided in our client's favor"; zero upfront cost; client signs a **Letter Of Authorization (LOA)** so the firm can talk to vendors; invoices often pulled straight from vendor **portal logins**.
2. **Forensic analysis + benchmarking** — line-item audit against contracts/tariffs, pull customer service records, compare to a benchmark database (they claim 30,000+ benchmarks); **bi-weekly updates**; client is "hands off".
3. **Reporting** — written report of every error/overcharge with explanation + **financial impact per category**, then a walkthrough call.
4. **Implementation + ongoing support** — client says "ok, let's implement"; firm works the vendors; **monthly invoice monitoring** to catch new overcharges.
- Timelines (service pages): **initial findings ~30 days, savings on the books ~90 days**.
- Verification: compare new invoices to old invoices.
- Fees: contingency, a share of savings **only once they hit the bottom line**, for a **12–60 month** period; "no savings, no fee". Refunds/credits from lookback (often up to 36 months) are a separate win.
- Repeated promise: **keep your current vendor** (fix within existing agreements; switching is optional).

## By category: what they audit, what they need, common errors
| Category | Client provides | Months | Common errors / overcharges | Their savings claim |
|---|---|---|---|---|
| Telecom & IT / software | invoices, MSAs, LOA, portal logins | 3 (lookback 36) | tariff misapplication, expired discounts, duplicate/unused lines, surcharges, unused licenses, over-provisioned cloud | 15–30% |
| Utilities (electric, gas, water/sewer) | invoices, LOA, portal access | 12 | wrong tariff/rate class, estimated demand, meter transcription, sewer billed on 100% of water, demand ratchets | 3–5% recovered |
| Waste & recycling | invoices, LOA, location list | 3 | fuel/"open lid"/contamination surcharges, maintenance fees on hauler-owned containers, extra pickups, misclassification, escalators, auto-renewals | 30–40% |
| Merchant processing | statements (portal) | 4 | tiered pricing hiding interchange, non-qualified transactions (missing Level 2/3 data), padded PCI/batch/statement fees, wrong SIC code | 15–20% without switching |
| Property tax | location list, tax docs | — | over-assessment, real vs personal property misclassified, ignored obsolescence, unclaimed exemptions; **deadline-driven (Q1–Q2 protest window)** | 20–30% |
| Managed print / copiers | latest invoice + contract | 1 | hidden escalators, bundled cost-per-page, oversized devices, meter discrepancies | 30–40% |
| Uniforms & linen | 1 invoice per location, contract, LOA | 1 | automatic price increases, rollover renewals, padded fees (environmental, lost garment), product creep (mats, towels, first aid) | 30–40%, <3 hrs client time |
| Small parcel (UPS/FedEx) | read-only carrier logins | — | wrong surcharges, unclaimed late-delivery credits, DIM/zone, rate increases outpacing discounts | up to 20% |
| Equipment maintenance contracts | invoices, contracts, LOA | — | fragmented contracts, parts/labor/travel markups, weak SLAs, CPI escalators, auto-renewals | 15–20% |
| Business insurance | short call; policies | — | broker incentives, limited carrier access, hidden commissions, unvalidated renewals, overlapping coverage | 25–35% |
| Vendor payments (virtual card/ACH rebates) | AP/ERP data | — | check costs and fraud, missed rebates (large companies only) | ~1.5% rebate |

## Patterns worth copying
- **Same intake everywhere:** recent invoices (1–12 months by category) + contract + LOA + location list; portal logins preferred over uploads.
- **Same error families:** padded/vague fees, surcharges, duplicates, unused services, wrong rate class/tariff, escalators and auto-renewals, above-market pricing, missed credits/refunds.
- **Same deliverable:** findings report by category with dollar impact → walkthrough → implement → monitor monthly → show new-vs-old invoice proof.
- **Per-category headline numbers** help sell ("15–20% without switching processors").
- **Low client effort** is a selling point ("under 3 hours of your time").

## What this means for Selah (ideas, not yet approved)
1. **Category templates** for services/Discovery: each category carries its own file requests ("Last 3 months of invoices" vs "12 months" for utilities), starting questions, error checklist and calculator.
2. **Letter Of Authorization** as a document template + Next Step item ("LOA signed") so Selah can speak to vendors.
3. **Vendor portal logins** as a secure file request option ("share read-only login") — needs encrypted storage; never shown back in plain text.
4. **Error checklist per category** on Findings (e.g. Waste: fuel surcharge, open-lid fee, extra pickups…) so audits are consistent and fast.
5. **Lookback refunds/credits** as a separate finding type from ongoing monthly savings (one-time vs recurring); fee rules can differ.
6. **Monthly monitoring** after implementation: savings tracker reminder to upload/pull each month's bill; flag new overcharges.
7. **Report by category with dollar impact** — matches the Dashboard funnel/category tiles; add a printable Findings Report document.
8. **Deadline-driven categories** (property tax protest windows, contract auto-renewal dates) → Key Dates + reminders.
9. **"Keep your current vendor"** default: calculators/compare should treat "renegotiate with current vendor" as an option next to switching.
10. Contingency share **period (12–60 months)** as a field on the engagement/service, used by savings-share invoicing.

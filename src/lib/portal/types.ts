/**
 * Client Portal data. `Raw*` types are exactly what the client_portal() database function returns.
 * `Portal` is what the browser gets: the same data with secrets removed (signing tokens and print keys
 * are turned into ready-to-use links on the server). Nothing internal (fees, hours, notes) is ever here.
 */

export type RawSigner = { id: string; status: string; token_enc: string | null };
export type RawRequest = { id: string; status: string; print_key: string | null; completed_at: string | null; signed: boolean; my_signer: RawSigner | null };
export type DocType = "invoice" | "proposal" | "contract" | "change_order" | "document";
export type RawDocument = {
  id: string; number: string | null; title: string | null; doc_type: DocType; status: string;
  issue_date: string | null; due_date: string | null; total: number | null; amount_paid: number | null; balance_due: number | null;
  sent_at: string | null; engagement_id: string | null; request: RawRequest | null;
};
export type Stage = { stage: string; entered_at: string };
export type PortalEngagement = {
  id: string; name: string; stage: string; status: string | null; start_date: string | null; target_end_date: string | null;
  closed_date: string | null; client_now: string | null; client_next: string | null; service: string | null; type: string | null; history: Stage[];
  /** Release Gate (20261211_release_gate): when finding details open. Missing before that migration (= open right away). */
  release?: PortalRelease;
  /** Published report text (20261212_finding_detail_report). Missing or null until Nathan publishes it. */
  report?: PortalReport | null;
};
export type PortalReport = { summary: string | null; next_steps: string | null; published_at: string };
/** rule: paid = when the invoice is paid in full · plan = step by step as payments come in · now = right away. level: steps open (1000 = all). */
export type PortalRelease = { rule: "paid" | "plan" | "now"; payments: number; level: number; invoice_id: string | null };
/** A finding the client can't open yet: only its category and the payment that opens it. */
export type PortalLocked = { id: string; engagement_id: string; category: string | null; locked: true; release_step: number };
export type FindingStatus = "Identified" | "Recommended" | "Approved" | "Implemented";
export type PortalFinding = {
  id: string; engagement_id: string; title: string; category: string | null; recommendation: string | null;
  annual_impact: number | null; one_time_cost: number | null; status: FindingStatus; client_decision: string | null; client_decided_at: string | null;
};
export type FieldType = "text" | "textarea" | "number" | "money" | "percent" | "date" | "select" | "multiselect" | "yes_no" | "file";
export type PortalQuestion = {
  id: string; engagement_id: string; prompt: string; help: string | null; section: string | null; field_type: FieldType;
  options: string[] | null; unit: string | null; min_value: number | null; status: "sent" | "answered"; value: unknown; answered_at: string | null;
};
export type PortalFileRequest = { id: string; engagement_id: string | null; label: string; status: "open" | "received"; received_at: string | null };
export type PortalFile = { id: string; name: string; mime_type: string | null; size_bytes: number | null; storage_path: string | null; created_at: string; uploaded_by_name: string | null; mine: boolean };
export type PortalMeeting = { id: string; title: string; meeting_type: string | null; scheduled_at: string | null; duration_minutes: number | null; location: string | null };
export type PortalMessage = { id: string; sender: "client" | "selah" | "system"; author_name: string | null; body: string; file_ids: string[] | null; created_at: string; read: boolean };

/** One option in a comparison sent to the client to choose (from client_comparisons(); client-safe: no fees, no internal notes). */
export type PortalChoiceOption = { id: string; label: string; inputs: Record<string, number | string>; annual_value: number | null; features: string[] | null };
/** A comparison the client is asked to choose from ("Pick Your Phone Plan"). */
export type PortalChoice = {
  id: string; title: string | null; calc_key: string; engagement_id: string; base_id: string | null; recommended_id: string | null;
  chosen_id: string | null; chosen_at: string | null; sent_at: string | null; options: PortalChoiceOption[] | null;
};

export type RawPortal = {
  contact: { id: string; first_name: string | null; full_name: string | null; email: string | null } | null;
  company: { id: string; name: string } | null;
  engagements: PortalEngagement[]; documents: RawDocument[]; findings: (PortalFinding | PortalLocked)[]; questions: PortalQuestion[];
  file_requests: PortalFileRequest[]; files: PortalFile[]; meetings: PortalMeeting[]; messages: PortalMessage[];
};

/** A document as the browser sees it: links instead of secrets. */
export type PortalDocument = Omit<RawDocument, "request"> & {
  /** Link to the public signing page when this person still needs to sign; null otherwise. */
  signUrl: string | null;
  /** True when this person is a pending signer (even if the link could not be built). */
  needsMySignature: boolean;
  /** Printable copy of the sent document, when there is one. */
  viewUrl: string | null;
  signed: boolean; completedAt: string | null;
};

/** The consultant and business details the client sees. */
export type PortalOrg = { consultantName: string; consultantTitle: string | null; phone: string | null; email: string | null };

export type Portal = Omit<RawPortal, "documents" | "findings"> & { documents: PortalDocument[]; org: PortalOrg; choices: PortalChoice[];
  /** Findings open to the client. */
  findings: PortalFinding[];
  /** Findings still locked by the Release Gate (no title or amount). */
  locked: PortalLocked[] };

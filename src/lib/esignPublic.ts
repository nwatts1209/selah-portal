import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Anonymous database client for the public signing page. It can only call the token-checked signing functions. */
export const anonClient = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });

export const SIGN_ERRORS: Record<string, string> = {
  not_found: "This signing link isn't valid. It may have been replaced by a newer email.",
  cancelled: "This signing request was cancelled by Selah Consulting.",
  expired: "This signing link has expired. Reply to the email and we'll send a new one.",
  completed: "This document is already fully signed.",
  already_signed: "You've already signed this document.",
  not_your_turn: "It's not your turn to sign yet.",
  not_verified: "Confirm your email code first.",
  no_consent: "Check the box to agree to sign electronically.",
  bad_signature: "Your signature didn't come through. Try again.",
  code_expired: "That code has expired. Send a new one.",
  too_many: "Too many wrong codes. Send a new one.",
  wrong_code: "That code isn't right. Check the email and try again.",
};

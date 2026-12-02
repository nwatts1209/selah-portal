import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/** Signs out THIS device only. (Supabase's default signs out every device; "Sign Out Other Devices" is in Sign-In & Security.) */
export async function POST(request: Request) {
  const sb = await supabaseServer();
  await sb.auth.signOut({ scope: "local" });
  return NextResponse.redirect(new URL("/login", request.url), { status: 303 });
}

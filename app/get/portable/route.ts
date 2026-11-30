import { NextResponse } from "next/server";
import {
  createReleaseSignedUrl,
  downloadNameFor,
  masterObjectPath,
} from "@/lib/agent-release";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Master Portable installer (on-request RD, no persist). Prefer stamped ?kind=portable. */
export async function GET() {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ error: "Not configured" }, { status: 503 });
    }
    const admin = createAdminClient();
    const objectPath = masterObjectPath("portable");
    const name = downloadNameFor("portable");
    const signedUrl = await createReleaseSignedUrl(admin, objectPath, name);
    return NextResponse.redirect(signedUrl, 302);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Download unavailable";
    console.error("[get/portable]", err);
    return NextResponse.json(
      {
        error: message,
        hint: `Publish ${masterObjectPath("portable")} then retry.`,
      },
      { status: 503 },
    );
  }
}

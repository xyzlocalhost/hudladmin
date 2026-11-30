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

/** Master Remote installer (on-request RD + persist). Prefer stamped /get/<slug>?kind=remote. */
export async function GET() {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ error: "Not configured" }, { status: 503 });
    }
    const admin = createAdminClient();
    const objectPath = masterObjectPath("remote");
    const name = downloadNameFor("remote");
    const signedUrl = await createReleaseSignedUrl(admin, objectPath, name);
    return NextResponse.redirect(signedUrl, 302);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Download unavailable";
    console.error("[get/remote]", err);
    return NextResponse.json(
      {
        error: message,
        hint: `Publish ${masterObjectPath("remote")} then retry.`,
      },
      { status: 503 },
    );
  }
}

import { NextResponse } from "next/server";
import {
  createReleaseSignedUrl,
  downloadNameFor,
  masterObjectPath,
} from "@/lib/agent-release";
import { createAdminClient } from "@/lib/supabase/admin";
import { supabaseUrl } from "@/lib/supabase/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Admin / Full installer (UAC + remote desktop + persistence).
 * Share details page: /install
 */
export async function GET() {
  try {
    const admin = createAdminClient();
    const objectPath = masterObjectPath("full");
    const name = downloadNameFor("full");
    try {
      const signedUrl = await createReleaseSignedUrl(admin, objectPath, name);
      return NextResponse.redirect(signedUrl, 302);
    } catch {
      const publicUrl = new URL(
        `/storage/v1/object/public/agent-releases/${objectPath}`,
        supabaseUrl(),
      );
      publicUrl.searchParams.set("download", name);
      return NextResponse.redirect(publicUrl.toString(), 302);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Download unavailable";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}

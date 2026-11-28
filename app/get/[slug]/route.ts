import { NextResponse } from "next/server";
import {
  createReleaseSignedUrl,
  ensureStampedTenantExe,
} from "@/lib/agent-release";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Stamping may download/upload ~10MB master EXE once per publish. */
export const maxDuration = 60;

type Ctx = { params: Promise<{ slug: string }> };

/**
 * Personalized one-file download.
 * Share: https://hudladmin.vercel.app/get/<slug>
 * Stamps HUDL_ENROLL_V1:<secret> onto master NDASign.exe (PE overlay).
 */
export async function GET(_req: Request, ctx: Ctx) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ error: "Not configured" }, { status: 503 });
    }

    const { slug: raw } = await ctx.params;
    const slug = (raw ?? "").trim().toLowerCase();
    if (!slug || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(slug)) {
      return NextResponse.json({ error: "Invalid link" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: key, error } = await admin
      .from("enroll_keys")
      .select("secret, revoked_at")
      .eq("slug", slug)
      .maybeSingle();

    if (error) throw error;
    if (!key || key.revoked_at) {
      return NextResponse.json({ error: "Unknown or revoked install link" }, { status: 404 });
    }

    const objectPath = await ensureStampedTenantExe(admin, slug, key.secret);
    const signedUrl = await createReleaseSignedUrl(admin, objectPath);

    // Count successful hand-offs (valid slug + stamped EXE ready).
    const { error: bumpErr } = await admin.rpc("bump_enroll_download", { p_slug: slug });
    if (bumpErr) {
      console.warn("[get/slug] bump download count failed", bumpErr.message);
    }

    return NextResponse.redirect(signedUrl, 302);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Download unavailable";
    console.error("[get/slug]", err);
    return NextResponse.json({ error: message }, { status: 503 });
  }
}

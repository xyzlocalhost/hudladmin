import { NextResponse } from "next/server";
import {
  createReleaseSignedUrl,
  downloadNameFor,
  ensureStampedTenantExe,
  parseReleaseKind,
  type AgentReleaseKind,
} from "@/lib/agent-release";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Ctx = { params: Promise<{ slug: string }> };

function resolveKind(slug: string, req: Request): { slug: string; kind: AgentReleaseKind } {
  const url = new URL(req.url);
  const q = parseReleaseKind(url.searchParams.get("kind") || url.searchParams.get("v"));
  for (const kind of ["lite", "remote", "portable"] as const) {
    if (slug.endsWith(`-${kind}`)) {
      return { slug: slug.slice(0, -(kind.length + 1)), kind };
    }
  }
  return { slug, kind: q };
}

/**
 * Personalized one-file download.
 * Full:     /get/<slug>
 * Remote:   /get/<slug>?kind=remote
 * Portable: /get/<slug>?kind=portable
 * Lite:     /get/<slug>?kind=lite
 */
export async function GET(req: Request, ctx: Ctx) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ error: "Not configured" }, { status: 503 });
    }

    const { slug: raw } = await ctx.params;
    const parsed = resolveKind((raw ?? "").trim().toLowerCase(), req);
    const slug = parsed.slug;
    const kind = parsed.kind;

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

    const objectPath = await ensureStampedTenantExe(admin, slug, key.secret, kind);
    const signedUrl = await createReleaseSignedUrl(
      admin,
      objectPath,
      downloadNameFor(kind),
    );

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

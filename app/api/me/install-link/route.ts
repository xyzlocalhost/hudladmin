import { NextResponse } from "next/server";
import {
  hashEnrollSecret,
  newEnrollSecret,
  uniqueEnrollSlug,
} from "@/lib/enroll-keys";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";

function appOrigin() {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "https://hudladmin-steel.vercel.app")
  );
}

function linksForSlug(slug: string) {
  const origin = appOrigin();
  // Always personal (stamped) — every logged-in user gets their own slug links.
  return {
    installPageUrl: `${origin}/installers`,
    downloadUrl: `${origin}/get/${slug}`,
    downloadUrlRemote: `${origin}/get/${slug}?kind=remote`,
    downloadUrlPortable: `${origin}/get/${slug}?kind=portable`,
    downloadUrlLite: `${origin}/get/${slug}?kind=lite`,
  };
}

/** Current user's personalized install URLs (creates an enroll key if needed). */
export async function GET() {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ error: "Not configured" }, { status: 503 });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createAdminClient();
    const { data: existing } = await admin
      .from("enroll_keys")
      .select("id, slug, label, download_count, last_downloaded_at, revoked_at")
      .eq("owner_user_id", user.id)
      .is("revoked_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing?.slug) {
      return NextResponse.json({
        slug: existing.slug,
        label: existing.label,
        downloadCount: existing.download_count ?? 0,
        lastDownloadedAt: existing.last_downloaded_at,
        ...linksForSlug(existing.slug),
      });
    }

    const { data: org } = await admin
      .from("organizations")
      .select("id")
      .eq("slug", "hudl")
      .maybeSingle();
    if (!org?.id) {
      return NextResponse.json({ error: "Default org missing" }, { status: 500 });
    }

    const { data: profile } = await admin
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .maybeSingle();

    const label =
      profile?.display_name ||
      user.email?.split("@")[0] ||
      "install";
    const secret = newEnrollSecret();
    const slug = await uniqueEnrollSlug(admin, label);

    await admin.from("org_members").upsert({
      org_id: org.id,
      user_id: user.id,
      role: "member",
    });

    const { data: key, error } = await admin
      .from("enroll_keys")
      .insert({
        org_id: org.id,
        owner_user_id: user.id,
        slug,
        label,
        secret,
        secret_hash: hashEnrollSecret(secret),
      })
      .select("id, slug, label")
      .single();
    if (error) throw error;

    return NextResponse.json({
      slug: key.slug,
      label: key.label,
      downloadCount: 0,
      lastDownloadedAt: null,
      created: true,
      ...linksForSlug(key.slug),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Install link failed";
    console.error("[me/install-link]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

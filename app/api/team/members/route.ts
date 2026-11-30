import { NextRequest, NextResponse } from "next/server";
import { isSuperAdmin } from "@/lib/device-access";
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
  return {
    downloadUrl: `${origin}/get/${slug}`,
    downloadUrlRemote: `${origin}/get/${slug}?kind=remote`,
    downloadUrlPortable: `${origin}/get/${slug}?kind=portable`,
    downloadUrlLite: `${origin}/get/${slug}?kind=lite`,
    installPageUrl: `${origin}/installers`,
  };
}

async function requireSuperAdmin() {
  if (!isSupabaseConfigured()) {
    return { error: NextResponse.json({ error: "Not configured" }, { status: 503 }) };
  }
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (!(await isSuperAdmin(supabase, user.id))) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { user, admin: createAdminClient() };
}

export async function GET() {
  try {
    const gate = await requireSuperAdmin();
    if ("error" in gate && gate.error) return gate.error;
    const { admin } = gate as { admin: ReturnType<typeof createAdminClient> };

    const { data: keys, error } = await admin
      .from("enroll_keys")
      .select(
        "id, slug, label, owner_user_id, org_id, revoked_at, created_at, download_count, last_downloaded_at",
      )
      .order("created_at", { ascending: false });
    if (error) throw error;

    const ownerIds = [...new Set((keys ?? []).map((k) => k.owner_user_id))];
    const { data: profiles } = ownerIds.length
      ? await admin.from("profiles").select("id, display_name").in("id", ownerIds)
      : { data: [] as { id: string; display_name: string | null }[] };

    const nameById = new Map((profiles ?? []).map((p) => [p.id, p.display_name]));

    // Best-effort emails from auth admin API
    const emailById = new Map<string, string>();
    try {
      const { data: listed } = await admin.auth.admin.listUsers({ perPage: 200 });
      for (const u of listed?.users ?? []) {
        if (u.email) emailById.set(u.id, u.email);
      }
    } catch {
      /* optional */
    }

    const members = (keys ?? []).map((k) => ({
      keyId: k.id,
      slug: k.slug,
      label: k.label,
      ownerUserId: k.owner_user_id,
      displayName: nameById.get(k.owner_user_id) ?? k.label,
      email: emailById.get(k.owner_user_id) ?? null,
      revoked: Boolean(k.revoked_at),
      createdAt: k.created_at,
      downloadCount: k.download_count ?? 0,
      lastDownloadedAt: k.last_downloaded_at ?? null,
      ...linksForSlug(k.slug),
    }));

    return NextResponse.json({ members });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to list team";
    console.error("[team/members GET]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

type CreateBody = {
  email?: string;
  password?: string;
  displayName?: string;
  label?: string;
};

export async function POST(req: NextRequest) {
  try {
    const gate = await requireSuperAdmin();
    if ("error" in gate && gate.error) return gate.error;
    const { admin } = gate as { admin: ReturnType<typeof createAdminClient> };

    const body = (await req.json()) as CreateBody;
    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";
    const displayName = (body.displayName ?? "").trim() || email.split("@")[0] || "Teammate";
    const label = (body.label ?? "").trim() || displayName;

    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "Valid email required" }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json({ error: "Password must be at least 8 characters" }, { status: 400 });
    }

    const { data: org, error: orgErr } = await admin
      .from("organizations")
      .select("id")
      .eq("slug", "hudl")
      .maybeSingle();
    if (orgErr) throw orgErr;
    if (!org?.id) {
      return NextResponse.json({ error: "Default org missing — apply migrations" }, { status: 500 });
    }

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: displayName },
    });
    if (createErr || !created.user) {
      return NextResponse.json(
        { error: createErr?.message || "Could not create user" },
        { status: 400 },
      );
    }

    const userId = created.user.id;

    await admin.from("profiles").upsert({
      id: userId,
      display_name: displayName,
    });

    await admin.from("org_members").upsert({
      org_id: org.id,
      user_id: userId,
      role: "member",
    });

    const secret = newEnrollSecret();
    const slug = await uniqueEnrollSlug(admin, displayName || email.split("@")[0]);

    const { data: key, error: keyErr } = await admin
      .from("enroll_keys")
      .insert({
        org_id: org.id,
        owner_user_id: userId,
        slug,
        label,
        secret,
        secret_hash: hashEnrollSecret(secret),
      })
      .select("id, slug, label, created_at")
      .single();
    if (keyErr) throw keyErr;

    return NextResponse.json({
      userId,
      email,
      displayName,
      keyId: key.id,
      slug: key.slug,
      label: key.label,
      createdAt: key.created_at,
      ...linksForSlug(key.slug),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create member";
    console.error("[team/members POST]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

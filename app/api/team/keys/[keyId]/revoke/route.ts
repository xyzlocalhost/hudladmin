import { NextResponse } from "next/server";
import { isSuperAdmin } from "@/lib/device-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ keyId: string }> };

export async function POST(_req: Request, ctx: Ctx) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ error: "Not configured" }, { status: 503 });
    }
    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!(await isSuperAdmin(supabase, auth.user.id))) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { keyId } = await ctx.params;
    const admin = createAdminClient();
    const { error } = await admin
      .from("enroll_keys")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", keyId);
    if (error) throw error;

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Revoke failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

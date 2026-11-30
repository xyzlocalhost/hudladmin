import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";

export async function GET() {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ superAdmin: false });
    }
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { data } = await supabase
      .from("profiles")
      .select("is_super_admin, display_name")
      .eq("id", user.id)
      .maybeSingle();
    return NextResponse.json({
      superAdmin: Boolean(data?.is_super_admin),
      displayName: data?.display_name ?? null,
      userId: user.id,
      email: user.email ?? null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Access check failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

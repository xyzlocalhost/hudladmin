import { NextRequest, NextResponse } from "next/server";
import { hashToken, safeEqual } from "@/lib/agent-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";

/**
 * Agent self-delete — used by wipe.ps1 between installer tests.
 * Auth: x-hudl-device-id + x-hudl-device-token (same as heartbeat).
 */
export async function POST(req: NextRequest) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
    }

    const deviceId = req.headers.get("x-hudl-device-id") ?? "";
    const token = req.headers.get("x-hudl-device-token") ?? "";
    if (!deviceId || !token) {
      return NextResponse.json({ error: "Missing device credentials" }, { status: 401 });
    }

    const admin = createAdminClient();
    const { data: tokRow, error: tokErr } = await admin
      .from("device_tokens")
      .select("token_hash, device_id")
      .eq("device_id", deviceId)
      .maybeSingle();

    if (tokErr) throw tokErr;
    if (!tokRow?.token_hash || !safeEqual(tokRow.token_hash, hashToken(token))) {
      return NextResponse.json({ error: "Invalid device token" }, { status: 401 });
    }

    const { data: device } = await admin
      .from("devices")
      .select("id, name, hostname")
      .eq("id", deviceId)
      .maybeSingle();

    const { error: delErr } = await admin.from("devices").delete().eq("id", deviceId);
    if (delErr) throw delErr;

    return NextResponse.json({
      ok: true,
      deleted: deviceId,
      name: device?.name ?? null,
      hostname: device?.hostname ?? null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unregister failed";
    console.error("[agent/unregister]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

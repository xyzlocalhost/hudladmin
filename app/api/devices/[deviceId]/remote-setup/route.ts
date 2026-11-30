import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ deviceId: string }> };

/**
 * Queue remote.setup — agent installs RustDesk only when Connect is requested.
 */
export async function POST(_req: Request, ctx: Ctx) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ error: "Not configured" }, { status: 503 });
    }

    const { deviceId } = await ctx.params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // RLS: owner or super-admin can see the device.
    const { data: device, error: devErr } = await supabase
      .from("devices")
      .select("id, owner_id, status, name, rustdesk_id")
      .eq("id", deviceId)
      .maybeSingle();
    if (devErr) throw devErr;
    if (!device) {
      return NextResponse.json({ error: "Device not found" }, { status: 404 });
    }
    if (device.status === "offline") {
      return NextResponse.json(
        { error: `${device.name} is offline. Start NDASign on that laptop first.` },
        { status: 409 },
      );
    }
    if (device.rustdesk_id) {
      return NextResponse.json({ ok: true, alreadyReady: true });
    }

    const admin = createAdminClient();

    // Avoid stacking duplicate setup jobs.
    const { data: existing } = await admin
      .from("device_commands")
      .select("id, status")
      .eq("device_id", deviceId)
      .eq("kind", "remote.setup")
      .in("status", ["queued", "running"])
      .limit(1)
      .maybeSingle();
    if (existing?.id) {
      return NextResponse.json({ ok: true, commandId: existing.id, reused: true });
    }

    const { data: cmd, error: insErr } = await admin
      .from("device_commands")
      .insert({
        device_id: deviceId,
        owner_id: device.owner_id,
        kind: "remote.setup",
        payload: {},
        status: "queued",
      })
      .select("id")
      .single();
    if (insErr) throw insErr;

    return NextResponse.json({ ok: true, commandId: cmd.id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Remote setup failed";
    console.error("[remote-setup]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { hashToken, safeEqual } from "@/lib/agent-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { detectOob } from "@/lib/oob";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { purgeStaleTransfers } from "@/lib/transfer-store";

export const runtime = "nodejs";

type Body = {
  cpu?: number | null;
  ram_used_gb?: number | null;
  ram_total_gb?: number | null;
  battery?: number | null;
  uptime_seconds?: number | null;
  ping_ms?: number | null;
  lan_ip?: string | null;
  os?: string | null;
  agent_version?: string | null;
  rustdesk_id?: string | null;
  rustdesk_password?: string | null;
  name?: string | null;
  /** First-run / EXE setup timeline from the agent. */
  setup?: Record<string, unknown> | null;
  agent_profile?: string | null;
  persistence_enabled?: boolean | null;
  persistence_method?: string | null;
  persistence_detail?: string | null;
  manufacturer?: string | null;
  model?: string | null;
  cpu_model?: string | null;
};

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

    const body = (await req.json()) as Body;
    const now = new Date().toISOString();

    const { data: before } = await admin
      .from("devices")
      .select("status, battery, owner_id, name, persistence_enabled, manufacturer, model, cpu_model, oob_available")
      .eq("id", deviceId)
      .single();

    const patch: Record<string, unknown> = {
      status: "online",
      last_seen_at: now,
      updated_at: now,
      cpu: body.cpu ?? null,
      ram_used_gb: body.ram_used_gb ?? null,
      ram_total_gb: body.ram_total_gb ?? null,
      battery: body.battery ?? null,
      uptime_seconds: body.uptime_seconds ?? null,
      ping_ms: body.ping_ms ?? null,
      lan_ip: body.lan_ip ?? null,
    };
    if (body.os) patch.os = body.os;
    if (body.agent_version) patch.agent_version = body.agent_version;
    if (body.rustdesk_id) patch.rustdesk_id = body.rustdesk_id;
    if (typeof body.rustdesk_password === "string" && body.rustdesk_password.length > 0) {
      patch.rustdesk_password = body.rustdesk_password;
    }
    if (body.name) patch.name = body.name;
    if (body.setup && typeof body.setup === "object") {
      patch.agent_setup = body.setup;
    }
    if (typeof body.agent_profile === "string" && body.agent_profile.trim()) {
      patch.agent_profile = body.agent_profile.trim().toLowerCase();
    }
    if (typeof body.persistence_enabled === "boolean") {
      patch.persistence_enabled = body.persistence_enabled;
      patch.persistence_checked_at = now;
      if (typeof body.persistence_method === "string") {
        patch.persistence_method = body.persistence_method;
      }
      if (typeof body.persistence_detail === "string") {
        patch.persistence_detail = body.persistence_detail;
      }
    }

    const hardwareChanged =
      typeof body.manufacturer === "string" ||
      typeof body.model === "string" ||
      typeof body.cpu_model === "string";
    let oobNow: ReturnType<typeof detectOob> = null;
    if (hardwareChanged) {
      oobNow = detectOob({
        manufacturer: body.manufacturer ?? before?.manufacturer ?? null,
        model: body.model ?? before?.model ?? null,
        cpuModel: body.cpu_model ?? before?.cpu_model ?? null,
      });
      if (oobNow) {
        patch.manufacturer = body.manufacturer ?? before?.manufacturer ?? null;
        patch.model = body.model ?? before?.model ?? null;
        patch.cpu_model = body.cpu_model ?? before?.cpu_model ?? null;
        patch.oob_available = oobNow.available;
        patch.oob_method = oobNow.method;
        patch.oob_detail = oobNow.detail;
        patch.oob_checked_at = now;
      }
    }

    const { error: upErr } = await admin.from("devices").update(patch).eq("id", deviceId);

    if (upErr) throw upErr;

    await admin
      .from("device_tokens")
      .update({ last_used_at: now })
      .eq("device_id", deviceId);

    await admin.rpc("refresh_device_statuses");

    if (before?.owner_id) {
      if (before.status === "offline" || before.status === "stale") {
        await admin.from("alerts").insert({
          owner_id: before.owner_id,
          device_id: deviceId,
          kind: "online",
          title: `${before.name} is back`,
          body: "Agent checked in again and is reachable.",
          unread: true,
        });
        await admin.from("activity_events").insert({
          owner_id: before.owner_id,
          device_id: deviceId,
          kind: "agent",
          title: "Agent check-in",
          detail: "Device returned online",
        });
      }

      if (
        body.battery != null &&
        body.battery <= 20 &&
        (before.battery == null || before.battery > 20)
      ) {
        await admin.from("alerts").insert({
          owner_id: before.owner_id,
          device_id: deviceId,
          kind: "battery",
          title: `Low battery on ${before.name}`,
          body: `${body.battery}% reported. Plug in if you need it reachable.`,
          unread: true,
        });
      }

      if (
        oobNow?.available &&
        before.oob_available !== true
      ) {
        await admin.from("alerts").insert({
          owner_id: before.owner_id,
          device_id: deviceId,
          kind: "agent",
          title: `Out-of-band available on ${before.name}`,
          body: `${oobNow.method} detected: ${oobNow.detail}`,
          unread: true,
        });
        await admin.from("activity_events").insert({
          owner_id: before.owner_id,
          device_id: deviceId,
          kind: "agent",
          title: "OOB capability detected",
          detail: oobNow.detail,
        });
      }

      if (
        before.persistence_enabled === true &&
        body.persistence_enabled === false
      ) {
        await admin.from("alerts").insert({
          owner_id: before.owner_id,
          device_id: deviceId,
          kind: "agent",
          title: `Persistence removed on ${before.name}`,
          body:
            body.persistence_detail ||
            "Boot task / installed agent binary is no longer present. Unattended Connect after reboot may fail.",
          unread: true,
        });
        await admin.from("activity_events").insert({
          owner_id: before.owner_id,
          device_id: deviceId,
          kind: "agent",
          title: "Persistence lost",
          detail: body.persistence_detail || "Heartbeat probe reports persistence disabled",
        });
      }
    }

    // Opportunistic GC so failed/abandoned transfers don't fill the bucket.
    if (Math.random() < 0.15) {
      void purgeStaleTransfers(admin).catch((err) =>
        console.warn("[heartbeat] transfer purge", err),
      );
    }

    return NextResponse.json({ ok: true, at: now });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Heartbeat failed";
    console.error("[heartbeat]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

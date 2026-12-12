import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";
export const maxDuration = 120;

const MAX_COMMAND_CHARS = 2000;
const MAX_OUTPUT_CHARS = 12000;

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function clip(value: unknown): string {
  return typeof value === "string" ? value.slice(0, MAX_OUTPUT_CHARS) : "";
}

/**
 * Standby CMD on the remote (owner's own enrolled device):
 * queues a `cmd.run` command for the agent, waits for its result.
 * The agent executes it in cmd.exe on that machine and completes the row.
 */
export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ deviceId: string }> },
) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
    }
    const { deviceId } = await ctx.params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as { command?: string; waitMs?: number };
    const command = (body.command ?? "").trim();
    if (!command) {
      return NextResponse.json({ error: "Command required" }, { status: 400 });
    }
    if (command.length > MAX_COMMAND_CHARS) {
      return NextResponse.json({ error: `Command too long (max ${MAX_COMMAND_CHARS} chars)` }, { status: 413 });
    }

    const { data: device, error: devErr } = await supabase
      .from("devices")
      .select("id, owner_id, org_id, status, name")
      .eq("id", deviceId)
      .maybeSingle();
    if (devErr) throw devErr;
    if (!device) {
      return NextResponse.json({ error: "Device not found" }, { status: 404 });
    }
    if (device.status === "offline") {
      return NextResponse.json(
        { error: `${device.name} is offline. Start the Hudl agent on that laptop.` },
        { status: 409 },
      );
    }

    const admin = createAdminClient();
    const { data: cmd, error: insErr } = await admin
      .from("device_commands")
      .insert({
        device_id: deviceId,
        owner_id: user.id,
        kind: "cmd.run",
        payload: { command },
        status: "queued",
      })
      .select("id")
      .single();
    if (insErr) {
      if (/device_commands_kind_check|violates check constraint/i.test(insErr.message || "")) {
        return NextResponse.json(
          { error: "Database is missing the cmd.run command kind. Apply migration 20261212000000_cmd_run, then restart the Hudl agent." },
          { status: 500 },
        );
      }
      throw insErr;
    }

    const waitMs = Math.min(Math.max(Number(body.waitMs) || 60000, 3000), 110000);
    const deadline = Date.now() + waitMs;
    while (Date.now() < deadline) {
      const { data: row, error } = await admin
        .from("device_commands")
        .select("status, result, error")
        .eq("id", cmd.id)
        .single();
      if (error) throw error;
      if (row.status === "done") {
        const result = (row.result ?? {}) as Record<string, unknown>;
        return NextResponse.json({
          id: cmd.id,
          status: "done",
          stdout: clip(result.stdout),
          stderr: clip(result.stderr),
          exitCode: typeof result.exitCode === "number" ? result.exitCode : null,
        });
      }
      if (row.status === "error" || row.status === "expired") {
        return NextResponse.json(
          { id: cmd.id, status: row.status, error: row.error || "Command failed" },
          { status: 502 },
        );
      }
      await sleep(400);
    }

    await admin
      .from("device_commands")
      .update({ status: "expired", error: "Timed out waiting for agent", updated_at: new Date().toISOString() })
      .eq("id", cmd.id)
      .in("status", ["queued", "running"]);

    return NextResponse.json(
      { id: cmd.id, status: "expired", error: "Agent did not pick up the command in time. Is the agent running?" },
      { status: 504 },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "CMD command failed";
    console.error("[devices/cmd]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

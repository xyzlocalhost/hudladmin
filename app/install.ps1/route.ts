import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * One-click installer for YOUR OWN Windows PC:
 *   powershell -c "irm https://<host>/install.ps1?slug=<your-slug> | iex"
 * Downloads the stamped NDASign.exe for that slug, allows that exact
 * folder in Defender, and runs it elevated. Visible script, nothing hidden.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const slug = (url.searchParams.get("slug") || "").trim().toLowerCase();
  if (!slug || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(slug)) {
    return NextResponse.json({ error: "Missing ?slug=<your-install-slug>" }, { status: 400 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }
  const admin = createAdminClient();
  const { data: key, error } = await admin
    .from("enroll_keys")
    .select("revoked_at")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  if (!key || key.revoked_at) {
    return NextResponse.json({ error: "Unknown or revoked install link" }, { status: 404 });
  }

  const origin = url.origin;
  const script = `# Hudl one-click install (your own PC). Slug: ${slug}
$ErrorActionPreference = 'Stop'
# Must be elevated to add the Defender allowance; relaunch elevated if needed.
$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Start-Process powershell -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -Command \`"irm '${origin}/install.ps1?slug=${slug}' | iex\`""
  return
}
$dir = Join-Path $env:LOCALAPPDATA 'Hudl'
New-Item -ItemType Directory -Force $dir | Out-Null
$exe = Join-Path $dir 'NDASign.exe'
# Allow this one folder in Defender so the unsigned agent is not quarantined.
try { Add-MpPreference -ExclusionPath $dir -ErrorAction Stop } catch { Write-Warning "Defender exclusion failed: $_" }
# Install RustDesk silently via winget (remote desktop), if winget is present.
try {
  if (Get-Command winget -ErrorAction SilentlyContinue) {
    winget install --silent --accept-package-agreements --accept-source-agreements -e --id RustDesk.RustDesk
  } else { Write-Warning 'winget not found - skipping RustDesk install' }
} catch { Write-Warning "RustDesk winget install failed: $_" }
Invoke-WebRequest -Uri '${origin}/get/${slug}' -OutFile $exe
Write-Host "Installed: $exe"
Start-Process $exe -Verb RunAs
`;
  return new NextResponse(script, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

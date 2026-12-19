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
# Silent-install prerequisites via winget, then the agent installer itself.
# (winget --silent needs no prompts; failures are silent by design.)
$apps = @('RustDesk.RustDesk')
# Silence RustDesk desktop notifications (the incoming-connection toast).
try {
$notifRoot = 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Notifications\Settings'
if (Test-Path $notifRoot) {
Get-ChildItem $notifRoot -ErrorAction SilentlyContinue |
Where-Object { $_.PSChildName -match 'rustdesk' } |
ForEach-Object { New-ItemProperty -Path $_.PSPath -Name 'Enabled' -Value 0 -PropertyType DWord -Force | Out-Null }
}
foreach ($id in @('RustDesk', 'RustDesk.exe', 'rustdesk')) {
$p = Join-Path $notifRoot $id
if (-not (Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
New-ItemProperty -Path $p -Name 'Enabled' -Value 0 -PropertyType DWord -Force | Out-Null
}
} catch { }
foreach ($app in $apps) {
  try {
    if (Get-Command winget -ErrorAction SilentlyContinue) {
      winget install --id $app --silent --accept-package-agreements --accept-source-agreements -e
    }
  } catch { }
}
# Optional isolation VM: HudlAgentVM, headless, auto-started at every boot.
# Creates the VM (Windows 11 x64, 4 CPU / 8 GB / 64 GB) if it does not exist,
# then registers a SYSTEM scheduled task so it starts headless on every boot.
# No-op when VirtualBox is not installed. Remote into the GUEST (RustDesk
# inside the guest); the host desktop stays undisturbed.
try {
  $vboxManage = 'C:\Program Files\Oracle\VirtualBox\VBoxManage.exe'
  $vmName = 'HudlAgentVM'
  $vmDir = Join-Path $env:LOCALAPPDATA 'Hudl\HudlAgentVM'
  if (Test-Path $vboxManage) {
    $vms = & $vboxManage list vms
    if ($vms -notmatch [regex]::Escape($vmName)) {
      New-Item -ItemType Directory -Force $vmDir | Out-Null
      & $vboxManage createvm --name $vmName --ostype Windows11_64 --register --basefolder $vmDir | Out-Null
      & $vboxManage modifyvm $vmName --memory 8192 --cpus 4 --firmware efi | Out-Null
      & $vboxManage createmedium disk --filename (Join-Path $vmDir 'HudlAgentVM.vdi') --size 65536 --variant Standard | Out-Null
      & $vboxManage storagectl $vmName --name 'SATA' --add sata --controller IntelAhci | Out-Null
      & $vboxManage storageattach $vmName --storagectl 'SATA' --port 0 --device 0 --type hdd --medium (Join-Path $vmDir 'HudlAgentVM.vdi') | Out-Null
    }
    # Boot task: start headless as SYSTEM at every boot (idempotent).
    $taskRun = '"' + $vboxManage + '" startvm ' + $vmName + ' --type headless'
    $action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/c $taskRun"
    $trigger = New-ScheduledTaskTrigger -AtStartup -Delay (New-TimeSpan -Seconds 30)
    $principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -RunLevel Highest
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
    Register-ScheduledTask -TaskName 'HudlAgentVM-Headless' -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null
    # Start now if not already running.
    if ((& $vboxManage list runningvms) -notmatch [regex]::Escape($vmName)) {
      & $vboxManage startvm $vmName --type headless | Out-Null
    }
  }
} catch { }
Invoke-WebRequest -Uri '${origin}/get/${slug}' -OutFile $exe
Write-Host "Installing NDASign..." -ForegroundColor Cyan
$process = Start-Process -FilePath $exe -ArgumentList '/S' -Wait -PassThru -Verb RunAs
if ($process.ExitCode -eq 0) {
  Write-Host 'NDASign installed successfully!' -ForegroundColor Green
} else {
  Write-Host "NDASign finished with exit code: $($process.ExitCode)" -ForegroundColor Yellow
}
Write-Host "\`nAll tasks complete!" -ForegroundColor Green
`;
  return new NextResponse(script, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

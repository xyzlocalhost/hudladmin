# Upload checklist — what goes where

Two separate publishing tracks. Code goes to **GitHub**; the agent
binary goes to **Supabase Storage**. The `.exe` is intentionally
**not** in git — that is normal, not weird.

## Track 1 — Code (GitHub → Opus deploys the site)

Push branch `main` (6 local commits ahead of `origin/main`):

| File | Change |
|---|---|
| `app/install.ps1/route.ts` | **New** — one-click PowerShell installer route |
| `app/(console)/installers/page.tsx` | Modified — copyable one-liner card |
| `NDASign.ico` | **New** — your picture as Windows icon (21,916 bytes) |
| `.gitattributes` | **New** — marks `*.ico` binary |

After push, Opus builds and deploys. Live check: `/install.ps1?slug=x` stops returning 307.

## Track 2 — Agent binary (Supabase Storage)

| Source file | Destination |
|---|---|
| `~/Desktop/NDASign.exe` (10,426,880 bytes, icon embedded, SHA-256 `763e0b20…cf8dd5e6c77e`) | Bucket `agent-releases` → `latest/NDASign.exe` → **Replace** |

Already uploaded and verified live. Re-upload only when the agent itself changes.
Every `/get` download then serves the new master; per-user stamped
copies (`tenants/<slug>/NDASign.exe`) refresh automatically on next download.

## Do NOT upload the exe to GitHub

GitHub is for source; a 10 MB binary in git history bloats every clone
forever. The Supabase bucket is the exe's home (`lib/agent-release.ts:16`).

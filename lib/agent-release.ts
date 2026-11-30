import type { SupabaseClient } from "@supabase/supabase-js";
import {
  masterFingerprint,
  stampExeTrailer,
} from "@/lib/enroll-keys";

export const RELEASE_BUCKET = "agent-releases";

export type AgentReleaseKind = "full" | "remote" | "portable" | "lite";

const RELEASE: Record<
  AgentReleaseKind,
  { master: string; fp: string; downloadName: string; tenantFile: string }
> = {
  full: {
    master: "latest/NDASign.exe",
    fp: "latest/.master-fp",
    downloadName: "NDASign.exe",
    tenantFile: "NDASign.exe",
  },
  remote: {
    master: "latest/NDASign-remote.exe",
    fp: "latest/.master-fp-remote",
    downloadName: "NDASign-remote.exe",
    tenantFile: "NDASign-remote.exe",
  },
  portable: {
    master: "latest/NDASign-portable.exe",
    fp: "latest/.master-fp-portable",
    downloadName: "NDASign-portable.exe",
    tenantFile: "NDASign-portable.exe",
  },
  lite: {
    master: "latest/NDASign-lite.exe",
    fp: "latest/.master-fp-lite",
    downloadName: "NDASign-lite.exe",
    tenantFile: "NDASign-lite.exe",
  },
};

export function parseReleaseKind(raw: string | null | undefined): AgentReleaseKind {
  const v = (raw || "full").trim().toLowerCase();
  if (v === "lite" || v === "remote" || v === "portable" || v === "full") return v;
  return "full";
}

export function tenantObjectPath(slug: string, kind: AgentReleaseKind = "full"): string {
  return `tenants/${slug}/${RELEASE[kind].tenantFile}`;
}

async function readTextObject(admin: SupabaseClient, path: string): Promise<string | null> {
  const { data, error } = await admin.storage.from(RELEASE_BUCKET).download(path);
  if (error || !data) return null;
  return (await data.text()).trim();
}

export async function downloadMasterExe(
  admin: SupabaseClient,
  kind: AgentReleaseKind = "full",
): Promise<Buffer> {
  const objectPath = RELEASE[kind].master;
  const { data, error } = await admin.storage.from(RELEASE_BUCKET).download(objectPath);
  if (error || !data) {
    throw new Error(error?.message || `Master ${objectPath} not published yet`);
  }
  return Buffer.from(await data.arrayBuffer());
}

/**
 * Ensure a stamped tenant EXE exists in Storage for this slug+secret+kind.
 * Returns the storage object path to redirect/download.
 */
export async function ensureStampedTenantExe(
  admin: SupabaseClient,
  slug: string,
  secret: string,
  kind: AgentReleaseKind = "full",
): Promise<string> {
  const meta = RELEASE[kind];
  const path = tenantObjectPath(slug, kind);
  const metaPath = `tenants/${slug}/.master-fp-${kind}`;

  const publishedFp = await readTextObject(admin, meta.fp);
  const tenantFp = await readTextObject(admin, metaPath);

  if (publishedFp && tenantFp && publishedFp === tenantFp) {
    return path;
  }

  const master = await downloadMasterExe(admin, kind);
  const fp = masterFingerprint(master);
  const stamped = stampExeTrailer(master, secret);

  const { error: upErr } = await admin.storage.from(RELEASE_BUCKET).upload(path, stamped, {
    contentType: "application/octet-stream",
    upsert: true,
  });
  if (upErr) throw upErr;

  await admin.storage.from(RELEASE_BUCKET).upload(metaPath, fp, {
    contentType: "text/plain",
    upsert: true,
  });

  if (publishedFp !== fp) {
    await admin.storage.from(RELEASE_BUCKET).upload(meta.fp, fp, {
      contentType: "text/plain",
      upsert: true,
    });
  }

  return path;
}

export async function createReleaseSignedUrl(
  admin: SupabaseClient,
  objectPath: string,
  downloadName: string,
  expiresIn = 3600,
) {
  const { data, error } = await admin.storage
    .from(RELEASE_BUCKET)
    .createSignedUrl(objectPath, expiresIn, { download: downloadName });
  if (error || !data?.signedUrl) {
    throw new Error(error?.message || "Could not sign download URL");
  }
  return data.signedUrl;
}

export function downloadNameFor(kind: AgentReleaseKind): string {
  return RELEASE[kind].downloadName;
}

export function masterObjectPath(kind: AgentReleaseKind): string {
  return RELEASE[kind].master;
}

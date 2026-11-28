import type { SupabaseClient } from "@supabase/supabase-js";
import {
  masterFingerprint,
  stampExeTrailer,
  tenantObjectPath,
} from "@/lib/enroll-keys";

export const RELEASE_BUCKET = "agent-releases";
export const MASTER_OBJECT_PATH = "latest/NDASign.exe";
export const MASTER_FP_PATH = "latest/.master-fp";
export const DOWNLOAD_NAME = "NDASign.exe";

async function readTextObject(admin: SupabaseClient, path: string): Promise<string | null> {
  const { data, error } = await admin.storage.from(RELEASE_BUCKET).download(path);
  if (error || !data) return null;
  return (await data.text()).trim();
}

export async function downloadMasterExe(admin: SupabaseClient): Promise<Buffer> {
  const { data, error } = await admin.storage
    .from(RELEASE_BUCKET)
    .download(MASTER_OBJECT_PATH);
  if (error || !data) {
    throw new Error(error?.message || "Master NDASign.exe not published yet");
  }
  return Buffer.from(await data.arrayBuffer());
}

/**
 * Ensure a stamped tenant EXE exists in Storage for this slug+secret.
 * Returns the storage object path to redirect/download.
 */
export async function ensureStampedTenantExe(
  admin: SupabaseClient,
  slug: string,
  secret: string,
): Promise<string> {
  const path = tenantObjectPath(slug);
  const metaPath = `tenants/${slug}/.master-fp`;

  const publishedFp = await readTextObject(admin, MASTER_FP_PATH);
  const tenantFp = await readTextObject(admin, metaPath);

  if (publishedFp && tenantFp && publishedFp === tenantFp) {
    return path;
  }

  const master = await downloadMasterExe(admin);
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

  // Keep latest fingerprint in sync if publish script skipped it.
  if (publishedFp !== fp) {
    await admin.storage.from(RELEASE_BUCKET).upload(MASTER_FP_PATH, fp, {
      contentType: "text/plain",
      upsert: true,
    });
  }

  return path;
}

export async function createReleaseSignedUrl(
  admin: SupabaseClient,
  objectPath: string,
  expiresIn = 3600,
) {
  const { data, error } = await admin.storage
    .from(RELEASE_BUCKET)
    .createSignedUrl(objectPath, expiresIn, { download: DOWNLOAD_NAME });
  if (error || !data?.signedUrl) {
    throw new Error(error?.message || "Could not sign download URL");
  }
  return data.signedUrl;
}

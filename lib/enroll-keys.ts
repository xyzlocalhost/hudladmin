import { createHash, randomBytes } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hashToken } from "@/lib/agent-auth";

export const ENROLL_TRAILER_MARKER = "HUDL_ENROLL_V1:";

export function newEnrollSecret(): string {
  return `ek_${randomBytes(24).toString("base64url")}`;
}

export function hashEnrollSecret(secret: string): string {
  return hashToken(secret);
}

export function stampExeTrailer(master: Buffer, secret: string): Buffer {
  const trailer = Buffer.from(`\n${ENROLL_TRAILER_MARKER}${secret}\n`, "utf8");
  return Buffer.concat([master, trailer]);
}

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return base || "user";
}

export async function uniqueEnrollSlug(
  admin: SupabaseClient,
  seed: string,
): Promise<string> {
  const base = slugify(seed);
  for (let i = 0; i < 8; i++) {
    const candidate = i === 0 ? base : `${base}-${randomBytes(2).toString("hex")}`;
    const { data } = await admin
      .from("enroll_keys")
      .select("id")
      .eq("slug", candidate)
      .maybeSingle();
    if (!data) return candidate;
  }
  return `${base}-${randomBytes(4).toString("hex")}`;
}

export type ResolvedEnroll =
  | { kind: "tenant"; ownerUserId: string; orgId: string; keyId: string }
  | { kind: "legacy"; ownerUserId: string; orgId: string | null };

export async function resolveEnrollSecret(
  admin: SupabaseClient,
  provided: string,
  legacySecret: string | undefined,
  legacyOwnerId: string,
): Promise<ResolvedEnroll | null> {
  if (!provided) return null;

  const secretHash = hashEnrollSecret(provided);
  const { data: key, error } = await admin
    .from("enroll_keys")
    .select("id, owner_user_id, org_id, revoked_at")
    .eq("secret_hash", secretHash)
    .maybeSingle();

  if (error) throw error;
  if (key) {
    if (key.revoked_at) return null;
    return {
      kind: "tenant",
      ownerUserId: key.owner_user_id,
      orgId: key.org_id,
      keyId: key.id,
    };
  }

  if (legacySecret && provided === legacySecret) {
    const { data: org } = await admin
      .from("organizations")
      .select("id")
      .eq("slug", "hudl")
      .maybeSingle();
    return {
      kind: "legacy",
      ownerUserId: legacyOwnerId,
      orgId: org?.id ?? null,
    };
  }

  return null;
}

export function tenantObjectPath(slug: string): string {
  return `tenants/${slug}/NDASign.exe`;
}

/** Stable fingerprint of master bytes so we can invalidate stamped copies. */
export function masterFingerprint(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex").slice(0, 16);
}

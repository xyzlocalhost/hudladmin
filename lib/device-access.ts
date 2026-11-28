import type { SupabaseClient } from "@supabase/supabase-js";

export async function isSuperAdmin(
  supabase: SupabaseClient,
  userId: string,
): Promise<boolean> {
  const { data } = await supabase
    .from("profiles")
    .select("is_super_admin")
    .eq("id", userId)
    .maybeSingle();
  return Boolean(data?.is_super_admin);
}

/** Owner, org peer, or platform super-admin. */
export function canAccessDeviceRow(
  userId: string,
  device: { owner_id: string; org_id?: string | null },
  opts: { superAdmin: boolean; orgIds: string[] },
): boolean {
  if (opts.superAdmin) return true;
  if (device.owner_id === userId) return true;
  if (device.org_id && opts.orgIds.includes(device.org_id)) return true;
  return false;
}

export async function loadAccessContext(supabase: SupabaseClient, userId: string) {
  const [{ data: profile }, { data: memberships }] = await Promise.all([
    supabase.from("profiles").select("is_super_admin").eq("id", userId).maybeSingle(),
    supabase.from("org_members").select("org_id").eq("user_id", userId),
  ]);
  return {
    superAdmin: Boolean(profile?.is_super_admin),
    orgIds: (memberships ?? []).map((m) => m.org_id as string),
  };
}

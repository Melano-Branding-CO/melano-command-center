import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { checked } from "./operational-guards";
import { assertMembershipAdmin } from "./membership-policy";

export const listMyMembershipOrganizations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await checked(context.supabase
      .from("organization_members")
      .select("role,organizations(id,name)")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: true }).limit(500));
    return (data ?? []).flatMap((row) => row.organizations
      ? [{ id: row.organizations.id, name: row.organizations.name, role: row.role }]
      : []);
  });

export const listMemberships = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { organizationId: string; page: number }) => {
    if (!input?.organizationId || !Number.isInteger(input.page) || input.page < 0)
      throw new Error("Organización o página inválida");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { data: actor } = await checked(context.supabase.from("organization_members")
      .select("role").eq("organization_id", data.organizationId)
      .eq("user_id", context.userId).maybeSingle());
    assertMembershipAdmin(actor?.role);
    // The verified organization membership authorizes directory access, including profiles.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: members, count } = await checked(supabaseAdmin.from("organization_members")
      .select("id,user_id,role,created_at", { count: "exact" })
      .eq("organization_id", data.organizationId)
      .order("created_at", { ascending: true }).order("id", { ascending: true })
      .range(data.page * 25, data.page * 25 + 24));
    const ids = (members ?? []).map((member) => member.user_id);
    const profiles = ids.length ? (await checked(supabaseAdmin.from("profiles")
      .select("id,email,full_name").in("id", ids))).data ?? [] : [];
    const byId = new Map(profiles.map((profile) => [profile.id, profile]));
    return {
      me: context.userId, total: count ?? 0,
      members: (members ?? []).map((member) => ({
        userId: member.user_id, role: member.role, createdAt: member.created_at,
        email: byId.get(member.user_id)?.email ?? null,
        fullName: byId.get(member.user_id)?.full_name ?? null,
      })),
    };
  });
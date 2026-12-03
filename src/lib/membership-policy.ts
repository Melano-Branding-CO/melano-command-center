export const MEMBERSHIP_ROLES = ["CEO", "ADMIN", "OPERATOR", "VIEWER", "AGENT"] as const;

export function assertMembershipAdmin(role: string | null | undefined) {
  if (role !== "CEO" && role !== "ADMIN")
    throw new Error("DENIED: sólo CEO o ADMIN pueden gestionar membresías de esta organización");
}

export function validateMembershipRole(role: string) {
  const valid = MEMBERSHIP_ROLES.find((value) => value === role);
  if (!valid) throw new Error("Rol inválido");
  return valid;
}

export function assertMembershipTarget(actorId: string, targetId: string, exists: boolean) {
  if (actorId === targetId) throw new Error("No podés cambiar tu propio rol");
  if (!exists) throw new Error("DENIED: miembro no encontrado en esta organización");
}
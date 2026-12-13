export function canGovern(role: string | null | undefined): boolean {
  return role === "CEO" || role === "ADMIN";
}

export function assertGovernanceRole(role: string | null | undefined) {
  if (!canGovern(role)) {
    throw new Error("DENIED: sólo CEO o ADMIN pueden aprobar acciones o cambiar la configuración ejecutiva");
  }
}
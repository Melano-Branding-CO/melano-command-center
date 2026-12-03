import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Users, RefreshCw, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { listMyMembershipOrganizations, listMemberships } from "@/lib/memberships.functions";
import { updateMemberRole } from "@/lib/melano.functions";
import { MEMBERSHIP_ROLES } from "@/lib/membership-policy";
import { fmtDate } from "@/lib/melano";

type PendingRole = { userId: string; name: string; from: string; to: string; organizationId: string };

export function MembershipSettings() {
  const qc = useQueryClient();
  const loadOrganizations = useServerFn(listMyMembershipOrganizations);
  const loadMembers = useServerFn(listMemberships);
  const changeRole = useServerFn(updateMemberRole);
  const [selectedId, setSelectedId] = useState("");
  const [page, setPage] = useState(0);
  const [pending, setPending] = useState<PendingRole | null>(null);
  const [busy, setBusy] = useState(false);
  const organizations = useQuery({ queryKey: ["membership-organizations"], queryFn: () => loadOrganizations(), staleTime: 0 });
  const organization = organizations.data?.find((item) => item.id === selectedId) ?? organizations.data?.[0];
  const canManage = organization?.role === "CEO" || organization?.role === "ADMIN";
  const members = useQuery({
    queryKey: ["settings-memberships", organization?.id, page],
    enabled: !!organization && canManage,
    queryFn: () => {
      if (!organization) throw new Error("Sin organización autorizada");
      return loadMembers({ data: { organizationId: organization.id, page } });
    },
  });

  async function save() {
    if (!pending || busy) return;
    setBusy(true);
    try {
      await changeRole({ data: { organizationId: pending.organizationId, userId: pending.userId, role: pending.to } });
      toast.success("Rol actualizado");
      setPending(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar el rol");
    } finally {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["settings-memberships"] }),
        qc.invalidateQueries({ queryKey: ["admin-data"] }),
        qc.invalidateQueries({ queryKey: ["my-role"] }),
        qc.invalidateQueries({ queryKey: ["membership-organizations"] }),
      ]);
      setBusy(false);
    }
  }

  return (
    <section className="mt-6 border-t border-border pt-6" aria-labelledby="memberships-heading">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="memberships-heading" className="flex items-center gap-2 text-lg font-semibold"><Users className="size-5 text-muted-foreground" />Membresías</h2>
        <div className="flex max-w-full items-center gap-2">
          {!!organizations.data?.length && <Select value={organization?.id ?? ""} onValueChange={(id) => { setSelectedId(id); setPage(0); }}>
            <SelectTrigger aria-label="Organización de membresías" className="w-64 max-w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{organizations.data.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent>
          </Select>}
          <Button variant="outline" size="icon" aria-label="Actualizar membresías" title="Actualizar membresías" disabled={busy || organizations.isFetching || members.isFetching} onClick={() => { void organizations.refetch(); if (canManage) void members.refetch(); }}><RefreshCw className="size-4" /></Button>
        </div>
      </div>
      {organizations.isPending ? <p className="text-sm text-muted-foreground">Cargando organizaciones…</p>
        : organizations.isError ? <p role="alert" className="text-sm text-destructive">No se pudieron cargar las organizaciones. Volvé a intentar.</p>
        : !organization ? <p className="text-sm text-muted-foreground">Tu cuenta no tiene membresías en organizaciones.</p>
        : !canManage ? <p className="text-sm text-muted-foreground">Tu rol: {organization.role}. Sólo CEO o ADMIN pueden consultar miembros y asignar roles.</p>
        : <>
          <p className="mb-3 text-sm text-muted-foreground">{organization.name} · Tu rol: {organization.role} · {members.data?.total ?? "—"} miembros</p>
          {members.isPending ? <p className="text-sm text-muted-foreground">Cargando miembros…</p>
            : members.isError ? <p role="alert" className="text-sm text-destructive">{members.error instanceof Error ? members.error.message : "No se pudieron cargar las membresías"}</p>
            : !members.data?.members.length ? <p className="text-sm text-muted-foreground">Sin miembros registrados.</p>
            : <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr className="border-b border-border text-left text-xs uppercase text-muted-foreground"><th className="py-3 font-medium">Persona</th><th className="py-3 font-medium">Alta</th><th className="py-3 font-medium">Rol</th></tr></thead>
              <tbody>{members.data.members.map((member) => {
                const self = member.userId === members.data.me;
                const name = member.fullName ?? member.email ?? member.userId;
                return <tr key={member.userId} className="border-b border-border">
                  <td className="py-3 pr-4"><div className="break-words font-medium">{name}{self ? " · Vos" : ""}</div>{member.email && member.email !== name && <div className="break-words text-xs text-muted-foreground">{member.email}</div>}</td>
                  <td className="py-3 pr-4 whitespace-nowrap text-muted-foreground">{fmtDate(member.createdAt)}</td>
                  <td className="py-3"><Select value={member.role} disabled={busy || self} onValueChange={(to) => { if (to !== member.role) setPending({ userId: member.userId, name, from: member.role, to, organizationId: organization.id }); }}>
                    <SelectTrigger aria-label={`Rol de ${name}`} className="w-36"><SelectValue /></SelectTrigger>
                    <SelectContent>{MEMBERSHIP_ROLES.map((role) => <SelectItem key={role} value={role}>{role}</SelectItem>)}</SelectContent>
                  </Select></td>
                </tr>;
              })}</tbody>
            </table></div>}
          {(members.data?.total ?? 0) > 25 && <div className="mt-3 flex items-center justify-end gap-3"><Button variant="outline" size="icon" aria-label="Página anterior" disabled={page === 0 || members.isFetching} onClick={() => setPage(page - 1)}><ChevronLeft className="size-4" /></Button><span className="text-sm">Página {page + 1} de {Math.ceil((members.data?.total ?? 0) / 25)}</span><Button variant="outline" size="icon" aria-label="Página siguiente" disabled={(page + 1) * 25 >= (members.data?.total ?? 0) || members.isFetching} onClick={() => setPage(page + 1)}><ChevronRight className="size-4" /></Button></div>}
        </>}
      <AlertDialog open={!!pending} onOpenChange={(open) => { if (!open && !busy) setPending(null); }}>
        <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Confirmar cambio de rol</AlertDialogTitle><AlertDialogDescription>{pending?.name}: {pending?.from} → {pending?.to} en {organizations.data?.find((item) => item.id === pending?.organizationId)?.name}. El cambio modifica sus permisos de acceso.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={(event) => { event.preventDefault(); void save(); }}>{busy ? "Guardando…" : "Confirmar cambio"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
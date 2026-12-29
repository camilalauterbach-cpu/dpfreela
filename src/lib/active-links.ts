// Regra única de "vínculo ativo" de uma pessoa: participação aberta em um vínculo aberto.
// Vínculo encerrado, concluído ou cancelado nunca marca a pessoa como vinculada.
import { supabase } from "@/integrations/supabase/client";
import { fetchAll } from "@/lib/fetch-all";
import { allocationStatus } from "@/lib/nr-panel";

export interface AllocationStatusRow {
  worker_id: string | null;
  status: string | null;
  link_groups: { status: string | null; deleted_at?: string | null } | null;
}

/** Pessoas com pelo menos uma participação ativa em um vínculo aberto. */
export function activeLinkWorkerIds(rows: AllocationStatusRow[]): Set<string> {
  const ids = new Set<string>();
  for (const r of rows) {
    if (!r.worker_id || !r.link_groups || r.link_groups.deleted_at) continue;
    if (allocationStatus(r.link_groups.status, r.status) === "active") ids.add(r.worker_id);
  }
  return ids;
}

/** Lê as participações em vínculos abertos (de todas as pessoas ou só das informadas). */
export async function fetchActiveLinkWorkerIds(workerIds?: string[]): Promise<Set<string>> {
  if (workerIds && workerIds.length === 0) return new Set();
  const rows = await fetchAll<AllocationStatusRow>((from, to) => {
    let q = (supabase as any).from("link_group_workers")
      .select("id, worker_id, status, link_groups!inner(status, deleted_at)")
      .is("deleted_at", null).eq("link_groups.status", "active").is("link_groups.deleted_at", null);
    if (workerIds) q = q.in("worker_id", workerIds);
    return q.order("id").range(from, to);
  });
  return activeLinkWorkerIds(rows);
}

/** Participações ativas de uma pessoa em vínculos abertos, com evento, vínculo e cargo. */
export async function fetchActiveAllocationsOfWorker(workerId: string): Promise<any[]> {
  const { data, error } = await (supabase as any).from("link_group_workers")
    .select("id, worker_id, status, job_role_id, employment_link_id, job_roles:job_role_id(id, name), link_groups!inner(id, group_name, status, deleted_at, event_id, events(id, name))")
    .eq("worker_id", workerId).is("deleted_at", null)
    .eq("link_groups.status", "active").is("link_groups.deleted_at", null);
  if (error) throw error;
  return ((data || []) as any[]).filter((r) => allocationStatus(r.link_groups?.status, r.status) === "active");
}

/**
 * Situação efetiva de um registro de vínculo individual, lida pela participação no vínculo:
 * o registro antigo continua "active" depois do encerramento, então sozinho nunca vale como ativo.
 */
export function linkEffectiveStatus(
  linkStatus: string | null | undefined,
  alloc?: { status: string | null; link_groups: { status: string | null; deleted_at?: string | null } | null } | null,
): string {
  if (alloc?.link_groups && !alloc.link_groups.deleted_at) return allocationStatus(alloc.link_groups.status, alloc.status) || alloc.status || "";
  return linkStatus === "active" ? "terminated" : linkStatus || "";
}

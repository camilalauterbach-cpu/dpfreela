// Dados completos de cada base de relatório (todas as páginas), para que a
// prévia e os arquivos tragam os mesmos registros.
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchAll } from "@/lib/fetch-all";
import { useNrPanel } from "@/hooks/useNrPanel";
import type { LinkReportRow, ReportBase, WorkerReportRow } from "@/lib/reports";

const WORKER_COLUMNS =
  "id, full_name, nickname, cpf, rg, birth_date, phone_main, email, zip_code, address, neighborhood, city, state, birth_city, birth_state, education_level, has_cnpj, cnpj_declared, cnpj, company_name, created_at";

export function useReportRows(base: ReportBase) {
  const workersQ = useQuery({
    queryKey: ["report-rows", "workers"],
    enabled: base === "workers",
    staleTime: 60_000,
    queryFn: async (): Promise<WorkerReportRow[]> => {
      const [workers, links] = await Promise.all([
        fetchAll<any>((from, to) => supabase.from("workers").select(WORKER_COLUMNS)
          .is("deleted_at", null).order("full_name").order("id").range(from, to)),
        fetchAll<any>((from, to) => supabase.from("employment_links").select("id, worker_id")
          .eq("status", "active").is("deleted_at", null).order("id").range(from, to)),
      ]);
      const linked = new Set(links.map((l) => l.worker_id));
      return workers.map((w) => ({ ...w, linked: linked.has(w.id) }));
    },
  });

  const linksQ = useQuery({
    queryKey: ["report-rows", "links"],
    enabled: base === "links",
    staleTime: 60_000,
    queryFn: async (): Promise<LinkReportRow[]> => {
      const [allocs, groups] = await Promise.all([
        fetchAll<any>((from, to) => supabase.from("link_group_workers")
          .select("id, link_group_id, status, hire_date, end_date, contract_type, remuneration_type, daily_rate, hourly_rate, fixed_salary, job_role, workers(full_name, nickname, cpf, phone_main), job_roles:job_role_id(name)")
          .is("deleted_at", null).order("id").range(from, to)),
        fetchAll<any>((from, to) => supabase.from("link_groups")
          .select("id, group_name, event_id, company_id, hire_date, end_date, events(name), companies(legal_name, trade_name)")
          .is("deleted_at", null).order("id").range(from, to)),
      ]);
      const byGroup = new Map(groups.map((g) => [g.id, g]));
      const rows: LinkReportRow[] = [];
      for (const a of allocs) {
        const g = byGroup.get(a.link_group_id);
        if (!g || !a.workers) continue;
        rows.push({
          id: a.id,
          workerName: a.workers.full_name, nickname: a.workers.nickname, cpf: a.workers.cpf, phone: a.workers.phone_main,
          groupId: g.id, groupName: g.group_name,
          eventId: g.event_id, eventName: g.events?.name ?? null,
          companyId: g.company_id, companyName: g.companies?.trade_name || g.companies?.legal_name || null,
          role: a.job_roles?.name || a.job_role || null,
          contractType: a.contract_type, remunerationType: a.remuneration_type,
          // Mesmo critério da tela do vínculo: hora, salário fixo ou diária/cachê.
          effectiveValue: a.remuneration_type === "hourly" ? a.hourly_rate : a.remuneration_type === "fixed" ? a.fixed_salary : a.daily_rate,
          start: a.hire_date ?? g.hire_date ?? null, end: a.end_date ?? g.end_date ?? null,
          status: a.status,
        });
      }
      rows.sort((x, y) =>
        (x.eventName ?? "").localeCompare(y.eventName ?? "", "pt-BR") ||
        x.groupName.localeCompare(y.groupName, "pt-BR") ||
        x.workerName.localeCompare(y.workerName, "pt-BR"));
      return rows;
    },
  });

  const nrs = useNrPanel();

  if (base === "workers") return { rows: workersQ.data as any[] | undefined, isLoading: workersQ.isLoading, error: workersQ.error };
  if (base === "links") return { rows: linksQ.data as any[] | undefined, isLoading: linksQ.isLoading, error: linksQ.error };
  return { rows: nrs.data?.rows as any[] | undefined, isLoading: nrs.isLoading, error: nrs.error };
}

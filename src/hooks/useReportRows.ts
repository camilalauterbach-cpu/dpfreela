// Dados completos de cada base de relatório (todas as páginas), para que a
// prévia e os arquivos tragam os mesmos registros.
import { allocationStatus } from "@/lib/nr-panel";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchAll } from "@/lib/fetch-all";
import { fetchActiveLinkWorkerIds } from "@/lib/active-links";
import { useNrPanel } from "@/hooks/useNrPanel";
import type { DocumentReportRow, LinkReportRow, ReportBase, WorkerReportRow } from "@/lib/reports";

const WORKER_COLUMNS =
  "id, full_name, nickname, cpf, rg, birth_date, phone_main, email, zip_code, address, neighborhood, city, state, birth_city, birth_state, education_level, has_cnpj, cnpj_declared, cnpj, company_name, created_at";

const LEGACY_DOC_NAME: Record<string, string> = {
  photo: "Foto", rg: "RG", cpf: "CPF", cnh: "CNH", aso: "ASO", ctps: "CTPS",
  proof_of_address: "Comprovante de endereço", bank_document: "Documento bancário", other: "Outro",
};

export function useReportRows(base: ReportBase) {
  const workersQ = useQuery({
    queryKey: ["report-rows", "workers"],
    enabled: base === "workers",
    staleTime: 60_000,
    queryFn: async (): Promise<WorkerReportRow[]> => {
      const [workers, linked] = await Promise.all([
        fetchAll<any>((from, to) => supabase.from("workers").select(WORKER_COLUMNS)
          .is("deleted_at", null).order("full_name").order("id").range(from, to)),
        fetchActiveLinkWorkerIds(),
      ]);
      return workers.map((w) => ({ ...w, linked: linked.has(w.id) }));
    },
  });

  const linksQ = useQuery({
    queryKey: ["report-rows", "links"],
    enabled: base === "links" || base === "fees" || base === "days",
    staleTime: 60_000,
    queryFn: async (): Promise<LinkReportRow[]> => {
      const [allocs, groups] = await Promise.all([
        fetchAll<any>((from, to) => supabase.from("link_group_workers")
          .select("id, worker_id, link_group_id, status, hire_date, end_date, contract_type, remuneration_type, daily_rate, hourly_rate, fixed_salary, job_role, workers(full_name, nickname, cpf, phone_main), job_roles:job_role_id(name)")
          .is("deleted_at", null).order("id").range(from, to)),
        fetchAll<any>((from, to) => supabase.from("link_groups")
          .select("id, group_name, status, event_id, company_id, hire_date, end_date, work_days_mode, specific_work_dates, events(name), companies(legal_name, trade_name)")
          .is("deleted_at", null).order("id").range(from, to)),
      ]);
      const byGroup = new Map(groups.map((g) => [g.id, g]));
      const rows: LinkReportRow[] = [];
      for (const a of allocs) {
        const g = byGroup.get(a.link_group_id);
        if (!g || !a.workers) continue;
        rows.push({
          id: a.id, workerId: a.worker_id,
          workDates: g.work_days_mode === "specific_dates" && g.specific_work_dates?.length ? g.specific_work_dates : null,
          workerName: a.workers.full_name, nickname: a.workers.nickname, cpf: a.workers.cpf, phone: a.workers.phone_main,
          groupId: g.id, groupName: g.group_name,
          eventId: g.event_id, eventName: g.events?.name ?? null,
          companyId: g.company_id, companyName: g.companies?.trade_name || g.companies?.legal_name || null,
          role: a.job_roles?.name || a.job_role || null,
          contractType: a.contract_type, remunerationType: a.remuneration_type,
          // Mesmo critério da tela do vínculo: hora, salário fixo ou diária/cachê.
          // Cachê fica em daily_rate; em contratação combinada ele convive com o valor de CLT.
          cacheValue: a.remuneration_type === "cache" || ((a.remuneration_type === "hourly" || a.remuneration_type === "fixed") && a.daily_rate != null)
            ? a.daily_rate : null,
          effectiveValue: a.remuneration_type === "hourly" ? a.hourly_rate : a.remuneration_type === "fixed" ? a.fixed_salary : a.daily_rate,
          start: a.hire_date ?? g.hire_date ?? null, end: a.end_date ?? g.end_date ?? null,
          // Situação efetiva: participação em vínculo encerrado nunca sai como "Ativo".
          status: allocationStatus(g.status, a.status) || a.status,
        });
      }
      rows.sort((x, y) =>
        (x.eventName ?? "").localeCompare(y.eventName ?? "", "pt-BR") ||
        x.groupName.localeCompare(y.groupName, "pt-BR") ||
        x.workerName.localeCompare(y.workerName, "pt-BR"));
      return rows;
    },
  });

  const documentsQ = useQuery({
    queryKey: ["report-rows", "documents"],
    enabled: base === "documents",
    staleTime: 60_000,
    queryFn: async (): Promise<DocumentReportRow[]> => {
      const [docs, types, workers] = await Promise.all([
        fetchAll<any>((from, to) => supabase.from("worker_documents")
          .select("id, worker_id, document_type, document_type_id, category, document_number, issue_date, expiry_date, status, file_path, created_at")
          .eq("is_current", true).is("deleted_at", null).order("id").range(from, to)),
        fetchAll<any>((from, to) => supabase.from("document_types").select("id, name, category").order("id").range(from, to)),
        fetchAll<any>((from, to) => supabase.from("workers").select("id, full_name, nickname, cpf")
          .is("deleted_at", null).order("id").range(from, to)),
      ]);
      const typeById = new Map(types.map((t) => [t.id, t]));
      const workerById = new Map(workers.map((w) => [w.id, w]));
      const rows: DocumentReportRow[] = [];
      for (const d of docs) {
        const w = workerById.get(d.worker_id);
        if (!w) continue;
        const t = d.document_type_id ? typeById.get(d.document_type_id) : undefined;
        rows.push({
          id: d.id, workerName: w.full_name, nickname: w.nickname, cpf: w.cpf,
          typeKey: t?.id ?? `legacy:${d.document_type}`, typeName: t?.name ?? LEGACY_DOC_NAME[d.document_type] ?? d.document_type,
          category: t?.category ?? d.category ?? null,
          number: d.document_number, issueDate: d.issue_date, expiryDate: d.expiry_date,
          status: d.status, hasFile: !!d.file_path, createdAt: d.created_at,
        });
      }
      rows.sort((x, y) => x.workerName.localeCompare(y.workerName, "pt-BR") || x.typeName.localeCompare(y.typeName, "pt-BR", { numeric: true }));
      return rows;
    },
  });

  const nrs = useNrPanel();

  if (base === "workers") return { rows: workersQ.data as any[] | undefined, isLoading: workersQ.isLoading, error: workersQ.error };
  if (base === "links" || base === "fees" || base === "days") return { rows: linksQ.data as any[] | undefined, isLoading: linksQ.isLoading, error: linksQ.error };
  if (base === "documents") return { rows: documentsQ.data as any[] | undefined, isLoading: documentsQ.isLoading, error: documentsQ.error };
  return { rows: nrs.data?.rows as any[] | undefined, isLoading: nrs.isLoading, error: nrs.error };
}

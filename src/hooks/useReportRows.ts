// Dados completos de cada base de relatório (todas as páginas), para que a
// prévia e os arquivos tragam os mesmos registros.
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchAll } from "@/lib/fetch-all";
import { useNrPanel } from "@/hooks/useNrPanel";
import type { ActionReportRow, DocumentReportRow, LinkReportRow, ReportBase, WorkerReportRow } from "@/lib/reports";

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

  const actionsQ = useQuery({
    queryKey: ["report-rows", "actions"],
    enabled: base === "actions",
    staleTime: 60_000,
    queryFn: async (): Promise<ActionReportRow[]> => {
      // Só as colunas do resumo: o conteúdo antigo/novo de cada alteração fica na Auditoria.
      const logs = await fetchAll<any>((from, to) => supabase.from("change_logs")
        .select("id, created_at, table_name, action, changed_by, record_id")
        .order("created_at", { ascending: false }).order("id").range(from, to));
      const idsOf = (table: string) => Array.from(new Set(logs.filter((l) => l.table_name === table).map((l) => l.record_id as string)));
      const inChunks = async (table: string, column: string, select: string, ids: string[]) => {
        const out: any[] = [];
        for (let i = 0; i < ids.length; i += 100) {
          const { data, error } = await (supabase as any).from(table).select(select).in(column, ids.slice(i, i + 100));
          if (error) throw error;
          out.push(...(data ?? []));
        }
        return out;
      };
      // Registro -> trabalhador, para as áreas em que cada registro pertence a uma pessoa.
      const workerOfRecord = new Map<string, string>();
      for (const id of idsOf("workers")) workerOfRecord.set(`workers:${id}`, id);
      for (const table of ["worker_documents", "worker_sst_qualifications", "employment_links", "link_group_workers", "worker_payment_methods"]) {
        for (const r of await inChunks(table, "id", "id, worker_id", idsOf(table))) workerOfRecord.set(`${table}:${r.id}`, r.worker_id);
      }
      const workerIds = Array.from(new Set(workerOfRecord.values()));
      const workerName = new Map<string, string>(
        (await inChunks("workers", "id", "id, full_name", workerIds)).map((w) => [w.id, w.full_name]));
      const userIds = Array.from(new Set(logs.map((l) => l.changed_by).filter(Boolean))) as string[];
      const userName = new Map<string, string>(
        (await inChunks("profiles", "user_id", "user_id, full_name", userIds)).map((p) => [p.user_id, p.full_name]));
      return logs.map((l) => ({
        id: l.id, createdAt: l.created_at, area: l.table_name, action: l.action,
        userName: l.changed_by ? userName.get(l.changed_by) || "Usuário sem nome" : "Sistema",
        workerName: workerName.get(workerOfRecord.get(`${l.table_name}:${l.record_id}`) ?? "") ?? null,
      }));
    },
  });

  const nrs = useNrPanel();

  if (base === "workers") return { rows: workersQ.data as any[] | undefined, isLoading: workersQ.isLoading, error: workersQ.error };
  if (base === "links") return { rows: linksQ.data as any[] | undefined, isLoading: linksQ.isLoading, error: linksQ.error };
  if (base === "documents") return { rows: documentsQ.data as any[] | undefined, isLoading: documentsQ.isLoading, error: documentsQ.error };
  if (base === "actions") return { rows: actionsQ.data as any[] | undefined, isLoading: actionsQ.isLoading, error: actionsQ.error };
  return { rows: nrs.data?.rows as any[] | undefined, isLoading: nrs.isLoading, error: nrs.error };
}

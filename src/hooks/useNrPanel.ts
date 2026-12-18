// Leitura única do Painel de NRs: catálogo decide os tipos, certificados vigentes
// decidem as faixas. Usada pela tela, pela exportação e pelos relatórios.
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useWorkerQualificationTypes, type WorkerQualificationType } from "./useWorkerQualificationTypes";
import {
  certificateEvidence, isPanelType, todayIso, typeValidityDays,
  type NrPanelRow, type PanelDocState, type NrPanelWorker,
} from "@/lib/nr-panel";
import { canonicalNrCode } from "@/lib/sst/nr-code";
import { isTestDataName } from "@/lib/sst/test-data";
import { fetchAll } from "@/lib/fetch-all";

const asInput = (t: WorkerQualificationType) => ({
  code: t.code, category: t.category, is_active: t.isActive, validity_mode: t.validityMode,
  validity_value: t.validityValue, validity_unit: t.validityUnit,
  default_validity_days: t.defaultValidityDays, has_expiration: t.hasExpiration,
});

function sstDocState(r: any): PanelDocState {
  if (!r.document_url?.trim()) return "no_document";
  if (r.document_status === "ok") return "approved";
  if (r.document_status === "rejected" || r.document_status === "revoked") return "rejected";
  if (r.document_status === "no_document" || !r.document_url) return "no_document";
  return "pending";
}

function docDocState(r: any): PanelDocState {
  if (!r.file_path?.trim()) return "no_document";
  const s = String(r.status || "").toLowerCase();
  if (s === "rejected") return "rejected";
  if (s === "pending" || s === "review") return "pending";
  if (!r.file_path) return "no_document";
  return "approved";
}

export interface NrPanelData {
  rows: NrPanelRow[];
  /** Linhas de cadastros de teste, fora da operação por padrão. */
  testRows: NrPanelRow[];
  types: WorkerQualificationType[];
  workers: NrPanelWorker[];
}

export function useNrPanel() {
  const typesQ = useWorkerQualificationTypes();
  const panelTypes = (typesQ.data ?? []).filter((t) => isPanelType(asInput(t)));
  const typeKey = panelTypes.map((t) => t.documentTypeId).sort().join(",");

  const dataQ = useQuery({
    queryKey: ["nr-panel", typeKey],
    enabled: typesQ.isSuccess,
    staleTime: 60_000,
    queryFn: async (): Promise<NrPanelData> => {
      const allWorkers: NrPanelWorker[] = [];
      for (let offset = 0; ; ) {
        const { data, error } = await supabase.from("workers").select("id, full_name, nickname, cpf")
          .is("deleted_at", null).order("full_name").order("id").range(offset, offset + 999);
        if (error) throw error;
        if (!data?.length) break;
        allWorkers.push(...data); offset += data.length;
      }
      if (panelTypes.length === 0) return { rows: [], testRows: [], types: [], workers: allWorkers };
      const byId = new Map(panelTypes.map((t) => [t.documentTypeId, t]));
      const byCode = new Map(panelTypes.map((t) => [canonicalNrCode(t.code), t]));
      const docTypeIds = panelTypes.filter((t) => t.storageFlow === "worker_documents").map((t) => t.documentTypeId);

      const sst = await fetchAll<any>((from, to) =>
        (supabase as any).from("worker_sst_qualifications_current").select("*").order("id").range(from, to));
      const docs = docTypeIds.length === 0 ? [] : await fetchAll<any>((from, to) =>
        supabase.from("worker_documents")
          .select("id, worker_id, document_type_id, issue_date, expiry_date, status, file_path")
          .eq("is_current", true).is("deleted_at", null).in("document_type_id", docTypeIds)
          .order("id").range(from, to));

      const today = todayIso();
      type Draft = Omit<NrPanelRow, "workerName" | "nickname" | "cpf">;
      const drafts: Draft[] = [];
      for (const r of sst) {
        const t = (r.document_type_id && byId.get(r.document_type_id)) || (r.nr_code ? byCode.get(canonicalNrCode(r.nr_code)) : undefined);
        if (!t) continue;
        const noExpiry = r.validity_status === "no_expiry";
        drafts.push({
          key: `sst:${r.id}`, workerId: r.worker_id, typeId: t.documentTypeId, typeCode: t.code, typeName: t.name,
          category: t.category, issuedAt: r.issued_at ?? null, expiresAt: r.expires_at ?? null, noExpiry,
          docState: sstDocState(r), ...certificateEvidence(r.document_url ?? null, r.expires_at ?? null, noExpiry, today),
        });
      }
      for (const r of docs) {
        const t = byId.get(r.document_type_id);
        if (!t) continue;
        const noExpiry = typeValidityDays(asInput(t)) === Infinity;
        drafts.push({
          key: `doc:${r.id}`, workerId: r.worker_id, typeId: t.documentTypeId, typeCode: t.code, typeName: t.name,
          category: t.category, issuedAt: r.issue_date ?? null, expiresAt: r.expiry_date ?? null, noExpiry,
          docState: docDocState(r), ...certificateEvidence(r.file_path ?? null, r.expiry_date ?? null, noExpiry, today),
        });
      }

      const workers = new Map(allWorkers.map(w => [w.id, w]));

      const rows: NrPanelRow[] = [];
      const testRows: NrPanelRow[] = [];
      for (const d of drafts) {
        const w = workers.get(d.workerId);
        if (!w) continue; // trabalhador excluído: fica na auditoria de pendências, não no painel
        const row = { ...d, workerName: w.full_name, nickname: w.nickname, cpf: w.cpf };
        (isTestDataName(w.full_name) || isTestDataName(w.nickname) ? testRows : rows).push(row);
      }
      const sort = (a: NrPanelRow, b: NrPanelRow) =>
        a.workerName.localeCompare(b.workerName, "pt-BR") || a.typeCode.localeCompare(b.typeCode, "pt-BR", { numeric: true });
      rows.sort(sort); testRows.sort(sort);
      return { rows, testRows, types: panelTypes, workers: allWorkers };
    },
  });

  return {
    data: dataQ.data,
    isLoading: typesQ.isLoading || dataQ.isLoading,
    error: typesQ.error || dataQ.error || null,
  };
}

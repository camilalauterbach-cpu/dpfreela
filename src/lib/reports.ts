// Gerador de relatórios: registro de campos por base e montagem da tabela.
// A prévia e os arquivos saem da mesma função, então trazem os mesmos
// registros, campos e ordem.
import { formatCpf, formatPhone } from "@/lib/validators";
import { overlapsPeriod } from "@/lib/dashboard-period";
import { DOC_STATUS_LABELS } from "@/lib/worker-completeness";
import { BAND_LABEL, DOC_STATE_LABEL, type NrPanelRow } from "@/lib/nr-panel";

export type ReportBase = "workers" | "links" | "fees" | "days" | "nrs" | "documents";
export const REPORT_BASES: { value: ReportBase; label: string; hint: string }[] = [
  { value: "workers", label: "Trabalhadores", hint: "Uma linha por pessoa cadastrada" },
  { value: "links", label: "Trabalhadores por vínculo", hint: "Uma linha por pessoa alocada em cada vínculo" },
  { value: "fees", label: "Últimos cachês", hint: "Último valor de cachê preenchido de cada pessoa e quantos cachês ela fez" },
  { value: "days", label: "Dias alocados", hint: "Total de dias de cada pessoa no período que você escolher" },
  { value: "nrs", label: "Painel de SST", hint: "Uma linha por certificado vigente" },
  { value: "documents", label: "Documentos", hint: "Uma linha por documento vigente de cada pessoa" },
];

export interface ReportField<T = any> {
  key: string;
  label: string;
  value: (row: T) => string;
}

export const dateBR = (iso: string | null | undefined): string => {
  if (!iso) return "";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  return y && m && d ? `${d}/${m}/${y}` : String(iso);
};
const text = (v: unknown): string => (v == null ? "" : String(v).trim());
const money = (v: unknown): string =>
  v == null || v === "" ? "" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const cnpjBR = (v: string | null): string => {
  const d = (v ?? "").replace(/\D/g, "");
  return d.length === 14 ? `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}` : text(v);
};

export interface WorkerReportRow { [k: string]: any; linked: boolean }

export const LINK_STATUS_LABEL: Record<string, string> = {
  draft: "Rascunho", active: "Ativo", suspended: "Suspenso",
  completed: "Concluído", terminated: "Encerrado", cancelled: "Cancelado",
};
const REMUNERATION_LABEL: Record<string, string> = { cache: "Cachê", daily: "Diária", hourly: "Hora", fixed: "Salário fixo" };
const CONTRACT_LABEL: Record<string, string> = { clt: "CLT", service: "Prestação de serviço" };

export interface LinkReportRow {
  id: string;
  workerId: string;
  workerName: string; nickname: string | null; cpf: string | null; phone: string | null;
  /** Datas específicas do vínculo; null quando o trabalho é contínuo entre início e fim. */
  workDates: string[] | null;
  groupId: string; groupName: string;
  eventId: string | null; eventName: string | null;
  companyId: string | null; companyName: string | null;
  role: string | null; contractType: string | null; remunerationType: string | null;
  effectiveValue: number | null;
  /** Valor do cachê desta alocação; nunca o valor de CLT (hora ou salário). */
  cacheValue: number | null;
  start: string | null; end: string | null;
  status: string;
}

export interface DocumentReportRow {
  id: string;
  workerName: string; nickname: string | null; cpf: string | null;
  typeKey: string; typeName: string; category: string | null;
  number: string | null; issueDate: string | null; expiryDate: string | null;
  status: string; hasFile: boolean; createdAt: string;
}

export const DOC_CATEGORY_LABEL: Record<string, string> = {
  sst_nr: "NR", sst_aso: "ASO e exames", aso: "ASO e exames", personal: "Pessoal", professional: "Profissional",
  training: "Treinamento", license: "Licença", cnh: "CNH", photo: "Foto", other: "Outro",
};

/** Dia (AAAA-MM-DD) no horário de Brasília, para os filtros de período. */
export const dayInBrazil = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
};

export const REPORT_FIELDS: {
  workers: ReportField<WorkerReportRow>[]; links: ReportField<LinkReportRow>[]; nrs: ReportField<NrPanelRow>[];
  documents: ReportField<DocumentReportRow>[]; fees: ReportField<FeeReportRow>[]; days: ReportField<AllocatedDaysRow>[];
} = {
  documents: [
    { key: "worker", label: "Nome", value: (r) => text(r.workerName) },
    { key: "nickname", label: "Apelido", value: (r) => text(r.nickname) },
    { key: "cpf", label: "CPF", value: (r) => (r.cpf ? formatCpf(r.cpf) : "") },
    { key: "document", label: "Documento", value: (r) => text(r.typeName) },
    { key: "category", label: "Grupo", value: (r) => DOC_CATEGORY_LABEL[r.category ?? ""] ?? text(r.category) },
    { key: "number", label: "Número", value: (r) => text(r.number) },
    { key: "issued", label: "Emissão", value: (r) => dateBR(r.issueDate) },
    { key: "expires", label: "Vencimento", value: (r) => dateBR(r.expiryDate) },
    { key: "status", label: "Situação", value: (r) => DOC_STATUS_LABELS[r.status] ?? text(r.status) },
    { key: "file", label: "Arquivo anexado", value: (r) => (r.hasFile ? "Sim" : "Não") },
    { key: "created", label: "Enviado em", value: (r) => dateBR(dayInBrazil(r.createdAt)) },
  ],
  fees: [
    { key: "worker", label: "Nome", value: (r) => text(r.workerName) },
    { key: "nickname", label: "Apelido", value: (r) => text(r.nickname) },
    { key: "cpf", label: "CPF", value: (r) => (r.cpf ? formatCpf(r.cpf) : "") },
    { key: "phone", label: "Telefone", value: (r) => text(r.phone) },
    { key: "value", label: "Valor do cachê", value: (r) => money(r.cacheValue) },
    { key: "count", label: "Qtd. de cachês", value: (r) => String(r.feeCount) },
    { key: "group", label: "Vínculo", value: (r) => text(r.groupName) },
    { key: "event", label: "Evento", value: (r) => text(r.eventName) },
    { key: "role", label: "Função", value: (r) => text(r.role) },
    { key: "start", label: "Início", value: (r) => dateBR(r.start) },
    { key: "end", label: "Fim", value: (r) => dateBR(r.end) },
    { key: "lastWorked", label: "Último trabalho", value: (r) => dateBR(r.lastWorked) },
  ],
  days: [
    { key: "worker", label: "Nome", value: (r) => text(r.workerName) },
    { key: "nickname", label: "Apelido", value: (r) => text(r.nickname) },
    { key: "cpf", label: "CPF", value: (r) => (r.cpf ? formatCpf(r.cpf) : "") },
    { key: "days", label: "Dias alocados", value: (r) => String(r.days) },
    { key: "links", label: "Qtd. de vínculos", value: (r) => String(r.groups.length) },
    { key: "groups", label: "Vínculos", value: (r) => r.groups.join(", ") },
    { key: "first", label: "Primeiro dia", value: (r) => dateBR(r.firstDay) },
    { key: "last", label: "Último dia", value: (r) => dateBR(r.lastDay) },
  ],
  workers: [
    { key: "full_name", label: "Nome", value: (r) => text(r.full_name) },
    { key: "nickname", label: "Apelido", value: (r) => text(r.nickname) },
    { key: "cpf", label: "CPF", value: (r) => (r.cpf ? formatCpf(r.cpf) : "") },
    { key: "rg", label: "RG", value: (r) => text(r.rg) },
    { key: "birth_date", label: "Nascimento", value: (r) => dateBR(r.birth_date) },
    { key: "phone_main", label: "Telefone", value: (r) => (r.phone_main ? formatPhone(r.phone_main) : "") },
    { key: "email", label: "E-mail", value: (r) => text(r.email) },
    { key: "zip_code", label: "CEP", value: (r) => text(r.zip_code) },
    { key: "address", label: "Endereço", value: (r) => text(r.address) },
    { key: "neighborhood", label: "Bairro", value: (r) => text(r.neighborhood) },
    { key: "city", label: "Cidade", value: (r) => text(r.city) },
    { key: "state", label: "UF", value: (r) => text(r.state) },
    { key: "birth_city", label: "Naturalidade", value: (r) => text(r.birth_city) },
    { key: "birth_state", label: "UF da naturalidade", value: (r) => text(r.birth_state) },
    { key: "education_level", label: "Grau de instrução", value: (r) => text(r.education_level) },
    { key: "has_cnpj", label: "Possui CNPJ", value: (r) => (!r.cnpj_declared ? "Não informado" : r.has_cnpj ? "Sim" : "Não") },
    { key: "cnpj", label: "CNPJ", value: (r) => cnpjBR(r.cnpj) },
    { key: "company_name", label: "Razão social", value: (r) => text(r.company_name) },
    { key: "situation", label: "Situação", value: (r) => (r.linked ? "Com vínculo atual" : "Disponível") },
    { key: "created_at", label: "Cadastrado em", value: (r) => dateBR(r.created_at) },
  ],
  links: [
    { key: "worker", label: "Nome", value: (r) => text(r.workerName) },
    { key: "nickname", label: "Apelido", value: (r) => text(r.nickname) },
    { key: "cpf", label: "CPF", value: (r) => (r.cpf ? formatCpf(r.cpf) : "") },
    { key: "phone", label: "Telefone", value: (r) => (r.phone ? formatPhone(r.phone) : "") },
    { key: "group", label: "Vínculo", value: (r) => text(r.groupName) },
    { key: "event", label: "Evento", value: (r) => text(r.eventName) },
    { key: "company", label: "Empresa", value: (r) => text(r.companyName) },
    { key: "role", label: "Função", value: (r) => text(r.role) },
    { key: "contract", label: "Contratação", value: (r) => CONTRACT_LABEL[r.contractType ?? ""] ?? text(r.contractType) },
    { key: "remuneration", label: "Remuneração", value: (r) => REMUNERATION_LABEL[r.remunerationType ?? ""] ?? text(r.remunerationType) },
    { key: "value", label: "Valor efetivo", value: (r) => money(r.effectiveValue) },
    { key: "start", label: "Início", value: (r) => dateBR(r.start) },
    { key: "end", label: "Fim", value: (r) => dateBR(r.end) },
    { key: "status", label: "Situação", value: (r) => LINK_STATUS_LABEL[r.status] ?? text(r.status) },
  ],
  nrs: [
    { key: "worker", label: "Nome", value: (r) => text(r.workerName) },
    { key: "nickname", label: "Apelido", value: (r) => text(r.nickname) },
    { key: "cpf", label: "CPF", value: (r) => (r.cpf ? formatCpf(r.cpf) : "") },
    { key: "document", label: "Documento", value: (r) => text(r.typeName) },
    { key: "issued", label: "Emissão", value: (r) => dateBR(r.issuedAt) },
    { key: "expires", label: "Vencimento", value: (r) => (r.docState === "no_document" ? "Sem comprovante" : r.noExpiry ? "Sem vencimento" : dateBR(r.expiresAt)) },
    { key: "days", label: "Dias restantes", value: (r) => (r.daysLeft == null ? "" : String(r.daysLeft)) },
    { key: "band", label: "Faixa", value: (r) => BAND_LABEL[r.band] },
    { key: "doc_state", label: "Comprovante", value: (r) => DOC_STATE_LABEL[r.docState] },
  ],
};

export const DEFAULT_FIELDS: Record<ReportBase, string[]> = {
  workers: ["full_name", "nickname", "cpf", "phone_main", "city", "state"],
  links: ["worker", "group", "cpf"],
  nrs: ["worker", "document", "expires", "band"],
  documents: ["worker", "document", "expires", "status"],
  fees: ["worker", "nickname", "value", "count", "group", "start"],
  days: ["worker", "nickname", "days", "groups"],
};

/** Mantém só chaves que existem na base, na ordem escolhida e sem repetição. */
export function sanitizeFields(base: ReportBase, keys: string[]): string[] {
  const valid = new Set((REPORT_FIELDS[base] as ReportField[]).map((f) => f.key));
  return Array.from(new Set(keys)).filter((k) => valid.has(k));
}

export function buildReportTable(base: ReportBase, keys: string[], rows: any[]): { headers: string[]; rows: string[][] } {
  const all = REPORT_FIELDS[base] as ReportField[];
  const fields = sanitizeFields(base, keys).map((k) => all.find((f) => f.key === k)!);
  return { headers: fields.map((f) => f.label), rows: rows.map((r) => fields.map((f) => f.value(r))) };
}

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export interface WorkerReportFilters { search?: string; city?: string; state?: string; situation?: "" | "linked" | "available"; from?: string; to?: string }
export function filterWorkerRows(rows: WorkerReportRow[], f: WorkerReportFilters): WorkerReportRow[] {
  const term = plain((f.search ?? "").trim());
  const digits = term.replace(/\D/g, "");
  const city = plain((f.city ?? "").trim());
  return rows.filter((r) => {
    if (term && !(plain(text(r.full_name)).includes(term) || plain(text(r.nickname)).includes(term) ||
      (digits.length >= 3 && text(r.cpf).replace(/\D/g, "").includes(digits)))) return false;
    if (city && !plain(text(r.city)).includes(city)) return false;
    if (f.state && r.state !== f.state) return false;
    if (f.situation === "linked" && !r.linked) return false;
    if (f.situation === "available" && r.linked) return false;
    const created = text(r.created_at).slice(0, 10);
    if (f.from && created < f.from) return false;
    if (f.to && created > f.to) return false;
    return true;
  });
}

export interface LinkReportFilters { search?: string; eventId?: string; companyId?: string; groupId?: string; status?: string; from?: string; to?: string }
export function filterLinkRows(rows: LinkReportRow[], f: LinkReportFilters): LinkReportRow[] {
  const term = plain((f.search ?? "").trim());
  const digits = term.replace(/\D/g, "");
  return rows.filter((r) => {
    if (term && !(plain(r.workerName).includes(term) || plain(text(r.nickname)).includes(term) ||
      (digits.length >= 3 && text(r.cpf).replace(/\D/g, "").includes(digits)))) return false;
    if (f.groupId && r.groupId !== f.groupId) return false;
    if (f.eventId && r.eventId !== f.eventId) return false;
    if (f.companyId && r.companyId !== f.companyId) return false;
    if (f.status && r.status !== f.status) return false;
    if ((f.from || f.to) && !overlapsPeriod(r.start, r.end, { from: f.from || null, to: f.to || null })) return false;
    return true;
  });
}

export interface DocumentReportFilters { search?: string; typeKey?: string; status?: string; from?: string; to?: string }
/** Período filtra pela data de vencimento do documento. */
export function filterDocumentRows(rows: DocumentReportRow[], f: DocumentReportFilters): DocumentReportRow[] {
  const term = plain((f.search ?? "").trim());
  const digits = term.replace(/\D/g, "");
  return rows.filter((r) => {
    if (term && !(plain(r.workerName).includes(term) || plain(text(r.nickname)).includes(term) ||
      (digits.length >= 3 && text(r.cpf).replace(/\D/g, "").includes(digits)))) return false;
    if (f.typeKey && r.typeKey !== f.typeKey) return false;
    if (f.status && r.status !== f.status) return false;
    if (f.from || f.to) {
      const exp = text(r.expiryDate).slice(0, 10);
      if (!exp) return false;
      if (f.from && exp < f.from) return false;
      if (f.to && exp > f.to) return false;
    }
    return true;
  });
}

export interface FeeReportRow extends LinkReportRow {
  /** Quantos cachês a pessoa já fez (alocações com valor de cachê, sem canceladas). */
  feeCount: number;
  /** Fim (ou início) da alocação mais recente da pessoa, de qualquer tipo. */
  lastWorked: string | null;
}

const counts = (r: LinkReportRow) => r.status !== "cancelled" && r.status !== "draft";
const hasFee = (r: LinkReportRow) => r.cacheValue != null && Number(r.cacheValue) > 0 && r.status !== "cancelled";

/**
 * Cachês por pessoa. Só entra o valor de cachê (o valor de CLT fica de fora), e
 * alocações sem cachê preenchido são puladas: vale o último que tiver valor.
 * `all` é a base inteira, usada para contar cachês e ver quem trabalhou recentemente.
 */
export function latestFeeRows(
  rows: LinkReportRow[],
  opts: { onlyLatest: boolean; workedSince?: string },
  all: LinkReportRow[] = rows,
): FeeReportRow[] {
  const feeCount = new Map<string, number>(), lastWorked = new Map<string, string>();
  for (const r of all) {
    if (hasFee(r)) feeCount.set(r.workerId, (feeCount.get(r.workerId) ?? 0) + 1);
    const day = r.end ?? r.start;
    if (counts(r) && day && day > (lastWorked.get(r.workerId) ?? "")) lastWorked.set(r.workerId, day);
  }
  const valued = rows
    .filter(hasFee)
    .filter((r) => !opts.workedSince || (lastWorked.get(r.workerId) ?? "") >= opts.workedSince)
    .map((r) => ({ ...r, feeCount: feeCount.get(r.workerId) ?? 0, lastWorked: lastWorked.get(r.workerId) ?? null }))
    .sort((a, b) => (b.start ?? "").localeCompare(a.start ?? "") || a.workerName.localeCompare(b.workerName, "pt-BR"));
  if (!opts.onlyLatest) return valued;
  const seen = new Set<string>();
  return valued.filter((r) => (seen.has(r.workerId) ? false : (seen.add(r.workerId), true)))
    .sort((a, b) => a.workerName.localeCompare(b.workerName, "pt-BR"));
}

export interface AllocatedDaysRow {
  workerId: string; workerName: string; nickname: string | null; cpf: string | null;
  days: number; groups: string[]; firstDay: string | null; lastDay: string | null;
}

const addDay = (iso: string): string => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

/**
 * Dias de cada pessoa dentro do período. Vínculo com datas específicas conta só
 * essas datas; vínculo contínuo conta todos os dias entre início e fim. O mesmo
 * dia em dois vínculos conta uma vez. Cancelados e rascunhos não contam.
 */
export function allocatedDays(rows: LinkReportRow[], from: string, to: string): AllocatedDaysRow[] {
  if (!from || !to || from > to) return [];
  const byWorker = new Map<string, { row: LinkReportRow; days: Set<string>; groups: Set<string> }>();
  for (const r of rows) {
    if (r.status === "cancelled" || r.status === "draft") continue;
    const start = r.start && r.start > from ? r.start : from;
    const end = r.end && r.end < to ? r.end : to;
    if (!r.start || start > end) continue;
    const days: string[] = [];
    if (r.workDates?.length) days.push(...r.workDates.filter((d) => d >= start && d <= end));
    else for (let d = start; d <= end && days.length < 3700; d = addDay(d)) days.push(d);
    if (days.length === 0) continue;
    const acc = byWorker.get(r.workerId) ?? { row: r, days: new Set<string>(), groups: new Set<string>() };
    days.forEach((d) => acc.days.add(d));
    acc.groups.add(r.groupName);
    byWorker.set(r.workerId, acc);
  }
  return Array.from(byWorker.values()).map(({ row, days, groups }) => {
    const sorted = Array.from(days).sort();
    return {
      workerId: row.workerId, workerName: row.workerName, nickname: row.nickname, cpf: row.cpf,
      days: sorted.length, groups: Array.from(groups).sort((a, b) => a.localeCompare(b, "pt-BR")),
      firstDay: sorted[0] ?? null, lastDay: sorted[sorted.length - 1] ?? null,
    };
  }).sort((a, b) => a.workerName.localeCompare(b.workerName, "pt-BR"));
}

// Gerador de relatórios: registro de campos por base e montagem da tabela.
// A prévia e os arquivos saem da mesma função, então trazem os mesmos
// registros, campos e ordem.
import { formatCpf, formatPhone } from "@/lib/validators";
import { overlapsPeriod } from "@/lib/dashboard-period";
import { DOC_STATUS_LABELS } from "@/lib/worker-completeness";
import { BAND_LABEL, DOC_STATE_LABEL, type NrPanelRow } from "@/lib/nr-panel";

export type ReportBase = "workers" | "links" | "nrs" | "documents" | "actions";
export const REPORT_BASES: { value: ReportBase; label: string; hint: string; staffOnly?: boolean }[] = [
  { value: "workers", label: "Trabalhadores", hint: "Uma linha por pessoa cadastrada" },
  { value: "links", label: "Vínculos", hint: "Uma linha por pessoa alocada em cada vínculo" },
  { value: "nrs", label: "Painel de NRs", hint: "Uma linha por certificado vigente" },
  { value: "documents", label: "Documentos", hint: "Uma linha por documento vigente de cada pessoa" },
  { value: "actions", label: "Ações", hint: "Quem fez o quê e quando", staffOnly: true },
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
  workerName: string; nickname: string | null; cpf: string | null; phone: string | null;
  groupId: string; groupName: string;
  eventId: string | null; eventName: string | null;
  companyId: string | null; companyName: string | null;
  role: string | null; contractType: string | null; remunerationType: string | null;
  effectiveValue: number | null;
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

export interface ActionReportRow {
  id: string;
  createdAt: string;
  area: string;
  action: string;
  userName: string;
  workerName: string | null;
}

export const ACTION_AREA_LABEL: Record<string, string> = {
  workers: "Trabalhadores", worker_documents: "Documentos do trabalhador", worker_sst_qualifications: "NRs e certificados",
  worker_payment_methods: "Dados de pagamento", worker_dependents: "Dependentes",
  employment_links: "Vínculos", link_groups: "Grupos de vínculos", link_group_workers: "Alocações em vínculos",
  employment_link_documents: "Documentos do vínculo", events: "Eventos", companies: "Empresas",
  payroll_batches: "Lotes de pagamento", payroll_batch_items: "Itens de pagamento", payment_receipts: "Comprovantes de pagamento",
  document_types: "Tipos de documento", job_roles: "Cargos", job_role_document_requirements: "Exigências por cargo",
  global_document_requirements: "Exigências gerais", system_settings: "Configurações", user_roles: "Acessos de usuários",
  "auth.users": "Usuários",
};

const ACTION_LABEL: Record<string, string> = {
  insert: "Criação", update: "Alteração", delete: "Exclusão", deactivate: "Inativação", create: "Criação",
  "revision.initial": "Documento enviado", "revision.renewal": "Documento renovado", "revision.replacement": "Documento substituído",
  "bank_document.insert_current": "Documento bancário registrado", aso_validity_correction: "Validade do ASO corrigida",
  register_sst_revision: "Certificado registrado", "register_sst_revision.correction": "Certificado corrigido",
  delete_sst_revision: "Certificado excluído", hard_delete_sst_chain: "Histórico de certificado excluído",
  compliance_evaluated: "Conformidade avaliada", worker_restored: "Cadastro restaurado",
  document_type_created: "Tipo de documento criado", document_type_updated: "Tipo de documento alterado", document_type_deleted: "Tipo de documento excluído",
  job_role_created: "Cargo criado", job_role_updated: "Cargo alterado",
  job_role_requirement_created: "Exigência de cargo criada", job_role_requirement_updated: "Exigência de cargo alterada",
  job_role_requirement_deleted: "Exigência de cargo excluída", requirements_updated: "Exigências atualizadas",
  hard_delete_sst_ghost_migration: "Certificado duplicado removido", reconcile_duplicate_qualification_chain: "Certificados duplicados unificados",
  correct_invalid_validity_override: "Validade de exigência corrigida", canonicalize_existing_employment_link: "Vínculo regularizado",
  associate_allocation_formal_link: "Alocação ligada ao vínculo",
};
/** Nome legível da ação; ações sem tradução saem com o próprio nome, sem sublinhados. */
export function actionLabel(action: string): string {
  const known = ACTION_LABEL[action] ?? ACTION_LABEL[action.toLowerCase()];
  if (known) return known;
  const t = action.replace(/[._]+/g, " ").trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : "";
}
const dateTimeBR = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
};
/** Dia (AAAA-MM-DD) no horário de Brasília, para os filtros de período. */
export const dayInBrazil = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
};

export const REPORT_FIELDS: {
  workers: ReportField<WorkerReportRow>[]; links: ReportField<LinkReportRow>[]; nrs: ReportField<NrPanelRow>[];
  documents: ReportField<DocumentReportRow>[]; actions: ReportField<ActionReportRow>[];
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
  actions: [
    { key: "when", label: "Data e hora", value: (r) => dateTimeBR(r.createdAt) },
    { key: "user", label: "Quem fez", value: (r) => text(r.userName) },
    { key: "action", label: "Ação", value: (r) => actionLabel(r.action) },
    { key: "area", label: "Onde", value: (r) => ACTION_AREA_LABEL[r.area] ?? text(r.area) },
    { key: "worker", label: "Trabalhador", value: (r) => text(r.workerName) },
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
    { key: "expires", label: "Vencimento", value: (r) => (r.noExpiry ? "Sem vencimento" : dateBR(r.expiresAt)) },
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
  actions: ["when", "user", "action", "area", "worker"],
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

export interface LinkReportFilters { eventId?: string; companyId?: string; status?: string; from?: string; to?: string }
export function filterLinkRows(rows: LinkReportRow[], f: LinkReportFilters): LinkReportRow[] {
  return rows.filter((r) => {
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

export interface ActionReportFilters { search?: string; area?: string; from?: string; to?: string }
export function filterActionRows(rows: ActionReportRow[], f: ActionReportFilters): ActionReportRow[] {
  const term = plain((f.search ?? "").trim());
  return rows.filter((r) => {
    if (term && !(plain(r.userName).includes(term) || plain(text(r.workerName)).includes(term) || plain(actionLabel(r.action)).includes(term))) return false;
    if (f.area && r.area !== f.area) return false;
    const day = dayInBrazil(r.createdAt);
    if (f.from && day < f.from) return false;
    if (f.to && day > f.to) return false;
    return true;
  });
}

// Regras do Painel de SST: quais tipos entram (prazo padrão do catálogo) e em
// qual faixa cada certificado aparece (data de vencimento do certificado).

export const PANEL_CATEGORIES = ["sst_nr", "sst_aso", "training"] as const;
/** Tipos que a operação decidiu manter só na ficha, mesmo com prazo longo. */
export const PANEL_EXCLUDED_CODES = ["integracao", "treinamento_int"];
export const PANEL_MIN_VALIDITY_DAYS = 180;

export interface PanelTypeInput {
  code: string | null;
  category: string;
  is_active: boolean;
  validity_mode: string | null;
  validity_value: number | null;
  validity_unit: string | null;
  default_validity_days: number | null;
  has_expiration?: boolean | null;
}

const UNIT_DAYS: Record<string, number> = { day: 1, month: 30, year: 365 };

/** Prazo padrão do tipo em dias; Infinity quando o tipo não vence; null se não cadastrado. */
export function typeValidityDays(t: PanelTypeInput): number | null {
  if (t.validity_mode === "no_expiry") return Infinity;
  if (t.validity_mode === "fixed_duration" && t.validity_value && t.validity_value > 0) {
    return t.validity_value * (UNIT_DAYS[t.validity_unit ?? "day"] ?? 1);
  }
  if (t.default_validity_days && t.default_validity_days > 0) return t.default_validity_days;
  if (t.validity_mode == null && t.has_expiration === false) return Infinity;
  return null;
}

export function isPanelType(t: PanelTypeInput): boolean {
  if (!t.is_active) return false;
  if (!(PANEL_CATEGORIES as readonly string[]).includes(t.category)) return false;
  if (PANEL_EXCLUDED_CODES.includes((t.code ?? "").toLowerCase())) return false;
  const days = typeValidityDays(t);
  return days != null && days > PANEL_MIN_VALIDITY_DAYS;
}

export type ExpiryBand = "expired" | "d60" | "over60" | "no_expiry" | "unknown" | "no_document";

export const BAND_ORDER: ExpiryBand[] = ["expired", "d60", "over60"];
export const BAND_LABEL: Record<ExpiryBand, string> = {
  expired: "Vencidos",
  d60: "Até 60 dias",
  over60: "Mais de 60 dias",
  no_expiry: "Sem vencimento",
  unknown: "Validade não informada",
  no_document: "Sem comprovante",
};

function dayNumber(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function todayIso(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function daysUntil(expiresAt: string | null, today: string): number | null {
  if (!expiresAt) return null;
  return dayNumber(expiresAt) - dayNumber(today);
}

/** Faixas mutuamente exclusivas, sempre pela data de vencimento do certificado. */
export function expiryBand(expiresAt: string | null, noExpiry: boolean, today: string): ExpiryBand {
  if (noExpiry) return "no_expiry";
  const d = daysUntil(expiresAt, today);
  if (d == null) return "unknown";
  if (d < 0) return "expired";
  if (d <= 60) return "d60";
  return "over60";
}

/** Datas sem arquivo são informativas, nunca evidência de validade. */
export function certificateEvidence(path: string | null, expiresAt: string | null, noExpiry: boolean, today: string) {
  const documentPath = path?.trim() || null;
  return { documentPath, band: documentPath ? expiryBand(expiresAt, noExpiry, today) : "no_document" as ExpiryBand,
    daysLeft: documentPath && !noExpiry ? daysUntil(expiresAt, today) : null };
}

export type PanelDocState = "approved" | "pending" | "rejected" | "no_document";
export const DOC_STATE_LABEL: Record<PanelDocState, string> = {
  approved: "Aprovado",
  pending: "Em análise",
  rejected: "Rejeitado",
  no_document: "Sem comprovante",
};

/** "Válido até o fim do período": aprovado e vencendo no dia final ou depois. */
export function validThrough(
  row: { expiresAt: string | null; noExpiry: boolean; docState: PanelDocState; documentPath?: string | null },
  endDate: string,
): boolean {
  if (!row.documentPath || row.docState !== "approved") return false;
  if (row.noExpiry) return true;
  if (!row.expiresAt) return false;
  return row.expiresAt.slice(0, 10) >= endDate;
}

export interface NrPanelRow {
  key: string;
  workerId: string;
  workerName: string;
  nickname: string | null;
  cpf: string | null;
  typeId: string;
  typeCode: string;
  typeName: string;
  category: string;
  issuedAt: string | null;
  expiresAt: string | null;
  noExpiry: boolean;
  docState: PanelDocState;
  documentPath?: string | null;
  band: ExpiryBand;
  daysLeft: number | null;
}

export interface NrPanelFilters {
  search?: string;
  typeId?: string;
  band?: ExpiryBand | "";
  docState?: PanelDocState | "";
  /** Data final do período (AAAA-MM-DD): só certificados aprovados que ainda valem nesse dia. */
  validUntil?: string;
  /** Vence de hoje até N dias. */
  withinDays?: number | null;
}

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Mesma seleção para a tela, a exportação e os relatórios. */
export function filterPanelRows(rows: NrPanelRow[], f: NrPanelFilters, opts: { ignoreBand?: boolean } = {}): NrPanelRow[] {
  const term = plain((f.search ?? "").trim());
  const digits = term.replace(/\D/g, "");
  return rows.filter((r) => {
    if (term) {
      const hit = plain(r.workerName).includes(term) || plain(r.nickname ?? "").includes(term) ||
        (digits.length >= 3 && (r.cpf ?? "").replace(/\D/g, "").includes(digits));
      if (!hit) return false;
    }
    if (f.typeId && r.typeId !== f.typeId) return false;
    if (f.docState && r.docState !== f.docState) return false;
    if (f.validUntil && !validThrough(r, f.validUntil)) return false;
    if (f.withinDays && !(r.daysLeft != null && r.daysLeft >= 0 && r.daysLeft <= f.withinDays)) return false;
    if (!opts.ignoreBand && f.band && r.band !== normalizeExpiryBand(f.band)) return false;
    return true;
  });
}

/** Mantém atalhos e modelos antigos utilizáveis após simplificar as faixas. */
export function normalizeExpiryBand(value: string | null | undefined): ExpiryBand | "" {
  if (value === "d30") return "d60";
  if (["d90", "d180", "over180"].includes(value ?? "")) return "over60";
  return ["expired", "d60", "over60", "no_expiry", "unknown", "no_document"].includes(value ?? "") ? value as ExpiryBand : "";
}

export function countBands(rows: NrPanelRow[]): Record<ExpiryBand, number> {
  const c: Record<ExpiryBand, number> = { expired: 0, d60: 0, over60: 0, no_expiry: 0, unknown: 0, no_document: 0 };
  for (const r of rows) c[r.band]++;
  return c;
}

export interface NrPanelWorker { id: string; full_name: string; nickname: string | null; cpf: string | null }
export type NrPresence = "all" | "with" | "without" | "links";
/** Presença exige comprovante de algum documento de SST, não só uma data declarada. */
export function selectNrWorkers(workers: NrPanelWorker[], rows: NrPanelRow[], presence: NrPresence, search = "", linkWorkerIds: ReadonlySet<string> = new Set()) {
  const withDoc = new Set(rows.filter(r => r.documentPath && r.docState !== "no_document").map(r => r.workerId));
  const term = plain(search.trim());
  const digits = term.replace(/\D/g, "");
  return workers.filter(w => {
    if (presence === "with" && !withDoc.has(w.id)) return false;
    if (presence === "without" && withDoc.has(w.id)) return false;
    if (presence === "links" && !linkWorkerIds.has(w.id)) return false;
    return !term || plain(w.full_name).includes(term) || plain(w.nickname ?? "").includes(term) ||
      (digits.length >= 3 && (w.cpf ?? "").replace(/\D/g, "").includes(digits));
  });
}

export interface LinkAllocation {
  workerId: string;
  /** Situação efetiva (`allocationStatus`); só "active" (em aberto) gera exigência. */
  status: string;
  linkName: string;
  roleName: string | null;
  requiredTypeIds: string[];
}
/**
 * Situação efetiva da alocação: o vínculo precisa estar aberto e a participação da própria
 * pessoa também (sem situação informada vale como ativa, como na regra do banco).
 */
export function allocationStatus(groupStatus: string | null | undefined, ownStatus: string | null | undefined): string {
  if (groupStatus !== "active") return groupStatus || "";
  return ownStatus || "active";
}
export interface LinkPendency { links: string[]; required: string[]; pending: string[]; missing: string[] }
const VALID_BANDS: ExpiryBand[] = ["d60", "over60", "no_expiry"];
/**
 * Falta de documento só existe para quem está em vínculo aberto: `pending` são os tipos
 * exigidos sem comprovante válido e `missing` os que nem registro têm. Vínculo encerrado não conta.
 */
export function linkPendencies(allocations: LinkAllocation[], rows: NrPanelRow[]): Map<string, LinkPendency> {
  const valid = new Set(rows.filter(r => VALID_BANDS.includes(r.band) && r.docState !== "rejected").map(r => `${r.workerId}:${r.typeId}`));
  const have = new Set(rows.map(r => `${r.workerId}:${r.typeId}`));
  const out = new Map<string, LinkPendency>();
  const add = (list: string[], v: string) => { if (!list.includes(v)) list.push(v); };
  for (const a of allocations) {
    if (a.status !== "active") continue;
    const e = out.get(a.workerId) ?? { links: [], required: [], pending: [], missing: [] };
    add(e.links, a.roleName ? `${a.linkName} · ${a.roleName}` : a.linkName);
    for (const t of a.requiredTypeIds) {
      add(e.required, t);
      if (!valid.has(`${a.workerId}:${t}`)) add(e.pending, t);
      if (!have.has(`${a.workerId}:${t}`)) add(e.missing, t);
    }
    out.set(a.workerId, e);
  }
  return out;
}

/** Os mesmos quatro números no Painel inicial e no Painel de SST. */
export function panelSummary(workers: NrPanelWorker[], rows: NrPanelRow[], allocations: LinkAllocation[]) {
  const ids = new Set(workers.map(w => w.id));
  const bands = countBands(rows.filter(r => ids.has(r.workerId)));
  const pend = linkPendencies(allocations, rows);
  return {
    expired: bands.expired, soon: bands.d60,
    withoutDocument: selectNrWorkers(workers, rows, "without").length,
    linkPending: workers.filter(w => (pend.get(w.id)?.pending.length ?? 0) > 0).length,
  };
}

export function summarizeSstEvidence(rows: { document_url?: string | null; document_status: string; expiration_status: string }[]) {
  const counts = { valid: 0, expiringSoon: 0, expired: 0, pendingDocs: 0 };
  for (const r of rows) {
    if (!r.document_url?.trim() || r.document_status === "no_document") { counts.pendingDocs++; continue; }
    if (r.document_status !== "ok") { counts.pendingDocs++; continue; }
    if (r.expiration_status === "expired") counts.expired++;
    else if (r.expiration_status === "expiring_soon") counts.expiringSoon++;
    else if (r.expiration_status === "valid" || r.expiration_status === "no_expiry") counts.valid++;
    else counts.pendingDocs++;
  }
  return counts;
}

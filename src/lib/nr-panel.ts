// Regras do Painel de NRs: quais tipos entram (prazo padrão do catálogo) e em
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

export type ExpiryBand = "expired" | "d60" | "over60" | "no_expiry" | "unknown";

export const BAND_ORDER: ExpiryBand[] = ["expired", "d60", "over60"];
export const BAND_LABEL: Record<ExpiryBand, string> = {
  expired: "Vencidos",
  d60: "Até 60 dias",
  over60: "Mais de 60 dias",
  no_expiry: "Sem vencimento",
  unknown: "Validade não informada",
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

export type PanelDocState = "approved" | "pending" | "rejected" | "no_document";
export const DOC_STATE_LABEL: Record<PanelDocState, string> = {
  approved: "Aprovado",
  pending: "Em análise",
  rejected: "Rejeitado",
  no_document: "Sem comprovante",
};

/** "Válido até o fim do período": aprovado e vencendo no dia final ou depois. */
export function validThrough(
  row: { expiresAt: string | null; noExpiry: boolean; docState: PanelDocState },
  endDate: string,
): boolean {
  if (row.docState !== "approved") return false;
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
  return ["expired", "d60", "over60", "no_expiry", "unknown"].includes(value ?? "") ? value as ExpiryBand : "";
}

export function countBands(rows: NrPanelRow[]): Record<ExpiryBand, number> {
  const c: Record<ExpiryBand, number> = { expired: 0, d60: 0, over60: 0, no_expiry: 0, unknown: 0 };
  for (const r of rows) c[r.band]++;
  return c;
}

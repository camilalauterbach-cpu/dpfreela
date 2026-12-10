import { normalizePixKey, normalizeCnpj } from "./registration-rules.ts";

export type ReviewResult = {
  summary: string;
  risk: "baixo" | "medio" | "alto";
  recommendation: string;
  duplicates: { worker_id: string; name: string; likelihood: "baixa" | "media" | "alta"; reasons: string[] }[];
  divergences: { field: string; form_value: string; existing_value: string; severity: "info" | "atencao" | "critica"; note: string }[];
};

export type StoredRegistrationReview = { candidates: number; result: ReviewResult };
type Data = Record<string, unknown>;
type Submission = { full_name: string; cpf_normalized: string; data?: Data | null };

const str = (value: unknown) => value == null ? "" : String(value).trim();
const digits = (value: unknown) => str(value).replace(/\D/g, "");
const text = (value: unknown) => str(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const email = (value: unknown) => str(value).toLowerCase();
const company = (value: unknown) => normalizeCnpj(str(value));
const phone = (value: unknown) => normalizePixKey("phone", str(value));
const bankText = (value: unknown) => str(value).toLowerCase();
const account = (value: unknown) => str(value).replace(/[.\s-]/g, "").toUpperCase();

function assessment(sub: Submission, worker: Data) {
  const d = sub.data ?? {};
  let score = 0;
  const reasons: string[] = [];
  const sameCpf = digits(sub.cpf_normalized) !== "" && digits(sub.cpf_normalized) === digits(worker.cpf_normalized);
  const sameName = text(sub.full_name) !== "" && text(sub.full_name) === text(worker.full_name);
  const sameBirth = str(d.birth_date) !== "" && str(d.birth_date) === str(worker.birth_date);
  const sameMother = text(d.mother_name) !== "" && text(d.mother_name) === text(worker.mother_name);
  if (sameCpf) { score += 100; reasons.push("CPF idêntico ao cadastro existente."); }
  if (sameName) { score += 45; reasons.push("Nome completo igual, ignorando acentos e maiúsculas."); }
  if (sameName && sameBirth) { score += 35; reasons.push("Nome e data de nascimento coincidem."); }
  if (sameMother && sameBirth) { score += 55; reasons.push("Nome da mãe e data de nascimento coincidem."); }
  if (str(d.phone_main) && phone(d.phone_main) === phone(worker.phone_main)) { score += 30; reasons.push("Telefone principal igual."); }
  if (email(d.email) && email(d.email) === email(worker.email)) { score += 30; reasons.push("E-mail igual."); }
  if (company(d.cnpj) && company(d.cnpj) === company(worker.cnpj)) { score += 25; reasons.push("CNPJ já está neste cadastro; confirme se a titularidade é da mesma pessoa."); }
  return { worker, score, reasons, sameCpf };
}

function paymentDivergences(sub: Submission, worker: Data) {
  const d = sub.data ?? {};
  const methods = Array.isArray(worker.payment_methods) ? worker.payment_methods as Data[] : [];
  const found: ReviewResult["divergences"] = [];
  for (const owner of ["pf", "pj"] as const) {
    const prefix = owner === "pf" ? "pf" : "pj";
    const pixTypeKey = owner === "pf" ? "pix_key_type" : "pj_pix_key_type";
    const pixKeyKey = owner === "pf" ? "pix_key" : "pj_pix_key";
    if (str(d[`${prefix}_method_type`]) === "pix" && str(d[pixKeyKey])) {
      const submitted = normalizePixKey(str(d[pixTypeKey]), str(d[pixKeyKey]));
      const saved = methods.filter((m) => m.owner_type === owner && m.method_type === "pix" && str(m.pix_key));
      const matches = saved.some((m) => str(m.pix_key_type) === str(d[pixTypeKey]) && normalizePixKey(str(m.pix_key_type), str(m.pix_key)) === submitted);
      if (saved.length > 0 && !matches) found.push({
        field: `Chave Pix ${owner.toUpperCase()}`, form_value: str(d[pixKeyKey]), existing_value: str(saved[0].pix_key), severity: "atencao",
        note: `A chave difere das já salvas para ${str(worker.full_name)}; pontos e traços foram ignorados na comparação.`,
      });
    }
    if (str(d[`${prefix}_method_type`]) === "bank_account" && str(d[`${prefix}_account_number`])) {
      const saved = methods.filter((m) => m.owner_type === owner && m.method_type === "bank_account" && str(m.account_number));
      const matches = saved.some((m) => bankText(m.bank_name) === bankText(d[`${prefix}_bank_name`])
        && account(m.agency) === account(d[`${prefix}_agency`])
        && account(m.account_number) === account(d[`${prefix}_account_number`])
        && str(m.account_type) === str(d[`${prefix}_account_type`]));
      if (saved.length > 0 && !matches) found.push({
        field: `Conta bancária ${owner.toUpperCase()}`,
        form_value: `${str(d[`${prefix}_bank_name`])} · ag. ${str(d[`${prefix}_agency`])} · conta ${str(d[`${prefix}_account_number`])}`,
        existing_value: `${str(saved[0].bank_name)} · ag. ${str(saved[0].agency)} · conta ${str(saved[0].account_number)}`,
        severity: "atencao", note: `A conta difere das já salvas para ${str(worker.full_name)}; confirme antes de validar.`,
      });
    }
  }
  return found;
}

/** Deterministic review: no AI call, no credit spend, safe to repeat without limit. */
export function buildRegistrationReview(sub: Submission, existing: Data[], preferredWorkerId?: string): StoredRegistrationReview {
  const ranked = existing.map((worker) => assessment(sub, worker)).sort((a, b) => b.score - a.score);
  const duplicates = ranked.filter((a) => a.reasons.length > 0).map((a) => ({
    worker_id: str(a.worker.id), name: str(a.worker.full_name),
    likelihood: (a.score >= 80 ? "alta" : a.score >= 40 ? "media" : "baixa") as "baixa" | "media" | "alta",
    reasons: a.reasons,
  }));
  const primary = existing.find((w) => str(w.id) === preferredWorkerId) ?? ranked[0]?.worker;
  const divergences: ReviewResult["divergences"] = [];
  if (primary) {
    const d = sub.data ?? {};
    const fields = [
      ["Nome completo", sub.full_name, primary.full_name, text],
      ["Data de nascimento", d.birth_date, primary.birth_date, str],
      ["Nome da mãe", d.mother_name, primary.mother_name, text],
      ["Nome do pai", d.father_absent === "true" ? "" : d.father_name, primary.father_name, text],
      ["Telefone principal", d.phone_main, primary.phone_main, phone],
      ["E-mail", d.email, primary.email, email],
      ["RG", d.rg, primary.rg, digits],
      ["Endereço", d.street ?? d.address, primary.address, text],
      ["Bairro", d.neighborhood, primary.neighborhood, text],
      ["Cidade", d.city, primary.city, text],
      ["UF", d.state, primary.state, text],
      ["CEP", d.zip_code, primary.zip_code, digits],
      ["CNPJ", d.cnpj, primary.cnpj, company],
      ["Nome / razão social", d.company_name, primary.company_name, text],
    ] as const;
    for (const [field, formValue, existingValue, normalize] of fields) {
      if (!str(formValue) || !str(existingValue) || normalize(formValue) === normalize(existingValue)) continue;
      const critical = field === "CNPJ" || field === "Nome completo" && digits(sub.cpf_normalized) === digits(primary.cpf_normalized);
      divergences.push({
        field, form_value: str(formValue), existing_value: str(existingValue), severity: critical ? "critica" : "atencao",
        note: `Diferente do cadastro de ${str(primary.full_name)}; confira antes de validar.`,
      });
    }
    divergences.push(...paymentDivergences(sub, primary));
  }
  const risk = duplicates.some((d) => d.likelihood === "alta") || divergences.some((d) => d.severity === "critica")
    ? "alto" : duplicates.length || divergences.length ? "medio" : "baixo";
  const summary = existing.length === 0
    ? "Nenhum cadastro existente foi encontrado para comparação."
    : duplicates.length === 0 && divergences.length === 0
      ? `${existing.length} cadastro(s) comparado(s), sem duplicidades ou divergências identificadas pelas regras.`
      : `${duplicates.length} possível(is) duplicidade(s) e ${divergences.length} divergência(s) identificada(s) pelas regras.`;
  const recommendation = risk === "alto"
    ? "Revise o cadastro existente e as divergências antes de aprovar. Ao completar um CPF já cadastrado, somente os campos vazios são preenchidos."
    : risk === "medio"
      ? "Confira os pontos destacados. A aprovação continua manual e não substitui dados já existentes."
      : "Nenhum conflito objetivo foi encontrado; confira as respostas e documentos antes de validar.";
  return { candidates: existing.length, result: { summary, risk, duplicates, divergences, recommendation } };
}

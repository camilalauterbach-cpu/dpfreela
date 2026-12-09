export type RegistrationValues = Record<string, string>;

export const REGISTRATION_EXTRA_LABELS: Record<string, string> = {
  has_cnpj: "Possui CNPJ?",
  cnpj: "CNPJ",
  company_name: "Nome ou razão social do CNPJ",
  pf_method_type: "Recebimento PF por",
  pf_bank_name: "Banco PF",
  pf_bank_code: "Código do banco PF",
  pf_agency: "Agência PF",
  pf_account_number: "Conta PF",
  pf_account_type: "Tipo de conta PF",
  pj_method_type: "Recebimento PJ por",
  pj_pix_key_type: "Tipo da chave Pix PJ",
  pj_pix_key: "Chave Pix PJ",
  pj_bank_name: "Banco PJ",
  pj_bank_code: "Código do banco PJ",
  pj_agency: "Agência PJ",
  pj_account_number: "Conta PJ",
  pj_account_type: "Tipo de conta PJ",
  nr_other: "Outra NR válida",
};

export function validateCnpj(value: string): boolean {
  const cnpj = value.replace(/\D/g, "");
  if (!/^\d{14}$/.test(cnpj) || /^(\d)\1{13}$/.test(cnpj)) return false;
  const digit = (length: number) => {
    const weights = length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = weights.reduce((total, weight, index) => total + Number(cnpj[index]) * weight, 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return digit(12) === Number(cnpj[12]) && digit(13) === Number(cnpj[13]);
}

function required(values: RegistrationValues, missing: string[], keys: string[]) {
  for (const key of keys) {
    if (!(values[key] ?? "").trim()) missing.push(REGISTRATION_EXTRA_LABELS[key] ?? key);
  }
}

function validateMethod(values: RegistrationValues, missing: string[], owner: "pf" | "pj") {
  const methodKey = owner === "pf" ? "pf_method_type" : "pj_method_type";
  const method = values[methodKey];
  if (!method) {
    missing.push(REGISTRATION_EXTRA_LABELS[methodKey]);
    return;
  }
  if (method === "pix") {
    const typeKey = owner === "pf" ? "pix_key_type" : "pj_pix_key_type";
    const keyKey = owner === "pf" ? "pix_key" : "pj_pix_key";
    if (!(values[typeKey] ?? "").trim()) missing.push(owner === "pf" ? "Tipo da chave Pix PF" : "Tipo da chave Pix PJ");
    if (!(values[keyKey] ?? "").trim()) missing.push(owner === "pf" ? "Chave Pix PF" : "Chave Pix PJ");
  } else {
    required(values, missing, [
      `${owner}_bank_name`, `${owner}_agency`, `${owner}_account_number`, `${owner}_account_type`,
    ]);
  }
}

export function registrationPaymentErrors(
  values: RegistrationValues,
  nrCodes: string[],
  nrOther: string,
  nrNone: boolean,
): string[] {
  const missing: string[] = [];
  required(values, missing, ["has_cnpj"]);
  validateMethod(values, missing, "pf");
  if (values.has_cnpj === "Sim") {
    required(values, missing, ["cnpj", "company_name"]);
    if (values.cnpj?.trim() && !validateCnpj(values.cnpj)) missing.push("CNPJ válido");
    validateMethod(values, missing, "pj");
  }
  if (!nrNone && nrCodes.length === 0 && !nrOther.trim()) {
    missing.push("Marque as NRs válidas ou informe que não possui");
  }
  if (nrNone && (nrCodes.length > 0 || nrOther.trim())) {
    missing.push("Escolha as NRs válidas ou ‘Não possuo NR válida’, não ambos");
  }
  return Array.from(new Set(missing));
}

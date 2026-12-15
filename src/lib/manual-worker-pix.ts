import { isValidPixKey, normalizePixKey } from "@/lib/registration-rules";

export type ManualPixType = "" | "cpf" | "cnpj" | "phone" | "email" | "random";
export interface ManualPix {
  pfModality: "pix" | "bank_account";
  pjModality: "pix" | "bank_account";
  pfBank: string;
  pfAgency: string;
  pfAccount: string;
  pfAccountType: "checking" | "savings";
  pjBank: string;
  pjAgency: string;
  pjAccount: string;
  pjAccountType: "checking" | "savings";
  pfType: ManualPixType;
  pfKey: string;
  pjType: ManualPixType;
  pjKey: string;
}
export const emptyManualPix: ManualPix = {
  pfModality: "pix", pjModality: "pix", pfBank: "", pfAgency: "", pfAccount: "", pfAccountType: "checking",
  pjBank: "", pjAgency: "", pjAccount: "", pjAccountType: "checking",
  pfType: "", pfKey: "", pjType: "", pjKey: "",
};

export function manualPixErrors(pix: ManualPix, hasCnpj: boolean): Record<string, string> {
  const errors: Record<string, string> = {};
  if (pix.pfModality === "pix" && (pix.pfType === "cnpj" || !isValidPixKey(pix.pfType, pix.pfKey))) {
    errors.pfKey = "Informe uma chave Pix válida da pessoa física, conforme o tipo escolhido.";
  }
  if (hasCnpj && pix.pjModality === "pix" && !isValidPixKey(pix.pjType, pix.pjKey)) {
    errors.pjKey = "Informe uma chave Pix válida da pessoa jurídica, conforme o tipo escolhido.";
  }
  for (const owner of hasCnpj ? ["pf", "pj"] as const : ["pf"] as const) {
    if (pix[`${owner}Modality`] === "bank_account") {
      if (!pix[`${owner}Bank`].trim()) errors[`${owner}Bank`] = "Informe o banco.";
      if (!pix[`${owner}Agency`].trim()) errors[`${owner}Agency`] = "Informe a agência.";
      if (!pix[`${owner}Account`].trim()) errors[`${owner}Account`] = "Informe a conta com dígito.";
    }
  }
  return errors;
}

export interface SavedPixMethod {
  id?: string;
  owner_type: string;
  method_type: string;
  pix_key_type: string | null;
  pix_key: string | null;
  is_preferred: boolean;
  bank_name?: string | null;
  agency?: string | null;
  account_number?: string | null;
  account_type?: string | null;
}

/**
 * The manual form edits the current method of each owner. A changed method is
 * inserted as a new version, while the replaced version and any active duplicate
 * of the desired value are archived by the caller before insertion.
 */
export function manualPixSavePlan(
  worker: { id: string; name: string; cpf: string; cnpj: string; companyName: string; hasCnpj: boolean },
  pix: ManualPix,
  saved: SavedPixMethod[],
) {
  const errors = manualPixErrors(pix, worker.hasCnpj);
  if (Object.keys(errors).length) throw new Error(Object.values(errors)[0]);
  const owners: ("pf" | "pj")[] = worker.hasCnpj ? ["pf", "pj"] : ["pf"];
  const archiveIds = new Set<string>();
  const rows = owners.flatMap((owner) => {
    const type = owner === "pf" ? pix.pfType : pix.pjType;
    const key = normalizePixKey(type, owner === "pf" ? pix.pfKey : pix.pjKey);
    const modality = pix[`${owner}Modality`];
    const bank = pix[`${owner}Bank`].trim();
    const agency = pix[`${owner}Agency`].trim();
    const account = pix[`${owner}Account`].trim();
    const accountType = pix[`${owner}AccountType`];
    const matches = (method: SavedPixMethod) => method.owner_type === owner && method.method_type === modality
      && (modality === "pix" ? method.pix_key_type === type && normalizePixKey(type, method.pix_key ?? "") === key
        : method.bank_name === bank && method.agency === agency && method.account_number === account && method.account_type === accountType);
    const current = saved.find((method) => method.owner_type === owner && method.is_preferred)
      ?? saved.find((method) => method.owner_type === owner);
    if (current && matches(current)) return [];
    for (const method of saved) {
      if (method.id && (method === current || matches(method))) archiveIds.add(method.id);
    }
    return [{
      worker_id: worker.id, method_type: modality, owner_type: owner,
      pix_key_type: modality === "pix" ? type : null, pix_key: modality === "pix" ? key : null,
      bank_name: modality === "bank_account" ? bank : null,
      agency: modality === "bank_account" ? agency : null,
      account_number: modality === "bank_account" ? account : null,
      account_type: modality === "bank_account" ? accountType : null,
      holder_name: owner === "pf" ? worker.name : worker.companyName || worker.name,
      holder_cpf: owner === "pf" ? worker.cpf.replace(/\D/g, "") : null,
      holder_document: (owner === "pf" ? worker.cpf : worker.cnpj).replace(/\D/g, ""),
      is_preferred: current?.is_preferred ?? (owner === "pf" && !saved.some((method) => method.is_preferred)),
    }];
  });
  return { rows, archiveIds: Array.from(archiveIds) };
}

export function manualPixRows(
  worker: { id: string; name: string; cpf: string; cnpj: string; companyName: string; hasCnpj: boolean },
  pix: ManualPix,
  saved: SavedPixMethod[],
) {
  return manualPixSavePlan(worker, pix, saved).rows;
}
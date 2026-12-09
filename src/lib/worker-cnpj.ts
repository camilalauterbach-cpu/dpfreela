import { validateCnpj } from "@/lib/registration-payment";

export type CnpjChoice = "" | "yes" | "no";

export function cnpjDeclarationError(choice: CnpjChoice, cnpj: string): string | null {
  if (!choice) return "Informe o CNPJ ou marque Não possui";
  if (choice === "yes" && !validateCnpj(cnpj)) return "Informe um CNPJ válido";
  return null;
}

export function hasCompleteCnpjDeclaration(worker: {
  cnpj_declared?: boolean | null;
  has_cnpj?: boolean | null;
  cnpj?: string | null;
}): boolean {
  return worker.cnpj_declared === true &&
    (worker.has_cnpj === true ? validateCnpj(worker.cnpj ?? "") : !worker.cnpj?.trim());
}
import { describe, expect, it } from "vitest";
import { registrationPaymentErrors, validateCnpj } from "../registration-payment";

const base = {
  has_cnpj: "Não",
  pf_method_type: "pix",
  pix_key_type: "email",
  pix_key: "pessoa@example.com",
  pj_method_type: "pix",
};

describe("dados PF/PJ e NRs do pré-cadastro", () => {
  it("aceita somente pessoa física com Pix e nenhuma NR válida", () => {
    expect(registrationPaymentErrors(base, [], "", true)).toEqual([]);
  });

  it("exige CNPJ válido, razão social e Pix PJ quando possui CNPJ", () => {
    const errors = registrationPaymentErrors({ ...base, has_cnpj: "Sim", cnpj: "11.111.111/1111-11" }, ["NR10"], "", false);
    expect(errors).toContain("Nome ou razão social do CNPJ");
    expect(errors).toContain("CNPJ válido");
    expect(errors).toContain("Chave Pix PJ");
  });

  it("aceita CNPJ completo com conta PJ e múltiplas NRs", () => {
    const errors = registrationPaymentErrors({
      ...base,
      has_cnpj: "Sim",
      cnpj: "04.252.011/0001-10",
      company_name: "Empresa Teste LTDA",
      pj_method_type: "bank_account",
      pj_bank_name: "Banco Teste",
      pj_agency: "0001",
      pj_account_number: "12345-6",
      pj_account_type: "checking",
    }, ["NR10", "NR35"], "", false);
    expect(errors).toEqual([]);
  });

  it("exige os dados da conta PF quando a pessoa não escolhe Pix", () => {
    const errors = registrationPaymentErrors({ ...base, pf_method_type: "bank_account" }, ["NR01"], "", false);
    expect(errors).toEqual(expect.arrayContaining(["Banco PF", "Agência PF", "Conta PF"]));
  });

  it("não aceita marcar NRs e também declarar que não possui", () => {
    expect(registrationPaymentErrors(base, ["NR10"], "", true)).toContain("Escolha as NRs válidas ou ‘Não possuo NR válida’, não ambos");
  });
});

describe("validateCnpj", () => {
  it("valida os dígitos verificadores", () => {
    expect(validateCnpj("04.252.011/0001-10")).toBe(true);
    expect(validateCnpj("04.252.011/0001-11")).toBe(false);
  });
});

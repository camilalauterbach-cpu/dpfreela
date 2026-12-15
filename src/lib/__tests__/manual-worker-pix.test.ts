import { describe, expect, it } from "vitest";
import { emptyManualPix, manualPixErrors, manualPixRows, manualPixSavePlan, type ManualPix } from "@/lib/manual-worker-pix";

const worker = { id: "worker-test", name: "Pessoa Teste", cpf: "529.982.247-25", cnpj: "04.252.011/0001-10", companyName: "Empresa Teste", hasCnpj: true };
const pix: ManualPix = { ...emptyManualPix, pfType: "cpf", pjType: "cnpj", pfKey: worker.cpf, pjKey: worker.cnpj };

describe("Pix no cadastro manual", () => {
  it("exige escolher o tipo da chave para PF e PJ", () => {
    expect(manualPixErrors({ ...pix, pfType: "", pjType: "" }, true)).toHaveProperty("pfKey");
    expect(manualPixErrors({ ...pix, pfType: "", pjType: "" }, true)).toHaveProperty("pjKey");
  });
  it("exige o Pix PF mesmo sem CNPJ", () => {
    expect(manualPixErrors(emptyManualPix, false)).toHaveProperty("pfKey");
  });
  it("exige o Pix PJ quando possui CNPJ", () => {
    expect(manualPixErrors({ ...pix, pjKey: "" }, true)).toHaveProperty("pjKey");
  });
  it("não pede nem salva Pix PJ quando não possui CNPJ", () => {
    expect(manualPixErrors({ ...pix, pjKey: "" }, false)).toEqual({});
    expect(manualPixRows({ ...worker, hasCnpj: false }, pix, []).map((row) => row.owner_type)).toEqual(["pf"]);
  });
  it("salva duas chaves separadas com os titulares e documentos corretos", () => {
    const rows = manualPixRows(worker, pix, []);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ owner_type: "pf", pix_key: "52998224725", holder_document: "52998224725", is_preferred: true });
    expect(rows[1]).toMatchObject({ owner_type: "pj", pix_key_type: "cnpj", pix_key: "04252011000110", holder_document: "04252011000110", is_preferred: false });
  });
  it("não duplica chaves salvas com outra pontuação", () => {
    const saved = manualPixRows(worker, pix, []);
    expect(manualPixRows(worker, pix, saved)).toEqual([]);
  });
  it("valida conforme o tipo informado, sem presumir CPF ou CNPJ", () => {
    expect(manualPixErrors({ ...pix, pfType: "email", pfKey: worker.cpf }, true)).toHaveProperty("pfKey");
    expect(manualPixRows(worker, { ...pix, pfType: "email", pfKey: " PESSOA@example.com " }, [])[0].pix_key).toBe("pessoa@example.com");
  });
  it("mantém a preferência e arquiva a versão anterior ao trocar o Pix principal", () => {
    const plan = manualPixSavePlan(worker, { ...pix, pfType: "email", pfKey: "novo@example.com" }, [
      { id: "pix-antigo", owner_type: "pf", method_type: "pix", pix_key_type: "cpf", pix_key: worker.cpf, is_preferred: true },
      { id: "pix-pj", owner_type: "pj", method_type: "pix", pix_key_type: "cnpj", pix_key: worker.cnpj, is_preferred: false },
    ]);
    expect(plan.rows).toHaveLength(1);
    expect(plan.rows[0]).toMatchObject({ owner_type: "pf", pix_key: "novo@example.com", is_preferred: true });
    expect(plan.archiveIds).toEqual(["pix-antigo"]);
  });
  it("substitui uma conta bancária principal sem perder a preferência", () => {
    const bank = { ...emptyManualPix, pfModality: "bank_account" as const, pfBank: "Banco Novo", pfAgency: "1234", pfAccount: "5678-9" };
    const plan = manualPixSavePlan({ ...worker, hasCnpj: false }, bank, [
      { id: "conta-antiga", owner_type: "pf", method_type: "bank_account", pix_key_type: null, pix_key: null, bank_name: "Banco Antigo", agency: "0001", account_number: "1111-2", account_type: "checking", is_preferred: true },
    ]);
    expect(plan.rows[0]).toMatchObject({ method_type: "bank_account", bank_name: "Banco Novo", is_preferred: true });
    expect(plan.archiveIds).toEqual(["conta-antiga"]);
  });
  it("arquiva uma versão antiga com a mesma chave antes de recriá-la como principal", () => {
    const plan = manualPixSavePlan({ ...worker, hasCnpj: false }, { ...pix, pfType: "email", pfKey: "antigo@example.com" }, [
      { id: "principal-atual", owner_type: "pf", method_type: "pix", pix_key_type: "cpf", pix_key: worker.cpf, is_preferred: true },
      { id: "email-antigo", owner_type: "pf", method_type: "pix", pix_key_type: "email", pix_key: "ANTIGO@example.com", is_preferred: false },
    ]);
    expect(plan.rows[0]).toMatchObject({ pix_key: "antigo@example.com", is_preferred: true });
    expect(plan.archiveIds).toEqual(["principal-atual", "email-antigo"]);
  });
  it("aceita conta bancária PF no lugar de Pix", () => {
    const bank = { ...emptyManualPix, pfModality: "bank_account" as const, pfBank: "Banco PF", pfAgency: "1234", pfAccount: "5678-9" };
    expect(manualPixErrors(bank, false)).toEqual({});
    expect(manualPixRows({ ...worker, hasCnpj: false }, bank, [])[0]).toMatchObject({ method_type: "bank_account", pix_key: null, bank_name: "Banco PF", agency: "1234", account_number: "5678-9" });
  });
  it("aceita conta PJ com Pix PF e não duplica a conta", () => {
    const bank = { ...pix, pjModality: "bank_account" as const, pjKey: "", pjBank: "Banco PJ", pjAgency: "0001", pjAccount: "9999-0" };
    expect(manualPixErrors(bank, true)).toEqual({});
    const rows = manualPixRows(worker, bank, []);
    expect(rows[1]).toMatchObject({ owner_type: "pj", method_type: "bank_account", holder_document: "04252011000110" });
    expect(manualPixRows(worker, bank, rows)).toEqual([]);
  });
  it("exige dados completos somente para a conta selecionada", () => {
    expect(manualPixErrors({ ...pix, pjModality: "bank_account" }, true)).toHaveProperty("pjAccount");
    expect(manualPixErrors(pix, true)).toEqual({});
  });
});
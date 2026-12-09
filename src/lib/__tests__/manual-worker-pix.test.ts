import { describe, expect, it } from "vitest";
import { emptyManualPix, manualPixErrors, manualPixRows, type ManualPix } from "@/lib/manual-worker-pix";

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
  it("preserva a forma preferencial já existente", () => {
    expect(manualPixRows(worker, pix, [{ owner_type: "pf", method_type: "bank_account", pix_key_type: null, pix_key: null, is_preferred: true }])[0].is_preferred).toBe(false);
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
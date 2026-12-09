import { afterEach, describe, expect, it, vi } from "vitest";
import { lookupCnpj, registryForCnpj } from "../cnpj-lookup";
const company = { cnpj: "04252011000110", razao_social: "Empresa Exemplo LTDA", descricao_situacao_cadastral: "BAIXADA", situacao_cadastral: 8, cnae_fiscal: 4649401, cnae_fiscal_descricao: "Atividade principal", cnaes_secundarios: [{ codigo: 4711302, descricao: "Atividade secundária" }], source: "BrasilAPI", consulted_at: "2026-12-09T15:00:00.000Z" };
afterEach(() => vi.unstubAllGlobals());
describe("consulta pública CNPJ", () => {
  it("preserva CNAE principal, secundários e situação, inclusive empresa não ativa", () => {
    const parsed = registryForCnpj(company, "04.252.011/0001-10");
    expect(parsed?.cnae_fiscal).toBe(4649401);
    expect(parsed?.cnaes_secundarios[0].codigo).toBe(4711302);
    expect(parsed?.situacao_cadastral).toBe(8);
  });
  it("não usa dados de uma empresa diferente após trocar o CNPJ", () => expect(registryForCnpj(company, "11222333000181")).toBeNull());
  it("não consulta CNPJ inválido", async () => {
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    await expect(lookupCnpj("123")).rejects.toThrow("CNPJ válido");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("consulta diretamente a BrasilAPI uma vez e reutiliza a resposta sem IA", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ...company, qsa: [{ nome_socio: "Não armazenar" }] }) });
    vi.stubGlobal("fetch", fetcher);
    const result = await lookupCnpj("04.252.011/0001-10");
    await lookupCnpj("04252011000110");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][0]).toBe("https://brasilapi.com.br/api/cnpj/v1/04252011000110");
    expect(result).not.toHaveProperty("qsa");
  });
  it("informa indisponibilidade e permite preenchimento manual", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 429 }));
    await expect(lookupCnpj("11222333000181")).rejects.toThrow("preencha manualmente");
  });
});

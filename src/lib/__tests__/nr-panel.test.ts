import { describe, expect, it } from "vitest";
import { expiryBand, isPanelType, validThrough, type PanelTypeInput } from "../nr-panel";

const type = (over: Partial<PanelTypeInput>): PanelTypeInput => ({
  code: "NR35", category: "sst_nr", is_active: true, validity_mode: "fixed_duration",
  validity_value: 2, validity_unit: "year", default_validity_days: null, ...over,
});

describe("quem entra no Painel de NRs", () => {
  it("entra o tipo com validade padrão acima de seis meses", () => {
    expect(isPanelType(type({}))).toBe(true);
    expect(isPanelType(type({ code: "toxicologico", category: "sst_aso" }))).toBe(true);
    expect(isPanelType(type({ code: "empilhadeira", category: "training", validity_value: 1 }))).toBe(true);
  });
  it("o ASO de 90 dias fica fora", () => {
    expect(isPanelType(type({ code: "aso", category: "sst_aso", validity_value: 90, validity_unit: "day" }))).toBe(false);
    expect(isPanelType(type({ code: "aso", category: "sst_aso", validity_mode: null, validity_value: null, default_validity_days: 90 }))).toBe(false);
  });
  it("exatamente seis meses não entra; tipo inativo ou de outra categoria também não", () => {
    expect(isPanelType(type({ validity_value: 6, validity_unit: "month" }))).toBe(false);
    expect(isPanelType(type({ is_active: false }))).toBe(false);
    expect(isPanelType(type({ category: "personal" }))).toBe(false);
  });
  it("Integração do Cliente e Treinamento Interno ficam fora mesmo com um ano", () => {
    expect(isPanelType(type({ code: "integracao", category: "training", validity_value: 1 }))).toBe(false);
    expect(isPanelType(type({ code: "treinamento_int", category: "training", validity_mode: null, validity_value: null, default_validity_days: 365 }))).toBe(false);
  });
});

describe("faixa de vencimento do certificado", () => {
  const today = "2026-12-15";
  it("teste de aceite: certificado que vence em 45 dias aparece em 31 a 60 dias", () => {
    expect(expiryBand("2027-01-29", false, today)).toBe("d60");
  });
  it("as faixas não se sobrepõem nos limites", () => {
    expect(expiryBand("2026-12-14", false, today)).toBe("expired");
    expect(expiryBand("2026-12-15", false, today)).toBe("d30");
    expect(expiryBand("2027-01-14", false, today)).toBe("d30");
    expect(expiryBand("2027-01-15", false, today)).toBe("d60");
    expect(expiryBand("2027-02-13", false, today)).toBe("d60");
    expect(expiryBand("2027-02-14", false, today)).toBe("d90");
    expect(expiryBand("2027-03-15", false, today)).toBe("d90");
    expect(expiryBand("2027-03-16", false, today)).toBe("d180");
    expect(expiryBand("2027-06-13", false, today)).toBe("d180");
    expect(expiryBand("2027-06-14", false, today)).toBe("over180");
  });
  it("sem data exigida é validade não informada; tipo sem vencimento não é pendência", () => {
    expect(expiryBand(null, false, today)).toBe("unknown");
    expect(expiryBand(null, true, today)).toBe("no_expiry");
  });
});

describe("válido até o fim do período", () => {
  const ok = { noExpiry: false, docState: "approved" as const };
  it("vence em 20/03 atende evento que termina em 20/03; 19/03 não atende", () => {
    expect(validThrough({ ...ok, expiresAt: "2027-03-20" }, "2027-03-20")).toBe(true);
    expect(validThrough({ ...ok, expiresAt: "2027-03-19" }, "2027-03-20")).toBe(false);
  });
  it("só documento aprovado atende; sem vencimento sempre atende; sem data fica fora", () => {
    expect(validThrough({ expiresAt: "2028-01-01", noExpiry: false, docState: "pending" }, "2027-03-20")).toBe(false);
    expect(validThrough({ expiresAt: null, noExpiry: true, docState: "approved" }, "2027-03-20")).toBe(true);
    expect(validThrough({ ...ok, expiresAt: null }, "2027-03-20")).toBe(false);
  });
});

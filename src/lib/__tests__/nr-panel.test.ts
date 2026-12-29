import { describe, expect, it } from "vitest";
import { allocationStatus, summarizeSstEvidence, selectNrWorkers, linkPendencies, panelSummary, certificateEvidence, expiryBand, isPanelType, validThrough, normalizeExpiryBand, countBands, filterPanelRows, type NrPanelRow, type PanelTypeInput } from "../nr-panel";

const type = (over: Partial<PanelTypeInput>): PanelTypeInput => ({
  code: "NR35", category: "sst_nr", is_active: true, validity_mode: "fixed_duration",
  validity_value: 2, validity_unit: "year", default_validity_days: null, ...over,
});

describe("quem entra no Painel de SST", () => {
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
  it("teste de aceite: certificado que vence em 45 dias aparece em até 60 dias", () => {
    expect(expiryBand("2027-01-29", false, today)).toBe("d60");
  });
  it("as faixas não se sobrepõem nos limites", () => {
    expect(expiryBand("2026-12-14", false, today)).toBe("expired");
    expect(expiryBand("2026-12-15", false, today)).toBe("d60");
    expect(expiryBand("2027-01-14", false, today)).toBe("d60");
    expect(expiryBand("2027-01-15", false, today)).toBe("d60");
    expect(expiryBand("2027-02-13", false, today)).toBe("d60");
    expect(expiryBand("2027-02-14", false, today)).toBe("over60");
    expect(expiryBand("2027-03-15", false, today)).toBe("over60");
    expect(expiryBand("2027-03-16", false, today)).toBe("over60");
    expect(expiryBand("2027-06-13", false, today)).toBe("over60");
    expect(expiryBand("2027-06-14", false, today)).toBe("over60");
  });
  it("sem data exigida é validade não informada; tipo sem vencimento não é pendência", () => {
    expect(expiryBand(null, false, today)).toBe("unknown");
    expect(expiryBand(null, true, today)).toBe("no_expiry");
  });
});

describe("válido até o fim do período", () => {
  const ok = { documentPath: "nr.pdf", noExpiry: false, docState: "approved" as const };
  it("vence em 20/03 atende evento que termina em 20/03; 19/03 não atende", () => {
    expect(validThrough({ ...ok, expiresAt: "2027-03-20" }, "2027-03-20")).toBe(true);
    expect(validThrough({ ...ok, expiresAt: "2027-03-19" }, "2027-03-20")).toBe(false);
  });
  it("só documento aprovado atende; sem vencimento sempre atende; sem data fica fora", () => {
    expect(validThrough({ documentPath: "nr.pdf", expiresAt: "2028-01-01", noExpiry: false, docState: "pending" }, "2027-03-20")).toBe(false);
    expect(validThrough({ documentPath: "nr.pdf", expiresAt: null, noExpiry: true, docState: "approved" }, "2027-03-20")).toBe(true);
    expect(validThrough({ ...ok, expiresAt: null }, "2027-03-20")).toBe(false);
  });
});

describe("seleção das três faixas", () => {
  const row = (band: NrPanelRow["band"]): NrPanelRow => ({ key: band, workerId: band, workerName: "Ana", nickname: null, cpf: null, typeId: "nr35", typeCode: "NR35", typeName: "NR35", category: "sst_nr", issuedAt: null, expiresAt: null, noExpiry: false, docState: "approved", band, daysLeft: null });
  it("conta e filtra vencidos, até 60 dias e acima de 60 sem misturar datas ausentes", () => {
    const rows = [row("expired"), row("d60"), row("d60"), row("over60"), row("unknown"), row("no_expiry")];
    expect(countBands(rows)).toEqual({ expired: 1, d60: 2, over60: 1, unknown: 1, no_expiry: 1, no_document: 0 });
    expect(filterPanelRows(rows, { band: "d60" })).toHaveLength(2);
    expect(filterPanelRows(rows, { band: "over60" }).map(r => r.band)).toEqual(["over60"]);
  });
  it("atalhos antigos passam para sua nova faixa", () => {
    expect(normalizeExpiryBand("d30")).toBe("d60");
    for (const old of ["d90", "d180", "over180"]) expect(normalizeExpiryBand(old)).toBe("over60");
    expect(normalizeExpiryBand("invalida")).toBe("");
  });
});

describe("validade exige comprovante", () => {
 it("sem arquivo não tem faixa de vencimento, mesmo com data futura", () => {
   expect(certificateEvidence(null, "2028-01-01", false, "2026-12-18")).toEqual({ documentPath: null, band: "no_document", daysLeft: null });
   expect(certificateEvidence("  ", null, true, "2026-12-18").band).toBe("no_document");
   expect(validThrough({ documentPath: null, expiresAt: "2028-01-01", noExpiry: false, docState: "approved" }, "2027-01-01")).toBe(false);
 });
 it("arquivo mais validade permite conferir o prazo", () => {
   expect(certificateEvidence("nr.pdf", "2028-01-01", false, "2026-12-18").band).toBe("over60");
   expect(validThrough({ documentPath: "nr.pdf", expiresAt: "2028-01-01", noExpiry: false, docState: "approved" }, "2027-01-01")).toBe(true);
   expect(certificateEvidence("nr.pdf", null, false, "2026-12-18").band).toBe("unknown");
 });
});

describe("todos os trabalhadores e presença de NR", () => {
 const workers = [{ id: "a", full_name: "Ana", nickname: null, cpf: null }, { id: "b", full_name: "Bruno", nickname: "Bê", cpf: null }, { id: "c", full_name: "Carlos", nickname: null, cpf: null }];
 const row = (workerId: string, documentPath: string | null, category = "sst_nr"): NrPanelRow => ({ key: workerId, workerId, workerName: workerId, nickname: null, cpf: null, typeId: "nr", typeCode: "NR35", typeName: "NR35", category, issuedAt: null, expiresAt: "2028-01-01", noExpiry: false, docState: documentPath ? "approved" : "no_document", documentPath, band: documentPath ? "over60" : "no_document", daysLeft: null });
 it("todos inclui quem nunca cadastrou NR", () => expect(selectNrWorkers(workers, [row("a", "nr.pdf")], "all").map(w => w.id)).toEqual(["a", "b", "c"]));
 it("com documento exige arquivo de qualquer documento de SST; somente data não conta", () => expect(selectNrWorkers(workers, [row("a", "nr.pdf"), row("b", null), row("c", "exame.pdf", "sst_aso")], "with").map(w => w.id)).toEqual(["a", "c"]));
 it("sem NR inclui registros sem arquivo e pessoas sem registro", () => expect(selectNrWorkers(workers, [row("a", "nr.pdf"), row("b", null)], "without").map(w => w.id)).toEqual(["b", "c"]));
 it("busca combina com o filtro de presença", () => expect(selectNrWorkers(workers, [row("a", "nr.pdf")], "without", "be").map(w => w.id)).toEqual(["b"]));
});

describe("falta de documento só em vínculo ativo", () => {
 const workers = [{ id: "a", full_name: "Ana", nickname: null, cpf: null }, { id: "b", full_name: "Bruno", nickname: null, cpf: null }, { id: "c", full_name: "Carlos", nickname: null, cpf: null }];
 const row = (workerId: string, typeId: string, band: NrPanelRow["band"]): NrPanelRow => ({ key: workerId + typeId, workerId, workerName: workerId, nickname: null, cpf: null, typeId, typeCode: typeId, typeName: typeId, category: "sst_nr", issuedAt: null, expiresAt: null, noExpiry: false, docState: band === "no_document" ? "no_document" : "approved", documentPath: band === "no_document" ? null : "f.pdf", band, daysLeft: null });
 const alloc = (workerId: string, status: string, requiredTypeIds: string[]) => ({ workerId, status, linkName: "Evento", roleName: "Montador", requiredTypeIds });
 const rows = [row("a", "nr06", "over60"), row("a", "nr18", "expired"), row("b", "nr06", "no_document")];
 it("vínculo encerrado não gera pendência nem entra na visão por vínculo", () => {
  const p = linkPendencies([alloc("b", "completed", ["nr06", "nr18"]), alloc("c", "terminated", ["nr06"])], rows);
  expect(p.size).toBe(0);
 });
 it("participação encerrada, cancelada, suspensa ou em rascunho não conta, mesmo com o vínculo aberto", () => {
  for (const own of ["terminated", "cancelled", "suspended", "draft", "completed"]) {
   const p = linkPendencies([alloc("b", allocationStatus("active", own), ["nr06", "nr18"])], rows);
   expect(p.size).toBe(0);
   expect(panelSummary(workers, rows, [alloc("b", allocationStatus("active", own), ["nr06"])]).linkPending).toBe(0);
  }
  expect(allocationStatus("active", null)).toBe("active");
  expect(allocationStatus("completed", "active")).toBe("completed");
  expect(linkPendencies([alloc("b", allocationStatus("active", "active"), ["nr06"])], rows).get("b")?.pending).toEqual(["nr06"]);
 });
 it("vínculo ativo aponta só o que o cargo exige: vencido e sem comprovante pendem, não exigido não", () => {
  const p = linkPendencies([alloc("a", "active", ["nr06", "nr18"]), alloc("b", "active", ["nr06"])], rows);
  expect(p.get("a")).toEqual({ links: ["Evento · Montador"], required: ["nr06", "nr18"], pending: ["nr18"], missing: [] });
  expect(p.get("b")!.pending).toEqual(["nr06"]);
  expect(p.get("b")!.missing).toEqual([]);
 });
 it("exigido sem nenhum registro aparece como falta", () => {
  expect(linkPendencies([alloc("c", "active", ["nr35"])], rows).get("c")).toMatchObject({ pending: ["nr35"], missing: ["nr35"] });
 });
 it("resumo: fora de vínculo ativo só conta sem documento ou validade do cadastrado", () => {
  expect(panelSummary(workers, rows, [alloc("a", "active", ["nr06", "nr18"]), alloc("c", "completed", ["nr35"])]))
   .toEqual({ expired: 1, soon: 0, withoutDocument: 2, linkPending: 1 });
 });
 it("só vínculos ativos lista apenas quem está em vínculo aberto", () => {
  expect(selectNrWorkers(workers, rows, "links", "", new Set(["a"])).map(w => w.id)).toEqual(["a"]);
 });
});

it("resumo da ficha não aceita datas sem arquivo nem documentos não conferidos", () => {
 expect(summarizeSstEvidence([
  { document_url: null, document_status: "ok", expiration_status: "valid" },
  { document_url: null, document_status: "ok", expiration_status: "expired" },
  { document_url: "nr.pdf", document_status: "pending", expiration_status: "valid" },
  { document_url: "nr.pdf", document_status: "ok", expiration_status: "unknown" },
  { document_url: "nr.pdf", document_status: "ok", expiration_status: "valid" },
 ])).toEqual({ valid: 1, expired: 0, expiringSoon: 0, pendingDocs: 4 });
});

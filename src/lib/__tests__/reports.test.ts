import { describe, expect, it } from "vitest";
import {
  allocatedDays, buildReportTable, filterDocumentRows, latestFeeRows, filterLinkRows, filterWorkerRows, sanitizeFields,
  type DocumentReportRow, type LinkReportRow,
} from "../reports";
import { buildCsv } from "../table-export";

const link = (over: Partial<LinkReportRow>): LinkReportRow => ({
  id: "1", workerId: "w1", workDates: null, workerName: "Ana Souza", nickname: "Aninha", cpf: "01234567890", phone: null,
  groupId: "g1", groupName: "Montagem", eventId: "e1", eventName: "Réveillon", companyId: "c1", companyName: "Tokyo",
  role: "Carregador", contractType: "service", remunerationType: "cache", effectiveValue: 140, cacheValue: 140,
  start: "2026-12-28", end: "2027-01-02", status: "active", ...over,
});

describe("relatórios customizáveis", () => {
  it("nome, vínculo e CPF sai com exatamente essas três colunas, na ordem escolhida", () => {
    const t = buildReportTable("links", ["worker", "group", "cpf"], [link({})]);
    expect(t.headers).toEqual(["Nome", "Vínculo", "CPF"]);
    expect(t.rows).toEqual([["Ana Souza", "Montagem", "012.345.678-90"]]);
    expect(buildReportTable("links", ["cpf", "worker"], [link({})]).headers).toEqual(["CPF", "Nome"]);
  });
  it("o CPF mantém os zeros iniciais no arquivo", () => {
    const t = buildReportTable("workers", ["cpf"], [{ cpf: "00123456789", linked: false }]);
    expect(buildCsv(t.headers, t.rows)).toContain("001.234.567-89");
  });
  it("ignora campos que não existem na base e repetições", () => {
    expect(sanitizeFields("links", ["cpf", "xyz", "cpf", "event"])).toEqual(["cpf", "event"]);
  });
  it("filtra vínculos por evento, situação e período", () => {
    const rows = [link({}), link({ id: "2", eventId: "e2", status: "completed", start: "2026-03-01", end: "2026-03-05" })];
    expect(filterLinkRows(rows, { eventId: "e2" }).map((r) => r.id)).toEqual(["2"]);
    expect(filterLinkRows(rows, { status: "active" }).map((r) => r.id)).toEqual(["1"]);
    expect(filterLinkRows(rows, { from: "2026-12-01", to: "2026-12-31" }).map((r) => r.id)).toEqual(["1"]);
  });
  it("filtra trabalhadores por situação e busca sem acento", () => {
    const rows = [
      { full_name: "João Érico", nickname: "Jota", cpf: "11122233344", city: "São Paulo", state: "SP", linked: true, created_at: "2026-05-01T10:00:00Z" },
      { full_name: "Maria Lima", nickname: null, cpf: "55566677788", city: "Rio", state: "RJ", linked: false, created_at: "2026-11-01T10:00:00Z" },
    ];
    expect(filterWorkerRows(rows, { situation: "available" }).map((r) => r.full_name)).toEqual(["Maria Lima"]);
    expect(filterWorkerRows(rows, { search: "erico" }).map((r) => r.full_name)).toEqual(["João Érico"]);
    expect(filterWorkerRows(rows, { city: "sao" }).length).toBe(1);
  });
});

describe("relatório de documentos", () => {
  const doc = (over: Partial<DocumentReportRow>): DocumentReportRow => ({
    id: "d1", workerName: "Ana Souza", nickname: "Aninha", cpf: "01234567890", typeKey: "t-aso", typeName: "ASO", category: "sst_aso",
    number: null, issueDate: "2026-10-01", expiryDate: "2026-12-30", status: "uploaded", hasFile: true, createdAt: "2026-10-01T12:00:00Z", ...over,
  });
  it("mostra documento, vencimento e situação em português", () => {
    const t = buildReportTable("documents", ["worker", "document", "expires", "status", "file"], [doc({})]);
    expect(t.rows).toEqual([["Ana Souza", "ASO", "30/12/2026", "Enviado", "Sim"]]);
  });
  it("filtra por tipo, situação e período de vencimento; sem data fica fora do período", () => {
    const rows = [doc({}), doc({ id: "d2", typeKey: "t-rg", typeName: "RG", expiryDate: null, status: "approved" })];
    expect(filterDocumentRows(rows, { typeKey: "t-rg" }).map((r) => r.id)).toEqual(["d2"]);
    expect(filterDocumentRows(rows, { status: "uploaded" }).map((r) => r.id)).toEqual(["d1"]);
    expect(filterDocumentRows(rows, { from: "2026-12-01", to: "2026-12-31" }).map((r) => r.id)).toEqual(["d1"]);
    expect(filterDocumentRows(rows, { to: "2026-12-29" })).toEqual([]);
  });
});

describe("últimos cachês", () => {
  const rows = [
    link({ id: "a", start: "2026-03-01", end: "2026-03-02", cacheValue: 120 }),
    link({ id: "b", start: "2026-09-01", end: "2026-09-02", cacheValue: 140 }),
    // CLT por hora, sem cachê: não é cachê, mesmo sendo o vínculo mais recente
    link({ id: "clt", start: "2026-12-01", end: "2026-12-05", remunerationType: "hourly", effectiveValue: 12.73, cacheValue: null }),
    link({ id: "c", workerId: "w2", workerName: "Bruno Lima", start: "2025-06-01", end: "2025-06-03", cacheValue: 200 }),
    link({ id: "e", workerId: "w3", workerName: "Caio", start: "2026-12-30", end: "2026-12-31", cacheValue: 300, status: "cancelled" }),
  ];
  it("pega o último cachê preenchido, pulando vínculos sem cachê e o valor de CLT", () => {
    const r = latestFeeRows(rows, { onlyLatest: true });
    expect(r.map((x) => [x.workerName, x.cacheValue])).toEqual([["Ana Souza", 140], ["Bruno Lima", 200]]);
  });
  it("conta quantos cachês a pessoa fez", () => {
    expect(latestFeeRows(rows, { onlyLatest: true })[0].feeCount).toBe(2);
  });
  it("todos os cachês saem do mais recente ao mais antigo, sem cancelados", () => {
    expect(latestFeeRows(rows, { onlyLatest: false }).map((r) => r.id)).toEqual(["b", "a", "c"]);
  });
  it("só quem trabalhou nos últimos 12 meses, contando qualquer tipo de vínculo", () => {
    const r = latestFeeRows(rows, { onlyLatest: true, workedSince: "2025-12-15" });
    expect(r.map((x) => [x.workerName, x.lastWorked])).toEqual([["Ana Souza", "2026-12-05"]]);
  });
});

describe("dias alocados no período", () => {
  it("vínculo contínuo conta os dias dentro do período escolhido", () => {
    const r = allocatedDays([link({ start: "2026-12-28", end: "2027-01-02" })], "2026-12-01", "2026-12-31");
    expect(r).toHaveLength(1);
    expect([r[0].days, r[0].firstDay, r[0].lastDay]).toEqual([4, "2026-12-28", "2026-12-31"]);
  });
  it("datas específicas contam só as datas marcadas", () => {
    const r = allocatedDays([link({ start: "2026-12-01", end: "2026-12-31", workDates: ["2026-12-05", "2026-12-06", "2026-12-20"] })], "2026-12-06", "2026-12-31");
    expect(r[0].days).toBe(2);
  });
  it("o mesmo dia em dois vínculos conta uma vez e os dois vínculos aparecem", () => {
    const r = allocatedDays([
      link({ id: "a", groupName: "Montagem", start: "2026-12-10", end: "2026-12-12" }),
      link({ id: "b", groupName: "Desmontagem", start: "2026-12-12", end: "2026-12-13" }),
    ], "2026-12-01", "2026-12-31");
    expect([r[0].days, r[0].groups]).toEqual([4, ["Desmontagem", "Montagem"]]);
  });
  it("cancelados, rascunhos e vínculos fora do período não contam", () => {
    expect(allocatedDays([
      link({ status: "cancelled", start: "2026-12-10", end: "2026-12-12" }),
      link({ id: "2", status: "draft", start: "2026-12-10", end: "2026-12-12" }),
      link({ id: "3", start: "2026-03-01", end: "2026-03-05" }),
    ], "2026-12-01", "2026-12-31")).toEqual([]);
  });
});

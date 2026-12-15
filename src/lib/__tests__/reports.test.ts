import { describe, expect, it } from "vitest";
import {
  actionLabel, buildReportTable, filterActionRows, filterDocumentRows, filterLinkRows, filterWorkerRows, sanitizeFields,
  type ActionReportRow, type DocumentReportRow, type LinkReportRow,
} from "../reports";
import { buildCsv } from "../table-export";

const link = (over: Partial<LinkReportRow>): LinkReportRow => ({
  id: "1", workerName: "Ana Souza", nickname: "Aninha", cpf: "01234567890", phone: null,
  groupId: "g1", groupName: "Montagem", eventId: "e1", eventName: "Réveillon", companyId: "c1", companyName: "Tokyo",
  role: "Carregador", contractType: "service", remunerationType: "daily", effectiveValue: 140,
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

describe("relatório de ações", () => {
  const act = (over: Partial<ActionReportRow>): ActionReportRow => ({
    id: "a1", createdAt: "2026-12-15T02:30:00Z", area: "worker_documents", action: "revision.renewal", userName: "Camila", workerName: "Ana Souza", ...over,
  });
  it("traduz a ação e a área, e usa o horário de Brasília", () => {
    const t = buildReportTable("actions", ["when", "user", "action", "area", "worker"], [act({})]);
    expect(t.rows[0].slice(1)).toEqual(["Camila", "Documento renovado", "Documentos do trabalhador", "Ana Souza"]);
    expect(t.rows[0][0]).toContain("14/12/2026");
    expect(actionLabel("UPDATE")).toBe("Alteração");
    expect(actionLabel("some_new.action")).toBe("Some new action");
  });
  it("o período considera o dia em Brasília", () => {
    const rows = [act({}), act({ id: "a2", createdAt: "2026-12-15T15:00:00Z", area: "workers" })];
    expect(filterActionRows(rows, { from: "2026-12-15" }).map((r) => r.id)).toEqual(["a2"]);
    expect(filterActionRows(rows, { to: "2026-12-14" }).map((r) => r.id)).toEqual(["a1"]);
    expect(filterActionRows(rows, { area: "workers" }).map((r) => r.id)).toEqual(["a2"]);
  });
});

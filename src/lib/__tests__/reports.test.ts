import { describe, expect, it } from "vitest";
import { buildReportTable, filterLinkRows, filterWorkerRows, sanitizeFields, type LinkReportRow } from "../reports";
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

import { describe, expect, it } from "vitest";
import { csvCell, csvRow } from "../safe-csv";

describe("CSV seguro", () => {
  it.each(["=HYPERLINK(\"x\")", "+SUM(1)", "-1+2", "@SUM(1)", " \t=1+2", "\tworker", "\rworker", "\nworker"])("neutraliza %j", value => {
    expect(csvCell(value).startsWith('"\'')).toBe(true);
  });
  it("preserva aspas, separadores e linhas em uma única célula", () => {
    expect(csvCell('Pessoa; "Teste"\nNR')).toBe('"Pessoa; ""Teste""\nNR"');
  });
  it("protege todos os campos e mantém campos vazios", () => {
    expect(csvRow(["=nome", "+NR", "@motivo", null])).toBe('"\'=nome";"\'+NR";"\'@motivo";""');
  });
});
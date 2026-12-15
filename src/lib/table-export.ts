// Exportação genérica de uma tabela já montada (cabeçalhos + células em texto).
// A tela decide registros, colunas e ordem; aqui só se grava o arquivo.
import { csvSafeCell } from "@/lib/csv-safe";

export type TableExportKind = "xlsx" | "csv" | "pdf";
export interface TableExportInput {
  title: string;
  fileBase: string;
  headers: string[];
  rows: string[][];
  subtitle?: string;
}

function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function buildCsv(headers: string[], rows: string[][]): string {
  const line = (cells: string[]) => cells.map((c) => csvSafeCell(c)).join(";");
  return "\uFEFF" + [line(headers), ...rows.map(line)].join("\n") + "\n";
}

export async function exportTable(kind: TableExportKind, t: TableExportInput): Promise<void> {
  const name = `${t.fileBase}_${stamp()}`;
  if (kind === "csv") {
    download(new Blob([buildCsv(t.headers, t.rows)], { type: "text/csv;charset=utf-8" }), `${name}.csv`);
    return;
  }
  if (kind === "xlsx") {
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(t.title.slice(0, 31));
    ws.columns = t.headers.map((h, i) => ({
      header: h, key: `c${i}`,
      width: Math.min(48, Math.max(12, h.length + 2, ...t.rows.slice(0, 200).map((r) => (r[i] ?? "").length + 2))),
      // Tudo como texto: CPF, CEP e telefone mantêm zeros à esquerda.
      style: { numFmt: "@" },
    }));
    ws.getRow(1).font = { bold: true };
    for (const r of t.rows) ws.addRow(r.map((c) => String(c ?? "")));
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: t.headers.length } };
    ws.views = [{ state: "frozen", ySplit: 1 }];
    const buf = await wb.xlsx.writeBuffer();
    download(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${name}.xlsx`);
    return;
  }
  const { default: jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ orientation: t.headers.length > 5 ? "landscape" : "portrait", unit: "mm", format: "a4" });
  doc.setFontSize(14);
  doc.text(t.title, 14, 15);
  doc.setFontSize(9);
  doc.setTextColor(110);
  doc.text(t.subtitle ?? `${t.rows.length} registro${t.rows.length === 1 ? "" : "s"}`, 14, 21);
  autoTable(doc, {
    startY: 26, head: [t.headers], body: t.rows,
    styles: { fontSize: 8, cellPadding: 1.6, overflow: "linebreak" },
    headStyles: { fillColor: [40, 48, 68], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [247, 247, 250] },
    margin: { left: 14, right: 14 },
  });
  doc.save(`${name}.pdf`);
}

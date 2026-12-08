/** Escapes a CSV cell and neutralizes spreadsheet formula injection (=, +, -, @, tab, CR). */
export function csvSafeCell(v: unknown, sep = ";"): string {
  if (v == null) return "";
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  if (s.includes('"') || s.includes(sep) || /[\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

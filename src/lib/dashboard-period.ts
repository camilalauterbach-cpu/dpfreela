// Period filter for the dashboard: a record counts when its date range
// overlaps the chosen period. Missing end date = still running.
export type Period = { from: string | null; to: string | null };

export function overlapsPeriod(start: string | null, end: string | null, p: Period): boolean {
  const s = start ?? end;
  const e = end;
  if (!p.from && !p.to) return true;
  if (!start && !end) return false;
  if (p.to && s && s > p.to) return false;
  if (p.from && e && e < p.from) return false;
  return true;
}

export function countByStatus<T extends { status: string }>(rows: T[]): Record<string, number> {
  return rows.reduce<Record<string, number>>((acc, r) => ((acc[r.status] = (acc[r.status] ?? 0) + 1), acc), {});
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
export function presetPeriod(preset: string, today = new Date()): Period {
  const y = today.getUTCFullYear(), m = today.getUTCMonth();
  if (preset === "mes") return { from: iso(new Date(Date.UTC(y, m, 1))), to: iso(new Date(Date.UTC(y, m + 1, 0))) };
  if (preset === "3meses") return { from: iso(new Date(Date.UTC(y, m - 2, 1))), to: iso(new Date(Date.UTC(y, m + 1, 0))) };
  if (preset === "ano") return { from: `${y}-01-01`, to: `${y}-12-31` };
  return { from: null, to: null };
}

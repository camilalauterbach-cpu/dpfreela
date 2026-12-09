export type ExpiryItem = { worker_id: string; full_name: string; nr_code: string; expires_at: string };
export const ALERT_WINDOW_DAYS = 30;

/** Vencidas (data < hoje) e a vencer em até 30 dias (hoje..hoje+30). */
export function classifyExpiries(rows: ExpiryItem[], today: string) {
  const limit = new Date(`${today}T00:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() + ALERT_WINDOW_DAYS);
  const lim = limit.toISOString().slice(0, 10);
  const sort = (a: ExpiryItem, b: ExpiryItem) => a.expires_at.localeCompare(b.expires_at);
  return {
    expired: rows.filter((r) => r.expires_at < today).sort(sort),
    expiring: rows.filter((r) => r.expires_at >= today && r.expires_at <= lim).sort(sort),
  };
}

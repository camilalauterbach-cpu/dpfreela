export interface CepAddress { street: string; neighborhood: string; city: string; state: string }

const cache = new Map<string, CepAddress | null>();

/** Free public CEP lookup (BrasilAPI). Returns null when the CEP is unknown or the service fails. */
export async function lookupCep(raw: string, fetcher: typeof fetch = fetch): Promise<CepAddress | null> {
  const cep = raw.replace(/\D/g, "");
  if (cep.length !== 8) return null;
  if (cache.has(cep)) return cache.get(cep) ?? null;
  try {
    const res = await fetcher(`https://brasilapi.com.br/api/cep/v1/${cep}`);
    if (!res.ok) { if (res.status === 404) cache.set(cep, null); return null; }
    const d = await res.json();
    const out = { street: d.street ?? "", neighborhood: d.neighborhood ?? "", city: d.city ?? "", state: (d.state ?? "").toUpperCase() };
    cache.set(cep, out);
    return out;
  } catch { return null; }
}

/** Fill only empty fields, never overwriting what the person typed. */
export function fillEmpty<T extends Record<string, any>>(current: T, found: Partial<Record<keyof T, string>>): T {
  const next = { ...current };
  for (const [k, v] of Object.entries(found)) if (v && !String(next[k] ?? "").trim()) (next as any)[k] = v;
  return next;
}

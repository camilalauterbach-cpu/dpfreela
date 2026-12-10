// Shared by the public form (src/lib/registration-rules.ts re-exports it) and edge functions.
export type PixType = "cpf" | "cnpj" | "phone" | "email" | "random";

/** Nome e sobrenome: ao menos duas palavras com 2+ letras. */
export function isFullName(v: string): boolean {
  return (v ?? "").trim().split(/\s+/).filter((w) => /\p{L}{2,}/u.test(w)).length >= 2;
}

const digits = (v: string) => (v ?? "").replace(/\D/g, "");

// Receita Federal: os 12 caracteres da base usam ASCII - 48; os DVs continuam numéricos.
export function normalizeCnpj(value: string): string {
  return (value ?? "").trim().replace(/[.\/\-\s]/g, "").toUpperCase();
}

export function isValidCpf(value: string): boolean {
  if (!/^[\d.\-\s]+$/.test(value)) return false;
  const c = digits(value);
  if (!/^\d{11}$/.test(c) || /^(\d)\1{10}$/.test(c)) return false;
  const digit = (n: number) => {
    const rest = Array.from(c.slice(0, n)).reduce((sum, v, i) => sum + Number(v) * (n + 1 - i), 0) * 10 % 11;
    return rest === 10 ? 0 : rest;
  };
  return digit(9) === Number(c[9]) && digit(10) === Number(c[10]);
}

export function isValidCnpj(value: string): boolean {
  const c = normalizeCnpj(value);
  if (!/^[A-Z\d]{12}\d{2}$/.test(c) || /^(\d)\1{13}$/.test(c)) return false;
  const digit = (n: number) => {
    const weights = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const rest = weights.reduce((sum, w, i) => sum + (c.charCodeAt(i) - 48) * w, 0) % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return digit(12) === Number(c[12]) && digit(13) === Number(c[13]);
}

/** Forma canônica da chave: com ou sem pontos/traços é a mesma chave. */
export function normalizePixKey(type: string, key: string): string {
  const k = (key ?? "").trim();
  if (type === "cpf") return digits(k);
  if (type === "cnpj") return normalizeCnpj(k);
  if (type === "phone") {
    const d = digits(k);
    return k.startsWith("+") ? `+${d}` : d.length === 10 || d.length === 11 ? `+55${d}` : `+${d}`;
  }
  if (type === "email") return k.toLowerCase();
  if (type === "random") {
    const compact = k.replace(/-/g, "").toLowerCase();
    return /^[0-9a-f]{32}$/.test(compact) ? compact.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5") : k.toLowerCase();
  }
  return k;
}

export function isValidPixKey(type: string, key: string): boolean {
  const k = normalizePixKey(type, key);
  switch (type) {
    case "cpf": return isValidCpf(key);
    case "cnpj": return isValidCnpj(key);
    case "phone": return /^\+?[\d()\s.\-]+$/.test(key.trim()) && /^\+[1-9]\d{9,14}$/.test(k)
      && (key.trim().startsWith("+") || /^\+55\d{10,11}$/.test(k));
    case "email": return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(k);
    case "random": return /^(?:[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(key.trim());
    default: return false;
  }
}

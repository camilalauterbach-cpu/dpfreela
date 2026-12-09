// Shared by the public form (src/lib/registration-rules.ts re-exports it) and edge functions.
export type PixType = "cpf" | "cnpj" | "phone" | "email" | "random";

/** Nome e sobrenome: ao menos duas palavras com 2+ letras. */
export function isFullName(v: string): boolean {
  return (v ?? "").trim().split(/\s+/).filter((w) => /\p{L}{2,}/u.test(w)).length >= 2;
}

const digits = (v: string) => (v ?? "").replace(/\D/g, "");

/** Forma canônica da chave: com ou sem pontos/traços é a mesma chave. */
export function normalizePixKey(type: string, key: string): string {
  const k = (key ?? "").trim();
  if (type === "cpf" || type === "cnpj" || type === "phone") return digits(k);
  if (type === "email") return k.toLowerCase();
  return k;
}

export function isValidPixKey(type: string, key: string): boolean {
  const k = normalizePixKey(type, key);
  switch (type) {
    case "cpf": return k.length === 11;
    case "cnpj": return k.length === 14;
    case "phone": return k.length >= 10 && k.length <= 13;
    case "email": return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(k);
    case "random": return /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i.test(k);
    default: return false;
  }
}

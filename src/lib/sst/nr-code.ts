/** "nr-6", "NR 06", "Nr06" → "NR06"; other codes are upper-cased and trimmed. */
export function canonicalNrCode(raw: string): string {
  const s = raw.trim().toUpperCase();
  const m = s.match(/^NR[\s\-_.]*0*(\d{1,3})$/);
  if (m) return `NR${m[1].padStart(2, "0")}`;
  return s.replace(/\s+/g, "_");
}

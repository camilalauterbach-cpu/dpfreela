import { z } from "zod";
import { validateCnpj } from "@/lib/registration-payment";

const text = z.string().max(500).nullable().optional();
const activity = z.object({ codigo: z.number().int().nonnegative(), descricao: z.string().max(500) });
export const companyRegistrySchema = z.object({
  cnpj: z.string().regex(/^\d{14}$/), razao_social: z.string().min(2).max(200),
  nome_fantasia: text, descricao_situacao_cadastral: z.string().max(100),
  situacao_cadastral: z.number().int(), data_situacao_cadastral: text,
  descricao_motivo_situacao_cadastral: text, data_inicio_atividade: text,
  natureza_juridica: text, porte: text, opcao_pelo_mei: z.boolean().nullable().optional(),
  opcao_pelo_simples: z.boolean().nullable().optional(),
  cnae_fiscal: z.number().int().nonnegative(), cnae_fiscal_descricao: z.string().max(500),
  cnaes_secundarios: z.array(activity).max(200),
  descricao_tipo_de_logradouro: text, logradouro: text, numero: text, complemento: text,
  bairro: text, municipio: text, uf: z.string().max(2).nullable().optional(), cep: text,
  ddd_telefone_1: text, ddd_telefone_2: text, email: text,
  capital_social: z.number().nullable().optional(),
  source: z.literal("BrasilAPI"), consulted_at: z.string().datetime(),
});
export type CompanyRegistry = z.infer<typeof companyRegistrySchema>;
export function registryForCnpj(value: unknown, cnpj: string): CompanyRegistry | null {
  const parsed = companyRegistrySchema.safeParse(value);
  return parsed.success && parsed.data.cnpj === cnpj.replace(/\D/g, "") ? parsed.data : null;
}
// Reuse a successful lookup for the current page session; no polling or AI calls.
const cache = new Map<string, CompanyRegistry>();
export async function lookupCnpj(value: string): Promise<CompanyRegistry> {
  const cnpj = value.replace(/\D/g, "");
  if (!validateCnpj(cnpj)) throw new Error("Informe um CNPJ válido antes de consultar.");
  const cached = cache.get(cnpj);
  if (cached) return cached;
  let response: Response;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    response = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`, { signal: controller.signal });
  } catch { throw new Error("A consulta está indisponível agora. Tente novamente ou preencha a razão social manualmente."); }
  finally { clearTimeout(timer); }
  if (!response.ok) throw new Error(response.status === 404 ? "CNPJ não encontrado na consulta pública. Confira o número." : "A consulta está indisponível agora. Tente novamente ou preencha manualmente.");
  const result = registryForCnpj({ ...await response.json(), source: "BrasilAPI", consulted_at: new Date().toISOString() }, cnpj);
  if (!result) throw new Error("A consulta retornou dados incompletos. Preencha manualmente e tente novamente depois.");
  cache.set(cnpj, result);
  return result;
}

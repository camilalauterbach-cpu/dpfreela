// Staff-only: compares a pending event pre-registration with existing worker
// records and asks the AI model to point out divergences and possible duplicates.
// Advisory only — never changes data.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { z } from "https://esm.sh/zod@3.23.8";
import { streamResponse, GatewayError } from "npm:@lovable.dev/ai-gateway@0.1.22";
import type {} from "../_shared/ai-gateway/models.d.ts";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { normalizePixKey } from "../_shared/registration-rules.ts";
const json = (b: unknown, status: number) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const Body = z.object({ submission_id: z.string().uuid(), worker_id: z.string().uuid().optional() });
const FIELDS = "id, full_name, social_name, cpf_normalized, birth_date, gender, race_color, marital_status, education_level, birth_city, birth_state, nationality, phone_main, email, address, neighborhood, city, state, zip_code, rg, rg_issuer, rg_state, mother_name, father_name";

const schema = {
  type: "object", additionalProperties: false,
  required: ["summary", "risk", "duplicates", "divergences", "recommendation"],
  properties: {
    summary: { type: "string" },
    risk: { type: "string", enum: ["baixo", "medio", "alto"] },
    duplicates: { type: "array", items: { type: "object", additionalProperties: false, required: ["worker_id", "name", "likelihood", "reasons"],
      properties: { worker_id: { type: "string" }, name: { type: "string" }, likelihood: { type: "string", enum: ["baixa", "media", "alta"] }, reasons: { type: "array", items: { type: "string" } } } } },
    divergences: { type: "array", items: { type: "object", additionalProperties: false, required: ["field", "form_value", "existing_value", "severity", "note"],
      properties: { field: { type: "string" }, form_value: { type: "string" }, existing_value: { type: "string" }, severity: { type: "string", enum: ["info", "atencao", "critica"] }, note: { type: "string" } } } },
    recommendation: { type: "string" },
  },
} as const;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: "unauthorized" }, 401);
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: u } = await admin.auth.getUser(jwt);
  if (!u?.user) return json({ error: "unauthorized" }, 401);
  const { data: ok } = await admin.rpc("has_any_role", { _user_id: u.user.id, _roles: ["admin", "manager", "operator"] });
  if (!ok) return json({ error: "forbidden" }, 403);

  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return json({ error: "invalid_input" }, 400);
  const { data: sub } = await admin.from("worker_registration_submissions").select("id, full_name, cpf_normalized, data, ai_review_count").eq("id", p.data.submission_id).maybeSingle();
  if (!sub) return json({ error: "not_found" }, 404);
  // One AI analysis per pre-registration: keeps credit spend at one call per record.
  if ((sub.ai_review_count ?? 0) >= 1) return json({ error: "already_reviewed" }, 409);
  const d = (sub.data ?? {}) as Record<string, string>;

  // Candidate existing records: chosen worker, same CPF, same name/mother/phone/email.
  const ids = new Map<string, Record<string, unknown>>();
  const add = (rows: Record<string, unknown>[] | null) => (rows ?? []).forEach((r) => ids.size < 8 && ids.set(String(r.id), r));
  const base = () => admin.from("workers").select(FIELDS).is("deleted_at", null).limit(4);
  if (p.data.worker_id) add((await base().eq("id", p.data.worker_id)).data);
  add((await base().eq("cpf_normalized", sub.cpf_normalized)).data);
  const parts = sub.full_name.trim().split(/\s+/);
  if (parts.length > 1) add((await base().ilike("full_name", `${parts[0]}%${parts[parts.length - 1]}%`)).data);
  if (d.phone_main) add((await base().eq("phone_main", d.phone_main)).data);
  if (d.email) add((await base().ilike("email", d.email)).data);
  if (d.mother_name && d.birth_date) add((await base().ilike("mother_name", d.mother_name).eq("birth_date", d.birth_date)).data);
  const existing = [...ids.values()];

  // Digits-only for numeric identifiers so formatting never looks like a divergence.
  const canon = (o: Record<string, unknown>) => {
    const out: Record<string, unknown> = { ...o };
    for (const k of ["cpf", "cpf_normalized", "cnpj", "phone_main", "phone_secondary", "zip_code"]) if (typeof out[k] === "string") out[k] = (out[k] as string).replace(/\D/g, "");
    if (typeof out.pix_key === "string") out.pix_key = normalizePixKey(String(out.pix_key_type ?? ""), out.pix_key as string);
    if (typeof out.pj_pix_key === "string") out.pj_pix_key = normalizePixKey(String(out.pj_pix_key_type ?? ""), out.pj_pix_key as string);
    return out;
  };
  const prompt = `Você revisa cadastros de trabalhadores para o DP (eSocial). Compare as respostas do pré-cadastro com os cadastros existentes.
Aponte: (1) possíveis duplicidades (mesma pessoa com CPF diferente, CPF igual com nome diferente, nomes com grafia parecida, mesma mãe+nascimento, mesmo telefone/e-mail); (2) divergências campo a campo com o cadastro mais provável (nome, nascimento, RG, mãe, endereço etc.), ignorando diferenças de acentuação/maiúsculas/formatação — CPF, CNPJ, telefone, CEP e chaves Pix são comparados só pelos dígitos (com ou sem pontos é o MESMO número, nunca aponte isso como divergência); (3) inconsistências internas do formulário (ex.: idade improvável, UF incoerente). Se não houver cadastros existentes, avalie só o formulário. Responda em português, de forma objetiva. Nunca invente dados.

PRÉ-CADASTRO:
${JSON.stringify(canon({ ...d, full_name: sub.full_name, cpf: sub.cpf_normalized }))}

CADASTROS EXISTENTES (${existing.length}):
${JSON.stringify(existing.map((r) => canon(r as Record<string, unknown>)))}`;

  try {
    const stream = await streamResponse({
      model: "openai/gpt-6-astra",
      input: [{ role: "user", content: prompt }],
      text: { format: { type: "json_schema", name: "registration_review", schema, strict: true } },
    });
    let text = "";
    for await (const ev of stream) {
      if (ev.type === "response.output_text.delta") text += ev.delta;
    }
    const result = JSON.parse(text);
    const stored = { candidates: existing.length, result };
    await admin.from("worker_registration_submissions")
      .update({ ai_review: stored, ai_review_count: (sub.ai_review_count ?? 0) + 1 })
      .eq("id", p.data.submission_id);
    return json({ ok: true, ...stored }, 200);
  } catch (e) {
    if (e instanceof GatewayError) {
      console.error("gateway", e.code, e.httpStatus);
      const status = e.httpStatus === 402 ? 402 : e.httpStatus === 429 ? 429 : 502;
      return json({ error: status === 402 ? "no_credits" : status === 429 ? "rate_limited" : "ai_failed" }, status);
    }
    console.error("unexpected", (e as Error).name);
    return json({ error: "server_error" }, 500);
  }
});

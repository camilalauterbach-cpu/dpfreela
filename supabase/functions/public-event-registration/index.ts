// Public (no login) event registration form. Only accepts submissions for
// events with the public form enabled; never returns personal data.
// Each submission is stored separately (never overwrites another one).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { z } from "https://esm.sh/zod@3.23.8";
import { baseCors, wrap, json } from "../_shared/invite-cors.ts";
import { isFullName, isValidPixKey, normalizePixKey } from "../_shared/registration-rules.ts";

const req_ = (min: number, max: number) => z.string().trim().min(min).max(max);
const opt = (max: number) => z.string().trim().max(max).optional().default("");
const UF = z.string().trim().length(2);
const text = z.string().max(500).nullable().optional();
const activity = z.object({ codigo: z.number().int().nonnegative(), descricao: z.string().max(500) });
const companyRegistrySchema = z.object({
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

const Data = z.object({
  email: z.string().trim().email().max(255),
  cpf: z.string().trim().max(20),
  full_name: req_(3, 150),
  social_name: opt(150),
  gender: z.enum(["Masculino", "Feminino"]),
  race_color: z.enum(["Branca", "Preta", "Parda", "Amarela", "Indígena", "Não informado"]),
  marital_status: z.enum(["Solteiro(a)", "Casado(a)", "Divorciado(a)", "Separado(a)", "Viúvo(a)", "União estável"]),
  education_level: req_(3, 80),
  birth_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  birth_city: req_(2, 120),
  birth_state: UF,
  nationality: req_(2, 60),
  residence_country: z.enum(["Brasil", "Exterior"]),
  zip_code: req_(8, 10),
  street_type: req_(2, 30),
  street: req_(2, 200),
  address_number: req_(1, 20),
  address_complement: req_(1, 80),
  neighborhood: req_(2, 120),
  city: req_(2, 120),
  state: UF,
  rg: req_(3, 20),
  rg_issuer: req_(2, 20),
  rg_state: UF,
  phone_main: req_(8, 20),
  mother_name: req_(3, 150),
  father_name: opt(150),
  father_absent: z.string().optional().default(""),
  intermittent_other: z.enum(["Sim", "Não"]),
  has_cnpj: z.enum(["Sim", "Não"]),
  cnpj: opt(18),
  company_name: opt(150),
  company_registry: companyRegistrySchema.nullable().optional(),
  pf_method_type: z.enum(["pix", "bank_account"]),
  pix_key_type: opt(20),
  pix_key: opt(120),
  pf_bank_name: opt(100),
  pf_bank_code: opt(10),
  pf_agency: opt(20),
  pf_account_number: opt(30),
  pf_account_type: opt(20),
  pj_method_type: opt(20),
  pj_pix_key_type: opt(20),
  pj_pix_key: opt(120),
  pj_bank_name: opt(100),
  pj_bank_code: opt(10),
  pj_agency: opt(20),
  pj_account_number: opt(30),
  pj_account_type: opt(20),
  nr_codes: z.array(z.string().regex(/^NR\d{2}$/)).max(30).default([]),
  nr_other: opt(120),
  nr_none: z.boolean().default(false),
}).superRefine((d, ctx) => {
  const need = (condition: boolean, path: string) => {
    if (!condition) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message: "required" });
  };
  if (d.pf_method_type === "pix") {
    need(["cpf", "phone", "email", "random"].includes(d.pix_key_type), "pix_key_type");
    need(d.pix_key.length >= 3, "pix_key");
  } else {
    need(d.pf_bank_name.length >= 2, "pf_bank_name");
    need(d.pf_agency.length >= 1, "pf_agency");
    need(d.pf_account_number.length >= 1, "pf_account_number");
    need(["checking", "savings"].includes(d.pf_account_type), "pf_account_type");
  }
  if (d.has_cnpj === "Sim") {
    need(d.company_name.length >= 2, "company_name");
    if (d.company_registry) need(d.company_registry.cnpj === d.cnpj.replace(/\D/g, ""), "company_registry");
    if (d.pj_method_type === "pix") {
      need(["cnpj", "cpf", "phone", "email", "random"].includes(d.pj_pix_key_type), "pj_pix_key_type");
      need(d.pj_pix_key.length >= 3, "pj_pix_key");
    } else if (d.pj_method_type === "bank_account") {
      need(d.pj_bank_name.length >= 2, "pj_bank_name");
      need(d.pj_agency.length >= 1, "pj_agency");
      need(d.pj_account_number.length >= 1, "pj_account_number");
      need(["checking", "savings"].includes(d.pj_account_type), "pj_account_type");
    } else ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["pj_method_type"], message: "required" });
  }
  need(d.nr_none || d.nr_codes.length > 0 || d.nr_other.length > 0, "nr_codes");
  need(!(d.nr_none && (d.nr_codes.length > 0 || d.nr_other.length > 0)), "nr_none");
});
const Info = z.object({ token: z.string().regex(/^[a-f0-9]{36}$/) });

const MAX = 10 * 1024 * 1024;
const MIMES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

function validCpf(c: string) {
  if (!/^\d{11}$/.test(c) || /^(\d)\1{10}$/.test(c)) return false;
  const calc = (n: number) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(c[9]) && calc(10) === Number(c[10]);
}

function validCnpj(c: string) {
  if (!/^\d{14}$/.test(c) || /^(\d)\1{13}$/.test(c)) return false;
  const digit = (length: number) => {
    const weights = length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = weights.reduce((total, weight, index) => total + Number(c[index]) * weight, 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return digit(12) === Number(c[12]) && digit(13) === Number(c[13]);
}

async function sha256(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  const cors = baseCors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return wrap(json({ ok: false, error: "method_not_allowed" }, 405), cors);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const findEvent = (token: string) => admin.from("events")
    .select("id, name, description, location, start_date, end_date, city, state")
    .eq("public_form_token", token).eq("public_form_enabled", true).is("deleted_at", null).maybeSingle();
  const listNrs = () => admin.from("document_types").select("code, name").eq("category", "sst_nr").eq("is_active", true).order("display_order").order("code");
  try {
    const isMultipart = (req.headers.get("content-type") ?? "").includes("multipart/form-data");
    if (!isMultipart) {
      const p = Info.safeParse(await req.json().catch(() => null));
      if (!p.success) return wrap(json({ ok: false, error: "invalid_input" }, 400), cors);
      const [{ data: ev }, { data: nrs }] = await Promise.all([findEvent(p.data.token), listNrs()]);
      if (!ev) return wrap(json({ ok: false, error: "form_unavailable" }, 404), cors);
      const { id: _id, ...pub } = ev;
      return wrap(json({ ok: true, event: pub, nrOptions: nrs ?? [] }, 200), cors);
    }

    const form = await req.formData();
    const tp = Info.safeParse({ token: form.get("token") });
    if (!tp.success) return wrap(json({ ok: false, error: "invalid_input" }, 400), cors);
    let raw: unknown = null;
    try { raw = JSON.parse(String(form.get("data") ?? "")); } catch { /* invalid */ }
    const parsed = Data.safeParse(raw);
    if (!parsed.success) return wrap(json({ ok: false, error: "invalid_input", fields: Object.keys(parsed.error.flatten().fieldErrors) }, 400), cors);
    const files: { code: string; file: File }[] = [];
    for (const [field, code] of [["rg_file", "rg"], ["photo_file", "photo"]] as const) {
      const f = form.get(field);
      if (!(f instanceof File) || f.size === 0) return wrap(json({ ok: false, error: "missing_file", field }, 400), cors);
      if (f.size > MAX) return wrap(json({ ok: false, error: "file_too_large", field }, 400), cors);
      if (!MIMES[f.type] || (code === "photo" && f.type === "application/pdf")) return wrap(json({ ok: false, error: "file_type", field }, 400), cors);
      files.push({ code, file: f });
    }
    const [{ data: ev }, { data: nrs }] = await Promise.all([findEvent(tp.data.token), listNrs()]);
    if (!ev) return wrap(json({ ok: false, error: "form_unavailable" }, 404), cors);
    const d = parsed.data;
    const cpf = d.cpf.replace(/\D/g, "");
    if (!validCpf(cpf)) return wrap(json({ ok: false, error: "invalid_cpf" }, 400), cors);
    const cnpj = d.cnpj.replace(/\D/g, "");
    if (d.has_cnpj === "Sim" && !validCnpj(cnpj)) return wrap(json({ ok: false, error: "invalid_cnpj" }, 400), cors);
    if (!isFullName(d.mother_name)) return wrap(json({ ok: false, error: "incomplete_mother_name" }, 400), cors);
    if (d.father_absent !== "true" && !isFullName(d.father_name)) return wrap(json({ ok: false, error: "incomplete_father_name" }, 400), cors);
    if (d.pf_method_type === "pix" && !isValidPixKey(d.pix_key_type, d.pix_key)) return wrap(json({ ok: false, error: "invalid_pix_key" }, 400), cors);
    if (d.has_cnpj === "Sim" && d.pj_method_type === "pix" && !isValidPixKey(d.pj_pix_key_type, d.pj_pix_key)) return wrap(json({ ok: false, error: "invalid_pj_pix_key" }, 400), cors);
    const allowedNrs = new Set((nrs ?? []).map((nr) => nr.code));
    if (d.nr_codes.some((code) => !allowedNrs.has(code))) return wrap(json({ ok: false, error: "invalid_nrs" }, 400), cors);

    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
    const ipHash = await sha256(`${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}:${ip}`);
    const payload = {
      ...d,
      cpf,
      cnpj: d.has_cnpj === "Sim" ? cnpj : "",
      company_registry: d.has_cnpj === "Sim" ? d.company_registry ?? null : null,
      nr_codes: [...new Set(d.nr_codes)],
      state: d.state.toUpperCase(),
      birth_state: d.birth_state.toUpperCase(),
      rg_state: d.rg_state.toUpperCase(),
      zip_code: d.zip_code.replace(/\D/g, ""),
      phone_main: d.phone_main.replace(/\D/g, ""),
      pix_key: d.pf_method_type === "pix" ? normalizePixKey(d.pix_key_type, d.pix_key) : d.pix_key,
      pj_pix_key: d.pj_method_type === "pix" ? normalizePixKey(d.pj_pix_key_type, d.pj_pix_key) : d.pj_pix_key,
    };
    const id = crypto.randomUUID();
    const { error } = await admin.from("worker_registration_submissions").insert({
      id, event_id: ev.id, full_name: d.full_name, cpf_normalized: cpf, data: payload,
      ip_hash: ipHash, user_agent: (req.headers.get("user-agent") ?? "").slice(0, 300),
    });
    if (error) { console.error("insert_failed", error.code); return wrap(json({ ok: false, error: "server_error" }, 500), cors); }

    const stored: Record<string, unknown>[] = [];
    for (const { code, file } of files) {
      const path = `submissions/${id}/${code}.${MIMES[file.type]}`;
      const up = await admin.storage.from("worker-documents").upload(path, file, { contentType: file.type, upsert: false });
      if (up.error) {
        console.error("upload_failed", code);
        await admin.storage.from("worker-documents").remove(stored.map((s) => String(s.path)));
        await admin.from("worker_registration_submissions").delete().eq("id", id);
        return wrap(json({ ok: false, error: "server_error" }, 500), cors);
      }
      stored.push({ code, path, name: file.name.slice(0, 150), size: file.size, mime: file.type });
    }
    await admin.from("worker_registration_submissions").update({ files: stored }).eq("id", id);
    return wrap(json({ ok: true }, 200), cors);
  } catch (e) {
    console.error("unexpected", (e as Error).name);
    return wrap(json({ ok: false, error: "server_error" }, 500), cors);
  }
});

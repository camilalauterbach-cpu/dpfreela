// Staff-only deterministic comparison of a pending event pre-registration with
// existing workers. Advisory only, no AI calls, no credit spend and no run limit.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { z } from "https://esm.sh/zod@3.23.8";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { buildRegistrationReview } from "../_shared/registration-review.ts";
import { normalizeCnpj } from "../_shared/registration-rules.ts";

const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const Body = z.object({ submission_id: z.string().uuid(), worker_id: z.string().uuid().optional() });
const FIELDS = "id, full_name, social_name, cpf_normalized, birth_date, gender, race_color, marital_status, education_level, birth_city, birth_state, nationality, phone_main, email, address, neighborhood, city, state, zip_code, rg, rg_issuer, rg_state, mother_name, father_name, cnpj, company_name";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: "unauthorized" }, 401);
  const serviceUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceUrl || !serviceKey) return json({ error: "server_error" }, 500);
  const admin = createClient(serviceUrl, serviceKey, { auth: { persistSession: false } });
  const { data: u } = await admin.auth.getUser(jwt);
  if (!u?.user) return json({ error: "unauthorized" }, 401);
  const { data: ok } = await admin.rpc("has_any_role", { _user_id: u.user.id, _roles: ["admin", "manager", "operator"] });
  if (!ok) return json({ error: "forbidden" }, 403);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "invalid_input" }, 400);
  const { data: sub } = await admin.from("worker_registration_submissions").select("id, full_name, cpf_normalized, data, ai_review_count").eq("id", parsed.data.submission_id).maybeSingle();
  if (!sub) return json({ error: "not_found" }, 404);
  const d = (sub.data ?? {}) as Record<string, string>;

  const ids = new Map<string, Record<string, unknown>>();
  const add = (rows: Record<string, unknown>[] | null) => (rows ?? []).forEach((row) => ids.size < 8 && ids.set(String(row.id), row));
  const base = () => admin.from("workers").select(FIELDS).is("deleted_at", null).limit(4);
  if (parsed.data.worker_id) add((await base().eq("id", parsed.data.worker_id)).data);
  add((await base().eq("cpf_normalized", sub.cpf_normalized)).data);
  const parts = sub.full_name.trim().split(/\s+/);
  if (parts.length > 1) add((await base().ilike("full_name", `${parts[0]}%${parts[parts.length - 1]}%`)).data);
  if (d.phone_main) add((await base().eq("phone_main", d.phone_main)).data);
  if (d.email) add((await base().ilike("email", d.email)).data);
  if (d.mother_name && d.birth_date) add((await base().ilike("mother_name", d.mother_name).eq("birth_date", d.birth_date)).data);
  if (d.cnpj) add((await base().eq("cnpj", normalizeCnpj(d.cnpj))).data);
  const existing = [...ids.values()];

  if (existing.length > 0) {
    const { data: payments, error } = await admin.from("worker_payment_methods")
      .select("worker_id, owner_type, method_type, pix_key_type, pix_key, bank_name, agency, account_number, account_type")
      .in("worker_id", existing.map((w) => String(w.id))).is("deleted_at", null);
    if (error) return json({ error: "server_error" }, 500);
    for (const worker of existing) worker.payment_methods = (payments ?? []).filter((p) => p.worker_id === worker.id);
  }

  try {
    const stored = buildRegistrationReview(sub, existing, parsed.data.worker_id);
    const { error } = await admin.from("worker_registration_submissions")
      .update({ ai_review: stored, ai_review_count: (sub.ai_review_count ?? 0) + 1 })
      .eq("id", parsed.data.submission_id);
    if (error) throw error;
    return json({ ok: true, ...stored }, 200);
  } catch (error) {
    console.error("automatic_review_failed", (error as Error).name);
    return json({ error: "server_error" }, 500);
  }
});

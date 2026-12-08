// Public (no login) event registration form. Only accepts submissions for
// events with the public form enabled; never returns personal data.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { z } from "https://esm.sh/zod@3.23.8";
import { baseCors, wrap, json } from "../_shared/invite-cors.ts";

const str = (max: number) => z.string().trim().max(max).optional().default("");
const Body = z.object({
  token: z.string().regex(/^[a-f0-9]{36}$/),
  action: z.enum(["info", "submit"]),
  data: z.object({
    full_name: z.string().trim().min(3).max(150),
    cpf: z.string().trim().max(20),
    birth_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")).default(""),
    phone_main: z.string().trim().min(8).max(20),
    email: z.string().trim().email().max(255).optional().or(z.literal("")).default(""),
    mother_name: str(150),
    zip_code: str(10),
    address: z.string().trim().min(3).max(250),
    neighborhood: str(120),
    city: z.string().trim().min(2).max(120),
    state: z.string().trim().length(2),
  }).optional(),
});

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

Deno.serve(async (req) => {
  const cors = baseCors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return wrap(json({ ok: false, error: "method_not_allowed" }, 405), cors);
  try {
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return wrap(json({ ok: false, error: "invalid_input" }, 400), cors);
    const { token, action, data } = parsed.data;
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: ev } = await admin.from("events")
      .select("id, name, start_date, end_date, city, state")
      .eq("public_form_token", token).eq("public_form_enabled", true).is("deleted_at", null).maybeSingle();
    if (!ev) return wrap(json({ ok: false, error: "form_unavailable" }, 404), cors);
    if (action === "info") {
      return wrap(json({ ok: true, event: { name: ev.name, start_date: ev.start_date, end_date: ev.end_date, city: ev.city, state: ev.state } }, 200), cors);
    }
    if (!data) return wrap(json({ ok: false, error: "invalid_input" }, 400), cors);
    const cpf = data.cpf.replace(/\D/g, "");
    if (!validCpf(cpf)) return wrap(json({ ok: false, error: "invalid_cpf" }, 400), cors);
    const { data: dup } = await admin.from("worker_registration_submissions")
      .select("id").eq("event_id", ev.id).eq("cpf_normalized", cpf).eq("status", "pending").maybeSingle();
    const payload = { ...data, cpf, state: data.state.toUpperCase(), zip_code: data.zip_code.replace(/\D/g, "") };
    if (dup) {
      await admin.from("worker_registration_submissions").update({ full_name: data.full_name, data: payload, created_at: new Date().toISOString() }).eq("id", dup.id);
    } else {
      const { error } = await admin.from("worker_registration_submissions").insert({
        event_id: ev.id, full_name: data.full_name, cpf_normalized: cpf, data: payload,
      });
      if (error) { console.error("insert_failed", error.code); return wrap(json({ ok: false, error: "server_error" }, 500), cors); }
    }
    return wrap(json({ ok: true }, 200), cors);
  } catch (e) {
    console.error("unexpected", (e as Error).name);
    return wrap(json({ ok: false, error: "server_error" }, 500), cors);
  }
});

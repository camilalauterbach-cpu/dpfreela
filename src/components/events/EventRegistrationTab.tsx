import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Copy, Check, X, Loader2 } from "lucide-react";
import { useState } from "react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { RegistrationReview } from "./RegistrationAiReview";
import { REG_FIELDS, optionLabel } from "@/lib/registration-form";
import { REGISTRATION_EXTRA_LABELS } from "@/lib/registration-payment";
import { eventFormPath } from "@/lib/event-form-link";
import { approvalError, COMPLEMENT_ONLY } from "@/lib/registration-approval";
import { normalizeCnpj } from "@/lib/registration-rules";
import { RegistrationCorrection } from "./RegistrationCorrection";

const PUBLIC_BASE = "https://dpfreela.com";
const STATUS: Record<string, string> = { pending: "Aguardando validação", approved: "Aprovado", rejected: "Recusado" };

export function EventRegistrationTab({ eventId, canManage }: { eventId: string; canManage: boolean }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);

  const ev = useQuery({
    queryKey: ["event-public-form", eventId],
    queryFn: async () => {
      const { data, error } = await supabase.from("events").select("name, public_form_enabled, public_form_token").eq("id", eventId).single();
      if (error) throw error;
      return data;
    },
  });
  const subs = useQuery({
    queryKey: ["event-registration-submissions", eventId],
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.from("worker_registration_submissions")
        .select("id, full_name, cpf_normalized, data, files, status, worker_id, created_at, ai_review_count, ai_review")
        .eq("event_id", eventId).order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const cpfs = Array.from(new Set((subs.data ?? []).filter((s: any) => s.status === "pending").map((s: any) => s.cpf_normalized)));
  const cnpjs = Array.from(new Set((subs.data ?? []).filter((s: any) => s.status === "pending" && s.data?.cnpj).map((s: any) => normalizeCnpj(String(s.data.cnpj))).filter((c) => c.length === 14)));
  const existing = useQuery({
    queryKey: ["event-registration-existing", eventId, cpfs.join(","), cnpjs.join(",")],
    enabled: cpfs.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("workers").select("full_name, cpf_normalized, cnpj, company_name, social_name, birth_date, mother_name, father_name, rg, address, city, state, phone_main, email").in("cpf_normalized", cpfs).is("deleted_at", null);
      if (error) throw error;
      const byCnpj = new Map<string, { full_name: string; cpf_normalized: string }>();
      if (cnpjs.length) {
        const r = await supabase.from("workers").select("full_name, cpf_normalized, cnpj").in("cnpj", cnpjs).is("deleted_at", null);
        if (r.error) throw r.error;
        (r.data ?? []).forEach((w: any) => byCnpj.set(w.cnpj, w));
      }
      return { byCpf: new Map((data ?? []).map((w) => [w.cpf_normalized, w])), byCnpj };
    },
  });
  const conflictsOf = (s: any) => {
    const worker = existing.data?.byCpf.get(s.cpf_normalized);
    const cpfName = worker?.full_name;
    const cnpj = s.data?.cnpj ? normalizeCnpj(String(s.data.cnpj)) : "";
    const cnpjOwner = cnpj ? existing.data?.byCnpj.get(cnpj) : undefined;
    const cnpjConflict = !!cnpj && (!!worker?.cnpj && normalizeCnpj(worker.cnpj) !== cnpj || !!cnpjOwner && cnpjOwner.cpf_normalized !== s.cpf_normalized);
    return { cpfName, worker, cnpjOwner, cnpjConflict, any: !!cpfName || !!cnpjOwner };
  };
  const [confirm, setConfirm] = useState<any>(null);

  const link = ev.data?.public_form_token ? `${PUBLIC_BASE}${eventFormPath(ev.data.name, ev.data.public_form_token)}` : null;

  const toggle = async (on: boolean) => {
    const { error } = await supabase.rpc("set_event_public_form", { p_event_id: eventId, p_enabled: on });
    if (error) toast({ title: "Não foi possível alterar", variant: "destructive" });
    qc.invalidateQueries({ queryKey: ["event-public-form", eventId] });
  };

  const review = async (id: string, decision: "approved" | "rejected", confirmed = false) => {
    setBusy(id);
    let result;
    try {
      result = await supabase.rpc("review_registration_submission", { p_id: id, p_decision: decision, ...(confirmed ? { p_notes: COMPLEMENT_ONLY } : {}) });
    } catch {
      setBusy(null);
      toast({ title: "Não foi possível salvar", description: approvalError({}), variant: "destructive" });
      return;
    }
    const { data, error } = result;
    setBusy(null);
    if (error) {
      toast({ title: "Não foi possível salvar", description: approvalError(error), variant: "destructive" });
      return;
    }
    toast({ title: decision === "approved" ? "Cadastro aprovado" : "Cadastro recusado" });
    qc.invalidateQueries({ queryKey: ["event-registration-submissions", eventId] });
    if (decision === "approved" && data) navigate(`/workers/${data}`);
  };

  const fmtCpf = (c: string) => c.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Formulário de cadastro</CardTitle>
          <CardDescription>Envie este link para as pessoas preencherem os próprios dados. Os cadastros chegam aqui para validação.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-2">
            <Switch id="pf" checked={!!ev.data?.public_form_enabled} disabled={!canManage} onCheckedChange={toggle} />
            <Label htmlFor="pf">{ev.data?.public_form_enabled ? "Formulário aberto" : "Formulário fechado"}</Label>
          </div>
          {ev.data?.public_form_enabled && link && (
            <div className="flex flex-col sm:flex-row gap-2">
              <code className="flex-1 truncate rounded bg-muted px-3 py-2 text-xs">{link}</code>
              <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(link); toast({ title: "Link copiado" }); }}>
                <Copy className="mr-1 h-3 w-3" /> Copiar link
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Cadastros recebidos</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {subs.isLoading && <Loader2 className="h-5 w-5 animate-spin" />}
          {subs.data?.length === 0 && <p className="text-sm text-muted-foreground">Nenhum cadastro recebido ainda.</p>}
          {subs.data?.map((s: any) => (
            <div key={s.id} data-submission-id={s.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border py-2 last:border-0">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium truncate">{s.full_name}</p>
                <p className="text-xs text-muted-foreground truncate">
                  CPF {fmtCpf(s.cpf_normalized)} · {s.data?.phone_main} · {[s.data?.street ?? s.data?.address, s.data?.city, s.data?.state].filter(Boolean).join(", ")}
                </p>
                {s.status === "pending" && conflictsOf(s).cnpjOwner && conflictsOf(s).cnpjOwner.cpf_normalized !== s.cpf_normalized && (
                  <p className="text-xs text-destructive">CNPJ já cadastrado para {conflictsOf(s).cnpjOwner.full_name}.</p>
                )}
                {s.status === "pending" && conflictsOf(s).cpfName && (
                  <p className="text-xs text-primary">CPF já cadastrado — ao aprovar, só os campos vazios do cadastro são preenchidos; nada é substituído.</p>
                )}
                <details className="mt-1 text-xs">
                  <summary className="cursor-pointer text-muted-foreground">Ver respostas</summary>
                  <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
                    {REG_FIELDS.filter((f) => s.data?.[f.key]).map((f) => (
                      <div key={f.key} className="min-w-0"><dt className="text-muted-foreground">{f.label}</dt><dd className="truncate">{optionLabel(f, String(s.data[f.key]))}</dd></div>
                    ))}
                    {Object.entries(REGISTRATION_EXTRA_LABELS).filter(([key]) => s.data?.[key]).map(([key, label]) => (
                      <div key={key} className="min-w-0"><dt className="text-muted-foreground">{label}</dt><dd className="truncate">{String(s.data[key])}</dd></div>
                    ))}
                    {s.data?.nr_codes?.length > 0 && <div className="sm:col-span-2"><dt className="text-muted-foreground">NRs válidas declaradas</dt><dd>{s.data.nr_codes.join(", ")}{s.data.nr_other ? ` · Outra: ${s.data.nr_other}` : ""}</dd></div>}
                    {s.data?.father_absent === "true" && <div><dt className="text-muted-foreground">Pai</dt><dd>Não consta no documento</dd></div>}
                    {s.data?.nr_none && <div className="sm:col-span-2"><dt className="text-muted-foreground">NRs válidas</dt><dd>Não possui no momento</dd></div>}
                    {(s.files ?? []).map((f: any) => (
                      <div key={f.path}><dt className="text-muted-foreground">{f.code === "photo" ? "Foto" : "RG/CNH"}</dt><dd className="truncate">{f.name}</dd></div>
                    ))}
                  </dl>
                </details>
              </div>
              <div className="flex items-center flex-wrap gap-2 sm:max-w-md">
                <Badge variant="outline">{STATUS[s.status] ?? s.status}</Badge>
                {s.status === "pending" && canManage && (
                  <>
                    <RegistrationReview submission={{ id: s.id, full_name: s.full_name, ai_review_count: s.ai_review_count, ai_review: s.ai_review }} />
                    <RegistrationCorrection submission={s} onSaved={() => { qc.invalidateQueries({ queryKey: ["event-registration-submissions", eventId] }); qc.invalidateQueries({ queryKey: ["event-registration-existing", eventId] }); }} />
                    <Button size="sm" onClick={() => (conflictsOf(s).any ? setConfirm(s) : review(s.id, "approved"))} disabled={busy === s.id}><Check className="mr-1 h-3 w-3" />Aprovar</Button>
                    <Button size="sm" variant="outline" onClick={() => review(s.id, "rejected")} disabled={busy === s.id}><X className="mr-1 h-3 w-3" />Recusar</Button>
                  </>
                )}
                {s.status === "approved" && s.worker_id && (
                  <Button size="sm" variant="ghost" onClick={() => navigate(`/workers/${s.worker_id}`)}>Ver cadastro</Button>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm && conflictsOf(confirm).cpfName ? "CPF já cadastrado" : "CNPJ já cadastrado"}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm && conflictsOf(confirm).cpfName && <>Este CPF já pertence a {conflictsOf(confirm).cpfName}. </>}
              {confirm && conflictsOf(confirm).cnpjOwner && conflictsOf(confirm).cnpjOwner.cpf_normalized !== confirm.cpf_normalized && <>O CNPJ já está no cadastro de {conflictsOf(confirm).cnpjOwner.full_name}. </>}
              Deseja utilizar somente as informações ainda não coletadas? Os dados já existentes não serão substituídos.
            </AlertDialogDescription>
            {confirm && conflictsOf(confirm).cnpjConflict && <p className="text-sm text-destructive">CNPJ divergente: a aprovação está bloqueada. Revise as respostas ou o cadastro principal; nenhum pagamento de outra empresa será vinculado.</p>}
            {confirm && conflictsOf(confirm).worker && <div className="max-h-[45vh] overflow-y-auto text-sm">
              <div className="grid grid-cols-2 gap-2 border-b border-border py-2 font-medium"><span>Cadastro existente</span><span>Pré-cadastro informado</span></div>
              {["full_name", "social_name", "birth_date", "mother_name", "father_name", "rg", "address", "city", "state", "phone_main", "email", "cnpj", "company_name"].map(key => {
                const worker = conflictsOf(confirm).worker;
                const previous = worker ? String(worker[key as keyof typeof worker] ?? "") : "";
                const incoming = key === "full_name" ? confirm.full_name : key === "address" ? confirm.data?.address || [confirm.data?.street_type, confirm.data?.street, confirm.data?.address_number].filter(Boolean).join(" ") : confirm.data?.[key];
                const label = key === "full_name" ? "Nome completo" : REG_FIELDS.find(f => f.key === key)?.label ?? REGISTRATION_EXTRA_LABELS[key] ?? key;
                return <div key={key} className="grid grid-cols-2 gap-2 border-b border-border py-2"><div className="min-w-0 break-words"><span className="block text-xs text-muted-foreground">{label}</span>{previous || "Não informado"}</div><div className="min-w-0 break-words"><span className="block text-xs text-muted-foreground">{label}</span>{String(incoming ?? "") || "Não informado"}</div></div>;
              })}
            </div>}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Não</AlertDialogCancel>
            <AlertDialogAction disabled={!!confirm && conflictsOf(confirm).cnpjConflict} onClick={() => { const s = confirm; setConfirm(null); review(s.id, "approved", true); }}>Sim, completar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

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
      const { data, error } = await supabase.from("events").select("public_form_enabled, public_form_token").eq("id", eventId).single();
      if (error) throw error;
      return data;
    },
  });
  const subs = useQuery({
    queryKey: ["event-registration-submissions", eventId],
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.from("worker_registration_submissions")
        .select("id, full_name, cpf_normalized, data, status, worker_id, created_at")
        .eq("event_id", eventId).order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const link = ev.data?.public_form_token ? `${PUBLIC_BASE}/cadastro/${ev.data.public_form_token}` : null;

  const toggle = async (on: boolean) => {
    const { error } = await supabase.rpc("set_event_public_form", { p_event_id: eventId, p_enabled: on });
    if (error) toast({ title: "Não foi possível alterar", variant: "destructive" });
    qc.invalidateQueries({ queryKey: ["event-public-form", eventId] });
  };

  const review = async (id: string, decision: "approved" | "rejected") => {
    setBusy(id);
    const { data, error } = await supabase.rpc("review_registration_submission", { p_id: id, p_decision: decision });
    setBusy(null);
    if (error) { toast({ title: "Não foi possível salvar", description: "Tente novamente.", variant: "destructive" }); return; }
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
            <div key={s.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border py-2 last:border-0">
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{s.full_name}</p>
                <p className="text-xs text-muted-foreground truncate">
                  CPF {fmtCpf(s.cpf_normalized)} · {s.data?.phone_main} · {[s.data?.address, s.data?.city, s.data?.state].filter(Boolean).join(", ")}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge variant="outline">{STATUS[s.status] ?? s.status}</Badge>
                {s.status === "pending" && canManage && (
                  <>
                    <Button size="sm" onClick={() => review(s.id, "approved")} disabled={busy === s.id}><Check className="mr-1 h-3 w-3" />Aprovar</Button>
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
    </div>
  );
}

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Loader2, ScanSearch } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { StoredRegistrationReview } from "../../../supabase/functions/_shared/registration-review";

type Submission = { id: string; full_name: string; ai_review_count?: number; ai_review?: StoredRegistrationReview | null };
const RISK: Record<string, string> = { baixo: "Risco baixo", medio: "Risco médio", alto: "Risco alto" };
const ERR: Record<string, string> = {
  forbidden: "Seu perfil não pode usar a análise.",
};

export function RegistrationReview({ submission }: { submission: Submission }) {
  const [open, setOpen] = useState(false);
  const [workerId, setWorkerId] = useState<string>("auto");
  const [loading, setLoading] = useState(false);
  const [res, setRes] = useState<StoredRegistrationReview | null>(submission.ai_review ?? null);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const workers = useQuery({
    queryKey: ["registration-review-worker-search", submission.full_name],
    enabled: open,
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      const first = submission.full_name.trim().split(/\s+/)[0] ?? "";
      const { data, error } = await supabase.from("workers").select("id, full_name, cpf").is("deleted_at", null).ilike("full_name", `${first}%`).order("full_name").limit(30);
      if (error) throw error;
      return data ?? [];
    },
  });

  const run = async () => {
    setLoading(true); setError(null);
    const { data, error } = await supabase.functions.invoke("registration-ai-review", {
      body: { submission_id: submission.id, ...(workerId !== "auto" ? { worker_id: workerId } : {}) },
    });
    setLoading(false);
    if (error || !data?.ok) {
      let code = data?.error;
      try { code = code ?? (await (error as any)?.context?.json())?.error; } catch { /* ignore */ }
      setError(ERR[code] ?? "Não foi possível analisar agora. Tente novamente.");
      return;
    }
    setRes({ candidates: data.candidates, result: data.result });
  };

  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}><ScanSearch className="mr-1 h-3 w-3" />{res ? "Ver análise" : "Analisar cadastro"}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Revisão antes de validar — {submission.full_name}</DialogTitle>
            <DialogDescription>Verificação automática de duplicidades e divergências, sem IA e sem consumo de créditos. Você pode repetir quantas vezes quiser; nada é alterado.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>Comparar com</Label>
            <Select value={workerId} onValueChange={setWorkerId}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">Buscar automaticamente (CPF, CNPJ, nome, telefone, e-mail, mãe)</SelectItem>
                {(workers.data ?? []).map((w) => <SelectItem key={w.id} value={w.id}>{w.full_name} · {w.cpf}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={run} disabled={loading}>{loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ScanSearch className="mr-2 h-4 w-4" />}{loading ? "Analisando…" : res ? "Analisar novamente" : "Analisar agora"}</Button>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {res && (
            <div className="space-y-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={res.result.risk === "alto" ? "destructive" : res.result.risk === "medio" ? "default" : "secondary"}>{RISK[res.result.risk]}</Badge>
                <span className="text-muted-foreground">{res.candidates} cadastro(s) existente(s) comparado(s)</span>
                <span className="text-xs text-muted-foreground">análise automática gratuita</span>
              </div>
              <p>{res.result.summary}</p>
              <section className="space-y-2">
                <h4 className="font-semibold">Possíveis duplicidades</h4>
                {res.result.duplicates.length === 0 ? <p className="text-muted-foreground">Nenhuma encontrada.</p> : res.result.duplicates.map((d) => (
                  <div key={d.worker_id + d.name} className="rounded border border-border p-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{d.name} <Badge variant="outline" className="ml-1">chance {d.likelihood}</Badge></span>
                      {/^[0-9a-f-]{36}$/.test(d.worker_id) && <Button size="sm" variant="ghost" onClick={() => navigate(`/workers/${d.worker_id}`)}>Abrir</Button>}
                    </div>
                    <ul className="list-disc pl-5 text-muted-foreground">{d.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
                  </div>
                ))}
              </section>
              <section className="space-y-2">
                <h4 className="font-semibold">Divergências</h4>
                {res.result.divergences.length === 0 ? <p className="text-muted-foreground">Nenhuma encontrada.</p> : (
                  <div className="space-y-2">{res.result.divergences.map((d, i) => (
                    <div key={i} className="rounded border border-border p-2">
                      <div className="flex items-center gap-2"><span className="font-medium">{d.field}</span><Badge variant={d.severity === "critica" ? "destructive" : "outline"}>{d.severity === "critica" ? "crítica" : d.severity === "atencao" ? "atenção" : "info"}</Badge></div>
                      <p className="text-xs text-muted-foreground">Formulário: {d.form_value || "—"} · Cadastro: {d.existing_value || "—"}</p>
                      <p className="text-xs">{d.note}</p>
                    </div>
                  ))}</div>
                )}
              </section>
              <p className="rounded bg-muted p-2"><span className="font-semibold">Recomendação: </span>{res.result.recommendation}</p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

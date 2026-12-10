import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Pencil, Loader2 } from "lucide-react";
import { REGISTRATION_EXTRA_LABELS } from "@/lib/registration-payment";
import { approvalError } from "@/lib/registration-approval";

const labels = { ...REGISTRATION_EXTRA_LABELS, pix_key_type: "Tipo da chave Pix PF", pix_key: "Chave Pix PF" };
const choices: Record<string, string[]> = {
  has_cnpj: ["Sim", "Não"], pf_method_type: ["pix", "bank_account"], pj_method_type: ["pix", "bank_account"],
  pix_key_type: ["cpf", "phone", "email", "random"], pj_pix_key_type: ["cnpj", "cpf", "phone", "email", "random"],
  pf_account_type: ["checking", "savings"], pj_account_type: ["checking", "savings"],
};
const optionNames: Record<string, string> = { pix: "Pix", bank_account: "Conta bancária", cpf: "CPF", cnpj: "CNPJ", phone: "Telefone", email: "E-mail", random: "Aleatória", checking: "Corrente", savings: "Poupança" };

export function RegistrationCorrection({ submission, onSaved }: { submission: { id: string; data: Record<string, unknown> }; onSaved: () => void }) {
  const { hasAnyRole } = useAuth();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!hasAnyRole(["admin", "manager"])) return null;
  const save = async () => {
    if (reason.trim().length < 5) { setError("Informe uma justificativa para a correção."); return; }
    const changes = Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== String(submission.data?.[key] ?? "")));
    if (!Object.keys(changes).length) { setError("Nenhuma resposta foi alterada."); return; }
    setBusy(true); setError(null);
    // Draft RPC intentionally not added to generated Cloud types before authorized installation.
    const rpc = supabase.rpc.bind(supabase) as unknown as (name: "correct_registration_submission", args: { p_id: string; p_changes: Record<string, string>; p_reason: string }) => Promise<{ error: { message?: string; code?: string } | null }>;
    try {
      const result = await rpc("correct_registration_submission", { p_id: submission.id, p_changes: changes, p_reason: reason.trim() });
      if (result.error) { setError(approvalError(result.error)); return; }
      onSaved(); setOpen(false);
    } catch { setError(approvalError({})); } finally { setBusy(false); }
  };
  return <>
    <Button size="sm" variant="outline" onClick={() => { setValues(Object.fromEntries(Object.keys(labels).filter(k => k !== "nr_other").map(k => [k, String(submission.data?.[k] ?? "")]))); setReason(""); setError(null); setOpen(true); }}><Pencil className="mr-1 h-3 w-3" />Revisar dados</Button>
    <Dialog open={open} onOpenChange={value => !busy && setOpen(value)}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Revisão administrativa</DialogTitle><DialogDescription>As respostas anteriores ficam no histórico. Esta correção não altera a ficha nem os pagamentos existentes e não aprova a solicitação.</DialogDescription></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">{Object.keys(values).map(key => <div key={key} className="min-w-0 space-y-1">
          <Label htmlFor={`correction-${key}`}>{labels[key as keyof typeof labels] ?? key}</Label>
          {choices[key] ? <Select value={values[key] || undefined} onValueChange={value => setValues(v => ({ ...v, [key]: value }))}><SelectTrigger id={`correction-${key}`}><SelectValue placeholder="Escolher" /></SelectTrigger><SelectContent>{choices[key].map(value => <SelectItem key={value} value={value}>{optionNames[value] ?? value}</SelectItem>)}</SelectContent></Select>
            : <Input id={`correction-${key}`} maxLength={200} value={values[key]} onChange={e => setValues(v => ({ ...v, [key]: e.target.value }))} />}
          <p className="text-xs text-muted-foreground break-words">Anterior: {String(submission.data?.[key] ?? "") || "Não informado"}</p>
        </div>)}</div>
        <Label htmlFor="correction-reason">Justificativa</Label><Textarea id="correction-reason" maxLength={1000} value={reason} onChange={e => setReason(e.target.value)} />
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button onClick={save} disabled={busy}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Salvar revisão</Button>
      </DialogContent>
    </Dialog>
  </>;
}
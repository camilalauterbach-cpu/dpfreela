import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useMutationWithFeedback } from "@/hooks/useMutationWithFeedback";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2 } from "lucide-react";

interface Props {
  workerId: string;
  workerName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function linkPaymentNet(base: number, overtime: number, bonuses: number, deductions: number) {
  return base + overtime + bonuses - deductions;
}

export function WorkerLinkPaymentDialog({ workerId, workerName, open, onOpenChange }: Props) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [linkId, setLinkId] = useState("");
  const [referenceMonth, setReferenceMonth] = useState("");
  const [base, setBase] = useState("0");
  const [overtime, setOvertime] = useState("0");
  const [bonuses, setBonuses] = useState("0");
  const [deductions, setDeductions] = useState("0");
  const [notes, setNotes] = useState("");
  const [validation, setValidation] = useState("");

  const links = useQuery({
    queryKey: ["worker-links-for-payment", workerId],
    enabled: open && !!workerId,
    queryFn: async () => {
      const { data, error } = await supabase.from("employment_links")
        .select("id, link_name, job_role, event_id, events:event_id(name), job_roles:job_role_id(name)")
        .eq("worker_id", workerId).is("deleted_at", null).neq("status", "inactive").order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const selected = useMemo(() => links.data?.find((link: any) => link.id === linkId) as any, [links.data, linkId]);
  const net = linkPaymentNet(Number(base) || 0, Number(overtime) || 0, Number(bonuses) || 0, Number(deductions) || 0);

  const mutation = useMutationWithFeedback<string, unknown, void, unknown>({
    pendingMessage: "Lançando pagamento por vínculo…",
    successMessage: "Pagamento lançado em um lote rascunho.",
    errorTitle: "Não foi possível lançar o pagamento",
    mutationFn: async () => {
      if (!selected) throw new Error("Selecione um vínculo.");
      const linkLabel = selected.link_name || selected.job_roles?.name || selected.job_role || "Vínculo";
      const { data: batch, error: batchError } = await supabase.from("payroll_batches").insert({
        batch_name: `Pagamento — ${workerName} — ${linkLabel}`,
        event_id: selected.event_id || null,
        reference_month: referenceMonth || null,
        notes: notes.trim() || null,
      } as any).select("id").single();
      if (batchError) throw batchError;
      const batchId = (batch as any).id as string;
      const { error: itemError } = await supabase.from("payroll_batch_items").insert({
        batch_id: batchId,
        worker_id: workerId,
        employment_link_id: linkId,
        base_amount: Number(base) || 0,
        overtime_amount: Number(overtime) || 0,
        bonuses: Number(bonuses) || 0,
        deductions: Number(deductions) || 0,
        net_amount: net,
        notes: notes.trim() || null,
      } as any);
      if (itemError) {
        await supabase.from("payroll_batches").update({ deleted_at: new Date().toISOString() } as any).eq("id", batchId);
        throw itemError;
      }
      return batchId;
    },
    onSuccess: (batchId) => {
      queryClient.invalidateQueries({ queryKey: ["worker-payment-history", workerId] });
      queryClient.invalidateQueries({ queryKey: ["payroll-batches"] });
      onOpenChange(false);
      navigate(`/payroll/${batchId}`);
    },
  });

  const submit = () => {
    if (!linkId) { setValidation("Selecione o vínculo que receberá este pagamento."); return; }
    if (net < 0) { setValidation("O valor líquido não pode ser negativo."); return; }
    setValidation("");
    mutation.mutate(undefined);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Lançar pagamento por vínculo</DialogTitle>
          <DialogDescription>O lançamento entra em um lote rascunho. A aprovação e o comprovante continuam obrigatórios antes de marcar como pago.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Vínculo *</Label>
            <Select value={linkId} onValueChange={setLinkId}>
              <SelectTrigger><SelectValue placeholder={links.isLoading ? "Carregando vínculos…" : "Selecione"} /></SelectTrigger>
              <SelectContent>
                {(links.data ?? []).map((link: any) => (
                  <SelectItem key={link.id} value={link.id}>
                    {link.link_name || link.job_roles?.name || link.job_role || "Vínculo"}{link.events?.name ? ` — ${link.events.name}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!links.isLoading && links.data?.length === 0 && <p className="text-xs text-muted-foreground">Cadastre um vínculo antes de lançar o pagamento.</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="payment-reference">Mês de referência</Label>
            <Input id="payment-reference" type="month" value={referenceMonth} onChange={(e) => setReferenceMonth(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {([["Base", base, setBase], ["Extras", overtime, setOvertime], ["Bônus", bonuses, setBonuses], ["Descontos", deductions, setDeductions]] as const).map(([label, value, setter]) => (
              <div className="space-y-1.5" key={label}>
                <Label htmlFor={`payment-${label}`}>{label} (R$)</Label>
                <Input id={`payment-${label}`} type="number" min="0" step="0.01" value={value} onChange={(e) => setter(e.target.value)} />
              </div>
            ))}
          </div>
          <p className="text-sm font-medium">Líquido: {net.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p>
          <div className="space-y-1.5">
            <Label htmlFor="payment-notes">Observações</Label>
            <Textarea id="payment-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          {validation && <p className="text-sm text-destructive">{validation}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Cancelar</Button>
            <Button onClick={submit} disabled={mutation.isPending || !links.data?.length}>
              {mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Lançar no lote
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

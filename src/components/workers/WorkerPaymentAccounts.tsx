import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useWorkerPaymentMethods } from "@/hooks/useWorkers";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { CreditCard, Building2, Pencil } from "lucide-react";
import { BankDataForm } from "./BankDataForm";

interface Props {
  workerId: string;
  workerName: string;
  workerCpf: string;
  workerCnpj?: string;
  workerCompanyName?: string;
  canEdit: boolean;
}

/** PF and PJ payment data live in separate cards and forms; PJ appears only when the worker has a CNPJ. */
export function WorkerPaymentAccounts({ workerId, workerName, workerCpf, workerCnpj, workerCompanyName, canEdit }: Props) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<"pf" | "pj" | null>(null);
  const { data: methods } = useWorkerPaymentMethods(workerId);
  const { data: flags } = useQuery({
    queryKey: ["worker-payment-flags", workerId],
    queryFn: async () => {
      const { data, error } = await supabase.from("workers").select("has_cnpj, no_pj_account").eq("id", workerId).single();
      if (error) throw error;
      return data as { has_cnpj: boolean; no_pj_account: boolean };
    },
  });
  const hasCnpj = !!flags?.has_cnpj;
  const noPj = !!flags?.no_pj_account;

  const toggleNoPj = async (checked: boolean) => {
    const { error } = await supabase.from("workers").update({ no_pj_account: checked } as any).eq("id", workerId);
    if (error) { toast({ title: "Não foi possível salvar", description: "Tente novamente em instantes.", variant: "destructive" }); return; }
    qc.invalidateQueries({ queryKey: ["worker-payment-flags", workerId] });
  };

  const list = (owner: "pf" | "pj") => (methods ?? []).filter((m: any) => (m.owner_type === "pj" ? "pj" : "pf") === owner);

  const renderCard = (owner: "pf" | "pj") => {
    const items = list(owner);
    const disabledPj = owner === "pj" && noPj;
    return (
      <Card data-testid={`payment-${owner}`} className={`border-t-2 ${owner === "pf" ? "border-t-lavanda" : "border-t-pessego"}`}>
        <CardContent className="space-y-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {owner === "pf" ? <CreditCard className="h-4 w-4 text-muted-foreground" /> : <Building2 className="h-4 w-4 text-muted-foreground" />}
              <span className="text-sm font-medium">{owner === "pf" ? "Conta pessoa física (CPF)" : "Conta pessoa jurídica (CNPJ)"}</span>
            </div>
            {canEdit && !disabledPj && (
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setEditing(owner)}>
                <Pencil className="mr-1 h-3 w-3" />{items.length ? "Editar" : "Preencher"}
              </Button>
            )}
          </div>
          {owner === "pj" && (
            <div className="flex items-center gap-2">
              <Checkbox id="no-pj-account-detail" checked={noPj} disabled={!canEdit} onCheckedChange={(v) => toggleNoPj(v === true)} />
              <Label htmlFor="no-pj-account-detail" className="text-xs">Não possui conta PJ (ex.: MEI que recebe na conta pessoa física)</Label>
            </div>
          )}
          {disabledPj ? (
            <p className="text-xs text-muted-foreground">Tem CNPJ, mas recebe na conta pessoa física.</p>
          ) : items.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nenhum Pix ou conta cadastrado.</p>
          ) : items.map((m: any) => (
            <div key={m.id} className="flex flex-wrap items-center gap-2 border-t border-border pt-2 text-sm">
              <Badge variant="outline">{m.method_type === "pix" ? "Pix" : "Conta bancária"}</Badge>
              <span className="break-all">{m.method_type === "pix" ? m.pix_key : `${m.bank_name ?? ""} · Ag. ${m.agency ?? ""} · Conta ${m.account_number ?? ""}`}</span>
              {m.is_preferred && <Badge className="text-[10px]">Preferencial</Badge>}
            </div>
          ))}
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {renderCard("pf")}
      {hasCnpj && renderCard("pj")}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing === "pj" ? "Conta pessoa jurídica" : "Conta pessoa física"}</DialogTitle></DialogHeader>
          {editing && (
            <BankDataForm key={editing} owner={editing} workerId={workerId} workerName={workerName} workerCpf={workerCpf}
              workerCnpj={workerCnpj} workerCompanyName={workerCompanyName} onSuccess={() => setEditing(null)} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

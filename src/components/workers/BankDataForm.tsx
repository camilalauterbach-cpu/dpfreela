import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useMutationWithFeedback } from "@/hooks/useMutationWithFeedback";
import { useUnsavedFormGuard } from "@/hooks/useUnsavedFormGuard";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkerPaymentMethods } from "@/hooks/useWorkers";
import { generateBankReceipt } from "@/lib/generate-bank-receipt";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, ChevronDown, AlertCircle } from "lucide-react";
import { formatCpf } from "@/lib/validators";
import {
  BANK_DOCUMENT_TYPE_ID,
  buildPayload,
  collectMissing as collectMissingPure,
  invalidateWorkerAfterBankSave,
  saveBankDataFlow,
  type Modality,
  type PixKeyType,
} from "@/lib/bank-form-logic";

interface Props {
  workerId: string;
  workerName: string;
  workerCpf: string;
  workerCnpj?: string;
  workerCompanyName?: string;
  onSuccess: () => void;
}

export function BankDataForm({ workerId, workerName, workerCpf, workerCnpj = "", workerCompanyName = "", onSuccess }: Props) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: methods, isLoading: loadingMethods } = useWorkerPaymentMethods(workerId);
  const [selectedMethodId, setSelectedMethodId] = useState("new");
  const [initialized, setInitialized] = useState(false);
  const [ownerType, setOwnerType] = useState<"pf" | "pj">("pf");
  const [modality, setModality] = useState<Modality>("pix");
  const [pixKeyType, setPixKeyType] = useState<PixKeyType>("cpf");
  const [pixKey, setPixKey] = useState("");
  const [bankName, setBankName] = useState("");
  const [agency, setAgency] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountType, setAccountType] = useState<"checking" | "savings">("checking");
  const [isSelfHolder, setIsSelfHolder] = useState(true);
  const [holderName, setHolderName] = useState(workerName);
  const [holderCpf, setHolderCpf] = useState(workerCpf);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);

  const loadMethod = (method: any | null) => {
    setOwnerType(method?.owner_type === "pj" ? "pj" : "pf");
    setModality(method?.method_type === "bank_account" ? "bank_account" : "pix");
    setPixKeyType((method?.pix_key_type as PixKeyType) || (method?.owner_type === "pj" ? "cnpj" : "cpf"));
    setPixKey(method?.pix_key || "");
    setBankName(method?.bank_name || "");
    setAgency(method?.agency || "");
    setAccountNumber(method?.account_number || "");
    setAccountType(method?.account_type === "savings" ? "savings" : "checking");
    setHolderName(method?.holder_name || (method?.owner_type === "pj" ? workerCompanyName : workerName));
    setHolderCpf(method?.holder_document || method?.holder_cpf || (method?.owner_type === "pj" ? workerCnpj : workerCpf));
    setIsSelfHolder(true);
    setMissing([]);
  };

  useEffect(() => {
    if (!initialized && methods) {
      const first = methods.find((method: any) => method.is_preferred) ?? methods[0] ?? null;
      if (first) {
        setSelectedMethodId(first.id);
        loadMethod(first);
      }
      setInitialized(true);
    }
    // Initialization must run once, when the saved methods arrive.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [methods, initialized]);

  const selectedMethod = (methods ?? []).find((method: any) => method.id === selectedMethodId) as any;
  const isDirty = !!(pixKey.trim() || accountNumber.trim() || bankName.trim());
  useUnsavedFormGuard(isDirty, `bank-data-${workerId}`);

  const formState = () => ({
    modality, pixKeyType, pixKey, bankName, agency, accountNumber, accountType,
    isSelfHolder, holderName, holderCpf, workerName, workerCpf, workerId,
    ownerType, workerCnpj, workerCompanyName,
  });
  function collectMissing(): string[] {
    return collectMissingPure(formState());
  }

  const saveMutation = useMutationWithFeedback<void, unknown, void, unknown>({
    pendingMessage: "Salvando dados bancários…",
    successMessage: "Dados bancários salvos — comprovante gerado.",
    errorTitle: "Erro ao salvar dados bancários",
    mutationFn: async () => {
      const payload = buildPayload(formState());
      payload.is_preferred = !!selectedMethod?.is_preferred;
      const saved = await saveBankDataFlow(payload, {
        insertPaymentMethod: async (p) => {
          const { data, error } = await supabase.from("worker_payment_methods").insert(p as any).select("id").single();
          if (error) throw error;
          return { id: (data as any).id as string };
        },
        deletePaymentMethod: async (id) => {
          await supabase.from("worker_payment_methods").delete().eq("id", id);
        },
        generateReceiptBlob: (p) => generateBankReceipt({
          workerName,
          workerCpf: formatCpf(workerCpf) || workerCpf,
          bankName: p.bank_name || undefined,
          agency: p.agency || undefined,
          accountNumber: p.account_number || undefined,
          accountType: p.account_type || undefined,
          pixKeyType: p.pix_key_type || undefined,
          pixKey: p.pix_key || undefined,
          holderName: p.holder_name || undefined,
          holderCpf: p.holder_cpf ? (formatCpf(p.holder_cpf) || p.holder_cpf) : undefined,
          holderDocument: p.holder_document || undefined,
          ownerType: p.owner_type,
          isSelfHolder,
          generatedByUserName: user?.user_metadata?.full_name || user?.email || "Usuário do sistema",
        }),
        uploadReceipt: async (path, blob) => {
          const { error } = await supabase.storage.from("worker-documents").upload(path, blob, { contentType: "application/pdf", upsert: false });
          if (error) throw error;
        },
        removeStorageObject: async (path) => {
          await supabase.storage.from("worker-documents").remove([path]);
        },
        registerBankDocumentRevision: async (row) => {
          const { data, error } = await supabase.rpc("register_bank_document_revision" as any, {
            p_payload: {
              worker_id: row.worker_id,
              document_type_id: row.document_type_id,
              file_path: row.file_path,
              file_name: row.file_name,
              file_size: row.file_size,
              mime_type: row.mime_type,
              notes: row.notes ?? null,
            },
          } as any);
          if (error) throw error;
          const res = data as any;
          if (res && res.error) throw new Error(String(res.error));
        },
      });
      if (selectedMethod && saved.paymentMethodId !== selectedMethod.id) {
        const { error } = await supabase.from("worker_payment_methods")
          .update({ deleted_at: new Date().toISOString() } as any).eq("id", selectedMethod.id);
        if (error) throw error;
      }
    },
    onSuccess: async () => {
      await invalidateWorkerAfterBankSave(queryClient, workerId);
      onSuccess();
    },
  });

  const req = (label: string) => <>{label} <span className="text-destructive">*</span></>;

  return (
    <div className="space-y-4">
      <Alert><AlertDescription>Contratações CLT são pagas em conta PF do empregado. Prestação de serviço por CNPJ usa os dados PJ informados.</AlertDescription></Alert>

      <div className="space-y-1.5">
        <Label className="text-xs font-semibold">Conta salva</Label>
        <Select value={selectedMethodId} onValueChange={(id) => {
          setSelectedMethodId(id);
          loadMethod(id === "new" ? null : (methods ?? []).find((method: any) => method.id === id));
        }}>
          <SelectTrigger className="h-9" disabled={loadingMethods}><SelectValue placeholder={loadingMethods ? "Carregando dados salvos…" : "Selecione"} /></SelectTrigger>
          <SelectContent>
            {(methods ?? []).map((method: any) => <SelectItem key={method.id} value={method.id}>{method.owner_type === "pj" ? "PJ" : "PF"} · {method.method_type === "pix" ? `Pix ${method.pix_key}` : `${method.bank_name} · ${method.account_number}`}</SelectItem>)}
            <SelectItem value="new">Nova conta ou chave</SelectItem>
          </SelectContent>
        </Select>
        {selectedMethod && <p className="text-xs text-muted-foreground">Os dados salvos estão preenchidos abaixo. Salvar cria uma nova versão e arquiva a anterior.</p>}
      </div>

      <div className="space-y-2">
        <Label className="text-xs font-semibold">Titularidade desta forma de recebimento</Label>
        <RadioGroup value={ownerType} onValueChange={(v) => { const owner = v as "pf" | "pj"; setOwnerType(owner); setIsSelfHolder(true); setPixKeyType(owner === "pj" ? "cnpj" : "cpf"); setMissing([]); }} className="flex gap-4">
          <div className="flex items-center gap-2"><RadioGroupItem value="pf" id="owner-pf" /><Label htmlFor="owner-pf" className="text-sm cursor-pointer">Pessoa física</Label></div>
          <div className="flex items-center gap-2"><RadioGroupItem value="pj" id="owner-pj" /><Label htmlFor="owner-pj" className="text-sm cursor-pointer">Pessoa jurídica / CNPJ</Label></div>
        </RadioGroup>
      </div>

      <div className="space-y-2">
        <Label className="text-xs font-semibold">Forma de recebimento</Label>
        <RadioGroup value={modality} onValueChange={(v) => { setModality(v as Modality); setMissing([]); }} className="flex gap-4">
          <div className="flex items-center gap-2"><RadioGroupItem value="pix" id="modality-pix" /><Label htmlFor="modality-pix" className="text-sm cursor-pointer">Pix</Label></div>
          <div className="flex items-center gap-2"><RadioGroupItem value="bank_account" id="modality-bank" /><Label htmlFor="modality-bank" className="text-sm cursor-pointer">Conta bancária</Label></div>
        </RadioGroup>
      </div>

      {modality === "pix" ? (
        <div className="space-y-3">
          <div className="grid gap-3 grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">{req("Tipo de chave")}</Label>
              <Select value={pixKeyType} onValueChange={(v) => setPixKeyType(v as PixKeyType)}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ownerType === "pj" && <SelectItem value="cnpj">CNPJ</SelectItem>}
                  <SelectItem value="cpf">CPF</SelectItem><SelectItem value="phone">Telefone</SelectItem><SelectItem value="email">E-mail</SelectItem><SelectItem value="random">Chave aleatória</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label className="text-xs">{req("Chave Pix")}</Label><Input className="h-9" value={pixKey} onChange={(e) => setPixKey(e.target.value)} placeholder="Informe a chave" /></div>
          </div>
          <Collapsible open={detailsOpen} onOpenChange={setDetailsOpen}>
            <CollapsibleTrigger asChild><Button variant="ghost" size="sm" className="w-full justify-between text-xs text-muted-foreground h-8">Dados bancários complementares (opcional)<ChevronDown className={`h-3 w-3 transition-transform ${detailsOpen ? "rotate-180" : ""}`} /></Button></CollapsibleTrigger>
            <CollapsibleContent className="space-y-3 pt-2">
              <div className="space-y-1.5"><Label className="text-xs">Banco</Label><Input className="h-9" value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="Ex: Nubank, Bradesco, Itaú" /></div>
              <div className="grid gap-3 grid-cols-3">
                <div className="space-y-1.5"><Label className="text-xs">Agência</Label><Input className="h-9" value={agency} onChange={(e) => setAgency(e.target.value)} /></div>
                <div className="space-y-1.5"><Label className="text-xs">Conta</Label><Input className="h-9" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} /></div>
                <div className="space-y-1.5"><Label className="text-xs">Tipo de conta</Label><Select value={accountType} onValueChange={(v) => setAccountType(v as typeof accountType)}><SelectTrigger className="h-9"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="checking">Corrente</SelectItem><SelectItem value="savings">Poupança</SelectItem></SelectContent></Select></div>
              </div>
            </CollapsibleContent>
          </Collapsible>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="space-y-1.5"><Label className="text-xs">{req("Banco")}</Label><Input className="h-9" value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="Ex: Nubank, Bradesco, Itaú" /></div>
          <div className="grid gap-3 grid-cols-3">
            <div className="space-y-1.5"><Label className="text-xs">{req("Agência")}</Label><Input className="h-9" value={agency} onChange={(e) => setAgency(e.target.value)} /></div>
            <div className="space-y-1.5"><Label className="text-xs">{req("Conta")}</Label><Input className="h-9" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} /></div>
            <div className="space-y-1.5"><Label className="text-xs">{req("Tipo de conta")}</Label><Select value={accountType} onValueChange={(v) => setAccountType(v as typeof accountType)}><SelectTrigger className="h-9"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="checking">Corrente</SelectItem><SelectItem value="savings">Poupança</SelectItem></SelectContent></Select></div>
          </div>
        </div>
      )}

      <div className="space-y-3 border-t border-border pt-3">
        {ownerType === "pf" ? <>
          <div className="flex items-center gap-2"><Checkbox id="self-holder" checked={isSelfHolder} onCheckedChange={(v) => { const checked = !!v; setIsSelfHolder(checked); setHolderName(checked ? workerName : ""); setHolderCpf(checked ? workerCpf : ""); }} /><Label htmlFor="self-holder" className="text-xs">Titular é o próprio trabalhador</Label></div>
          {!isSelfHolder && <div className="grid gap-3 grid-cols-2"><div className="space-y-1.5"><Label className="text-xs">{req("Nome do titular")}</Label><Input className="h-9" value={holderName} onChange={(e) => setHolderName(e.target.value)} /></div><div className="space-y-1.5"><Label className="text-xs">{req("CPF do titular")}</Label><Input className="h-9" value={holderCpf} onChange={(e) => setHolderCpf(e.target.value)} /></div></div>}
        </> : <div className="rounded-md bg-muted/40 p-3 text-sm"><p className="font-medium">{workerCompanyName || "Razão social não cadastrada"}</p><p className="text-muted-foreground">CNPJ: {workerCnpj || "não informado"}</p>{(!workerCompanyName || !workerCnpj) && <p className="mt-1 text-xs text-destructive">Complete o CNPJ e a razão social no cadastro do trabalhador antes de salvar uma conta PJ.</p>}</div>}
      </div>

      {missing.length > 0 && <div className="flex gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive"><AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /><div>Preencha antes de salvar: <strong>{missing.join(", ")}</strong>.</div></div>}

      <Button className="w-full" disabled={saveMutation.isPending} aria-busy={saveMutation.isPending} onClick={() => {
        if (saveMutation.isPending || saveMutation.isLocked()) return;
        const errs = collectMissing();
        if (errs.length) { setMissing(errs); return; }
        setMissing([]);
        saveMutation.mutate(undefined);
      }}>
        {saveMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{saveMutation.isPending ? "Salvando…" : "Salvar e gerar comprovante"}
      </Button>
    </div>
  );
}

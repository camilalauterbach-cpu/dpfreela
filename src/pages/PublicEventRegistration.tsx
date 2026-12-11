import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Loader2, CheckCircle2, AlertCircle, MapPin, CalendarDays, Landmark, ShieldCheck } from "lucide-react";
import { REG_FIELDS, type RegField } from "@/lib/registration-form";
import { lookupCep, fillEmpty } from "@/lib/cep-lookup";
import { registrationPaymentErrors } from "@/lib/registration-payment";
import { eventFormTitle, tokenFromRef } from "@/lib/event-form-link";
import { CnpjLookup } from "@/components/workers/CnpjLookup";
import { registryForCnpj, type CompanyRegistry } from "@/lib/cnpj-lookup";
import { isFullName, isValidPixKey } from "@/lib/registration-rules";
import logoAsset from "@/assets/brand/dpfreela-logo.svg.asset.json";

const URL_FN = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/public-event-registration`;
const ANON = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const MAX = 10 * 1024 * 1024;

const ERR: Record<string, string> = {
  invalid_cpf: "CPF inválido. Confira os números.",
  invalid_cnpj: "CNPJ inválido. Confira os números.",
  invalid_input: "Confira os campos obrigatórios.",
  invalid_nrs: "Confira as NRs selecionadas.",
  missing_file: "Anexe o RG/CNH e a foto.",
  file_too_large: "Cada arquivo pode ter no máximo 10 MB.",
  file_type: "Envie imagem (JPG, PNG) ou PDF. A foto precisa ser imagem.",
  form_unavailable: "Este formulário não está mais disponível.",
  incomplete_mother_name: "Informe o nome completo da mãe (nome e sobrenome), como no documento.",
  incomplete_father_name: "Informe o nome completo do pai (nome e sobrenome), como no documento, ou marque \"Pai não consta no documento\".",
  invalid_pix_key: "A chave Pix de pessoa física não confere com o tipo escolhido.",
  invalid_pj_pix_key: "A chave Pix do CNPJ não confere com o tipo escolhido.",
};

type Ev = { name: string; description?: string | null; location?: string | null; city?: string | null; state?: string | null; start_date?: string | null; end_date?: string | null };
type NrOption = { code: string; name: string };
const fmt = (d?: string | null) => (d ? d.split("-").reverse().join("/") : "");

export default function PublicEventRegistration() {
  const { token: ref = "" } = useParams();
  const token = tokenFromRef(ref);
  const [event, setEvent] = useState<Ev | null>(null);
  const [nrOptions, setNrOptions] = useState<NrOption[]>([]);
  const [state, setState] = useState<"loading" | "form" | "unavailable" | "done">("loading");
  const [values, setValues] = useState<Record<string, string>>({ nationality: "Brasil", residence_country: "Brasil", pf_method_type: "pix", pj_method_type: "pix", pf_account_type: "checking", pj_account_type: "checking" });
  const [companyRegistry, setCompanyRegistry] = useState<CompanyRegistry | null>(null);
  const [nrCodes, setNrCodes] = useState<string[]>([]);
  const [nrOther, setNrOther] = useState("");
  const [nrNone, setNrNone] = useState(false);
  const [files, setFiles] = useState<{ rg_file?: File; photo_file?: File; cpf_file?: File }>({});
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = eventFormTitle(event?.name);
  }, [event?.name]);

  useEffect(() => {
    fetch(URL_FN, { method: "POST", headers: { "content-type": "application/json", apikey: ANON }, body: JSON.stringify({ token }) })
      .then((r) => r.json()).catch(() => ({ ok: false }))
      .then((r) => { if (r.ok) { setEvent(r.event); setNrOptions(r.nrOptions ?? []); setState("form"); } else setState("unavailable"); });
  }, [token]);

  const setV = (k: string, v: string) => setValues((p) => ({ ...p, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const missing = REG_FIELDS.filter((f) => f.section !== "Pagamento" && f.required && !(values[f.key] ?? "").trim());
    const paymentMissing = registrationPaymentErrors(values, nrCodes, nrOther, nrNone);
    if (missing.length || paymentMissing.length) {
      setError(`Preencha: ${[...missing.map((f) => f.label), ...paymentMissing].join(", ")}.`);
      return;
    }
    if (!isFullName(values.mother_name ?? "")) { setError(ERR.incomplete_mother_name); return; }
    if (values.father_absent !== "true" && !isFullName(values.father_name ?? "")) { setError(ERR.incomplete_father_name); return; }
    if (values.pf_method_type === "pix" && !isValidPixKey(values.pix_key_type, values.pix_key ?? "")) { setError(ERR.invalid_pix_key); return; }
    if (values.has_cnpj === "Sim" && values.pj_method_type === "pix" && !isValidPixKey(values.pj_pix_key_type, values.pj_pix_key ?? "")) { setError(ERR.invalid_pj_pix_key); return; }
    if (!files.rg_file || !files.photo_file) { setError(ERR.missing_file); return; }
    if (files.rg_file.size > MAX || files.photo_file.size > MAX || (files.cpf_file?.size ?? 0) > MAX) { setError(ERR.file_too_large); return; }
    const fd = new FormData();
    fd.append("token", token);
    fd.append("data", JSON.stringify({ ...values, company_registry: values.has_cnpj === "Sim" ? registryForCnpj(companyRegistry, values.cnpj ?? "") : null, nr_codes: nrCodes, nr_other: nrOther, nr_none: nrNone }));
    fd.append("rg_file", files.rg_file);
    fd.append("photo_file", files.photo_file);
    if (files.cpf_file) fd.append("cpf_file", files.cpf_file);
    setSending(true);
    const r = await fetch(URL_FN, { method: "POST", headers: { apikey: ANON }, body: fd }).then((x) => x.json()).catch(() => ({ ok: false, error: "server_error" }));
    setSending(false);
    if (r.ok) { setState("done"); window.scrollTo(0, 0); }
    else setError(ERR[r.error] ?? "Não foi possível enviar agora. Tente novamente.");
  };

  const renderField = (f: RegField) => {
    const req = f.required && <span className="text-destructive"> *</span>;
    const opts = (f.options ?? []).map((x) => (typeof x === "string" ? { value: x, label: x } : x));
    return (
      <div key={f.key} className={f.full ? "sm:col-span-2 space-y-1.5" : "space-y-1.5"}>
        <Label htmlFor={f.key}>{f.label}{req}</Label>
        {f.type === "select" ? (
          <Select value={values[f.key] ?? ""} onValueChange={(v) => setV(f.key, v)}>
            <SelectTrigger id={f.key}><SelectValue placeholder="Escolher" /></SelectTrigger>
            <SelectContent>{opts.map((x) => <SelectItem key={x.value} value={x.value}>{x.label}</SelectItem>)}</SelectContent>
          </Select>
        ) : f.type === "radio" ? (
          <RadioGroup id={f.key} value={values[f.key] ?? ""} onValueChange={(v) => setV(f.key, v)} className="flex gap-6 pt-1">
            {opts.map((x) => (
              <div key={x.value} className="flex items-center gap-2">
                <RadioGroupItem value={x.value} id={`${f.key}-${x.value}`} />
                <Label htmlFor={`${f.key}-${x.value}`} className="font-normal">{x.label}</Label>
              </div>
            ))}
          </RadioGroup>
        ) : (
          <Input id={f.key} type={f.type ?? "text"} maxLength={f.max} disabled={f.key === "father_name" && values.father_absent === "true"} value={values[f.key] ?? ""} onChange={(e) => setV(f.key, e.target.value)} onBlur={f.key === "zip_code" ? async () => { const found = await lookupCep(values.zip_code ?? ""); if (found) setValues((p) => fillEmpty(p, { street: found.street, neighborhood: found.neighborhood, city: found.city, state: found.state })); } : undefined} />
        )}
        {f.key === "father_name" && (
          <div className="flex items-center gap-2 pt-1">
            <Checkbox id="father_absent" checked={values.father_absent === "true"} onCheckedChange={(c) => setValues((p) => ({ ...p, father_absent: c ? "true" : "", father_name: c ? "" : p.father_name ?? "" }))} />
            <Label htmlFor="father_absent" className="font-normal">Pai não consta no documento</Label>
          </div>
        )}
      </div>
    );
  };

  const renderPaymentMethod = (owner: "pf" | "pj") => {
    const methodKey = owner === "pf" ? "pf_method_type" : "pj_method_type";
    const pixTypeKey = owner === "pf" ? "pix_key_type" : "pj_pix_key_type";
    const pixKey = owner === "pf" ? "pix_key" : "pj_pix_key";
    const prefix = `${owner}_`;
    const title = owner === "pf" ? "Conta ou chave Pix de pessoa física" : "Conta ou chave Pix do CNPJ";
    return (
      <div className={`space-y-4 rounded-lg border p-4 ${owner === "pf" ? "border-lavanda bg-lavanda/20" : "border-pessego bg-pessego/20"}`}>
        <h3 className="font-heading text-sm font-semibold text-grafite">{title} *</h3>
        <RadioGroup value={values[methodKey]} onValueChange={(v) => setV(methodKey, v)} className="flex gap-6">
          <div className="flex items-center gap-2"><RadioGroupItem value="pix" id={`${owner}-pix`} /><Label htmlFor={`${owner}-pix`} className="font-normal">Chave Pix</Label></div>
          <div className="flex items-center gap-2"><RadioGroupItem value="bank_account" id={`${owner}-bank`} /><Label htmlFor={`${owner}-bank`} className="font-normal">Conta bancária</Label></div>
        </RadioGroup>
        {values[methodKey] === "pix" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={pixTypeKey}>Tipo da chave Pix *</Label>
              <Select value={values[pixTypeKey] ?? ""} onValueChange={(v) => setV(pixTypeKey, v)}>
                <SelectTrigger id={pixTypeKey}><SelectValue placeholder="Escolher" /></SelectTrigger>
                <SelectContent>
                  {owner === "pj" && <SelectItem value="cnpj">CNPJ</SelectItem>}
                  <SelectItem value="cpf">CPF</SelectItem><SelectItem value="phone">Telefone</SelectItem><SelectItem value="email">E-mail</SelectItem><SelectItem value="random">Aleatória</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label htmlFor={pixKey}>Chave Pix *</Label><Input id={pixKey} maxLength={120} value={values[pixKey] ?? ""} onChange={(e) => setV(pixKey, e.target.value)} /><p className="text-xs text-muted-foreground">Pode digitar com ou sem pontos e traços.</p></div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor={`${prefix}bank_name`}>Banco *</Label><Input id={`${prefix}bank_name`} maxLength={100} value={values[`${prefix}bank_name`] ?? ""} onChange={(e) => setV(`${prefix}bank_name`, e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor={`${prefix}bank_code`}>Código do banco</Label><Input id={`${prefix}bank_code`} maxLength={10} value={values[`${prefix}bank_code`] ?? ""} onChange={(e) => setV(`${prefix}bank_code`, e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor={`${prefix}agency`}>Agência *</Label><Input id={`${prefix}agency`} maxLength={20} value={values[`${prefix}agency`] ?? ""} onChange={(e) => setV(`${prefix}agency`, e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor={`${prefix}account_number`}>Conta com dígito *</Label><Input id={`${prefix}account_number`} maxLength={30} value={values[`${prefix}account_number`] ?? ""} onChange={(e) => setV(`${prefix}account_number`, e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor={`${prefix}account_type`}>Tipo de conta *</Label><Select value={values[`${prefix}account_type`]} onValueChange={(v) => setV(`${prefix}account_type`, v)}><SelectTrigger id={`${prefix}account_type`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="checking">Corrente</SelectItem><SelectItem value="savings">Poupança</SelectItem></SelectContent></Select></div>
          </div>
        )}
      </div>
    );
  };

  const sections = Array.from(new Set(REG_FIELDS.map((f) => f.section))).filter((s) => s !== "Pagamento");
  const place = [event?.location, [event?.city, event?.state].filter(Boolean).join("/")].filter(Boolean).join(" — ");
  const period = event?.start_date ? `${fmt(event.start_date)}${event.end_date && event.end_date !== event.start_date ? ` a ${fmt(event.end_date)}` : ""}` : "";

  return (
    <div className="flex min-h-screen items-start justify-center bg-background p-3 sm:p-8">
      <Card className="w-full max-w-3xl overflow-hidden shadow-raised">
        <CardHeader className="space-y-3 border-b border-hairline bg-lavanda/20 p-5 sm:p-7">
          <div className="flex items-center gap-3 border-b border-hairline pb-4">
            <img src={logoAsset.url} alt="DPfreela" className="h-8 w-auto" />
            <span className="text-sm font-medium text-uva">Ficha de cadastro</span>
          </div>
          <CardTitle className="text-2xl leading-tight sm:text-3xl">{event?.name ?? "Cadastro para o evento"}</CardTitle>
          {(period || place) && <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">{period && <span className="flex items-center gap-1"><CalendarDays className="h-4 w-4" />{period}</span>}{place && <span className="flex items-center gap-1"><MapPin className="h-4 w-4" />{place}</span>}</div>}
          <CardDescription>Preencha todos os dados com atenção. Ao final, anexe uma cópia legível do RG digital ou CNH e sua foto. As informações serão utilizadas para cadastro/admissão no sistema/eSocial. A equipe vai conferir antes de confirmar.</CardDescription>
        </CardHeader>
        <CardContent>
          {state === "loading" && <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>}
          {state === "unavailable" && <div className="flex flex-col items-center gap-2 py-10 text-center"><AlertCircle className="h-8 w-8 text-muted-foreground" /><p>Este formulário não está disponível.</p></div>}
          {state === "done" && <div className="flex flex-col items-center gap-2 py-10 text-center"><CheckCircle2 className="h-10 w-10 text-primary" /><p className="font-medium">Cadastro enviado!</p><p className="text-sm text-muted-foreground">A equipe vai validar seus dados e entrar em contato.</p></div>}
          {state === "form" && (
            <form onSubmit={submit} className="space-y-8" noValidate>
              {sections.map((s) => <fieldset key={s} className="space-y-4"><legend className="mb-2 text-sm font-semibold text-foreground border-b border-border w-full pb-1">{s}</legend><div className="grid gap-4 sm:grid-cols-2">{REG_FIELDS.filter((f) => f.section === s).map(renderField)}</div></fieldset>)}

              <fieldset className="space-y-4">
                <legend className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground border-b border-border w-full pb-1"><ShieldCheck className="h-4 w-4" />NRs válidas</legend>
                <p className="text-sm text-muted-foreground">Marque todas as NRs que você possui válidas no momento. A equipe conferirá os certificados depois.</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {nrOptions.map((nr) => <div key={nr.code} className="flex items-start gap-2 rounded-lg border border-hairline bg-background/60 p-3"><Checkbox id={`nr-${nr.code}`} disabled={nrNone} checked={nrCodes.includes(nr.code)} onCheckedChange={(checked) => setNrCodes((current) => checked ? [...current, nr.code] : current.filter((code) => code !== nr.code))} /><Label htmlFor={`nr-${nr.code}`} className="font-normal leading-5">{nr.name}</Label></div>)}
                </div>
                <div className="space-y-1.5"><Label htmlFor="nr_other">Outra NR válida, se não estiver na lista</Label><Input id="nr_other" disabled={nrNone} maxLength={120} value={nrOther} onChange={(e) => setNrOther(e.target.value)} /></div>
                <div className="flex items-center gap-2"><Checkbox id="nr_none" checked={nrNone} onCheckedChange={(checked) => { setNrNone(!!checked); if (checked) { setNrCodes([]); setNrOther(""); } }} /><Label htmlFor="nr_none" className="font-normal">Não possuo NR válida no momento</Label></div>
              </fieldset>

              <fieldset className="space-y-4">
                <legend className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground border-b border-border w-full pb-1"><Landmark className="h-4 w-4" />Dados para pagamento</legend>
                <Alert><AlertTitle>Como fazemos os pagamentos</AlertTitle><AlertDescription className="space-y-2"><p>Toda contratação CLT será paga em conta de pessoa física de titularidade do empregado.</p><p>Serviços prestados com contrato de prestação de serviço serão remunerados via CNPJ, usando a conta ou chave Pix do CNPJ.</p></AlertDescription></Alert>
                {renderPaymentMethod("pf")}
                <div className="space-y-3 rounded-lg border border-hairline bg-muted/20 p-4">
                  <Label>Possui CNPJ? *</Label>
                  <RadioGroup value={values.has_cnpj ?? ""} onValueChange={(v) => setV("has_cnpj", v)} className="flex flex-col gap-2 sm:flex-row sm:gap-6">
                    <div className="flex items-center gap-2"><RadioGroupItem value="Sim" id="has-cnpj-yes" /><Label htmlFor="has-cnpj-yes" className="font-normal">Sim, possuo CNPJ</Label></div>
                    <div className="flex items-center gap-2"><RadioGroupItem value="Não" id="has-cnpj-no" /><Label htmlFor="has-cnpj-no" className="font-normal">Não possuo / só possuo pessoa física</Label></div>
                  </RadioGroup>
                </div>
                {values.has_cnpj === "Sim" && <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5"><Label htmlFor="cnpj">Número do CNPJ *</Label><Input id="cnpj" maxLength={18} value={values.cnpj ?? ""} onChange={(e) => setV("cnpj", e.target.value)} /></div>
                    <div className="space-y-1.5"><Label htmlFor="company_name">Nome ou razão social do CNPJ *</Label><Input id="company_name" maxLength={150} value={values.company_name ?? ""} onChange={(e) => setV("company_name", e.target.value)} /></div>
                  </div>
                  <CnpjLookup cnpj={values.cnpj ?? ""} value={companyRegistry} onResult={(result) => {
                    setCompanyRegistry(result);
                    setValues((p) => ({ ...p, company_name: p.company_name?.trim() || result.razao_social }));
                  }} />
                  {renderPaymentMethod("pj")}
                </>}
              </fieldset>

              <fieldset className="space-y-4"><legend className="mb-2 text-sm font-semibold text-foreground border-b border-border w-full pb-1">Arquivos</legend><div className="space-y-1.5"><Label htmlFor="rg_file">Documento de identidade: RG ou CNH (frente e verso)<span className="text-destructive"> *</span></Label><Input id="rg_file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setFiles((p) => ({ ...p, rg_file: e.target.files?.[0] }))} /><p className="text-xs text-muted-foreground">1 arquivo, até 10 MB.</p></div><div className="space-y-1.5"><Label htmlFor="cpf_file">Documento do CPF (somente se o seu RG não tiver o número do CPF)</Label><Input id="cpf_file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setFiles((p) => ({ ...p, cpf_file: e.target.files?.[0] }))} /><p className="text-xs text-muted-foreground">Opcional, 1 arquivo, até 10 MB.</p></div><div className="space-y-1.5"><Label htmlFor="photo_file">Foto com fundo branco para credenciamento<span className="text-destructive"> *</span></Label><Input id="photo_file" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFiles((p) => ({ ...p, photo_file: e.target.files?.[0] }))} /><p className="text-xs text-muted-foreground">Colorida, frontal, sem óculos/boné/filtros — essencial para biometria facial. Até 10 MB.</p></div></fieldset>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button type="submit" className="w-full" disabled={sending}>{sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Enviar cadastro</Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

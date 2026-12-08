import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Loader2, CheckCircle2, AlertCircle, MapPin, CalendarDays } from "lucide-react";
import { REG_FIELDS, type RegField } from "@/lib/registration-form";

const URL_FN = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/public-event-registration`;
const ANON = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const MAX = 10 * 1024 * 1024;

const ERR: Record<string, string> = {
  invalid_cpf: "CPF inválido. Confira os números.",
  invalid_input: "Confira os campos obrigatórios.",
  missing_file: "Anexe o RG/CNH e a foto.",
  file_too_large: "Cada arquivo pode ter no máximo 10 MB.",
  file_type: "Envie imagem (JPG, PNG) ou PDF. A foto precisa ser imagem.",
  form_unavailable: "Este formulário não está mais disponível.",
};

type Ev = { name: string; description?: string | null; location?: string | null; city?: string | null; state?: string | null; start_date?: string | null; end_date?: string | null };
const fmt = (d?: string | null) => (d ? d.split("-").reverse().join("/") : "");

export default function PublicEventRegistration() {
  const { token = "" } = useParams();
  const [event, setEvent] = useState<Ev | null>(null);
  const [state, setState] = useState<"loading" | "form" | "unavailable" | "done">("loading");
  const [values, setValues] = useState<Record<string, string>>({ nationality: "Brasil", residence_country: "Brasil" });
  const [files, setFiles] = useState<{ rg_file?: File; photo_file?: File }>({});
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(URL_FN, { method: "POST", headers: { "content-type": "application/json", apikey: ANON }, body: JSON.stringify({ token }) })
      .then((r) => r.json()).catch(() => ({ ok: false }))
      .then((r) => { if (r.ok) { setEvent(r.event); setState("form"); } else setState("unavailable"); });
  }, [token]);

  const setV = (k: string, v: string) => setValues((p) => ({ ...p, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const missing = REG_FIELDS.filter((f) => f.required && !(values[f.key] ?? "").trim());
    if (missing.length) { setError(`Preencha: ${missing.map((f) => f.label).join(", ")}.`); return; }
    if (!files.rg_file || !files.photo_file) { setError(ERR.missing_file); return; }
    if (files.rg_file.size > MAX || files.photo_file.size > MAX) { setError(ERR.file_too_large); return; }
    const fd = new FormData();
    fd.append("token", token);
    fd.append("data", JSON.stringify(values));
    fd.append("rg_file", files.rg_file);
    fd.append("photo_file", files.photo_file);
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
          <Input id={f.key} type={f.type ?? "text"} maxLength={f.max} value={values[f.key] ?? ""} onChange={(e) => setV(f.key, e.target.value)} />
        )}
      </div>
    );
  };

  const sections = Array.from(new Set(REG_FIELDS.map((f) => f.section)));
  const place = [event?.location, [event?.city, event?.state].filter(Boolean).join("/")].filter(Boolean).join(" — ");
  const period = event?.start_date ? `${fmt(event.start_date)}${event.end_date && event.end_date !== event.start_date ? ` a ${fmt(event.end_date)}` : ""}` : "";

  return (
    <div className="min-h-screen bg-muted/30 flex items-start justify-center p-4 sm:py-10">
      <Card className="w-full max-w-2xl">
        <CardHeader className="space-y-2">
          <p className="text-xs font-semibold tracking-wide text-primary">DPfreela · Ficha de cadastro</p>
          <CardTitle className="text-xl">{event?.name ?? "Cadastro para o evento"}</CardTitle>
          {(period || place) && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              {period && <span className="flex items-center gap-1"><CalendarDays className="h-4 w-4" />{period}</span>}
              {place && <span className="flex items-center gap-1"><MapPin className="h-4 w-4" />{place}</span>}
            </div>
          )}
          <CardDescription>
            Preencha todos os dados com atenção. Ao final, anexe uma cópia legível do RG digital ou CNH e sua foto. As informações serão utilizadas para cadastro/admissão no sistema/eSocial. A equipe vai conferir antes de confirmar.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {state === "loading" && <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>}
          {state === "unavailable" && (
            <div className="flex flex-col items-center gap-2 py-10 text-center"><AlertCircle className="h-8 w-8 text-muted-foreground" /><p>Este formulário não está disponível.</p></div>
          )}
          {state === "done" && (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <CheckCircle2 className="h-10 w-10 text-primary" />
              <p className="font-medium">Cadastro enviado!</p>
              <p className="text-sm text-muted-foreground">A equipe vai validar seus dados e entrar em contato.</p>
            </div>
          )}
          {state === "form" && (
            <form onSubmit={submit} className="space-y-8" noValidate>
              {sections.map((s) => (
                <fieldset key={s} className="space-y-4">
                  <legend className="mb-2 text-sm font-semibold text-foreground border-b border-border w-full pb-1">{s}</legend>
                  <div className="grid gap-4 sm:grid-cols-2">{REG_FIELDS.filter((f) => f.section === s).map(renderField)}</div>
                </fieldset>
              ))}
              <fieldset className="space-y-4">
                <legend className="mb-2 text-sm font-semibold text-foreground border-b border-border w-full pb-1">Arquivos</legend>
                <div className="space-y-1.5">
                  <Label htmlFor="rg_file">Upload do RG ou CNH digital<span className="text-destructive"> *</span></Label>
                  <Input id="rg_file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setFiles((p) => ({ ...p, rg_file: e.target.files?.[0] }))} />
                  <p className="text-xs text-muted-foreground">1 arquivo, até 10 MB.</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="photo_file">Foto com fundo branco para credenciamento<span className="text-destructive"> *</span></Label>
                  <Input id="photo_file" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFiles((p) => ({ ...p, photo_file: e.target.files?.[0] }))} />
                  <p className="text-xs text-muted-foreground">Colorida, frontal, sem óculos/boné/filtros — essencial para biometria facial. Até 10 MB.</p>
                </div>
              </fieldset>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button type="submit" className="w-full" disabled={sending}>
                {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Enviar cadastro
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

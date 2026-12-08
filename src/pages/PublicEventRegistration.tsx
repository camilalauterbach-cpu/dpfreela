import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle2, AlertCircle } from "lucide-react";

const URL_FN = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/public-event-registration`;
const ANON = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

const FIELDS: { key: string; label: string; required?: boolean; type?: string; max: number; full?: boolean }[] = [
  { key: "full_name", label: "Nome completo", required: true, max: 150, full: true },
  { key: "cpf", label: "CPF", required: true, max: 14 },
  { key: "birth_date", label: "Data de nascimento", type: "date", max: 10 },
  { key: "phone_main", label: "Telefone / WhatsApp", required: true, type: "tel", max: 20 },
  { key: "email", label: "E-mail", type: "email", max: 255 },
  { key: "mother_name", label: "Nome da mãe", max: 150, full: true },
  { key: "zip_code", label: "CEP", max: 10 },
  { key: "address", label: "Endereço (rua, número, complemento)", required: true, max: 250, full: true },
  { key: "neighborhood", label: "Bairro", max: 120 },
  { key: "city", label: "Cidade", required: true, max: 120 },
  { key: "state", label: "UF", required: true, max: 2 },
];

const ERR: Record<string, string> = {
  invalid_cpf: "CPF inválido. Confira os números.",
  invalid_input: "Confira os campos obrigatórios.",
  form_unavailable: "Este formulário não está mais disponível.",
};

async function call(body: unknown) {
  const res = await fetch(URL_FN, { method: "POST", headers: { "content-type": "application/json", apikey: ANON }, body: JSON.stringify(body) });
  return res.json().catch(() => ({ ok: false, error: "server_error" }));
}

export default function PublicEventRegistration() {
  const { token = "" } = useParams();
  const [event, setEvent] = useState<{ name: string } | null>(null);
  const [state, setState] = useState<"loading" | "form" | "unavailable" | "done">("loading");
  const [values, setValues] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    call({ token, action: "info" }).then((r) => {
      if (r.ok) { setEvent(r.event); setState("form"); } else setState("unavailable");
    });
  }, [token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSending(true);
    const r = await call({ token, action: "submit", data: values });
    setSending(false);
    if (r.ok) setState("done");
    else setError(ERR[r.error] ?? "Não foi possível enviar agora. Tente novamente.");
  };

  return (
    <div className="min-h-screen bg-muted/30 flex items-start justify-center p-4 sm:py-10">
      <Card className="w-full max-w-2xl">
        <CardHeader>
          <p className="text-xs font-semibold tracking-wide text-primary">DPfreela</p>
          <CardTitle>Cadastro para o evento{event ? `: ${event.name}` : ""}</CardTitle>
          <CardDescription>Preencha seus dados. A equipe vai conferir antes de confirmar seu cadastro.</CardDescription>
        </CardHeader>
        <CardContent>
          {state === "loading" && <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>}
          {state === "unavailable" && (
            <div className="flex flex-col items-center gap-2 py-10 text-center"><AlertCircle className="h-8 w-8 text-muted-foreground" /><p>Este formulário não está disponível.</p></div>
          )}
          {state === "done" && (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <CheckCircle2 className="h-10 w-10 text-green-600" />
              <p className="font-medium">Cadastro enviado!</p>
              <p className="text-sm text-muted-foreground">A equipe vai validar seus dados e entrar em contato.</p>
            </div>
          )}
          {state === "form" && (
            <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
              {FIELDS.map((f) => (
                <div key={f.key} className={f.full ? "sm:col-span-2 space-y-1" : "space-y-1"}>
                  <Label htmlFor={f.key}>{f.label}{f.required && <span className="text-destructive"> *</span>}</Label>
                  <Input id={f.key} type={f.type ?? "text"} required={f.required} maxLength={f.max}
                    value={values[f.key] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} />
                </div>
              ))}
              {error && <p className="sm:col-span-2 text-sm text-destructive">{error}</p>}
              <Button type="submit" className="sm:col-span-2" disabled={sending}>
                {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Enviar cadastro
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

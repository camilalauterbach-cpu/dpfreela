import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useMutationWithFeedback } from "@/hooks/useMutationWithFeedback";
import { useUnsavedFormGuard } from "@/hooks/useUnsavedFormGuard";
import { supabase } from "@/integrations/supabase/client";
import { useEvent } from "@/hooks/useEvents";
import { useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2 } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";

const STATES = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

const STANDARD_NRS = ["NR 1", "NR 6", "NR 10", "NR 18", "NR 35"];

interface EventFormData {
  name: string;
  description: string;
  company_id: string;
  location: string;
  city: string;
  state: string;
  start_date: string;
  end_date: string;
  status: string;
  notes: string;
  requires_epi_form: boolean;
  requires_service_order: boolean;
  required_nrs: string[];
  required_nrs_other: string;
}

const emptyForm: EventFormData = {
  name: "", description: "", company_id: "", location: "",
  city: "", state: "", start_date: "", end_date: "",
  status: "planned", notes: "",
  requires_epi_form: false, requires_service_order: false,
  required_nrs: [], required_nrs_other: "",
};

export default function EventForm() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: existing, isLoading: loadingExisting } = useEvent(id);
  const { data: companies } = useQuery({
    queryKey: ["companies-all-select"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, legal_name, trade_name")
        .is("deleted_at", null)
        .order("legal_name")
        .limit(1000);
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 60_000,
  });

  const [form, setForm] = useState<EventFormData>(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isDirty, setIsDirty] = useState(false);
  useUnsavedFormGuard(isDirty, `event-form-${id ?? "new"}`);

  useEffect(() => {
    if (existing) {
      const ev = existing as any;
      setForm({
        name: existing.name || "",
        description: existing.description || "",
        company_id: existing.company_id || "",
        location: existing.location || "",
        city: existing.city || "",
        state: existing.state || "",
        start_date: existing.start_date || "",
        end_date: existing.end_date || "",
        status: existing.status || "planned",
        notes: existing.notes || "",
        requires_epi_form: ev.requires_epi_form ?? false,
        requires_service_order: ev.requires_service_order ?? false,
        required_nrs: ev.required_nrs ?? [],
        required_nrs_other: ev.required_nrs_other ?? "",
      });
      setIsDirty(false);
    }
  }, [existing]);

  const set = (field: keyof EventFormData) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
    setErrors((prev) => ({ ...prev, [field]: "" }));
    setIsDirty(true);
  };

  const setSelect = (field: keyof EventFormData) => (value: string) => {
    setForm((f) => ({ ...f, [field]: value }));
    setIsDirty(true);
  };

  const toggleNr = (nr: string) => {
    setForm((f) => ({
      ...f,
      required_nrs: f.required_nrs.includes(nr)
        ? f.required_nrs.filter((n) => n !== nr)
        : [...f.required_nrs, nr],
    }));
    setIsDirty(true);
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = "Nome do evento é obrigatório";
    if (form.start_date && form.end_date && form.end_date < form.start_date) {
      errs.end_date = "Data fim não pode ser anterior à data início";
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const mutation = useMutationWithFeedback<void, unknown, void, unknown>({
    pendingMessage: isEdit ? "Salvando alterações…" : "Cadastrando evento…",
    successMessage: isEdit ? "Evento atualizado" : "Evento cadastrado",
    errorTitle: "Erro ao salvar evento",
    mutationFn: async () => {
      const payload: Record<string, any> = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        company_id: form.company_id || null,
        location: form.location.trim() || null,
        city: form.city.trim() || null,
        state: form.state || null,
        start_date: form.start_date || null,
        end_date: form.end_date || null,
        status: form.status,
        notes: form.notes.trim() || null,
        requires_epi_form: form.requires_epi_form,
        requires_service_order: form.requires_service_order,
        required_nrs: form.required_nrs,
        required_nrs_other: form.required_nrs_other.trim() || null,
      };

      if (isEdit) {
        const { error } = await supabase.from("events").update(payload as any).eq("id", id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("events").insert(payload as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["events"] });
      if (isEdit) {
        queryClient.invalidateQueries({ queryKey: ["event", id] });
        queryClient.invalidateQueries({ queryKey: ["employment-links"] });
        queryClient.invalidateQueries({ queryKey: ["link-groups"] });
      }
      setIsDirty(false);
      navigate("/events");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mutation.isPending || mutation.isLocked()) return;
    if (validate()) mutation.mutate(undefined);
  };

  if (isEdit && loadingExisting) {
    return <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        tone="pessego"
        title={isEdit ? "Editar evento" : "Novo evento"}
        description="Informações da produção, período, local e exigências para a equipe alocada."
        onBack={() => navigate("/events")}
        backLabel="Voltar aos eventos"
      />

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-hairline bg-muted/20 py-4"><CardTitle className="text-base">Dados do evento</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="name">Nome do evento *</Label>
              <Input id="name" value={form.name} onChange={set("name")} maxLength={200} />
              {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="description">Descrição</Label>
              <Textarea id="description" value={form.description} onChange={set("description")} maxLength={1000} rows={2} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Empresa</Label>
              <Select value={form.company_id} onValueChange={setSelect("company_id")}>
                <SelectTrigger><SelectValue placeholder="Selecione uma empresa" /></SelectTrigger>
                <SelectContent>
                  {(companies as any[] | undefined)?.map((c: any) => (
                    <SelectItem key={c.id} value={c.id}>{c.legal_name}{c.trade_name ? ` (${c.trade_name})` : ""}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={setSelect("status")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="planned">Planejado</SelectItem>
                  <SelectItem value="confirmed">Confirmado</SelectItem>
                  <SelectItem value="in_progress">Em andamento</SelectItem>
                  <SelectItem value="completed">Concluído</SelectItem>
                  <SelectItem value="cancelled">Cancelado</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader className="border-b border-hairline bg-muted/20 py-4"><CardTitle className="text-base">Período e local</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="start_date">Data início</Label>
              <Input id="start_date" type="date" value={form.start_date} onChange={set("start_date")} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="end_date">Data fim</Label>
              <Input id="end_date" type="date" value={form.end_date} onChange={set("end_date")} />
              {errors.end_date && <p className="text-xs text-destructive">{errors.end_date}</p>}
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="location">Local</Label>
              <Input id="location" value={form.location} onChange={set("location")} maxLength={300} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="city">Cidade</Label>
              <Input id="city" value={form.city} onChange={set("city")} maxLength={100} />
            </div>
            <div className="space-y-1">
              <Label>UF</Label>
              <Select value={form.state} onValueChange={setSelect("state")}>
                <SelectTrigger><SelectValue placeholder="UF" /></SelectTrigger>
                <SelectContent>
                  {STATES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Exigências para trabalhadores alocados */}
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-hairline bg-muted/20 py-4"><CardTitle className="text-base">Exigências para trabalhadores alocados</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3">
              <Switch
                id="requires_epi_form"
                checked={form.requires_epi_form}
                onCheckedChange={(v) => setForm((f) => ({ ...f, requires_epi_form: v }))}
              />
              <Label htmlFor="requires_epi_form">Exige ficha de entrega de EPI</Label>
            </div>
            <div className="flex items-center gap-3">
              <Switch
                id="requires_service_order"
                checked={form.requires_service_order}
                onCheckedChange={(v) => setForm((f) => ({ ...f, requires_service_order: v }))}
              />
              <Label htmlFor="requires_service_order">Exige ordem de serviço</Label>
            </div>

            <div className="space-y-2">
              <Label>NRs exigidas</Label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {STANDARD_NRS.map((nr) => (
                  <div key={nr} className="flex items-center gap-2">
                    <Checkbox
                      id={`nr-${nr}`}
                      checked={form.required_nrs.includes(nr)}
                      onCheckedChange={() => toggleNr(nr)}
                    />
                    <Label htmlFor={`nr-${nr}`} className="font-normal">{nr}</Label>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="required_nrs_other">Outras exigências</Label>
              <Input
                id="required_nrs_other"
                value={form.required_nrs_other}
                onChange={set("required_nrs_other")}
                placeholder="Ex: NR 12, certificado de altura..."
                maxLength={500}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader className="border-b border-hairline bg-muted/20 py-4"><CardTitle className="text-base">Observações</CardTitle></CardHeader>
          <CardContent>
            <Textarea id="notes" value={form.notes} onChange={set("notes")} maxLength={2000} rows={3} />
          </CardContent>
        </Card>

        <div className="flex flex-wrap justify-end gap-3 border-t border-hairline pt-5">
          <Button type="submit" disabled={mutation.isPending} aria-busy={mutation.isPending}>
            {mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {mutation.isPending
              ? (isEdit ? "Salvando…" : "Cadastrando…")
              : (isEdit ? "Salvar alterações" : "Cadastrar")}
          </Button>
          <Button type="button" variant="outline" onClick={() => navigate("/events")} disabled={mutation.isPending}>Cancelar</Button>
        </div>
      </form>
    </div>
  );
}

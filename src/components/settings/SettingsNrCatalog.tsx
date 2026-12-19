import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Pencil } from "lucide-react";
import { canonicalNrCode } from "@/lib/sst/nr-code";

type Nr = {
  id: string; code: string; name: string; is_active: boolean; requires_file: boolean; notes: string | null;
  validity_mode: string | null; validity_value: number | null; validity_unit: string | null;
};
const UNIT: Record<string, [string, string]> = { day: ["dia", "dias"], month: ["mês", "meses"], year: ["ano", "anos"] };
const validityLabel = (n: Nr) =>
  n.validity_mode === "fixed_duration" && n.validity_value
    ? `${n.validity_value} ${UNIT[n.validity_unit ?? "year"][n.validity_value === 1 ? 0 : 1]}`
    : "Sem vencimento";

type FormState = { id?: string; code: string; name: string; hasExpiry: boolean; value: string; unit: string; requiresFile: boolean; active: boolean; notes: string };
const empty: FormState = { code: "", name: "", hasExpiry: true, value: "2", unit: "year", requiresFile: true, active: true, notes: "" };

export function SettingsNrCatalog() {
  const { hasAnyRole } = useAuth();
  const canEdit = hasAnyRole(["admin", "manager"]);
  const { toast } = useToast();
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);

  const { data: nrs = [], isLoading } = useQuery({
    queryKey: ["nr-catalog"],
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.from("document_types")
        .select("id, code, name, is_active, requires_file, notes, validity_mode, validity_value, validity_unit")
        .eq("category", "sst_nr").order("code");
      if (error) throw error;
      return data as Nr[];
    },
  });
  const { data: counts = {} } = useQuery({
    queryKey: ["nr-catalog-counts"],
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      const { data } = await (supabase as any).from("worker_sst_qualifications_current").select("document_type_id");
      const c: Record<string, number> = {};
      for (const r of data ?? []) c[r.document_type_id] = (c[r.document_type_id] ?? 0) + 1;
      return c;
    },
  });

  const edit = (n: Nr) => setForm({
    id: n.id, code: n.code, name: n.name, hasExpiry: n.validity_mode === "fixed_duration",
    value: String(n.validity_value ?? 2), unit: n.validity_unit ?? "year", requiresFile: n.requires_file, active: n.is_active, notes: n.notes ?? "",
  });

  const save = async () => {
    if (!form) return;
    const code = canonicalNrCode(form.code);
    const value = parseInt(form.value, 10);
    if (!code || !form.name.trim()) return toast({ title: "Informe o código e o nome da NR", variant: "destructive" });
    if (form.hasExpiry && !(value > 0)) return toast({ title: "Informe um prazo de validade maior que zero", variant: "destructive" });
    const dup = nrs.find((n) => canonicalNrCode(n.code) === code && n.id !== form.id);
    if (dup) return toast({ title: `A ${code} já está cadastrada`, description: dup.name, variant: "destructive" });
    setSaving(true);
    try {
      const fields = { name: form.name.trim(), requires_file: form.requiresFile, is_active: form.active, notes: form.notes.trim() || null };
      let id = form.id;
      if (id) {
        const { error } = await supabase.from("document_types").update(fields).eq("id", id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("document_types")
          .insert({ ...fields, code, category: "sst_nr", storage_scope: "worker", has_expiration: form.hasExpiry } as any)
          .select("id").single();
        if (error) throw error;
        id = data.id;
      }
      const { error: vErr } = await supabase.rpc("set_document_type_validity" as any, {
        p_document_type_id: id, p_mode: form.hasExpiry ? "fixed_duration" : "no_expiry",
        p_value: form.hasExpiry ? value : null, p_unit: form.hasExpiry ? form.unit : null,
      });
      if (vErr) throw vErr;
      toast({ title: "NR salva", description: "O Painel de SST já usa esta configuração." });
      setForm(null);
      qc.invalidateQueries({ queryKey: ["nr-catalog"] });
      qc.invalidateQueries({ queryKey: ["qualification-column-catalog"] });
      qc.invalidateQueries({ queryKey: ["worker-qualification-types"] });
    } catch (e: any) {
      toast({ title: "Não foi possível salvar", description: e?.message, variant: "destructive" });
    } finally { setSaving(false); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-lg font-semibold text-grafite">Catálogo de NRs</h2>
          <p className="text-sm text-muted-foreground">Cadastre cada NR com prazo de validade e exigência de certificado. Tipos com validade acima de seis meses entram no Painel de SST.</p>
        </div>
        {canEdit && <Button onClick={() => setForm({ ...empty })}><Plus className="h-4 w-4 mr-1" />Nova NR</Button>}
      </div>
      <div className="overflow-x-auto rounded-xl border border-hairline bg-card shadow-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="p-3">Código</th><th className="p-3">Nome</th><th className="p-3">Validade</th>
              <th className="p-3 hidden sm:table-cell">Certificado</th><th className="p-3 hidden sm:table-cell">Trabalhadores</th>
              <th className="p-3">Situação</th>{canEdit && <th className="p-3" />}
            </tr>
          </thead>
          <tbody>
            {isLoading ? <tr><td className="p-4 text-muted-foreground" colSpan={7}>Carregando…</td></tr> :
              nrs.map((n) => (
                <tr key={n.id} className="border-t">
                  <td className="p-3 font-semibold">{n.code}</td>
                  <td className="p-3">{n.name}</td>
                  <td className="p-3">{validityLabel(n)}</td>
                  <td className="p-3 hidden sm:table-cell">{n.requires_file ? "Obrigatório" : "Opcional"}</td>
                  <td className="p-3 hidden sm:table-cell">{counts[n.id] ?? 0}</td>
                  <td className="p-3">{n.is_active ? <Badge>Ativa</Badge> : <Badge variant="secondary">Inativa</Badge>}</td>
                  {canEdit && <td className="p-3 text-right"><Button size="sm" variant="ghost" onClick={() => edit(n)} aria-label={`Editar ${n.code}`}><Pencil className="h-4 w-4" /></Button></td>}
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{form?.id ? `Editar ${form.code}` : "Nova NR"}</DialogTitle></DialogHeader>
          {form && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="nr-code">Código</Label>
                  <Input id="nr-code" placeholder="NR33" value={form.code} disabled={!!form.id}
                    onChange={(e) => setForm({ ...form, code: e.target.value })} />
                  {!form.id && form.code && <p className="text-xs text-muted-foreground">Será salvo como {canonicalNrCode(form.code)}</p>}
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="nr-name">Nome</Label>
                  <Input id="nr-name" placeholder="NR 33 — Espaço confinado" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Switch id="nr-exp" checked={form.hasExpiry} onCheckedChange={(v) => setForm({ ...form, hasExpiry: v })} />
                <Label htmlFor="nr-exp">Tem prazo de validade</Label>
              </div>
              {form.hasExpiry && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="nr-value">Prazo</Label>
                    <Input id="nr-value" type="number" min={1} value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <Label>Unidade</Label>
                    <Select value={form.unit} onValueChange={(v) => setForm({ ...form, unit: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="day">Dias</SelectItem><SelectItem value="month">Meses</SelectItem><SelectItem value="year">Anos</SelectItem></SelectContent>
                    </Select>
                  </div>
                </div>
              )}
              <div className="flex items-center gap-2">
                <Switch id="nr-file" checked={form.requiresFile} onCheckedChange={(v) => setForm({ ...form, requiresFile: v })} />
                <Label htmlFor="nr-file">Exige certificado (documento anexado)</Label>
              </div>
              <div className="flex items-center gap-2">
                <Switch id="nr-active" checked={form.active} onCheckedChange={(v) => setForm({ ...form, active: v })} />
                <Label htmlFor="nr-active">Ativa</Label>
              </div>
              <div className="space-y-1">
                <Label htmlFor="nr-notes">Observações</Label>
                <Textarea id="nr-notes" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
              {form.id && <p className="text-xs text-muted-foreground">Mudar o prazo vale para os próximos certificados lançados; os vencimentos já registrados continuam como estão.</p>}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)}>Cancelar</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Salvando…" : "Salvar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

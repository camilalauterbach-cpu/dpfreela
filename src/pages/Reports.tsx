import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, BookmarkPlus, Download, FileText, Loader2, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useReportRows } from "@/hooks/useReportRows";
import { PageHeader } from "@/components/layout/PageHeader";
import { WorkerName } from "@/components/workers/WorkerName";
import { TablePagination } from "@/components/TablePagination";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DEFAULT_FIELDS, LINK_STATUS_LABEL, REPORT_BASES, REPORT_FIELDS, allocatedDays, buildReportTable,
  filterDocumentRows, filterLinkRows, filterWorkerRows, latestFeeRows, sanitizeFields,
  type DocumentReportRow, type LinkReportRow, type ReportBase, type ReportField,
} from "@/lib/reports";
import { DOC_STATUS_LABELS } from "@/lib/worker-completeness";
import { BAND_LABEL, filterPanelRows, normalizeExpiryBand, type NrPanelRow } from "@/lib/nr-panel";
import { exportTable, type TableExportKind } from "@/lib/table-export";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 20;
const FILTER_KEYS = ["q", "cidade", "uf", "situacao", "de", "ate", "evento", "empresa", "status", "doc", "faixa", "valido", "tipo", "vinculo", "ultimo", "recente"];
const UF_OPTIONS = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];
const ALL = "__all";

const surface = "rounded-xl border border-hairline bg-card shadow-card";
const sectionTitle = "font-heading text-base font-semibold text-grafite";

export default function Reports() {
  const { user } = useAuth();
  const bases = REPORT_BASES;
  const qc = useQueryClient();
  const [sp, setSp] = useSearchParams();
  const [exporting, setExporting] = useState(false);
  const [templateId, setTemplateId] = useState("");
  const [saveOpen, setSaveOpen] = useState(false);
  const [templateName, setTemplateName] = useState("");

  const base = (bases.some((b) => b.value === sp.get("base")) ? sp.get("base") : "workers") as ReportBase;
  const allFields = REPORT_FIELDS[base] as ReportField[];
  const fieldKeys = sp.has("campos") ? sanitizeFields(base, (sp.get("campos") ?? "").split(",").filter(Boolean)) : DEFAULT_FIELDS[base];
  const f = (k: string) => sp.get(k) ?? "";
  const page = Math.max(0, Number(sp.get("p") ?? 0) || 0);

  const set = (changes: Record<string, string | null>) =>
    setSp((prev) => {
      const next = new URLSearchParams(prev);
      if (!("p" in changes)) next.delete("p");
      for (const [k, v] of Object.entries(changes)) (v ? next.set(k, v) : next.delete(k));
      return next;
    }, { replace: true });
  const setFields = (keys: string[]) => set({ campos: keys.join(",") || "-" });
  const changeBase = (b: ReportBase) => { setTemplateId(""); setSp(new URLSearchParams({ base: b }), { replace: true }); };
  const hasFilters = FILTER_KEYS.some((k) => sp.get(k));
  const clearFilters = () => set(Object.fromEntries(FILTER_KEYS.map((k) => [k, null])));

  const { rows: source, isLoading, error } = useReportRows(base);

  const linkOptions = useMemo(() => {
    const events = new Map<string, string>(), companies = new Map<string, string>(), groups = new Map<string, string>();
    if (base === "links" || base === "fees" || base === "days") for (const r of (source ?? []) as LinkReportRow[]) {
      if (r.eventId && r.eventName) events.set(r.eventId, r.eventName);
      if (r.companyId && r.companyName) companies.set(r.companyId, r.companyName);
      groups.set(r.groupId, r.eventName && r.eventName !== r.groupName ? `${r.groupName} · ${r.eventName}` : r.groupName);
    }
    const sorted = (m: Map<string, string>) => Array.from(m).sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
    return { events: sorted(events), companies: sorted(companies), groups: sorted(groups) };
  }, [base, source]);
  const nrTypes = useMemo(() => {
    const m = new Map<string, string>();
    if (base === "nrs") for (const r of (source ?? []) as NrPanelRow[]) m.set(r.typeId, r.typeName);
    return Array.from(m).sort((a, b) => a[1].localeCompare(b[1], "pt-BR", { numeric: true }));
  }, [base, source]);

  const docTypes = useMemo(() => {
    const m = new Map<string, string>();
    if (base === "documents") for (const r of (source ?? []) as DocumentReportRow[]) m.set(r.typeKey, r.typeName);
    return Array.from(m).sort((a, b) => a[1].localeCompare(b[1], "pt-BR", { numeric: true }));
  }, [base, source]);
  // "Dias alocados" sempre tem um período: sem escolha, vale o mês atual.
  const month = useMemo(() => {
    const now = new Date(), p = (n: number) => String(n).padStart(2, "0");
    const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    return { from: `${now.getFullYear()}-${p(now.getMonth() + 1)}-01`, to: `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(last)}` };
  }, []);
  const yearAgo = useMemo(() => {
    const d = new Date(); d.setFullYear(d.getFullYear() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }, []);
  const daysFrom = f("de") || month.from, daysTo = f("ate") || month.to;

  const filterKey = FILTER_KEYS.map((k) => sp.get(k) ?? "").join("|");
  const filtered = useMemo(() => {
    const rows = source ?? [];
    if (base === "workers") return filterWorkerRows(rows, { search: f("q"), city: f("cidade"), state: f("uf"), situation: f("situacao") as any, from: f("de"), to: f("ate") });
    if (base === "links") return filterLinkRows(rows, { search: f("q"), groupId: f("vinculo"), eventId: f("evento"), companyId: f("empresa"), status: f("status"), from: f("de"), to: f("ate") });
    if (base === "fees") return latestFeeRows(filterLinkRows(rows, { search: f("q"), groupId: f("vinculo"), eventId: f("evento") }),
      { onlyLatest: f("ultimo") !== "todos", workedSince: f("recente") === "12" ? yearAgo : undefined }, rows);
    if (base === "days") return allocatedDays(filterLinkRows(rows, { search: f("q"), groupId: f("vinculo"), eventId: f("evento") }), daysFrom, daysTo);
    if (base === "documents") return filterDocumentRows(rows, { search: f("q"), typeKey: f("tipo"), status: f("status"), from: f("de"), to: f("ate") });
    return filterPanelRows(rows, { search: f("q"), typeId: f("doc"), band: normalizeExpiryBand(f("faixa")), validUntil: f("valido") });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, source, filterKey, daysFrom, daysTo]);

  const table = useMemo(() => buildReportTable(base, fieldKeys, filtered), [base, fieldKeys.join(","), filtered]);
  const pageRows = table.rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const baseLabel = bases.find((b) => b.value === base)!.label;

  const templates = useQuery({
    queryKey: ["report-templates", base, user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("saved_filters").select("id, filter_name, filter_config")
        .eq("user_id", user!.id).eq("table_name", `report:${base}`).order("filter_name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const saveTemplate = useMutation({
    mutationFn: async (name: string) => {
      const filters = Object.fromEntries(FILTER_KEYS.filter((k) => sp.get(k)).map((k) => [k, sp.get(k)!]));
      const { data, error } = await supabase.from("saved_filters")
        .insert({ user_id: user!.id, table_name: `report:${base}`, filter_name: name, filter_config: { fields: fieldKeys, filters } })
        .select("id").single();
      if (error) throw error;
      return data.id as string;
    },
    onSuccess: async (id) => {
      await qc.invalidateQueries({ queryKey: ["report-templates"] });
      setTemplateId(id); setSaveOpen(false); setTemplateName("");
      toast.success("Modelo salvo.");
    },
    onError: () => toast.error("Não foi possível salvar o modelo. Tente novamente."),
  });
  const deleteTemplate = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("saved_filters").delete().eq("id", id).eq("user_id", user!.id);
      if (error) throw error;
    },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["report-templates"] }); setTemplateId(""); toast.success("Modelo excluído."); },
    onError: () => toast.error("Não foi possível excluir o modelo."),
  });
  const applyTemplate = (id: string) => {
    const t = templates.data?.find((x) => x.id === id);
    if (!t) return;
    const cfg = (t.filter_config ?? {}) as { fields?: string[]; filters?: Record<string, string> };
    const next = new URLSearchParams({ base });
    next.set("campos", sanitizeFields(base, cfg.fields ?? []).join(",") || "-");
    for (const k of FILTER_KEYS) if (cfg.filters?.[k]) next.set(k, String(cfg.filters[k]));
    setSp(next, { replace: true });
    setTemplateId(id);
  };

  async function runExport(kind: TableExportKind) {
    if (fieldKeys.length === 0) { toast.info("Marque ao menos um campo."); return; }
    if (table.rows.length === 0) { toast.info("Nenhum registro para exportar com esses filtros."); return; }
    setExporting(true);
    try {
      await exportTable(kind, { title: `Relatório · ${baseLabel}`, fileBase: `relatorio_${base}`, ...table });
      toast.success(`Arquivo gerado com ${table.rows.length} registro${table.rows.length === 1 ? "" : "s"}.`);
    } catch (e: any) {
      toast.error(String(e?.message || "Falha ao gerar o arquivo."));
    } finally { setExporting(false); }
  }

  const toggleField = (key: string, on: boolean) => setFields(on ? [...fieldKeys, key] : fieldKeys.filter((k) => k !== key));
  const move = (i: number, dir: -1 | 1) => {
    const next = [...fieldKeys];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    setFields(next);
  };
  const sel = (key: string, label: string, options: [string, string][], all: string) => (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <Select value={f(key) || ALL} onValueChange={(v) => set({ [key]: v === ALL ? null : v })}>
        <SelectTrigger aria-label={label}><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{all}</SelectItem>
          {options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
  const input = (key: string, label: string, type: "text" | "date" = "text", placeholder?: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`rep-${key}`} className="text-xs text-muted-foreground">{label}</Label>
      <Input id={`rep-${key}`} type={type} placeholder={placeholder} value={f(key)} onChange={(e) => set({ [key]: e.target.value || null })} />
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Relatórios"
        description="Escolha a base, marque só os campos que quer ver e baixe em Excel, CSV ou PDF. A prévia mostra os dados reais do sistema, exatamente como vão para o arquivo."
        actions={<>
          <Button variant="outline" size="sm" className="gap-2" disabled={exporting} onClick={() => runExport("csv")}><Download className="h-4 w-4" /> CSV</Button>
          <Button variant="outline" size="sm" className="gap-2" disabled={exporting} onClick={() => runExport("pdf")}><FileText className="h-4 w-4" /> PDF</Button>
          <Button size="sm" className="gap-2" disabled={exporting} onClick={() => runExport("xlsx")}>
            {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Excel
          </Button>
        </>}
      />

      <section aria-label="Base do relatório" className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
        {bases.map((b, i) => (
          <button key={b.value} type="button" aria-pressed={base === b.value} onClick={() => changeBase(b.value)}
            className={cn(surface, "relative flex min-h-[3.5rem] flex-col justify-center overflow-hidden border-t-2 px-3 py-2.5 text-left transition-shadow hover:shadow-raised sm:px-4 sm:py-3.5",
              ["border-t-lavanda", "border-t-menta", "border-t-pessego"][i % 3],
              base === b.value && "border-t-uva bg-lavanda/25 ring-2 ring-uva/40")}>
            <span className="block font-heading text-sm font-semibold leading-tight text-grafite sm:text-base">{b.label}</span>
            <span className="mt-0.5 hidden text-[13px] leading-5 text-muted-foreground sm:block">{b.hint}</span>
          </button>
        ))}
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <aside className="space-y-6">
          <section className={cn(surface, "p-4")}>
            <div className="flex items-center justify-between gap-2">
              <h2 className={sectionTitle}>Campos</h2>
              <div className="flex gap-1">
                <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setFields(allFields.map((x) => x.key))}>Todos</Button>
                <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setFields([])}>Limpar</Button>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-0.5 lg:grid-cols-1">
              {allFields.map((field) => (
                <label key={field.key} className="flex cursor-pointer items-center gap-2.5 rounded-md px-1.5 py-1.5 text-sm text-grafite hover:bg-lavanda/30">
                  <Checkbox checked={fieldKeys.includes(field.key)} onCheckedChange={(v) => toggleField(field.key, !!v)} />
                  {field.label}
                </label>
              ))}
            </div>
          </section>

          <section className={cn(surface, "p-4")}>
            <h2 className={sectionTitle}>Modelos salvos</h2>
            <p className="mt-1 text-[13px] leading-5 text-muted-foreground">Guarde esta combinação de campos e filtros para usar de novo. Só você vê os seus modelos.</p>
            <div className="mt-3 flex gap-2">
              <Select value={templateId} onValueChange={applyTemplate} disabled={!templates.data?.length}>
                <SelectTrigger aria-label="Modelo salvo" className="min-w-0 flex-1">
                  <SelectValue placeholder={templates.data?.length ? "Abrir um modelo" : "Nenhum modelo ainda"} />
                </SelectTrigger>
                <SelectContent>
                  {(templates.data ?? []).map((t) => <SelectItem key={t.id} value={t.id}>{t.filter_name}</SelectItem>)}
                </SelectContent>
              </Select>
              {templateId && (
                <Button variant="ghost" size="icon" aria-label="Excluir modelo" disabled={deleteTemplate.isPending} onClick={() => deleteTemplate.mutate(templateId)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
            <Button variant="outline" size="sm" className="mt-2 w-full gap-2" disabled={fieldKeys.length === 0} onClick={() => setSaveOpen(true)}>
              <BookmarkPlus className="h-4 w-4" /> Salvar como modelo
            </Button>
          </section>
        </aside>

        <div className="min-w-0 space-y-6">
          <section className={cn(surface, "p-4")}>
            <div className="flex items-center justify-between gap-2">
              <h2 className={sectionTitle}>Filtros</h2>
              {hasFilters && <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={clearFilters}><X className="mr-1 h-3 w-3" /> Limpar</Button>}
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {base === "workers" && <>
                {input("q", "Nome, apelido ou CPF", "text", "Buscar")}
                {input("cidade", "Cidade")}
                {sel("uf", "UF", UF_OPTIONS.map((u) => [u, u]), "Todas")}
                {sel("situacao", "Situação", [["linked", "Com vínculo atual"], ["available", "Disponível"]], "Todas")}
                {input("de", "Cadastrado a partir de", "date")}
                {input("ate", "Cadastrado até", "date")}
              </>}
              {base === "fees" && <>
                {input("q", "Nome, apelido ou CPF", "text", "Buscar")}
                {sel("vinculo", "Vínculo", linkOptions.groups, "Todos")}
                {sel("evento", "Evento", linkOptions.events, "Todos")}
                {sel("ultimo", "Mostrar", [["todos", "Todos os cachês de cada pessoa"]], "Último cachê de cada pessoa")}
                {sel("recente", "Quem entra", [["12", "Trabalhou nos últimos 12 meses"]], "Todas as pessoas")}
              </>}
              {base === "days" && <>
                <div className="space-y-1.5">
                  <Label htmlFor="rep-days-de" className="text-xs text-muted-foreground">Período: de</Label>
                  <Input id="rep-days-de" type="date" value={daysFrom} onChange={(e) => set({ de: e.target.value || null })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rep-days-ate" className="text-xs text-muted-foreground">Período: até</Label>
                  <Input id="rep-days-ate" type="date" value={daysTo} onChange={(e) => set({ ate: e.target.value || null })} />
                </div>
                {input("q", "Nome, apelido ou CPF", "text", "Buscar")}
                {sel("vinculo", "Vínculo", linkOptions.groups, "Todos")}
                {sel("evento", "Evento", linkOptions.events, "Todos")}
              </>}
              {base === "links" && <>
                {input("q", "Nome, apelido ou CPF", "text", "Buscar")}
                {sel("vinculo", "Vínculo", linkOptions.groups, "Todos")}
                {sel("evento", "Evento", linkOptions.events, "Todos")}
                {sel("empresa", "Empresa", linkOptions.companies, "Todas")}
                {sel("status", "Situação", Object.entries(LINK_STATUS_LABEL), "Todas")}
                {input("de", "Período: de", "date")}
                {input("ate", "Período: até", "date")}
              </>}
              {base === "documents" && <>
                {input("q", "Nome, apelido ou CPF", "text", "Buscar")}
                {sel("tipo", "Documento", docTypes, "Todos")}
                {sel("status", "Situação", ["uploaded", "approved", "rejected", "pending"].map((k) => [k, DOC_STATUS_LABELS[k]]), "Todas")}
                {input("de", "Vence a partir de", "date")}
                {input("ate", "Vence até", "date")}
              </>}
              {base === "nrs" && <>
                {input("q", "Nome, apelido ou CPF", "text", "Buscar")}
                {sel("doc", "Documento", nrTypes, "Todos")}
                {sel("faixa", "Faixa de vencimento", Object.entries(BAND_LABEL), "Todas")}
                {input("valido", "Válido até o fim do período", "date")}
              </>}
            </div>
          </section>

          <section className={cn(surface, "overflow-hidden")}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-4 py-3">
              <h2 className={sectionTitle}>Prévia</h2>
              <p className="text-sm text-muted-foreground" data-testid="report-count">
                <span className="tabular font-semibold text-grafite">{isLoading ? "–" : table.rows.length}</span> registro{table.rows.length === 1 ? "" : "s"} ·{" "}
                <span className="tabular font-semibold text-grafite">{fieldKeys.length}</span> campo{fieldKeys.length === 1 ? "" : "s"}
              </p>
            </div>
            {fieldKeys.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 border-b border-hairline bg-muted/40 px-4 py-2.5">
                <span className="mr-1 text-xs text-muted-foreground">Ordem das colunas</span>
                {fieldKeys.map((k, i) => (
                  <span key={k} className="inline-flex items-center rounded-md border border-hairline bg-card text-[13px] text-grafite">
                    <button type="button" aria-label={`Mover ${allFields.find((x) => x.key === k)?.label} para a esquerda`} disabled={i === 0} onClick={() => move(i, -1)} className="px-1 py-1 text-muted-foreground hover:text-uva disabled:opacity-30">
                      <ArrowLeft className="h-3 w-3" />
                    </button>
                    <span className="px-0.5">{allFields.find((x) => x.key === k)?.label}</span>
                    <button type="button" aria-label={`Mover ${allFields.find((x) => x.key === k)?.label} para a direita`} disabled={i === fieldKeys.length - 1} onClick={() => move(i, 1)} className="px-1 py-1 text-muted-foreground hover:text-uva disabled:opacity-30">
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            {isLoading ? (
              <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
            ) : error ? (
              <p className="p-8 text-center text-sm text-destructive">Não foi possível carregar os dados agora. Tente novamente em instantes.</p>
            ) : fieldKeys.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted-foreground">Marque os campos que devem aparecer no relatório.</p>
            ) : table.rows.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted-foreground">Nenhum registro com esses filtros.</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>{table.headers.map((h) => <TableHead key={h} className="whitespace-nowrap">{h}</TableHead>)}</TableRow>
                  </TableHeader>
                  <TableBody>
                    {pageRows.map((r, i) => (
                      <TableRow key={page * PAGE_SIZE + i}>
                        {r.map((c, j) => (
                          <TableCell key={j} className="tabular max-w-[16rem] whitespace-nowrap text-sm">
                            {["full_name", "worker"].includes(fieldKeys[j])
                              ? <WorkerName name={c || "—"} className="max-w-[14rem] font-sans text-sm font-medium" />
                              : c || "—"}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>
          <TablePagination page={page} totalCount={table.rows.length} pageSize={PAGE_SIZE} onPageChange={(p) => set({ p: p ? String(p) : null })} />
        </div>
      </div>

      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Salvar como modelo</DialogTitle></DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="tpl-name">Nome do modelo</Label>
            <Input id="tpl-name" maxLength={80} placeholder="Ex.: Nome, vínculo e CPF" value={templateName} onChange={(e) => setTemplateName(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSaveOpen(false)}>Cancelar</Button>
            <Button disabled={!templateName.trim() || saveTemplate.isPending} onClick={() => saveTemplate.mutate(templateName.trim())}>
              {saveTemplate.isPending ? "Salvando…" : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

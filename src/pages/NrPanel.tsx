import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CalendarCheck, Download, FileText, FlaskConical, Loader2, Search, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useNrPanel } from "@/hooks/useNrPanel";
import { useWorkerPhotos } from "@/hooks/useWorkerPhotos";
import { WorkerAvatar } from "@/components/workers/WorkerAvatar";
import { CertificatePreview } from "@/components/workers/CertificatePreview";
import { WorkerName } from "@/components/workers/WorkerName";
import { PageHeader } from "@/components/layout/PageHeader";
import { FilterPanel } from "@/components/layout/FilterPanel";
import { TablePagination } from "@/components/TablePagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  BAND_LABEL, BAND_ORDER, DOC_STATE_LABEL, countBands, filterPanelRows, linkPendencies, normalizeExpiryBand, selectNrWorkers, type NrPresence,
  type ExpiryBand, type NrPanelRow, type PanelDocState,
} from "@/lib/nr-panel";
import { buildReportTable, dateBR, REPORT_FIELDS } from "@/lib/reports";
import { exportTable, type TableExportKind } from "@/lib/table-export";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 20;

const BAND_SURFACE: Record<ExpiryBand, string> = {
  expired: "border-nr-expired-foreground/20 bg-nr-expired",
  d60: "border-nr-soon-foreground/20 bg-nr-soon",
  over60: "border-nr-safe-foreground/20 bg-nr-safe",
  no_expiry: "border-hairline bg-muted",
  no_document: "border-hairline bg-muted",
  unknown: "border-dashed border-hairline bg-muted",
};
const BAND_INK: Record<ExpiryBand, string> = {
  expired: "text-nr-expired-foreground", d60: "text-nr-soon-foreground", over60: "text-nr-safe-foreground",
  no_document: "text-muted-foreground", no_expiry: "text-foreground", unknown: "text-muted-foreground",
};
const BAND_HINT = { expired: "Renovar", d60: "Atenção ao prazo", over60: "Prazo confortável" };

// Endereços antigos do Controle de SST continuam abrindo o mesmo recorte.
const LEGACY_EXPIRATION: Record<string, ExpiryBand> = { expired: "expired", expiring_soon: "d60", no_expiry: "no_expiry", unknown: "unknown" };
const DOC_FROM_URL: Record<string, PanelDocState> = { ok: "approved", approved: "approved", pending: "pending", rejected: "rejected", no_document: "no_document" };
const DOC_TO_URL: Record<PanelDocState, string> = { approved: "ok", pending: "pending", rejected: "rejected", no_document: "no_document" };

const CHIP = "flex h-12 min-w-0 items-center gap-1.5 rounded-md border pl-2.5 pr-1.5 sm:w-40";

function chipText(r: NrPanelRow): string {
  if (r.band === "no_document") return "Sem comprovante";
  if (r.noExpiry) return "Sem vencimento";
  return r.expiresAt ? dateBR(r.expiresAt) : "Sem data";
}

function daysText(r: NrPanelRow): string {
  if (r.noExpiry) return "sem vencimento";
  if (r.daysLeft == null) return "";
  if (r.daysLeft < 0) return `venceu há ${-r.daysLeft} d`;
  if (r.daysLeft === 0) return "vence hoje";
  return `${r.daysLeft} d`;
}

export default function NrPanel() {
  const { hasAnyRole } = useAuth();
  const isManager = hasAnyRole(["admin", "manager"]);
  const navigate = useNavigate();
  const [sp, setSp] = useSearchParams();
  const [exporting, setExporting] = useState(false);

  const search = sp.get("q") ?? "";
  const typeCode = sp.get("nr") ?? "";
  const band = (normalizeExpiryBand(sp.get("faixa")) || LEGACY_EXPIRATION[sp.get("expiration") ?? ""] ||
    (sp.get("validity") === "unknown" ? "unknown" : "")) as ExpiryBand | "";
  const docState = (DOC_FROM_URL[sp.get("doc") ?? ""] ?? "") as PanelDocState | "";
  const validUntil = sp.get("ate") ?? "";
  const withinDays = sp.get("days") ? Number(sp.get("days")) || null : null;
  const presence = (["with", "without", "links"].includes(sp.get("pessoas") ?? "") ? sp.get("pessoas") : "all") as NrPresence;
  const onlyPending = presence === "links" && sp.get("pend") === "1";
  const includeTest = sp.get("teste") === "1";
  const page = Math.max(0, Number(sp.get("p") ?? 0) || 0);

  const set = (changes: Record<string, string | null>) =>
    setSp((prev) => {
      const next = new URLSearchParams(prev);
      if (!("p" in changes)) next.delete("p");
      for (const [k, v] of Object.entries(changes)) (v ? next.set(k, v) : next.delete(k));
      return next;
    }, { replace: true });
  const setBand = (b: ExpiryBand | "") => set({ faixa: b || null, expiration: null, validity: null, days: null });
  const hasFilters = !!(search || typeCode || band || docState || validUntil || withinDays || presence !== "all");
  const clear = () => setSp((prev) => (prev.get("teste") ? new URLSearchParams({ teste: "1" }) : new URLSearchParams()), { replace: true });

  const { data, isLoading, error } = useNrPanel();
  const { data: events } = useQuery({
    queryKey: ["nr-panel-events"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("events").select("id, name, end_date")
        .is("deleted_at", null).not("end_date", "is", null).order("end_date", { ascending: false }).limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });

  const allRows = useMemo(() => (includeTest ? [...(data?.rows ?? []), ...(data?.testRows ?? [])] : data?.rows ?? []), [data, includeTest]);
  const types = data?.types ?? [];
  const typeId = types.find((t) => t.code === typeCode)?.documentTypeId ?? (typeCode ? "__none" : "");
  const baseWorkers = useMemo(() => {
    const testIds = new Set((data?.testRows ?? []).map(r => r.workerId));
    return (data?.workers ?? []).filter(w => includeTest || !testIds.has(w.id));
  }, [data, includeTest]);
  const pendencies = useMemo(() => linkPendencies(data?.allocations ?? [], allRows), [data, allRows]);
  const linkIds = useMemo(() => new Set(pendencies.keys()), [pendencies]);
  const selectedWorkers = useMemo(() => selectNrWorkers(baseWorkers, allRows, presence, search, linkIds)
    .filter(w => !onlyPending || (pendencies.get(w.id)?.pending.length ?? 0) > 0), [baseWorkers, allRows, presence, search, linkIds, onlyPending, pendencies]);
  const withoutCount = useMemo(() => selectNrWorkers(baseWorkers, allRows, "without").length, [baseWorkers, allRows]);
  const linkPendingCount = useMemo(() => baseWorkers.filter(w => (pendencies.get(w.id)?.pending.length ?? 0) > 0).length, [baseWorkers, pendencies]);
  const showMissing = presence === "links" && !(band || docState || validUntil || withinDays);
  const missingOf = (workerId: string) => !showMissing ? [] : (pendencies.get(workerId)?.missing ?? [])
    .map(id => types.find(t => t.documentTypeId === id)).filter(t => t && (!typeId || t.documentTypeId === typeId)) as typeof types;
  const selectedIds = useMemo(() => new Set(selectedWorkers.map(w => w.id)), [selectedWorkers]);
  const presenceRows = useMemo(() => allRows.filter(r => selectedIds.has(r.workerId)), [allRows, selectedIds]);
  const filters = { search, typeId, band, docState, validUntil, withinDays };

  const beforeBand = useMemo(() => filterPanelRows(presenceRows, filters, { ignoreBand: true }), [presenceRows, search, typeId, docState, validUntil, withinDays]);
  const counts = useMemo(() => countBands(beforeBand), [beforeBand]);
  const rows = useMemo(() => filterPanelRows(presenceRows, filters), [presenceRows, search, typeId, band, docState, validUntil, withinDays]);

  const people = useMemo(() => {
    const map = new Map<string, { id: string; name: string; nickname: string | null; items: NrPanelRow[] }>();
    for (const r of rows) {
      const p = map.get(r.workerId) ?? { id: r.workerId, name: r.workerName, nickname: r.nickname, items: [] };
      p.items.push(r);
      map.set(r.workerId, p);
    }
    if (!(typeId || band || docState || validUntil || withinDays)) {
      for (const w of selectedWorkers) if (!map.has(w.id)) map.set(w.id, { id: w.id, name: w.full_name, nickname: w.nickname, items: [] });
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [rows, selectedWorkers, typeId, band, docState, validUntil, withinDays]);
  const pagePeople = people.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const { data: photos } = useWorkerPhotos(pagePeople.map((p) => p.id));

  async function runExport(kind: TableExportKind) {
    if (people.length === 0) { toast.info("Nada para exportar com os filtros atuais."); return; }
    setExporting(true);
    try {
      const blank = (p: typeof people[number], typeId: string, typeCode: string, typeName: string): NrPanelRow => ({
        key: `missing:${p.id}:${typeId}`, workerId: p.id, workerName: p.name, nickname: p.nickname,
        cpf: selectedWorkers.find(w => w.id === p.id)?.cpf ?? null, typeId, typeCode, typeName,
        category: "sst_nr", issuedAt: null, expiresAt: null, noExpiry: false, docState: "no_document", documentPath: null, band: "no_document", daysLeft: null,
      });
      const exportRows: NrPanelRow[] = people.flatMap(p => {
        const missing = missingOf(p.id).map(t => blank(p, t.documentTypeId, t.code, `${t.name} — falta no vínculo`));
        return p.items.length || missing.length ? [...p.items, ...missing] : [blank(p, "", "", "Nenhum documento cadastrado")];
      });
      const table = buildReportTable("nrs", REPORT_FIELDS.nrs.map((f) => f.key), exportRows);
      await exportTable(kind, { title: "Painel de SST", fileBase: "painel_sst", ...table });
      toast.success(`Exportação concluída — ${people.length} pessoa${people.length === 1 ? "" : "s"}.`);
    } catch (e: any) {
      toast.error(String(e?.message || "Falha ao exportar."));
    } finally { setExporting(false); }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        tone="menta"
        title="Painel de SST"
        description="Validade das NRs, exames e cursos de cada pessoa. Falta de documento só é apontada para quem está em vínculo ativo."
        actions={<>
          <Button asChild variant="outline" size="sm" className="gap-2">
            <Link to="/sst/pendencias"><AlertTriangle className="h-4 w-4" /> Pendências de SST</Link>
          </Button>
          {isManager && (
            <Button asChild variant="outline" size="sm" className="gap-2">
              <Link to="/sst/import"><Upload className="h-4 w-4" /> Importar planilha</Link>
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" className="gap-2" disabled={exporting}>
                {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Exportar
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={() => runExport("xlsx")}><Download className="mr-2 h-4 w-4" /> Planilha (.xlsx)</DropdownMenuItem>
              <DropdownMenuItem onClick={() => runExport("csv")}><Download className="mr-2 h-4 w-4" /> CSV (.csv)</DropdownMenuItem>
              <DropdownMenuItem onClick={() => runExport("pdf")}><FileText className="mr-2 h-4 w-4" /> PDF</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>}
      />

      <section aria-label="Faixas de vencimento" className="grid grid-cols-3 gap-2 sm:gap-3">
        {BAND_ORDER.map((b) => (
          <button
            key={b}
            type="button"
            data-testid={`band-${b}`}
            aria-pressed={band === b}
            onClick={() => setBand(band === b ? "" : b)}
            className={cn(
              "min-w-0 rounded-xl border px-2.5 py-4 text-left shadow-card transition-shadow hover:shadow-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:px-4",
              BAND_SURFACE[b], band === b && "ring-2 ring-primary",
            )}
          >
            <span className="tabular block font-heading text-3xl font-bold leading-none text-foreground">{isLoading ? "–" : counts[b]}</span>
            <span className="mt-2 block whitespace-nowrap text-[11px] font-semibold leading-4 text-foreground sm:text-sm">{BAND_LABEL[b]}</span>
            <span className={cn("mt-1 hidden text-xs font-medium sm:block", BAND_INK[b])}>{BAND_HINT[b]}</span>
          </button>
        ))}
      </section>

      <p className="text-xs leading-5 text-muted-foreground" aria-label="Legenda das cores">
        <span className="font-semibold text-nr-expired-foreground">Vermelho: vencido.</span>{" "}
        <span className="font-semibold text-nr-soon-foreground">Amarelo: vence de hoje até 60 dias.</span>{" "}
        <span className="font-semibold text-nr-safe-foreground">Verde: vence em mais de 60 dias.</span>{" "}
        Clique em um cartão para filtrar.
      </p>

      <section aria-label="Pendências de cadastro" className="grid grid-cols-2 gap-2 sm:gap-3">
        {([
          { key: "without", value: withoutCount, label: "Sem documento", hint: "Nenhum comprovante cadastrado", active: presence === "without", go: () => set({ pessoas: presence === "without" ? null : "without", pend: null }) },
          { key: "links", value: linkPendingCount, label: "Pendências de vínculo", hint: "Só vínculos ativos", active: onlyPending, go: () => set(onlyPending ? { pessoas: null, pend: null } : { pessoas: "links", pend: "1" }) },
        ]).map((c) => (
          <button key={c.key} type="button" data-testid={`summary-${c.key}`} aria-pressed={c.active} onClick={c.go}
            className={cn("flex min-w-0 flex-col items-start gap-1.5 rounded-xl border border-hairline bg-card px-2.5 py-3 sm:flex-row sm:items-center sm:gap-3 text-left shadow-card transition-shadow hover:shadow-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:px-4", c.active && "ring-2 ring-primary")}>
            <span className="tabular font-heading text-2xl font-bold leading-none text-foreground">{isLoading ? "–" : c.value}</span>
            <span className="min-w-0">
              <span className="block truncate text-[11px] font-semibold leading-4 text-foreground sm:text-sm">{c.label}</span>
              <span className="hidden truncate text-xs text-muted-foreground sm:block">{c.hint}</span>
            </span>
          </button>
        ))}
      </section>

      <FilterPanel>
        <Select value={presence} onValueChange={(v) => set({ pessoas: v === "all" ? null : v, pend: null, faixa: null, doc: null, nr: null, ate: null, days: null, expiration: null, validity: null })}>
          <SelectTrigger aria-label="Mostrar trabalhadores" className="w-full sm:max-w-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os trabalhadores</SelectItem>
            <SelectItem value="with">Com documento cadastrado</SelectItem>
            <SelectItem value="without">Sem documento cadastrado</SelectItem>
            <SelectItem value="links">Só vínculos ativos</SelectItem>
          </SelectContent>
        </Select>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="Buscar pessoa" placeholder="Buscar por nome, apelido ou CPF" value={search}
              onChange={(e) => set({ q: e.target.value || null })} className="pl-9" />
          </div>
          <Select value={typeCode || "__all"} onValueChange={(v) => set({ nr: v === "__all" ? null : v })}>
            <SelectTrigger aria-label="Documento"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">Todos os documentos</SelectItem>
              {types.map((t) => <SelectItem key={t.documentTypeId} value={t.code}>{t.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={docState || "__all"} onValueChange={(v) => set({ doc: v === "__all" ? null : DOC_TO_URL[v as PanelDocState] })}>
            <SelectTrigger aria-label="Comprovante"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">Todos os comprovantes</SelectItem>
              {(Object.keys(DOC_STATE_LABEL) as PanelDocState[]).map((d) => <SelectItem key={d} value={d}>{DOC_STATE_LABEL[d]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="grid min-w-0 grid-cols-1 items-end gap-3 rounded-lg bg-lavanda/30 p-3 sm:grid-cols-2">
          <div className="flex min-w-0 items-center gap-2 sm:col-span-2">
            <CalendarCheck className="h-4 w-4 shrink-0 text-uva" />
            <span className="text-sm font-semibold text-grafite">Válido até o fim do período</span>
          </div>
          <div className="min-w-0 space-y-1">
            <Label htmlFor="nr-ate" className="text-xs text-muted-foreground">Último dia</Label>
            <Input id="nr-ate" type="date" value={validUntil} onChange={(e) => set({ ate: e.target.value || null })} className="min-w-0 w-full" />
          </div>
          <div className="min-w-0 space-y-1">
            <Label className="block text-xs leading-5 text-muted-foreground">Ou use o último dia de um evento</Label>
            <Select value="" onValueChange={(v) => set({ ate: v })}>
              <SelectTrigger aria-label="Evento"><SelectValue placeholder="Escolher evento" /></SelectTrigger>
              <SelectContent>
                {(events ?? []).map((e) => <SelectItem key={e.id} value={e.end_date!}>{e.name} · termina em {dateBR(e.end_date)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <p className="min-w-0 text-xs leading-5 text-muted-foreground sm:col-span-2">
            Mostra só certificados aprovados que ainda valem nesse dia.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="text-sm text-muted-foreground" data-testid="nr-panel-count">
            <span className="tabular font-semibold text-grafite">{people.length}</span> {people.length === 1 ? "pessoa" : "pessoas"} ·{" "}
            <span className="tabular font-semibold text-grafite">{rows.length}</span> {rows.length === 1 ? "certificado" : "certificados"}
            {withinDays ? ` · vencendo em até ${withinDays} dias` : ""}
          </p>
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clear}><X className="mr-1 h-3 w-3" /> Limpar filtros</Button>
          )}
          <Link to="/sst/exigencias" className="text-sm text-primary underline-offset-4 hover:underline">Ver o que cada vínculo exige</Link>
          {isManager && (data?.testRows.length ?? 0) > 0 && (
            <div className="ml-auto inline-flex items-center gap-2">
              <FlaskConical className="h-3.5 w-3.5 text-muted-foreground" />
              <Switch id="nr-teste" checked={includeTest} onCheckedChange={(v) => set({ teste: v ? "1" : null })} />
              <Label htmlFor="nr-teste" className="text-xs text-muted-foreground">Incluir cadastros de teste</Label>
            </div>
          )}
        </div>
      </FilterPanel>

      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : error ? (
        <p className="rounded-xl border border-hairline bg-card p-8 text-center text-sm text-destructive shadow-card">
          Não foi possível carregar o painel agora. Tente novamente em instantes.
        </p>
      ) : people.length === 0 ? (
        <p className="rounded-xl border border-hairline bg-card p-8 text-center text-sm text-muted-foreground shadow-card">
          {presence === "links" && !search ? (onlyPending ? "Nenhuma pendência nos vínculos ativos." : "Nenhum trabalhador em vínculo ativo no momento.") : hasFilters ? "Nenhum resultado com esses filtros." : "Nenhum trabalhador cadastrado ainda."}
        </p>
      ) : (
        <>
          <ul className="overflow-hidden rounded-xl border border-hairline bg-card shadow-card">
            {pagePeople.map((p) => (
              <li
                key={p.id}
                data-testid="nr-panel-person"
                className="flex cursor-pointer flex-col gap-3 border-b border-hairline px-4 py-3.5 transition-colors last:border-b-0 hover:bg-lavanda/25 md:flex-row md:items-center md:gap-6"
                onClick={() => navigate(`/workers/${p.id}?tab=sst`)}
              >
                <div className="flex min-w-0 items-center gap-3 md:w-72 md:shrink-0">
                  <WorkerAvatar photo={photos?.[p.id]} name={p.name} />
                  <div className="min-w-0 flex-1">
                    <WorkerName workerId={p.id} name={p.name} className="w-full text-sm font-semibold leading-5 text-grafite" />
                    {p.nickname && <span className="block truncate text-sm font-semibold leading-5 text-destructive">{p.nickname}</span>}
                    {presence === "links" && pendencies.get(p.id) && <span className="block truncate text-xs leading-5 text-muted-foreground">{pendencies.get(p.id)!.links.join(" · ")}</span>}
                  </div>
                </div>
                <div className="grid min-w-0 flex-1 grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                  {p.items.length === 0 && missingOf(p.id).length === 0 && (
                    <span data-testid="sst-chip-empty" title="Nenhum documento cadastrado" className={cn(CHIP, "border-hairline bg-muted text-muted-foreground")}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold leading-4">Sem documento</span>
                        <span className="block truncate text-xs leading-4">Nenhum cadastrado</span>
                      </span>
                    </span>
                  )}
                  {p.items.map((r) => (
                    <span key={r.key} data-band={r.band} data-testid="sst-chip" title={[r.typeName, BAND_LABEL[r.band], daysText(r), DOC_STATE_LABEL[r.docState]].filter(Boolean).join(" · ")}
                      className={cn(CHIP, BAND_SURFACE[r.band], BAND_INK[r.band])}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold leading-4">{r.typeCode || r.typeName}</span>
                        <span className="tabular block truncate text-xs leading-4 opacity-90">{chipText(r)}</span>
                      </span>
                      {r.documentPath && <CertificatePreview path={r.documentPath} name={r.typeCode || r.typeName} />}
                    </span>
                  ))}
                  {missingOf(p.id).map((t) => (
                    <span key={t.documentTypeId} data-testid="sst-chip-missing" title={`${t.name} · exigido pelo vínculo ativo`}
                      className={cn(CHIP, "border-dashed border-nr-expired-foreground/40 bg-card text-nr-expired-foreground")}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold leading-4">{t.code || t.name}</span>
                        <span className="block truncate text-xs leading-4">Falta no vínculo</span>
                      </span>
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <TablePagination page={page} totalCount={people.length} pageSize={PAGE_SIZE} onPageChange={(p) => set({ p: p ? String(p) : null })} />
        </>
      )}
    </div>
  );
}

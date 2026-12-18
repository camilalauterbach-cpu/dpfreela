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
  BAND_LABEL, BAND_ORDER, DOC_STATE_LABEL, countBands, filterPanelRows, normalizeExpiryBand, selectNrWorkers, type NrPresence,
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
  const presence = (["with", "without"].includes(sp.get("pessoas") ?? "") ? sp.get("pessoas") : "all") as NrPresence;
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
  const selectedWorkers = useMemo(() => selectNrWorkers((data?.workers ?? []).filter(w => includeTest || !(data?.testRows ?? []).some(r => r.workerId === w.id)), allRows, presence, search), [data, allRows, presence, search, includeTest]);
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
      const exportRows: NrPanelRow[] = people.flatMap(p => p.items.length ? p.items : [{
        key: `missing:${p.id}`, workerId: p.id, workerName: p.name, nickname: p.nickname,
        cpf: selectedWorkers.find(w => w.id === p.id)?.cpf ?? null, typeId: "", typeCode: "", typeName: "Nenhuma NR cadastrada",
        category: "sst_nr", issuedAt: null, expiresAt: null, noExpiry: false, docState: "no_document", documentPath: null, band: "no_document", daysLeft: null,
      }]);
      const table = buildReportTable("nrs", REPORT_FIELDS.nrs.map((f) => f.key), exportRows);
      await exportTable(kind, { title: "Painel de NRs", fileBase: "painel_nrs", ...table });
      toast.success(`Exportação concluída — ${people.length} pessoa${people.length === 1 ? "" : "s"}.`);
    } catch (e: any) {
      toast.error(String(e?.message || "Falha ao exportar."));
    } finally { setExporting(false); }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        tone="menta"
        title="Painel de NRs"
        description="Vencimentos de NRs, exames e cursos de longa validade. Veja quem está pronto para cada período; o envio de certificados é feito na ficha de cada pessoa."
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

      {!isLoading && counts.no_document > 0 && <button type="button" className="text-left text-sm text-muted-foreground underline-offset-4 hover:underline" onClick={() => setBand("no_document")}>
        {counts.no_document} registros sem comprovante · validade não aceita
      </button>}

      {!isLoading && (counts.unknown > 0 || counts.no_expiry > 0) && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
          {counts.unknown > 0 && (
            <span>
              <button type="button" className="font-medium text-grafite underline-offset-4 hover:underline" onClick={() => setBand("unknown")}>
                {counts.unknown} sem data de vencimento informada
              </button>{" "}
              · <Link to="/sst/pendencias" className="text-primary underline-offset-4 hover:underline">resolver em Pendências de SST</Link>
            </span>
          )}
          {counts.no_expiry > 0 && (
            <button type="button" className="font-medium text-grafite underline-offset-4 hover:underline" onClick={() => setBand("no_expiry")}>
              {counts.no_expiry} sem vencimento
            </button>
          )}
        </div>
      )}

      <FilterPanel>
        <Select value={presence} onValueChange={(v) => set({ pessoas: v === "all" ? null : v, faixa: null, doc: null, nr: null, ate: null, days: null, expiration: null, validity: null })}>
          <SelectTrigger aria-label="Mostrar trabalhadores" className="w-full sm:max-w-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os trabalhadores</SelectItem>
            <SelectItem value="with">Com comprovante de NR</SelectItem>
            <SelectItem value="without">Sem comprovante de NR</SelectItem>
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

        <div className="flex flex-col gap-3 rounded-lg bg-lavanda/30 p-3 md:flex-row md:items-end">
          <div className="flex items-center gap-2 md:pb-2">
            <CalendarCheck className="h-4 w-4 shrink-0 text-uva" />
            <span className="text-sm font-semibold text-grafite">Válido até o fim do período</span>
          </div>
          <div className="space-y-1">
            <Label htmlFor="nr-ate" className="text-xs text-muted-foreground">Último dia</Label>
            <Input id="nr-ate" type="date" value={validUntil} onChange={(e) => set({ ate: e.target.value || null })} className="md:w-44" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <Label className="text-xs text-muted-foreground">Ou use o último dia de um evento</Label>
            <Select value="" onValueChange={(v) => set({ ate: v })}>
              <SelectTrigger aria-label="Evento"><SelectValue placeholder="Escolher evento" /></SelectTrigger>
              <SelectContent>
                {(events ?? []).map((e) => <SelectItem key={e.id} value={e.end_date!}>{e.name} · termina em {dateBR(e.end_date)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <p className="text-xs leading-5 text-muted-foreground md:max-w-[15rem] md:pb-1">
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
          {hasFilters ? "Nenhum certificado encontrado com esses filtros." : "Nenhum certificado de longa validade cadastrado ainda. Eles entram aqui assim que são lançados na ficha do trabalhador."}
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
                  </div>
                </div>
                <div className="flex flex-1 flex-wrap gap-2">
                  {p.items.length === 0 && <span className="rounded-md border border-hairline bg-muted px-3 py-2 text-sm text-muted-foreground">Nenhuma NR cadastrada</span>}
                  {p.items.map((r) => (
                    <span key={r.key} data-band={r.band} title={`${r.typeName} · ${BAND_LABEL[r.band]} · ${DOC_STATE_LABEL[r.docState]}`}
                      className={cn("inline-flex items-center gap-2 rounded-md border px-2.5 py-1 text-[13px] leading-5", BAND_SURFACE[r.band], BAND_INK[r.band])}>
                      <span className="font-semibold">{r.typeCode || r.typeName}</span>
                      <span className="tabular opacity-90">{r.band === "no_document" ? "Sem comprovante" : r.noExpiry ? "—" : r.expiresAt ? dateBR(r.expiresAt) : "sem data"}</span>
                      {r.band !== "no_document" && (r.noExpiry || r.expiresAt) && <span className="tabular text-xs opacity-75">{daysText(r)}</span>}
                      {r.docState !== "approved" && r.docState !== "no_document" && <span className="rounded bg-card/70 px-1 text-[11px] font-medium text-grafite">{DOC_STATE_LABEL[r.docState]}</span>}
                      {r.documentPath && <CertificatePreview path={r.documentPath} name={r.typeCode || r.typeName} />}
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

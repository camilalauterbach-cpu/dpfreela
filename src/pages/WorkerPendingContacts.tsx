// Raio-x de pendências por pessoa: reúne num só lugar tudo o que falta em cada
// cadastro (campos obrigatórios + documentos obrigatórios do RPC canônico).
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { computeFieldCompleteness, FIELD_LABELS } from "@/lib/worker-completeness";
import type { WorkerCompletionResult } from "@/hooks/useWorkerCompletion";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TablePagination } from "@/components/TablePagination";
import { WorkerAvatar } from "@/components/workers/WorkerAvatar";
import { WorkerName } from "@/components/workers/WorkerName";
import { useWorkerPhotos } from "@/hooks/useWorkerPhotos";
import { Loader2, Search, ArrowLeft, Pencil } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PageHeader } from "@/components/layout/PageHeader";
import { FilterPanel } from "@/components/layout/FilterPanel";

const PAGE_SIZE = 20;
const DOC_REASON: Record<string, string> = { ausente: "não enviado", vencido: "vencido", rejeitado: "rejeitado" };
const CONTACT = new Set(["phone_main", "email", "address", "neighborhood", "city", "state", "zip_code"]);

const SLOTS = 3;
const BOX = "flex h-[4.25rem] w-full min-w-0 flex-col rounded-lg border border-hairline bg-background/65 p-3 text-left lg:h-[7.5rem] lg:p-3.5";
const LINE = "h-[1.375rem] truncate text-sm leading-[1.375rem]";

/**
 * Quadro de altura fixa. Em telas largas mostra até três linhas; nas estreitas,
 * uma linha e o contador. O clique abre a lista completa.
 */
function PendencyBox({ title, items, loading }: { title: string; items: string[]; loading: boolean }) {
  const heading = (
    <div className="mb-1 flex items-center justify-between gap-2 lg:mb-2">
      <p className="truncate text-xs font-semibold leading-4 text-uva">{title}</p>
      {!loading && items.length > 1 && (
        <span className="tabular shrink-0 rounded-full bg-lavanda/60 px-1.5 text-[11px] font-semibold leading-4 text-uva lg:hidden">+{items.length - 1}</span>
      )}
    </div>
  );
  if (loading) return <div className={BOX} data-testid="pendency-box">{heading}<Loader2 className="h-4 w-4 animate-spin" /></div>;
  if (!items.length) return <div className={BOX} data-testid="pendency-box">{heading}<p className={`${LINE} text-muted-foreground`}>Em dia</p></div>;
  const shown = items.length > SLOTS ? items.slice(0, SLOTS - 1) : items;
  const extra = items.length - shown.length;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" data-testid="pendency-box" aria-label={`${title}: ver ${items.length} pendência${items.length === 1 ? "" : "s"}`}
          className={`${BOX} cursor-pointer transition-colors hover:border-uva/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}>
          {heading}
          <p className={`${LINE} lg:hidden`}>• {items[0]}</p>
          <ul className="hidden min-w-0 lg:block">
            {shown.map((i) => <li key={i} className={LINE}>• {i}</li>)}
            {extra > 0 && <li className={`${LINE} font-medium text-primary`}>+{extra} pendências</li>}
          </ul>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={12} className="w-72 max-w-[calc(100vw-2rem)] border-hairline shadow-raised">
        <p className="text-xs font-semibold text-uva">{title}</p>
        <ul className="mt-2 space-y-1 text-sm">{items.map((i) => <li key={i} className="break-words">• {i}</li>)}</ul>
      </PopoverContent>
    </Popover>
  );
}

type Row = { id: string; full_name: string; nickname: string | null; registration_status: string; fields: string[] };

export default function WorkerPendingContacts() {
  const [params, setParams] = useSearchParams();
  const search = params.get("busca") || "";
  const page = Number(params.get("pagina") || "1");
  const update = (next: Record<string, string>) => setParams((prev) => {
    const p = new URLSearchParams(prev);
    Object.entries(next).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    if (!("pagina" in next)) p.delete("pagina");
    return p;
  }, { replace: true });

  const all = useQuery({
    queryKey: ["worker-pendencies-xray"],
    staleTime: 120_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("workers").select("*").is("deleted_at", null).order("full_name");
      if (error) throw error;
      return (data ?? []).map((w: any): Row => ({
        id: w.id, full_name: w.full_name, nickname: w.nickname, registration_status: w.registration_status,
        fields: computeFieldCompleteness(w).missingRequired as string[],
      })).filter((r) => r.fields.length || r.registration_status !== "complete");
    },
  });

  const term = search.trim().toLowerCase();
  const filtered = (all.data ?? []).filter((r) => !term || r.full_name.toLowerCase().includes(term) || (r.nickname ?? "").toLowerCase().includes(term));
  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const docIds = pageRows.filter((r) => r.registration_status !== "complete").map((r) => r.id);
  const photos = useWorkerPhotos(pageRows.map((r) => r.id));

  const docs = useQuery({
    queryKey: ["worker-pendencies-docs", docIds],
    enabled: docIds.length > 0,
    staleTime: 120_000,
    queryFn: async () => {
      const out: Record<string, WorkerCompletionResult["missing"]> = {};
      await Promise.all(docIds.map(async (id) => {
        const { data } = await supabase.rpc("evaluate_worker_registration_completion" as any, { p_worker_id: id } as any);
        out[id] = (data as unknown as WorkerCompletionResult)?.missing ?? [];
      }));
      return out;
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        tone="pessego"
        title="Cadastros pendentes"
        description="Raio-x por pessoa: dados pessoais, contato, endereço e documentos reunidos em uma única leitura."
        actions={<Button variant="outline" asChild>
          <Link to="/workers"><ArrowLeft className="mr-2 h-4 w-4" />Trabalhadores</Link>
        </Button>}
      />

      <FilterPanel>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Buscar por nome ou apelido" value={search}
          onChange={(e) => update({ busca: e.target.value })} />
      </div>
      </FilterPanel>

      {all.isLoading ? (
        <div className="flex justify-center p-8"><Loader2 className="h-6 w-6 animate-spin" /></div>
      ) : all.error ? (
        <p className="p-8 text-center text-destructive">Não foi possível carregar as pendências.</p>
      ) : !pageRows.length ? (
        <p className="p-8 text-center text-muted-foreground">Nenhum cadastro pendente.</p>
      ) : (
        <div className="space-y-3">
          {pageRows.map((w) => {
            const personal = w.fields.filter((f) => !CONTACT.has(f));
            const contact = w.fields.filter((f) => CONTACT.has(f));
            const missingDocs = docs.data?.[w.id] ?? [];
            const docsLoading = w.registration_status !== "complete" && docs.isLoading;
            const total = w.fields.length + missingDocs.length;
            const groups: [string, string[]][] = [
              ["Dados pessoais", personal.map((f) => FIELD_LABELS[f] ?? f)],
              ["Contato e endereço", contact.map((f) => FIELD_LABELS[f] ?? f)],
              ["Documentos", missingDocs.map((d) => `${d.name} (${DOC_REASON[d.reason] ?? d.reason})`)],
            ];
            return (
              <Card key={w.id} data-testid="pendency-card" className="overflow-hidden border-l-2 border-l-uva">
                <CardContent className="space-y-4 p-4 sm:p-5">
                  <div className="flex min-h-[3.75rem] items-center gap-3 sm:min-h-12">
                    <WorkerAvatar name={w.full_name} photo={photos.data?.[w.id]} />
                    <div className="min-w-0 flex-1">
                      <WorkerName workerId={w.id} name={w.full_name} className="w-full font-semibold leading-snug" />
                      {w.nickname && <p className="text-sm text-destructive">{w.nickname}</p>}
                      <p className="mt-0.5 text-xs font-medium text-muted-foreground sm:hidden">
                        {docsLoading ? "…" : `${total} pendência${total === 1 ? "" : "s"}`}
                      </p>
                    </div>
                    <Badge variant="outline" className="tabular hidden w-[7.5rem] shrink-0 justify-center whitespace-nowrap border-destructive/40 text-destructive sm:inline-flex">
                      {docsLoading ? "…" : `${total} pendência${total === 1 ? "" : "s"}`}
                    </Badge>
                    <Button size="sm" variant="outline" className="shrink-0" asChild>
                      <Link to={`/workers/${w.id}/edit`}><Pencil className="h-4 w-4 sm:mr-1" /><span className="hidden sm:inline">Completar</span></Link>
                    </Button>
                  </div>
                  <div className="grid gap-2 lg:grid-cols-3 lg:gap-3">
                    {groups.map(([title, items]) => (
                      <PendencyBox key={title} title={title} items={items} loading={title === "Documentos" && docsLoading} />
                    ))}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      <p className="text-sm text-muted-foreground">{filtered.length} pessoa(s) com pendência.</p>
      <TablePagination page={page} totalCount={filtered.length} pageSize={PAGE_SIZE}
        onPageChange={(p) => update({ pagina: String(p) })} />
    </div>
  );
}

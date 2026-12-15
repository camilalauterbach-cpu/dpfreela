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
import { PageHeader } from "@/components/layout/PageHeader";
import { FilterPanel } from "@/components/layout/FilterPanel";

const PAGE_SIZE = 20;
const DOC_REASON: Record<string, string> = { ausente: "não enviado", vencido: "vencido", rejeitado: "rejeitado" };
const CONTACT = new Set(["phone_main", "email", "address", "neighborhood", "city", "state", "zip_code"]);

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
                  <div className="flex items-center gap-3">
                    <WorkerAvatar name={w.full_name} photo={photos.data?.[w.id]} />
                    <div className="min-w-0 flex-1">
                      <WorkerName workerId={w.id} name={w.full_name} className="w-full font-semibold leading-snug" />
                      {w.nickname && <p className="text-sm text-destructive">{w.nickname}</p>}
                      <p className="mt-0.5 text-xs font-medium text-muted-foreground sm:hidden">
                        {docsLoading ? "…" : `${total} pendência${total === 1 ? "" : "s"}`}
                      </p>
                    </div>
                    <Badge variant="outline" className="hidden border-destructive/40 text-destructive sm:inline-flex">
                      {docsLoading ? "…" : `${total} pendência${total === 1 ? "" : "s"}`}
                    </Badge>
                    <Button size="sm" variant="outline" asChild>
                      <Link to={`/workers/${w.id}/edit`}><Pencil className="h-4 w-4 sm:mr-1" /><span className="hidden sm:inline">Completar</span></Link>
                    </Button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {groups.map(([title, items]) => (
                      <div key={title} className="rounded-lg border border-hairline bg-background/65 p-3.5">
                        <p className="mb-2 text-xs font-semibold text-uva">{title}</p>
                        {title === "Documentos" && docsLoading ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : items.length ? (
                          <ul className="space-y-1 text-sm">{items.map((i) => <li key={i}>• {i}</li>)}</ul>
                        ) : (
                          <p className="text-sm text-muted-foreground">Em dia</p>
                        )}
                      </div>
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

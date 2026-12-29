import { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchLinkComplianceList, useLinkComplianceList } from "@/hooks/useLinkComplianceList";
import { TablePagination } from "@/components/TablePagination";
import { toast } from "sonner";
import type { ComplianceOverall } from "@/hooks/useLinkCompliance";
import { OVERALL_LABEL } from "@/hooks/useLinkCompliance";
import { ComplianceBadge } from "@/components/compliance/ComplianceBadge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/PageHeader";
import { WorkerName } from "@/components/workers/WorkerName";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Download, FileSpreadsheet, Search, X, Loader2 } from "lucide-react";
import {
  exportComplianceCSV, exportComplianceXLSX,
} from "@/lib/compliance-export";

const OVERALL_OPTIONS: { value: ComplianceOverall; label: string }[] = [
  { value: "apto", label: OVERALL_LABEL.apto },
  { value: "atencao", label: OVERALL_LABEL.atencao },
  { value: "bloqueado", label: OVERALL_LABEL.bloqueado },
];

export default function Compliance() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();

  const compliance = (params.get("compliance") as ComplianceOverall | null) || null;
  const doc = params.get("doc") || null;
  const jobRoleId = params.get("job_role_id") || null;
  const search = params.get("q") || "";
  const page = Math.max(0, Number(params.get("page")) || 0);
  const [exporting, setExporting] = useState(false);

  const setParam = (k: string, v: string | null) => {
    const next = new URLSearchParams(params);
    if (k !== "page") next.delete("page");
    if (v == null || v === "") next.delete(k);
    else next.set(k, v);
    setParams(next, { replace: true });
  };

  const clearAll = () => setParams({}, { replace: true });

  const { data: jobRoles } = useQuery({
    queryKey: ["job-roles-select"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("job_roles")
        .select("id, name")
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: docTypes } = useQuery({
    queryKey: ["doc-types-select"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("document_types")
        .select("code, name")
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: result, isLoading, isFetching, isError, refetch } = useLinkComplianceList({
    compliance,
    doc,
    jobRoleId,
    search,
    limit: 20,
    offset: page * 20,
  });

  const items = result?.items ?? [];
  const hasFilters = !!(compliance || doc || jobRoleId || search);

  const exportAll = async (format: "csv" | "xlsx") => {
    setExporting(true);
    try {
      const all = [];
      for (let offset = 0; ; ) {
        const batch = await fetchLinkComplianceList({ compliance, doc, jobRoleId, search, limit: 200, offset });
        all.push(...batch.items);
        offset += batch.items.length;
        if (offset >= batch.total) break;
        if (!batch.items.length) throw new Error("Leitura incompleta");
      }
      if (format === "csv") exportComplianceCSV(all);
      else await exportComplianceXLSX(all);
    } catch {
      toast.error("Não foi possível exportar a conformidade. Tente novamente.");
    } finally { setExporting(false); }
  };

  // Reset scroll on filter change
  useEffect(() => { window.scrollTo(0, 0); }, [compliance, doc, jobRoleId]);

  return (
    <div className="space-y-6">
      <PageHeader
        tone="menta"
        title="Conformidade documental"
        description={`${result?.total ?? 0} vínculos ativos encontrados · vínculos encerrados não entram nesta avaliação`}
        onBack={() => navigate("/")}
        backLabel="Voltar ao painel"
        actions={<>
          <Button size="sm" variant="outline" onClick={() => navigate("/workers")}>Todos os trabalhadores</Button>
          <Button size="sm" variant="outline" onClick={() => exportAll("csv")} disabled={!items.length || exporting}>
            <Download className="mr-1 h-4 w-4" /> CSV
          </Button>
          <Button size="sm" variant="outline" onClick={() => exportAll("xlsx")} disabled={!items.length || exporting}>
            <FileSpreadsheet className="mr-1 h-4 w-4" /> Excel
          </Button>
        </>}
      />

      <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar trabalhador ou cargo…"
            value={search}
            onChange={(e) => setParam("q", e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={compliance ?? "all"} onValueChange={(v) => setParam("compliance", v === "all" ? null : v)}>
          <SelectTrigger className="w-full sm:w-[150px]">
            <SelectValue placeholder="Conformidade" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas</SelectItem>
            {OVERALL_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={jobRoleId ?? "all"} onValueChange={(v) => setParam("job_role_id", v === "all" ? null : v)}>
          <SelectTrigger className="w-full sm:w-[200px]">
            <SelectValue placeholder="Cargo" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os cargos</SelectItem>
            {jobRoles?.map((r) => (
              <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={doc ?? "all"} onValueChange={(v) => setParam("doc", v === "all" ? null : v)}>
          <SelectTrigger className="w-full sm:w-[200px]">
            <SelectValue placeholder="Documento" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os documentos</SelectItem>
            {docTypes?.map((d) => (
              <SelectItem key={d.code} value={d.code}>{d.code} — {d.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearAll}>
            <X className="mr-1 h-3 w-3" /> Limpar
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
        </div>
      ) : isError ? (
        <div className="rounded-lg border border-destructive/30 p-4 text-sm" role="alert">
          Não foi possível carregar os vínculos ativos.
          <Button variant="outline" size="sm" className="ml-2" onClick={() => refetch()}>Tentar novamente</Button>
        </div>
      ) : !items.length ? (
        <p className="py-8 text-center text-muted-foreground">
          Nenhum vínculo ativo encontrado com os filtros atuais.
        </p>
      ) : (
        <div className="border rounded-lg overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[55%] sm:w-[40%]">Trabalhador</TableHead>
                <TableHead className="hidden sm:table-cell sm:w-[25%]">Cargo</TableHead>
                <TableHead className="text-center">Conformidade</TableHead>
                <TableHead className="hidden md:table-cell text-center">Docs</TableHead>
                <TableHead className="hidden lg:table-cell text-center">% Válidos</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((it) => (
                <TableRow
                  key={it.link_id}
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => navigate(`/workers/${it.worker_id}`)}
                >
                  <TableCell className="max-w-0 font-medium">
                    <div>
                      <WorkerName workerId={it.worker_id} name={it.worker_name} className="w-full text-sm font-medium" />
                      <p className="text-xs text-muted-foreground sm:hidden">
                        {it.job_role_name ?? "—"}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell max-w-0 text-sm">
                    <span className="block truncate" title={it.job_role_name ?? undefined}>{it.job_role_name ?? "—"}</span>
                  </TableCell>
                  <TableCell className="text-center">
                    <ComplianceBadge overall={it.overall} />
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-center text-xs tabular-nums">
                    {it.score.valid}/{it.score.required}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell text-center text-sm font-semibold tabular-nums">
                    {it.score.percent.toFixed(0)}%
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <TablePagination page={page} pageSize={20} totalCount={result?.total ?? 0} onPageChange={(p) => setParam("page", p ? String(p) : null)} />

      {isFetching && !isLoading && (
        <div className="flex justify-center text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
        </div>
      )}
    </div>
  );
}
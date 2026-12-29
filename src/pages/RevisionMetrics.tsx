// Dashboard: agrega telemetria de revisões canônicas de worker_documents
// (commits, lock_acquired, idempotent_hit) por dia e por document_type.
// Fonte: RPC public.get_revision_metrics_daily. Restrito a admin/manager.
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Navigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader2, X } from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface MetricRow {
  day: string;
  document_type_id: string | null;
  document_type_code: string | null;
  document_type_name: string | null;
  worker_id?: string | null;
  worker_name?: string | null;
  worker_cpf?: string | null;
  commits_count: number;
  completed_calls_with_lock: number;
  idempotent_hit_count: number;
  avg_lock_wait_ms: number | null;
  max_lock_wait_ms: number | null;
}

function toDateInput(date: Date) {
  return format(date, "yyyy-MM-dd");
}

export default function RevisionMetrics() {
  const { hasAnyRole, loading } = useAuth();
  const canView = hasAnyRole(["admin", "manager"]);

  const defaultFrom = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return toDateInput(d);
  }, []);
  const defaultTo = useMemo(() => toDateInput(new Date()), []);

  const [from, setFrom] = useState<string>(defaultFrom);
  const [to, setTo] = useState<string>(defaultTo);
  const [documentTypeId, setDocumentTypeId] = useState<string>("");
  const [groupByWorker, setGroupByWorker] = useState<boolean>(false);
  const [workerId, setWorkerId] = useState<string>("");
  const [workerSearch, setWorkerSearch] = useState<string>("");
  const [workerPopoverOpen, setWorkerPopoverOpen] = useState(false);

  const workersQ = useQuery({
    queryKey: ["revision-metrics", "workers", workerSearch],
    enabled: canView && groupByWorker && workerPopoverOpen,
    queryFn: async () => {
      let q = supabase
        .from("workers")
        .select("id, full_name, cpf")
        .is("deleted_at", null)
        .order("full_name")
        .limit(20);
      if (workerSearch.trim()) q = q.ilike("full_name", `%${workerSearch.trim()}%`);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });

  const docTypesQ = useQuery({
    queryKey: ["revision-metrics", "document-types"],
    enabled: canView,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("document_types")
        .select("id, code, name")
        .order("code");
      if (error) throw error;
      return data ?? [];
    },
  });

  const metricsQ = useQuery({
    queryKey: ["revision-metrics", from, to, documentTypeId, groupByWorker, workerId],
    enabled: canView && !!from && !!to,
    queryFn: async () => {
      const rpcName = groupByWorker
        ? "get_revision_metrics_daily_by_worker"
        : "get_revision_metrics_daily";
      const params: Record<string, unknown> = {
        p_from: from,
        p_to: to,
        p_document_type_id: documentTypeId ? documentTypeId : null,
      };
      if (groupByWorker) params.p_worker_id = workerId ? workerId : null;
      const { data, error } = await (supabase.rpc as any)(rpcName, params);
      if (error) throw error;
      return ((data ?? []) as unknown) as MetricRow[];
    },
  });

  const selectedWorkerLabel = useMemo(() => {
    if (!workerId) return "";
    const row = (metricsQ.data ?? []).find((r) => r.worker_id === workerId);
    return row?.worker_name ?? "";
  }, [workerId, metricsQ.data]);

  const totals = useMemo(() => {
    const rows = metricsQ.data ?? [];
    return rows.reduce(
      (acc, r) => {
        acc.commits += Number(r.commits_count ?? 0);
        acc.locks += Number(r.completed_calls_with_lock ?? 0);
        acc.idempotent += Number(r.idempotent_hit_count ?? 0);
        if (r.max_lock_wait_ms != null) {
          acc.maxWait = Math.max(acc.maxWait, Number(r.max_lock_wait_ms));
        }
        return acc;
      },
      { commits: 0, locks: 0, idempotent: 0, maxWait: 0 }
    );
  }, [metricsQ.data]);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!canView) return <Navigate to="/" replace />;

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-semibold">Métricas de revisões</h1>
        <p className="text-sm text-muted-foreground">
          Contagens diárias de commits, chamadas concluídas com lock e idempotent hits por tipo de documento.
          Filtro e agrupamento no fuso <span className="font-mono">America/Sao_Paulo</span>.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filtros</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-4">
          <div className="space-y-2">
            <Label htmlFor="from">De</Label>
            <Input id="from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="to">Até</Label>
            <Input id="to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>Tipo de documento</Label>
            <Select
              value={documentTypeId || "all"}
              onValueChange={(v) => setDocumentTypeId(v === "all" ? "" : v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {(docTypesQ.data ?? []).map((dt: any) => (
                  <SelectItem key={dt.id} value={dt.id}>
                    {dt.code} — {dt.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex items-center justify-between py-4">
          <div>
            <Label htmlFor="group-by-worker" className="text-sm font-medium">
              Agrupar por trabalhador
            </Label>
            <p className="text-xs text-muted-foreground">
              Detalha as contagens por <code>worker_id</code> além de dia e tipo de documento.
            </p>
          </div>
          <Switch
            id="group-by-worker"
            checked={groupByWorker}
            onCheckedChange={(v) => {
              setGroupByWorker(v);
              if (!v) setWorkerId("");
            }}
          />
        </CardContent>
      </Card>

      {groupByWorker && (
        <Card>
          <CardContent className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Label className="text-sm font-medium">Filtrar trabalhador</Label>
              <p className="text-xs text-muted-foreground">
                Opcional. Deixe vazio para agregar todos os trabalhadores.
              </p>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Popover open={workerPopoverOpen} onOpenChange={setWorkerPopoverOpen}>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full max-w-[280px] justify-start truncate">
                    {workerId
                      ? selectedWorkerLabel || "Trabalhador selecionado"
                      : "Buscar trabalhador…"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[320px] max-w-[calc(100vw-2rem)] p-0" align="end">
                  <Command shouldFilter={false}>
                    <CommandInput
                      placeholder="Digite o nome…"
                      value={workerSearch}
                      onValueChange={setWorkerSearch}
                    />
                    <CommandList>
                      {workersQ.isLoading ? (
                        <div className="flex justify-center py-3">
                          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                        </div>
                      ) : (
                        <>
                          <CommandEmpty>Nenhum trabalhador encontrado.</CommandEmpty>
                          <CommandGroup>
                            {(workersQ.data ?? []).map((w: any) => (
                              <CommandItem
                                key={w.id}
                                value={w.id}
                                onSelect={() => {
                                  setWorkerId(w.id);
                                  setWorkerPopoverOpen(false);
                                }}
                              >
                                {w.full_name}
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </>
                      )}
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              {workerId && (
                <Button variant="ghost" size="icon" onClick={() => setWorkerId("")}>
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Commits</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold">{totals.commits}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Chamadas c/ lock</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold">{totals.locks}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Idempotent hits</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold">{totals.idempotent}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Máx. lock wait (ms)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold">{totals.maxWait || "—"}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Séries diárias</CardTitle>
        </CardHeader>
        <CardContent>
          {metricsQ.isLoading ? (
            <div className="flex justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : metricsQ.error ? (
            <p className="text-sm text-destructive">
              Erro ao carregar métricas: {(metricsQ.error as Error).message}
            </p>
          ) : (metricsQ.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum evento no período selecionado.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Dia</TableHead>
                    <TableHead>Tipo</TableHead>
                    {groupByWorker && <TableHead>Trabalhador</TableHead>}
                    <TableHead className="text-right">Commits</TableHead>
                    <TableHead className="text-right">Chamadas c/ lock</TableHead>
                    <TableHead className="text-right">Idempotent</TableHead>
                    <TableHead className="text-right">Avg wait (ms)</TableHead>
                    <TableHead className="text-right">Max wait (ms)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(metricsQ.data ?? []).map((row, idx) => (
                    <TableRow
                      key={`${row.day}-${row.document_type_id ?? "null"}-${row.worker_id ?? "no-worker"}-${idx}`}
                    >
                      <TableCell className="font-mono text-xs">{row.day}</TableCell>
                      <TableCell>
                        {row.document_type_code ? (
                          <div className="flex flex-col">
                            <Badge variant="secondary" className="w-fit">{row.document_type_code}</Badge>
                            <span className="text-xs text-muted-foreground">{row.document_type_name}</span>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">— sem tipo —</span>
                        )}
                      </TableCell>
                      {groupByWorker && (
                        <TableCell>
                          {row.worker_id ? (
                            <div className="flex flex-col">
                              <span className="text-sm">{row.worker_name ?? "—"}</span>
                              {row.worker_cpf && (
                                <span className="text-xs text-muted-foreground">{row.worker_cpf}</span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">— sem worker —</span>
                          )}
                        </TableCell>
                      )}
                      <TableCell className="text-right">{row.commits_count}</TableCell>
                      <TableCell className="text-right">{row.completed_calls_with_lock}</TableCell>
                      <TableCell className="text-right">{row.idempotent_hit_count}</TableCell>
                      <TableCell className="text-right">{row.avg_lock_wait_ms ?? "—"}</TableCell>
                      <TableCell className="text-right">{row.max_lock_wait_ms ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
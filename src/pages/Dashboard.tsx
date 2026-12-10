import { useNavigate, useSearchParams } from "react-router-dom";
import { overlapsPeriod, countByStatus, presetPeriod, type Period } from "@/lib/dashboard-period";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, Calendar, Building2, Link2, Eye, AlertCircle, RefreshCw, ShieldAlert } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { InstallAppBanner } from "@/components/InstallAppBanner";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useSstAlertCounts } from "@/hooks/useSstQualifications";
import { DocumentComplianceSection } from "@/components/dashboard/DocumentComplianceSection";

export default function Dashboard() {
  const { hasAnyRole } = useAuth();
  const navigate = useNavigate();
  const isViewerOnly = hasAnyRole(["viewer"]) && !hasAnyRole(["admin", "manager", "operator"]);

  const [params, setParams] = useSearchParams();
  const preset = params.get("periodo") || "tudo";
  const period: Period = preset === "personalizado"
    ? { from: params.get("de") || null, to: params.get("ate") || null }
    : presetPeriod(preset);
  const setParam = (next: Record<string, string>) => setParams((prev) => {
    const p = new URLSearchParams(prev);
    Object.entries(next).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    return p;
  }, { replace: true });

  const { data: counts, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["dashboard-counts"],
    queryFn: async () => {
      const [workers, companies, events, links] = await Promise.all([
        supabase.from("workers").select("id", { count: "exact", head: true }).is("deleted_at", null),
        supabase.from("companies").select("id", { count: "exact", head: true }).is("deleted_at", null),
        supabase.from("events").select("status, start_date, end_date").is("deleted_at", null),
        supabase.from("link_groups").select("status, hire_date, end_date").is("deleted_at", null),
      ]);
      const firstError = workers.error || events.error || companies.error || links.error;
      if (firstError) throw firstError;
      return {
        workers: workers.count ?? 0,
        companies: companies.count ?? 0,
        events: events.data ?? [],
        links: links.data ?? [],
      };
    },
    staleTime: 0,
    gcTime: 5 * 60 * 1000,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });

  const evByStatus = countByStatus((counts?.events ?? []).filter((e) => overlapsPeriod(e.start_date, e.end_date, period)));
  const lkByStatus = countByStatus((counts?.links ?? []).filter((l) => overlapsPeriod(l.hire_date, l.end_date, period)));
  const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

  const totals = [
    { key: "workers", label: "Trabalhadores cadastrados", value: counts?.workers, icon: Users, href: "/workers", color: "text-blue-600 dark:text-blue-400", bg: "bg-blue-50 dark:bg-blue-950/30" },
    { key: "companies", label: "Empresas cadastradas", value: counts?.companies, icon: Building2, href: "/companies", color: "text-amber-600 dark:text-amber-400", bg: "bg-amber-50 dark:bg-amber-950/30" },
  ];
  const breakdowns = [
    { key: "links", title: "Vínculos", icon: Link2, href: "/links", total: sum(lkByStatus), rows: [
      { label: "Ativos", value: lkByStatus.active ?? 0, status: "active" },
      { label: "Concluídos", value: lkByStatus.completed ?? 0, status: "completed" },
      { label: "Encerrados", value: lkByStatus.terminated ?? 0, status: "terminated" },
      { label: "Rascunho / suspensos / cancelados", value: (lkByStatus.draft ?? 0) + (lkByStatus.suspended ?? 0) + (lkByStatus.cancelled ?? 0), status: "" },
    ] },
    { key: "events", title: "Eventos", icon: Calendar, href: "/events", total: sum(evByStatus), rows: [
      { label: "Planejados", value: (evByStatus.planned ?? 0) + (evByStatus.active ?? 0), status: "planned" },
      { label: "Confirmados", value: evByStatus.confirmed ?? 0, status: "confirmed" },
      { label: "Em andamento", value: evByStatus.in_progress ?? 0, status: "in_progress" },
      { label: "Concluídos", value: evByStatus.completed ?? 0, status: "completed" },
      { label: "Cancelados", value: evByStatus.cancelled ?? 0, status: "cancelled" },
    ] },
  ];
  const periodLabel = preset === "tudo" ? "todo o período" : period.from && period.to
    ? `${period.from.split("-").reverse().join("/")} a ${period.to.split("-").reverse().join("/")}`
    : period.from ? `desde ${period.from.split("-").reverse().join("/")}` : period.to ? `até ${period.to.split("-").reverse().join("/")}` : "todo o período";

  const sst = useSstAlertCounts();
  const sstRows: Array<{ label: string; value: number; href: string; tone: string }> = [
    { label: "Vencidas", value: (sst.data?.expiredOk ?? 0) + (sst.data?.expiredPending ?? 0), href: "/sst?expiration=expired", tone: "text-red-700" },
    { label: "Próximas do vencimento (30d)", value: (sst.data?.expiringSoonOk ?? 0) + (sst.data?.expiringSoonPending ?? 0), href: "/sst?expiration=expiring_soon", tone: "text-amber-700" },
    { label: "Documentos pendentes", value: sst.data?.pending ?? 0, href: "/sst?doc=pending", tone: "text-amber-700" },
    { label: "Rejeitadas", value: sst.data?.rejected ?? 0, href: "/sst?doc=rejected", tone: "text-red-700" },
    { label: "Sem comprovante", value: sst.data?.noDocument ?? 0, href: "/sst?doc=no_document", tone: "text-slate-700" },
    { label: "Validade não informada", value: sst.data?.unknownValidity ?? 0, href: "/sst?validity=unknown", tone: "text-slate-700" },
  ];

  return (
    <div className="space-y-6">
      <InstallAppBanner />
      {isViewerOnly && (
        <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-900 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-100">
          <Eye className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <strong>Acesso de visualização.</strong> Este perfil permite consultar
            os dados, mas não realizar alterações.
          </div>
        </div>
      )}
      <div>
        <h1 className="text-2xl font-semibold text-foreground">Dashboard</h1>
        <p className="text-sm text-muted-foreground">Visão geral do sistema</p>
      </div>
      {isError && (
        <div className="flex items-center justify-between rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            Não foi possível carregar os indicadores.
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={`mr-2 h-3 w-3 ${isFetching ? "animate-spin" : ""}`} />
            Tentar novamente
          </Button>
        </div>
      )}
      <div className="grid gap-4 grid-cols-2">
        {totals.map((card) => (
          <Card
            key={card.key}
            className="cursor-pointer transition-all duration-200 hover:shadow-md hover:border-primary/30"
            onClick={() => navigate(card.href)}
          >
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{card.label}</CardTitle>
              <div className={`p-1.5 rounded-lg ${card.bg}`}>
                <card.icon className={`h-4 w-4 ${card.color}`} />
              </div>
            </CardHeader>
            <CardContent>
              {isLoading ? <Skeleton className="h-8 w-16" /> : isError ? (
                <p className="text-2xl font-bold text-muted-foreground">—</p>
              ) : (
                <p className="text-2xl font-bold">{card.value ?? 0}</p>
              )}
              <p className="text-xs text-muted-foreground">Total no banco de dados</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="space-y-1">
            <Label htmlFor="dash-period">Período de eventos e vínculos</Label>
            <Select value={preset} onValueChange={(v) => setParam({ periodo: v === "tudo" ? "" : v })}>
              <SelectTrigger id="dash-period" className="sm:w-52"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="tudo">Todo o período</SelectItem>
                <SelectItem value="mes">Este mês</SelectItem>
                <SelectItem value="3meses">Últimos 3 meses</SelectItem>
                <SelectItem value="ano">Este ano</SelectItem>
                <SelectItem value="personalizado">Escolher datas</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {preset === "personalizado" && (
            <>
              <div className="space-y-1">
                <Label htmlFor="dash-from">De</Label>
                <Input id="dash-from" type="date" value={params.get("de") || ""} onChange={(e) => setParam({ de: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="dash-to">Até</Label>
                <Input id="dash-to" type="date" value={params.get("ate") || ""} onChange={(e) => setParam({ ate: e.target.value })} />
              </div>
            </>
          )}
          <p className="text-sm text-muted-foreground sm:ml-auto">Mostrando: {periodLabel}</p>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {breakdowns.map((b) => (
          <Card key={b.key} data-testid={`dash-${b.key}`}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <b.icon className="h-4 w-4" /> {b.title} no período
              </CardTitle>
              <Button size="sm" variant="ghost" onClick={() => navigate(b.href)}>Abrir {b.title}</Button>
            </CardHeader>
            <CardContent>
              {isLoading ? <Skeleton className="h-24 w-full" /> : (
                <>
                  <p className="mb-3 text-2xl font-bold">{b.total} <span className="text-sm font-normal text-muted-foreground">no total</span></p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {b.rows.filter((r) => r.value > 0 || r.status).map((r) => (
                      <button key={r.label} onClick={() => navigate(b.href)}
                        className="text-left rounded-md border px-3 py-2 hover:bg-accent transition-colors">
                        <div className="text-xs text-muted-foreground">{r.label}</div>
                        <div className="text-xl font-bold">{r.value}</div>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-600" />
            SST — atenção necessária
          </CardTitle>
          <Button size="sm" variant="ghost" onClick={() => navigate("/sst")}>Abrir Controle SST</Button>
        </CardHeader>
        <CardContent>
          {sst.isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
              {sstRows.map((r) => (
                <button
                  key={r.label}
                  onClick={() => navigate(r.href)}
                  className="text-left rounded-md border px-3 py-2 hover:bg-accent transition-colors"
                >
                  <div className="text-xs text-muted-foreground">{r.label}</div>
                  <div className={`text-xl font-bold ${r.tone}`}>{r.value}</div>
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <DocumentComplianceSection />
    </div>
  );
}

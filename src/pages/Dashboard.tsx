import equipeIcon from "@/assets/icons/equipe.svg.asset.json";
import empresasIcon from "@/assets/icons/empresas-cadastradas.svg.asset.json";
import segurancaIcon from "@/assets/icons/seguranca.svg.asset.json";
import producaoIcon from "@/assets/icons/producao-tecnica.svg.asset.json";
import vencidasIcon from "@/assets/icons/vencidas.svg.asset.json";
import proximasIcon from "@/assets/icons/proximas-do-vencimento.svg.asset.json";
import pendentesIcon from "@/assets/icons/documentos-pendentes.svg.asset.json";
import rejeitadasIcon from "@/assets/icons/rejeitadas.svg.asset.json";
import semComprovanteIcon from "@/assets/icons/sem-comprovante.svg.asset.json";
import validadeIcon from "@/assets/icons/validade-nao-informada.svg.asset.json";
import { useNavigate, useSearchParams } from "react-router-dom";
import { overlapsPeriod, countByStatus, presetPeriod, type Period } from "@/lib/dashboard-period";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChevronRight, Users, Calendar, Building2, Link2, Eye, AlertCircle, RefreshCw, ShieldAlert } from "lucide-react";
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
    { key: "workers", label: "Trabalhadores cadastrados", value: counts?.workers, icon: Users, img: equipeIcon.url, href: "/workers", cta: "Consultar trabalhadores", edge: "border-t-lavanda", ink: "text-tinta-lilas" },
    { key: "companies", label: "Empresas cadastradas", value: counts?.companies, icon: Building2, img: empresasIcon.url, href: "/companies", cta: "Consultar empresas", edge: "border-t-menta", ink: "text-tinta-verde" },
  ];
  const breakdowns = [
    { key: "links", title: "Vínculos", icon: Link2, img: equipeIcon.url, edge: "border-t-lavanda", bar: ["bg-menta","bg-lavanda","bg-pessego","bg-uva"], href: "/links", total: sum(lkByStatus), rows: [
      { label: "Ativos", value: lkByStatus.active ?? 0, status: "active" },
      { label: "Concluídos", value: lkByStatus.completed ?? 0, status: "completed" },
      { label: "Encerrados", value: lkByStatus.terminated ?? 0, status: "terminated" },
      { label: "Rascunho / suspensos / cancelados", value: (lkByStatus.draft ?? 0) + (lkByStatus.suspended ?? 0) + (lkByStatus.cancelled ?? 0), status: "" },
    ] },
    { key: "events", title: "Eventos", icon: Calendar, img: producaoIcon.url, edge: "border-t-pessego", bar: ["bg-lavanda","bg-primary","bg-pessego","bg-menta","bg-grafite"], href: "/events", total: sum(evByStatus), rows: [
      { label: "Planejados", value: (evByStatus.planned ?? 0) + (evByStatus.active ?? 0), status: "planned" },
      { label: "Confirmados", value: evByStatus.confirmed ?? 0, status: "confirmed" },
      { label: "Em andamento", value: evByStatus.in_progress ?? 0, status: "in_progress" },
      { label: "Concluídos", value: evByStatus.completed ?? 0, status: "completed" },
      { label: "Cancelados", value: evByStatus.cancelled ?? 0, status: "cancelled" },
    ] },
  ];
  // Abre a lista já com a situação clicada; em Vínculos leva também o período.
  const listHref = (base: string, status: string, withPeriod: boolean) => {
    const q = new URLSearchParams();
    if (status) q.set("status", status);
    if (withPeriod && period.from) q.set("de", period.from);
    if (withPeriod && period.to) q.set("ate", period.to);
    const qs = q.toString();
    return qs ? `${base}?${qs}` : base;
  };
  const periodLabel = preset === "tudo" ? "todo o período" : period.from && period.to
    ? `${period.from.split("-").reverse().join("/")} a ${period.to.split("-").reverse().join("/")}`
    : period.from ? `desde ${period.from.split("-").reverse().join("/")}` : period.to ? `até ${period.to.split("-").reverse().join("/")}` : "todo o período";

  const sst = useSstAlertCounts();
  const sstRows: Array<{ label: string; img: string; edge: string; value: number; href: string; tone: string }> = [
    { label: "Vencidas", img: vencidasIcon.url, edge: "border-l-uva", value: (sst.data?.expiredOk ?? 0) + (sst.data?.expiredPending ?? 0), href: "/sst?expiration=expired", tone: "text-uva" },
    { label: "Próximas do vencimento (30d)", img: proximasIcon.url, edge: "border-l-pessego", value: (sst.data?.expiringSoonOk ?? 0) + (sst.data?.expiringSoonPending ?? 0), href: "/sst?expiration=expiring_soon", tone: "text-tinta-ocre" },
    { label: "Documentos pendentes", img: pendentesIcon.url, edge: "border-l-primary", value: sst.data?.pending ?? 0, href: "/sst?doc=pending", tone: "text-primary" },
    { label: "Rejeitadas", img: rejeitadasIcon.url, edge: "border-l-grafite", value: sst.data?.rejected ?? 0, href: "/sst?doc=rejected", tone: "text-grafite" },
    { label: "Sem comprovante", img: semComprovanteIcon.url, edge: "border-l-lavanda", value: sst.data?.noDocument ?? 0, href: "/sst?doc=no_document", tone: "text-tinta-lilas" },
    { label: "Validade não informada", img: validadeIcon.url, edge: "border-l-menta", value: sst.data?.unknownValidity ?? 0, href: "/sst?validity=unknown", tone: "text-tinta-verde" },
  ];

  return (
    <div className="space-y-6 sm:space-y-8">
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
      <header className="flex flex-col gap-4 border-b border-hairline pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-xl">
          <p className="text-sm font-medium text-uva">Dashboard</p>
          <h1 className="mt-1 text-3xl sm:text-[2.5rem] font-extrabold leading-[1.1] text-grafite">Visão geral da operação</h1>
          <p className="mt-2 text-sm text-muted-foreground">Pessoas, empresas, vínculos, eventos e segurança do trabalho em uma leitura.</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="dash-period" className="text-xs text-muted-foreground">Período de eventos e vínculos</Label>
            <Select value={preset} onValueChange={(v) => setParam({ periodo: v === "tudo" ? "" : v })}>
              <SelectTrigger id="dash-period" className={`h-10 sm:w-52 rounded-full shadow-card ${preset === "tudo" ? "border-primary bg-primary text-primary-foreground font-semibold" : "bg-card"}`}><SelectValue /></SelectTrigger>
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
              <div className="space-y-1.5">
                <Label htmlFor="dash-from" className="text-xs text-muted-foreground">De</Label>
                <Input id="dash-from" type="date" className="h-10 bg-card" value={params.get("de") || ""} onChange={(e) => setParam({ de: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dash-to" className="text-xs text-muted-foreground">Até</Label>
                <Input id="dash-to" type="date" className="h-10 bg-card" value={params.get("ate") || ""} onChange={(e) => setParam({ ate: e.target.value })} />
              </div>
            </>
          )}
        </div>
      </header>
      <p className="-mt-3 text-xs text-muted-foreground">Mostrando: {periodLabel}</p>
      {isError && (
        <div className="flex items-center justify-between rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            Não foi possível carregar os indicadores.
          </div>
          <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-2 h-3 w-3 ${isFetching ? "animate-spin" : ""}`} />
            Tentar novamente
          </Button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-12 lg:gap-6">
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:col-span-4 lg:grid-cols-1 lg:gap-6">
          {totals.map((card) => (
            <Card
              key={card.key}
              className="group relative cursor-pointer overflow-hidden transition-shadow duration-200 hover:shadow-raised"
              onClick={() => navigate(card.href)}
            >
              <span aria-hidden className={`absolute inset-x-0 top-0 h-1 ${card.key === "workers" ? "bg-lavanda" : "bg-menta"}`} />
              <CardContent className="flex h-full items-center gap-4 p-4 pt-5 sm:flex-col sm:gap-1 sm:p-7 sm:text-center lg:items-start lg:text-left">
                <img src={card.img} alt="" className="h-10 w-10 shrink-0 sm:mb-2 sm:h-11 sm:w-11" />
                {isLoading ? <Skeleton className="h-11 w-20" /> : isError ? (
                  <p className="font-heading text-4xl font-bold text-muted-foreground">—</p>
                ) : (
                  <p className={`tabular font-heading text-4xl sm:text-5xl font-extrabold leading-none ${card.ink}`}>{card.value ?? 0}</p>
                )}
                <div className="min-w-0 flex-1 sm:flex-none">
                  <p className="text-sm font-semibold text-grafite sm:mt-2">{card.label}</p>
                  <p className="text-xs text-muted-foreground">Total no banco de dados</p>
                </div>
                <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-primary sm:hidden" />
                <span className="mt-auto hidden w-full pt-4 text-center text-sm font-semibold text-primary underline-offset-4 group-hover:underline sm:block">{card.cta}</span>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid gap-4 lg:col-span-8 lg:gap-6">
          {breakdowns.map((b) => (
            <Card key={b.key} data-testid={`dash-${b.key}`} className="relative overflow-hidden">
              <span aria-hidden className={`absolute inset-y-0 left-0 w-1 ${b.key === "links" ? "bg-lavanda" : "bg-pessego"}`} />
              <CardHeader className="flex flex-row items-center justify-between gap-2 px-5 pb-3 pt-5 sm:px-7">
                <CardTitle className="flex items-center gap-2.5 text-base font-semibold text-grafite">
                  <img src={b.img} alt="" className="h-6 w-6" /> {b.title} no período
                </CardTitle>
                <Button size="sm" variant="ghost" className="text-primary" onClick={() => navigate(b.href)}>Abrir {b.title}</Button>
              </CardHeader>
              <CardContent className="px-5 pb-5 sm:px-7 sm:pb-6">
                {isLoading ? <Skeleton className="h-24 w-full" /> : (
                  <>
                    <p className="tabular mb-4 font-heading text-4xl font-extrabold leading-none text-grafite">{b.total} <span className="font-sans text-sm font-normal text-muted-foreground">no total</span></p>
                    {b.total > 0 && (
                      <div className="mb-4 flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                        {b.rows.map((r, i) => r.value > 0 && (
                          <div key={r.label} className={`${b.bar[i]} ring-1 ring-inset ring-grafite/10 first:rounded-l-full last:rounded-r-full`} style={{ width: `${(r.value / b.total) * 100}%` }} />
                        ))}
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {b.rows.map((r, i) => ({ r, i })).filter(({ r }) => r.value > 0 || r.status).map(({ r, i }) => (
                        <button key={r.label} onClick={() => navigate(listHref(b.href, r.status, b.key === "links"))}
                          className="rounded-lg border border-hairline bg-background/60 px-3 py-2.5 text-left transition-colors hover:border-lavanda hover:bg-card">
                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className={`h-2.5 w-2.5 rounded-full ring-1 ring-grafite/15 ${b.bar[i]}`} />{r.label}</div>
                          <div className="tabular mt-0.5 font-heading text-xl font-bold text-grafite">{r.value}</div>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      <Card className="overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-hairline bg-pessego/30 px-5 py-4 sm:px-7">
          <CardTitle className="flex items-center gap-2.5 text-base font-semibold text-grafite">
            <img src={segurancaIcon.url} alt="" className="h-6 w-6" />
            SST · Atenção necessária
          </CardTitle>
          <Button size="sm" variant="ghost" className="text-primary" onClick={() => navigate("/sst")}>Abrir Painel de NRs</Button>
        </CardHeader>
        <CardContent className="p-5 sm:p-7">
          {sst.isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
              {sstRows.map((r) => (
                <button
                  key={r.label}
                  onClick={() => navigate(r.href)}
                  className={`flex flex-col items-center gap-1.5 rounded-lg border border-hairline border-t-4 ${r.edge.replace("border-l-", "border-t-")} bg-card px-3 py-4 text-center transition-shadow hover:shadow-raised`}
                >
                  <img src={r.img} alt="" className="h-7 w-7 shrink-0" />
                  <div className={`tabular font-heading text-2xl font-extrabold ${r.tone}`}>{r.value}</div>
                  <div className="min-h-[2rem] text-xs leading-4 text-muted-foreground">{r.label}</div>
                  <span className="text-xs font-semibold text-primary">Ver registros</span>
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

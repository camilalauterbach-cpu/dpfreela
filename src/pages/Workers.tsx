import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useWorkers, useWorkersBaseCount, useWorkersWithActiveLink } from "@/hooks/useWorkers";
import { useWorkerPhotos } from "@/hooks/useWorkerPhotos";
import { WorkerAvatar } from "@/components/workers/WorkerAvatar";
import { WorkerName } from "@/components/workers/WorkerName";
import { PageHeader } from "@/components/layout/PageHeader";
import { FilterPanel } from "@/components/layout/FilterPanel";
import { formatCpf, formatPhone } from "@/lib/validators";
import { useAuth } from "@/contexts/AuthContext";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TablePagination } from "@/components/TablePagination";
import { Search, Plus, Loader2, Filter, X } from "lucide-react";

const UF_OPTIONS = [
  "AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA",
  "PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"
];

export default function Workers() {
  const [search, setSearch] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [linkStatus, setLinkStatus] = useState<"" | "available" | "linked">("");
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(0);
  const { data: result, isLoading } = useWorkers({ search, city, state, linkStatus }, page);
  const { hasAnyRole } = useAuth();
  const navigate = useNavigate();
  const canCreate = hasAnyRole(["admin", "manager", "operator"]);

  const workers = result?.data;
  const pageIds = (workers ?? []).map((w) => w.id);
  const { data: photos } = useWorkerPhotos(pageIds);
  const { data: linkedIds } = useWorkersWithActiveLink(pageIds);
  const { data: baseCount } = useWorkersBaseCount();
  const hasActiveFilters = !!city || !!state || !!linkStatus;
  const isFiltered = !!search.trim() || hasActiveFilters;

  const clearFilters = () => {
    setCity("");
    setState("");
    setLinkStatus("");
    setPage(0);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Trabalhadores"
        description="A base de dados de todas as pessoas cadastradas. Abra uma ficha para ver ou completar os dados."
        actions={<>
          <Button
            variant={showFilters ? "secondary" : "outline"}
            size="sm"
            onClick={() => setShowFilters(!showFilters)}
            className="relative"
          >
            <Filter className="mr-1 h-4 w-4" /> Filtros
            {hasActiveFilters && (
              <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] text-primary-foreground">
                {[city, state, linkStatus].filter(Boolean).length}
              </span>
            )}
          </Button>
          {canCreate && (
            <Button size="sm" onClick={() => navigate("/workers/new")}>
              <Plus className="mr-1 h-4 w-4" /> Novo
            </Button>
          )}
        </>}
      />

      <FilterPanel>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Buscar por nome, apelido, CPF ou telefone..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(0); }}
          className="pl-9"
        />
      </div>

      {showFilters && (
        <div className="flex flex-col sm:flex-row gap-2 p-3 rounded-lg border bg-muted/30">
          <Input
            placeholder="Filtrar por cidade..."
            value={city}
            onChange={(e) => { setCity(e.target.value); setPage(0); }}
            className="flex-1"
          />
          <Select value={state || "all"} onValueChange={(v) => { setState(v === "all" ? "" : v); setPage(0); }}>
            <SelectTrigger className="w-full sm:w-[120px]">
              <SelectValue placeholder="UF" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos UFs</SelectItem>
              {UF_OPTIONS.map((uf) => (
                <SelectItem key={uf} value={uf}>{uf}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={linkStatus || "all"}
            onValueChange={(v) => { setLinkStatus((v === "all" ? "" : v) as "" | "available" | "linked"); setPage(0); }}
          >
            <SelectTrigger className="w-full sm:w-[220px]" title="Filtro informativo — pessoa sem vínculo permanece no banco mestre">
              <SelectValue placeholder="Vínculo atual" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos (padrão)</SelectItem>
              <SelectItem value="available">Disponíveis — sem vínculo atual</SelectItem>
              <SelectItem value="linked">Vínculo ativo</SelectItem>
            </SelectContent>
          </Select>
          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              <X className="mr-1 h-3 w-3" /> Limpar
            </Button>
          )}
        </div>
      )}
      <p className="text-sm text-muted-foreground" data-testid="workers-count">
        <span className="tabular font-semibold text-grafite">{baseCount ?? "–"}</span> na base
        {isFiltered && result && (
          <> · <span className="tabular font-semibold text-grafite">{result.count}</span> {result.count === 1 ? "encontrado" : "encontrados"}</>
        )}
      </p>
      </FilterPanel>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : !workers?.length ? (
        <p className="py-8 text-center text-muted-foreground">
          {search || hasActiveFilters ? "Nenhum trabalhador encontrado." : "Nenhum trabalhador cadastrado."}
        </p>
      ) : (
        <>
          <div className="overflow-hidden rounded-xl border border-hairline bg-card shadow-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Trabalhador</TableHead>
                  <TableHead className="hidden md:table-cell">CPF</TableHead>
                  <TableHead className="hidden lg:table-cell">Telefone</TableHead>
                  <TableHead className="hidden lg:table-cell">Cidade/UF</TableHead>
                  <TableHead className="hidden sm:table-cell">Situação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {workers.map((w) => (
                  <TableRow key={w.id} className="cursor-pointer hover:bg-muted/50" onClick={() => navigate(`/workers/${w.id}`)}>
                    <TableCell className="w-full max-w-0 py-3">
                      <div className="flex items-center gap-3">
                        <WorkerAvatar photo={photos?.[w.id]} name={w.full_name} />
                        <div className="min-w-0 flex-1">
                          <WorkerName workerId={w.id} name={w.full_name} className="w-full text-sm font-semibold leading-5 text-grafite" />
                          {w.nickname && <span className="block truncate text-sm font-semibold leading-5 text-destructive">{w.nickname}</span>}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="tabular hidden whitespace-nowrap text-sm text-grafite md:table-cell">{formatCpf(w.cpf)}</TableCell>
                    <TableCell className="tabular hidden whitespace-nowrap text-sm text-grafite lg:table-cell">{w.phone_main ? formatPhone(w.phone_main) : "—"}</TableCell>
                    <TableCell className="hidden text-sm text-grafite lg:table-cell">
                      {[w.city, w.state].filter(Boolean).join("/") || "—"}
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      {linkedIds && (linkedIds.has(w.id)
                        ? <Badge variant="success" className="w-[7.5rem] justify-center">Vínculo ativo</Badge>
                        : <Badge variant="neutral" className="w-[7.5rem] justify-center">Disponível</Badge>)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {result && (
            <TablePagination
              page={page}
              totalCount={result.count}
              pageSize={result.pageSize}
              onPageChange={setPage}
            />
          )}
        </>
      )}
    </div>
  );
}

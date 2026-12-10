// Cadastros pendentes: trabalhadores ativos sem e-mail, bairro, cidade ou UF.
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TablePagination } from "@/components/TablePagination";
import { Loader2, Search, ArrowLeft } from "lucide-react";

const PAGE_SIZE = 20;
const FIELDS = [
  { key: "email", label: "E-mail" },
  { key: "neighborhood", label: "Bairro" },
  { key: "city", label: "Cidade" },
  { key: "state", label: "UF" },
] as const;
type FieldKey = (typeof FIELDS)[number]["key"];

const blank = (v: string | null | undefined) => !v || !v.trim();
const missingFilter = (k: string) => `${k}.is.null,${k}.eq.`;

export default function WorkerPendingContacts() {
  const [params, setParams] = useSearchParams();
  const field = (params.get("campo") || "") as FieldKey | "";
  const search = params.get("busca") || "";
  const page = Number(params.get("pagina") || "1");

  const update = (next: Record<string, string>) => {
    const p = new URLSearchParams(params);
    Object.entries(next).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    if (!("pagina" in next)) p.delete("pagina");
    setParams(p, { replace: true });
  };

  const { data, isLoading } = useQuery({
    queryKey: ["worker-pending-contacts", field, search, page],
    staleTime: 120_000,
    queryFn: async () => {
      let q = supabase
        .from("workers")
        .select("id, full_name, nickname, email, neighborhood, city, state", { count: "exact" })
        .is("deleted_at", null)
        .order("full_name")
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
      q = field
        ? q.or(missingFilter(field))
        : q.or(FIELDS.map((f) => missingFilter(f.key)).join(","));
      const term = search.trim().replace(/[,()%]/g, " ");
      if (term) q = q.or(`full_name.ilike.%${term}%,nickname.ilike.%${term}%`);
      const { data, error, count } = await q;
      if (error) throw error;
      return { rows: data ?? [], count: count ?? 0 };
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Cadastros pendentes</h1>
          <p className="text-sm text-muted-foreground">Trabalhadores sem e-mail, bairro, cidade ou UF.</p>
        </div>
        <Button variant="outline" asChild>
          <Link to="/workers"><ArrowLeft className="mr-2 h-4 w-4" />Trabalhadores</Link>
        </Button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Buscar por nome ou apelido" value={search}
            onChange={(e) => update({ busca: e.target.value })} />
        </div>
        <Select value={field || "all"} onValueChange={(v) => update({ campo: v === "all" ? "" : v })}>
          <SelectTrigger className="sm:w-56" aria-label="Campo pendente"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Qualquer campo faltando</SelectItem>
            {FIELDS.map((f) => <SelectItem key={f.key} value={f.key}>Sem {f.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex justify-center p-8"><Loader2 className="h-6 w-6 animate-spin" /></div>
          ) : !data?.rows.length ? (
            <p className="p-8 text-center text-muted-foreground">Nenhum cadastro pendente.</p>
          ) : (
            <ul className="divide-y">
              {data.rows.map((w) => (
                <li key={w.id}>
                  <Link to={`/workers/${w.id}/edit`} className="flex flex-col gap-2 p-4 hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-medium truncate">{w.full_name}</p>
                      {w.nickname && <p className="text-sm text-destructive">{w.nickname}</p>}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {FIELDS.filter((f) => blank((w as Record<string, string | null>)[f.key])).map((f) => (
                        <Badge key={f.key} variant="outline" className="border-destructive/40 text-destructive">Falta {f.label}</Badge>
                      ))}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <p className="text-sm text-muted-foreground">{data?.count ?? 0} cadastro(s) pendente(s). Clique para completar.</p>
      <TablePagination page={page} totalCount={data?.count ?? 0} pageSize={PAGE_SIZE}
        onPageChange={(p) => update({ pagina: String(p) })} />
    </div>
  );
}

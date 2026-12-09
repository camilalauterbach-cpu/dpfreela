import type { CompanyRegistry } from "@/lib/cnpj-lookup";
import { Badge } from "@/components/ui/badge";

export function CompanyRegistryDetails({ value }: { value: CompanyRegistry }) {
  const address = [value.descricao_tipo_de_logradouro, value.logradouro, value.numero, value.complemento, value.bairro, value.municipio, value.uf, value.cep].filter(Boolean).join(" · ");
  const field = (label: string, content?: string | number | null) => <div className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words text-sm">{content || "—"}</dd></div>;
  const date = (v?: string | null) => v ? v.split("-").reverse().join("/") : null;
  return <section aria-label="Dados públicos do CNPJ" className="space-y-3 min-w-0">
    <div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold">Situação cadastral</h3><Badge variant={value.situacao_cadastral === 2 ? "secondary" : "destructive"}>{value.descricao_situacao_cadastral}</Badge></div>
    <dl className="grid gap-3 sm:grid-cols-2">
      {field("Razão social consultada", value.razao_social)}{field("Nome fantasia", value.nome_fantasia)}
      {field("Situação desde", date(value.data_situacao_cadastral))}{field("Motivo da situação", value.descricao_motivo_situacao_cadastral)}
      {field("Início das atividades", date(value.data_inicio_atividade))}{field("Natureza jurídica", value.natureza_juridica)}
      {field("Porte", value.porte)}{field("MEI / Simples Nacional", `${value.opcao_pelo_mei == null ? "Não informado" : value.opcao_pelo_mei ? "MEI: Sim" : "MEI: Não"} · ${value.opcao_pelo_simples == null ? "Simples: não informado" : value.opcao_pelo_simples ? "Simples: Sim" : "Simples: Não"}`)}
      <div className="sm:col-span-2">{field("Endereço da empresa", address)}</div>
      {field("Telefone da empresa", [value.ddd_telefone_1, value.ddd_telefone_2].filter(Boolean).join(" / "))}{field("E-mail da empresa", value.email)}
      <div className="sm:col-span-2">{field("CNAE principal", `${value.cnae_fiscal} — ${value.cnae_fiscal_descricao}`)}</div>
      <div className="sm:col-span-2"><dt className="text-xs text-muted-foreground">CNAEs secundários</dt><dd className="text-sm break-words">{value.cnaes_secundarios.length ? <ul className="space-y-1">{value.cnaes_secundarios.map((c, index) => <li key={`${c.codigo}-${index}`}>{c.codigo} — {c.descricao}</li>)}</ul> : "Nenhum informado"}</dd></div>
    </dl>
    <p className="text-xs text-muted-foreground">BrasilAPI · consultado em {new Date(value.consulted_at).toLocaleString("pt-BR")}. Dados públicos podem estar desatualizados. Situação ATIVA não comprova aptidão para contratação.</p>
  </section>;
}

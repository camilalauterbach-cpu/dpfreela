# Reorganização das telas + acabamento People Premium

## Objetivo
Menos telas se sobrepondo, cada uma com um papel claro, e acabamento de luxo com tipografia uniforme.

## 1. Trabalhadores: só a base de dados
- Tirar da lista os selos e o filtro de pendência (CNPJ pendente, e-mail pendente). As pendências ficam só em Cadastros pendentes.
- Cada linha mostra a foto redonda, o nome em destaque e o apelido em vermelho logo abaixo, e depois CPF, telefone, cidade/UF e situação.
- Todos os dados da linha na mesma fonte, tamanho e cor. Hoje o CPF usa uma fonte diferente da do telefone; os dois passam a usar Inter com números de largura fixa.
- Refinar o visual: linhas mais arejadas, colunas alinhadas, cabeçalho discreto e um contador de pessoas na base.

## 2. Painel de NRs (une Controle de SST, Qualificações e NRs)
```text
Antes:  Controle de SST | Qualificações | NRs (cadastro separado)
Depois: Painel de NRs  (painel de vencimentos)
```
- Um só item no menu: Painel de NRs. Os endereços antigos levam para ele, então nenhum link salvo quebra.
- Mostra só documentos de SST com vencimento: NRs, toxicológico e cursos especializados. O ASO sai do painel e continua visível, com a validade, na ficha do trabalhador.
- Pensado como controle de vencimentos e contratação:
  - resumo no topo: vencidos, vencem em até 30, 60 e 90 dias, e válidos por mais de 6 meses;
  - filtro "válido até a data X" para ver quem tem a NR em dia para contratar em certo período;
  - filtros por documento e por pessoa, e exportação;
  - cada linha abre a ficha do trabalhador.
- O envio de NR e de certificado acontece só na ficha do trabalhador, num único lugar. O painel só consulta. Nenhum documento precisa ser enviado duas vezes.
- A lista de tipos de NR (o catálogo) não some: vai para Configurações → Documentos, só para administradores e gestores. Hoje ela fica numa tela própria no menu.
- Pendências de SST e a importação de planilha continuam existindo e passam a abrir a partir do Painel de NRs.

## 3. Cadastros pendentes
- Continua sendo o raio-x por pessoa e o único lugar onde aparecem as pendências do cadastro.

## 4. Nova tela: Relatórios
- Um gerador de relatório: escolher a base (Trabalhadores, Vínculos ou Painel de NRs), marcar os campos desejados um a um ou com "Todos", aplicar os filtros principais (evento, empresa, período, situação) e ver a prévia.
- Exportar em Excel, CSV ou PDF. Exemplo: nome, vínculo e CPF, só isso.
- Guardar modelos de relatório com nome, para usar de novo.

## 5. Menu final
Painel · Trabalhadores · Cadastros pendentes · Empresas · Eventos · Vínculos · Painel de NRs · Relatórios · Pagamentos · Configurações

## 6. Acabamento em todas as telas tocadas
- Mesma escala de fontes em todo o app: títulos em Plus Jakarta Sans e dados em Inter, sempre do mesmo tamanho. Nenhuma fonte de código para números.
- Alinhamento, espaçamento e alturas de linha iguais em todas as listas.
- Fotos e apelidos ficam onde estão hoje.

## Fora do escopo
Nenhuma regra de aprovação, permissão, pagamento ou dado de documento muda. Nada é publicado no dpfreela.com sem sua autorização.

## Detalhes técnicos
- `Workers.tsx`: remover os selos e o filtro `cnpjStatus`; trocar `font-mono` por `tabular` (números de largura fixa).
- O Painel de NRs reaproveita `list_worker_qualifications` filtrando pelas categorias `sst_nr`, toxicológico e curso (excluindo o ASO), mais uma nova faixa "válido até a data". Isso cobre a pendência do item 2 de codebase-gotchas: a ficha do trabalhador e a exportação passam a usar a mesma regra de categoria.
- Redirecionar `/qualifications`, `/compliance` e `/nrs` para `/sst`. O catálogo de `Nrs.tsx` vira uma aba em `/settings`, protegida para admin e gerente.
- Para Relatórios: criar `/reports` com um registro de campos por base, que reaproveita as consultas e exportações (exceljs e jsPDF). Os modelos ficam em `saved_filters` com `table_name='report:<base>'`, sem tabela nova.
- Antes de esconder qualquer envio de documento no painel, confirmar que todo envio de NR já existe na ficha do trabalhador.

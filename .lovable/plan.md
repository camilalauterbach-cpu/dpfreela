# Reorganização das telas + acabamento People Premium

## Objetivo
Menos telas se sobrepondo, cada uma com um papel claro, e acabamento de luxo com tipografia uniforme.

## 1. Trabalhadores: só a base de dados
- Tirar da lista os selos e o filtro de pendência (CNPJ pendente, e-mail pendente). As pendências ficam só em Cadastros pendentes.
- Identificação: foto redonda (mesmo enquadramento), nome e, logo abaixo, o apelido em vermelho, também no computador. É a única mudança de posição. A busca por nome e apelido continua igual.
- Na ficha, a foto, o apelido e os botões de baixar e trocar a imagem ficam onde estão.
- CPF e telefone na mesma fonte, Inter, com números de largura fixa. Hoje o CPF usa uma fonte diferente.
- Coluna Situação com a distinção que o sistema já usa: "Com vínculo atual" ou "Disponível".
- Contador separado: total da base e resultados do filtro (ex.: "412 na base · 38 encontrados").
- Linhas mais arejadas, colunas alinhadas e cabeçalho discreto.

## 2. Painel de NRs (une Controle de SST, Qualificações e NRs)
```text
Antes:  Controle de SST | Qualificações | NRs (cadastro separado)
Depois: Painel de NRs  (painel de vencimentos)
```
- Um só item no menu: Painel de NRs. Os endereços antigos levam para ele, então nenhum link salvo quebra.
- **Quem entra no painel:** é o prazo padrão do tipo, no catálogo, que decide. Entram automaticamente os tipos de SST (NRs, grupo ASO/toxicológico e cursos) com validade padrão acima de 6 meses, inclusive tipos novos. Pelo catálogo atual:
  - entram todas as NRs (1 ou 2 anos), o Exame Toxicológico (2 anos), Empilhadeira e Plataforma Elevatória (1 ano);
  - o ASO (90 dias) fica fora e continua com o vencimento na ficha.
- Integração do Cliente e Treinamento Interno também têm 1 ano, mas ficam fora por decisão sua, como exceção explícita. Os dois continuam na ficha.
- **Em qual faixa aparece:** depende da data de vencimento do certificado da pessoa, nunca da data de envio. Um certificado cadastrado hoje já entra na faixa correspondente, ou em Vencidos. A mesma regra vale para os certificados já cadastrados e para as exportações.
- Validade: painel, filtro e exportação usam a mesma data de vencimento que a consulta unificada devolve. "Validade desconhecida" (faltou uma data exigida) é diferente de "sem vencimento" (tipo cadastrado assim). Só o primeiro caso gera pendência de validade.
- **Teste de aceite:** cadastrar hoje uma NR de 2 anos cujo certificado vence daqui a 45 dias. Ela aparece na hora na faixa "31 a 60 dias", no painel e na exportação.
- O painel e a exportação usam a mesma seleção.
- Pensado como controle de vencimentos e contratação:
  - resumo em faixas que não se sobrepõem: vencidos · hoje a 30 dias · 31 a 60 · 61 a 90 · 91 dias a 6 meses · mais de 6 meses;
  - filtro **"Válido até o fim do período"**: um certificado que vence em 20/03 atende a um evento que termina em 20/03, e um que vence em 19/03 não atende. Valem as regras de aprovação atuais. Documento com validade desconhecida fica fora do filtro e aparece nas pendências de SST;
  - filtros por documento e por pessoa, e exportação;
  - cada linha abre a ficha do trabalhador.
- O envio de NR e de certificado acontece só na ficha do trabalhador. O painel só consulta, e nenhum documento é enviado duas vezes. Antes de tirar qualquer botão de envio do painel, confiro na ficha o ciclo inteiro: anexar, baixar, substituir, renovar e ver o histórico, com as permissões atuais. Se faltar alguma etapa, ela é feita na ficha primeiro.
- A lista de tipos de NR (o catálogo) não some: vai para Configurações → Documentos, só para administradores e gestores. Hoje ela fica numa tela própria no menu.
- Pendências de SST e a importação de planilha continuam existindo e passam a abrir a partir do Painel de NRs.

### Destino de cada tela antiga
| Hoje | Depois |
|---|---|
| Controle de SST | Painel de NRs, com os mesmos filtros |
| Qualificações | Painel de NRs, com os filtros equivalentes |
| NRs (catálogo) | Abre direto a aba Documentos que já existe em Configurações, com as permissões atuais |
| Conformidade documental (cliques do painel inicial por situação, documento e cargo) | Continua abrindo a mesma consulta com o filtro clicado. Hoje esse endereço leva para Qualificações e perde o filtro; isso será corrigido |
| Pendências de SST / Importação | Continuam existindo e abrem pelo Painel de NRs |
| Cartões SST do painel inicial | Abrem o Painel de NRs com o mesmo filtro |

## 3. Cadastros pendentes
- Continua sendo o raio-x por pessoa e o único lugar onde aparecem as pendências do cadastro.

## 4. Nova tela: Relatórios
- Um gerador de relatório: escolher a base (Trabalhadores, Vínculos ou Painel de NRs), marcar os campos desejados um a um ou com "Todos", aplicar os filtros principais (evento, empresa, período, situação) e ver a prévia.
- A prévia e os arquivos em Excel, CSV ou PDF trazem os mesmos registros, campos e ordem, de todas as páginas do resultado. Exemplo: "Nome, vínculo e CPF" sai com exatamente essas três colunas, e o CPF mantém os zeros iniciais.
- Modelos salvos por usuário, com base, campos, ordem e filtros.
- As exportações, downloads e relatórios que já existem continuam iguais.

## 5. Menu final
Painel · Trabalhadores · Cadastros pendentes · Empresas · Eventos · Vínculos · Painel de NRs · Relatórios · Pagamentos · Configurações

## 6. Acabamento em todas as telas tocadas
- Mesma escala de fontes em todo o app: títulos em Plus Jakarta Sans e dados em Inter, sempre do mesmo tamanho. Nenhuma fonte de código para números.
- Alinhamento, espaçamento e alturas de linha iguais em todas as listas.
- Fotos e apelidos ficam onde estão hoje.

## Conferência visual prevista
Capturas de antes e depois, no computador (1440) e no celular (390×844), de: Trabalhadores, Painel de NRs, Cadastros pendentes, Relatórios e ficha do trabalhador (bloco de NRs/ASO), sem rolagem lateral.

## Fora do escopo
Nenhuma regra de aprovação, permissão, pagamento ou dado de documento muda. A implementação e a publicação dependem da sua aprovação expressa.

## Detalhes técnicos
- `Workers.tsx`: remover os selos e o filtro `cnpjStatus`; trocar `font-mono` por `tabular` (números de largura fixa).
- Seleção do painel: `document_types` das categorias `sst_nr`/`sst_aso`/`training`, ativos, com validade padrão (`validity_value`+`validity_unit`, ou `default_validity_days`) acima de 180 dias, excluindo os códigos `integracao` e `treinamento_int`. Uma lista única é compartilhada entre a tela e `qualifications-export` (item 6 de codebase-gotchas).
- Filtro de fim de período: `expiry_date >= data_fim` da consulta unificada, só para documentos aprovados; tipo `no_expiry` sempre atende; data exigida ausente vai para as pendências.
- Faixas calculadas a partir de `expires_at - hoje`, mutuamente exclusivas.
- Redirecionamentos que mantêm a query string: `/qualifications?…` → `/sst?…`, com mapeamento dos parâmetros. `/compliance?…` hoje usa `<Navigate>` para `/qualifications` e perde a query: volta a renderizar `Compliance.tsx` ou mapeia `compliance`/`doc` para o painel. `/nrs` → `/settings/document-types` (aba existente). Os cliques de Conformidade mantêm `compliance`, `doc` e `job_role_id`.
- Contador na lista de Trabalhadores: um `count` sem filtros e o `count` filtrado.
- Para Relatórios: criar `/reports` com um registro de campos por base, que reaproveita as consultas e exportações (exceljs e jsPDF). Os modelos ficam em `saved_filters` (por `user_id`) com `table_name='report:<base>'`, guardando campos ordenados e filtros, sem tabela nova. A exportação pagina todos os resultados, e o CPF vai como texto no Excel.
- Antes de esconder qualquer envio de documento no painel, confirmar que todo envio de NR já existe na ficha do trabalhador.

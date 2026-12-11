# Redesign People Premium — plano exclusivo (o anterior foi descartado)

## Leitura dos anexos (confirmada)
- Texto de resposta: lido por completo (modo planejar, design se adapta ao sistema, foto e apelido intocáveis).
- HTML "Dashboard People Premium": lido; paleta (grafite #283044, ameixa/uva #60476E, lavanda #EBE5FB, menta #DFF3EA, pêssego #FFEAD6, azul #335FC8, fundo #F7F7FA), Plus Jakarta Sans + Inter, cards com CTA "Consultar…" / "Ver registros".
- PDF "Direção de Arte" (2 páginas): dashboard no computador, Cadastros pendentes no celular, bloco SST com seis bordas e paleta com uso por área.
- ZIP "Identidade Final Uva-Chumbo": 42 arquivos — logomarca (SVG e PNG), 12 ícones técnicos (cabeamento, certificações, documentação, equipe, flight-case, operação de vídeo, painéis de LED, produção técnica, projeção, segurança, sinal de vídeo, treliça) e 7 do painel (documentos pendentes, empresas cadastradas, próximas do vencimento, rejeitadas, sem comprovante, validade não informada, vencidas), com licença e leia-me.

## Base que vale
- Publicado no dpfreela.com: fotos e apelido em vermelho na ficha e nas listas, Cadastros pendentes (raio-x por pessoa).
- Só na prévia: dashboard novo com período e situação de vínculos e eventos. Também será preservado.

## Regras invioláveis
- Foto e apelido: mesma página, bloco, posição, enquadramento e destaque (apelido vermelho abaixo do nome), no computador e no celular. Foto nunca vira inicial. Busca por nome e apelido mantida. Enviar, trocar e baixar foto mantidos.
- Cadastros pendentes: cards por pessoa com foto, nome, apelido, total, três grupos e "Completar".
- Nenhuma rota, permissão, campo, regra, dado, integração, exportação ou clique muda. Nada novo vem do protótipo: o "Conformidade documental 82%" do PDF não existe no sistema e não será criado.

## Mudanças visuais por tela
1. Base global: novas cores e fontes, logomarca nova na barra lateral e no login, ícones do ZIP no lugar dos atuais quando houver correspondência, todos sem fundo.
2. Dashboard: cards Trabalhadores e Empresas com o mesmo tamanho, ícones próprios e "Consultar…" centralizado. Seletor de período com "Todo o período" destacado em azul, mesmas opções e mesma lógica. Vínculos (lavanda) e Eventos (pêssego) com barras coloridas pelos números reais. SST com as seis bordas do PDF, mesmos destinos e "Abrir controle SST".
3. Lista de trabalhadores: mesmas colunas, filtros, busca, exportações e miniatura redonda. Só muda o acabamento.
4. Ficha do trabalhador: bloco de foto, nome e apelido sem mudança de posição, apenas cores e fontes. Abas, documentos, pagamentos PF/PJ e ações inalterados.
5. Cadastros pendentes: estilo do PDF no celular, conteúdo atual integral.
6. Eventos, SST, documentos, qualificações, empresas, vínculos e formulários: aplicação da paleta, com prioridade para a leitura das situações. Sem reorganizar.

## Inventário de ações antes de cada tela
Antes de cada tela, listar botões, downloads, relatórios, exportações, filtros e ações que dependem de papel ou de situação. Conferir o mesmo inventário depois da mudança.

## Comparação antes/depois
- Capturas no computador (1440) e no celular (390×844) da mesma tela e do mesmo usuário, antes e depois.
- Um mesmo cadastro com foto e apelido: posição e tamanho da foto, cor do apelido e busca pelo apelido.
- Baixar a foto e um documento, gerar e abrir as exportações Excel/PDF/Docs da lista e do vínculo e o relatório SST. Comparar conteúdo, colunas e formato com o arquivo de antes.
- Testes automatizados atuais e build sem erros.

## Verificado agora vs. planejado
- Verificado: leitura dos 3 anexos e do ZIP, paleta e fontes do HTML, as seis contagens SST que já existem no dashboard e o fato de o indicador de conformidade não existir.
- Planejado, ainda não feito: todas as capturas, a abertura dos arquivos e os testes. Se algum download não puder ser aberto no ambiente, isso será informado.

## Detalhes técnicos
- Tokens HSL em index.css e tailwind.config.ts. Fontes auto-hospedadas.
- Logo e ícones via lovable-assets (os SVGs do ZIP).
- Só arquivos de apresentação. WorkerPhoto, WorkerAvatar e as queries não mudam de lógica.
- Sem publicar. Publicação só com autorização expressa.

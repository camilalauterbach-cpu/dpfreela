# Roadmap

## Vínculo ativo só para vínculos em aberto (29/12)
- [x] Lista de Trabalhadores (selo e filtro), Relatórios e "Vínculo atual" das Pendências de SST passam a considerar só participação ativa em vínculo aberto.
- [x] Mesma regra na ficha (Vínculos e NRs), nas pessoas de cada vínculo, nos relatórios de vínculos, na exportação de pendências e nas Qualificações exigidas (regra de leitura no banco).
- Não alterado: seleção de vínculos para pagamento (lote e histórico) continua listando vínculos encerrados, pois são pagos depois do fim; rotina de vencimento de conformidade e versão antiga sem uso de list_worker_qualifications.
- Verificação: filtro "Vínculo ativo" mostra 12 pessoas, igual à consulta no banco (antes 109); 403 testes passaram, 46 integrações não executadas. Nenhum dado alterado; somente na prévia.

## Quadro "Sem documento" do Painel de SST (29/12)
- [x] Quadro de quem não tem documento passa a ter o mesmo tamanho dos demais, em duas linhas sem transbordar.
- Outra quebra encontrada e ainda não corrigida: lista de Pagamentos no tablet (nomes em várias linhas e total cortado).

## Filtro de validade do Painel de SST (29/12)
- [x] Separar título e explicação dos campos; manter data e evento com larguras iguais e alinhados.
- [x] Conferir 384, 640, 798, 1024 e 1280 px sem sobreposição ou rolagem lateral; data e seletor funcionam, 24 testes do painel passaram e build OK. Nenhum dado alterado; somente na prévia.

## Quadros padronizados em Cadastros pendentes e Eventos (29/12)
- [x] Cadastros pendentes: quadros de altura fixa, selo de pendências com largura única e lista completa no clique.
- [x] Eventos: linhas de altura única, nome e empresa em uma linha cada, período sem quebra.
- Verificação: em 384, 798 e 1280 px, os 20 cartões e os 60 quadros de pendências têm uma única altura por tela e as 9 linhas de eventos medem 68 px; sem rolagem lateral; lista completa abre no clique sem sair da tela; 397 testes passaram, 46 integrações não executadas. Somente na prévia.

## Quebras de visualização nos cabeçalhos (29/12)
- [x] Impedir que os botões comprimam títulos e descrições; reorganizar pela largura disponível.
- [x] Conferir Relatórios e demais cabeçalhos no celular, tablet e computador, incluindo menu aberto e recolhido.
- Verificação: 16 telas em cinco larguras (80 visualizações), sem palavras partidas nos títulos, sobreposição ou rolagem lateral; Relatórios também conferido com menu recolhido em seis larguras de 320 a 1280 px. Capturas de Relatórios no celular e tablet revisadas; 15 testes de relatórios passaram; build OK. Somente na prévia.
- Outras telas apontadas pela usuária: aguardando imagens ou nomes para conferir as quebras específicas.

## Proporção do cabeçalho da ficha
- [x] Reduzir a foto e aproximar nome, apelido e ações do restante da ficha.
- [x] Colocar nome completo acima do apelido, com destaque vermelho conforme a referência.
- [x] Conferir alinhamento em computador e celular: imagem carregada, ações próximas ao nome e apelido, sem transbordamento horizontal a 390 px e sem erros de execução; alterações apenas na prévia.

## E-mail obrigatório e endereço completo
- [x] Sinalizar trabalhadores antigos sem e-mail na lista e na avaliação de campos, preservando os registros.
- [x] Validar e-mail, bairro, cidade e UF ao salvar e manter consulta gratuita por CEP.
- [x] Executar testes e conferir pendências e validação na tela: 18 testes aprovados, avisos nos cadastros antigos, campos obrigatórios impedem salvar e CEP 01001-000 preenche São Paulo/Sé na consulta real; nenhum registro alterado e nenhuma publicação.

## Identificação visual nas fichas e listagens
- [x] Ampliar a foto da ficha e destacar o apelido na cor de ação da marca.
- [x] Incluir miniaturas circulares na lista de trabalhadores e nos trabalhadores alocados nos vínculos.
- [x] Conferir fotos e disposição das telas em computador e celular: fotos reais carregadas na ficha e nas duas listas, sem transbordamento horizontal a 390 px nem erros de execução; quatro testes de acesso privado aprovados. Alterações apenas na prévia, sem publicação.

## Foto no cadastro e na ficha — publicado no domínio
- [x] Publicar as telas com foto no cadastro e foto na ficha no dpfreela.com.
- [x] Conferir na ficha publicada: foto de imagem aparece e arquivo em PDF mantém o download sem mostrar imagem quebrada.
- Verificação: 128 das 136 fotos guardadas são imagem e 8 são PDF. Conferência só de leitura, com sessão própria; nenhum registro ou arquivo alterado.

## Oito achados de segurança selecionados
- [x] Trocar os três acessos por links temporários por downloads autenticados.
- [x] Neutralizar fórmulas e delimitar células do CSV de importação SST.
- [x] Proteger contagens de uso de documentos e validar autorização.
- [x] Validar previews/downloads e testes automatizados; atualizar os seis achados correspondentes.
- Verificação: 20 novos testes passaram, incluindo 6 integrações PostgreSQL reais; suíte geral 320 aprovados e 46 ignorados sem flags, seguida das 39 integrações de aprovação e 6 de segurança executadas separadamente (365 aprovados únicos, 1 ignorado preexistente). Comprovante baixado e comparado byte a byte, documento do evento exibido em URL local, nenhum link assinado emitido. Mesma sessão após revogação: contagens 403 e ambos os arquivos recusados. Preview do vínculo usa o mesmo fluxo autenticado testado; fixture de alocação não exibiu arquivo devido à configuração de requisitos, portanto sua conferência específica de tela não foi concluída. Todos os registros/arquivos fictícios e papel temporário removidos. Mudanças de tela ainda não publicadas neste atendimento.
- [x] Restringir aprovação de documentos por operadores: autorização recebida e proteção aplicada.
- [x] Restringir marcação de pagamento por operadores: autorização recebida e proteção aplicada.

## Publicação autorizada e aprovação PF/PJ no domínio
- [x] Aplicar a correção incremental autorizada e implantar as duas funções de cadastro.
- [x] Reexecutar os testes isolados e confirmar preservação dos pagamentos históricos após instalação.
- [x] Conferir envio e aprovação PF, Pix CNPJ formatado e CNPJ sem formatação no dpfreela.com.
- [x] Remover somente os registros fictícios criados pela conferência e registrar evidências.
- [x] Confirmar publicação funcional no domínio; atualização final documental solicitada na mesma publicação.
- Verificação: três envios e três aprovações reais pela tela (RPC 200), cinco Pix relidos (3 PF e 2 PJ), titularidades preservadas, sem erros de execução e sem rolagem horizontal no celular. Limpeza concluída: 141 trabalhadores, 120 formas de recebimento, 1319 documentos e 1 solicitação; checksum dos pagamentos históricos inalterado. 345 testes aprovados, 1 ignorado preexistente. Exceções históricas permanecem sem saneamento automático.

## Auditoria de aprovação PF/PJ (sem publicação)
- [x] Auditar esquema e migrações aplicadas, sem alterar banco compartilhado.
- [x] Preparar SQL incremental fora do journal e validar em PostgreSQL descartável.
- [x] Corrigir aprovação, normalização, pagamentos, concorrência, preservação e revisão controlada.
- [x] Executar suíte geral: 345 aprovados, zero reprovados, um ignorado preexistente; 39 integrações reais passaram.
- [x] Entregar relatório em docs/approval-audit.md com evidências e limites.
- [x] Instalação/deploy autorizados e releitura PJ final concluídos no domínio em 10/12/2026; exceções históricas permanecem preservadas e documentadas, sem saneamento autorizado.

## ASO vigente nos painéis
- [x] Excluir ASOs substituídos da ficha, da grade, dos totais e das exportações, sem apagar o histórico.
- [x] Testar ASO antigo vencido com substituto vigente e ASO vigente vencido com antigo ainda válido.
- [x] Conferir na tela uma ficha real e o histórico preservado.
- Verificação: 22 testes passaram; a grade e a ficha de Wesley mostram somente o ASO vigente até 04/03/2027, e Documentos abre a revisão vigente, o ASO antigo e a auditoria. Os 113 ASOs foram preservados (103 vigentes e 10 históricos). Alterações ainda não publicadas.

## Lembrete de NRs
- [x] Manter o lembrete atual da equipe; a usuária considerou-o satisfatório e dispensou o novo fluxo de confirmação de identidade.

## Aviso de versão e consulta CNPJ
- [x] Corrigir verificação indevida de versão na prévia e conferir a versão no domínio publicado.
- Verificação: 22 testes passaram; prévia móvel sem consultas indevidas e site publicado com versão respondendo corretamente. A correção ainda não foi publicada.
- [x] Implementar e testar consulta gratuita BrasilAPI no cadastro manual e público, preservando dados anteriores e mostrando CNAEs e situação cadastral sem IA.
- Verificação: 21 testes passaram; consulta real preencheu razão social e mostrou CNAE/situação, dados salvos e relidos na ficha e edição, formulário do Réveillon consultado sem envio e tela móvel conferida. Ficha e acesso temporários removidos. Falta publicar as telas.

## Pix PF/PJ no cadastro manual
- [x] Oferecer Pix ou conta bancária para PF, e PJ quando possui CNPJ; exigir só a modalidade escolhida, com tipo explícito de chave Pix e preenchimento dos dados já salvos na edição.
- [x] Gravar separadamente no painel bancário sem sobrescrever ou duplicar dados existentes.
- [x] Testar validações e cadastro completo com releitura no painel bancário; remover dados fictícios.
- Verificação: 20 testes passaram; cadastro manual com Pix PF e Pix CNPJ aprovado, edição com conta PJ alternativa salva, três formas relidas no painel bancário sem duplicar no novo salvamento; tela móvel conferida. Dados fictícios e papel temporário removidos. Falta publicar.

## CNPJ no cadastro principal
- [x] Exigir CNPJ válido ou declaração Não possui na criação e edição manual, mantendo CPF como identidade.
- [x] Preservar declarações já coletadas e sinalizar pendências de CNPJ nos cadastros antigos.
- [x] Conferir cadastro manual, edição e Pix PJ, com dados fictícios e limpeza ao final.
- Verificação: 30 testes passaram; cadastro manual com Não possui, edição na mesma ficha com CNPJ, Pix PJ salvo e relido, aviso no legado e filtro paginado conferidos na tela; ficha, conta, comprovante e papel temporários removidos. Alterações de tela ainda precisam ser publicadas.

- [x] Corrigir o upload de documentos do evento `RÉVEILLON DE FORTALEZA`, removendo a dependência de um trabalhador fictício.
- [x] Validar o upload real pela aba Documentos do evento, com persistência após recarregar e sem vínculo com trabalhador.
- [x] Corrigir o achado de segurança `_q020_apply_allocation_values` sem alterar o fluxo de alocação.

## Formulário de cadastro por evento
- [x] Formulário público por evento (link público) → aba Cadastros do evento para aprovar/recusar
- [x] Substituir a análise de IA por verificação automática gratuita e ilimitada de duplicidades e divergências.
- [x] Publicar no dpfreela.com e conferir o botão na aba Cadastros.
- Verificação: 8 testes passaram, typecheck e build íntegros; duas chamadas reais seguidas ao mesmo pré-cadastro responderam 200, sem IA no código da função. No site publicado, o diálogo informa sem IA/créditos e Analisar novamente concluiu com status 200, sem erros de execução.

## Publicação e homologação do formulário
- [x] Solicitar publicação e abrir o link publicado de um evento real.
- [x] Enviar todas as respostas e arquivos fictícios no formulário publicado do Réveillon, aprovar pela tela, conferir persistência dos dados, RG/foto e Pix salvo, e remover os registros e arquivos de teste; formulário mantido aberto com autorização.
- Verificação: aprovação do pré-cadastro não conclui admissão; ainda exige apelido e documentos obrigatórios conferidos. Pix ficou salvo, mas o painel de preenchimento bancário abriu vazio no teste.

## Cadastro completo PF/PJ e pagamento por vínculo
- [x] Carregar o Pix salvo no painel bancário e distinguir contas de pessoa física e jurídica.
- [x] Permitir lançar pagamento a partir do trabalhador com vínculo obrigatório, mantendo lote e comprovante.
- [x] Ampliar o formulário público com CNPJ condicional, contas PF/PJ e múltiplas NRs válidas declaradas.
- [x] Aprovar o pré-cadastro preenchendo somente campos vazios e sem duplicar formas de recebimento.
- [x] Testar validações, envio/aprovação e lançamento por vínculo; remover dados fictícios ao final.
- Verificação: 27 testes passaram; envio real com PF/PJ/NRs, aprovação, painel com Pix preenchido e pagamento de R$ 140 por vínculo foram exercitados na tela. Todos os registros e arquivos fictícios foram removidos; formulário do Réveillon permaneceu aberto.

## Homologação publicada do cadastro PF/PJ
- [x] Publicar a versão atual e confirmar as novas seções no formulário do Réveillon.
- [x] Enviar e aprovar um cadastro fictício completo pelo formulário publicado.
- [x] Confirmar o Pix no painel bancário e lançar um pagamento por vínculo.
- [x] Remover todos os registros e arquivos fictícios ao final.
- Verificação: envio pelo formulário publicado, aprovação, NRs, PF/PJ, Pix preenchido e pagamento de R$ 140 por vínculo confirmados na tela; dados e anexos fictícios removidos e formulário mantido aberto.

## Link do formulário com o nome do evento
- [x] Gerar o link com o nome do evento na frente do token (ex.: /cadastro/reveillon-de-fortaleza-<token>).
- [x] Mostrar o nome do evento no título da aba do navegador ao abrir o formulário.
- [x] Manter links antigos só com o token funcionando.
- Verificação: 10 testes do gerador de link passaram; na prévia o link nomeado abre a mesma ficha, e o envio continua bloqueado por CORS apenas na prévia (funciona no domínio publicado).

## Origem do cadastro para alocação
- [x] Mostrar na ficha do trabalhador todos os eventos cujos formulários originaram aquele cadastro.
- [x] Abrir diretamente os cadastros recebidos do evento de origem, sem criar vínculo automático.
- Verificação: ficha exibiu o evento de origem e o botão abriu a aba Cadastros correta; nenhum erro de execução. Registro temporário removido após o teste.

- [x] Endereço: preencher bairro/cidade/UF pelo CEP (ViaCEP/BrasilAPI) e torná-los obrigatórios; e-mail obrigatório (manual e formulário público)
- [x] Link público (já pedia; confirmado): incluir naturalidade (cidade), UF da naturalidade e grau de instrução

## Apelido em vermelho nas listas — publicação
- [x] Levar o apelido vermelho das fichas para as listas de trabalhadores e de alocados nos vínculos.
- [x] Publicar no dpfreela.com e conferir as miniaturas redondas e o apelido em vermelho no site.

## People Premium Signature (plano aprovado)
- [x] Fundação (sombras, bordas finas, foco, navegação, cabeçalho) e Dashboard
- [x] Pessoas: aplicar o acabamento à lista, ficha e Cadastros pendentes, preservando fotos, apelidos e o raio-x unificado.
- [x] Operação: aplicar o acabamento a eventos, vínculos e seus detalhes, sem alterar ações ou exportações.
- [x] Conformidade e formulários: aplicar o acabamento a SST, Qualificações, cadastros internos e formulário público.
- [x] Auditoria final: 26 capturas em desktop e celular sem erros ou rolagem lateral; formulário público conferido com resposta simulada e 37 campos; CSV e PDF de vínculos baixados; 44 testes aprovados. Alterações somente na prévia, sem publicação.

## Troca de Pix ou conta no cadastro
- [x] Fazer a nova forma de pagamento assumir a preferência da versão substituída, sem misturar PF e PJ.
- [x] Arquivar a versão anterior e eventuais duplicidades ativas antes da inserção, restaurando-as se a gravação falhar.
- [x] Manter a leitura da edição e das exportações na nova forma principal.
- Verificação: a falha foi reproduzida em teste antes da correção; 13 testes do cadastro manual e a suíte completa com 341 testes passaram. Compilação íntegra; nenhum dado real foi alterado e nada foi publicado.

## Reorganização das telas (plano aprovado)
- [x] Trabalhadores: só a base, sem selos de pendência, com situação e contador "na base · encontrados".
- [x] Painel de NRs no lugar de Controle de SST, Qualificações e NRs; endereços antigos redirecionam; catálogo em Configurações → Documentos.
- [x] Relatórios com campos marcáveis, filtros, prévia, Excel/CSV/PDF e modelos salvos.
- [x] Menu final e números sem fonte de código nas telas operacionais.
- Verificação: 355 testes aprovados; na prévia, 134 na base, painel com 263 certificados de 81 pessoas, filtros antigos e "válido até" conferidos, CSV/Excel/PDF baixados com os mesmos registros da prévia, modelo salvo, aplicado e excluído. Nada publicado.
- Observação: a matriz de exigências por cargo/vínculo continua disponível dentro do Painel de NRs pelo atalho "Ver o que cada vínculo exige".

## Relatórios com Documentos e Ações
- [x] Base Documentos: documentos vigentes de cada pessoa, com tipo, situação e vencimento.
- [x] Base Ações (histórico de alterações) retirada: a usuária pediu outros três relatórios no lugar.
- [x] Trabalhadores por vínculo com filtro de vínculo e busca; Últimos cachês; Dias alocados em período livre.
- Verificação: 13 testes de relatórios aprovados; na prévia (computador e celular), 163 alocações, 124 cachês (107 pessoas), 116 pessoas com dias em 2026, CSV com os mesmos totais. Nada publicado.

## Corte de nomes longos
- [x] Manter nomes longos em uma linha com reticências nas listas e relatórios, revelando o nome completo pelo clique.
- [x] Conferir o comportamento e o alinhamento em computador e celular, sem alterar exportações ou dados.
- Verificação: 365 testes aprovados e compilação íntegra. Clique e nome completo conferidos em Trabalhadores, Cadastros pendentes, Painel de NRs, Relatórios e trabalhadores de um vínculo real, em 1280 e 384 px. No celular houve 9 nomes cortados em pendências, 12 no vínculo e 4 no relatório; nenhuma rolagem lateral ou erro de execução. Apenas na prévia, sem publicação.

## Refino no celular e relatório de cachês (15/12)
- [x] Cabeçalho do celular: logomarca centralizada e com mais cor; menos quebras de linha no Painel, Cadastros pendentes, Vínculos, Relatórios e selos.
- [x] Detalhes sutis de cor nos painéis internos (cabeçalho de cada tela por área, títulos de tabela, bases dos relatórios).
- [x] Últimos cachês: só valor de cachê, último preenchido por pessoa, quantidade de cachês e filtro "trabalhou nos últimos 12 meses".
- Verificação: 15 testes de relatórios aprovados; 8 telas conferidas a 384 px sem rolagem lateral; relatório com 25 cachês de 25 pessoas, igual ao banco. Nada publicado.

## Depuração geral das funcionalidades (15/12)
- [x] Abrir todas as telas e abas e registrar erros de carregamento (40 endereços, todas as abas).
- [x] Testar botões, filtros, exportações e cadastros com dados fictícios, apagando-os ao final.
- [x] Corrigir o que estava sem ação ou com resultado incorreto e conferir de novo.
- Corrigido: aprovação de lote de pagamento recusada pelo banco; vínculos importados para o lote com R$ 0,00; atalhos de situação do Painel sem filtro; "Documentos pendentes" e "Sem comprovante" do Painel diferentes do Painel de NRs; "Novo grupo" pelo evento e "Novo vínculo" pela ficha sem levar evento/pessoa; "Gerenciar cargos" abrindo a aba errada; "Última avaliação: Invalid Date"; mensagem técnica ao alocar pessoa sem documentos; filtro "Em andamento" ausente em Eventos; CPF, telefone, CNPJ e CEP sem formatação; erro na tela de métricas de revisão.
- [ ] Configurações → Vínculos: aguardando a usuária decidir entre esconder a aba ou fazê-la valer no cadastro de vínculos (hoje salva, mas nada é usado).
- [ ] Telas técnicas (diagnóstico de SST, higiene de cargos, "Importar planilha" do Painel de NRs): mantidas até a usuária decidir se esconde.
- Não conferido daqui: geração de convite (o ambiente de teste é recusado pela lista de origens; o endereço publicado e a prévia são aceitos).

## Clareza das faixas de NRs
- [x] Simplificar para vencidos, até 60 dias e mais de 60 dias, com cartão e NR da mesma cor.
- [x] Conferir filtros, relatórios, legenda e tela em computador e celular: 26 testes passaram; três faixas filtram corretamente, cartões e NRs têm fundos iguais, atalhos antigos preservados e nenhum transbordamento a 384 px.
- [x] Amarelo suave confirmado pela usuária para a faixa de atenção.

## Comprovantes e visualização de NRs
- [x] Impedir validade sem arquivo nas faixas, filtro e relatórios.
- [x] Visualizar certificados no painel e na ficha sem baixar; PDFs renderizados no app com navegação de páginas.
- [x] Testar regras e conferir visualização privada: 383 testes aprovados; PDF de NR06 exibido no painel e na ficha, nenhum download automático ou link assinado.
- [x] Inclusão de todos os trabalhadores confirmada pela usuária.
- [x] Incluir Todos / Com comprovante de NR / Sem comprovante de NR em um único filtro, com exportação da mesma seleção: 134 pessoas = 79 com + 55 sem; CSV dos sem NR inclui quem nunca cadastrou.

## Painel de SST unificado (19/12)
- [x] Renomear para Painel de SST; botão de visualizar só com o olho; quadros de documentos do mesmo tamanho.
- [x] Resumo enxuto (três faixas, Sem documento, Pendências de vínculo) no painel e no Painel inicial, com os mesmos números.
- [x] Opção "Só vínculos ativos": falta de documento apontada apenas pelo cargo de vínculos em aberto.
- Verificação: 390 testes aprovados; no computador e a 384 px, quadros com tamanho único, 24 pessoas em vínculos ativos (igual ao banco), 13 com pendência, 55 sem documento, iguais no Painel inicial.
- [x] ASO: usuária confirmou em 29/12 que continua somente na ficha.
- [x] Conformidade documental: correção autorizada em 29/12; agora considera apenas vínculos de grupos ativos e separa a base de trabalhadores.

## Conformidade e revisão visual (29/12)
- [x] Separar vínculos ativos do total de trabalhadores, incluindo listas, atalhos e exportação.
- [x] Revisar telas do app no celular e computador; corrigir cortes, desalinhamentos e rolagem indevida sem alterar regras.
- [x] Conferir as correções nas telas e executar testes.
- Verificação: 41 telas internas em 384/1280 px, 24 abas em 384/798/1280 px e quatro telas de acesso em dois tamanhos, sem transbordamento da página. Janelas e CSV completo conferidos; 134 trabalhadores separados de 24 vínculos ativos; estados da lista iguais ao painel (2 aptos e 22 bloqueados). 397 testes passaram, 46 integrações não executadas. Nenhum registro fictício criado. Convite e formulário público por evento não incluídos na revisão visual por exigirem acesso próprio. Telas não publicadas; contagens corrigidas na Cloud compartilhada.

## Selos de situação na lista de Trabalhadores (29/12)
- [x] Selos "Vínculo ativo" e "Disponível" com a mesma largura e alinhados na coluna.
- [x] Rótulo "Com vínculo atual" trocado por "Vínculo ativo" na lista, no filtro e nos relatórios (prévia e arquivo).
- Verificação: 20 selos com 120 px de largura e 22 px de altura, mesma posição, sem corte e sem rolagem lateral a 798 e 1280 px; a 384 px a coluna permanece oculta. 398 testes aprovados, 46 integrações não executadas.

## Vínculo encerrado nunca aparece como ativo — telas restantes (29/12)
- [x] Página da participação da pessoa dentro do vínculo mostra a situação do vínculo (Concluído, Encerrado).
- [x] Planilha e PDF exportados do vínculo usam a mesma situação.
- [x] Importação de vínculos nos Pagamentos: abre em "Todos"; "Ativo" traz só vínculos abertos e "Concluído ou encerrado" os demais.
- Verificação: participação em vínculo concluído mostra "Concluído" e em vínculo aberto "Ativo"; vínculo concluído e ficha sem selo "Ativo"; Painel de SST com 12 pessoas em vínculos ativos. 407 testes aprovados, 46 integrações não executadas. Não conferido na tela: importação de pagamentos com linhas (os lotes em rascunho não têm vínculos) e os arquivos exportados do vínculo.

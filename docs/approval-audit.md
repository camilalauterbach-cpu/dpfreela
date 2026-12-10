# DPfreela — auditoria de aprovação PF/PJ e Pix CNPJ

Data: 10/12/2026. **Estado: correção entregue em desenvolvimento; homologação global ainda pendente. Não publicada.**

## Atualização autorizada — publicação e conferência em 10/12/2026

Esta atualização substitui as pendências de instalação, deploy, publicação e releitura PJ descritas no relatório original abaixo; os demais limites e exceções históricas continuam válidos.

- **CORRIGIDO E VALIDADO:** a autorização expressa para publicar foi recebida neste atendimento. A migração incremental `drizzle/migrations/0014_registration_approval_integrity.sql` foi aplicada pela ferramenta oficial ao banco compartilhado; tipos gerados atualizados. As funções `public-event-registration` e `registration-ai-review` foram implantadas.
- **CORRIGIDO E VALIDADO:** publicação funcional conferida em `https://dpfreela.com`, com formulário público e equipe autenticada em conta fictícia temporária, sem adaptador de rede ou mocks. Três cadastros foram enviados pela tela com documentos fictícios: PF, PF/PJ com CNPJ formatado e PF/PJ com CNPJ sem máscara. Três aprovações pela tela retornaram HTTP 200 e abriram as fichas corretas.
- **CORRIGIDO E VALIDADO:** os três Pix PF e os dois Pix PJ foram relidos na tela de dados bancários. CNPJ, razão social, documento do titular e separação PF/PJ também foram confirmados por leitura do banco. Cada ficha manteve apenas o PF como preferencial. Sem erros de execução; tela móvel sem rolagem horizontal.
- **CORRIGIDO E VALIDADO:** nova execução integral com PostgreSQL 17 descartável: **345 aprovados, 0 reprovados, 1 ignorado preexistente**, incluindo 39 integrações reais. Compilação automática da prévia: `build OK`.
- **CORRIGIDO E VALIDADO:** removidos somente os três cadastros fictícios, suas fichas, cinco formas de recebimento, seis documentos e seis arquivos, o evento fictício e a permissão temporária. Estado final igual ao anterior: **141 trabalhadores, 120 formas de recebimento, 1319 documentos e 1 solicitação**. Checksum das formas de recebimento antes da instalação e após a limpeza: `16e5d49462a8643b0b11bbdd6b02aee6` em ambos, comprovando preservação integral desses registros históricos.
- **CORRIGIDO E VALIDADO:** a verificação básica de segurança não encontrou achados; isso não equivale a nova análise profunda de código.
- **PENDENTE (decisão administrativa):** as três duplicidades Pix históricas permanecem intactas; o índice único Pix é adiado enquanto existirem exceções, mas o bloqueio transacional protege novas gravações. Os outros limites fora do escopo da seção 8 permanecem registrados, sem impedir os três fluxos publicados agora exercitados.

Nenhuma solicitação de pessoa real foi aprovada como parte dos testes; foram usadas operações reais do sistema publicado com dados exclusivamente fictícios. A atualização documental final integra a mesma solicitação de publicação.

## 1. Situação real

- **CORRIGIDO E VALIDADO:** 39 testes de integração executam a RPC real em PostgreSQL 17 descartável, exclusivamente em `127.0.0.1:55439`, com tabelas e constraints derivadas da inspeção do esquema atual e dados fictícios.
- **CORRIGIDO E VALIDADO:** suíte geral: **345 aprovados, 0 reprovados, 1 não executado** (teste preexistente ignorado de `SstCertificateDrawer.mutation`). 40 arquivos aprovados. Os 25 cenários exigidos estão individualmente identificados no teste de integração.
- **CORRIGIDO E VALIDADO:** compilação automática da prévia: última entrada `build OK`; `git diff --check` sem problemas. Nenhum build manual foi executado, conforme as restrições do ambiente.
- **PENDENTE:** homologação no ambiente completo, aplicação autorizada da proposta incremental, atualização dos tipos gerados e deploy das duas funções. Nenhuma dessas operações foi executada no banco compartilhado.
- **NÃO APLICÁVEL:** nova publicação neste atendimento; expressamente proibida pela solicitação.

## 2. Auditoria e causas

A definição de `review_registration_submission` no banco compartilhado coincide com a 0009. Seu SHA-256 (`eb9220271ab2385b5047bf8e16dc9323ea8524eb829ef45034b06d788e527ef3`) consta no histórico aplicado. A 0009 não foi presumida: foi confirmada por leitura. Nenhuma migração anterior foi editada.

| Problema | Causa | Estado da correção |
|---|---|---|
| Pagamento inválido ignorado durante aprovação | IFs condicionais simplesmente não inseriam o método | CORRIGIDO E VALIDADO: PF e PJ obrigatórios validados antes das escritas |
| `has_cnpj` nulo no legado | OR com expressão JSON ausente resulta em NULL | CORRIGIDO E VALIDADO: COALESCE explícito; desconhecido não vira declaração de não possuir |
| Aprovações concorrentes com mesmo CPF | SELECT/INSERT sem serialização compartilhada | CORRIGIDO E VALIDADO: bloqueio transacional CPF, FOR UPDATE e constraints existentes; teste simultâneo |
| CNPJ da ficha diferente da empresa do pagamento | Cadastro preservava CNPJ antigo, insert financeiro usava o novo | CORRIGIDO E VALIDADO: bloqueio antes de concluir; CNPJ existente/informado comparados |
| Chave CNPJ de outra empresa | Validação estrutural sem comparação com CNPJ declarado | CORRIGIDO E VALIDADO: chave Pix CNPJ PJ deve corresponder ao CNPJ declarado |
| Duplicidade Pix por e-mail/UUID/telefone | Normalizadores divergentes ou incompletos | CORRIGIDO E VALIDADO: normalizadores TS/SQL comparados em testes reais |
| Contas legítimas de bancos diferentes descartadas | Identidade considerava só agência e conta | CORRIGIDO E VALIDADO: banco, titularidade, modalidade e tipo de conta incluídos |
| Reenvio duplicava arquivo e podia disputar vigência | Inserção incondicional de anexos | CORRIGIDO E VALIDADO: deduplicação por caminho/hash e preservação de vigente, inclusive legado sem tipo |
| Mensagens técnicas expostas | UI mostrava texto bruto de constraints | CORRIGIDO E VALIDADO: mensagens permitidas em português, fallback sem detalhes PostgreSQL |
| Administrador precisava recusar todo o envio | Não havia correção controlada de respostas | CORRIGIDO E VALIDADO no banco: RPC exclusiva admin/manager, justificativa e snapshots originais; não aprova automaticamente |

## 3. Regras e preservação

**Regra:** aprovar deve completar apenas o que falta, registrar corretamente o recebimento PF/PJ e não alterar dados financeiros ou documentais anteriores.

- CPF permanece identidade principal; modelagem atual contém **um CNPJ por trabalhador**. Não foi introduzido suporte a múltiplas empresas nem consolidação automática.
- Nome, nome social, nascimento, filiação, RG, endereço, contatos, razão social, NRs declaradas e CNPJ preenchidos são preservados. Divergências cadastrais exigem confirmação explícita de complemento sem substituição. CNPJ divergente não pode ser contornado por essa confirmação.
- Pagamento preferencial existente não é alterado. Sem preferência, mantém-se a regra vigente: novo recebimento PF vira preferencial; PJ não ganha preferência automática. O índice único de preferência já existia.
- Exclusão lógica de método mantém a linha histórica e permite um novo ativo. CPF excluído/unificado exige revisão do cadastro principal; não é recriado/restaurado silenciosamente.
- Atomicidade: erro de anexo após inserção financeira provoca rollback integral comprovado. Viewer e anônimo não podem aprovar; operator mantém autorização existente para aprovação, mas correção de respostas exige admin/manager.
- Nenhuma chamada de remoção do Storage foi adicionada à aprovação. Os pagamentos realizados, lotes, vínculos, qualificações e NRs existentes não foram regravados.
- Comparação antes/depois da instalação sobre base sintética com trabalhador, pagamentos equivalentes históricos e documento vigente: igualdade integral dos valores originais; única adição documental é campo nullable para hash.

## 4. Exceções históricas

Inspeção somente-leitura do banco compartilhado:
- CPF ativo duplicado: **0 grupos**.
- Preferência ativa duplicada: **0 grupos**.
- Pix ativo equivalente duplicado: **3 grupos**.
- Conta bancária ativa equivalente duplicada: **0 grupos**.
- Caminho de documento ativo repetido: **0 grupos**.

**PENDENTE:** revisão administrativa dos três grupos Pix. Nenhuma linha foi excluída, normalizada retroativamente ou consolidada. A proposta adia o índice único Pix quando houver exceções; guard transacional continua protegendo novas inserções/alterações. Teste concorrente validou essa proteção sem o índice. A consulta de exceções entrega IDs para revisão, sem expor chaves no relatório.

## 5. Interface e evidências

**CORRIGIDO E VALIDADO:** comparação lado a lado, bloqueio de CNPJ divergente, mensagem específica de Pix PJ inválido, revisão com justificativa e aprovação pela UI usando adaptador HTTP exclusivo ao PostgreSQL local. Houve execução completa bem-sucedida: revisão, aprovação, abertura da ficha e bloqueio da outra solicitação; sem erros de execução e sem rolagem horizontal no celular.

**CORRIGIDO, AGUARDANDO VALIDAÇÃO:** última extensão do teste Playwright para releitura dos dois Pix no painel bancário não terminou de forma estável. PF foi lido corretamente; releitura PJ via seleção de conta salva ainda precisa de execução final. Não foi marcada como homologada. Os dois métodos PF/PJ gravados, titularidades, razão social e documentos associados foram confirmados em integração PostgreSQL.

Os testes UI usam sessão fictícia e adaptador de rede, não identidade real. A RPC de aprovação/correção é real e grava apenas no banco descartável. O adaptador simula leituras auxiliares de módulos fora do escopo, não equivale a homologação integral do backend.

## 6. Cobertura dos 25 cenários

**CORRIGIDO E VALIDADO:** 1 novo PF; 2 PF/PJ Pix CNPJ formatado; 3 sem máscara; 4 CPF existente; 5 Pix duplicado com máscara; 6 e-mail caixa diferente; 7 preservação; 8 complemento; 9 preferência; 10 segunda aprovação; 11 recusa; 12 rollback; 13 autorização; 14 concorrência CPF; 15 CNPJ divergente; 16 conta PF/Pix PJ; 17 Pix PF/conta PJ; 18 bancos distintos; 19 UUID equivalente; 20 soft-delete financeiro; 21 documento vigente; 22 arquivo idêntico; 23 legado sem has_cnpj; 24 legado inválido; 25 instalação incremental com registros sintéticos existentes.

Adicionais: PF somente conta; PF/PJ contas; telefone com país; equivalência SQL/TS incluindo CNPJ alfanumérico; correção auditada; identidade não editável e autorização; CPF excluído; método PJ inválido; duplicação por escritor direto; exceção histórica sem índice e concorrência; Pix de outra empresa; nulo/vazio legado; vigente legado; aprovação CNPJ alfanumérico.

## 7. Arquivos

Proposta SQL incremental (fora do journal, não aplicada ao Cloud):
- `.lovable/changes/approval-integrity.sql`
- `.lovable/changes/approval-exceptions.sql`

Aplicação e validação:
- `src/components/events/EventRegistrationTab.tsx`
- `src/components/events/RegistrationCorrection.tsx`
- `src/lib/registration-approval.ts`
- `src/lib/registration-rules.ts`
- `src/lib/registration-payment.ts`
- `src/pages/PublicEventRegistration.tsx`
- `supabase/functions/_shared/registration-rules.ts`
- `supabase/functions/_shared/registration-review.ts`
- `supabase/functions/public-event-registration/index.ts`
- `supabase/functions/registration-ai-review/index.ts`
- `src/lib/__tests__/approval-postgres.integration.test.ts`
- `src/lib/__tests__/registration-approval.test.ts`
- `tests/approval/baseline.sql`, `tests/approval/check_interface.py`, `tests/approval/isolated_api.ts`
- `AGENTS.md`, `roadmap.md`, este relatório.

Execução: inicializar PostgreSQL descartável em loopback porta 55439 com usuário nobody; executar `APPROVAL_ISOLATED_PG=1 bunx vitest run --maxWorkers=2`. Sem essa variável os testes de integração são ignorados e nunca usam credenciais PG do ambiente. A suíte recria somente os schemas do banco loopback explicitamente validado. Os scripts Playwright são evidências específicas desta execução e exigem adaptar a fixture local; não são uma suíte portátil já homologada.

## 8. Outros pontos lidos e limites de escopo

- Formulário público, Edge de envio, análise determinística, RPC, triggers CNPJ, anexos e lista de pré-cadastros: lidos e corrigidos no escopo descrito.
- Cadastro manual e `manual-worker-pix`: lidos; usam regra compartilhada, mas ainda removem letras do documento PJ em alguns payloads. **PENDENTE fora do escopo:** compatibilidade completa CNPJ alfanumérico no cadastro manual.
- `BankDataForm`, `bank-form-logic`, `PaymentMethodForm`, `PaymentMethodsList`, `useWorkerCompletion`: lidos. Formulários bancários paralelos têm validação mais fraca, e alteração explícita de preferência usa duas escritas. **PENDENTE fora do escopo:** não refatorados; nenhuma preferência existente foi alterada neste atendimento. Novo guard protege identidade de método em inserts/updates sem modificar o histórico.
- Consulta BrasilAPI: contratos atuais são numéricos e não foram ampliados. **PENDENTE:** integração completa da consulta para CNPJ alfanumérico; normalização/validação da aprovação já suporta letras. Situação cadastral não comprova aptidão para contratar.
- Qualificações, NRs e vínculos: nenhuma mudança funcional neste atendimento. Base isolada é representativa do recorte da aprovação, não replica todos os triggers de conformidade, auth gerenciada ou Storage.

## 9. Riscos residuais e autorizações

1. **PENDENTE:** autorizar instalação via ferramenta oficial de migração e deploy; enquanto isso a prévia normal continua ligada ao banco antigo. A nova revisão não funciona nesse banco até instalar a RPC.
2. **PENDENTE:** finalizar Playwright com releitura PJ e homologar no ambiente completo autorizado. Não publicar antes disso.
3. **PENDENTE:** decisão administrativa sobre exceções financeiras históricas, sem saneamento automático.
4. **CORRIGIDO, AGUARDANDO VALIDAÇÃO:** hash deduplica novos uploads; anexos antigos sem hash só deduplicam por caminho. Arquivos iguais reenviados com caminhos distintos e sem hash legado não podem ser comparados por conteúdo sem acesso adicional aos arquivos.
5. **NÃO APLICÁVEL:** confirmação de existência/titularidade bancária de Pix; os validadores verificam estrutura e DVs, não consultam DICT nem confirmam conta bancária.
6. **PENDENTE:** banco numérico/nominal usa identificação por nome normalizado; nomes diferentes para o mesmo banco requerem revisão, não fusão automática.

**Conclusão:** entrega técnica validada no recorte PostgreSQL isolado, com exceções e limitações explicitadas; **não declarada homologada globalmente e não publicada**.

# Redesign visual DPfreela — primeira entrega (somente propostas)

## Objetivo
Apresentar uma auditoria visual e duas direções estéticas em mockups independentes, sem tocar no aplicativo. Nenhuma implementação começa antes da sua aprovação expressa.

## Escopo desta entrega
1. Auditoria visual do app atual (dashboard, lista de trabalhadores, ficha individual): hierarquia, agrupamento, proporção, espaçamento, uso de cor, legibilidade, visibilidade das ações. Capturas da prévia como evidência, com dados sensíveis borrados.
2. Duas propostas de alta fidelidade, mesmas três telas e mesmos dados fictícios:
   - People Premium — clara, elegante, humanizada, cor em superfícies suaves (lavanda, menta, pêssego) com azul como ação.
   - People Creative — mais ousada: blocos de cor intensos (coral, turquesa, amarelo), ilustrações de equipe de eventos (headset, capacete, credencial), composição assimétrica no dashboard.
3. Cada proposta inclui paleta (hex), par tipográfico, exemplos de cartões, selos de situação (em dia, vencido, pendente) e avatar redondo com apelido em vermelho abaixo do nome, como já definido.

## Regras respeitadas
- Dashboard mostra apenas os indicadores que já existem: trabalhadores e empresas cadastrados, vínculos e eventos por período e situação, atalhos atuais. Nada inventado.
- Ficha mantém nome acima, apelido vermelho abaixo, foto moderada e ações próximas.
- Rotas, campos, permissões e fluxos inalterados nas telas propostas.
- Dados 100% fictícios e avatares ilustrados/gerados, sem fotos reais.
- Sistema privado: os mockups ficam só nos seus Arquivos, sem link público.

## Entregáveis
- Um arquivo HTML autocontido por proposta (abre no navegador, alterna entre as 3 telas, desktop e celular) e PNGs de cada tela, salvos nos seus Arquivos.
- Documento curto da auditoria com recomendações e comparação lado a lado das duas propostas.

## Fora do escopo agora
Qualquer alteração no código, commit, publicação ou deploy. Após sua escolha, um novo plano descreverá a implementação tela a tela.

## Ponto de atenção
A memória do projeto registra a estética "Navy #1a2744 + Azul #1a56db". Essas propostas substituem essa direção; só atualizo a memória depois que você aprovar uma delas.

## Detalhes técnicos
- Mockups em HTML + Tailwind via CDN em /tmp, fora do repositório; fontes Google (Premium: Plus Jakarta Sans + Inter; Creative: Bricolage Grotesque + Inter).
- Ilustrações geradas com o CLI de mídia; PNGs capturados com Playwright a 1280px e 390px.
- Auditoria usa capturas da prévia (tokens atuais: fundo 210 20% 98%, primária 217 71% 45%, barra lateral 220 33% 14%).
- Entrega em /mnt/documents/redesign/.

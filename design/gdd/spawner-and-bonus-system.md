# GDD — Sistema de Spawner de Peças e Itens Bônus

**Arquivo de referência:** [spawner.ts](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/game/spawner.ts), [shapes.json](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/data/shapes.json), [bonus-items.json](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/data/bonus-items.json)

## 1. Overview
O `ShapeSpawner` gera lotes de `3` peças para o deck do jogador usando seleção ponderada progressiva, prevenção de duplicatas no mesmo lote, garantia matemática de jogabilidade (pelo menos 1 peça encaixável) e injeção dinâmica de itens coletáveis no modo `CollectItems`.

## 2. Player Fantasy
As peças entregues parecem justas e variadas: o jogador progride naturalmente de formas simples para peças maiores conforme avança de nível ou pontuação, nunca recebe um lote inicial impossível de jogar e vê os itens de missão surgirem organicamente nos blocos.

## 3. Detailed Rules
- **Elegibilidade Progressiva (`getEligibleTemplates`):**
  - No modo **Adventure**, são elegíveis os templates com `spawnFromLevel <= levelNumber`.
  - No modo **Classic**, são elegíveis os templates com `scoreForSpawn <= classicScore`.
  - Se o filtro resultar vazio, todos os `16` templates de `shapes.json` ficam disponíveis como fallback.
- **Seleção Ponderada (`pickWeightedTemplate`):**
  - Cada template possui `chanceForSpawn` (peso mínimo `0.01`) usado na roleta ponderada pelo `RngFn` injetado.
- **Atribuição de Cor (`pickItemId`):**
  - Escolhe aleatoriamente um ID dentre `colorItemIds` (`1..6`, excluindo `0` que é reservado ao bloco cinza de bônus), ou usa `oneColorId` fixo caso `singleColorMode` esteja ativo.
- **Regra de Lote de 3 Peças (`refillDeck`):**
  - O deck só é reabastecido quando **todos os 3 slots** estão vazios (`null`).
  - Evita repetir o mesmo `templateId` dentro do mesmo lote de 3 peças (exceto se o pool elegível se esgotar).
  - Nos 2 primeiros slots, sorteia livremente. Se nenhum dos 2 primeiros couber no tabuleiro atual, o **3º slot (`i === 2 && !hasFit`)** força `requireFit = true`, filtrando apenas templates que caibam em alguma posição do tabuleiro.
- **Anexo de Itens Bônus (`maybeAttachBonus`):**
  - Ativo apenas quando `levelType === 'CollectItems'`.
  - Calcula a demanda real de cada `bonusItemId` alvo: $\text{necessário} = \text{remaining} - (\text{noTabuleiro} + \text{noDeck})$.
  - Se houver ao menos 1 item necessário, há **1/3 de chance** (`rngInt(rng, 0, 3) === 0`) de anexar um item bônus escolhido aleatoriamente entre os necessários.
  - O bloco escolhido na peça tem sua cor alterada para `itemId = 0` (cinza) e recebe `bonusItemId`.
  - Se a peça tiver `>= 3` blocos, há **50% de chance** (`rngInt(rng, 0, 2) === 0`) de anexar um **segundo** item bônus do mesmo tipo em outro bloco **não-adjacente** (distância de Manhattan $> 1$).

## 4. Formulas
- **Probabilidade de seleção de um template $i$:**
  $$P(i) = \frac{\max(0.01, w_i)}{\sum_{k \in \text{pool}} \max(0.01, w_k)}$$
  onde $w_i = \text{chanceForSpawn}_i$.
- **Demanda líquida de bônus:**
  $$\text{needed}(b) = \text{target.remaining}(b) - \text{countOnBoard}(b) - \text{countInDeck}(b)$$
- **Critério de não-adjacência para 2º bônus:**
  $$|r_2 - r_1| + |c_2 - c_1| > 1$$

## 5. Edge Cases
- **Nenhum template elegível cabe no tabuleiro:** Quando `requireFit = true` e nenhum template do pool elegível cabe, o spawner faz fallback para **todos** os `16` templates da lista completa buscando qualquer um que caiba. Se absolutamente nenhum couber, retorna um template normal e a sessão detectará `PreFailed`.
- **Peça com menos de 3 blocos:** Nunca recebe 2 itens bônus, evitando poluição visual ou blocos adjacentes com bônus.
- **Excesso de itens no tabuleiro:** Como o cálculo desconta os itens já presentes no tabuleiro e no deck, o spawner para de gerar novos itens de um tipo assim que já houver exemplares suficientes em jogo para completar a meta.

## 6. Dependencies
- [Board](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/game/board.ts) (`canPlaceShapeAnywhere`, `countBonusesOnBoard`)
- [TargetTracker](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/game/targets.ts) (`targets` restantes)
- [rng.ts](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/game/rng.ts) (`makeRng`, `rngInt`)

## 7. Tuning Knobs
- `data/shapes.json`: `scoreForSpawn`, `chanceForSpawn`, `spawnFromLevel`, `grid` (`5×5`).
- Probabilidade de anexo de bônus: `1/3` (hardcoded em `maybeAttachBonus`).
- Probabilidade de 2º bônus não-adjacente: `1/2` quando `blocks.length >= 3`.

## 8. Acceptance Criteria
- O deck de 3 peças gerado por `refillDeck` sempre contém pelo menos 1 peça encaixável se existir qualquer peça no catálogo que caiba no tabuleiro.
- No modo `Classic` com `score = 0`, apenas templates com `scoreForSpawn <= 0` são sorteados.
- Em níveis `CollectItems`, itens bônus anexados mudam o `itemId` do bloco para `0` (cinza) e nunca são colocados em blocos adjacentes na mesma peça.

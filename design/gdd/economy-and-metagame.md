# GDD — Economia, Bônus Diário, Lucky Spin, Level Up e Loja

**Arquivos de referência:** [ModalManager.ts](file:///e:/Develop/GAME_DEV/Blockz%20Out/new-blockzout/src/ui/ModalManager.ts), [storage.ts](file:///e:/Develop/GAME_DEV/Blockz%20Out/new-blockzout/src/services/storage.ts), [progression.ts](file:///e:/Develop/GAME_DEV/Blockz%20Out/new-blockzout/src/game/progression.ts), [config.json](file:///e:/Develop/GAME_DEV/Blockz%20Out/new-blockzout/data/config.json)

## 1. Overview
A economia de **Blockz Out** é desenhada com **escassez estratégica de Power-Ups** para preservar a tensão do gameplay, valorizar **BZ Coins** e sustentar monetização (anúncios premiados e IAPs). Power-ups são recursos raros e de alto impacto, nunca entregues em excesso.

## 2. Player Fantasy
Cada Power-Up (especialmente **Martelinho** e **Giga-Bomba**) parece um trunfo precioso guardado para momentos críticos. Ganhar moedas ao vencer fases, subir de nível ou completar 7 dias no Bônus Diário traz sensação real de conquista.

## 3. Detailed Rules
- **Saldo e Inventário Inicial (`StorageService`, schema v4):**
  - Todo novo jogador inicia com `startingCoins = 30` BZ Coins.
  - Inventário inicial enxuto: **`1×` de cada Power-Up** (`rotate: 1, swap: 1, bomb: 1, hammer: 1`) apenas como amostra tática.
- **Preços dos Power-Ups (Loja de Itens, 1-tap):**
  - **Gira-Peça (`rotate`)**: `40 BZ`
  - **Troca-Peça (`swap`)**: `50 BZ`
  - **Martelinho (`hammer`)**: `75 BZ`
  - **Giga-Bomba (`bomb`)**: `100 BZ`
- **Revive / Continuar (`continuePrice`):**
  - Custa **`60 BZ`** na tela `FIM DE JOGO?` (requer ~2 a 3 vitórias no Gems Out para custear um revive).
- **Recompensas por Partida (`progression.ts`):**
  - **Gems Out (Vitória):** `8 + stars * 4 + min(10, floor(score / 40))` BZ Coins (`12–30 BZ` por fase) e `35 + stars * 20 + min(30, floor(score / 15))` XP.
  - **Time Attack / Star Hunter / Derrota:** `clamp(floor(score / 45), 3, 20)` BZ Coins e `clamp(floor(score / 8) + moveCount * 2, 12, 95)` XP.
- **Recompensas de Level Up (`getRewardsForPlayerLevel`):**
  - **Níveis normais:** `min(120, 25 + newLevel * 10)` BZ Coins + **`1×` item tático** (`Gira-Peça` nos ímpares, `Troca-Peça` nos pares).
  - **Marcos a cada 5 níveis (Nv 5, 15, 25...):** `min(180, 65 + newLevel * 10)` BZ Coins + **`1× Martelinho`**.
  - **Marcos a cada 10 níveis (Nv 10, 20, 30...):** `min(250, 100 + newLevel * 10)` BZ Coins + **`1× Giga-Bomba`**.
- **Bônus Diário (`showDailyBonus` — 7 dias):**
  - Dia 1: `15 BZ` | Dia 2: `25 BZ` | Dia 3: `1× Gira-Peça` | Dia 4: `40 BZ` | Dia 5: `1× Troca-Peça` | Dia 6: `60 BZ` | Dia 7 (**Baú Especial**): `100 BZ + 1× Giga-Bomba + 1× Martelinho`.
- **Lucky Spin (`showLuckySpin` — 8 fatias):**
  - 1 giro grátis a cada `4h` (`luckySpinCooldownMs = 14400000`), opção de girar assistindo anúncio ou pagando `spinCost = 50 BZ`.
  - Fatias equiprováveis: `[15 BZ, 25 BZ, 1× Girar, 40 BZ, 120 BZ, 20 BZ, 1× Trocar, 1× Martelinho]`.
  - **EV em moedas puras:** `27,5 BZ` (< `50 BZ` — elimina qualquer possibilidade de loop infinito).
  - **EV total (moedas + itens):** `48,1 BZ` (< `50 BZ` — emocionante sem quebrar a economia).
- **Loja de BZ Coins (`showCoinsShop`):**
  - Anúncio grátis (`+15 BZ`), 5 pacotes escalonados (`100` a `5000 BZ` com descontos progressivos até `-50%`), pacotes promocionais e remoção de anúncios (`noAds`).

## 4. Tuning Knobs (`data/config.json`)
- `startingCoins`: `30`
- `coinsForAd`: `15`
- `continuePrice`: `60`
- `spinCost`: `50`
- `powerUpPrices`: `{ rotate: 40, swap: 50, hammer: 75, bomb: 100 }`

# GDD — Modos de Jogo, Fases e Fluxo de Sessão

**Arquivos de referência:** [session.ts](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/game/session.ts), [targets.ts](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/game/targets.ts), [MapScene.ts](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/scenes/MapScene.ts), [levels.json](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/data/levels.json)

## 1. Overview
**Blockz Out** possui dois modos principais de jogo (**Clássico** e **Aventura**), suportados por uma máquina de estados determinística (`GamePhase`), sistema de metas (`Score` e `CollectItems`) e fluxo de segunda chance (`PreFailed` / `Revive`).

## 2. Player Fantasy
- **Modo Clássico:** Sessão infinita e relaxante de busca por recorde pessoal, com continuidade automática caso o jogador feche o jogo no meio da partida.
- **Modo Aventura:** Jornada estruturada de `120` fases com mapas coloridos, objetivos variados (bater metas de pontos ou resgatar itens específicos) e sensação clara de progresso.

## 3. Detailed Rules
- **Modo Clássico (`mode: 'Classic'`):**
  - Carrega `data/classic-level.json` (grade `8×8` limpa, `levelType: 'Classic'`, sem metas de vitória).
  - Restaura automaticamente `classicSave` do `StorageService` caso exista uma partida em andamento (`score`, `combo`, `missCounter`, células ocupadas).
  - Salva o estado automaticamente a cada jogada e no evento `shutdown` da `GameScene`. Ao confirmar derrota (`Failed`), limpa `classicSave`.
  - A HUD exibe a pontuação atual no centro e o recorde (`bestScore` com ícone de coroa) no topo direito.
- **Modo Aventura (`mode: 'Adventure'`):**
  - Contém `120` níveis em `data/levels.json` (+ níveis customizados criados no Editor).
  - **Mapa de Estágios (`MapScene`):** Exibe níveis em grades de `8×8` (`64` níveis por página/estágio), com paginação `◀ PREV` / `NEXT ▶` (`stageIndex`).
    - Nível atual desbloqueado: dourado (`0xffca28`).
    - Concluído tipo `CollectItems`: verde (`0x34c759`).
    - Concluído tipo `Score`: azul (`0x3b82f6`).
    - Bloqueado: escuro semitransparente (`alpha = 0.45`).
  - **Tipos de Objetivo (`TargetTracker`):**
    - `Score`: Acumular `amount` pontos na partida (HUD mostra `score / total`).
    - `CollectItems`: Coletar `amount` de cada `bonusItemId` definido em `targets` destruindo as linhas/colunas onde os itens estão (HUD mostra ícone + contador `remaining`).
  - **Ciclo de Fundo:** A imagem de fundo (`bg1` a `bg5`) alterna ciclicamente por `1 + ((levelNumber - 1) % 5)`.
- **Máquina de Estados (`GamePhase`):**
  1. `PrepareGame` / `Tutorial` → `Playing` (ao iniciar a cena).
  2. `Playing` ↔ `Paused` (botão de pausa abre menu com `CONTINUE`, `RETRY`, `EXITGAME`).
  3. `Playing` → `WinWaiting` (quando `mode === 'Adventure'` e `targetTracker.isComplete()`) → após `450ms`, `confirmWin()` muda para `Win`, desbloqueia `levelNumber + 1` e exibe popup de vitória (`NEXTLEVEL` / `EXITGAME`).
  4. `Playing` → `PreFailed` (quando `!hasAnyValidMove()`, ou seja, nenhuma peça restante no deck cabe no tabuleiro).
- **Fluxo de Revive (`PreFailed`):**
  - Após `300ms`, abre o popup `ALMOST` com contagem regressiva de `failedTimerStart = 5` segundos (tocando `warningTime` a cada segundo).
  - O jogador pode reviver pagando `continuePrice = 15` moedas ou clicando em `WHATCHADS` (botão de anúncio simulado), o que chama `session.revive()`, substituindo os 3 slots do deck por peças garantidamente encaixáveis (`requireFit = true`) e retornando para `Playing`.
  - Se clicar em `NO` ou o timer chegar a `0`, chama `confirmFail()` → `Failed` e exibe o popup `YOULOSE` com a pontuação final.

## 4. Formulas
- **Paginação do Mapa:**
  $$\text{perStage} = \text{maxLevelsInRow} \times \text{maxRows} = 8 \times 8 = 64$$
  $$\text{totalStages} = \max\left(1, \left\lceil \frac{|\text{allLevels}|}{64} \right\rceil\right)$$
- **Seed determinística por nível:**
  $$\text{seed} = \text{seedFrom}(\text{config.seed}) + (\text{mode} = \text{'Adventure'} ? \text{levelNumber} \times 31 : 0)$$

## 5. Edge Cases
- **Revive sem peças possíveis no tabuleiro:** Se mesmo após gerar 3 peças com `requireFit = true` nenhuma couber (tabuleiro 100% travado), `session.revive()` transiciona diretamente para `Failed`.
- **Retry no Modo Clássico:** Clicar em `RETRY` no menu de pausa limpa `classicSave` antes de reiniciar a cena para garantir um tabuleiro limpo.
- **Último nível da Aventura:** Quando `levelNumber === allLevels.length`, o botão `NEXTLEVEL` é omitido no popup de vitória, restando `EXITGAME` para o mapa.

## 6. Dependencies
- [LevelRepository](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/services/levelRepository.ts)
- [StorageService](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/services/storage.ts)
- [ShapeSpawner](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/game/spawner.ts)

## 7. Tuning Knobs
- `config.continuePrice` (`15`) — custo em moedas para reviver.
- `config.failedTimerStart` (`5`) — segundos da contagem regressiva de revive.
- `config.maxLevelsInRow` (`8`) e `config.maxRows` (`8`) — grade da página no mapa.
- `data/levels.json` (`120` fases) e `data/tutorial-levels.json` (`2` fases).

## 8. Acceptance Criteria
- No Modo Clássico, fechar e reabrir a cena restaura tabuleiro, pontuação, combo e `missCounter`.
- No Modo Aventura, completar todas as metas transiciona para `WinWaiting` → `Win` e desbloqueia o próximo nível no `MapScene`.
- Ficar sem jogadas válidas no deck aciona `PreFailed` com contagem regressiva de 5 segundos e opção funcional de revive.

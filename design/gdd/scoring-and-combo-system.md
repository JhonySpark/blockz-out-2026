# GDD — Sistema de Pontuação e Combo

**Arquivo de referência:** [scoring.ts](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/game/scoring.ts), [config.json](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/data/config.json)

## 1. Overview
O `ScoreTracker` gerencia a pontuação da partida e o multiplicador de combo/streak. O sistema recompensa jogadas consecutivas que limpam linhas e oferece uma janela de tolerância de até `3` jogadas sem limpeza antes de zerar o combo.

## 2. Player Fantasy
Manter uma sequência de limpezas cria ritmo e tensão estratégica: cada combo aumenta o multiplicador de pontos, acende a borda brilhante do tabuleiro, dispara sons musicais crescentes (`combo1` a `combo6`) e treme a câmera proporcionalmente ao impacto.

## 3. Detailed Rules
- **Quando há limpeza de linhas (`linesCleared > 0`):**
  1. `combo` é incrementado em `+1`.
  2. `missCounter` é zerado (`0`).
  3. Os pontos da jogada são calculados e somados ao `score` total.
- **Quando não há limpeza (`linesCleared === 0`):**
  1. `missCounter` é incrementado em `+1`.
  2. Se `missCounter >= resetComboAfterMoves` (padrão `3`), `combo` é resetado para `0` e `missCounter` volta para `0`.
  3. Nenhum ponto é concedido pelo simples posicionamento da peça (`points = 0`).
- **Feedback Audiovisual (`GameScene.onShapePlaced`):**
  - Tremor de câmera (`shake`) com intensidade proporcional a `min(3, linesCleared) * 0.005` por `120ms`.
  - Som de combo escalonado de `combo1` até `combo6` (`clamp(combo, 1, 6)`).
  - Borda luminosa (`fieldOutline`) fica visível enquanto `combo > 1`.
  - Texto flutuante exibe `+X` (verde) para `combo === 1` ou `COMBO xN! +X` (dourado) para `combo > 1`.
- **Recorde (`bestScore`):**
  - No Modo Clássico, sempre que `score > bestScore`, o recorde é atualizado imediatamente no `StorageService` e na HUD.

## 4. Formulas
- **Pontuação por jogada com limpeza:**
  $$\text{points} = \text{scorePerLine} \times \text{linesCleared} \times \text{combo}$$
  Com $\text{scorePerLine} = 10$:
  - 1ª limpeza de 1 linha (`combo = 1`): $10 \times 1 \times 1 = 10$ pontos.
  - 2ª limpeza seguida de 2 linhas (`combo = 2`): $10 \times 2 \times 2 = 40$ pontos.
  - 3ª limpeza seguida de 3 linhas (`combo = 3`): $10 \times 3 \times 3 = 90$ pontos.
- **Condição de reset do combo:**
  $$\text{se } \text{missCounter} \ge \text{resetComboAfterMoves} \implies \text{combo} = 0,\ \text{missCounter} = 0$$

## 5. Edge Cases
- **Tolerância entre limpezas:** Fazer 2 jogadas sem limpar linhas (`missCounter = 2`) e limpar na 3ª jogada preserva o combo anterior e o incrementa normalmente (não reseta).
- **Áudio acima de 6 combos:** `AudioService.playCombo` limita o índice de áudio entre `1` e `6` (`combo6`), evitando erro de chave inexistente em sequências longas.
- **Persistência no Clássico:** `combo` e `missCounter` são salvos junto ao `ClassicSaveState` para que o jogador não perca seu streak ao fechar e retomar o jogo.

## 6. Dependencies
- [Board](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/game/board.ts) (fornece `linesCleared`)
- [TargetTracker](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/game/targets.ts) (consome `points` em fases de tipo `Score`)
- [StorageService](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/services/storage.ts) (persiste `bestScore` e `classicSave`)

## 7. Tuning Knobs
- `config.scorePerLine` (`10`) — pontos base por linha ou coluna limpa.
- `config.resetComboAfterMoves` (`3`) — número de jogadas sem limpeza até perder o combo.

## 8. Acceptance Criteria
- Limpar 1 linha com `combo = 0` resulta em `combo = 1` e `10` pontos.
- Limpar 2 linhas na jogada seguinte resulta em `combo = 2` e `40` pontos (`score = 50`).
- Fazer 3 jogadas seguidas sem limpar linhas zera `combo` para `0`.
- Fazer 2 jogadas sem limpar e limpar na 3ª mantém e incrementa o `combo`.

# GDD — Sistema de Tabuleiro, Peças e Encaixe

**Arquivo de referência:** [board.ts](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/game/board.ts), [GameScene.ts](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/scenes/GameScene.ts), [shapes.json](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/data/shapes.json)

## 1. Overview
O sistema de tabuleiro gerencia uma grade 2D (padrão `8×8`), o posicionamento de peças poliominó normalizadas a partir de templates `5×5`, o feedback visual de arraste com preview fantasma, a detecção simultânea de linhas horizontais e colunas verticais completas e a limpeza das células preenchidas.

## 2. Player Fantasy
O jogador sente controle tátil e precisão imediata ao arrastar peças coloridas para o tabuleiro: a peça flutua acima do dedo para não ficar encoberta, encaixa suavemente com um preview transparente e ilumina antecipadamente as linhas e colunas que serão destruídas antes mesmo de soltar.

## 3. Detailed Rules
- **Estrutura da Grade (`Board`):**
  - Cada célula (`CellState`) possui `row`, `col`, `itemId` (`-1` se vazia, `0..6` se ocupada), `bonusItemId` (`0..5` ou `null`), `disabled` (`boolean`) e `highlighted` (`boolean`).
  - Células com `disabled === true` não podem receber blocos e são ignoradas na renderização de tiles do tabuleiro.
  - Células com `highlighted === true` recebem destaque visual azulado (`0x609fff`).
- **Normalização de Peças (`normalizeShapeTemplate`):**
  - Os `16` templates em `data/shapes.json` são matrizes booleanas `5×5`.
  - Ao instanciar uma peça (`DeckShape`), as coordenadas ativas são deslocadas para a origem `(0, 0)` subtraindo `minR` e `minC`, calculando `width` e `height` exatos da bounding box.
- **Mecânica de Arraste (Drag & Drop):**
  - O deck exibe até `3` slots na parte inferior (`DECK_Y = 1085`, `slotX = 140 + i * 220`, miniatura de `36px` por bloco).
  - Peças no deck que não cabem em lugar nenhum do tabuleiro ficam com opacidade reduzida (`alpha = 0.28`).
  - Ao pressionar um slot válido durante a fase `Playing`, cria-se um `dragContainer` com blocos no tamanho real da célula (`cellSize`).
  - Durante o movimento (`pointermove`), a peça é posicionada em `(pointer.x, pointer.y - 130)` (`DRAG_VERTICAL_OFFSET = 130`) para evitar oclusão pelo dedo em telas touch.
  - A célula-âncora `(originRow, originCol)` é calculada arredondando o canto superior esquerdo da peça em relação a `(boardLeft, boardTop)`.
- **Preview e Validação (`canPlaceShapeAt` / `getFilledLines`):**
  - Uma peça só pode ser posicionada se **todos** os seus blocos caírem dentro dos limites da grade (`isInside`) e em células não desabilitadas e vazias (`itemId === -1`).
  - Quando válida, exibe-se um preview fantasma (`alpha = 0.45`) nas células alvo e retângulos brancos semitransparentes (`alpha = 0.25`) sobre todas as linhas e colunas que seriam completadas por essa jogada.
- **Limpeza de Linhas (`clearLines`):**
  - Após `placeShapeAt`, `getFilledLines()` verifica todas as linhas horizontais e colunas verticais onde nenhuma célula está vazia ou desabilitada (`!cell.disabled && cell.itemId !== -1`).
  - Todas as linhas e colunas completas encontradas são limpas simultaneamente (células voltam a `itemId = -1` e `bonusItemId = null`), retornando snapshots únicos (sem duplicar a interseção de linha+coluna) para contabilização de bônus.

## 4. Formulas
- **Tamanho dinâmico da célula em tela:**
  $$\text{cellSize} = \left\lfloor \frac{624}{\max(\text{rows}, \text{columns})} \right\rfloor$$
  (Para grade `8×8`, $\text{cellSize} = 78\text{ px}$.)
- **Cálculo de origem no grid durante o arraste:**
  $$\text{originCol} = \text{round}\left(\frac{\text{dragX} - \frac{\text{width} \cdot \text{cellSize}}{2} - \text{boardLeft}}{\text{cellSize}}\right)$$
  $$\text{originRow} = \text{round}\left(\frac{\text{dragY} - \frac{\text{height} \cdot \text{cellSize}}{2} - \text{boardTop}}{\text{cellSize}}\right)$$
- **Total de linhas limpas por jogada:**
  $$\text{linesCleared} = |\text{filledRows}| + |\text{filledCols}|$$

## 5. Edge Cases
- **Interseção linha + coluna simultânea:** `clearLines` usa um `Map<string, CellState>` indexado por `"row,col"`, garantindo que a célula de cruzamento seja limpa e contabilizada uma única vez (ex.: um item bônus no cruzamento não é contado em dobro).
- **Células desabilitadas bloqueiam linhas:** Em `getFilledLines`, uma célula com `disabled === true` retorna `false` para `isFilled`, impedindo que uma linha/coluna contendo obstáculos desabilitados seja considerada completa.
- **Drop inválido:** Se o jogador soltar a peça fora do tabuleiro ou sobre células ocupadas (`hoverOrigin === null`), a peça retorna ao seu slot original no deck sem consumir a jogada.
- **Template vazio:** `normalizeShapeTemplate` trata matrizes sem blocos ativos retornando `blocks: []`, `width: 0`, `height: 0`, e `canPlaceShapeAt` retorna `false`.

## 6. Dependencies
- [GameSession](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/game/session.ts) (orquestração de jogadas e deck)
- [ScoreTracker](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/game/scoring.ts) (cálculo de pontos das linhas limpas)
- [AudioService](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/services/audio.ts) (`placeShape`, `blockDestruction`, vibração)

## 7. Tuning Knobs
- `BOARD_MAX_PX = 624` (largura/altura máxima do tabuleiro em pixels lógicos)
- `BOARD_CENTER_Y = 540` (posição vertical central do tabuleiro)
- `DECK_Y = 1085` (posição vertical do deck de 3 peças)
- `DRAG_VERTICAL_OFFSET = 130` (deslocamento vertical acima do ponteiro ao arrastar)
- `data/items.json` (`id 0..6`, paletas de 7 cores para renderização chanfrada `128×128`)

## 8. Acceptance Criteria
- Arrastar uma peça válida exibe preview fantasma e destaca linhas/colunas que serão completadas.
- Soltar em posição inválida restaura a peça ao deck sem alterar o tabuleiro nem o `moveCount`.
- Completar 1 linha e 1 coluna simultaneamente limpa ambas, retorna `linesCleared = 2` e conta células de interseção apenas uma vez.
- Peças que não cabem em nenhuma posição ficam visualmente esmaecidas (`alpha = 0.28`) no deck.

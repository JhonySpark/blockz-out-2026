# GDD — Blockz Out Studio (Level Editor, Shape Editor e Gerador Procedural)

**Arquivos de referência:** [LevelEditorUI.ts](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/ui/LevelEditorUI.ts), [levelRepository.ts](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/services/levelRepository.ts)

## 1. Overview
O **Blockz Out Studio** é um editor visual completo integrado ao jogo (via `#ui-overlay`), permitindo criar, editar, testar, gerar proceduralmente e exportar/persistir níveis do Modo Aventura e templates `5×5` de peças.

## 2. Player Fantasy
Designers e jogadores avançados podem prototipar novos tabuleiros, testar layouts com obstáculos e peças customizadas instantaneamente dentro do próprio jogo, sem ferramentas externas.

## 3. Detailed Rules
- **Acesso ao Editor:** Disponível no Menu Principal (`LEVEL EDITOR`), no popup de Configurações e no cabeçalho do Mapa (`EDITOR`).
- **Aba Level Editor:**
  - **Grade Interativa:** Clique esquerdo aplica o pincel selecionado; clique direito alterna o estado `disabled` da célula (removendo bloco/bônus existente).
  - **Pincéis (`BrushMode`):**
    - `paint`: Pinta a célula com a cor selecionada (`id 0..6` de `items.json`).
    - `bonus`: Marca/desmarca a célula com item bônus (`bonusItems[c]`).
    - `erase`: Limpa bloco e bônus da célula (`itemId = -1`).
    - `highlight`: Alterna destaque visual da célula (`highlighted[c]`).
    - `disable`: Alterna célula bloqueada (`disabled[c]`).
  - **Propriedades do Nível:** Seletor de nível, criação de novo nível (`createNewLevel` com grade `8×8` e meta `Score = 200`), exclusão de níveis customizados, tipo de nível (`Score` ou `CollectItems`) e edição de metas (`targets`).
  - **Gerador Procedural (`generateProceduralLevel`):**
    - Configurável por **% de células vazias** (`emptyPercentage`) e modo **Simétrico** (`symmetrical` — espelhamento nos 4 quadrantes) ou aleatório.
    - Em níveis `CollectItems`, aplica `20%` de chance de anexar bônus nas células preenchidas.
    - **Pós-processamento anti-linha cheia:** Verifica todas as linhas e colunas geradas; se alguma nascer 100% preenchida, esvazia aleatoriamente uma célula dela para evitar que o nível comece já limpando linhas.
- **Aba Shape Editor:**
  - Permite selecionar qualquer um dos `16` templates de `shapes.json`, clicar nas células da matriz `5×5` para ligar/desligar blocos e ajustar `scoreForSpawn`, `chanceForSpawn` e `spawnFromLevel`.
- **Persistência:**
  - Níveis salvos e shapes editados são gravados em `customLevels` e `customShapes` no `StorageService` e mesclados sobre os dados padrão pelo `LevelRepository`.

## 4. Formulas
- **Probabilidade de preenchimento no gerador procedural:**
  $$\text{fillChance} = \text{clamp}\left(1 - \frac{\text{emptyPercentage}}{100},\ 0.05,\ 0.85\right)$$
- **Espelhamento 4-way (quando `symmetrical === true`):**
  Para cada $(r, c)$ sorteado no quadrante superior esquerdo ($r < \lceil\text{rows}/2\rceil$, $c < \lceil\text{cols}/2\rceil$), preenche:
  $$(r, c),\ (r, \text{cols}-1-c),\ (\text{rows}-1-r, c),\ (\text{rows}-1-r, \text{cols}-1-c)$$

## 5. Edge Cases
- **Linha ou coluna acidentalmente completa na geração procedural:** O algoritmo quebra automaticamente qualquer linha/coluna 100% preenchida sorteando uma célula para resetar (`cells = -1`, `bonusItems = false`).
- **Exclusão de nível padrão:** `deleteCustomLevel` remove apenas sobrescritas de `customLevels`; níveis nativos de `data/levels.json` permanecem intactos no repositório base.

## 6. Dependencies
- [LevelRepository](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/services/levelRepository.ts)
- [StorageService](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/services/storage.ts)
- [AppContext](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/appContext.ts)

## 7. Tuning Knobs
- `emptyPercent` padrão no UI: `65%`
- `symmetrical` padrão no UI: `true`
- Chance de bônus na geração procedural `CollectItems`: `0.2` (`20%`)

## 8. Acceptance Criteria
- Criar um novo nível no Editor o adiciona ao `LevelRepository` e o torna jogável.
- O gerador procedural nunca produz uma grade inicial com alguma linha ou coluna completamente preenchida.
- Alterar uma matriz `5×5` no Shape Editor e salvar reflete imediatamente nas peças geradas em novas partidas.

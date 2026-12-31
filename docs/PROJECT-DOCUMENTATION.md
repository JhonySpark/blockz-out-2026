# Blockz Out — Documentação Técnica e Visão Geral do Projeto

> **Blockz Out** (*Block Puzzle Adventure*) é um jogo de quebra-cabeça em grade 2D construído para Web, com foco em partidas rápidas no **Modo Clássico (Endless)** e progressão por fases no **Modo Aventura (120 níveis)**, além de um estúdio integrado de criação de níveis e peças.

---

## 1. Visão Geral

Em **Blockz Out**, o jogador recebe lotes de 3 peças poliominó por vez e deve posicioná-las em um tabuleiro (padrão `8×8`) para completar linhas horizontais ou colunas verticais. Linhas e colunas completas são limpas imediatamente, concedendo pontos multiplicados pelo combo ativo e coletando itens bônus em fases de objetivo.

- **Resolução lógica:** `720 × 1280` (retrato / mobile-first), com escala `Phaser.Scale.FIT` e centralização automática (`CENTER_BOTH`).
- **Idiomas suportados:** Inglês (`en`), Espanhol (`es`) e Português (`pt`) via [data/localization.json](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/data/localization.json).
- **Documentação de Design (GDD):** Consulte o índice completo em [design/gdd/systems-index.md](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/design/gdd/systems-index.md).

---

## 2. Stack Tecnológica

| Camada | Tecnologia | Versão | Papel no Projeto |
| :--- | :--- | :--- | :--- |
| **Engine / Renderer** | Phaser | `4.2.1` | Loop de jogo, cenas, renderização WebGL com fallback Canvas, input de ponteiro, tweens, câmera e áudio |
| **Linguagem** | TypeScript | `7.0.2` | Tipagem estrita (`strict: true`, target `ES2023`) para lógica pura, cenas e UI |
| **Bundler / Dev Server** | Vite + `vite-plugin-singlefile` | `8.3.4` / `2.3.3` | HMR em desenvolvimento, build padrão (`dist/`) e build em arquivo único (`dist-single/index.html`) |
| **UI Overlay** | HTML5 + CSS3 (DOM) | — | Modais responsivos (`ModalManager`) e Estúdio de Níveis (`LevelEditorUI`) renderizados em `#ui-overlay` acima do `<canvas>` |
| **Testes Unitários** | Vitest | `5.0.5` | Testes determinísticos da lógica pura em `src/game/` (`tests/unit/game.test.ts`) |
| **Testes E2E / Smoke** | Playwright | `1.64.1` | Validação automatizada do build `single` em navegador real |
| **Runtime Alvo** | Node.js / Browser | `^22.12 \|\| ^24 \|\| >=26` | Execução web padrão e compatível com WebViews (ex.: Capacitor) |

### Decisões Técnicas Principais

1. **Separação entre Lógica Pura e Camada Phaser (`src/game/` vs. `src/scenes/`):**
   Toda a regra de negócio (tabuleiro, validação de encaixe, pontuação, combo, spawner, metas e máquina de estados da sessão) vive em classes TypeScript puras sem dependência do Phaser, permitindo testes unitários rápidos e determinísticos no Vitest.
2. **Aleatoriedade Determinística (`makeRng`):**
   Em [src/game/rng.ts](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/game/rng.ts), o gerador **Mulberry32** recebe uma seed (`config.seed = 1337` por padrão ou via query string) para garantir reprodutibilidade em testes e replays.
3. **Texturas Procedurais de Blocos (`BootScene.bakeBlockTextures`):**
   Em vez de armazenar dezenas de sprites estáticos de blocos, o [src/scenes/BootScene.ts](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/scenes/BootScene.ts) desenha em tempo de boot texturas `128×128` com chanfro (bevel) de 7 camadas de cor a partir de [data/items.json](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/data/items.json), gerando `block_0` até `block_6`.
4. **Híbrido Canvas + DOM Overlay:**
   O tabuleiro e o gameplay rodam no `<canvas id="game">` do Phaser, enquanto formulários, modais (`Settings`, `Daily Bonus`, `Lucky Spin`, `Coins Shop`) e o `LevelEditorUI` são montados em `<div id="ui-overlay">` para nitidez em qualquer DPI e facilidade de layout responsivo.
5. **Empacotamento Portátil (`base: './'` e `import.meta.url`):**
   Todos os sprites e áudios são referenciados via `new URL(..., import.meta.url).href` em [src/assetsManifest.ts](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/assetsManifest.ts), permitindo que `npm run build:single` gere um único HTML autossuficiente.

---

## 3. Arquitetura e Estrutura de Diretórios

```text
new-blockzout/
├── assets/
│   ├── audio/               # Efeitos sonoros (.wav) e música de fundo (game-background.wav)
│   └── sprites/             # Backgrounds, UI geral, células do tabuleiro e 6 itens coletáveis
├── data/
│   ├── config.json          # Parâmetros globais (seed, moedas, pontuação, combo, recompensas)
│   ├── items.json           # 7 paletas de cores multi-camada para blocos (id 0..6)
│   ├── bonus-items.json     # 6 definições de itens coletáveis (id 0..5)
│   ├── shapes.json          # 16 templates de peças em matriz 5x5
│   ├── classic-level.json   # Definição do tabuleiro 8x8 do Modo Clássico
│   ├── levels.json          # 120 níveis do Modo Aventura
│   ├── tutorial-levels.json # 2 níveis de tutorial
│   └── localization.json    # Dicionários de tradução (en, es, pt)
├── design/
│   └── gdd/                 # Game Design Documents detalhados por sistema
├── src/
│   ├── main.ts              # Bootstrap do Phaser.Game e hook de testes (window.game)
│   ├── appContext.ts        # Contêiner de injeção de dependências compartilhado
│   ├── assetsManifest.ts    # Manifesto estático de sprites e áudios
│   ├── hook.ts              # Utilitário de modo manual (?manual=1) e seeds para E2E
│   ├── game/                # Lógica pura (Board, GameSession, ScoreTracker, ShapeSpawner, TargetTracker, rng, types)
│   ├── scenes/              # Cenas Phaser (BootScene, MainMenuScene, MapScene, GameScene)
│   ├── services/            # Serviços (StorageService, AudioService, I18nService, LevelRepository)
│   └── ui/                  # Overlays DOM (ModalManager, LevelEditorUI)
└── tests/
    └── unit/game.test.ts    # Suíte de testes unitários da lógica pura
```

### Fluxo de Cenas

```mermaid
flowchart LR
    Boot["BootScene (Preload + Bake Texturas)"] --> MainMenu["MainMenuScene"]
    MainMenu -->|Aventura| Map["MapScene (Estágios 8x8)"]
    MainMenu -->|Clássico| Game["GameScene"]
    Map -->|Seleciona Nível| Game
    MainMenu -->|Editor / Settings| Overlay["Overlays DOM (#ui-overlay)"]
    Map -->|Editor| Overlay
    Game -->|Voltar| MainMenu
    Game -->|Voltar / Próximo| Map
```

---

## 4. Resumo das Mecânicas e Modos de Jogo

- **Tabuleiro e Encaixe:** Grade `8×8` (com suporte a células desabilitadas e destacadas em níveis customizados). O jogador arrasta uma das 3 peças do deck com deslocamento vertical de `130px` (`DRAG_VERTICAL_OFFSET`) para manter a peça visível acima do dedo/cursor, com preview fantasma e destaque das linhas/colunas prestes a serem limpas.
- **Pontuação e Combo:** Cada linha ou coluna limpa vale `10` pontos multiplicados pelo contador de combo. O combo cresce a cada jogada que limpa ao menos 1 linha e só é zerado após `3` jogadas consecutivas sem limpar linhas (`resetComboAfterMoves = 3`).
- **Modo Clássico (Endless):** Tabuleiro vazio `8×8`, pontuação infinita, atualização de recorde (`bestScore`) em tempo real e salvamento automático do estado atual do tabuleiro (`classicSave`).
- **Modo Aventura:** `120` níveis organizados em páginas de `8×8` (`64` níveis por estágio), alternando entre metas de **Pontuação (`Score`)** e **Coleta de Itens Bônus (`CollectItems`)**.
- **Economia e Retenção:** Moedas iniciais (`10`), Bônus Diário de 6 dias, Roleta da Sorte (*Lucky Spin* com 1 giro grátis diário e custo de `10` moedas nos demais), Loja de Moedas e sistema de **Revive** (`15` moedas ou anúncio) com contagem regressiva de `5s` ao ficar sem jogadas (`PreFailed`).
- **Blockz Out Studio (Editor):** Ferramenta integrada acessível pelo Menu Principal, Configurações ou Mapa, permitindo editar níveis existentes, criar novos níveis, gerar tabuleiros procedurais (simétricos ou aleatórios) e editar os templates `5×5` das peças.

---

## 5. Comandos de Desenvolvimento, Build e Testes

| Comando | Descrição |
| :--- | :--- |
| `npm run dev` | Inicia o servidor de desenvolvimento Vite |
| `npm run build` | Executa checagem TypeScript (`tsc --noEmit`) e gera o build em `dist/` |
| `npm run build:single` | Gera build em arquivo único (`dist-single/index.html`) |
| `npm run test:unit` | Roda os testes unitários com Vitest |
| `npm run test:e2e` | Gera o build single e executa os testes E2E com Playwright |
| `npm run smoke` | Gera o build single e executa apenas os testes `@boot` |
| `npm test` | Executa `test:unit` seguido de `test:e2e` |

### Hook Determinístico para Automação (`?manual=1`)

Quando a URL inclui `?manual=1`, `src/main.ts` coloca o loop do Phaser em `sleep()` após o evento `ready` e expõe `window.game` com:
- `scene`: chave da cena ativa (`Boot`, `MainMenu`, `Map`, `Game`)
- `state`: `{ coins, bestScore, unlockedLevel }`
- `step(n)`: avança `n` frames fixos de `1000 / 60` ms manualmente.

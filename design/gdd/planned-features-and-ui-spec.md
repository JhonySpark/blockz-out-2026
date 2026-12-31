# GDD — Roadmap de Features e Especificação de Telas (BlockZ Out)

> Este documento consolida o escopo planejado de evolução do **BlockZ Out** com estética **hypercasual**, detalhando os 4 modos de jogo, poderes, meta-jogo completo e o layout de todas as telas principais e de apoio.

---

## 1. Resumo das Features Planejadas

### 1.1 Modos de Jogo (4 Modos)
1. **Clássico:** Remover o máximo de blocos possível sem limite de tempo, buscando a maior pontuação.
2. **Gems Out:** Tabuleiro com joias/gemas e indicador de nível + contadores de gemas (evolução do atual modo `CollectItems` / Aventura).
3. **Time Attack:** Partida com contagem regressiva (cronômetro ativo) e pontuação em destaque.
4. **Star Hunter:** Modo com pontuação e barra de progresso com contador de estrelas.

### 1.2 Controle de Peças e Poderes (Power-ups)
- **Segurar Peça (Hold):** Um 4º espaço à direita da fileira de 3 peças para guardar/trocar uma peça durante a partida.
- **Poderes equipáveis (botões inferiores centralizados):**
  - **Gira-Peça:** Rotaciona a(s) peça(s) disponível(is).
  - **Troca-Peça:** Substitui a(s) peça(s) do deck atual.
  - **Giga-Bomba:** Remove blocos em área no tabuleiro.
  - **Martelinho:** Destrói um bloco/célula específica do tabuleiro.
  - Cada slot equipado exibe contador de quantidade; espaços vazios exibem um botão `+` (atalho para equipar/comprar).

### 1.3 Pontuação e Ranking
- Pontuação da partida, recorde pessoal por modo e placar global/regional por modo.
- **Tela de Ranking:** Pódio visual para os **3 primeiros lugares** (`1º` ao centro) e lista do **4º ao 10º** abaixo, com seletor de modos no rodapé.

### 1.4 Pausa e Fim de Partida
- **Pausa:** Fundo escurecido sobre a partida, painel centralizado com título e 4 botões empilhados:
  `Continuar` → `Recomeçar` → `Configurações` → `Desistir`.
  - *Recomeçar* e *Desistir* exigem estado de confirmação (`Sim` / `Não`).
- **Game Over:** Painel centralizado sobre o tabuleiro escurecido (preservando o contexto da partida), com título, pontuação em destaque e uma dica curta.
  - Rodapé com `Desistir` à esquerda e `Continuar` à direita (com o custo em **BZ Coins** exibido no próprio botão), ou variação com `Jogar novamente`.

### 1.5 Economia, Recompensas e Meta-jogo
- **Recompensas Diárias:** Calendário de **7 dias** (Dias `1` a `6` em grade `3×2` e Dia `7` em faixa de largura total ao final), com marcação visual dos prêmios já resgatados.
- **Lucky Spin:** Roleta com giro grátis após tempo de espera, além de opções para girar assistindo a um anúncio ou gastando **BZ Coins**.
- **Inventário (Mochila):** Grade `3×2` exibindo cada item com nome, ícone e quantidade; espaços vazios mostram `+`.
- **Loja:** Compra de **BZ Coins** (grade de ofertas em 3 colunas), pacotes de itens empilhados e faixa dedicada para **Remover Anúncios**, com preços alinhados à direita.
- **Conta e Configurações:** Login com **Google** para salvar progresso na nuvem, controles separados de **Sons** e **Música** lado a lado, seleção de **Idioma** com setas, botão de **Avaliação na Play Store** e número da versão no rodapé.

---

## 2. Especificação de Telas e Wireframes

### 2.1 Telas Principais

| Tela | Estrutura de Layout (De Cima para Baixo / Posicionamento) |
| :--- | :--- |
| **1. Splash / Loading** | **Centro:** Logo do jogo em destaque.<br>**Bordas:** Peças decorativas (sem função de navegação).<br>**Rodapé:** Barra de progresso horizontal com texto `"Carregando..."` logo abaixo. |
| **2. Home / Menu Principal** | **Topo:** Avatar, nome do jogador e saldos à esquerda; botão de menu/configurações à direita.<br>**Laterais (abaixo do topo):** Esquerda empilhada: *Lucky Spin* e *Remover propagandas*; Direita empilhada: *Itens*, *Loja* e *Ranking* (mantendo o centro livre).<br>**Centro:** Cartão largo do modo selecionado contendo: nome do modo, recorde, área de imagem/vídeo e faixa curta com o objetivo.<br>**Abaixo do cartão:** Botão **Jogar** centralizado e mais destacado que os atalhos.<br>**Rodapé:** Seletor de modos em 3 posições (ex.: *Time Attack* à esquerda, *Star Hunter* selecionado no centro, *Gems Out* à direita). |
| **3. Gameplay** | **Acima do tabuleiro:** Indicador principal centralizado e botão de **Pausa** no canto direito. Na linha seguinte, indicadores do modo:<br>• *Gems Out:* nível + contadores de gemas<br>• *Time Attack:* pontuação + cronômetro<br>• *Star Hunter:* pontuação + barra de progresso com estrela<br>• *Clássico:* pontuação + recorde<br>**Centro:** Tabuleiro quadrado `8×8` ocupando quase toda a largura, com casas vazias e peças colocadas visualmente distintas.<br>**Abaixo do tabuleiro:** Fileira com **3 espaços para peças** + **4º espaço (`Segurar`)** à direita.<br>**Parte inferior:** Botões de poderes centralizados, com contador de quantidade nos equipados e `+` nos espaços vazios. |
| **4. Pausa & Game Over** | **Pausa:** Tabuleiro escurecido atrás, painel centralizado com `Continuar → Recomeçar → Configurações → Desistir` (com confirmação `Sim / Não` para Recomeçar e Desistir).<br>**Game Over:** Tabuleiro escurecido atrás, painel centralizado com título, pontuação em destaque, dica curta, `Desistir` à esquerda e `Continuar (custo em moedas)` à direita (ou `Jogar novamente`). |

### 2.2 Telas de Apoio (Modais)

| Tela | Layout e Elementos |
| :--- | :--- |
| **Ranking** | Título no topo e `X` no canto superior direito. Pódio logo abaixo (`1º` no centro, `2º` e `3º` nas laterais); lista do `4º` ao `10º` embaixo. Seletor de modos no rodapé. |
| **Loja** | Saldo no canto superior esquerdo e `X` no direito. Grade de ofertas de BZ Coins em **3 colunas**. Abaixo, pacotes empilhados e faixa de **Remoção de Anúncios** com preços à direita. |
| **Mochila / Itens** | Painel central com título e `X` no canto superior direito. Grade `3×2` onde cada item exibe nome, ícone e quantidade; espaços vazios mostram `+`. |
| **Bônus Diário** | Painel central com título e `X` no topo. Dias `1` a `6` em duas linhas de três (`3×2`); Dia `7` em faixa de largura total no fim. Marcação visual nos prêmios já resgatados. |
| **Lucky Spin** | Saldo no alto à esquerda, `X` à direita e título centralizado. Roleta grande no meio e botão **Girar** abaixo (com espaço para indicar anúncio ou custo em moedas conforme o estado). |
| **Configurações** | Painel central com título e `X`. De cima para baixo: controles de **Sons** e **Música** lado a lado, **Idioma** com setas, **Login com Google**, **Avaliação na Play Store** e **versão** no rodapé. |

---

## 3. Estética Hypercasual & Reaproveitamento de Kit UI da Unity

O projeto já possui ativos visuais importados que permitem aplicar a estética **hypercasual** diretamente no **Phaser 4** e no **`#ui-overlay` (DOM/CSS)**:
- [assets/sky-ui/](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/assets/sky-ui): Botões, barras, ícones e elementos já recortados em PNG.
- `External Assets/Casual_Game_UI_Kit/`: Kit completo com PNGs em `1X`/`2X`, **Sprite Atlases (JSON + PNG)**, telas de exemplo (`Main_Menu`, `Gameplay`, `Pause`, `Victory`, `Game_Over`, `Rewards`, `Inventory`, `Settings`) e fontes `.ttf`.
- `External Assets/CasualStrategyUI_Res_v1.2/`: Ícones de HUD/recursos e fonte `LuckiestGuy-Regular.ttf`.

> **Nota técnica:** Prefabs/cenas `.unity` não são executáveis no navegador, mas todos os PNGs, fontes e Sprite Atlases JSON+PNG são diretamente utilizáveis tanto em cenas Phaser (`load.image`, `load.atlas`, `add.nineslice`) quanto em modais HTML/CSS (`<img>`, `border-image`, `@font-face`).

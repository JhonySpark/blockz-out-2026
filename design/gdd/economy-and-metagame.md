# GDD — Economia, Bônus Diário, Lucky Spin e Loja

**Arquivos de referência:** [ModalManager.ts](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/ui/ModalManager.ts), [storage.ts](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/services/storage.ts), [config.json](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/data/config.json)

## 1. Overview
O meta-jogo de **Blockz Out** gira em torno da moeda única **Coins**, utilizada para reviver partidas perdidas (`continuePrice = 15`) e girar a roleta **Lucky Spin** (`spinCost = 10`), com fontes de obtenção via **Bônus Diário**, **Giro Grátis Diário** e **Loja de Moedas**.

## 2. Player Fantasy
O jogador é recompensado por retornar diariamente com prêmios crescentes, sente a empolgação de girar uma roleta diária gratuita e tem acesso rápido a moedas adicionais caso queira continuar uma partida promissora.

## 3. Detailed Rules
- **Saldo Inicial e Persistência (`StorageService`):**
  - Todo novo jogador inicia com `startingCoins = 10`.
  - Todos os dados são salvos em JSON sob a chave `blockz_out_save_v1` no `localStorage`, com fallback automático para `Map<string, string>` em memória caso o storage do navegador esteja bloqueado.
- **Bônus Diário (`showDailyBonus`):**
  - Ciclo de `6` dias com recompensas crescentes: `[2, 10, 20, 30, 40, 80]` moedas.
  - Compara `todayIso` (`YYYY-MM-DD`) com `dailyBonus.lastClaimDate`.
  - Quando resgatável, abre automaticamente uma vez por sessão na `MainMenuScene` (após `400ms`).
  - Ao resgatar, soma a recompensa do dia atual e avança `streakIndex = (streakIndex + 1) % 6`.
- **Roleta da Sorte (`showLuckySpin`):**
  - Grade visual com `6` fatias de recompensa: `[1, 20, 2, 3, 10, 6]` moedas.
  - O primeiro giro do dia (`lastFreeSpinDate !== todayIso`) é **gratuito** (`FREESPIN`).
  - Giros subsequentes no mesmo dia custam `spinCost = 10` moedas.
  - Animação sequencial percorre `12 + winIdx` passos a cada `85ms` até destacar a fatia sorteada e creditar o prêmio.
- **Loja de Moedas (`showCoinsShop`):**
  - Acessível pela pílula de moedas no topo, pelo ícone de loja no Menu Principal ou ao tentar reviver sem saldo suficiente.
  - Oferece 4 pacotes (em modo demo):
    1. Gratuito / Anúncio: `+2` moedas (`coinsForAd = 2`).
    2. Demo `$0.99`: `+50` moedas.
    3. Demo `$2.99`: `+150` moedas.
    4. Demo `$7.99`: `+500` moedas.
- **Configurações (`showSettings`):**
  - Controles DOM para `SOUNDS` (SFX), `MUSIC` (BGM em loop com volume `0.35`), `VIBRATION` (`Navigator.vibrate`), seleção de idioma (`en`, `es`, `pt`) e atalho direto para o **Level Editor**.

## 4. Formulas
- **Avanço de dia no Bônus Diário:**
  $$\text{streakIndex}_{\text{next}} = (\text{streakIndex} + 1) \bmod |\text{dailyBonusRewards}|$$
- **Segurança de saldo:**
  $$\text{coins}_{\text{after}} = \max(0, \text{coins} + \Delta)$$
  `consumeCoins(amount)` retorna `false` se `coins < amount`, impedindo saldo negativo.

## 5. Edge Cases
- **Storage corrompido ou indisponível:** `StorageService.load()` captura erros de `JSON.parse` e mantém valores padrão; ausência de `localStorage` ativa o `memoryFallback` transparentemente.
- **Tentativa de giro sem moedas:** Se não for giro grátis e `consumeCoins(10)` falhar, exibe `"Not enough coins!"` sem descontar saldo nem iniciar a roleta.
- **Revive sem moedas:** Clicar em `CONTINUE (15 Coins)` na tela `ALMOST` com saldo `< 15` abre automaticamente a `Coins Shop`.

## 6. Dependencies
- [AppContext](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/appContext.ts) (`todayIso`, `config`)
- [AudioService](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/services/audio.ts) (`coins`, `spinBonus`, `bannerIn`, `bannerOut`)
- [I18nService](file:///e:/Develop/GAME_DEV/Blockz Out/new-blockzout/src/services/i18n.ts)

## 7. Tuning Knobs
- `config.startingCoins`: `10`
- `config.coinsForAd`: `2`
- `config.spinCost`: `10`
- `config.dailyBonusRewards`: `[2, 10, 20, 30, 40, 80]`
- `config.spinRewards`: `[1, 20, 2, 3, 10, 6]`

## 8. Acceptance Criteria
- Novo jogador inicia com `10` moedas e pode resgatar o Dia 1 do Bônus Diário (`+2` moedas) uma vez por data ISO.
- O primeiro Lucky Spin do dia não consome moedas; o segundo consome `10` moedas.
- Alternar idioma em Settings atualiza imediatamente a UI e persiste em `blockz_out_save_v1`.

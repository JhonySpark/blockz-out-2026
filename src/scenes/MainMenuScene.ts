import * as Phaser from "phaser";
import mapChaptersData from "../../data/map-chapters.json";
import type { AppContext } from "../appContext";
import {
  getSafeTopLogicalPx,
  onInstallPromptAvailable,
  shouldAutoPromptInstall,
} from "../services/pwa";
import type { CanonicalMode } from "../services/storage";
import {
  createCasualCard,
  createGuiButton9Slice,
  createHudPill,
  GUI_FONT,
} from "../ui/guiHelpers";
import { loadMapChapterPoints } from "../ui/devLayoutStorage";

interface ModeMeta {
  id: CanonicalMode;
  title: string;
  goal: string;
  bgKey: string;
  bgTint: number;
  accentHex: number;
  icon: string;
}

const MODES: ModeMeta[] = [
  {
    id: "TimeAttack",
    title: "TIME ATTACK",
    goal: "Corra contra o tempo • +4s por linha!",
    bgKey: "mainBg",
    bgTint: 0xffffff,
    accentHex: 0xff6b2b,
    icon: "guiIconHourglass",
  },
  {
    id: "GemsOut",
    title: "GEMS OUT",
    goal: "Avance pela trilha coletando gemas!",
    bgKey: "mapChapter1",
    bgTint: 0xffffff,
    accentHex: 0x22c55e,
    icon: "guiIconGem",
  },
  {
    id: "StarHunter",
    title: "STAR HUNTER",
    goal: "Bata metas e colete estrelas!",
    bgKey: "mainBg",
    bgTint: 0xffffff,
    accentHex: 0xfacc15,
    icon: "guiIconStarOn",
  },
];

interface MapChapterMeta {
  bgKey: string;
  name: string;
  points: Array<[number, number]>;
}

const MAP_CHAPTERS: MapChapterMeta[] = mapChaptersData as MapChapterMeta[];

/**
 * Dynamic full-stage Home / Lobby scene:
 * - No static central card or title box
 * - Each of the 3 modes transforms the entire stage:
 *   - Time Attack: warm energy backdrop + animated Hourglass on glowing pedestal
 *   - Star Hunter: cosmic backdrop + animated Star on glowing pedestal
 *   - Gems Out: interactive winding Level Map trail right on the Home screen
 */
export class MainMenuScene extends Phaser.Scene {
  private readonly ctx: AppContext;
  private selectedIndex = 1; // Gems Out is centered and opens first!
  private mapChapterIndex = 0;
  private safeTop = 0;
  private coinsText!: Phaser.GameObjects.Text;
  private playerNameText!: Phaser.GameObjects.Text;
  private bgImage!: Phaser.GameObjects.Image;
  private stageContainer!: Phaser.GameObjects.Container;
  private playButtonContainer!: Phaser.GameObjects.Container;
  private playLabelText!: Phaser.GameObjects.Text;
  private selectorContainer!: Phaser.GameObjects.Container;

  constructor(ctx: AppContext) {
    super("MainMenu");
    this.ctx = ctx;
  }

  create(): void {
    const { width, height } = this.scale;
    const { storage, audio, modal, todayIso } = this.ctx;
    this.safeTop = getSafeTopLogicalPx();

    this.input.once("pointerup", () => audio.startMusic());

    // Start on the chapter containing the player's current unlocked level
    this.mapChapterIndex = Math.floor(
      Math.max(0, storage.getUnlockedLevel() - 1) / 10,
    );

    // Dynamic full-screen cover background per mode
    this.bgImage = this.add.image(
      width / 2,
      height / 2,
      MODES[this.selectedIndex].bgKey,
    );
    this.setCoverBg(MODES[this.selectedIndex].bgKey);

    // Dynamic center stage (Pedestal or Level Trail)
    this.stageContainer = this.add.container(0, 0);

    // Top Header Bar
    this.createTopBar(width);

    // Side Shortcut Stacks (3 left, 3 right)
    this.createSideShortcuts(width);

    // Prominent Hero Play Button anchored cleanly above bottom tabs on any screen height
    this.createPlayButton(width / 2, height - 238);

    // Full-width 3-tab Bottom Bar
    this.selectorContainer = this.add.container(0, 0);

    this.renderModeStage();
    this.renderModeSelector();

    const tryShowPwaPrompt = () => {
      if (this.registry.get("pwaPromptShown")) return;
      if (modal.hasOpenModal()) return;
      if (!shouldAutoPromptInstall()) return;
      this.registry.set("pwaPromptShown", true);
      modal.showInstallPwaPrompt();
    };

    const unsubPwa = onInstallPromptAvailable(() => {
      this.time.delayedCall(500, tryShowPwaPrompt);
    });
    this.events.once("shutdown", () => unsubPwa());

    if (
      storage.canClaimDailyBonus(todayIso) &&
      !this.registry.get("dailyShown")
    ) {
      this.registry.set("dailyShown", true);
      this.time.delayedCall(400, () =>
        modal.showDailyBonus(() => {
          this.refreshHud();
          this.time.delayedCall(500, tryShowPwaPrompt);
        }),
      );
    } else {
      this.time.delayedCall(900, tryShowPwaPrompt);
    }
  }

  private createTopBar(width: number): void {
    const { storage, audio, modal } = this.ctx;

    const topOffset = this.safeTop;
    const barH = 100;
    const centerY = topOffset + 54;
    const bar = this.add.graphics().setDepth(20);

    // Smooth camera/notch top fade with no UI content inside the Dynamic Island area
    if (topOffset > 0) {
      bar.fillGradientStyle(0x030b1c, 0x030b1c, 0x061b40, 0x061b40, 1, 1, 0.94, 0.94);
      bar.fillRect(0, 0, width, topOffset);
    }

    bar.fillStyle(0x061b40, 0.84);
    bar.fillRect(0, topOffset, width, barH);
    bar.lineStyle(2, 0x1d4ed8, 0.45);
    bar.lineBetween(0, topOffset + barH, width, topOffset + barH);

    // LEFT: Player Level Shield + Name + Real XP Progress Bar (aligned cleanly with Coin Bar)
    const playerLevel = storage.getPlayerLevel();
    const playerXp = storage.getPlayerXp();
    const xpNeeded = storage.getXpNeeded();
    const shieldX = 46;
    const xpBarX = 52;
    const xpBarY = topOffset + 64;
    const xpBarW = 204;
    const xpBarH = 30;
    const xpRatio = Math.max(0, Math.min(1, playerXp / Math.max(1, xpNeeded)));

    this.add
      .nineslice(
        xpBarX,
        xpBarY,
        "guiSlider01Bg",
        undefined,
        xpBarW,
        xpBarH,
        11,
        11,
        11,
        11,
      )
      .setOrigin(0, 0.5)
      .setTint(0x132242)
      .setDepth(21);

    if (playerXp > 0) {
      const fillH = 24;
      const fillScale = fillH / 48;
      const fillDisplayW = Math.max(24, (xpBarW - 6) * xpRatio);
      this.add
        .nineslice(
          xpBarX + 3,
          xpBarY,
          "guiSlider01FillBlue",
          undefined,
          fillDisplayW / fillScale,
          48,
          14,
          15,
          23,
          25,
        )
        .setOrigin(0, 0.5)
        .setScale(fillScale)
        .setDepth(22);
    }

    this.add
      .image(shieldX, centerY + 2, "guiIconLevelBadge")
      .setDisplaySize(56, 66)
      .setDepth(23);
    this.add
      .text(shieldX, centerY - 3, `${playerLevel}`, {
        fontFamily: GUI_FONT,
        fontSize: "26px",
        color: "#ffffff",
        stroke: "#07142b",
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(24);

    this.playerNameText = this.add
      .text(84, topOffset + 32, storage.snapshot.playerName, {
        fontFamily: GUI_FONT,
        fontSize: "20px",
        color: "#ffffff",
        stroke: "#050d1c",
        strokeThickness: 5,
        resolution: 2,
      })
      .setOrigin(0, 0.5)
      .setDepth(23);

    this.add
      .text(xpBarX + xpBarW / 2 + 12, xpBarY - 1, `${playerXp}/${xpNeeded}`, {
        fontFamily: GUI_FONT,
        fontSize: "16px",
        color: "#ffffff",
        stroke: "#050d1c",
        strokeThickness: 4,
        resolution: 2,
      })
      .setOrigin(0.5)
      .setDepth(23);

    // RIGHT (before Settings): Coin Bar aligned with the header center axis
    const coinBarW = 196;
    const coinBarH = 40;
    const coinBarX = width - 196;
    const coinBarY = centerY;

    const cbG = this.add.graphics().setDepth(21);
    cbG.fillStyle(0x26100a, 0.96);
    cbG.fillRoundedRect(
      coinBarX - coinBarW / 2,
      coinBarY - coinBarH / 2,
      coinBarW,
      coinBarH,
      10,
    );
    cbG.lineStyle(2, 0x6b3a16, 0.85);
    cbG.strokeRoundedRect(
      coinBarX - coinBarW / 2,
      coinBarY - coinBarH / 2,
      coinBarW,
      coinBarH,
      10,
    );

    this.add
      .image(coinBarX - coinBarW / 2 + 20, coinBarY, "guiResBtnYellow")
      .setDisplaySize(32, 34)
      .setDepth(22);
    this.add
      .image(coinBarX - coinBarW / 2 + 20, coinBarY - 1, "guiResIconAdd")
      .setDisplaySize(15, 15)
      .setTint(0x7a3408)
      .setDepth(23);

    this.coinsText = this.add
      .text(
        coinBarX + 58,
        coinBarY - 1,
        storage.getCoins().toLocaleString("en-US"),
        {
          fontFamily: GUI_FONT,
          fontSize: "22px",
          color: "#ffffff",
          stroke: "#140804",
          strokeThickness: 4,
        },
      )
      .setOrigin(1, 0.5)
      .setDepth(22);

    this.add
      .image(coinBarX + coinBarW / 2 - 2, coinBarY, "guiIconGold")
      .setDisplaySize(46, 50)
      .setDepth(23);

    const shopHit = this.add
      .zone(coinBarX, coinBarY, coinBarW + 16, coinBarH + 10)
      .setInteractive({ useHandCursor: true })
      .setDepth(25);
    shopHit.on("pointerup", () => {
      audio.playSfx("click");
      modal.showCoinsShop(() => this.refreshHud(), "coins");
    });

    // FAR RIGHT: Flush-Right Settings Tab aligned on centerY
    const setW = 70;
    const setH = 66;
    const setX = width - setW / 2;
    const setY = centerY;
    const settingsBtn = this.add.container(setX, setY).setDepth(23);
    const flushScale = setH / 132;
    const flushBg = this.add
      .nineslice(
        0,
        0,
        "guiBtnFlushRight",
        undefined,
        setW / flushScale,
        132,
        30,
        0,
        20,
        20,
      )
      .setScale(flushScale);
    const gearIcon = this.add
      .image(3, -1, "guiPictoSettings")
      .setDisplaySize(34, 34);
    settingsBtn.add([flushBg, gearIcon]);

    const hit = this.add
      .zone(setX, setY, setW, setH)
      .setInteractive({ useHandCursor: true })
      .setDepth(25);
    hit.on("pointerdown", () => settingsBtn.setScale(0.95));
    hit.on("pointerout", () => settingsBtn.setScale(1));
    hit.on("pointerup", () => {
      settingsBtn.setScale(1);
      audio.playSfx("click");
      modal.showSettings(() => this.scene.restart());
    });
  }

  private createSideShortcuts(width: number): void {
    const { audio, modal, storage } = this.ctx;
    const topOff = this.safeTop;

    // Left stack (3 tiles)
    this.createSideTile(
      56,
      200 + topOff,
      "guiPictoRefresh",
      "SPIN",
      0xf59e0b,
      () => {
        audio.playSfx("click");
        modal.showLuckySpin(() => this.refreshHud());
      },
      0xffd54f,
    );
    this.createSideTile(
      56,
      308 + topOff,
      "guiIconAd",
      storage.snapshot.noAds ? "VIP" : "NO ADS",
      storage.snapshot.noAds ? 0x22c55e : 0xef4444,
      () => {
        audio.playSfx("click");
        modal.showCoinsShop(() => this.refreshHud(), "coins");
      },
    );
    this.createSideTile(56, 416 + topOff, "guiIconGift", "DIÁRIO", 0x22c55e, () => {
      audio.playSfx("click");
      modal.showDailyBonus(() => this.refreshHud());
    });

    // Right stack (3 tiles)
    this.createSideTile(
      width - 56,
      200 + topOff,
      "guiIconBag",
      "ITENS",
      0xa855f7,
      () => {
        audio.playSfx("click");
        modal.showInventory(() =>
          modal.showCoinsShop(() => this.refreshHud(), "items"),
        );
      },
    );
    this.createSideTile(
      width - 56,
      308 + topOff,
      "guiIconShop",
      "LOJA",
      0x38bdf8,
      () => {
        audio.playSfx("click");
        modal.showCoinsShop(() => this.refreshHud(), "items");
      },
    );
    this.createSideTile(
      width - 56,
      416 + topOff,
      "guiIconTrophy",
      "RANK",
      0xfacc15,
      () => {
        audio.playSfx("click");
        modal.showRanking(MODES[this.selectedIndex].id);
      },
    );
  }

  private createSideTile(
    x: number,
    y: number,
    iconKey: string,
    label: string,
    borderColor: number,
    onClick: () => void,
    iconTint?: number,
  ): void {
    const container = this.add.container(x, y).setDepth(20);
    const bg = createCasualCard(
      this,
      0,
      0,
      84,
      90,
      16,
      0x0a1e47,
      borderColor,
      0.9,
    );
    const icon = this.add.image(0, -11, iconKey).setDisplaySize(42, 42);
    if (iconTint !== undefined) icon.setTint(iconTint);
    const txt = this.add
      .text(0, 28, label, {
        fontFamily: GUI_FONT,
        fontSize: "14px",
        color: "#ffffff",
        stroke: "#061229",
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    container.add([bg, icon, txt]);

    const hit = this.add
      .zone(x, y, 86, 92)
      .setInteractive({ useHandCursor: true })
      .setDepth(22);
    hit.on("pointerdown", () => container.setScale(0.93));
    hit.on("pointerout", () => container.setScale(1));
    hit.on("pointerup", () => {
      container.setScale(1);
      onClick();
    });
  }

  /** Uniformly scales the full-screen background to cover any portrait aspect ratio without bars or distortion. */
  private setCoverBg(key: string, tint = 0xffffff): void {
    const { width, height } = this.scale;
    this.bgImage.setTexture(key).setPosition(width / 2, height / 2);
    const texW = Math.max(1, this.bgImage.width);
    const texH = Math.max(1, this.bgImage.height);
    const coverScale = Math.max(width / texW, height / texH);
    this.bgImage.setScale(coverScale);
    if (tint === 0xffffff) this.bgImage.clearTint();
    else this.bgImage.setTint(tint);
  }

  /** Renders the full-screen themed stage for the active mode (Pedestal or Interactive Level Trail). */
  private renderModeStage(): void {
    this.stageContainer.removeAll(true);
    const mode = MODES[this.selectedIndex];

    this.setCoverBg(mode.bgKey, mode.bgTint);

    if (mode.id === "GemsOut") {
      this.renderGemsOutTrailStage();
      this.playLabelText.setText(
        `NÍVEL ${this.ctx.storage.getUnlockedLevel()}`,
      );
    } else {
      this.renderPedestalStage(mode);
      this.playLabelText.setText("JOGAR");
    }
  }

  /** Pedestal showcase stage for Time Attack (Hourglass) and Star Hunter (Star) with clean vertical rhythm. */
  private renderPedestalStage(mode: ModeMeta): void {
    const { width, height } = this.scale;
    const cx = width / 2;
    const offsetY = (height - 1280) * 0.5;
    const pedY = 795 + offsetY;
    const heroY = 590 + offsetY;
    const best = this.ctx.storage.getBestScore(mode.id);

    // 0. Vibrant custom gradient backdrop for Time Attack (vivid magenta-crimson to fiery orange)
    if (mode.id === "TimeAttack") {
      const gradG = this.add.graphics();
      gradG.fillGradientStyle(0x5b127d, 0x5b127d, 0xd9264e, 0xd9264e, 1);
      gradG.fillRect(0, 0, width, height * 0.56);
      gradG.fillGradientStyle(0xd9264e, 0xd9264e, 0xff6b2b, 0xff6b2b, 1);
      gradG.fillRect(0, height * 0.56, width, height * 0.44);
      this.stageContainer.add(gradG);

      const heroGlow = this.add
        .image(cx, heroY, "fxGlow")
        .setDisplaySize(640, 640)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(0xffae19)
        .setAlpha(0.5);
      this.stageContainer.add(heroGlow);
    }

    // 1. Rotating sunbeams / energy rays centered on hero
    const rays = this.add
      .image(cx, heroY, "rays")
      .setScale(1.45)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(mode.id === "TimeAttack" ? 0.24 : 0.26)
      .setTint(mode.id === "TimeAttack" ? 0xffc83d : mode.accentHex);
    this.tweens.add({ targets: rays, angle: 360, duration: 22000, repeat: -1 });
    this.stageContainer.add(rays);

    // 2. Organic, varied floating particles (varied positions, sizes, angles, and speeds)
    const organicParticles: Array<
      [number, number, number, number, number, number]
    > = [
      // [x, y, size, angle, floatDelta, durationMs]
      [148, 435, 22, -24, 18, 1750],
      [562, 488, 34, 19, 26, 2300],
      [118, 575, 36, 32, 22, 2100],
      [525, 645, 20, -15, 16, 1650],
      [212, 718, 28, -34, 24, 2450],
      [592, 738, 32, 27, 20, 1950],
      [235, 495, 18, 12, 15, 2600],
      [498, 412, 26, -28, 22, 2050],
    ];
    organicParticles.forEach(([px, py, size, angle, deltaY, dur], idx) => {
      const yPos = py + offsetY;
      const p =
        mode.id === "StarHunter"
          ? this.add
              .image(px, yPos, "guiIconStarOn")
              .setDisplaySize(size, size)
              .setAlpha(0.72)
              .setAngle(angle)
          : this.add
              .image(px, yPos, `block_${1 + (idx % 6)}`)
              .setDisplaySize(size, size)
              .setAlpha(0.58)
              .setAngle(angle);
      this.tweens.add({
        targets: p,
        y: yPos - deltaY,
        angle: angle + (idx % 2 === 0 ? 14 : -14),
        alpha: 0.92,
        duration: dur,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });
      this.stageContainer.add(p);
    });

    // 3. Layered 3D-style glowing pedestal lowered cleanly
    const pedG = this.add.graphics();
    pedG.fillStyle(0x040b1a, 0.52);
    pedG.fillEllipse(cx, pedY + 50, 424, 114);
    pedG.fillStyle(0x162f5c, 1);
    pedG.fillEllipse(cx, pedY + 24, 384, 104);
    pedG.lineStyle(4, mode.accentHex, 0.9);
    pedG.strokeEllipse(cx, pedY + 24, 384, 104);
    pedG.fillStyle(0x234c8f, 1);
    pedG.fillEllipse(cx, pedY + 6, 330, 86);
    pedG.fillStyle(0x0c1e42, 1);
    pedG.fillEllipse(cx, pedY, 270, 68);
    pedG.lineStyle(3, mode.accentHex, 1);
    pedG.strokeEllipse(cx, pedY, 270, 68);
    this.stageContainer.add(pedG);

    const ring = this.add.ellipse(cx, pedY, 236, 54, mode.accentHex, 0.2);
    this.tweens.add({
      targets: ring,
      scaleX: 1.12,
      scaleY: 1.12,
      alpha: 0.45,
      duration: 1100,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
    this.stageContainer.add(ring);

    // 4. Floating animated Hero Object (clean, no flat circle behind it)
    const hero = this.add.image(cx, heroY, mode.icon).setDisplaySize(224, 224);
    this.tweens.add({
      targets: hero,
      y: heroY - 26,
      duration: 1500,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
    if (mode.id === "TimeAttack") {
      hero.setAngle(-8);
      this.tweens.add({
        targets: hero,
        angle: 8,
        duration: 2100,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });
    } else {
      this.tweens.add({
        targets: hero,
        scaleX: hero.scaleX * 1.06,
        scaleY: hero.scaleY * 1.06,
        duration: 1300,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });
    }
    this.stageContainer.add(hero);

    // 5. Higher Mode Title + Record Pill with generous separation from pedestal
    const modeHeading = this.add
      .text(cx, 174, mode.title, {
        fontFamily: GUI_FONT,
        fontSize: "48px",
        color: "#ffd54f",
        stroke: "#07142b",
        strokeThickness: 11,
      })
      .setOrigin(0.5);

    const bestPill = createHudPill(this, cx, 238, 244, 44, mode.accentHex);
    const crown = this.add
      .image(cx - 92, 238, "guiIconCrown")
      .setDisplaySize(30, 30);
    const bestTxt = this.add
      .text(cx + 12, 237, `RECORDE: ${best}`, {
        fontFamily: GUI_FONT,
        fontSize: "21px",
        color: "#ffffff",
        stroke: "#071126",
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    // Goal description tucked cleanly right above the Play button
    const goalTxt = this.add
      .text(cx, height - 322, mode.goal, {
        fontFamily: GUI_FONT,
        fontSize: "21px",
        color: "#ffffff",
        stroke: "#07142b",
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    this.stageContainer.add([modeHeading, bestPill, crown, bestTxt, goalTxt]);
  }

  /** Interactive illustrated Level Map Trail (10 levels per chapter across 6 illustrated biomes). */
  private renderGemsOutTrailStage(): void {
    const { width, height } = this.scale;
    const { storage, audio } = this.ctx;
    const unlocked = storage.getUnlockedLevel();
    const maxLevels = this.ctx.levels.getAllLevels().length;
    const totalChapters = Math.max(1, Math.ceil(maxLevels / 10));
    this.mapChapterIndex = Math.max(
      0,
      Math.min(totalChapters - 1, this.mapChapterIndex),
    );

    const biome = MAP_CHAPTERS[this.mapChapterIndex % MAP_CHAPTERS.length];
    this.setCoverBg(biome.bgKey);

    // Chapter Header pill (shows current chapter & biome name)
    const chapY = 148 + this.safeTop;
    const chapPill = createHudPill(this, width / 2, chapY, 330, 44, 0xffd54f);
    const chapTxt = this.add
      .text(
        width / 2,
        chapY - 1,
        `CAP ${this.mapChapterIndex + 1} • ${biome.name}`,
        {
          fontFamily: GUI_FONT,
          fontSize: "20px",
          color: "#ffd54f",
          stroke: "#07142b",
          strokeThickness: 5,
        },
      )
      .setOrigin(0.5);
    this.stageContainer.add([chapPill, chapTxt]);

    // Dedicated vertical Map Navigation buttons (Up = next chapter above, Down = previous chapter below)
    const navX = width - 56;
    if (this.mapChapterIndex < totalChapters - 1) {
      const upY = height - 445;
      const upBtn = this.add.container(navX, upY);
      const upBg = createCasualCard(
        this,
        0,
        0,
        82,
        76,
        16,
        0x0f3b8c,
        0x38bdf8,
        0.96,
      );
      const upArrow = this.add
        .text(0, -10, "▲", {
          fontFamily: GUI_FONT,
          fontSize: "28px",
          color: "#ffd54f",
          stroke: "#061229",
          strokeThickness: 5,
        })
        .setOrigin(0.5);
      const upLbl = this.add
        .text(0, 21, `CAP ${this.mapChapterIndex + 2}`, {
          fontFamily: GUI_FONT,
          fontSize: "13px",
          color: "#ffffff",
          stroke: "#061229",
          strokeThickness: 4,
        })
        .setOrigin(0.5);
      upBtn.add([upBg, upArrow, upLbl]);

      const upHit = this.add
        .zone(navX, upY, 84, 78)
        .setInteractive({ useHandCursor: true });
      upHit.on("pointerdown", () => upBtn.setScale(0.92));
      upHit.on("pointerout", () => upBtn.setScale(1));
      upHit.on("pointerup", () => {
        upBtn.setScale(1);
        audio.playSfx("click");
        this.mapChapterIndex++;
        this.renderModeStage();
      });
      this.stageContainer.add([upBtn, upHit]);
    }

    if (this.mapChapterIndex > 0) {
      const downY = height - 355;
      const downBtn = this.add.container(navX, downY);
      const downBg = createCasualCard(
        this,
        0,
        0,
        82,
        76,
        16,
        0x0f3b8c,
        0x38bdf8,
        0.96,
      );
      const downArrow = this.add
        .text(0, -10, "▼", {
          fontFamily: GUI_FONT,
          fontSize: "28px",
          color: "#ffd54f",
          stroke: "#061229",
          strokeThickness: 5,
        })
        .setOrigin(0.5);
      const downLbl = this.add
        .text(0, 21, `CAP ${this.mapChapterIndex}`, {
          fontFamily: GUI_FONT,
          fontSize: "13px",
          color: "#ffffff",
          stroke: "#061229",
          strokeThickness: 4,
        })
        .setOrigin(0.5);
      downBtn.add([downBg, downArrow, downLbl]);

      const downHit = this.add
        .zone(navX, downY, 84, 78)
        .setInteractive({ useHandCursor: true });
      downHit.on("pointerdown", () => downBtn.setScale(0.92));
      downHit.on("pointerout", () => downBtn.setScale(1));
      downHit.on("pointerup", () => {
        downBtn.setScale(1);
        audio.playSfx("click");
        this.mapChapterIndex--;
        this.renderModeStage();
      });
      this.stageContainer.add([downBtn, downHit]);
    }

    // 10 level stone nodes mapped proportionally onto the cover-scaled biome road
    const baseLevel = this.mapChapterIndex * 10 + 1;
    const activePoints = loadMapChapterPoints(biome.bgKey, biome.points);
    const mapCoverRatio = Math.max(1, height / 1280);
    activePoints.forEach(([rawX, rawY], i) => {
      const x = Phaser.Math.Clamp(
        width / 2 + (rawX - 360) * mapCoverRatio,
        54,
        width - 54,
      );
      const y = height / 2 + (rawY - 640) * mapCoverRatio;
      const lvl = baseLevel + i;
      if (lvl > maxLevels) return;

      const isCurrent = lvl === unlocked;
      const isDone = lvl < unlocked;
      const isUnlocked = lvl <= unlocked;

      const nodeContainer = this.add.container(x, y);
      nodeContainer.setName(`MapNode_${i + 1}`);
      nodeContainer.setData("devLabel", `Nível ${lvl} (Pos ${i + 1})`);
      nodeContainer.setData("mapPointIndex", i);
      nodeContainer.setData("mapChapterKey", biome.bgKey);

      const nodeG = this.add.graphics();
      nodeG.fillStyle(0x000000, 0.38);
      nodeG.fillEllipse(0, 11, 86, 54);
      nodeG.fillStyle(isCurrent ? 0xf59e0b : isDone ? 0xd97706 : 0x7c4a2d, 1);
      nodeG.fillEllipse(0, 5, 80, 50);
      nodeG.fillStyle(isCurrent ? 0x22c55e : isDone ? 0x29a3ff : 0x8b98a8, 1);
      nodeG.fillEllipse(0, -1, 68, 40);
      nodeG.lineStyle(2.5, isCurrent ? 0xffffff : 0x07142b, 0.92);
      nodeG.strokeEllipse(0, -1, 68, 40);
      nodeContainer.add(nodeG);

      const numTxt = this.add
        .text(0, -3, `${lvl}`, {
          fontFamily: GUI_FONT,
          fontSize: "24px",
          color: "#ffffff",
          stroke: "#07142b",
          strokeThickness: 6,
        })
        .setOrigin(0.5);
      nodeContainer.add(numTxt);

      if (isDone) {
        const earnedStars = storage.getLevelStars(lvl) || 1;
        [-20, 0, 20].forEach((sx, sIdx) => {
          const starImg = this.add
            .image(sx, -28 - (sx === 0 ? 5 : 0), "guiIconStarOn")
            .setDisplaySize(19, 19);
          if (sIdx >= earnedStars) {
            starImg.setTint(0x1e293b).setAlpha(0.75);
          }
          nodeContainer.add(starImg);
        });
      }

      if (isCurrent) {
        const pin = this.add.image(0, -42, "guiIconGem").setDisplaySize(38, 38);
        this.tweens.add({
          targets: pin,
          y: -54,
          duration: 620,
          yoyo: true,
          repeat: -1,
          ease: "Sine.easeInOut",
        });
        nodeContainer.add(pin);
      }

      if (isUnlocked) {
        const hit = this.add
          .zone(0, 0, 84, 58)
          .setInteractive({ useHandCursor: true });
        hit.on("pointerup", () => {
          audio.playSfx("click");
          this.ctx.launchParams = { mode: "GemsOut", levelNumber: lvl };
          this.scene.start("Game");
        });
        nodeContainer.add(hit);
      }

      this.stageContainer.add(nodeContainer);
    });
  }

  private createPlayButton(x: number, y: number): void {
    const { audio, storage } = this.ctx;
    const btn = this.add.container(x, y).setDepth(20);
    const bg = createGuiButton9Slice(this, 0, 0, 340, 100, "guiBtnGreen");
    const icon = this.add.image(-98, -4, "guiPictoPlay").setDisplaySize(38, 38);
    this.playLabelText = this.add
      .text(16, -4, "JOGAR", {
        fontFamily: GUI_FONT,
        fontSize: "38px",
        color: "#ffffff",
        stroke: "#0c3b16",
        strokeThickness: 7,
      })
      .setOrigin(0.5);
    btn.add([bg, icon, this.playLabelText]);
    this.playButtonContainer = btn;

    this.tweens.add({
      targets: this.playButtonContainer,
      scaleX: 1.03,
      scaleY: 1.03,
      duration: 950,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    const hit = this.add
      .zone(x, y, 340, 100)
      .setInteractive({ useHandCursor: true })
      .setDepth(22);
    hit.on("pointerup", () => {
      audio.playSfx("click");
      const selected = MODES[this.selectedIndex].id;
      if (selected === "GemsOut") {
        this.ctx.launchParams = {
          mode: "GemsOut",
          levelNumber: storage.getUnlockedLevel(),
        };
      } else {
        this.ctx.launchParams = { mode: selected, levelNumber: 1 };
      }
      this.scene.start("Game");
    });
  }

  private renderModeSelector(): void {
    this.selectorContainer.removeAll(true);
    this.selectorContainer.setDepth(30);
    const { audio } = this.ctx;
    const { width, height } = this.scale;

    const barH = 112;
    const barTop = height - barH;
    const raisedH = 136;
    const raisedTop = height - raisedH;

    // 3 tabs spanning 100% of width (active: 270px, 2 idle: 225px each -> 720px)
    const activeW = 270;
    const idleW = (width - activeW) / (MODES.length - 1);

    const baseG = this.add.graphics();
    baseG.fillStyle(0x082254, 0.98);
    baseG.fillRect(0, barTop, width, barH);
    baseG.fillStyle(0x1e4ea8, 0.35);
    baseG.fillRect(0, barTop + 4, width, 16);
    baseG.lineStyle(4, 0xffd54f, 1);
    baseG.lineBetween(0, barTop, width, barTop);
    this.selectorContainer.add(baseG);

    let cursorX = 0;
    MODES.forEach((m, idx) => {
      const isSelected = idx === this.selectedIndex;
      const w = isSelected ? activeW : idleW;
      const cx = cursorX + w / 2;

      if (!isSelected) {
        const div = this.add.graphics();
        div.lineStyle(2, 0x04122e, 0.9);
        div.lineBetween(cursorX + w, barTop + 6, cursorX + w, height);
        this.selectorContainer.add(div);

        const icon = this.add
          .image(cx, barTop + 40, m.icon)
          .setDisplaySize(46, 46)
          .setAlpha(0.88);
        const idleLabel = this.add
          .text(cx, height - 22, m.title, {
            fontFamily: GUI_FONT,
            fontSize: "18px",
            color: "#d4e4ff",
            stroke: "#040d21",
            strokeThickness: 5,
            resolution: 2,
          })
          .setOrigin(0.5);
        this.selectorContainer.add([icon, idleLabel]);
      } else {
        const tabG = this.add.graphics();
        tabG.fillStyle(0x040d21, 0.55);
        tabG.fillRoundedRect(cursorX - 2, raisedTop - 2, w + 4, raisedH + 10, {
          tl: 22,
          tr: 22,
          bl: 0,
          br: 0,
        });
        tabG.fillStyle(0x1557c7, 1);
        tabG.fillRoundedRect(cursorX, raisedTop, w, raisedH + 6, {
          tl: 20,
          tr: 20,
          bl: 0,
          br: 0,
        });
        tabG.fillStyle(0x3b82f6, 0.55);
        tabG.fillRoundedRect(cursorX + 4, raisedTop + 4, w - 8, 28, {
          tl: 16,
          tr: 16,
          bl: 6,
          br: 6,
        });
        tabG.lineStyle(4, 0xffd54f, 1);
        tabG.strokeRoundedRect(cursorX + 1, raisedTop + 1, w - 2, raisedH + 8, {
          tl: 20,
          tr: 20,
          bl: 0,
          br: 0,
        });

        const icon = this.add
          .image(cx, raisedTop + 46, m.icon)
          .setDisplaySize(64, 64);
        const label = this.add
          .text(cx, height - 24, m.title, {
            fontFamily: GUI_FONT,
            fontSize: "23px",
            color: "#ffffff",
            stroke: "#061229",
            strokeThickness: 6,
            resolution: 2,
          })
          .setOrigin(0.5);

        this.selectorContainer.add([tabG, icon, label]);
      }

      const hit = this.add
        .zone(
          cx,
          isSelected ? raisedTop + raisedH / 2 : barTop + barH / 2,
          w,
          isSelected ? raisedH : barH,
        )
        .setInteractive({ useHandCursor: true });
      hit.on("pointerup", () => {
        if (idx === this.selectedIndex) return;
        audio.playSfx("click");
        this.selectedIndex = idx;
        this.renderModeStage();
        this.renderModeSelector();
      });
      this.selectorContainer.add(hit);

      cursorX += w;
    });
  }

  private refreshHud(): void {
    this.coinsText.setText(this.ctx.storage.getCoins().toLocaleString("en-US"));
    this.playerNameText.setText(this.ctx.storage.snapshot.playerName);
    this.renderModeStage();
  }
}

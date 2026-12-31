#!/usr/bin/env python3
from __future__ import annotations

"""
Converts Unity Blockz Out assets (Levels, Shapes, Items, BonusItems, Settings,
Localization, Sprites, Audio) into clean JSON data and web-ready assets in new-blockzout.
"""

import json
import os
import re
import shutil
from pathlib import Path

UNITY_ROOT = Path(r"e:\Develop\GAME_DEV\Blockz Out\Assets")
WEB_ROOT = Path(r"e:\Develop\GAME_DEV\Blockz Out\new-blockzout")


def read_guid(meta_path: Path) -> str:
    text = meta_path.read_text(encoding="utf-8", errors="ignore")
    m = re.search(r"guid:\s*([a-f0-9]+)", text)
    return m.group(1) if m else ""


def parse_hex_bools(hex_str: str, length: int) -> list[bool]:
    hex_str = (hex_str or "").strip()
    if not hex_str:
        return [False] * length
    res = []
    for i in range(length):
        pair = hex_str[i * 2 : i * 2 + 2]
        res.append(pair == "01")
    return res


def rgba_to_hex(r: float, g: float, b: float) -> str:
    ri = max(0, min(255, round(r * 255)))
    gi = max(0, min(255, round(g * 255)))
    bi = max(0, min(255, round(b * 255)))
    return f"#{ri:02x}{gi:02x}{bi:02x}"


def build_guid_maps():
    items_guid = {}
    for p in sorted((UNITY_ROOT / "Resources/Items").glob("*.asset")):
        guid = read_guid(p.with_suffix(".asset.meta"))
        m = re.search(r"(\d+)", p.stem)
        idx = int(m.group(1)) if m else 0
        items_guid[guid] = idx

    level_types_guid = {}
    for p in sorted((UNITY_ROOT / "Resources/LevelTypes").glob("*.asset")):
        guid = read_guid(p.with_suffix(".asset.meta"))
        level_types_guid[guid] = p.stem  # Classic, Score, BonusItem

    targets_guid = {}
    for p in sorted((UNITY_ROOT / "Resources/Targets").glob("*.asset")):
        guid = read_guid(p.with_suffix(".asset.meta"))
        targets_guid[guid] = p.stem  # ScoreTarget, Bonus 0..5

    bonus_guid = {}
    for p in sorted((UNITY_ROOT / "Resources/BonusItems").glob("*.asset")):
        guid = read_guid(p.with_suffix(".asset.meta"))
        m = re.search(r"(\d+)", p.stem)
        idx = int(m.group(1)) if m else 0
        bonus_guid[guid] = idx

    return items_guid, level_types_guid, targets_guid, bonus_guid


def parse_items():
    items = []
    for p in sorted((UNITY_ROOT / "Resources/Items").glob("*.asset"), key=lambda x: int(re.search(r"(\d+)", x.stem).group(1))):
        text = p.read_text(encoding="utf-8")
        m_id = re.search(r"(\d+)", p.stem)
        idx = int(m_id.group(1)) if m_id else 0
        colors = {}
        for field in ["backgroundColor", "underlayColor", "bottomColor", "topColor", "leftColor", "rightColor", "overlayColor"]:
            m = re.search(rf"{field}:\s*\{{r:\s*([\d.]+),\s*g:\s*([\d.]+),\s*b:\s*([\d.]+)", text)
            if m:
                colors[field] = rgba_to_hex(float(m.group(1)), float(m.group(2)), float(m.group(3)))
        items.append({"id": idx, "name": p.stem, **colors})
    return items


def parse_bonus_items():
    bonuses = []
    for p in sorted((UNITY_ROOT / "Resources/BonusItems").glob("*.asset"), key=lambda x: int(re.search(r"(\d+)", x.stem).group(1))):
        m_id = re.search(r"(\d+)", p.stem)
        idx = int(m_id.group(1)) if m_id else 0
        bonuses.append({
            "id": idx,
            "name": p.stem,
            "sprite": f"item-{idx + 1}.png",
        })
    return bonuses


def parse_shapes():
    shapes = []
    for p in sorted((UNITY_ROOT / "Resources/Shapes").glob("*.asset")):
        text = p.read_text(encoding="utf-8")
        rows_matches = re.findall(r"-\s*cells:\s*([0-9a-fA-F]*)", text)
        grid = [parse_hex_bools(r, 5) for r in rows_matches[:5]]
        while len(grid) < 5:
            grid.append([False] * 5)
        score_for_spawn = int(re.search(r"scoreForSpawn:\s*(\d+)", text).group(1))
        chance_for_spawn = float(re.search(r"chanceForSpawn:\s*([\d.]+)", text).group(1))
        spawn_from_level = int(re.search(r"spawnFromLevel:\s*(\d+)", text).group(1))
        shapes.append({
            "id": p.stem,
            "grid": grid,
            "scoreForSpawn": score_for_spawn,
            "chanceForSpawn": chance_for_spawn,
            "spawnFromLevel": spawn_from_level,
        })
    return shapes


def parse_level_file(path: Path, items_guid: dict, level_types_guid: dict, targets_guid: dict) -> dict:
    text = path.read_text(encoding="utf-8")
    rows = int(re.search(r"rows:\s*(\d+)", text).group(1))
    cols = int(re.search(r"columns:\s*(\d+)", text).group(1))

    lt_m = re.search(r"levelType:\s*\{[^}]*guid:\s*([a-f0-9]+)", text)
    lt_name = level_types_guid.get(lt_m.group(1), "Score") if lt_m else "Score"
    if lt_name == "BonusItem":
        level_type = "CollectItems"
    elif lt_name == "Classic":
        level_type = "Classic"
    else:
        level_type = "Score"

    # Parse levelRows blocks
    level_rows_section = text.split("levelRows:")[1].split("levelType:")[0]
    row_blocks = re.split(r"\n\s*-\s*cells:", level_rows_section)[1:]
    parsed_rows = []
    for block in row_blocks[:rows]:
        cells_part = block.split("bonusItems:")[0]
        cell_refs = re.findall(r"-\s*\{fileID:\s*(\d+)(?:,\s*guid:\s*([a-f0-9]+))?", cells_part)
        cells = []
        for fid, guid in cell_refs[:cols]:
            if fid == "0" or not guid:
                cells.append(-1)
            else:
                cells.append(items_guid.get(guid, 0))
        while len(cells) < cols:
            cells.append(-1)

        bonus_m = re.search(r"bonusItems:\s*([0-9a-fA-F]*)", block)
        disabled_m = re.search(r"disabled:\s*([0-9a-fA-F]*)", block)
        highlighted_m = re.search(r"highlighted:\s*([0-9a-fA-F]*)", block)

        parsed_rows.append({
            "cells": cells,
            "bonusItems": parse_hex_bools(bonus_m.group(1) if bonus_m else "", cols),
            "disabled": parse_hex_bools(disabled_m.group(1) if disabled_m else "", cols),
            "highlighted": parse_hex_bools(highlighted_m.group(1) if highlighted_m else "", cols),
        })

    # Parse targetInstance
    targets = []
    if "targetInstance:" in text:
        ti_section = text.split("targetInstance:")[1].split("emptyCellPercentage:")[0]
        for t_match in re.finditer(r"targetScriptable:\s*\{[^}]*guid:\s*([a-f0-9]+)[^}]*\}\s*amount:\s*(\d+)", ti_section):
            t_guid = t_match.group(1)
            amount = int(t_match.group(2))
            t_name = targets_guid.get(t_guid, "")
            if amount > 0 or level_type == "Score" and t_name == "ScoreTarget":
                if t_name == "ScoreTarget":
                    targets.append({"type": "score", "bonusItemId": None, "amount": amount})
                elif t_name.startswith("Bonus "):
                    b_id = int(t_name.split(" ")[1])
                    if amount > 0:
                        targets.append({"type": "bonus", "bonusItemId": b_id, "amount": amount})

    # Extract level number if Level_X
    m_num = re.search(r"Level_(\d+)", path.stem)
    level_id = int(m_num.group(1)) if m_num else path.stem

    return {
        "id": level_id,
        "name": path.stem,
        "rows": rows,
        "columns": cols,
        "levelType": level_type,
        "targets": targets,
        "grid": parsed_rows,
    }


def parse_settings():
    gs_text = (UNITY_ROOT / "Resources/Settings/GameSettings.asset").read_text(encoding="utf-8")
    db_text = (UNITY_ROOT / "Resources/Settings/DailyBonusSettings.asset").read_text(encoding="utf-8")
    sp_text = (UNITY_ROOT / "Resources/Settings/SpinSettings.asset").read_text(encoding="utf-8")

    def get_int(txt, key, default):
        m = re.search(rf"{key}:\s*(\d+)", txt)
        return int(m.group(1)) if m else default

    daily_rewards = [int(x) for x in re.findall(r"count:\s*(\d+)", db_text)]
    spin_rewards = [int(x) for x in re.findall(r"count:\s*(\d+)", sp_text)]

    return {
        "seed": 1337,
        "startingCoins": get_int(gs_text, "coins", 10),
        "coinsForAd": get_int(gs_text, "coinsForAd", 2),
        "scorePerLine": get_int(gs_text, "ScorePerLine", 10),
        "resetComboAfterMoves": get_int(gs_text, "ResetComboAfterMoves", 3),
        "continuePrice": get_int(gs_text, "continuePrice", 15),
        "failedTimerStart": get_int(gs_text, "failedTimerStart", 5),
        "maxLevelsInRow": get_int(gs_text, "maxLevelsInRow", 8),
        "maxRows": get_int(gs_text, "maxRows", 8),
        "spinCost": get_int(sp_text, "costToSpin", 10),
        "dailyBonusRewards": daily_rewards,
        "spinRewards": spin_rewards,
        "volume": {"value": 0.7, "min": 0, "max": 1, "step": 0.05},
    }


def parse_localization():
    def load_lang(path: Path) -> dict:
        d = {}
        for line in path.read_text(encoding="utf-8").splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                d[k.strip()] = v.strip()
        return d

    en = load_lang(UNITY_ROOT / "Resources/Localization/English.txt")
    es = load_lang(UNITY_ROOT / "Resources/Localization/Spanish.txt")
    pt = {
        **en,
        "COINSSHOP": "Loja de Moedas",
        "FREE": "GRÁTIS",
        "GETFREE": "Ganhar Grátis",
        "DAILYREWARD": "Recompensas Diárias",
        "DAY": "Dia",
        "THANKS": "Obrigado!",
        "LOADING": "Carregando...",
        "OK": "OK",
        "YOURWIN": "VOCÊ VENCEU!",
        "YOUWIN": "Você Venceu!",
        "NEXTLEVEL": "Próximo Nível",
        "SCORE": "Pontos",
        "POINTS": "Pontos",
        "REVIVEWITHNEWSHAPES": "Reviver com novas peças?",
        "WHATCHADS": "Ver Anúncio",
        "CONTINUE": "Continuar",
        "YOULOSE": "Você Perdeu...",
        "RETRY": "Tentar Novamente",
        "ALMOST": "Quase lá...",
        "STAGE": "FASE {stage}",
        "LEVEL": "NÍVEL {level}",
        "FREESPIN": "Giro GRÁTIS",
        "SOUNDS": "Sons",
        "MUSIC": "Música",
        "VIBRATION": "Vibração",
        "GAMEOVER": "Fim de Jogo",
        "YOURSCORE": "Sua Pontuação",
        "BESTSCORE": "Melhor Pontuação",
        "NEWRECORD": "Novo Recorde!",
        "EXITGAME": "Sair do Jogo",
        "ADVENTURE": "AVENTURA",
        "CLASSIC": "CLÁSSICO",
        "TUTORIAL": "Tutorial",
        "SETTINGS": "Configurações",
        "SHOP": "LOJA",
        "YES": "Sim",
        "NO": "Não",
    }
    return {"en": en, "es": es, "pt": pt}


def copy_assets():
    sprites_dst = WEB_ROOT / "assets/sprites"
    audio_dst = WEB_ROOT / "assets/audio"
    sprites_dst.mkdir(parents=True, exist_ok=True)
    audio_dst.mkdir(parents=True, exist_ok=True)

    # Copy all sprites preserving relative subfolder structure (excluding .meta)
    src_sprites = UNITY_ROOT / "Sprites"
    copied_sprites = 0
    for f in src_sprites.rglob("*"):
        if f.is_file() and f.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}:
            rel = f.relative_to(src_sprites)
            target = sprites_dst / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(f, target)
            copied_sprites += 1

    # Copy SplashScreen too
    splash = UNITY_ROOT / "Resources/Images/SplashScreen.png"
    if splash.exists():
        shutil.copy2(splash, sprites_dst / "SplashScreen.png")

    # Copy audio
    src_audio = UNITY_ROOT / "Audio"
    copied_audio = 0
    for f in src_audio.rglob("*"):
        if f.is_file() and f.suffix.lower() in {".wav", ".mp3", ".ogg"}:
            target = audio_dst / f.name
            shutil.copy2(f, target)
            copied_audio += 1

    return copied_sprites, copied_audio


def main():
    data_dir = WEB_ROOT / "data"
    data_dir.mkdir(parents=True, exist_ok=True)

    items_guid, level_types_guid, targets_guid, _ = build_guid_maps()

    items = parse_items()
    bonuses = parse_bonus_items()
    shapes = parse_shapes()
    config = parse_settings()
    i18n = parse_localization()

    level_files = sorted(
        (UNITY_ROOT / "Resources/Levels").glob("Level_*.asset"),
        key=lambda p: int(re.search(r"Level_(\d+)", p.stem).group(1)),
    )
    levels = [parse_level_file(p, items_guid, level_types_guid, targets_guid) for p in level_files]

    classic_level = parse_level_file(UNITY_ROOT / "Resources/Misc/ClassicLevel.asset", items_guid, level_types_guid, targets_guid)
    tutorial_levels = [
        parse_level_file(UNITY_ROOT / "Resources/Misc/TutorialLevel1.asset", items_guid, level_types_guid, targets_guid),
        parse_level_file(UNITY_ROOT / "Resources/Misc/TutorialLevel2.asset", items_guid, level_types_guid, targets_guid),
    ]

    (data_dir / "items.json").write_text(json.dumps(items, indent=2), encoding="utf-8")
    (data_dir / "bonus-items.json").write_text(json.dumps(bonuses, indent=2), encoding="utf-8")
    (data_dir / "shapes.json").write_text(json.dumps(shapes, indent=2), encoding="utf-8")
    (data_dir / "levels.json").write_text(json.dumps(levels, indent=2), encoding="utf-8")
    (data_dir / "classic-level.json").write_text(json.dumps(classic_level, indent=2), encoding="utf-8")
    (data_dir / "tutorial-levels.json").write_text(json.dumps(tutorial_levels, indent=2), encoding="utf-8")
    (data_dir / "config.json").write_text(json.dumps(config, indent=2), encoding="utf-8")
    (data_dir / "localization.json").write_text(json.dumps(i18n, indent=2, ensure_ascii=False), encoding="utf-8")

    cs, ca = copy_assets()
    print(f"Converted {len(levels)} levels, {len(shapes)} shapes, {len(items)} items, {len(bonuses)} bonuses.")
    print(f"Copied {cs} sprites and {ca} audio files.")


if __name__ == "__main__":
    main()

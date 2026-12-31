# MariaWorks — Casual Game UI Kit (Soft Sky Blue)

Publisher: **MariaWorks**  
Publisher Page: https://mariaworks.itch.io/

A cohesive, modular 2D Casual Game UI Kit crafted with a clean soft sky-blue identity for indie puzzle games, casual platformers, colorful adventures, and mobile-style 2D titles.

## Verified Archive Contents

- **210 unique primary components** across 12 organized categories (no recolors, duplicates, states, or example screens inflated into the primary count).
- **210 × 1X transparent RGBA PNGs** and **210 × 2X exact-double RGBA PNGs** rendered directly from clean vector sources.
- **195 button state variant PNGs** (Normal, Hover, Pressed, Selected, Disabled, Focused) across all 30 button designs plus menu CTAs.
- **222 genuine multi-layer Adobe Photoshop PSD source files** covering **all 12 component categories + all 12 Example Screens**.
- **12 category Sprite Atlases** (PNG + matching JSON metadata with exact `x`, `y`, `width`, `height`, `pivot`, and `slice9` margins).
- **33 verified 9-slice compatible components** with slice margins recorded in JSON and CSV.
- **12 complete Example Screens** (1280×720) + 1 Visual Prototype Sheet composed exclusively from the included library components.
- **Documentation**: PDF Visual Catalog, CSV Asset Index, PSD Coverage Report, Installation Guide, Unity/Godot/GameMaker guides, and Font Licenses.

## Honest Technical Disclosure

- Text elements inside the layered PSD files are stored as separate **rasterized transparent RGBA layers** inside named text groups (not Photoshop live Type Engine text objects) to preserve exact visual fidelity without font-mismatch warnings.
- No HTML previews, React source code, SVG files, marketing banners, character sprites, or 3D assets are bundled inside this ZIP.
- Bundled fonts (LiberationSans-Regular.ttf, LiberationSans-Bold.ttf, DejaVuSans.ttf, DejaVuSans-Bold.ttf) retain their original open-source licenses in `06_Fonts/Font_Licenses/`.

## Folder Structure

```
Casual_Game_UI_Kit/
  01_PNG_Assets/1X/       # 1X transparent RGBA PNGs by category
  01_PNG_Assets/2X/       # Exact 2X vector-rendered RGBA PNGs by category
  02_PSD_Source/          # Layered PSD source files (all 12 categories + Example_Screens)
  03_Sprite_Atlases/      # Category PNG sprite atlases and matching JSON metadata
  04_Example_Screens/     # 12 complete example screens + prototype sheet
  05_Documentation/       # PDF catalog, CSV index, PSD report, and engine guides
  06_Fonts/               # Redistributable font files and license attributions
  README.md
  LICENSE.txt
```

## Quick Start

Import either individual transparent PNGs from `01_PNG_Assets/2X/` (recommended for crisp high-DPI scaling) or category atlases from `03_Sprite_Atlases/`. See `05_Documentation/Engine_Guides/` for Unity, Godot, and GameMaker instructions.

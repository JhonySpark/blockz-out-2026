# Unity Import Guide

1. Copy desired folders from `01_PNG_Assets/2X/` into `Assets/UI/MariaWorks/`.
2. Select all imported PNGs in the Project window:
   - **Texture Type**: Sprite (2D and UI)
   - **Pixels Per Unit**: 100 (or 200 when mixing 2X with 1X metrics)
   - **Alpha Is Transparency**: Checked
   - **Compression**: None or High Quality for crisp rounded edges
3. For **9-slice** components (listed in the CSV index under `9_Slice_Margins`):
   - Open **Sprite Editor**.
   - Enter the exact `L, R, T, B` pixel values (double them if using `2X/`).
   - Set your `Image` component's **Image Type** to `Sliced`.
4. For button states, set the Button **Transition** to `Sprite Swap` and assign `_hover`, `_pressed`, and `_disabled` variants.

# Godot 4 Import Guide

1. Copy `01_PNG_Assets/2X/` into `res://assets/ui/mariaworks/`.
2. Use `TextureRect` or `NinePatchRect` for resizable panels and banners.
3. For `NinePatchRect`, fill in **Patch Margin** Left/Right/Top/Bottom using values from `Casual_Game_UI_Asset_Index.csv` (doubled for 2X).
4. Use `TextureButton` with Normal, Pressed, Hover, Disabled, and Focused textures wired directly to the exported button state PNGs.
5. Use `03_Sprite_Atlases/JSON/` coordinates if constructing `AtlasTexture` resources programmatically.

# UniStay Desk · 3D Walkthrough & Asset Attributions

All 3D models, HDRI environment maps, PBR textures, and optional concept reference renders under `/public/tour/` are 100% self-hosted (`3.38 MB` total). Zero remote CDN requests are made at runtime, preserving strict CSP (`default-src 'self'`, `img-src 'self' data:`).

## 1. 3D Character Model (`public/tour/models/`)

| Asset | Author / Origin | Size | License | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `models/resident-boy.glb` | Procedural generator (`scripts/tour/build-character-glb.mjs`) | `989.2 KB` | Project-authored (CC0) | Uncompressed glTF 2.0, `1.73m` tall, facing `+Z`, 20,103 verts, 21 PBR materials with baked vertex AO, 5 clips (`idle`, `walk`, `press-button`, `step-in`, `step-out`) |

## 2. HDRI Lighting (`public/tour/hdri/`)

| Asset | Author(s) | License | Source URL |
| :--- | :--- | :--- | :--- |
| `hdri/kloofendal_daylight_1k.hdr` (Kloofendal 48d Partly Cloudy - Pure Sky, 1K) | Greg Zaal, Jarod Guest | CC0 (Public Domain) | https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky |

## 3. PBR Textures (`public/tour/textures/`, 33 WebP, zero EXIF/IPTC/XMP)

### Poly Haven CC0 Baseline Maps (9 files, 82.5 KB)
| Asset | Author(s) | License | Source URL |
| :--- | :--- | :--- | :--- |
| `concrete_diff/nor/rough.webp` (Concrete Wall 008) | Dario Barresi, Charlotte Baglioni | CC0 (Public Domain) | https://polyhaven.com/a/concrete_wall_008 |
| `marble_diff/nor/rough.webp` (Marble 01) | Rob Tuytel | CC0 (Public Domain) | https://polyhaven.com/a/marble_01 |
| `plaster_diff/nor/rough.webp` (Plastered Wall) | Amal Kumar | CC0 (Public Domain) | https://polyhaven.com/a/plastered_wall |

### Project-Generated Seamless Architectural PBR Maps (24 files, 366.6 KB via `scripts/tour/build-textures.mjs`)
- `tile_marble_diff/nor/rough.webp` — 1024px cream vitrified 2×2 marble tiles with fine grout & organic veining
- `stone_facade_diff/nor/rough.webp` — 1024px Bengaluru granite/sandstone ashlar cladding
- `slat_walnut_diff/nor/rough.webp` — 512px vertical warm walnut slats with dark shadow reveals
- `wood_diff/nor/rough.webp` — 512px satin Indian teak/walnut furniture grain
- `espresso_door_diff/nor.webp` — 512px vertical-grain espresso laminated room doors
- `granite_dark_diff/rough.webp` — 512px honed dark charcoal-emerald lift floor granite
- `brushed_steel_diff/rough.webp` — 512px vertical brushed stainless steel
- `bedsheet_2sh.webp`, `bedsheet_3sh.webp` — muted lilac-grey & cream/saffron botanical cotton weaves
- `fabric_nor/rough.webp` — 512px cotton plain weave normal & roughness
- `curtain_pleat_diff/nor.webp` — 512px pleated sheer ivory linen curtain

## 4. Concept Reference Renders (`public/tour/scenes/`, 12 WebP, 626.0 KB)

Illustrative architectural concept renders (`exterior`, `lobby`, `lift`, `corridor`, `room-2sh`, `room-3sh` in `1344×756` and `960×540` WebP, metadata stripped via `scripts/tour/optimize-scenes.mjs`). Reused in the landing-page hero/gallery and the optional `"Photos"` reference modal inside the 3D walkthrough; labeled clearly until actual property photographs replace them.

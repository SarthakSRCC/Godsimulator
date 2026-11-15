# Renderer visual and movement research

Research was completed before production and translated into renderer rules rather than copied assets. All artwork in the package is procedural and original.

## Multiscale geography

- Gröbe and Burghardt’s [multi-scale legend research](https://ica-abs.copernicus.org/articles/1/100/2019/) argues for checking feature symbolization as a matrix across zoom levels. The renderer therefore uses explicit regional, settlement, and close-up tiers with stable water/ridge color families.
- Esri’s [multiscale map guidance](https://pro.arcgis.com/en/pro-app/3.6/help/mapping/map-authoring/author-a-multiscaled-map.htm) recommends generalization and scale-dependent feature density. Regional residents are aggregated; building windows, crop rows, and full rigs appear only when they are legible.
- Lawrence Cooley Davis’s [axonometric representation paper](https://www.acsa-arch.org/proceedings/International%20Proceedings/ACSA.Intl.2005/ACSA.Intl.2005.7.pdf) describes how axonometric drawings carry horizontal and vertical information together while warning that foreground forms can occlude the background. OmniWorld uses shallow oblique buildings and keeps the ridge/river as plan-readable anchors instead of letting architecture hide geography.

## Character and tool motion

- The Library of Congress [Muybridge walking motion study](https://www.loc.gov/item/98514123/) provides consecutive locomotion images. The implemented gait follows alternating contact/down/pass/up halves, keeps the planted foot on the ground line, raises the swing knee, counter-swings the arms, and adds a small pelvis bounce.
- The USDA Forest Service [Handtools for Trail Work](https://www.fs.usda.gov/t-d/pubs/pdfpubs/pdf05232810/pdf05232810dpi72.pdf) emphasizes tool selection, sound handles, two-handed control, body awareness, and a clear working area. The work loop shares one handle pivot between both hands, keeps the tool head attached, leans the torso toward the target, marks impact, and keeps feet planted.

Timed motion plan at 30 fps:

| Loop | Frames | Visible action |
| --- | ---: | --- |
| Walk | 0–9 | left contact → down → passing position |
| Walk | 10–19 | left up → right contact |
| Walk | 20–39 | mirrored second half and settle into repeat |
| Tool work | 0–15 | anticipate by lifting the handle and opening elbows |
| Tool work | 16–25 | accelerate tool head toward the work surface |
| Tool work | 26–30 | two-hand contact and short impact hold |
| Tool work | 31–59 | recover through the same shared pivot |

World direction is left-to-right/east for positive wind. Water current marks travel downstream along the north-west to south-east river. Smoke and vegetation use the same wind vector.

## Environmental motion

- NVIDIA’s [procedural wind animation chapter](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-6-gpu-generated-procedural-wind-animations-trees) separates global wind direction from stochastic detail and recommends simulation levels of detail. This renderer uses snapshot wind for the primary lean, varied phase for plants/smoke, and removes small motion in the low-power fallback.
- Water state is not decorative: width, exposed bank, color, and current speed are separately driven by `waterLevel` and `waterFlow`. Crop health changes row density and hue, so a low state remains visible without animation.

## Synchronized comparison staging

The two cities share equal viewport dimensions, the same world coordinate system, identical camera interpolation, and one simulation tick. The fixed seam makes the comparison explicit; matching streets and building slots make only treatment-specific institutions differ. Homes, shops, creator workspace, and game studio have stable positions and distinct palette/signage.

## Key-pose review plan

- Opening: regional valley; ridge, river, both settlements, farms, and road network readable.
- Maximum action: close worker; planted feet, connected knees/hips/torso/neck/head, both hands on the tool, tool head attached.
- Depleted state: thin blue channel with exposed ochre bank plus brown sparse crop rows.
- Comparison: both complete city plans visible with matching camera and distinct creator/studio buildings.
- Encoded interval: first, midpoint, and final decoded frames plus full-timeline browser playback/decode count.

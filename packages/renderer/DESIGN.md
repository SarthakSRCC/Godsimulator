---
version: alpha
colors:
  worldInk: "#152d2b"
  parchment: "#f4e9ca"
  meadow: "#8fb46b"
  river: "#4c9fba"
  crop: "#d8b665"
  warning: "#f1b34a"
typography:
  display:
    fontFamily: "Georgia, Cambria, serif"
  utility:
    fontFamily: "Cascadia Mono, Consolas, monospace"
rounded:
  control: "5px"
  panel: "9px"
spacing:
  compact: "6px"
  panel: "15px"
components:
  worldBadge:
    background: "#152d2be6"
    foreground: "#f4e9ca"
  cameraPanel:
    border: "#f4e9ca38"
    accent: "#f1b34a"
---

## Overview

The renderer should feel like an animated field atlas laid over a model railway: geographic truth first, approachable handmade volume second. Its product audience is a player or documentary creator who must read causes across scale without editor chrome. The signature is the continuous ridge–river–street geography that remains recognizable from region to worker. Avoid glossy sci-fi HUDs, generic neon dashboards, and detail that survives only by becoming visual noise.

This file is package-scoped because the task explicitly forbids edits to repository-root configuration and desktop UI. Runtime tokens are owned by `src/renderer.ts` and `preview/styles.css` within this package.

## Colors

Water and crop state are semantic, not decorative. Healthy water is blue with pale current marks; depletion exposes ochre banks and thins the channel. Healthy crops are yellow-green with dense rows; stress turns soil brown and reduces rows. Warning amber labels clarify the causal state where color alone is insufficient.

## Typography

Georgia gives place names the tone of an atlas. Monospace utility labels communicate world state, capture status, and comparison treatments. Labels remain short because the canvas is the content.

## Layout

The world canvas owns the viewport. Development controls float in one compact panel and disappear under `?capture=1`. Two Cities divides the frame into equal viewports with an eight-pixel neutral seam; both halves share world coordinates, camera zoom, time, and shot framing.

## Elevation & Depth

Depth comes from consistent oblique roofs, contact shadows, overlapping roads, river banks, and a ridge silhouette—not blur-heavy cards. At regional scale, features generalize into fields, paths, labels, and resident clusters. Settlement scale adds buildings, rows, vegetation, and articulated people. Close-up scale adds windows, limb joints, hands, feet, and tool pivots.

## Shapes

Terrain is broad and angular; water is continuous and curved; settlements use simple pitched-roof volumes. Character limbs are connected capsules/segments with explicit hip, knee, ankle, shoulder, elbow, wrist, and tool pivots.

## Components

World badges use an opaque ink ground and a semantic border. Preview buttons use native button semantics, visible hover/pressed/focus states, and a 34-pixel minimum height. The canvas supports pointer pan and wheel zoom while the three preset buttons provide non-drag camera alternatives.

## Do's and Don'ts

- Do keep ridge, river, roads, and location IDs spatially stable across zoom tiers.
- Do drive all environmental motion from snapshot conditions and keep wind direction consistent.
- Do aggregate residents at regional scale instead of drawing unreadable individual rigs.
- Don’t use large world-scaled labels in close-up shots.
- Don’t let the renderer mutate snapshots or simulation state.
- Don’t imply a GPU backend that is not implemented.

---
version: alpha
name: "OmniWorld Desktop"
description: "A living atlas and field instrument for observing, intervening in, and recording simulated societies."
colors:
  primary: "#46634A"
  ink: "#18211C"
  paper: "#E9E5D7"
  panel: "#F4F1E7"
  moss: "#46634A"
  copper: "#B45B35"
  water: "#3F7180"
  sun: "#E8B95A"
  danger: "#A64034"
  line: "#B9B5A7"
typography:
  display:
    fontFamily: "Georgia, 'Times New Roman', serif"
  body:
    fontFamily: "'Segoe UI Variable', 'Segoe UI', sans-serif"
  utility:
    fontFamily: "'Cascadia Mono', Consolas, monospace"
rounded:
  DEFAULT: "0.75rem"
  sm: "0.375rem"
  md: "0.75rem"
  lg: "1.25rem"
spacing:
  section-gap: "1.5rem"
  page-max: "100rem"
components:
  button: {}
  card: {}
  status: {}
  map: {}
  timeline: {}
---

# OmniWorld Desktop Design System

## Overview

### Creative North Star

The interface feels like a naturalist's field desk laid over a responsive relief map: annotated paper, oxidized copper controls, fine instrument rules, and measured data. It is a product surface for players and creators running local simulations on a Windows desktop.

- **Audience and primary job:** Curious strategy players and documentary creators compare simulated histories, inspect residents, intervene, and record evidence.
- **Target market and evidence:** Windows-first global English release, from `OMNIWORLD_PRODUCT_AND_BUILD_PLAN.md`.
- **Locale and language policy:** `en-US` for the first playable; stable IDs and machine data remain locale-neutral.
- **Usage scene:** A 1280px-or-wider desktop window used for sustained observation with dense but scannable controls.
- **Register:** Product. The start screen may carry more atmosphere; the game screen favors instrument clarity.
- **Memorable signature:** The map is framed by a vertical year meridian and copper tick marks, making world time feel physically inscribed.
- **Restraint:** Controls, metrics, errors, and recording health stay flat, familiar, and text-forward.
- **Anti-references:** Not a neon sci-fi dashboard, generic glassmorphism, or a card-grid analytics template.
- **Token ownership/runtime mapping:** This file is the token source. Values map one-to-one into `src/renderer/styles/tokens.css`; shared components consume semantic CSS variables.

## Colors

Warm paper surfaces keep long sessions calm; ink carries primary text. Moss denotes world actions and healthy state, copper denotes player control and selection, water distinguishes comparative data, sun is a restrained highlight, and danger is reserved for actionable failure. High-contrast mode defers to system colors.

## Typography

Georgia gives scenario titles an archival voice. Segoe UI Variable is native and highly legible for controls. Cascadia Mono aligns years, ticks, IDs, and metrics. Sentence case is used throughout; uppercase is reserved for short instrument labels.

## Layout

The start screen is an asymmetric two-scenario ledger. The game screen uses a stable top command rail, a large map/chronicle column, and a 320px inspector rail. Below 980px the inspector becomes a full-width second row and the document owns vertical scroll. Panels use 12–24px internal rhythm and reserve their geometry during async state changes.

## Elevation & Depth

Hierarchy comes from tonal paper layers, hairline rules, and one inset map shadow. Static cards do not float. Dialog-like banners use a strong left rule instead of blur.

## Shapes

Controls use 6px corners, panels 12px, and major scenario plates 20px. Circular shapes are reserved for people, live/recording state, and map markers.

## Components

### Foundational visual states

Every action has default, hover, visible focus, pressed, disabled, and busy treatment. Selected state uses copper plus a text or icon cue. Failures remain inline with a recovery action. The loading treatment is a reserved status region, not a skeleton.

### Buttons and actions

Primary actions are solid moss; selected/player actions use copper; neutral tools use ink outlines; stop/error actions use danger only when active. Busy state preserves button dimensions.

### Navigation and data display

Scenario cards are real buttons with clear treatment labels. Chronicle entries are buttons in a semantic list. Metrics use aligned mono numerals and never rely on color alone.

### Forms and overlays

Speed uses the platform-native select because Windows-owned popup geometry is accepted. Errors use the shared status banner and recording feedback uses one polite live region.

### Iconography

Lucide's 1.75px outline family is used at 16–20px. Icon-only buttons always receive an accessible name; primary operations retain text labels.

### Motion

Residents move between simulation updates. Water reflections and tree crowns respond to flow and wind. Reduced-motion mode shows each tick directly and holds atmospheric effects still. UI feedback uses 140–220ms transitions; reduced motion removes transforms and shortens fades.

### Content and data visualization

Copy names player actions directly. Years, ticks, rates, and stable IDs use utility type. Comparable treatments always show both absolute values and their labels.

## Do's and Don'ts

- **Do:** Make world state and recorder state observable in plain language.
- **Do:** Keep stable IDs available when the player investigates evidence.
- **Don't:** Use decorative charts that cannot identify the people behind a metric.
- **Don't:** let atmosphere lower control contrast or hide failure recovery.


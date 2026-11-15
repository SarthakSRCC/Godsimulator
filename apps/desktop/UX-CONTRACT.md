# OmniWorld Desktop UX Contract

Source: `OMNIWORLD_PRODUCT_AND_BUILD_PLAN.md` (reviewed 2026-11-16). Visual rules live in `DESIGN.md`.

## Navigation and titles

- Start: `Choose a world — OmniWorld`.
- Game: `{Scenario} — OmniWorld`.
- Back returns to the start screen and disposes the current world adapter.

## Canonical controls

| Capability | Canonical owner | Source of truth | Allowed variants | Verification |
|---|---|---|---|---|
| Select/Listbox | Native Windows select | This contract + `DESIGN.md` | Native speed selector | Unit keyboard test + packaged E2E |
| Scrollbar | Global `tokens.css` baseline | `DESIGN.md` | Stable-gutter geometry only | Static audit + screenshot inspection |
| Toast | Shared `StatusBanner` / recording live region | This contract | Info, success, warning, error | Unit failure test + packaged E2E |

- Buttons are the shared `Button` primitive; icon-only controls use `IconButton`.
- Speed uses a native `<select>`. Windows-owned popup appearance and geometry are an accepted platform behavior.
- All product-owned scroll regions inherit the global tokenized scrollbar baseline.
- Status and error feedback use the shared `StatusBanner`; no native dialogs.

## Simulation state

- `Space` toggles play/pause outside text inputs and selects.
- `.` single-steps exactly one integer tick and leaves the world paused.
- `1`, `2`, and `4` choose speed. Speed affects automatic tick cadence, not single-step size.
- World snapshots are treated as read-only. UI state never mutates entities or events in place.
- A scenario adapter owns tick commands. Renderer work cannot run simulation decisions.

## Recording state

- `Run & Record` starts host recording pessimistically and begins the simulation only after host confirmation.
- `Stop` remains disabled unless the host reports an active recording.
- Manual bookmark writes the currently presented world tick and event ID when available.
- Recording failures stay in the recording panel with a Retry-capable action; the UI never claims video output when no encoder is attached.
- Recording time and world time are shown separately.

## Feedback and recovery

- Routine status is announced through one polite live region.
- Host and adapter errors retain the current screen and offer a direct recovery action.
- Busy controls preserve width and prevent duplicate activation.
- Document titles remain honest during start and game screens.

## Accessibility and layout

- WCAG 2.2 AA target, keyboard-first controls, visible focus, native semantics, and text equivalents for color state.
- The desktop layout reflows at 980px; the map remains horizontally self-contained and the document owns vertical scrolling.
- Reduced motion removes transforms and non-essential transitions.


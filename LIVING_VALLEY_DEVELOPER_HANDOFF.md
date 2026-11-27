# Living Valley • gameplay and graphics developer handoff

**Decision from the game design, product and technical review, 16 November 2026.** Make Living Valley the primary entry into OmniWorld. Give the player one valley, two settlements, two places to raise a ridge, and the choice to let the season run. The first milestone ends when a player can see what happened to a field, follow the people handling its grain, and decide whether to try another history.

This is an implementation brief. The measurements below come from the existing simulation and saved images. The proposed art, interactions and playtest gates still require production.

## Decisions the three leads made

| Question | Product and technical input | Design decision |
|---|---|---|
| What earns the opening five minutes? | Product wants a visible field-to-store journey. Tech found that production currently credits the store immediately and workers can be assigned to overlapping farms. | Introduce the people through one real journey. A carry consumes time and has an owner. Implement the ledger change before animating the delivery. |
| Which god power ships first? | Nearby central ridge sites produce almost identical outcomes. The sim already supports a ridge along a north–south strip at a chosen x coordinate. | Prototype one site near Alder and one near Dunmere. Show the footprint and current local needs. Retain an untouched option. Tune before committing dialogue or bespoke ridge art. |
| How much graphic detail comes first? | The packaged capture loses the world underneath intact HTML controls. The standalone renderer shows a world, but the terrain grid, landmark scale and character poses obscure the action. | Diagnose the packaged view first. Art can work in parallel on one settlement shot. Bring that shot into the production build before expanding the asset set. |
| What happens to the other mode? | Product wants an accessible second scenario and a working creator workflow. Tech needs both covered because they share the canvas. | Make Living Valley the primary launch action. Keep Reels vs Games reachable in one action. Keep Record and bookmarks accessible while collapsing the recorder panel during ordinary play. |

## The opening, as the player experiences it

| Beat | Player action | World response and information |
|---|---|---|
| Meet the valley | Enter on a working farm. Select Anya if she is assigned there, otherwise follow the actual worker. | Frame feet, field edge, store door and the connecting path. Show the worker’s name and assignment. The first harvested load has a source, a carrier and a destination the player can inspect. |
| Understand the choice | Pull back to the watershed. Select either site with pointer or keyboard, or choose **Leave valley as it is**. | Each site preview outlines the actual affected cells. One eastward wind cue and both settlement names remain visible. Offer local stocks and the recent yield. Let the player form a prediction before showing any outcome. |
| Intervene | Confirm a ridge or let time pass. | Commit once at the displayed day. The land changes under the footprint. Local rain changes first, soil and harvest respond on simulation ticks, and goods arrive at the store through the delivery system. Pausing keeps these stages inspectable. |
| Discover and replay | Select a field, resident, or important Chronicle event. Open **Compare this day**, then **Try the other site**. | Hold day, location, scale and selection steady while switching histories. Show units and both settlements. Replay restores the pre-choice checkpoint, allowing a different decision without repeating the introduction. |

In the subsequent crisis-and-rescue milestone, offer one bounded local rain intervention. Select an affected catchment, preview its footprint, commit once, and watch the next harvest and delivery. Calibrate duration and strength against an untreated crisis. Surface a shortfall only when the ledger records one. Retain failed rescues and explain them using measured soil moisture, delivery timing and remaining food.

## Work packages in dependency order

### 1 · Diagnose the blank world — desktop and renderer engineers

Start with the [saved valley window](apps/desktop/test-results/screenshots/03-living-valley-ridge.png) and the [standalone region](packages/renderer/evidence/screenshots/01-regional-valley.png). The technical review reproduced a sizing defect on Electron at 125% display scale. Over six frames, the canvas grew from 916×460 to 2795×1405 while its parent stayed 1014×454. The renderer multiplies measured CSS dimensions by pixel density to size the backing bitmap. Without an explicit CSS size, that larger bitmap changes the next layout measurement. The desktop stylesheet now sizes the canvas to 100% of its parent on both axes. The in-memory proof held at 1267×568 for 120 frames. The historical screenshot alone cannot establish every cause of a white frame.

**Implemented and verified in this handoff.** Rebuilt the Windows executable. The [packaged regression test](apps/desktop/tests/e2e/map-size.spec.ts) checks 120 frames in each scenario at 125% scale with software rendering, bounds backing dimensions to the container’s physical size and samples painted pixels. It passed for both worlds. The [valley capture](artifacts/verification/living-valley-125pct.png) shows the river and fields again; resident initials still overlap and the terrain reads as a checkerboard. The [city capture](artifacts/verification/paired-cities-125pct.png) shows both street layouts and reveals disagreement between the rendered city seam and the HUD divider. The following checks extend coverage to other display configurations and future rendering failures.

1. In `MapCanvas.tsx` record the CSS bounds, backing dimensions, display scale, context availability, first snapshot ID and the renderer frame counter after the first paint. Capture renderer exceptions, lost context and window errors. Record the actual window at normal GPU settings, then repeat with software rendering as a diagnostic.
2. Compare canvas bitmap and composited window at the same frame. If the bitmap is blank, trace mount → snapshot → scheduled frame → draw and verify resize never leaves a zero-sized buffer. If the bitmap has terrain but the window loses it, inspect clipping, stacking and compositing. Fix the first failing stage. The unused drawing helper in MapCanvas does not exercise the production renderer.
3. Repeat after resize, pause/resume, switch scenario and re-enter. Add a packaged E2E assertion on a map crop excluding HTML controls. Combine nonuniform pixels with a check for known visible landmarks and manual comparison of the actual window. A frame counter alone can pass on an empty frame.

**Exit evidence** — packaged window captures for both modes, diagnostic environment, first failing stage, fix, and a regression check that fails against the original defect. If the blank image cannot be reproduced, retain the old capture, record environments tested and keep its cause open.

### 2 · Build the paired-world comparison — simulation and desktop worker engineers

Use `packages/sim/src/world.ts` for authoritative commands and `apps/desktop/src/workers/simulation.worker.ts` for session ownership. At choice time serialize the exact current world once. Load independent control and treatment states from those bytes, fork the treatment, then apply the selected ridge only there. A ridge changes elevation and recomputes weather at the current tick. It does not advance the day.

* Extend the shared command and production adapter with a validated site ID. Resolve the site to x, height and half-width in the simulation configuration. Use the same cell-selection function for preview and commit. A preview or cancellation must preserve the checkpoint. Reject stale commits by checkpoint ID and ignore repeated confirmation of an applied choice.
* Route Step, Play and all speeds through one advance operation. Advance both states the same tick count and publish one snapshot after both succeed. On failure pause and restore the last consistent pair. Expose control tick, treatment tick, settlement ID, local rain, daily yield and available store stock. Compute signed differences before display rounding.
* Keep the voluntary save slot distinct from the intervention checkpoint. **Try again** restores the intervention checkpoint and clears prior selection-dependent events. **Reload original** restores the explicit save and clears the active pair. Starting a new world clears both. Keep ordinary pre-change valley saves loadable. Use branch-qualified event references across comparisons.
* Test no-action equality across several days, a nonzero start tick, pause, 1×/2×/4×, duplicate clicks, reload and replay. The same checkpoint and command must reproduce the same measures. An older manual save must never silently rewind a newly committed choice.

**Tuning evidence.** Existing compiled simulation, seed `living-valley-1042`, choice on day 0, height 34, half-width 6. Day 8 yields are food per tick. Day 24 stores are food units. These values precede the proposed delivery change.

| Site x | Alder yield, day 8 | Dunmere yield, day 8 | Alder store, day 24 | Dunmere store, day 24 |
|---|---:|---:|---:|---:|
| Untouched | 8.41 | 8.25 | 380.91 | 375.54 |
| 30, near Alder | 8.62 | 7.29 | 387.27 | 339.45 |
| 90, near Dunmere | 8.41 | 8.48 | 380.91 | 383.77 |

The stronger gain for Alder comes with an eastern cost on this seed. The Dunmere gain is smaller. Ask testers what they were trying to achieve. If only one site ever fits their goals, revise the starting needs or footprints. Re-run the table on the opening seed and at least two alternate seeds at early, middle and late harvests. Keep outcome claims local to the observed run. Reproduce each column by creating the world, optionally calling `step(world, {type: "raise-ridge", x, height: 34, halfWidth: 6})`, advancing to day 8, reading farm yields, then advancing another 16 days and reading settlement food.

### 3 · Make the map render the simulation — worker and renderer engineers

The desktop currently constructs 84 display cells, changes elevations with tick, and spreads eastern metrics across the whole map. The renderer also draws its own landscape. Replace both assumptions in the valley path. Preserve the city path and explicitly version any breaking snapshot changes.

| Worker data | Renderer use | Regression check |
|---|---|---|
| World bounds, cell ID and center, elevation, biome, ridge flag, local rainfall and moisture | Project cell footprints in world space. Derive contour edges from adjacent elevations. Wetness hatching and terrain shading use local values. | Advance with no terrain command. The ridge silhouette and ground footprint remain fixed. Raising a site alters only the specified elevations. |
| Farm ID, cell ID, settlement ID, local yield and moisture | Place fields on their cells. Draw row density and soil condition at settlement scale. | Select a dry farm and a wetter farm on the same tick. Inspector and map must agree about which is wetter. |
| Settlement and store location, stock, resident IDs, positions, activities and active loads | Position structures at route endpoints. Draw actor, load and store state from the selected branch. | Change branch at a fixed day. Ground anchors hold and the selected store reads that branch’s inventory. |
| Wind vector, local conditions, active overlay and camera intent | Align moving weather cues with world east. Rainfall uses patterned bands, harvest uses rows and yield, food uses store symbols and stock. Provide legends with units. | Each overlay produces an identifiable change inside the map with the legend hidden. A color-blind player can distinguish wet/dry or full/low by shape or pattern. |

Use simulation units end to end and one world-to-screen transform per viewport. Wire renderer picking and focus/follow to input. Send camera commands on user intent or a selected event, rather than resetting the camera on every snapshot. Resolve HTML highlights using the same projection if retained. Aggregate at overview and offer a keyboard-accessible resident list. Verify picking after pan, zoom, resize, and on both sides of the city split.

### 4 · Give grain and people a continuous journey — gameplay engineer and animator

Today farms credit settlement stock at production; consumption reads that stock the same day. Add deterministic action phases for harvest, pickup, travel and unload. Allocate each working resident to one job per tick. Persist active jobs and loads with stable IDs, amount, farm, carrier, destination, phase and progress. Use field and store entrances as ground anchors. Define phase durations in ticks and interpolate positions between published states.

1. Credit production once at harvest into a field inventory. Pickup transfers the load into transit. Unload transfers it into available store stock. Consume and trade from available store stock. Update conservation checks to include field and carried inventories. Define a recovery location if a carrier dies, migrates or loses its destination.
2. Apply movement and handoff before consumption on an arrival day. Establish this order with a test for a settlement exactly one delivery short. Loading an old save initializes outstanding jobs and inventories empty and preserves all existing stocks. Save/reload at pickup and halfway along a route, then replay through delivery. Assert identical stocks, one credit, one unload and no stranded goods.
3. Add farm, worker, load and settlement references to the corresponding events. In the inspector, show assignment, destination and last observed action. Remove fixed valley income and generic utility text. When only the settlement has a shortage, describe it at settlement level and identify the selected resident’s connection through membership or a recorded action.
4. In the Chronicle, group a ridge’s cell events into one selectable intervention. Feature the first divergent harvest, delivery and actual shortfall. Keep routine consumption in full history. Resolve linked events beyond the latest 14 entries via a branch-scoped lookup. Clicking a cause focuses the matching field or store.

**Exit evidence** — one bag can be followed with the HUD closed. Its source loses exactly what the carrier picks up, the store gains exactly what arrives, and the running world continues correctly after a mid-trip reload.

### 5 · Art direction and asset production — art lead, animator and renderer engineer

Keep the existing illustrated field-atlas direction. Give Alder a recognizable crossing and compact roofs by the fields. Give Dunmere a distinctive storeyard and elongated field boundaries. Keep their silhouettes recognizable in grayscale. The current [close-up](packages/renderer/evidence/screenshots/03-closeup-work.png) shows nearly identical workers standing roughly house-height, with tools and houses competing for the same silhouette. Fix the relationship among people, doors, tools and ground before adding decorative detail.

| Distance | Compose and build | Approval shot |
|---|---|---|
| Region | Continuous land masses, a north–south ridge that follows the actual site, lit and shaded slopes, a river with distinct banks, eastward wind and two settlement silhouettes. Keep the light direction fixed as overlays change. | Same camera before and after intervention. Hide labels. A reviewer identifies ridge, river, settlements and changed footprint. |
| Settlement | One farm-to-store route with a field gate, path, crossing where needed, working doorway and store entrance. Establish a standing figure as the scale unit and verify head clearance at every door. Draw shadows from ground anchors and depth-sort actors by their feet. | A worker passes behind a roof edge, reappears on the path and enters the store without sliding over a wall. Field rows, wet ground and the load remain distinguishable at actual play size. |
| Close | Anya and a second worker with distinct head, clothing and posture silhouettes. Author walk, harvest, carry and unload. Show effort through weight shift, two-hand grip, knee flexion and a slower loaded stride. | In a label-free clip the viewer can tell when the tool meets the crop, when the load changes hands, and when the carrier releases it. |

**Asset handoff.** For this slice deliver two distinct settlement landmark sets, a modular field/gate/path/store set, wet and dry field states, a ridge edge and slope treatment, two identifiable worker designs, one harvest tool and one grain load. Supply source art, anchors, scale reference, draw order and runtime bindings. Reuse an articulated skeleton when proportions permit. Assign explicit pivots to face/head, neck, torso, upper/lower limbs, hands, feet and props. Check grip, planted foot and ground shadow in each facing direction.

Before production, research harvesting, load carrying, illustrated landscape traditions, staging and motion. Review reference and key poses for anticipation, contact, transfer and recovery. Keep spatial direction consistent between shots. Wind drives crop and clothing response with delayed cloth; river surface motion follows its channel; rain activity follows local conditions. Respect pause and reduced motion, retaining static direction cues. Inspect each full encoded clip at play speed and frame-step the contacts. Record defects and approve source art, rigs, motion and integrated scene individually. Use the animator workspace’s delivery contract and stage harness if production takes place there.

### 6 · Put the world first in the HUD — interaction designer and desktop engineer

Update `StartScreen.tsx`, `GameScreen.tsx`, `ScenarioComparison.tsx`, `ResidentInspector.tsx` and `Chronicle.tsx`. Keep time controls in one corner, powers beside the map and the latest meaningful event in a single focusable cue. A dismissible inspector holds detail. Keep full history, same-day comparison, Record and bookmark reachable during play. Give a selected site a visible focus outline, a plain-language name and a cancel action.

At 1280×720, enter the valley, preview both sites with keyboard, cancel, confirm one, inspect a farm, compare histories and bookmark the outcome without scrolling the map out of view. Derive year and population copy from scenario data. Distinguish the number of simulated residents from those featured for inspection, especially in Reels vs Games. Regression-test synchronized city playback and existing recording recovery after moving controls.

## Integration, evidence and release decision

| Review build | Owners | Decision at review |
|---|---|---|
| A • visible world and trustworthy numbers | Desktop, sim, QA | Capture both packaged worlds and a same-day comparison. Approve only after a no-action run gives zero differences and a changed run agrees with the headless simulation. |
| B • one illustrated delivery | Art, gameplay, renderer | Integrate the field, route, worker and store into the actual valley. Review the ledger trace, label-free normal-speed clip and all three zoom shots together. Resolve clipping, scale and movement before multiplying assets. |
| C • playable choices and replay | Game design, product, UX | Try both sites and no action from the same checkpoint. Confirm distinct player goals and legible consequences. Run the five-player test before committing to more powers or city art. |
| D • crisis and rescue | Game design, sim, QA | Use a verified crisis checkpoint. Compare untreated, early rain and late rain outcomes on the same day. Review actual stock and delivery timing. A failed rescue is a valid branch. |

Run the existing suites from the repository root after implementing each affected package:

```powershell
npm --prefix packages/sim test
npm --prefix packages/renderer test
npm --prefix packages/renderer run evidence
npm run desktop:verify
npm run desktop:package
npm run desktop:test:e2e
```

Capture the default packaged valley on the target laptop with recording disabled and enabled. Log resolution, scale, frame time, dropped recording frames and encoded duration. Compare with the existing [integration report](artifacts/verification/INTEGRATION_REPORT.md). Advance simulation time aggressively, while measuring recorder duration against five minutes of real wall time. Track the 50,000-resident performance target separately from approval of this opening.

**Formative player test.** Recruit five people unfamiliar with the build. Give each ten minutes and the instruction “Explore the valley and see what you can change.” Observe silently through their first choice. Record time to recognize field/worker/store, what the player predicted, whether they noticed a local change, first use of comparison, and whether they replayed before prompting. Afterwards ask “Who was affected?” and “What did you see that tells you that?” Proposed gate: four of five can locate the journey and explain one intervention using correct same-day evidence. Count unprompted retries separately. If players read the numbers but miss the affected field, revise staging and overlays. If they see the change but have no reason to try again, revise the choice and stakes.

**First assignment.** Desktop and QA extend the verified paint fix to hardware-accelerated resize and camera checks. Simulation owns the paired-world test. Art owns a single settlement composition at actual play scale. Review those three outputs together before estimating the rest of the milestone.

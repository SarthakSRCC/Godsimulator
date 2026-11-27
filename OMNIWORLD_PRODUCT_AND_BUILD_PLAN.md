# OmniWorld

## Product specification and delivery checklists

**Status.** A playable Windows integration exists. The checklists below describe the full product. Section 1 sets the proposed next playable milestone and its acceptance criteria. The [integration report](artifacts/verification/INTEGRATION_REPORT.md) records the last measured build.

## 1. The finished experience

OmniWorld is a single-player 2D/2.5D god simulator and recording studio. A player can watch an autonomous world, intervene, see who experienced the consequences, and return to a historical moment to try a different decision. A creator can leave the simulation running overnight and return to footage indexed by what actually happened.

**The first five minutes.** A first-time player chooses **Play Living Valley** and sees a farmer, a field and the store that feeds Dunmere. **Follow the harvest** focuses the worker and starts time. One optional prompt asks “What happens to this field if you raise the land upwind?” The player previews a ridge, applies it and watches both histories advance. Selecting the field shows rain, grain delivered and food in store on the same day in both valleys. From there the player can try rain, return to the fork, or keep watching. Every prompt can be skipped. A returning player can continue their saved world directly.

**The creator entry.** **Compare two cities** opens Reels vs Games from its common checkpoint. Start the comparison with Play. Selecting a difference in leisure time opens the contributing households and their recorded hours. Run & Record is available when the creator wants footage. A bookmark taken while the simulation is paused must open the corresponding moment in the exported film.

### Next playable release decision

Prioritize a player who wants to try one change and discover who feels it. The promise is “I moved this ridge, saw what happened to this farm, and could try again.” Ship one complete valley decision before expanding the scenario catalog. Keep the existing paired-city entry available throughout. The [gameplay plan](OMNIWORLD_GAMEPLAY_PLAN.md) describes the farm work, world generation and later settlement systems.

| Order | What breaks the experience today | Required product change | Acceptance on the packaged Windows build |
| --- | --- | --- | --- |
| P0 · Visible world | The saved valley capture shows overlapping initials over a nearly white field. Selecting rainfall changes the legend, but the desktop projection supplies the same east-side moisture to every cell. | Open with recognizable terrain and a field to inspect. Keep time, the selected power and its footprint in view. Clicking a crowded location opens a short list of occupants. | At 1280×720, select the same field by pointer and keyboard, switch terrain/rainfall, resize and resume. The field stays identifiable, the legend includes units, and two cells with different measured rain render distinguishably. |
| P0 · Trustworthy experiment | Raise ridge can load an older save. The comparison shows that save’s harvest alongside today’s harvest. A seasonal change can look like an intervention effect. | Preview at the current day. **Raise here** creates two histories at that day. Show “Original”, “With ridge”, day, units and signed difference. Reloading a different day is an explicit action. | Save on day 0, play to day 20, raise a ridge, advance 30 days. Compare both at day 50 against independent engine replays. Canceling a preview changes neither world. |
| P0 · Return safely | Worlds disposes the adapter. The valley save lives in the worker and disappears on re-entry. | Persist the fork and current run. Show **Continue Living Valley · Day N** after restart. Surface save failures where the player can retry before leaving. | Quit after seeing a harvest, relaunch offline, resume the same branch and day, then revisit the fork. An interrupted write leaves a previously completed save loadable. |
| P1 · A reason to intervene again | The ridge button disables after one use. The valley inspector gives residents the same generic explanation. | Show a named worker bringing grain to a specific store. Let the player try local rain after the ridge and inspect the next harvest. Explain observed causes with dated events and quantities. | Trace one delivery from farm to store, identify who received it and compare stocks after a rescue with an untreated run. A failed rescue reports the actual result. |
| P1 · Honest city comparison | The start card promises 2 × 1,000 residents. City counts come from households, and the worker projects four representatives per side. The inspector presents a treatment description as an individual reason. | Name the unit everywhere. Show modeled households, selectable representatives and hours per household for the selected period. Label the treatment separately from the household’s observed time use. | Start and in-world counts reconcile with the same seed. For either city, sum household hours for the displayed period and reproduce the total and the mean before display rounding. |

**Usability release check.** Give five first-time players a fresh install and the task “Change the valley and show me what happened to one farm.” Give no control instructions. Target four of five independently completing the task within five minutes and correctly identifying the original, the changed farm and a same-day difference. Then ask them to quit, return and try another choice. Record time to first action, wrong turns, mistaken conclusions and recovery failures. Report the counts and individual failures. These are proposed targets awaiting playtests.

### Engineering delivery sequence

1. **Get a trustworthy frame on screen.** Instrument mount, canvas CSS/backing sizes, draw completion and first composited window frame in `apps/desktop/src/renderer/components/MapCanvas.tsx` and `packages/renderer/src/renderer.ts`. Capture the production window at startup and after resize for each scenario. Compare with the standalone fixture to isolate the blank-field defect before selecting a fix. Move terrain construction out of the React component. Extend `WorldSnapshot` in `apps/desktop/src/shared/contracts.ts` with world bounds, sampled terrain cells, farms and store locations derived in `simulation.worker.ts`. Give each measured overlay its own value, unit and sample tick. Render unsupported layers as unavailable. Use one camera transform for drawing, projecting selection markers and inverse pointer hit-testing in each viewport. Verify at 100% and 150% Windows scaling. Keep a keyboard-accessible list of locations and occupants and restore focus when the inspector closes.
2. **Make intervention timing deterministic.** Replace the worker’s frozen `baselineMetrics` with two independent worlds. On a confirmed intervention, serialize the current world once, load the control from it, fork the treatment, and apply the command at the current tick. The engine mutates world state, so neither branch may share mutable entities. Extend `WorkerCommand` with a request ID, expected branch/tick and ridge parameters in engine units. Pause on preview, resume the prior transport mode on cancel, reject stale confirmations, and return the prior result for a duplicate request. Advance both worlds by the same integer count in `advance`; publish once after both reach the target tick. In `ScenarioComparison.tsx` display the raw control and treatment values rounded only for presentation. Test step, 4× playback, duplicate apply, stale preview and fork after a prior save.
3. **Make the fork survive closing the app.** Keep simulation serialization in the worker and filesystem access in Electron main. Add narrowly typed `saveSession`, `listSessions` and `loadSession` calls through `OmniHostApi` and preload. A version-1 valley envelope carries scenario, session ID, active branch, checkpoint tick, original fork payload, current control and treatment payloads, and applied command IDs. For a pre-fork world store one active payload. Use the engine’s existing save/load format inside the envelope. Recognize existing standalone valley saves as single-world imports. Write a new generation under Electron userData, flush and close it, then publish it by rename in the same directory. Serialize writes per session and retain the previous complete generation. Validate version, branch identity and equal paired ticks before replacing the live world. Autosave after interventions, periodically during play and on orderly exit. Wait for acknowledgement before disposing the adapter. Test quit/reopen, a truncated latest generation, an unsupported version and a failed write followed by retry.
4. **Make a farm legible at play speed.** In `packages/sim/src/world.ts`, persist worker assignment, source/destination IDs, route progress and carried quantity. Debit the source once at pickup and credit the destination once at arrival. Count in-transit grain in the ledger. Record pickup and delivery event IDs with the same shipment ID. Derive the actor’s position, facing and load from this state in the worker snapshot. Interpolate between published poses in the renderer. Implement local rain as a bounded command with target cells, duration and moisture input persisted in the branch history. Verify that untouched cells receive no direct input and that replaying from mid-delivery conserves grain and reproduces the receipt. `ResidentInspector.tsx` should link to the actual receipt. When the model supplies no reason, show the observed activity alone.
5. **Give each city number a denominator.** Replace the literals in `StartScreen.tsx` with scenario metadata derived from the same preset and initialization as the worker. In `city()` separate household count and inspectable count. Extend metric snapshots with aggregation and period bounds. Resolve a metric selection to household contributions for that period, including households outside the four map representatives. Keep full precision through aggregation. Test namespaced IDs by opening the same named household on opposite sides and following a contribution back to the correct city.
6. **Qualify recording separately.** The integration run captured 35.828 seconds of wall time but exported 10.6 seconds of film. The timing defect is covered by a fast adversarial test that delays capture, then verifies encoded duration and bookmark mapping against wall time. On the integration laptop, record five minutes through play, pause, bookmark and resume. Gates are duration within one output-frame interval of wall time, bookmark within one output-frame interval of its mapped scene, and no capture gap longer than one second in the reference run. Decode the master and highlight and inspect the bookmarked scene. Long burn-ins are optional diagnostics and do not gate ordinary development or simulation correctness.

**Build order and evidence.** Desktop and renderer own the visible-map gate first. Simulation and desktop own paired advancement and durable saves next. Bring the first-time-player cohort in as soon as a real delivery and a rescue can be played end to end. Creator engineering can qualify recording independently. A release review needs the packaged screenshots, replay comparisons, restart test, decoded clip and observed playtest results alongside the existing automated checks.

**The long game.** Start a coastal settlement, follow a household that gathers pigment, and bookmark its workshop. Generations later, the workshop site might host a dye factory, a school, or an empty floodplain. If a descendant becomes a beauty creator and sells locally made cosmetics, the player can trace an order from viewer to retailer to supplier. A family tree can end. A technology can disappear. The chronicle must tell the history that occurred.

### Required player workflows

- [ ] **Create:** Generate an island or continent from a seed, import a supported elevation map or RGB map, or launch a scenario. Preview terrain, start era, population, access to resources, and recording requirements.
- [ ] **Observe:** Pan and zoom from continental geography to settlements and named residents. Inspect terrain, rainfall, crops, species, borders, trade, prices, ownership, culture, power, and media adoption through selectable overlays.
- [ ] **Intervene:** Raise a ridge, seed a species, change a regional rule, grant technology, alter gravity/lifespan/mutation, create a trait combination, pin an immortal, or schedule a disaster playlist. Record each intervention with region, tick, old value, and new value.
- [ ] **Investigate:** Select a change on a graph, open the contributing events, locate participants on the map, inspect their history, and jump to associated footage.
- [ ] **Fork:** Open a historical save, branch the world, change one condition and compare equivalent years. Keep the original session and its footage available.
- [ ] **Create a video:** Record the clean camera, leave direction on automatic or take control, review highlights, export editable materials, and return to a timestamped save for a pickup shot.
- [ ] **Share:** Export a scenario with its seed, starting snapshot, rules, content-pack versions and optional checkpoints. Import it on a clean installation.

## 2. The simulation contract

Use households and institutions as the main level of social detail. Residents carry finite time, needs, skills, relationships, assets and obligations. Institutions need participants, supplies, funds and a physical or digital means of operating. All eras use these foundations. Players can start in an early, agricultural, industrial, modern, or speculative future setting. Historical era labels describe capabilities available in a region. Different regions can follow different paths.

| Domain | Early societies | Industrial and modern societies | Required observable consequence |
|---|---|---|---|
| Land, water, climate | Seasons, streams, soil, rain shadows, fire | Reservoirs, irrigation, extraction, emissions, climate pressure | A ridge alters downwind rainfall and harvests |
| Food and ecology | Gathering, hunting, predators, prey, domestication | Farms, fisheries, processing, freight, conservation | Predator loss propagates through grazing and food inventories |
| Shelter and infrastructure | Camps, paths, boats, wells, workshops | Ports, rail, housing, factories, grids, communications | A disrupted route changes delivery times and local stocks |
| Households and care | Kinship, child care, aging, inheritance, migration | Rent, wages, partnerships, care obligations, mobility | A displaced family can be followed across settlements |
| Work, trade and finance | Seasonal work, crafts, barter, storage | Firms, wages, deposits, credit, stocks, dividends, bankruptcy | An investor's purchase of newly issued shares can finance capacity |
| Governance and conflict | Councils, alliances, customs, territorial disputes | Public budgets, elections, laws, diplomacy, conflict and recovery | A tax or ration policy redistributes measurable resources |
| Health and education | Healers, apprenticeships, illness, oral learning | Hospitals, schools, research, public health, qualifications | Services require staff and supplies and reach identifiable residents |
| Belief and civic life | Rituals, shrines, storytelling, shared memory | Congregations, movements, media, festivals, secular associations | A community can split or spread through traceable participation |
| Technology and energy | Tools, cultivation, metallurgy, writing | Steam, electrification, computing, atomic and orbital capabilities | Resource access, expertise and infrastructure constrain adoption |
| Culture and leisure | Games, music, dance, craft, adornment | Sport, fashion, entertainment, streaming, creator work, gaming | Audiences spend finite time and creators can earn or lose income |

### People, institutions and time

- [ ] Give each resident a stable ID, household, location, age, skills, relationships and current activity. Maintain birth, death, migration, career and affiliation records for named people.
- [ ] Score feasible actions using needs, personality, costs, access and expected reward. Choose only among feasible actions. Persist enough inputs to answer “Why did this person choose that activity?” for an inspected resident.
- [ ] Model employment, teaching, care, governance and belief through participation. A new building provides service only while it has staff, supplies and access.
- [ ] Model inheritance and mutation in simulation traits, including a compact genetics representation and bounded memory of significant experiences. Keep learned skills, beliefs and cultural membership individually traceable.
- [ ] Make discoveries depend on existing knowledge, resources and contact. Include regional diffusion, loss and rediscovery. Implement future-era energy, urban development, orbital infrastructure and disaster effects as game abstractions.
- [ ] Give shortages several possible responses including substitution, imports, migration and policy change. Keep individual outcomes grounded in availability and incentives.
- [ ] Separate simulation ticks, calendar years, wall time and recorded frame time. Pause and fast-forward must have explicit, visible effects on each clock.
- [ ] Aggregate routine activity for long runs. Preserve pinned people, institutional accounts, inventories, family records and event identities across transitions. Changing the player's zoom must preserve the simulation outcome.

## 3. The modern experiment catalog

Use fictional platforms inside the world. Reels and beauty YouTube describe the real-world formats being modeled. No live account, social-media scraping or real-money trading is required to play.

| System | Mechanics to implement | Evidence to show on screen |
|---|---|---|
| Short-form feeds | Creation costs time. Rank available posts by interests, engagement and recency. Support a chronological comparison rule. Residents can skip, return, follow or share. | Exposure, watch time, audience concentration, creators followed and displaced activities |
| Beauty channels | Tutorials, reviews, tagged products, sponsorships, commission, reputation, stock and fulfillment | Link a viewed tutorial to a purchase, retailer revenue, commission and supplier order |
| Video games | Solo and group sessions, friendships, teams, studios, paid titles and player-created content | A studio budget, release, player adoption, recurring groups and changes in leisure time |
| Investing | Household savings, primary share issuance, secondary trading, dividends, valuation and insolvency | Distinguish cash reaching the firm from cash moving between investors. Show ownership and realized losses |
| Wider culture | Music, fashion, sport, news and streaming share venues, creators, audiences and budgets. Schools, transport and connectivity affect participation. | A player can trace who participated, who paid and which resources limited growth |

### Scenario library and comparison controls

- [ ] Ship the mountain and famine experiment, asymmetric resources, chosen immortal, Earth-map time-lapse, and disaster gauntlet.
- [ ] Ship Reels versus games, ranked versus chronological feeds, beauty creator versus local supply capacity, and stock exchange versus household savings.
- [ ] Clone both sides from a common checkpoint by default. Show every differing rule at launch. Offer isolated branches for controlled experiments and connected regions for trade, migration and cultural spillover.
- [ ] Use paired seeds and the same external shock schedule for controlled comparisons. Allow reruns across several seeds and display absolute outcomes, per-capita measures and spread across runs.
- [ ] Display changes in income distribution, household time use, employment, prices and participation. Let the player follow specific people behind the averages. Outcomes describe this simulation and its assumptions.
- [ ] Support combinations through versioned JSON packs containing prerequisites, regional rules, schedules and metrics. Validate on import and show actionable errors for unknown rules or unavailable content.

## 4. Game AI, director AI and creator controls

| Component | Decision it owns | Inputs and limits |
|---|---|---|
| Citizen utility AI | Work, buy, gather, learn, care, socialize, create and play | Local opportunities, finite time, needs and traits. Seeded decisions run locally |
| Institutional simulation | Hire, produce, procure, distribute, legislate and expand | Inventories, budgets, membership, rules, votes and infrastructure |
| Chronicle | Detect and connect changes in the world | Engine events, stable IDs, before/after values and recorded causal relationships |
| Offline camera director | Select shots, hold focus and bookmark highlights | Event priority, visibility, current shot, subject history and recording time |
| Optional Gemini director | Choose among available subjects, inspect a frame and draft documentary prose | Read-only world telemetry plus restricted camera, bookmark and export tools |

### Event-to-film workflow

1. A world action commits at a tick. The engine emits an event ID, affected people and institutions, location, measured change and available contributing event IDs.
2. The recorder establishes the mapping from presented world state to encoded frame and timestamp. A world event can exist even if it happened off-camera or while recording was off.
3. A local scorer groups related events, suppresses duplicates and prioritizes meaningful changes. Start with a configurable drama threshold of 75, cooldowns and a five-minute quiet heartbeat.
4. The director picks a subject and shot, reads a small preview when useful, and bookmarks the event. Hold a shot through a meaningful action. Let the player take over and explicitly return control.
5. Save the event-time checkpoint or a deterministic replay reference immediately. If a director notices a story late, recover earlier footage when it exists. Offer replay capture for events outside the recorded view and identify those shots in the manifest.
6. Draft chapters and narration from linked events. If the cause is unknown, describe the observed change. Keep the actual seed, branch, event and frame references in the edit package.

### Creator effort and outputs

| Video format | Creator sets up | OmniWorld handles | Creator finishes |
|---|---|---|---|
| Civilization time-lapse | Map, speed, camera and duration | Frames, border changes, time labels and export | Review and publish |
| A/B experiment | Preset, two interventions, metrics and years | Synchronized cameras, comparison shots, charts and bookmarks | Pick the strongest sequences and conclusion |
| Biography | Pin a person or family | Follow camera, career and relationship events, timeline and saves | Select scenes and record voiceover |
| Documentary or disaster series | World, premise and optional disaster schedule | Continuous capture, event index, highlights, chapters, script and wiki | Edit pacing, record narration and publish |

- [ ] Provide **Run & Record**, pause, stop, recording health, remaining storage, camera lock, manual bookmark and automatic direction controls. Preview estimated disk use before a long recording.
- [ ] Support world overview, location, follow-person, orbit-event and synchronized comparison shots. Provide clean capture without the editor panels.
- [ ] Default to 1080p60 continuous recording in 60-second MKV segments with two-second keyframes. Offer separate time-lapse capture. Verify the available encoder and show the achieved settings.
- [ ] Export a seekable MP4 master, individual playable highlight clips, GIF/video time-lapse, chapter text, narrator Markdown, world wiki, linked saves and a machine-readable manifest. Include session ID, branch, seed, event IDs, presentation timestamps and clip paths.
- [ ] Local simulation, recording and rule-based direction work offline. Set the optional cloud director's initial budget to USD 1.50 per ten-hour run. Track usage, stop cloud calls at the cap and continue locally. Verify supported models and billing before enabling paid runs.
- [ ] Publishing and voice recording remain creator steps for this release. Show the folder containing all export files.

## 5. Architecture and interfaces

- [ ] **Desktop shell.** Use Electron and TypeScript. Serve a cross-origin-isolated local app, restrict renderer privileges, and supervise the simulation, renderer, encoder and director. Open projects and recordings through narrowly scoped host interfaces.
- [ ] **Simulation.** Use fixed ticks, seeded random streams, stable entity handles, typed-array component storage, a spatial index and persistent workers. Start with a 100,000-slot capacity and benchmark 50,000 active agents. Use deterministic ordering for shared interactions and settle transactions once.
- [ ] **Rendering.** Render instanced terrain, settlements and sprites in an OffscreenCanvas worker. Implement WebGPU and WebGL2 paths, detail tiers, camera interpolation and safe buffer publication with reader ownership. Keep GPU effects and camera changes outside gameplay randomness.
- [ ] **History and saves.** Use SQLite WAL with a single writer for sessions, events, relations, camera shots, segments, bookmarks and snapshot references. Version binary checkpoints. Include clocks, pending commands, random streams, stable IDs and content-pack versions. Write atomically and verify before replacing a good checkpoint.
- [ ] **Recording.** Use a dedicated encoder process or WebCodecs path feeding the segment writer. Bound queues, track presentation timestamps and surface dropped frames or gaps. Rescan and probe files on recovery. Budget space for the recording, master and temporary exports separately.
- [ ] **Director sidecar.** Expose localhost MCP tools named `get_world_telemetry`, `capture_game_frame`, `control_camera`, `log_historical_event` and `export_video_manifest`. Scope requests to the session, validate event references, authenticate the local client and record manual overrides. Inspect actual model capabilities at startup.
- [ ] **Export.** Remux compatible segments without re-encoding the master. Probe keyframes for clips, re-encode boundary frames where necessary, and fall back to an exact full-clip encode if the streams cannot be joined safely. Derive chapters from actual frame mappings and deduplicate near-identical anchors.
- [ ] **Sharing.** Package a portable scenario manifest and referenced assets. Support local import/export at launch. Gate Steam Workshop distribution on actual app access and a clean install/subscribe test.

| Interface | Required fields or behavior |
|---|---|
| World command | Tick, branch, stable command ID, actor, region or entity, type and validated parameters |
| Historical event | Stable ID, tick, location, subjects, observed changes, contributing references and provenance |
| Scenario pack | Format version, seed or checkpoint, required packs, initial conditions, interventions, metrics and duration |
| Replay checkpoint | Engine/save versions, world state, pending inputs, random-stream states, content hashes and integrity check |
| Capture index | Session, segment, frame presentation timestamp, presented simulation tick, camera and capture status |
| Export manifest | Source session and branch, verified files, clip ranges, chapter anchors, evidence IDs and takeover/replay markers |

## 6. Build sequence and milestone gates

Advance when the listed demonstration works through the player-facing entry point. Keep a runnable build at every gate. Work on qualified art and recording prototypes alongside simulation development where they have independent inputs.

### M0 — Foundations and feasibility

- [ ] Establish repository, repeatable development launch, build, headless run, Windows packaging smoke test and one reference-machine profile.
- [ ] Build three small feasibility checks: shared-state rendering under load, deterministic worker replay, and a 1080p60 capture with recovery after encoder termination.
- [ ] Define save, event and manifest versions and create one tiny deterministic reference world.
- [ ] **Gate:** Publish measured frame times, memory, encoded throughput, available storage and repeat-run state hashes. Record unresolved constraints before committing a release schedule.

### M1 — Living valley

- [ ] Generate elevation, drainage, climate, biomes, soil and vegetation. Implement brush tools, a climate overlay, farmers, two settlements and food reserves.
- [ ] Build a world inspector, simple chronicle, seed selection, save/load and fork controls.
- [ ] Produce a visually reviewed valley and a representative household at close range.
- [ ] **Gate:** Raise a ridge in one fork, inspect changes in rain, harvest and stored food, and replay both outcomes from the common save.

### M2 — People and living history

- [ ] Deliver households, labor, care, births, aging, migration, property, production, transport, predation, markets and settlement formation.
- [ ] Add utility decisions, institutions, taxes, belief, disputes, diplomacy, technology diffusion and regional change across eras.
- [ ] Implement household and site biographies, comparison charts, event links, overview and individual follow modes.
- [ ] Add the map importer, trait splicer, regional laws, era starts, immortal scenario and extreme-speed modes.
- [ ] **Gate:** Run a 1,000-year headless soak. Trace a migration, cultural change and technology transfer. Verify conservation of goods and population accounting at macro/micro transitions. Inspect streets and buildings for visible historical continuity.

### M3 — Modern society and controlled experiments

- [ ] Implement time budgets, power and network availability, online participation, platform discovery, game sessions, studio production, cosmetics supply, advertising and commissions.
- [ ] Implement cash accounts, issuance, share ownership, trading, dividends and company failure. Use ledger entries for all transfers.
- [ ] Deliver paired-city setup, synchronized time and overlays, cross-seed comparison and human-readable rule differences.
- [ ] **Gate:** Complete all four modern presets. Reconcile a beauty purchase and an investor transaction. Identify a resident's displaced activity after taking up a new hobby. Equal treatments must reproduce equal results.

### M4 — Creator studio

- [ ] Integrate continuous segmented capture, camera controls, director, event-time replay references, bookmarks and footage browser.
- [ ] Ship the export package, optional cloud adapter, offline fallback, spend reporting and clean termination/recovery.
- [ ] **Gate:** Run five recorded minutes while the simulation advances at extreme speed through representative day, season and year boundaries. Inject encoder and director failures in separate tests. Recover finalized segments, report partial footage, open every export, keep encoded duration within one frame of wall time, and match a clip to its source and save within one frame.

### M5 — Content, usability and release

- [ ] Ship the full scenario library, local pack sharing, first-run guidance, keyboard navigation, readable overlays, scalable text, accessible chart labels and reduced camera motion.
- [ ] Verify visually distinct settlements and landmarks, legible close-up action, camera pacing, environment audio and intelligible time-lapse overlays.
- [ ] Package a versioned Windows installer and verify install, update, launch offline, open an old supported save, record, export and uninstall on a clean machine.
- [ ] **Gate:** First-time players can explain one historical change, locate a person affected, fork that moment, and export the relevant scene without coaching. Record failures and retest after fixes.

## 7. Art, motion and documentary review

- [ ] Research the story context, visual traditions, settlement forms, clothing, tools, cinematic staging and motion before final production. Document sources and the specific choices they inform.
- [ ] Maintain a visual bible and asset inventory by era, region, zoom tier and role. Specify each requested art, rig, animation and scene deliverable and its acceptance evidence independently.
- [ ] Prototype the orbit-to-street transition, boundary between terrain and architecture, seasonal palette, local work scene, crowded market and modern comparison shot before mass-producing assets.
- [ ] Plan key poses for walking, lifting, harvesting, crafting, trading, filming and playing. Inspect face, neck, torso, hands, legs, feet, contact points, placement, pivots and transitions at normal and slow speed.
- [ ] Match environmental motion to observed events. Water level reflects supply, wind drives cloth and vegetation in the same direction, smoke follows local airflow, and machines visibly stop when power fails.
- [ ] For authored multi-scene showcases, prepare the narrative, scene list, timing, assets, visual bible, animatic and continuity before final shots. Review each scene, then assemble and inspect the full encoded film.
- [ ] Review exported footage through the whole timeline and record timestamps for defects. Separate actual art, rig, motion and scene approval. In the animator workspace use its delivery contract, stage checks and visual reviewer protocol.

## 8. Verification and release evidence

| Area | Test and pass condition |
|---|---|
| Determinism | Compare hashes for the same seed and commands across reloads, supported worker counts, camera paths and capture on/off in the same engine build |
| Conservation | Reconcile food produced/imported/consumed/lost, population births/deaths/migration, money transfers and outstanding share ownership |
| Narrative accuracy | Follow sampled and flagship chronicle claims to recorded observations. Reject missing IDs and distinguish observations from inferred explanations |
| Long-run behavior | Inspect a 1,000-year soak for invalid state, broken references or unbounded working memory. Report growing historical storage separately |
| Performance | Document CPU, GPU, RAM, drivers, resolution and test scene. Target 50,000 active agents at 60 FPS with a 12 ms combined tick/render work budget. Report p50/p95/p99 times, sustained FPS, frame misses, GC pauses and actual memory. Measure recording, fast-forward and fallback paths separately |
| Capture integrity | Probe the five-minute master, check monotonic timestamps and segment boundaries, compare all highlight endpoints within one frame, listen across audio joins and inspect the encoded video. Use fault injection for encoder recovery and slow-capture behavior |
| Resilience | Test low disk, interrupted save, app shutdown during export, encoder loss, unavailable GPU backend, offline model and exhausted spend cap. Show recovery state and retain the latest verified save and finalized segments |
| Creator usability | Time actual hands-on setup and export for each format. Report separately from unattended runtime and optional editorial work |
| Packaging | Install on a clean Windows account, open a shared scenario, run locally, record and export without developer tools |

**Release blockers:** reproducible save corruption, game-state divergence for supported deterministic replay, missing finalized recording segments, ledger imbalance, fabricated historical claims, or a flagship scenario that cannot be completed through the UI. A measured shortfall against performance or capture targets remains open until corrected or explicitly re-scoped with the owner.

**Evidence per milestone:** build identifier, reference hardware, seed and scenario version, commands or reproduction steps, benchmark results, playable save, actual exported media where applicable, visual review findings and open defects. Mark a checkbox complete only when its corresponding evidence exists.

## 9. Decisions, estimates and research basis

- Windows-first, local-first, with fictional platforms and a cloud-optional director. The game runs offline and never needs a model call to decide an ordinary citizen's action.
- “All aspects” means coverage of the world domains above with observable consequences, plus a scenario-pack interface for expansion. The release catalog and milestone gates define what ships.
- Estimate staffing, schedule and storage on measured builds. The first planning checkpoint is M0. Re-estimate art production and modern-system scope after M1 and M3. The brief's shared-memory estimate, inference costs, model-version claims and export timing are hypotheses to verify.
- Ground modern game mechanics in documented platform and market behavior. Outcomes generated by the game are fictional. Source examples include [Meta on recommendation signals](https://about.fb.com/news/2023/06/how-ai-ranks-content-on-facebook-and-instagram/), [YouTube on shopping creators](https://blog.youtube/creator-and-artist-stories/shopping-creators-on-the-rise/), [Steam Workshop on player-created content](https://steamcommunity.com/workshop/) and [Investor.gov on share ownership and issuance](https://www.investor.gov/introduction-investing/investing-basics/investment-products/stocks).

# OmniWorld

## Product specification and delivery checklists

**Status:** Product and engineering plan. The workspace started with Git metadata only. Unchecked boxes are work to deliver. Windows desktop is the first release target. The earlier 16-week outline predates the modern society expansion and is not a release commitment.

## 1. The finished experience

OmniWorld is a single-player 2D/2.5D god simulator and recording studio. A player can watch an autonomous world, intervene, see who experienced the consequences, and return to a historical moment to try a different decision. A creator can leave the simulation running overnight and return to footage indexed by what actually happened.

**The first five minutes.** Open *Two Cities*. Choose *Reels versus Video Games*. A preview shows the two cities’ identical populations, starting wealth, geography, institutions, and available hours of leisure. Pick a duration and press **Run & Record**. Both maps start at the same instant. Click a resident to see today's choices and yesterday's income. Click a divergence on the timeline to see which people, shops, or studios contributed. Stop recording early and open a playable clip from that session.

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
- [ ] **Gate:** Complete a ten-hour unattended session. Kill and restart the encoder and director in separate tests. Recover finalized segments, report partial footage, open every export, and match a clip to its source and save within one frame.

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
| Capture integrity | Probe the ten-hour master, check monotonic timestamps and segment boundaries, compare all highlight endpoints within one frame, listen across audio joins and inspect the encoded video |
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

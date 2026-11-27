import { CitizensPanel, PowersPanel } from "./CitizensPanel";
import {
  castPower,
  type Power,
} from "../../../../../packages/sim/src/realm-powers";
import { LiveGovernors } from "./LiveGovernors";
import { providers, type Provider } from "../../shared/council";
import { useEffect, useReducer, useRef, useState } from "react";
import {
  ArrowLeft,
  Crown,
  Flag,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sprout,
  Sun,
} from "lucide-react";
import {
  columns,
  foundEmpires,
  intervene,
  seasons,
  seats,
  stepEmpires,
  type EmpireWorld,
  type Entry,
} from "../../../../../packages/sim/src/empires";
import { Button } from "./Button";
import { ExperimentEditor } from "./ExperimentEditor";
import {
  defaultRules,
  type ExperimentRules,
} from "../../../../../packages/sim/src/experiment-rules";
import { EmpireMap } from "./EmpireMap";

type Run = {
  world: EmpireWorld;
  control: EmpireWorld;
  swap: boolean;
  title: string;
};
type Action =
  | {
      type: "cast";
      power: Power;
      site: number;
      source: 0 | 1 | null;
      citizen?: number;
    }
  | { type: "commit"; base: EmpireWorld; next: Run }
  | { type: "order"; id: 0 | 1; policy: number; reason?: string }
  | { type: "advance"; steps: number }
  | {
      type: "reset";
      seed: number;
      swap: boolean;
      rules: ExperimentRules;
      title: string;
    }
  | { type: "frontier" | "drought" };
function start(
  seed: number,
  swap = false,
  rules = defaultRules(),
  title = "Twin Crowns",
): Run {
  const world = foundEmpires(seed, swap, rules);
  return { world, control: world, swap, title };
}
function update(run: Run, action: Action): Run {
  if (action.type === "cast")
    return {
      ...run,
      world: castPower(
        run.world,
        action.power,
        action.site,
        action.source,
        action.citizen,
      ),
    };
  if (action.type === "commit")
    return run.world === action.base ? action.next : run;
  if (action.type === "order") {
    const world = run.world,
      realms: [(typeof world.realms)[0], (typeof world.realms)[1]] = [
        ...world.realms,
      ],
      r = realms[action.id];
    realms[action.id] = {
      ...r,
      council: { ...r.council, policy: action.policy },
    };
    const sequence = world.sequence + 1;
    const entry: Entry = {
      id: sequence,
      year: 1 + Math.floor(world.tick / 4),
      kind: "Crown",
      district: seats[action.id],
      title: world.rules.factions[action.id].name + " receives a council order",
      detail:
        "Settlement allocation set to " +
        Math.round(action.policy * 100) +
        "%." +
        (action.reason ? " " + action.reason : ""),
    };
    return {
      ...run,
      world: { ...world, realms, sequence, history: [entry, ...world.history] },
    };
  }
  if (action.type === "reset")
    return start(action.seed, action.swap, action.rules, action.title);
  if (action.type === "advance") {
    let { world, control } = run;
    for (let i = 0; i < action.steps; i++) {
      const shared = world === control;
      world = stepEmpires(world);
      control = shared ? world : stepEmpires(control);
    }
    return { ...run, world, control };
  }
  return { ...run, world: intervene(run.world, action.type) };
}
const glyphs = { Crown, Land: Flag, Climate: Sun, Contact: Sprout };
export function EmpireScreen({ onBack }: { onBack: () => void }) {
  const [run, dispatch] = useReducer(update, 8041, start);
  const { world, control, swap: swapped, title } = run;
  const current = useRef(run);
  current.current = run;
  const decisions = useRef(
    new WeakMap<
      EmpireWorld,
      Map<number, { allocation: number; reason: string }>
    >(),
  );
  const busy = useRef(false),
    epoch = useRef(0);
  const [liveStatus, setLiveStatus] = useState("");
  useEffect(
    () => () => {
      epoch.current++;
    },
    [],
  );
  const [playing, setPlaying] = useState(false),
    [speed, setSpeed] = useState(1),
    [borders, setBorders] = useState(true);
  const [followed, follow] = useState<number | null>(null);
  const [selected, select] = useState<number>(seats[0]),
    [filter, setFilter] = useState<Entry["kind"] | "All">("All");
  const [targetTick, setTargetTick] = useState<number>();
  const [targetYear, setTargetYear] = useState(100);
  function cancelPending() {
    epoch.current++;
    busy.current = false;
    setLiveStatus("");
  }
  async function advance(steps: number) {
    if (busy.current) return;
    let work = current.current;
    if (
      !work.world.rules.factions.some((f) =>
        providers.includes(f.governor as Provider),
      )
    ) {
      dispatch({ type: "advance", steps });
      return;
    }
    busy.current = true;
    const token = epoch.current;
    try {
      while (steps > 0 && token === epoch.current) {
        const base = work.world;
        if (base.tick % 8 === 0) {
          const api = window.omniHost?.council;
          if (!api) throw Error("Live governors require the Windows app.");
          setLiveStatus(
            "Waiting for the live council at season " + base.tick + "…",
          );
          for (const id of [0, 1] as const) {
            const f = base.rules.factions[id],
              provider = f.governor as Provider,
              r = base.realms[id],
              other = base.realms[id === 0 ? 1 : 0];
            if (token !== epoch.current) return;
            if (!providers.includes(provider) || !r.people) continue;
            const turn =
              decisions.current.get(base) ??
              new Map<number, { allocation: number; reason: string }>();
            decisions.current.set(base, turn);
            const decision =
              turn.get(id) ??
              (await api.decide(provider, {
                realm: f.name,
                tick: base.tick,
                population: r.people,
                food: r.food,
                land: base.districts.filter((d) => d.owner === id).length,
                otherPopulation: other.people,
                otherFood: other.food,
                open: base.open,
                policy: r.council.policy,
              }));
            if (token !== epoch.current) return;
            turn.set(id, decision);
            work = update(work, {
              type: "order",
              id,
              policy: decision.allocation,
              reason: provider + " · " + decision.reason,
            });
          }
        }
        if (
          current.current.world !== base &&
          current.current.world.tick === base.tick
        ) {
          setLiveStatus(
            "The realm changed during its council turn. Resume to request a fresh decision.",
          );
          setPlaying(false);
          setTargetTick(undefined);
          return;
        }
        const n = Math.min(steps, 8 - (base.tick % 8));
        work = update(work, { type: "advance", steps: n });
        dispatch({ type: "commit", base, next: work });
        steps -= n;
      }
      if (token === epoch.current) setLiveStatus("");
    } catch (err) {
      if (token === epoch.current) {
        setPlaying(false);
        setTargetTick(undefined);
        setLiveStatus(String(err instanceof Error ? err.message : err));
      }
    } finally {
      if (token === epoch.current) busy.current = false;
    }
  }
  useEffect(() => {
    if (targetTick === undefined) return;
    if (world.tick >= targetTick) {
      setTargetTick(undefined);
      return;
    }
    const timer = window.setTimeout(
      () => void advance(Math.min(32, targetTick - world.tick)),
      20,
    );
    return () => window.clearTimeout(timer);
  }, [targetTick, world.tick]);
  const advancing = targetTick !== undefined;
  const [limit, setLimit] = useState(8);
  const [eventId, setEventId] = useState<number>();

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => void advance(1), 800 / speed);
    return () => window.clearInterval(timer);
  }, [playing, speed]);
  function reset(
    seed: number,
    swap: boolean,
    rules = world.rules,
    label = title,
  ) {
    setPlaying(false);
    setTargetTick(undefined);
    cancelPending();
    follow(null);
    select(seats[0]);
    setEventId(undefined);
    setLimit(8);
    setFilter("All");
    dispatch({ type: "reset", seed, swap, rules, title: label });
  }
  const citizen = world.lives.living.find((p) => p.id === followed);
  const activeSite =
    citizen?.site ??
    (followed === null
      ? selected
      : (world.lives.deaths
          .slice()
          .reverse()
          .find((batch) => batch.some((d) => d.citizen.id === followed))
          ?.find((d) => d.citizen.id === followed)?.citizen.site ?? selected));
  const district = world.districts[activeSite]!;
  const history = world.history.filter(
    (e) => filter === "All" || e.kind === filter,
  );
  const districtName =
    String.fromCharCode(65 + Math.floor(activeSite / columns)) +
    ((activeSite % columns) + 1);
  return (
    <main className="game-screen empire-screen">
      <header className="command-rail">
        <Button
          emphasis="ghost"
          icon={<ArrowLeft size={17} />}
          onClick={onBack}
        >
          Worlds
        </Button>
        <div className="world-title">
          <p className="eyebrow">Civilization experiment · seed {world.seed}</p>
          <h1>Twin Crowns</h1>
        </div>
        <div className="clock-display">
          <small>Year</small>
          <strong>{1 + Math.floor(world.tick / 4)}</strong>
          <span>{seasons[world.tick % 4]}</span>
        </div>
        <div className="transport-controls">
          <Button
            emphasis="solid"
            intent={playing || advancing ? "copper" : "primary"}
            icon={
              playing || advancing ? <Pause size={16} /> : <Play size={16} />
            }
            onClick={() => {
              setTargetTick(undefined);
              cancelPending();
              setPlaying(!advancing && !playing);
            }}
          >
            {playing || advancing ? "Pause" : "Play"}
          </Button>
          <Button
            icon={<SkipForward size={16} />}
            onClick={() => {
              setPlaying(false);
              setTargetTick(undefined);
              void advance(1);
            }}
          >
            Step
          </Button>
          <Button
            onClick={() => {
              setPlaying(false);
              setTargetTick(undefined);
              void advance(40);
            }}
          >
            Advance 10 years
          </Button>
          <label className="speed-control">
            Speed{" "}
            <select
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
            >
              {[1, 2, 4, 8].map((s) => (
                <option value={s} key={s}>
                  {s}×
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>
      <div className="game-layout">
        <section className="world-column" aria-label="Empire atlas">
          <LiveGovernors />
          {liveStatus && <p role="status">{liveStatus}</p>}
          <ExperimentEditor
            seed={world.seed}
            onRun={(seed, rules, label) => reset(seed, false, rules, label)}
          />
          {title !== "Twin Crowns" && (
            <p className="active-experiment">{title}</p>
          )}
          <div className="overlay-bar">
            <span>Atlas</span>
            {["Territory", "Landscape"].map((label, i) => (
              <button
                key={label}
                className={
                  "overlay-chip " +
                  (borders === (i === 0) ? "overlay-chip--selected" : "")
                }
                aria-pressed={borders === (i === 0)}
                onClick={() => setBorders(i === 0)}
              >
                {label}
              </button>
            ))}
            <code>{world.open ? "Open frontier" : "Closed frontier"}</code>
          </div>
          <details className="empire-clock-tools">
            <summary>Time controls</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                cancelPending();
                setPlaying(false);
                setTargetTick((targetYear - 1) * 4);
              }}
            >
              <label>
                Advance to year{" "}
                <input
                  aria-label="Advance to year"
                  required
                  type="number"
                  min={Math.floor(world.tick / 4) + 2}
                  max="2000"
                  value={targetYear}
                  onChange={(e) => setTargetYear(Number(e.target.value))}
                />
              </label>
              <button className="button" type="submit">
                Run to year
              </button>
              {targetTick !== undefined && (
                <button
                  type="button"
                  className="button"
                  onClick={() => {
                    cancelPending();
                    setTargetTick(undefined);
                  }}
                >
                  Stop advancing
                </button>
              )}
            </form>
          </details>
          <EmpireMap
            world={world}
            playing={playing}
            borders={borders}
            selected={activeSite}
            onSelect={(i) => {
              follow(null);
              select(i);
              setEventId(undefined);
            }}
          />
          <div className="map-selection">
            <strong>District {districtName}</strong>
            <span>
              {district.height <= 0
                ? "Coastal waters"
                : (district.owner === null
                    ? "Unclaimed"
                    : world.rules.factions[district.owner].name) +
                  " · soil fertility " +
                  Math.round(district.fertility * 100) +
                  "%"}
            </span>
          </div>
          <section className="chronicle">
            <header>
              <div>
                <p className="eyebrow">Island history</p>
                <h2>Royal chronicle</h2>
              </div>
              <label>
                Show{" "}
                <select
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value as typeof filter);
                    setLimit(8);
                  }}
                >
                  {["All", "Crown", "Land", "Contact", "Climate"].map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </label>
            </header>
            <ol>
              {history.slice(0, limit).map((e) => {
                const Icon = glyphs[e.kind];
                return (
                  <li key={e.id}>
                    <button
                      className={
                        "chronicle-entry " +
                        (eventId === e.id ? "chronicle-entry--selected" : "")
                      }
                      onClick={() => {
                        follow(null);
                        select(e.district);
                        setEventId(e.id);
                      }}
                    >
                      <span className="chronicle-entry__tick">Y{e.year}</span>
                      <span className="chronicle-entry__icon">
                        <Icon size={16} />
                      </span>
                      <span>
                        <strong>{e.title}</strong>
                        <small>{e.detail}</small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {!history.length && <p>No {filter.toLowerCase()} events yet.</p>}
            {history.length > limit && (
              <Button onClick={() => setLimit(limit + 12)}>
                Earlier events
              </Button>
            )}
          </section>
        </section>
        <aside className="side-column">
          <CitizensPanel
            world={world}
            site={activeSite}
            followed={followed}
            follow={(id) => {
              select(activeSite);
              follow(id);
            }}
          />
          <PowersPanel
            world={world}
            site={activeSite}
            followed={followed}
            cast={(power, site, source, citizen) =>
              dispatch({ type: "cast", power, site, source, citizen })
            }
          />
          <section className="comparison-panel">
            <header>
              <p className="eyebrow">Population and provisions</p>
              <h2>The two realms</h2>
            </header>
            {world.realms.map((r, i) => {
              const delta = r.people - control.realms[i]!.people;
              return (
                <article className="realm-ledger" key={i}>
                  <button
                    onClick={() => {
                      follow(null);
                      select(seats[i as 0 | 1]);
                    }}
                  >
                    <i style={{ background: i ? "#ae543d" : "#327366" }} />
                    {world.rules.factions[i]!.name} <small>{r.diet}</small>
                  </button>
                  <span>
                    <strong>{r.people}</strong> people · {Math.floor(r.food)}{" "}
                    food · {world.districts.filter((d) => d.owner === i).length}{" "}
                    districts
                  </span>
                  <span>
                    {r.people ? "Ruler: " + r.ruler : "Realm abandoned"}
                    {r.line.length > 1 ? " · succeeded " + r.line.at(-2) : ""}
                  </span>
                  <span>
                    {world.rules.factions[i]!.trait} ·{" "}
                    {world.rules.factions[i]!.governor} governor
                  </span>
                  {world.rules.factions[i]!.governor === "Evolving" && (
                    <small>
                      Generation {r.council.generation} · settlement allocation{" "}
                      {Math.round(r.council.policy * 100)}% · last trial score{" "}
                      {r.council.generation > 1
                        ? r.council.lastScore.toFixed(2)
                        : "pending"}
                    </small>
                  )}
                  {world.expeditions && (
                    <small>
                      Expedition · {world.expeditions[i]!.headcount}{" "}
                      {world.rules.factions[i]!.species.toLowerCase()} ·{" "}
                      {world.expeditions[i]!.hp} health
                    </small>
                  )}
                  {world.rules.factions[i]!.governor === "Player" && (
                    <label>
                      Settlement allocation{" "}
                      <select
                        value={r.council.policy}
                        onChange={(e) =>
                          dispatch({
                            type: "order",
                            id: i as 0 | 1,
                            policy: Number(e.target.value),
                          })
                        }
                      >
                        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
                          <option value={v} key={v}>
                            {v * 100}%
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {world !== control && (
                    <small>
                      {delta > 0 ? "+" : ""}
                      {delta} {Math.abs(delta) === 1 ? "person" : "people"}{" "}
                      versus untouched island
                    </small>
                  )}
                </article>
              );
            })}
          </section>
          <section className="comparison-panel">
            <header>
              <p className="eyebrow">God powers</p>
              <h2>Change the island</h2>
            </header>
            <div className="empire-actions">
              <Button
                icon={<Flag size={16} />}
                onClick={() => dispatch({ type: "frontier" })}
              >
                {world.open ? "Close frontier" : "Open frontier"}
              </Button>
              <Button
                disabled={world.tick < world.droughtUntil}
                icon={<Sun size={16} />}
                onClick={() => dispatch({ type: "drought" })}
              >
                {world.tick < world.droughtUntil
                  ? "Drought · " +
                    (world.droughtUntil - world.tick) +
                    " seasons"
                  : "Bring drought"}
              </Button>
            </div>
            <p className="empire-note">
              A plant-based realm relies on crops. A cannibal realm harvests 72%
              of the same crop yield and gains three food per natural death.
              Open the frontier to allow trade and land disputes when their
              borders meet.
            </p>
          </section>
          <section className="comparison-panel">
            <header>
              <h2>Replay the experiment</h2>
            </header>
            <p className="empire-note">
              Restart from founding. Swapping diets keeps the island, settlers
              and weather rules identical.
            </p>
            <div className="empire-actions">
              <Button
                icon={<RotateCcw size={15} />}
                onClick={() => reset(world.seed, swapped)}
              >
                Replay seed
              </Button>
              <Button onClick={() => reset(world.seed, !swapped)}>
                Swap diets &amp; replay
              </Button>
              <Button
                onClick={() => reset((world.seed * 31 + 137) % 99991, swapped)}
              >
                New island
              </Button>
            </div>
          </section>
        </aside>
      </div>
    </main>
  );
}

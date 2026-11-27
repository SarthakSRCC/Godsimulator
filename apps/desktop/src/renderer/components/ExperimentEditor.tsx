import { useState } from "react";

import catalog from "./experiment-library.json";
import {
  climates,
  defaultRules,
  governors,
  incidents,
  species,
  traits,
  type ExperimentRules,
  type FactionRules,
} from "../../../../../packages/sim/src/experiment-rules";

interface Template {
  id: string;
  title: string;
  format: string;
  note: string;
  setup?: Partial<Omit<ExperimentRules, "factions">> & {
    factions: Partial<FactionRules>[];
  };
}
const library = catalog as Template[];
function resolve(t: Template): ExperimentRules {
  const defaults = defaultRules(),
    setup = t.setup;
  if (!setup) return defaults;
  const faction = (i: 0 | 1): FactionRules => ({
    ...defaults.factions[i],
    diet: "Plant-based",
    ...setup.factions[i],
  });
  return { ...defaults, ...setup, factions: [faction(0), faction(1)] };
}
export function ExperimentEditor({
  seed,
  onRun,
}: {
  seed: number;
  onRun: (seed: number, rules: ExperimentRules, title: string) => void;
}) {
  const first = library.find((t) => t.id === "MIp1n2IZdMc")!;
  const [template, setTemplate] = useState(first),
    [draft, setDraft] = useState(() => resolve(first)),
    [island, setIsland] = useState(seed);
  const [notice, setNotice] = useState("");
  const [saved, setSaved] = useState(() => {
    try {
      return localStorage.getItem("twin-crowns-recipe-v1") !== null;
    } catch {
      return false;
    }
  });
  function save() {
    try {
      localStorage.setItem(
        "twin-crowns-recipe-v1",
        JSON.stringify({ id: template.id, seed: island, rules: draft }),
      );
      setSaved(true);
      setNotice("Setup saved on this device.");
    } catch {
      setNotice("This device could not save the setup.");
    }
  }
  function restore() {
    try {
      const value = JSON.parse(
        localStorage.getItem("twin-crowns-recipe-v1") ?? "null",
      );
      const source = library.find((t) => t.id === value?.id && t.setup);
      if (
        !source ||
        !Number.isSafeInteger(value.seed) ||
        value.seed < 0 ||
        value.seed > 99999999
      )
        throw Error();
      const r = value.rules;
      const range = (n: number, min: number, max: number) =>
        Number.isInteger(n) && n >= min && n <= max;
      if (
        !climates.includes(r.climate) ||
        !incidents.includes(r.incident) ||
        typeof r.expeditions !== "boolean" ||
        !range(r.ageYears, 0, 2000) ||
        !range(r.frontierYear, 0, 2000) ||
        !range(r.incidentYear, 1, 2000) ||
        !range(r.intensity, 1, 5) ||
        !Array.isArray(r.factions) ||
        r.factions.length !== 2 ||
        !r.factions.every(
          (f: FactionRules) =>
            typeof f.name === "string" &&
            f.name.trim() &&
            f.name.length <= 32 &&
            traits.includes(f.trait) &&
            species.includes(f.species) &&
            governors.includes(f.governor) &&
            ["Plant-based", "Cannibal"].includes(f.diet) &&
            range(f.founders, 1, 2000) &&
            range(f.supplies, 0, 10000),
        )
      )
        throw Error();
      setTemplate(source);
      setDraft(r);
      setIsland(value.seed);
      setNotice("Saved setup loaded.");
    } catch {
      setNotice("The saved setup could not be loaded.");
    }
  }
  const pick = (id: string) => {
    const t = library.find((v) => v.id === id)!;
    setTemplate(t);
    setDraft(resolve(t));
    setNotice("");
  };
  function side(id: 0 | 1, patch: Partial<FactionRules>) {
    setDraft((d) => {
      const factions: [FactionRules, FactionRules] = [...d.factions];
      factions[id] = { ...factions[id], ...patch };
      return { ...d, factions };
    });
    setNotice("");
  }
  return (
    <details className="experiment-editor">
      <summary>
        Experiment library <small>44 videos · 20 Shorts</small>
      </summary>
      <label>
        Source experiment
        <select value={template.id} onChange={(e) => pick(e.target.value)}>
          {["Video", "Short"].map((format) => (
            <optgroup
              key={format}
              label={format === "Video" ? "Videos" : "Shorts"}
            >
              {library
                .filter((t) => t.format === format)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>
      <p className="empire-note">
        {template.note}{" "}
        <a
          href={"https://www.youtube.com/watch?v=" + template.id}
          target="_blank"
          rel="noreferrer"
        >
          Source video
        </a>
      </p>
      {saved && (
        <button className="button" type="button" onClick={restore}>
          Load saved setup
        </button>
      )}
      {template.setup && (
        <form noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if(!e.currentTarget.reportValidity()){setNotice("Check the highlighted setting before starting.");return;}
            onRun(island, draft, template.title);
            e.currentTarget.closest("details")?.removeAttribute("open");
            setNotice("Experiment started from founding.");
          }}
        >
          <div className="experiment-factions">
            {([0, 1] as const).map((id) => (
              <fieldset key={id}>
                <legend>{id === 0 ? "Western realm" : "Eastern realm"}</legend>
                <label>
                  Name
                  <input
                    required
                    maxLength={32}
                    value={draft.factions[id].name}
                    onChange={(e) => side(id, { name: e.target.value })}
                  />
                </label>
                <label>
                  Species
                  <select
                    value={draft.factions[id].species}
                    onChange={(e) =>
                      side(id, {
                        species: e.target.value as FactionRules["species"],
                      })
                    }
                  >
                    {species.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Trait
                  <select
                    value={draft.factions[id].trait}
                    onChange={(e) =>
                      side(id, {
                        trait: e.target.value as FactionRules["trait"],
                      })
                    }
                  >
                    {traits.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Diet
                  <select
                    value={draft.factions[id].diet}
                    onChange={(e) =>
                      side(id, { diet: e.target.value as FactionRules["diet"] })
                    }
                  >
                    <option>Plant-based</option>
                    <option>Cannibal</option>
                  </select>
                </label>
                <label>
                  Governor
                  <select
                    value={draft.factions[id].governor}
                    onChange={(e) =>
                      side(id, {
                        governor: e.target.value as FactionRules["governor"],
                      })
                    }
                  >
                    {governors.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Founders
                  <input
                    required
                    type="number"
                    min="1"
                    max="2000"
                    value={draft.factions[id].founders}
                    onChange={(e) =>
                      side(id, { founders: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  Starting food
                  <input
                    required
                    type="number"
                    min="0"
                    max="10000"
                    value={draft.factions[id].supplies}
                    onChange={(e) =>
                      side(id, { supplies: Number(e.target.value) })
                    }
                  />
                </label>
              </fieldset>
            ))}
          </div>
          <div className="experiment-settings">
            <label>
              Island seed
              <input
                required
                type="number"
                min="0"
                max="99999999"
                value={island}
                onChange={(e) => setIsland(Number(e.target.value))}
              />
            </label>
            <label>
              Climate
              <select
                value={draft.climate}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    climate: e.target.value as ExperimentRules["climate"],
                  })
                }
              >
                {climates.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Age length in years (0 = fixed climate)
              <input
                type="number"
                required
                min="0"
                max="2000"
                value={draft.ageYears}
                onChange={(e) =>
                  setDraft({ ...draft, ageYears: Number(e.target.value) })
                }
              />
            </label>
            <label>
              Frontier opens in year (0 = manual)
              <input
                required
                type="number"
                min="0"
                max="2000"
                value={draft.frontierYear}
                onChange={(e) =>
                  setDraft({ ...draft, frontierYear: Number(e.target.value) })
                }
              />
            </label>
            <label>
              Incident
              <select
                value={draft.incident}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    incident: e.target.value as ExperimentRules["incident"],
                  })
                }
              >
                {incidents.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            {draft.incident !== "None" && (
              <>
                <label>
                  Incident year
                  <input
                    required
                    type="number"
                    min="1"
                    max="2000"
                    value={draft.incidentYear}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        incidentYear: Number(e.target.value),
                      })
                    }
                  />
                </label>
                <label>
                  Intensity
                  <input
                    required
                    type="number"
                    min="1"
                    max="5"
                    value={draft.intensity}
                    onChange={(e) =>
                      setDraft({ ...draft, intensity: Number(e.target.value) })
                    }
                  />
                </label>
              </>
            )}
            <label>
              Expeditions
              <select
                value={String(draft.expeditions)}
                onChange={(e) =>
                  setDraft({ ...draft, expeditions: e.target.value === "true" })
                }
              >
                <option value="false">Settlements only</option>
                <option value="true">
                  Send parties when the frontier opens
                </option>
              </select>
            </label>
          </div>
          <button
            type="button"
            className="button"
            onClick={(e) => {
              if (e.currentTarget.form?.reportValidity()) save();
            }}
          >
            Save setup
          </button>{" "}
          <button
            className="button button--solid button--primary"
            type="submit"
          >
            Start this experiment
          </button>
          <span role="status">{notice}</span>
        </form>
      )}
    </details>
  );
}

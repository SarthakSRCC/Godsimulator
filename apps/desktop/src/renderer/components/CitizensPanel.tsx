import { useState } from "react";
import {
  type EmpireWorld,
  type RealmId,
} from "../../../../../packages/sim/src/empires";
import {
  powerNames,
  type Power,
} from "../../../../../packages/sim/src/realm-powers";
export function CitizensPanel({
  world,
  site,
  followed,
  follow,
}: {
  world: EmpireWorld;
  site: number;
  followed: number | null;
  follow: (id: number | null) => void;
}) {
  const [search, setSearch] = useState("");
  const searchId = Number(search);
  const historic =
    Number.isSafeInteger(searchId) && searchId > 0
      ? (world.lives.living.find((p) => p.id === searchId) ??
        world.lives.deaths.flat().find((d) => d.citizen.id === searchId)
          ?.citizen)
      : undefined;
  const options = world.lives.living.filter((p) => p.site === site);
  const living = world.lives.living.find((p) => p.id === followed);
  let death;
  if (followed !== null && !living)
    for (let i = world.lives.deaths.length - 1; i >= 0 && !death; i--)
      death = world.lives.deaths[i]!.find((d) => d.citizen.id === followed);
  const person = living ?? death?.citizen;
  return (
    <section className="comparison-panel">
      <h2>Citizen lives</h2>
      <label>
        Citizen ID
        <input
          type="number"
          min={1}
          max={world.lives.nextId - 1}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>{" "}
      <button
        className="button"
        disabled={!historic}
        onClick={() => historic && follow(historic.id)}
      >
        Find citizen
      </button>
      <label>
        Follow a resident{" "}
        <select
          value={followed ?? ""}
          onChange={(e) =>
            follow(e.target.value ? Number(e.target.value) : null)
          }
        >
          <option value="">Choose a resident in this district</option>
          {person && !options.some((p) => p.id === person.id) && (
            <option value={person.id}>{person.name}</option>
          )}
          {options.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      {person ? (
        <>
          <p>
            <strong>{person.name}</strong> · #{person.id} ·{" "}
            {world.rules.factions[person.realm].name}
            {world.lives.rulers[person.realm] === person.id
              ? " · reigning monarch"
              : ""}
          </p>
          <p>
            Age {Math.floor(((death?.tick ?? world.tick) - person.born) / 4)} ·{" "}
            {person.parent === null
              ? person.born < 0
                ? "founder"
                : "new household"
              : "child of citizen " + person.parent}
          </p>
          <p>
            {death
              ? "Died in year " +
                (1 + Math.floor(death.tick / 4)) +
                " · " +
                death.cause
              : person.activity + " · " + person.reason}
          </p>
          <p>
            Language {person.language} · dialect family {person.dialect} ·{" "}
            {person.clan === null ? "No clan" : "Clan " + person.clan}
          </p>
          <small>
            Skill {Math.round(person.skill * 100)}% · energy{" "}
            {Math.round(person.energy * 100)}% · hunger{" "}
            {Math.round(person.hunger * 100)}%
          </small>
        </>
      ) : (
        <p>
          {options.length} living residents here. Select a settled district to
          inspect its residents.
        </p>
      )}
    </section>
  );
}

export function PowersPanel({
  world,
  site,
  followed,
  cast,
}: {
  world: EmpireWorld;
  site: number;
  followed: number | null;
  cast: (
    power: Power,
    site: number,
    source: RealmId | null,
    citizen?: number,
  ) => void;
}) {
  const [power, choose] = useState<Power>("Expand border"),
    [source, setSource] = useState<RealmId | null>(null);
  const owner = world.districts[site]?.owner ?? null;
  const needsSource = power === "Whisper of peace" || power === "Expand border";
  return (
    <details className="experiment-editor">
      <summary>PowerBox powers</summary>
      <label>
        Power
        <select
          value={power}
          onChange={(e) => {
            choose(e.target.value as Power);
            setSource(null);
          }}
        >
          {powerNames.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      {needsSource && (
        <>
          <button
            className="button"
            disabled={owner === null}
            onClick={() => setSource(owner)}
          >
            Use selected district’s realm
          </button>
          <small>
            {source === null
              ? " Select a settled district for the source."
              : " Source: " + world.rules.factions[source].name}
          </small>
        </>
      )}
      <p>
        {power === "Expand border"
          ? "Select unclaimed land to add to the source realm."
          : power === "Reduce border"
            ? "Select a claimed district to release it."
            : power === "Assign king"
              ? "Follow a resident, then select their realm’s district nearby to crown them."
              : power === "Whisper of peace"
                ? "Select a district belonging to the other realm to end hostilities."
                : "Apply to residents of the selected district."}
      </p>
      <button
        className="button"
        disabled={
          (["Found clan", "Create language", "Copy language"].includes(power) &&
            !world.lives.living.some(
              (p) => p.site === site && p.realm === owner,
            )) ||
          (needsSource && source === null) ||
          (power === "Expand border" &&
            (owner !== null || world.districts[site]!.height <= 0)) ||
          (power === "Reduce border" && owner === null) ||
          (power === "Assign king" &&
            (followed === null ||
              owner === null ||
              !world.lives.living.some(
                (p) =>
                  p.id === followed && p.site === site && p.realm === owner,
              ))) ||
          (power === "Whisper of peace" &&
            (owner === null || owner === source || world.peace))
        }
        onClick={() => cast(power, site, source, followed ?? undefined)}
      >
        Apply power
      </button>
      <p className="empire-note">
        District-scale adaptations of PowerBox 1.5.1. The chronicle records
        successful casts.
      </p>
    </details>
  );
}

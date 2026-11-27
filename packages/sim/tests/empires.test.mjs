import assert from "node:assert/strict";
import test from "node:test";
import {
  foundEmpires,
  intervene,
  seats,
  stepEmpires,
} from "../dist/empires.js";

function play(seed, seasons, open = false) {
  let w = foundEmpires(seed);
  if (open) w = intervene(w, "frontier");
  for (let t = 0; t < seasons; t++) w = stepEmpires(w);
  return w;
}

test("replays reproduce the entire timeline, and swapping diets preserves founding geography", () => {
  assert.deepEqual(play(8041, 80, true), play(8041, 80, true));
  const a = foundEmpires(8041),
    b = foundEmpires(8041, true);
  assert.deepEqual(a.districts, b.districts);
  assert.notEqual(a.realms[0].diet, b.realms[0].diet);
  assert.notDeepEqual(a.districts, foundEmpires(8042).districts);
});

test("branches retain independent stores, territories, lineages and event locations", () => {
  const initial = foundEmpires(8041);
  const drought = intervene(initial, "drought");
  assert.equal(initial.droughtUntil, 0);
  assert.ok(
    stepEmpires(drought).realms[0].food < stepEmpires(initial).realms[0].food,
  );
  const closed = play(8041, 160),
    open = play(8041, 160, true);
  assert.equal(closed.contact, false);
  assert.equal(open.contact, true);
  assert.ok(open.history.some((e) => e.title.includes("caravan")));
  assert.ok(open.realms.every((r) => r.line.length > 1));
  assert.ok(open.history.every((e) => open.districts[e.district].height > 0));
  for (const id of [0, 1]) {
    assert.equal(open.districts[seats[id]].owner, id);
    assert.ok(open.realms[id].food >= 0 && open.realms[id].people >= 0);
  }
});
import { readFileSync } from "node:fs";
import {
  defaultRules,
  species,
  traits,
  governors,
} from "../dist/experiment-rules.js";

test("every video setup runs through its frontier and scheduled incident", () => {
  const catalog = JSON.parse(
    readFileSync(
      new URL(
        "../../../apps/desktop/src/renderer/components/experiment-library.json",
        import.meta.url,
      ),
    ),
  );
  assert.equal(new Set(catalog.map((t) => t.id)).size, 64);
  const playable = catalog.filter((t) => t.setup);
  assert.equal(playable.length, 61);
  for (const { id, setup } of playable) {
    const defaults = defaultRules();
    const rules = {
      ...defaults,
      ...setup,
      factions: setup.factions.map((f, i) => ({
        ...defaults.factions[i],
        diet: "Plant-based",
        ...f,
      })),
    };
    for (const f of rules.factions) {
      assert.ok(
        species.includes(f.species) &&
          traits.includes(f.trait) &&
          governors.includes(f.governor),
        id,
      );
    }
    let w = foundEmpires(8041, false, rules);
    const horizon = Math.max(
      96,
      4 * Math.max(rules.frontierYear, rules.incidentYear) + 20,
    );
    for (let i = 0; i < horizon; i++) {
      w = stepEmpires(w);
      for (const r of w.realms)
        assert.ok(
          Number.isInteger(r.people) &&
            r.people >= 0 &&
            Number.isFinite(r.food) &&
            r.food >= 0,
          id,
        );
    }
    if (rules.expeditions) assert.ok(w.expeditions, id);
    if (rules.incident !== "None")
      assert.ok(
        w.history.some((e) => e.title === rules.incident + " arrives"),
        id,
      );
  }
});
test("adaptive councils inherit successful policies and keep deterministic generation history", () => {
  const rules = defaultRules();
  rules.factions[0].governor = "Evolving";
  const first = foundEmpires(92, false, rules);
  let a = first,
    b = first;
  for (let i = 0; i < 40; i++) {
    a = stepEmpires(a);
    b = stepEmpires(b);
  }
  assert.deepEqual(a, b);
  assert.equal(first.realms[0].council.generation, 1);
  assert.equal(a.realms[0].council.generation, 5);
  assert.equal(a.realms[1].council.generation, 1);
  assert.notEqual(a.realms[0].council.policy, first.realms[0].council.policy);
  assert.ok(a.realms[0].council.best !== null);
});
import {castPower} from "../dist/realm-powers.js";
test("individuals retain identity, reconcile population and leave inspectable deaths",()=>{
 let w=foundEmpires(8041);const first=w.lives.living[0],original=w;
 for(let n=0;n<120;n++){
   w=stepEmpires(w);
   for(const id of [0,1])assert.equal(w.realms[id].people,w.lives.living.filter(p=>p.realm===id).length);
 }
 const dead=w.lives.deaths.flat();
 assert.equal(new Set([...w.lives.living.map(p=>p.id),...dead.map(d=>d.citizen.id)]).size,w.lives.nextId-1);
 assert.ok(dead.some(d=>d.citizen.id===first.id));assert.ok(w.lives.living.some(p=>p.parent!==null));assert.equal(original.lives.living[0],first);
 assert.ok(w.lives.living.some(p=>p.skill>0));assert.ok(w.lives.living.some(p=>p.site!==seats[p.realm]));
});
test("PowerBox adaptations mutate only valid targets and preserve prior state",()=>{
 const original=foundEmpires(129),c=original.lives.living[1],district=original.districts.findIndex(d=>d.height>0&&d.owner===null);
 let w=castPower(original,"Assign king",seats[0],null,c.id);assert.equal(w.lives.rulers[0],c.id);assert.notEqual(original.lives.rulers[0],c.id);
 w=castPower(w,"Expand border",district,0);assert.equal(w.districts[district].owner,0);assert.equal(original.districts[district].owner,null);
 w=castPower(w,"Reduce border",district,null);assert.equal(w.districts[district].owner,null);
 w=castPower(w,"Found clan",seats[0],null,c.id);assert.ok(w.lives.living.find(p=>p.id===c.id).clan);
 w=castPower(w,"Create language",seats[0],null);const sample=w.lives.living[0];w=castPower(w,"Copy language",seats[0],null);assert.notEqual(w.lives.living[0].language,sample.language);assert.equal(w.lives.living[0].dialect,sample.dialect);
 assert.equal(castPower(w,"Whisper of peace",seats[0],0),w);assert.equal(castPower(w,"Whisper of peace",seats[1],0).peace,true);
});

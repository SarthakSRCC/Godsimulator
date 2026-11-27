import { ArrowRight, Crown, Gamepad2, Mountain, Radio, Users } from "lucide-react";
import type { ScenarioId } from "../../shared/contracts";

interface StartScreenProps {
  readonly onStart: (scenarioId: ScenarioId | "twin-crowns") => void;
}

const scenarios = [
  {
    id: "twin-crowns" as const, eyebrow: "Shared-island experiment", title: "Twin Crowns",
    description: "Choose a civilization experiment, tune its traits and species, then watch councils adapt as the island changes.",
    facts: ["61 editable setups", "Evolving governors", "Species · territory · climate"], icon: Crown, tone: "empire"
  },
  {
    id: "living-valley" as const,
    eyebrow: "One valley · two histories",
    title: "Living Valley",
    description: "Follow four residents through rain, harvest and stored food. Raise a ridge, then compare the intervention branch with the common save.",
    facts: ["Year 74", "4 named residents", "Climate · harvest · food"],
    icon: Mountain,
    tone: "valley"
  },
  {
    id: "reels-vs-games" as const,
    eyebrow: "Paired-city experiment",
    title: "Reels vs Games",
    description: "Run synchronized cities from an identical checkpoint. Compare ranked short-form feeds with co-op and creator games.",
    facts: ["Year 2038", "2 × 1,000 residents", "Income · leisure · participation"],
    icon: Gamepad2,
    tone: "cities"
  }
];

export function StartScreen({ onStart }: StartScreenProps) {
  return (
    <main className="start-screen" data-source="production-adapter">
      <header className="start-header">
        <div className="wordmark"><span>O</span> OmniWorld</div>
        <div className="fixture-label"><Radio size={14} aria-hidden="true" /> Local simulation</div>
      </header>

      <section className="start-intro" aria-labelledby="start-title">
        <p className="eyebrow">First playable · desktop field build</p>
        <h1 id="start-title">Choose a world.<br /><em>Change what follows.</em></h1>
        <p className="start-intro__copy">Observe a living history, inspect the people behind the averages, and keep a record of the moment the world changed.</p>
      </section>

      <section className="scenario-ledger" aria-label="Playable scenarios">
        {scenarios.map((scenario, index) => {
          const Icon = scenario.icon;
          return (
            <button
              className={`scenario-card scenario-card--${scenario.tone}`}
              key={scenario.id}
              onClick={() => onStart(scenario.id)}
              aria-label={`Play ${scenario.title}`}
            >
              <span className="scenario-card__index">0{index + 1}</span>
              <span className="scenario-card__icon"><Icon size={26} aria-hidden="true" /></span>
              <span className="scenario-card__body">
                <span className="eyebrow">{scenario.eyebrow}</span>
                <strong>{scenario.title}</strong>
                <span className="scenario-card__description">{scenario.description}</span>
                <span className="scenario-card__facts">
                  {scenario.facts.map((fact) => <span key={fact}>{fact}</span>)}
                </span>
              </span>
              <span className="scenario-card__action">Enter world <ArrowRight size={18} aria-hidden="true" /></span>
            </button>
          );
        })}
      </section>

      <footer className="start-footer">
        <span><Users size={15} aria-hidden="true" /> Stable residents and events</span>
        <span>Integer world ticks</span>
        <span>Local recording host</span>
      </footer>
    </main>
  );
}


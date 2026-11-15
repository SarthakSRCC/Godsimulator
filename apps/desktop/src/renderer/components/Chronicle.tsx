import { Landmark, Sprout, Users, WalletCards } from "lucide-react";
import type { HistoricalEventSnapshot } from "../../shared/contracts";

interface ChronicleProps {
  readonly events: readonly HistoricalEventSnapshot[];
  readonly selectedEventId?: string;
  readonly onSelect: (event: HistoricalEventSnapshot) => void;
}

const icons = { world: Sprout, people: Users, economy: WalletCards, intervention: Landmark };

export function Chronicle({ events, selectedEventId, onSelect }: ChronicleProps) {
  return (
    <section className="chronicle" aria-labelledby="chronicle-title">
      <header>
        <div><p className="eyebrow">Linked evidence</p><h2 id="chronicle-title">Chronicle</h2></div>
        <span>{events.length} entries</span>
      </header>
      <ol>
        {events.map((event) => {
          const Icon = icons[event.tone];
          return (
            <li key={event.id}>
              <button
                className={selectedEventId === event.id ? "chronicle-entry chronicle-entry--selected" : "chronicle-entry"}
                onClick={() => onSelect(event)}
              >
                <span className="chronicle-entry__tick">T{event.tick}</span>
                <span className="chronicle-entry__icon"><Icon size={16} aria-hidden="true" /></span>
                <span><strong>{event.title}</strong><small>{event.summary}</small></span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}


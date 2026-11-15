import { GitCompareArrows, Mountain, Save, RotateCcw } from "lucide-react";
import type { WorldSnapshot } from "../../shared/contracts";
import type { WorldAdapter } from "../adapters/types";
import { Button } from "./Button";

interface ScenarioComparisonProps {
  readonly snapshot: WorldSnapshot;
  readonly adapter: WorldAdapter;
}

export function ScenarioComparison({ snapshot, adapter }: ScenarioComparisonProps) {
  if (snapshot.scenarioId === "reels-vs-games" && snapshot.cities) {
    const metricIds = snapshot.cities[0]?.metrics.map((metric) => metric.id) ?? [];
    return (
      <section className="comparison-panel" aria-labelledby="comparison-title">
        <header><p className="eyebrow">Common checkpoint · synchronized tick</p><h2 id="comparison-title">Treatment comparison</h2></header>
        <div className="city-labels">
          {snapshot.cities.map((city) => (
            <article key={city.id}>
              <span>{city.name}</span><strong>{city.treatment}</strong><small>{city.population.toLocaleString()} residents</small>
            </article>
          ))}
        </div>
        <div className="metric-table" role="table" aria-label="Comparable city metrics">
          {metricIds.map((metricId) => {
            const left = snapshot.cities?.[0]?.metrics.find((metric) => metric.id === metricId);
            const right = snapshot.cities?.[1]?.metrics.find((metric) => metric.id === metricId);
            if (!left || !right) return null;
            return (
              <div className="metric-row" role="row" key={metricId}>
                <span role="cell">{left.value}<small>{left.unit}</small></span>
                <strong role="rowheader">{left.label}</strong>
                <span role="cell">{right.value}<small>{right.unit}</small></span>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  const ridge = snapshot.ridge;
  return (
    <section className="comparison-panel comparison-panel--valley" aria-labelledby="comparison-title">
      <header><p className="eyebrow">Branch experiment</p><h2 id="comparison-title">Ridge comparison</h2></header>
      <Button
        intent="copper"
        emphasis="solid"
        icon={<Mountain size={17} />}
        disabled={ridge?.raised}
        onClick={() => adapter.raiseRidge()}
      >
        {ridge?.raised ? `Ridge raised at tick ${ridge.raisedAtTick}` : "Raise western ridge"}
      </Button>
      <div className="recording-actions">
        <Button icon={<Save size={15} />} onClick={() => adapter.saveOriginal()}>{snapshot.saveAvailable ? "Original saved" : "Save original"}</Button>
        <Button icon={<RotateCcw size={15} />} disabled={!snapshot.saveAvailable} onClick={() => adapter.reloadOriginal()}>Reload original</Button>
      </div>
      <div className="branch-key"><span><i /> Common save</span><span><i /> Ridge branch</span></div>
      <div className="branch-metrics">
        {ridge?.comparison.map((metric) => (
          <div key={metric.id}>
            <span>{metric.label}</span>
            <strong>{metric.baselineValue} → {metric.value} <small>{metric.unit}</small></strong>
          </div>
        ))}
      </div>
      <p className="branch-note"><GitCompareArrows size={15} aria-hidden="true" /> Same seed and save; only the ridge command differs.</p>
    </section>
  );
}


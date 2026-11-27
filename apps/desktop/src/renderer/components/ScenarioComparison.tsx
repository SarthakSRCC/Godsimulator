import { GitCompareArrows, Leaf, Mountain, RotateCcw, Save, X } from "lucide-react";
import type { RidgeChoiceId, WorldSnapshot } from "../../shared/contracts";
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
        <div className="city-labels">{snapshot.cities.map((city) => <article key={city.id}><span>{city.name}</span><strong>{city.treatment}</strong><small>{city.population.toLocaleString()} residents</small></article>)}</div>
        <div className="metric-table" role="table" aria-label="Comparable city metrics">
          {metricIds.map((metricId) => { const left = snapshot.cities?.[0]?.metrics.find((metric) => metric.id === metricId); const right = snapshot.cities?.[1]?.metrics.find((metric) => metric.id === metricId); if (!left || !right) return null; return <div className="metric-row" role="row" key={metricId}><span role="cell">{left.value}<small>{left.unit}</small></span><strong role="rowheader">{left.label}</strong><span role="cell">{right.value}<small>{right.unit}</small></span></div>; })}
        </div>
      </section>
    );
  }

  const ridge = snapshot.ridge;
  const choices: Array<{ id: RidgeChoiceId; label: string; detail: string }> = [
    ...(ridge?.sites.map((site) => ({ id: site.id as RidgeChoiceId, label: site.name, detail: `${site.cellIds.length} exact terrain cells` })) ?? []),
    { id: "leave-unchanged", label: "Leave valley as it is", detail: "No terrain cells change" },
  ];
  const active = ridge?.choice !== undefined;
  const preview = ridge?.previewChoice;

  return (
    <section className="comparison-panel comparison-panel--valley" aria-labelledby="comparison-title">
      <header><p className="eyebrow">Same checkpoint · tick {snapshot.tick}</p><h2 id="comparison-title">Choose the valley’s history</h2></header>
      {!active ? (
        <>
          <div className="ridge-choices" role="group" aria-label="Ridge site choices">
            {choices.map((choice) => <button key={choice.id} className={`ridge-choice ${preview === choice.id ? "ridge-choice--selected" : ""}`} aria-pressed={preview === choice.id} onClick={() => adapter.previewRidge(choice.id)}>{choice.id === "leave-unchanged" ? <Leaf size={18} /> : <Mountain size={18} />}<span><strong>{choice.label}</strong><small>{choice.detail}</small></span></button>)}
          </div>
          {preview && ridge?.checkpointId ? <div className="choice-confirm"><Button intent="copper" emphasis="solid" onClick={() => adapter.commitRidge(preview, ridge.checkpointId!)}>Confirm this history</Button><Button icon={<X size={15} />} onClick={() => adapter.cancelRidgePreview()}>Cancel preview</Button></div> : null}
        </>
      ) : (
        <div className="choice-confirmed"><strong>{choices.find((choice) => choice.id === ridge?.choice)?.label}</strong><span>Committed at tick {ridge?.raisedAtTick}; both histories now advance together.</span><Button icon={<RotateCcw size={15} />} onClick={() => adapter.tryAnotherHistory()}>Try another history</Button></div>
      )}
      <div className="recording-actions"><Button icon={<Save size={15} />} onClick={() => adapter.saveOriginal()}>{snapshot.saveAvailable ? "Original saved" : "Save original"}</Button><Button icon={<RotateCcw size={15} />} disabled={!snapshot.saveAvailable} onClick={() => adapter.reloadOriginal()}>Reload original</Button></div>
      <div className="branch-key"><span><i /> Untouched control</span><span><i /> Chosen history</span></div>
      {snapshot.deliveries?.some((delivery) => delivery.phase !== "delivered") ? <div className="delivery-status"><strong>Grain in motion</strong>{snapshot.deliveries.filter((delivery) => delivery.phase !== "delivered").slice(0, 2).map((delivery) => <span key={delivery.id}>{delivery.ownerName} · {delivery.amount.toFixed(2)} food · {delivery.sourceFarmId.replace("farm-", "")} → {delivery.destinationName} · {delivery.phase} {Math.round(delivery.progress * 100)}%</span>)}</div> : null}
      <div className="branch-metrics">{ridge?.comparison.map((metric) => <div key={metric.id}><span>{metric.label}</span><strong>{metric.baselineValue} → {metric.value} <small>{metric.unit}</small></strong></div>)}</div>
      <p className="branch-note"><GitCompareArrows size={15} aria-hidden="true" /> Values are measured on both independent worlds at tick {snapshot.tick}.</p>
    </section>
  );
}

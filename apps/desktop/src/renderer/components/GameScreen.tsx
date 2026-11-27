import { ArrowLeft, Gauge, Pause, Play, SkipForward } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { HistoricalEventSnapshot, OmniHostApi, OverlayId, ResidentSnapshot, ScenarioId, SimulationSpeed, WorldSnapshot } from "../../shared/contracts";
import type { WorldAdapterFactory } from "../adapters/types";
import type { CameraCommand } from "../../../../../packages/renderer/src/types";
import { Button } from "./Button";
import { Chronicle } from "./Chronicle";
import { MapCanvas } from "./MapCanvas";
import { RecordingPanel } from "./RecordingPanel";
import { ResidentInspector } from "./ResidentInspector";
import { ScenarioComparison } from "./ScenarioComparison";
import { StatusBanner } from "./StatusBanner";

interface GameScreenProps {
  readonly scenarioId: ScenarioId;
  readonly adapterFactory: WorldAdapterFactory;
  readonly host: OmniHostApi;
  readonly onBack: () => void;
}

const overlayOptions: Record<ScenarioId, readonly OverlayId[]> = {
  "living-valley": ["terrain", "rainfall", "harvest", "food"],
  "reels-vs-games": ["income", "leisure", "participation"]
};

function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && ["INPUT", "SELECT", "TEXTAREA", "BUTTON", "A"].includes(target.tagName);
}

export function GameScreen({ scenarioId, adapterFactory, host, onBack }: GameScreenProps) {
  const adapter = useMemo(() => adapterFactory(scenarioId), [adapterFactory, scenarioId]);
  const [snapshot, setSnapshot] = useState<WorldSnapshot>();
  const [worldError, setWorldError] = useState<string>();
  const [selectedResidentId, setSelectedResidentId] = useState<string>();
  const [selectedEvent, setSelectedEvent] = useState<HistoricalEventSnapshot>();
  const [selectedLocationId, setSelectedLocationId] = useState<string>();
  const [cameraCue, setCameraCue] = useState<{ readonly sequence: number; readonly command: CameraCommand }>();

  useEffect(() => {
    adapter.start(setSnapshot, setWorldError);
    return () => adapter.dispose();
  }, [adapter]);

  useEffect(() => {
    if (snapshot && !selectedResidentId) setSelectedResidentId(snapshot.residents[0]?.id);
  }, [snapshot, selectedResidentId]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent): void => {
      if (event.isComposing || isTypingTarget(event.target)) return;
      if (event.code === "Space") {
        event.preventDefault();
        if (snapshot?.paused) adapter.play(); else adapter.pause();
      } else if (event.key === ".") {
        event.preventDefault(); adapter.step();
      } else if (["1", "2", "4"].includes(event.key)) {
        adapter.setSpeed(Number(event.key) as SimulationSpeed);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [adapter, snapshot?.paused]);

  if (!snapshot) {
    return (
      <main className="loading-screen">
        <div className="loading-mark" aria-hidden="true" />
        {worldError ? <StatusBanner tone="error" title="World failed to open" message={worldError} action={<Button onClick={onBack}>Return to start</Button>} /> : <p role="status">Preparing deterministic world…</p>}
      </main>
    );
  }

  const selectedResident = snapshot.residents.find((resident) => resident.id === selectedResidentId);
  const selectEvent = (event: HistoricalEventSnapshot): void => {
    setSelectedEvent(event);
    const subject = event.subjects.map((id) => snapshot.residents.find((resident) => resident.id === id)).find(Boolean);
    if (subject) setSelectedResidentId(subject.id);
  };

  const selectResident = (resident: ResidentSnapshot): void => {
    setSelectedResidentId(resident.id);
  };

  return (
    <main className="game-screen" data-source={snapshot.source}>
      <header className="command-rail">
        <Button emphasis="ghost" icon={<ArrowLeft size={17} />} onClick={onBack}>Worlds</Button>
        <div className="world-title">
          <p className="eyebrow">{snapshot.source.replace("-", " ")} · {snapshot.seed}</p>
          <h1>{snapshot.scenarioName}</h1>
        </div>
        <div className="clock-display"><small>Year</small><strong>{snapshot.year}</strong><span>Tick {snapshot.tick}</span></div>
        <div className="transport-controls" aria-label="Simulation controls">
          <Button
            intent={snapshot.paused ? "primary" : "copper"}
            emphasis="solid"
            icon={snapshot.paused ? <Play size={16} /> : <Pause size={16} />}
            onClick={() => snapshot.paused ? adapter.play() : adapter.pause()}
          >{snapshot.paused ? "Play" : "Pause"}</Button>
          <Button icon={<SkipForward size={16} />} onClick={() => adapter.step()}>Step</Button>
          <label className="speed-control"><Gauge size={16} aria-hidden="true" /><span>Speed</span>
            <select value={snapshot.speed} onChange={(event) => adapter.setSpeed(Number(event.target.value) as SimulationSpeed)} aria-label="Simulation speed">
              <option value="1">1×</option><option value="2">2×</option><option value="4">4×</option>
            </select>
          </label>
        </div>
      </header>

      {worldError ? <StatusBanner tone="error" title="World adapter error" message={worldError} action={<Button onClick={() => setWorldError(undefined)}>Dismiss</Button>} /> : null}

      <div className="game-layout">
        <section className="world-column" aria-label="World view">
          <div className="overlay-bar" aria-label="Map overlays">
            <span>Overlay</span>
            {overlayOptions[scenarioId].map((overlay) => (
              <button key={overlay} className={snapshot.overlay === overlay ? "overlay-chip overlay-chip--selected" : "overlay-chip"} aria-pressed={snapshot.overlay === overlay} onClick={() => adapter.setOverlay(overlay)}>{overlay}</button>
            ))}
            <code>{snapshot.branchId}</code>
          </div>
          <MapCanvas snapshot={snapshot} selectedResidentId={selectedResidentId} selectedEvent={selectedEvent} cameraCue={cameraCue} onSelectResident={selectResident} onSelectLocation={setSelectedLocationId} />
          {selectedLocationId ? (() => {
            const farm = snapshot.farms?.find((item) => item.id === selectedLocationId);
            const settlement = snapshot.settlements?.find((item) => item.id === selectedLocationId || item.id === farm?.settlementId);
            if (!farm && !settlement) return null;
            return <div className="map-selection" role="status"><strong>{farm ? farm.id.replaceAll("-", " ") : `${settlement?.name} store`}</strong>{farm ? <span>Moisture {farm.moisture.toFixed(3)} fraction · harvest {farm.dailyHarvest.toFixed(2)} food/tick · waiting {farm.fieldInventory.toFixed(2)} food</span> : null}{settlement ? <span>{settlement.name}: rain {settlement.rainfall.toFixed(2)} mm/tick · harvest {settlement.dailyHarvest.toFixed(2)} food/tick · available {settlement.availableFood.toFixed(2)} food</span> : null}</div>;
          })() : null}
          <Chronicle events={snapshot.events} selectedEventId={selectedEvent?.id} onSelect={selectEvent} />
        </section>

        <aside className="side-column" aria-label="World details">
          <ResidentInspector resident={selectedResident} />
          <ScenarioComparison snapshot={snapshot} adapter={adapter} />
          <RecordingPanel host={host} adapter={adapter} snapshot={snapshot} selectedEvent={selectedEvent} onCameraCue={(command, sequence) => setCameraCue({ command, sequence })} />
        </aside>
      </div>

      <footer className="shortcut-strip"><span><kbd>Space</kbd> Play / Pause</span><span><kbd>.</kbd> Single step</span><span><kbd>1</kbd><kbd>2</kbd><kbd>4</kbd> Speed</span><span>World time and recording time are independent</span></footer>
    </main>
  );
}


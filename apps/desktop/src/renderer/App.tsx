import { useEffect, useState } from "react";
import type { OmniHostApi, ScenarioId } from "../shared/contracts";
import { createProductionWorldAdapter } from "./adapters/ProductionWorldAdapter";
import type { WorldAdapterFactory } from "./adapters/types";
import { EmpireScreen } from "./components/EmpireScreen";
import { GameScreen } from "./components/GameScreen";
import { StartScreen } from "./components/StartScreen";
import { getOmniHost } from "./host";

interface AppProps {
  readonly adapterFactory?: WorldAdapterFactory;
  readonly host?: OmniHostApi;
}

export function App({ adapterFactory = createProductionWorldAdapter, host = getOmniHost() }: AppProps) {
  const [scenarioId, setScenarioId] = useState<ScenarioId | "twin-crowns">();

  useEffect(() => {
    document.title = scenarioId
      ? `${scenarioId === "living-valley" ? "Living Valley" : scenarioId === "twin-crowns" ? "Twin Crowns" : "Reels vs Games"} — OmniWorld`
      : "Choose a world — OmniWorld";
  }, [scenarioId]);

  if (scenarioId === "twin-crowns") return <EmpireScreen onBack={() => setScenarioId(undefined)} />;
  return scenarioId
    ? <GameScreen scenarioId={scenarioId} adapterFactory={adapterFactory} host={host} onBack={() => setScenarioId(undefined)} />
    : <StartScreen onStart={setScenarioId} />;
}


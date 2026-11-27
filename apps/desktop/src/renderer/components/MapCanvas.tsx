import { useEffect, useRef, useState } from "react";
import type { HistoricalEventSnapshot, ResidentSnapshot, WorldSnapshot } from "../../shared/contracts";
import { mountRenderer } from "../../../../../packages/renderer/src/index";
import type { CameraCommand, RendererController, RendererSnapshot, ResidentActivity } from "../../../../../packages/renderer/src/types";

interface MapCanvasProps {
  readonly snapshot: WorldSnapshot;
  readonly selectedResidentId?: string;
  readonly selectedEvent?: HistoricalEventSnapshot;
  readonly cameraCue?: { readonly sequence: number; readonly command: CameraCommand };
  readonly onSelectResident: (resident: ResidentSnapshot) => void;
  readonly onSelectLocation?: (id: string) => void;
}

function drawTerrain(context: CanvasRenderingContext2D, width: number, height: number, snapshot: WorldSnapshot): void {
  context.clearRect(0, 0, width, height);
  const gradient = context.createLinearGradient(0, 0, width, height);
  if (snapshot.scenarioId === "living-valley") {
    gradient.addColorStop(0, snapshot.overlay === "rainfall" ? "#587f86" : "#718167");
    gradient.addColorStop(0.45, snapshot.overlay === "harvest" ? "#b1a25d" : "#98a27a");
    gradient.addColorStop(1, snapshot.overlay === "food" ? "#a8794f" : "#546f55");
  } else {
    gradient.addColorStop(0, "#6e8178");
    gradient.addColorStop(0.5, "#d2c9ac");
    gradient.addColorStop(1, "#587481");
  }
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);

  context.globalAlpha = 0.2;
  context.strokeStyle = "#f4f1e7";
  context.lineWidth = 1;
  for (let row = 0; row < 12; row += 1) {
    context.beginPath();
    for (let x = 0; x <= width; x += 16) {
      const y = (row / 12) * height + Math.sin((x + row * 41 + snapshot.tick * 2) / 65) * 15;
      if (x === 0) context.moveTo(x, y); else context.lineTo(x, y);
    }
    context.stroke();
  }
  context.globalAlpha = 1;

  if (snapshot.scenarioId === "living-valley") {
    context.strokeStyle = "rgba(41, 92, 106, .76)";
    context.lineWidth = 8;
    context.beginPath();
    context.moveTo(width * 0.05, height * 0.25);
    context.bezierCurveTo(width * 0.24, height * 0.52, width * 0.4, height * 0.42, width * 0.57, height * 0.82);
    context.stroke();
    context.strokeStyle = snapshot.ridge?.raised ? "#6b3e2e" : "rgba(65, 58, 44, .4)";
    context.lineWidth = snapshot.ridge?.raised ? 12 : 4;
    context.beginPath();
    context.moveTo(width * 0.48, height * 0.12);
    context.lineTo(width * 0.5, height * 0.64);
    context.stroke();
  } else {
    context.fillStyle = "rgba(244, 241, 231, .78)";
    context.fillRect(width / 2 - 1, 0, 2, height);
    context.fillStyle = "rgba(24, 33, 28, .78)";
    context.font = "600 13px Segoe UI";
    context.fillText("LUMEN CITY · REELS", 22, 30);
    context.fillText("ORBIT CITY · GAMES", width / 2 + 22, 30);
    for (let i = 0; i < 36; i += 1) {
      const x = ((i * 83) % Math.max(1, width - 50)) + 25;
      const y = ((i * 47) % Math.max(1, height - 90)) + 55;
      context.fillStyle = i % 3 === 0 ? "rgba(24,33,28,.24)" : "rgba(244,241,231,.32)";
      context.fillRect(x, y, 10 + (i % 4) * 4, 8 + (i % 3) * 3);
    }
  }

  context.strokeStyle = "rgba(180, 91, 53, .82)";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(width / 2, 0);
  context.lineTo(width / 2, height);
  context.stroke();
  for (let y = 12; y < height; y += 28) {
    context.beginPath();
    context.moveTo(width / 2 - 5, y);
    context.lineTo(width / 2 + 5, y);
    context.stroke();
  }
}

export function MapCanvas({ snapshot, selectedResidentId, selectedEvent, cameraCue, onSelectResident, onSelectLocation }: MapCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<RendererController>();
  const markers = useRef(new Map<string, HTMLButtonElement>());
  const frameRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 800, height: 480 });
  const cameraInitializedRef = useRef(false);
  const zoomRef = useRef(1);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setSize({ width: Math.floor(entry.contentRect.width), height: Math.floor(entry.contentRect.height) });
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context || typeof context.save !== "function") return;
    rendererRef.current = mountRenderer(canvas, (id, point) => {
      const marker = markers.current.get(id);
      if (marker) marker.style.transform = `translate(${point.x}px, ${point.y}px)`;
    });
    return () => { rendererRef.current?.dispose(); rendererRef.current = undefined; };
  }, []);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const activity = (value: string): ResidentActivity => value.includes("farm") ? "farm" : value.includes("game") ? "game" : value.includes("create") || value.includes("feed") ? "create" : value.includes("shop") ? "shop" : value.includes("repair") ? "hammer" : "walk";
    const rain = snapshot.metrics.find((metric) => metric.id.includes("rainfall"))?.value ?? 4;
    const harvest = snapshot.metrics.find((metric) => metric.id.includes("harvest"))?.value ?? 4;
    const liveTerrain = snapshot.terrain?.map((cell) => ({ id: cell.id, x: cell.x * 10, y: cell.y * 10, elevation: cell.elevation, rainfall: cell.rainfall, moisture: cell.moisture, cropHealth: Math.max(.1, Math.min(1, harvest / 12)),
      biome: (cell.biome === "woodland" ? "forest" : cell.biome === "upland" ? "rock" : "meadow") as "forest" | "rock" | "meadow", ridge: cell.ridge,
      ridgePreview: snapshot.ridge?.previewChoice !== undefined && snapshot.ridge.previewChoice !== "leave-unchanged" && snapshot.ridge.sites.find((site) => site.id === snapshot.ridge?.previewChoice)?.cellIds.includes(cell.id) }));
    const terrain = liveTerrain ?? Array.from({ length: 84 }, (_, index) => ({
      x: (index % 12) * 100 + 50, y: Math.floor(index / 12) * 100 + 50,
      elevation: 12 + ((index * 17 + snapshot.tick) % 28), moisture: Math.max(.1, Math.min(1, rain / 8)), cropHealth: Math.max(.1, Math.min(1, harvest / 12)),
      biome: snapshot.scenarioId === "living-valley" ? ((index % 5 === 0 ? "forest" : index % 4 === 0 ? "field" : "meadow") as "forest" | "field" | "meadow") : "urban" as const,
      ridge: snapshot.ridge?.raised && index % 12 === 5
    }));
    const renderSnapshot: RendererSnapshot = {
      version: 1, id: `${snapshot.scenarioId}-${snapshot.branchId}`, kind: snapshot.scenarioId === "living-valley" ? "valley" : "city-comparison", tick: snapshot.tick, year: snapshot.year,
      tickIntervalMs: snapshot.paused ? 0 : 500,
      worldSize: { width: 1200, height: 700 }, terrain,
      residents: snapshot.residents.map((resident, index) => { const delivery = snapshot.deliveries?.find((item) => item.ownerResidentId === resident.id && item.phase !== "delivered" && item.phase !== "harvest"); const lane = snapshot.scenarioId === "living-valley" ? (index - (snapshot.residents.length - 1) / 2) * 13 : 0; return ({ id: resident.id, name: resident.name, position: { x: snapshot.scenarioId === "living-valley" ? resident.position.x * 1200 + lane : (resident.position.x - (resident.cityId === "city-games" ? .5 : 0)) * 2400, y: resident.position.y * 700 + (index % 2 ? 4 : -4) }, facing: index % 2 ? -1 : 1, activity: activity(resident.activity), activityProgress: (index * .381966 + snapshot.tick * .4) % 1, cityId: resident.cityId,
        activeLoad: delivery ? { id: delivery.id, amount: delivery.amount, phase: delivery.phase as "pickup" | "carry" | "unload" } : undefined, selected: resident.id === selectedResidentId }); }),
      locations: snapshot.scenarioId === "living-valley" ? [
        ...(snapshot.settlements?.map((settlement) => ({ id: settlement.id, name: `${settlement.name} store`, kind: "settlement" as const, position: { x: settlement.x * 10, y: settlement.y * 10 }, rainfall: settlement.rainfall, dailyHarvest: settlement.dailyHarvest, availableFood: settlement.availableFood })) ?? []),
        ...(snapshot.farms?.map((farm) => ({ id: farm.id, name: farm.id.replaceAll("-", " "), kind: "farm" as const, position: { x: farm.x * 10 + 50, y: farm.y * 10 + 50 }, moisture: farm.moisture, dailyHarvest: farm.dailyHarvest, depleted: farm.moisture < .55 })) ?? [])
      ] : [
        { id: "lumen-studio", name: "Lumen creator space", kind: "creator-workspace", position: { x: 260, y: 350 }, cityId: "city-reels" },
        { id: "orbit-studio", name: "Orbit game studio", kind: "game-studio", position: { x: 920, y: 350 }, cityId: "city-games" }
      ],
      cities: snapshot.cities?.map((city, index) => ({ id: city.id, name: city.name, treatment: city.treatment, accent: index ? "#6957a5" : "#cf6c83", population: city.population })),
      conditions: { wind: { x: 1, y: 0 }, waterLevel: Math.max(.2, Math.min(1, rain / 8)), waterFlow: .6, cropHealth: Math.max(.2, Math.min(1, harvest / 12)), smoke: .15, timeOfDay: (snapshot.tick % 24) / 24 },
      ridge: snapshot.ridge ? { visible: snapshot.ridge.raised || (snapshot.ridge.previewChoice !== undefined && snapshot.ridge.previewChoice !== "leave-unchanged"), raised: snapshot.ridge.raised,
        preview: snapshot.ridge.previewChoice !== undefined, label: snapshot.ridge.sites.find((site) => site.id === (snapshot.ridge?.previewChoice ?? snapshot.ridge?.choice))?.name ?? "Ridge site",
        cellIds: snapshot.ridge.sites.find((site) => site.id === (snapshot.ridge?.previewChoice ?? snapshot.ridge?.choice))?.cellIds ?? [] } : undefined
    };
    renderer.render(renderSnapshot);
    if (!cameraInitializedRef.current) { renderer.setCamera({ type: "overview" }); cameraInitializedRef.current = true; }
  }, [snapshot, size, selectedResidentId]);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    renderer.setCamera(snapshot.cameraMode === "automatic" ? { type: "overview" } : { type: "zoom", zoom: 1.35 });
  }, [snapshot.cameraMode]);

  useEffect(() => {
    if (cameraCue) rendererRef.current?.setCamera(cameraCue.command);
  }, [cameraCue]);

  const pick = (event: React.MouseEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current; const renderer = rendererRef.current;
    if (!canvas || !renderer) return;
    const bounds = canvas.getBoundingClientRect();
    const result = renderer.pick({ x: event.clientX - bounds.left, y: event.clientY - bounds.top });
    if (result?.type === "resident") { const resident = snapshot.residents.find((item) => item.id === result.id); if (resident) onSelectResident(resident); }
    else if (result?.type === "location") onSelectLocation?.(result.id);
  };

  const zoom = (event: React.WheelEvent<HTMLCanvasElement>): void => {
    event.preventDefault();
    zoomRef.current = Math.max(.55, Math.min(3, zoomRef.current * (event.deltaY < 0 ? 1.16 : .86)));
    rendererRef.current?.setCamera({ type: "zoom", zoom: zoomRef.current });
  };

  return (
    <div className="map-frame" ref={frameRef} aria-label={`${snapshot.scenarioName} map`}>
      <canvas ref={canvasRef} aria-label="Interactive valley map" onClick={pick} onWheel={zoom} />
      <div className="map-frame__legend">
        <span>{snapshot.overlay}</span>
        <span>Tick {snapshot.tick}</span>
      </div>
      {snapshot.scenarioId === "reels-vs-games" ? snapshot.residents.map((resident) => <button key={resident.id} className={`resident-marker ${selectedResidentId === resident.id ? "resident-marker--selected" : ""}`} ref={(element) => { if (element) markers.current.set(resident.id, element); else markers.current.delete(resident.id); }} onClick={() => onSelectResident(resident)} aria-label={`Inspect ${resident.name}, ${resident.activity}`}><span>{resident.name.split(" ").map((part) => part[0]).join("")}</span></button>) : null}
      {selectedEvent ? (
        <span
          className="event-ping"
          style={{ left: `${selectedEvent.position.x * 100}%`, top: `${selectedEvent.position.y * 100}%` }}
          aria-hidden="true"
        />
      ) : null}
      <div className="map-year" aria-hidden="true"><span>{snapshot.year}</span></div>
    </div>
  );
}


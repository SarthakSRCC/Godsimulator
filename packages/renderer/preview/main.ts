import "./styles.css";
import { mountRenderer } from "../src";
import { createComparisonFixture, createPerformanceFixture, createValleyFixture } from "../src/dev/fixtures";
import type { RendererController, RendererSnapshot } from "../src/types";

declare global {
  interface Window {
    omniRenderer: RendererController;
    omniSnapshot: RendererSnapshot;
    omniReady: boolean;
  }
}

const canvas = document.querySelector<HTMLCanvasElement>("#world-canvas");
if (!canvas) throw new Error("Missing #world-canvas");

const renderer = mountRenderer(canvas);
const query = new URLSearchParams(location.search);
let scene: "valley" | "compare" = query.get("scene") === "compare" ? "compare" : "valley";
let tick = Number(query.get("tick") ?? 0);
let dragging = false;
let previousPointer = { x: 0, y: 0 };
const performanceMode = query.get("performance") === "1";

if (query.get("capture") === "1") document.body.classList.add("capture");

function makeSnapshot(): RendererSnapshot {
  if (performanceMode) return createPerformanceFixture(Number(query.get("residents") ?? 50000), tick);
  return scene === "compare" ? createComparisonFixture(tick) : createValleyFixture({ tick });
}

function updateSnapshot(): void {
  window.omniSnapshot = makeSnapshot();
  renderer.render(window.omniSnapshot);
  const year = document.querySelector<HTMLElement>("#capture-year");
  if (year) year.textContent = `YEAR ${window.omniSnapshot.year}`;
}

function cameraPreset(preset: string): void {
  if (preset === "regional") renderer.setCamera({ type: "overview" });
  if (preset === "settlement") renderer.setCamera({ type: "focus-location", locationId: scene === "valley" ? "alder" : "lumen-shops", zoom: 1.85 });
  if (preset === "closeup") renderer.setCamera({ type: "follow-person", personId: scene === "valley" ? "tomas" : "aya", zoom: 4.25 });
  document.querySelectorAll<HTMLButtonElement>("[data-camera]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.camera === preset)));
  const scaleLabel = document.querySelector<HTMLElement>("#scale-label");
  if (scaleLabel) scaleLabel.textContent = preset === "closeup" ? "CLOSE-UP" : preset.toUpperCase();
}

document.querySelectorAll<HTMLButtonElement>("[data-scene]").forEach((button) => {
  button.addEventListener("click", () => {
    scene = button.dataset.scene === "compare" ? "compare" : "valley";
    document.querySelectorAll<HTMLButtonElement>("[data-scene]").forEach((candidate) => candidate.setAttribute("aria-pressed", String(candidate === button)));
    updateSnapshot();
    cameraPreset("regional");
  });
  button.setAttribute("aria-pressed", String(button.dataset.scene === scene));
});

document.querySelectorAll<HTMLButtonElement>("[data-camera]").forEach((button) => button.addEventListener("click", () => cameraPreset(button.dataset.camera ?? "regional")));

canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  const metrics = renderer.getMetrics();
  const current = metrics.detailTier === "regional" ? 0.82 : metrics.detailTier === "settlement" ? 1.85 : 4.25;
  renderer.setCamera({ type: "zoom", zoom: Math.max(0.55, Math.min(5.5, current * Math.exp(-event.deltaY * 0.001))) });
}, { passive: false });

canvas.addEventListener("pointerdown", (event) => {
  dragging = true;
  previousPointer = { x: event.clientX, y: event.clientY };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener("pointermove", (event) => {
  if (!dragging) return;
  renderer.setCamera({ type: "pan", dx: previousPointer.x - event.clientX, dy: previousPointer.y - event.clientY });
  previousPointer = { x: event.clientX, y: event.clientY };
});
canvas.addEventListener("pointerup", (event) => {
  dragging = false;
  canvas.releasePointerCapture(event.pointerId);
});

window.omniRenderer = renderer;
window.omniSnapshot = makeSnapshot();
window.omniReady = false;
renderer.render(window.omniSnapshot);
cameraPreset(query.get("scale") ?? "regional");

setInterval(() => {
  tick += 1;
  updateSnapshot();
}, 1000 / 30);

setInterval(() => {
  const metrics = renderer.getMetrics();
  const fpsLabel = document.querySelector<HTMLElement>("#fps-label");
  if (fpsLabel) fpsLabel.textContent = `${metrics.fps || "—"} FPS`;
}, 750);

requestAnimationFrame(() => requestAnimationFrame(() => { window.omniReady = true; }));

window.addEventListener("beforeunload", () => renderer.dispose(), { once: true });

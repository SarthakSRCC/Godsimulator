import type {
  CameraCommand,
  LocationSnapshot,
  PickResult,
  Point,
  RendererController,
  RendererMetrics,
  RendererSnapshot,
  ResidentSnapshot
} from "./types";

type DetailTier = RendererMetrics["detailTier"];
type CameraState = { x: number; y: number; zoom: number };
type HitRegion = PickResult & { screenX: number; screenY: number; radius: number };

const TAU = Math.PI * 2;
const PALETTE = {
  ink: "#152d2b",
  inkSoft: "#31504b",
  paper: "#f4e9ca",
  meadow: "#8fb46b",
  meadowDark: "#527958",
  field: "#d8b665",
  fieldDry: "#a76e45",
  rock: "#8f8270",
  water: "#4c9fba",
  waterDeep: "#27728e",
  road: "#d9c7a0",
  roof: "#9d5345",
  timber: "#7c5235",
  studio: "#6957a5",
  creator: "#cf6c83",
  shop: "#d8943a",
  smoke: "#d7d2c5",
  warning: "#f1b34a",
  depleted: "#9e533d"
} as const;

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));
const mix = (from: number, to: number, amount: number): number => from + (to - from) * amount;
const ease = (value: number): number => value * value * (3 - 2 * value);
const fract = (value: number): number => value - Math.floor(value);
const hash = (x: number, y: number): number => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, r);
}

function line(ctx: CanvasRenderingContext2D, from: Point, to: Point, width: number, color: string): void {
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.stroke();
}

class WorldRenderer implements RendererController {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private snapshot: Readonly<RendererSnapshot> | null = null;
  private camera: CameraState = { x: 600, y: 360, zoom: 0.82 };
  private targetCamera: CameraState = { ...this.camera };
  private followPersonId: string | null = null;
  private synchronized = true;
  private raf = 0;
  private disposed = false;
  private lastTime = performance.now();
  private hits: HitRegion[] = [];
  private frameTimes: number[] = [];
  private frameIntervals: number[] = [];
  private drawCalls = 0;
  private visibleResidents = 0;
  private resizeObserver: ResizeObserver | null = null;
  private reducedMotion = false;
  private lowPowerFallback = false;

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d", { alpha: false, desynchronized: true });
    if (!context) throw new Error("OmniWorld renderer requires CanvasRenderingContext2D.");
    this.canvas = canvas;
    this.ctx = context;
    this.reducedMotion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    this.lowPowerFallback = (globalThis.navigator?.hardwareConcurrency ?? 8) <= 2;
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
    this.raf = requestAnimationFrame(this.frame);
  }

  render(snapshot: Readonly<RendererSnapshot>): void {
    if (snapshot.version !== 1) throw new Error(`Unsupported renderer snapshot version: ${String(snapshot.version)}`);
    this.snapshot = snapshot;
    if (this.camera.x === 600 && snapshot.worldSize.width !== 1200) {
      this.camera = { x: snapshot.worldSize.width / 2, y: snapshot.worldSize.height / 2, zoom: 0.82 };
      this.targetCamera = { ...this.camera };
    }
  }

  setCamera(command: CameraCommand): void {
    if (!this.snapshot) return;
    if (command.type !== "follow-person") this.followPersonId = null;
    switch (command.type) {
      case "overview":
        this.targetCamera = { x: this.snapshot.worldSize.width / 2, y: this.snapshot.worldSize.height / 2, zoom: this.overviewZoom(this.snapshot) };
        break;
      case "pan":
        this.targetCamera.x += command.dx / this.targetCamera.zoom;
        this.targetCamera.y += command.dy / this.targetCamera.zoom;
        break;
      case "zoom":
        this.targetCamera.zoom = clamp(command.zoom, 0.55, 5.5);
        if (command.anchor) {
          this.targetCamera.x = command.anchor.x;
          this.targetCamera.y = command.anchor.y;
        }
        break;
      case "follow-person": {
        const person = this.snapshot.residents.find((candidate) => candidate.id === command.personId);
        if (person) {
          this.followPersonId = person.id;
          this.targetCamera = { x: person.position.x, y: person.position.y, zoom: command.zoom ?? 4.1 };
        }
        break;
      }
      case "focus-location": {
        const location = this.snapshot.locations.find((candidate) => candidate.id === command.locationId);
        if (location) this.targetCamera = { x: location.position.x, y: location.position.y, zoom: command.zoom ?? 2.05 };
        break;
      }
      case "focus-point":
        this.targetCamera = { x: command.point.x, y: command.point.y, zoom: command.zoom ?? this.targetCamera.zoom };
        break;
      case "comparison":
        this.synchronized = command.synchronized;
        break;
    }
  }

  pick(screenPoint: Point): PickResult | null {
    for (let index = this.hits.length - 1; index >= 0; index -= 1) {
      const hit = this.hits[index];
      if (!hit) continue;
      if (Math.hypot(hit.screenX - screenPoint.x, hit.screenY - screenPoint.y) <= hit.radius) {
        const { screenX: _screenX, screenY: _screenY, radius: _radius, ...result } = hit;
        return result;
      }
    }
    const world = this.screenToWorld(screenPoint);
    return { type: "terrain", id: `terrain-${Math.round(world.x)}-${Math.round(world.y)}`, name: "Terrain", worldPoint: world };
  }

  getMetrics(): RendererMetrics {
    const sorted = [...this.frameTimes].sort((a, b) => a - b);
    const average = sorted.length ? sorted.reduce((sum, value) => sum + value, 0) / sorted.length : 0;
    const averageInterval = this.frameIntervals.length ? this.frameIntervals.reduce((sum, value) => sum + value, 0) / this.frameIntervals.length : 0;
    const p95 = sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)] ?? 0;
    return {
      backend: "canvas2d",
      fallback: this.lowPowerFallback ? "canvas2d-no-shadows" : "none",
      frameCount: sorted.length,
      averageFrameMs: Number(average.toFixed(3)),
      p95FrameMs: Number(p95.toFixed(3)),
      fps: averageInterval > 0 ? Number((1000 / averageInterval).toFixed(1)) : 0,
      drawCalls: this.drawCalls,
      visibleResidents: this.visibleResidents,
      detailTier: this.detailTier()
    };
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.hits = [];
    this.snapshot = null;
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const ratio = Math.min(globalThis.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(rect.width * ratio));
    const height = Math.max(1, Math.round(rect.height * ratio));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
  }

  private readonly frame = (now: number): void => {
    if (this.disposed) return;
    const start = performance.now();
    const interval = now - this.lastTime;
    const dt = clamp(interval / 1000, 0, 0.05);
    this.lastTime = now;
    if (interval > 0 && interval < 250) {
      this.frameIntervals.push(interval);
      if (this.frameIntervals.length > 600) this.frameIntervals.shift();
    }
    this.updateCamera(dt);
    this.draw(now / 1000);
    const elapsed = performance.now() - start;
    this.frameTimes.push(elapsed);
    if (this.frameTimes.length > 600) this.frameTimes.shift();
    this.raf = requestAnimationFrame(this.frame);
  };

  private updateCamera(dt: number): void {
    if (this.snapshot && this.followPersonId) {
      const person = this.snapshot.residents.find((candidate) => candidate.id === this.followPersonId);
      if (person) {
        this.targetCamera.x = person.position.x;
        this.targetCamera.y = person.position.y;
      }
    }
    const amount = this.reducedMotion ? 1 : 1 - Math.exp(-dt * 6.5);
    this.camera.x = mix(this.camera.x, this.targetCamera.x, amount);
    this.camera.y = mix(this.camera.y, this.targetCamera.y, amount);
    this.camera.zoom = mix(this.camera.zoom, this.targetCamera.zoom, amount);
  }

  private detailTier(): DetailTier {
    if (this.camera.zoom < 1.28) return "regional";
    if (this.camera.zoom < 2.75) return "settlement";
    return "close-up";
  }

  private overviewZoom(snapshot: Readonly<RendererSnapshot>): number {
    const availableWidth = snapshot.kind === "city-comparison" ? (this.canvas.clientWidth - 8) / 2 : this.canvas.clientWidth;
    return clamp(Math.min(availableWidth / snapshot.worldSize.width, this.canvas.clientHeight / snapshot.worldSize.height) * 0.93, 0.55, 1.2);
  }

  private draw(time: number): void {
    const snapshot = this.snapshot;
    if (!snapshot) {
      this.ctx.fillStyle = PALETTE.ink;
      this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      return;
    }
    const ratio = this.canvas.width / Math.max(1, this.canvas.clientWidth);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.ctx.imageSmoothingEnabled = true;
    this.hits = [];
    this.drawCalls = 0;
    this.visibleResidents = 0;
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    this.drawAtmosphere(width, height, snapshot.conditions.timeOfDay);
    if (snapshot.kind === "city-comparison") this.drawComparison(snapshot, time, width, height);
    else this.drawValley(snapshot, time, { x: 0, y: 0, width, height });
    this.drawVignette(width, height);
  }

  private drawAtmosphere(width: number, height: number, timeOfDay: number): void {
    const daylight = clamp(Math.sin(timeOfDay * Math.PI), 0.18, 1);
    const gradient = this.ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, daylight > 0.35 ? "#8bc5cf" : "#354b67");
    gradient.addColorStop(0.56, daylight > 0.35 ? "#c8d7b3" : "#687065");
    gradient.addColorStop(1, "#5f795d");
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(0, 0, width, height);
  }

  private drawValley(snapshot: Readonly<RendererSnapshot>, time: number, viewport: { x: number; y: number; width: number; height: number }): void {
    this.ctx.save();
    this.ctx.beginPath();
    this.ctx.rect(viewport.x, viewport.y, viewport.width, viewport.height);
    this.ctx.clip();
    this.applyWorldTransform(viewport);
    this.drawGround(snapshot, time);
    this.drawRiver(snapshot, time);
    this.drawRidge(snapshot);
    this.drawRoads(snapshot);
    this.drawFields(snapshot, time);
    this.drawLocations(snapshot, time);
    this.drawResidents(snapshot, time);
    this.drawWorldLabels(snapshot);
    this.ctx.restore();
  }

  private drawComparison(snapshot: Readonly<RendererSnapshot>, time: number, width: number, height: number): void {
    const gap = 8;
    const half = (width - gap) / 2;
    const cities = snapshot.cities ?? [];
    for (let index = 0; index < 2; index += 1) {
      const city = cities[index];
      const viewport = { x: index * (half + gap), y: 0, width: half, height };
      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.rect(viewport.x, viewport.y, viewport.width, viewport.height);
      this.ctx.clip();
      this.applyWorldTransform(viewport, this.synchronized ? undefined : index === 0 ? -45 : 45);
      this.drawCityGround(index, snapshot, time);
      this.drawCityRoads();
      this.drawCityBlocks(index, snapshot, time);
      this.drawResidents(snapshot, time, city?.id);
      this.ctx.restore();
      this.drawCityHeader(viewport, city?.name ?? `City ${index + 1}`, city?.treatment ?? "Comparison", city?.accent ?? PALETTE.warning);
    }
    this.ctx.fillStyle = "rgba(13, 33, 34, 0.88)";
    this.ctx.fillRect(half, 0, gap, height);
    this.drawCalls += 1;
  }

  private applyWorldTransform(viewport: { x: number; y: number; width: number; height: number }, xOffset = 0): void {
    this.ctx.translate(viewport.x + viewport.width / 2, viewport.y + viewport.height / 2);
    this.ctx.scale(this.camera.zoom, this.camera.zoom);
    this.ctx.translate(-this.camera.x + xOffset, -this.camera.y);
  }

  private worldToScreen(point: Point, viewport?: { x: number; y: number; width: number; height: number }): Point {
    const target = viewport ?? { x: 0, y: 0, width: this.canvas.clientWidth, height: this.canvas.clientHeight };
    return {
      x: target.x + target.width / 2 + (point.x - this.camera.x) * this.camera.zoom,
      y: target.y + target.height / 2 + (point.y - this.camera.y) * this.camera.zoom
    };
  }

  private screenToWorld(point: Point): Point {
    return {
      x: this.camera.x + (point.x - this.canvas.clientWidth / 2) / this.camera.zoom,
      y: this.camera.y + (point.y - this.canvas.clientHeight / 2) / this.camera.zoom
    };
  }

  private drawGround(snapshot: Readonly<RendererSnapshot>, time: number): void {
    const { width, height } = snapshot.worldSize;
    this.ctx.fillStyle = "#6f925f";
    this.ctx.fillRect(0, 0, width, height);
    const tier = this.detailTier();
    const cell = tier === "regional" ? 36 : 24;
    for (let y = 0; y < height; y += cell) {
      for (let x = 0; x < width; x += cell) {
        const moisture = hash(x / cell, y / cell + 7);
        const elevation = hash(x / cell + 19, y / cell);
        const light = 38 + moisture * 10 + elevation * 6;
        this.ctx.fillStyle = `hsl(${86 + moisture * 17} 27% ${light}%)`;
        this.ctx.fillRect(x, y, cell + 1, cell + 1);
      }
    }
    if (tier !== "regional") this.drawVegetation(snapshot, time);
    this.drawCalls += Math.ceil(width / cell) * Math.ceil(height / cell);
  }

  private drawVegetation(snapshot: Readonly<RendererSnapshot>, time: number): void {
    const wind = snapshot.conditions.wind;
    const sway = this.reducedMotion ? 0 : Math.sin(time * 2.2) * (wind.x * 5 + wind.y * 2);
    for (let index = 0; index < 76; index += 1) {
      const x = 50 + hash(index, 2) * (snapshot.worldSize.width - 100);
      const y = 55 + hash(index, 8) * (snapshot.worldSize.height - 110);
      if (x > 400 && x < 800 && y > 260 && y < 570) continue;
      const scale = 0.7 + hash(index, 5) * 0.7;
      line(this.ctx, { x, y: y + 5 }, { x: x + sway * scale, y: y - 17 * scale }, 3.2, PALETTE.timber);
      this.ctx.fillStyle = index % 3 === 0 ? "#345f4d" : "#467454";
      this.ctx.beginPath();
      this.ctx.ellipse(x + sway * scale, y - 21 * scale, 9 * scale, 14 * scale, sway * 0.025, 0, TAU);
      this.ctx.fill();
    }
    this.drawCalls += 152;
  }

  private drawRiver(snapshot: Readonly<RendererSnapshot>, time: number): void {
    const level = clamp(snapshot.conditions.waterLevel, 0, 1);
    const width = 14 + level * 35;
    const depleted = level < 0.35;
    const path = new Path2D();
    path.moveTo(70, -20);
    path.bezierCurveTo(230, 130, 330, 145, 430, 276);
    path.bezierCurveTo(530, 410, 670, 378, 790, 515);
    path.bezierCurveTo(900, 650, 1060, 600, 1190, 760);
    this.ctx.lineCap = "round";
    this.ctx.strokeStyle = depleted ? "#b9895f" : "#d4d2a2";
    this.ctx.lineWidth = width + 12;
    this.ctx.stroke(path);
    this.ctx.strokeStyle = depleted ? "#6e93a0" : PALETTE.water;
    this.ctx.lineWidth = width;
    this.ctx.stroke(path);
    this.ctx.setLineDash([16, 22]);
    this.ctx.lineDashOffset = -(time * 24 * snapshot.conditions.waterFlow) % 38;
    this.ctx.strokeStyle = depleted ? "rgba(228,235,219,.45)" : "rgba(231,248,237,.72)";
    this.ctx.lineWidth = Math.max(2, width * 0.12);
    this.ctx.stroke(path);
    this.ctx.setLineDash([]);
    this.drawCalls += 3;
  }

  private drawRidge(snapshot: Readonly<RendererSnapshot>): void {
    if (!snapshot.ridge?.visible) return;
    const raised = snapshot.ridge.raised;
    const points = [
      { x: 220, y: 250 }, { x: 315, y: 190 }, { x: 430, y: 222 }, { x: 535, y: 160 },
      { x: 650, y: 205 }, { x: 770, y: 145 }, { x: 905, y: 218 }, { x: 1010, y: 185 }
    ];
    this.ctx.beginPath();
    this.ctx.moveTo(points[0]!.x, points[0]!.y + 45);
    for (const point of points) this.ctx.lineTo(point.x, point.y - (raised ? 34 : 0));
    this.ctx.lineTo(points.at(-1)!.x, points.at(-1)!.y + 45);
    this.ctx.closePath();
    const gradient = this.ctx.createLinearGradient(0, 130, 0, 300);
    gradient.addColorStop(0, raised ? "#a09178" : "#849069");
    gradient.addColorStop(1, raised ? "#5f6657" : "#60775a");
    this.ctx.fillStyle = gradient;
    this.ctx.fill();
    this.ctx.strokeStyle = raised ? "#ead4a5" : "#a9b58a";
    this.ctx.lineWidth = 4;
    this.ctx.stroke();
    this.drawCalls += 2;
  }

  private drawRoads(snapshot: Readonly<RendererSnapshot>): void {
    const tier = this.detailTier();
    const roads: Point[][] = [
      [{ x: 300, y: 410 }, { x: 440, y: 480 }, { x: 610, y: 455 }, { x: 790, y: 525 }, { x: 930, y: 480 }],
      [{ x: 530, y: 610 }, { x: 610, y: 455 }, { x: 690, y: 340 }],
      [{ x: 440, y: 480 }, { x: 375, y: 585 }]
    ];
    for (const road of roads) {
      this.ctx.beginPath();
      road.forEach((point, index) => index === 0 ? this.ctx.moveTo(point.x, point.y) : this.ctx.lineTo(point.x, point.y));
      this.ctx.strokeStyle = "rgba(82,70,48,.28)";
      this.ctx.lineWidth = tier === "regional" ? 9 : 17;
      this.ctx.stroke();
      this.ctx.strokeStyle = PALETTE.road;
      this.ctx.lineWidth -= 4;
      this.ctx.stroke();
      this.drawCalls += 2;
    }
  }

  private drawFields(snapshot: Readonly<RendererSnapshot>, time: number): void {
    const depleted = snapshot.conditions.cropHealth < 0.38;
    const tier = this.detailTier();
    const fields = [
      { x: 338, y: 493, w: 118, h: 82, angle: 0.1 },
      { x: 710, y: 515, w: 145, h: 94, angle: -0.08 },
      { x: 820, y: 375, w: 105, h: 72, angle: 0.14 }
    ];
    for (const field of fields) {
      this.ctx.save();
      this.ctx.translate(field.x, field.y);
      this.ctx.rotate(field.angle);
      roundedRect(this.ctx, -field.w / 2, -field.h / 2, field.w, field.h, 7);
      this.ctx.fillStyle = depleted ? "#9c724d" : PALETTE.field;
      this.ctx.fill();
      if (tier !== "regional") {
        const rows = depleted ? 4 : 8;
        for (let row = 0; row < rows; row += 1) {
          const y = -field.h / 2 + 10 + row * ((field.h - 20) / Math.max(1, rows - 1));
          const sway = this.reducedMotion ? 0 : Math.sin(time * 2 + row) * snapshot.conditions.wind.x * 2;
          line(this.ctx, { x: -field.w / 2 + 7, y }, { x: field.w / 2 - 7 + sway, y }, 2, depleted ? "#6f543b" : "#77934d");
        }
      }
      this.ctx.restore();
      this.drawCalls += tier === "regional" ? 1 : 9;
    }
  }

  private drawLocations(snapshot: Readonly<RendererSnapshot>, time: number, cityId?: string): void {
    for (const location of snapshot.locations) {
      if (location.cityId !== cityId) continue;
      this.drawLocation(location, time, snapshot.conditions.wind);
    }
  }

  private drawLocation(location: Readonly<LocationSnapshot>, time: number, wind: Point): void {
    const tier = this.detailTier();
    if (tier === "regional") {
      this.ctx.fillStyle = location.kind === "settlement" ? PALETTE.paper : PALETTE.roof;
      this.ctx.beginPath();
      this.ctx.arc(location.position.x, location.position.y, location.kind === "settlement" ? 10 : 6, 0, TAU);
      this.ctx.fill();
      this.drawCalls += 1;
    } else if (location.kind === "farm") {
      this.drawBarn(location.position.x, location.position.y, location.depleted ?? false, time, wind);
    } else {
      const color = location.kind === "workshop" ? PALETTE.timber : PALETTE.roof;
      this.drawHouse(location.position.x, location.position.y, color, location.name, tier === "close-up");
      if (location.kind === "workshop") this.drawSmoke(location.position.x + 21, location.position.y - 38, time, wind, 0.75);
    }
    const screen = this.worldToScreen(location.position);
    this.hits.push({ type: "location", id: location.id, name: location.name, worldPoint: location.position, cityId: location.cityId, screenX: screen.x, screenY: screen.y, radius: Math.max(14, 24 * this.camera.zoom) });
  }

  private drawHouse(x: number, y: number, color: string, label: string, detailed: boolean): void {
    this.ctx.fillStyle = "rgba(26,39,34,.2)";
    this.ctx.beginPath();
    this.ctx.ellipse(x + 8, y + 15, 38, 14, 0, 0, TAU);
    this.ctx.fill();
    this.ctx.fillStyle = "#eadbb8";
    this.ctx.fillRect(x - 27, y - 18, 54, 37);
    this.ctx.fillStyle = color;
    this.ctx.beginPath();
    this.ctx.moveTo(x - 35, y - 17);
    this.ctx.lineTo(x, y - 45);
    this.ctx.lineTo(x + 35, y - 17);
    this.ctx.closePath();
    this.ctx.fill();
    this.ctx.fillStyle = PALETTE.inkSoft;
    this.ctx.fillRect(x - 7, y - 2, 14, 21);
    if (detailed) {
      this.ctx.fillStyle = "#7eb9bd";
      this.ctx.fillRect(x - 20, y - 8, 9, 10);
      this.ctx.fillRect(x + 11, y - 8, 9, 10);
    }
    this.drawCalls += detailed ? 8 : 5;
  }

  private drawBarn(x: number, y: number, depleted: boolean, time: number, wind: Point): void {
    this.drawHouse(x, y, depleted ? PALETTE.depleted : "#b96646", depleted ? "LOW YIELD" : "TERRACE FARM", this.detailTier() === "close-up");
    if (!depleted) this.drawSmoke(x + 21, y - 34, time, wind, 0.35);
  }

  private drawSmoke(x: number, y: number, time: number, wind: Point, amount: number): void {
    if (this.lowPowerFallback) return;
    for (let index = 0; index < 5; index += 1) {
      const age = fract(time * 0.15 + index * 0.2);
      const drift = age * 45;
      this.ctx.fillStyle = `rgba(224,221,207,${(1 - age) * amount})`;
      this.ctx.beginPath();
      this.ctx.arc(x + wind.x * drift + Math.sin(index * 4) * 3, y - drift + wind.y * drift * 0.3, 4 + age * 9, 0, TAU);
      this.ctx.fill();
    }
    this.drawCalls += 5;
  }

  private drawSign(x: number, y: number, label: string): void {
    this.ctx.font = "700 9px ui-monospace, monospace";
    const width = this.ctx.measureText(label.toUpperCase()).width + 12;
    roundedRect(this.ctx, x - width / 2, y, width, 18, 3);
    this.ctx.fillStyle = "rgba(21,45,43,.9)";
    this.ctx.fill();
    this.ctx.fillStyle = PALETTE.paper;
    this.ctx.textAlign = "center";
    this.ctx.fillText(label.toUpperCase(), x, y + 12);
  }

  private drawResidents(snapshot: Readonly<RendererSnapshot>, time: number, cityId?: string): void {
    const tier = this.detailTier();
    const residents = snapshot.residents.filter((resident) => resident.cityId === cityId);
    if (tier === "regional" && residents.length > 3000) {
      const bins = new Uint16Array(60 * 36);
      for (const resident of residents) {
        const column = clamp(Math.floor(resident.position.x / 20), 0, 59);
        const row = clamp(Math.floor(resident.position.y / 20), 0, 35);
        bins[row * 60 + column] = Math.min(65535, (bins[row * 60 + column] ?? 0) + 1);
      }
      for (let index = 0; index < bins.length; index += 1) {
        const count = bins[index] ?? 0;
        if (count === 0) continue;
        const x = (index % 60) * 20 + 10;
        const y = Math.floor(index / 60) * 20 + 10;
        const radius = Math.min(7, 1.5 + Math.sqrt(count) * 0.7);
        this.ctx.fillStyle = `rgba(244,233,202,${Math.min(0.9, 0.28 + count * 0.04)})`;
        this.ctx.beginPath();
        this.ctx.arc(x, y, radius, 0, TAU);
        this.ctx.fill();
        this.drawCalls += 1;
      }
      this.visibleResidents += residents.length;
      return;
    }
    for (const resident of residents) {
      if (tier === "regional") {
        this.ctx.fillStyle = "#f2d5a5";
        this.ctx.beginPath();
        this.ctx.arc(resident.position.x, resident.position.y, 3.5, 0, TAU);
        this.ctx.fill();
        this.drawCalls += 1;
      } else {
        this.drawResident(resident, time, tier);
      }
      this.visibleResidents += 1;
      const screen = this.worldToScreen(resident.position);
      this.hits.push({ type: "resident", id: resident.id, name: resident.name, worldPoint: resident.position, cityId: resident.cityId, screenX: screen.x, screenY: screen.y, radius: Math.max(10, 14 * this.camera.zoom) });
    }
  }

  private drawResident(resident: Readonly<ResidentSnapshot>, time: number, tier: DetailTier): void {
    const scale = tier === "close-up" ? 1.15 : 0.85;
    const x = resident.position.x;
    const y = resident.position.y;
    const progress = fract(resident.activityProgress + time * (resident.activity === "walk" ? 0.75 : 0.38));
    const phase = progress * TAU;
    const facing = resident.facing;
    const walking = resident.activity === "walk";
    const hammering = resident.activity === "hammer" || resident.activity === "farm";
    const stride = walking ? Math.sin(phase) * 8 : 0;
    const bounce = walking ? Math.abs(Math.sin(phase)) * 2 : hammering ? Math.sin(phase) * 1.2 : 0;
    const hip = { x, y: y - 17 * scale - bounce };
    const chest = { x: x + (hammering ? facing * 2 : 0), y: y - 34 * scale - bounce };
    const head = { x: chest.x, y: chest.y - 12 * scale };
    const leftFoot = { x: x + stride * scale, y };
    const rightFoot = { x: x - stride * scale, y };
    const leftKnee = { x: mix(hip.x, leftFoot.x, 0.48) - stride * 0.12, y: mix(hip.y, leftFoot.y, 0.48) - Math.max(0, -Math.sin(phase)) * 4 };
    const rightKnee = { x: mix(hip.x, rightFoot.x, 0.48) + stride * 0.12, y: mix(hip.y, rightFoot.y, 0.48) - Math.max(0, Math.sin(phase)) * 4 };
    line(this.ctx, hip, leftKnee, 4 * scale, "#3b5561");
    line(this.ctx, leftKnee, leftFoot, 3.5 * scale, "#2f3d43");
    line(this.ctx, hip, rightKnee, 4 * scale, "#3b5561");
    line(this.ctx, rightKnee, rightFoot, 3.5 * scale, "#2f3d43");
    line(this.ctx, { x: leftFoot.x - facing * 2, y: leftFoot.y }, { x: leftFoot.x + facing * 4, y: leftFoot.y }, 3, "#273738");
    line(this.ctx, { x: rightFoot.x - facing * 2, y: rightFoot.y }, { x: rightFoot.x + facing * 4, y: rightFoot.y }, 3, "#273738");
    line(this.ctx, hip, chest, 9 * scale, resident.cityId ? "#526a87" : "#8b4e3f");
    if (hammering) this.drawToolAction(chest, resident, phase, scale);
    else this.drawWalkingArms(chest, phase, stride, scale);
    line(this.ctx, chest, { x: head.x, y: head.y + 5 * scale }, 4 * scale, "#d5a878");
    this.ctx.fillStyle = "#e1b07d";
    this.ctx.beginPath();
    this.ctx.arc(head.x, head.y, 6.3 * scale, 0, TAU);
    this.ctx.fill();
    this.ctx.fillStyle = "#4a342c";
    this.ctx.beginPath();
    this.ctx.arc(head.x - facing * 1.3, head.y - 2, 5.6 * scale, Math.PI, TAU);
    this.ctx.fill();
    this.drawCalls += hammering ? 18 : 15;
  }

  private drawWalkingArms(chest: Point, phase: number, stride: number, scale: number): void {
    const swing = stride * 0.7;
    const leftElbow = { x: chest.x - swing * 0.55, y: chest.y + 9 * scale };
    const rightElbow = { x: chest.x + swing * 0.55, y: chest.y + 9 * scale };
    line(this.ctx, chest, leftElbow, 3.2 * scale, "#d5a878");
    line(this.ctx, leftElbow, { x: leftElbow.x - swing * 0.35, y: leftElbow.y + 8 * scale }, 2.7 * scale, "#d5a878");
    line(this.ctx, chest, rightElbow, 3.2 * scale, "#d5a878");
    line(this.ctx, rightElbow, { x: rightElbow.x + swing * 0.35, y: rightElbow.y + 8 * scale }, 2.7 * scale, "#d5a878");
    void phase;
  }

  private drawToolAction(chest: Point, resident: Readonly<ResidentSnapshot>, phase: number, scale: number): void {
    const facing = resident.facing;
    const strike = (Math.cos(phase) + 1) / 2;
    const arc = ease(strike);
    const handleAngle = mix(-1.15, 0.45, arc) * facing;
    const pivot = { x: chest.x + facing * 5 * scale, y: chest.y + 6 * scale };
    const handA = { x: pivot.x + Math.sin(handleAngle) * 6 * scale, y: pivot.y - Math.cos(handleAngle) * 6 * scale };
    const handB = { x: pivot.x + Math.sin(handleAngle) * 12 * scale, y: pivot.y - Math.cos(handleAngle) * 12 * scale };
    const toolEnd = { x: pivot.x + Math.sin(handleAngle) * 29 * scale, y: pivot.y - Math.cos(handleAngle) * 29 * scale };
    const elbowA = { x: mix(chest.x, handA.x, 0.55) - facing * 5, y: mix(chest.y, handA.y, 0.55) + 4 };
    const elbowB = { x: mix(chest.x, handB.x, 0.55) + facing * 4, y: mix(chest.y, handB.y, 0.55) + 6 };
    line(this.ctx, chest, elbowA, 3.2 * scale, "#d5a878");
    line(this.ctx, elbowA, handA, 2.8 * scale, "#d5a878");
    line(this.ctx, chest, elbowB, 3.2 * scale, "#d5a878");
    line(this.ctx, elbowB, handB, 2.8 * scale, "#d5a878");
    line(this.ctx, pivot, toolEnd, 2.6 * scale, PALETTE.timber);
    const perpendicular = { x: Math.cos(handleAngle) * 6 * scale, y: Math.sin(handleAngle) * 6 * scale };
    line(this.ctx, { x: toolEnd.x - perpendicular.x, y: toolEnd.y - perpendicular.y }, { x: toolEnd.x + perpendicular.x, y: toolEnd.y + perpendicular.y }, 4 * scale, "#4c5550");
    if (strike > 0.92) {
      this.ctx.strokeStyle = "rgba(244,233,202,.72)";
      this.ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i += 1) {
        this.ctx.beginPath();
        this.ctx.moveTo(toolEnd.x, toolEnd.y);
        this.ctx.lineTo(toolEnd.x + facing * (8 + i * 3), toolEnd.y - 4 + i * 5);
        this.ctx.stroke();
      }
    }
  }

  private drawWorldLabels(snapshot: Readonly<RendererSnapshot>): void {
    const tier = this.detailTier();
    if (tier === "close-up") return;
    if (snapshot.ridge?.visible) this.drawWorldBadge(615, snapshot.ridge.raised ? 100 : 135, snapshot.ridge.label, snapshot.ridge.raised ? PALETTE.warning : "#d8e0b0");
    if (snapshot.conditions.waterLevel < 0.35) this.drawWorldBadge(755, 478, "DEPLETED CHANNEL · 28%", "#f0b17c");
    if (snapshot.conditions.cropHealth < 0.38) this.drawWorldBadge(785, 610, "CROP STRESS · LOW YIELD", "#f0b17c");
    if (tier === "regional") {
      this.drawWorldBadge(585, 430, "ALDER CROSSING", PALETTE.paper);
      this.drawWorldBadge(865, 300, "DUNMERE", PALETTE.paper);
    }
  }

  private drawWorldBadge(x: number, y: number, label: string, color: string): void {
    this.ctx.font = "700 10px ui-monospace, monospace";
    const width = this.ctx.measureText(label).width + 18;
    roundedRect(this.ctx, x - width / 2, y - 12, width, 22, 4);
    this.ctx.fillStyle = "rgba(19,42,40,.9)";
    this.ctx.fill();
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = 1;
    this.ctx.stroke();
    this.ctx.fillStyle = color;
    this.ctx.textAlign = "center";
    this.ctx.fillText(label, x, y + 3);
    this.drawCalls += 3;
  }

  private drawCityGround(index: number, snapshot: Readonly<RendererSnapshot>, time: number): void {
    this.ctx.fillStyle = index === 0 ? "#809d79" : "#76918a";
    this.ctx.fillRect(0, 0, snapshot.worldSize.width, snapshot.worldSize.height);
    const grid = 80;
    for (let y = 0; y < snapshot.worldSize.height; y += grid) {
      for (let x = 0; x < snapshot.worldSize.width; x += grid) {
        this.ctx.fillStyle = `rgba(255,255,255,${0.018 + hash(x, y) * 0.035})`;
        this.ctx.fillRect(x + 2, y + 2, grid - 4, grid - 4);
      }
    }
    this.drawSmoke(825, 250, time, snapshot.conditions.wind, snapshot.conditions.smoke);
    this.drawCalls += 80;
  }

  private drawCityRoads(): void {
    this.ctx.strokeStyle = "#596967";
    this.ctx.lineWidth = 48;
    const roads = [[{ x: 0, y: 390 }, { x: 1200, y: 390 }], [{ x: 500, y: 0 }, { x: 500, y: 720 }], [{ x: 920, y: 0 }, { x: 920, y: 720 }]];
    for (const road of roads) {
      line(this.ctx, road[0]!, road[1]!, 48, "#596967");
      line(this.ctx, road[0]!, road[1]!, 2, "#d6c9a4");
    }
    this.drawCalls += 6;
  }

  private drawCityBlocks(index: number, snapshot: Readonly<RendererSnapshot>, time: number): void {
    const buildings = [
      { x: 260, y: 270, w: 130, h: 100, kind: "home", label: "HOMES" },
      { x: 700, y: 270, w: 145, h: 105, kind: "shop", label: "MARKET SHOPS" },
      { x: 275, y: 535, w: 160, h: 108, kind: index === 0 ? "creator" : "studio", label: index === 0 ? "CREATOR LOFT" : "GAME STUDIO" },
      { x: 720, y: 535, w: 135, h: 95, kind: "home", label: "COURTYARD HOMES" },
      { x: 1040, y: 250, w: 110, h: 90, kind: "shop", label: "NIGHT SHOPS" }
    ];
    for (const building of buildings) this.drawCityBuilding(building.x, building.y, building.w, building.h, building.kind, building.label);
    if (index === 0) {
      const pulse = 0.55 + Math.sin(time * 2.2) * 0.2;
      this.ctx.fillStyle = `rgba(234,121,153,${pulse})`;
      this.ctx.fillRect(220, 440, 110, 6);
    } else {
      this.ctx.fillStyle = "rgba(142,127,214,.75)";
      for (let i = 0; i < 4; i += 1) this.ctx.fillRect(220 + i * 28, 440, 18, 6 + Math.sin(time * 2 + i) * 3);
    }
    const cityId = snapshot.cities?.[index]?.id;
    const viewport = { x: index * ((this.canvas.clientWidth - 8) / 2 + 8), y: 0, width: (this.canvas.clientWidth - 8) / 2, height: this.canvas.clientHeight };
    for (const location of snapshot.locations) {
      if (location.cityId !== cityId) continue;
      const screen = this.worldToScreen(location.position, viewport);
      this.hits.push({ type: "location", id: location.id, name: location.name, worldPoint: location.position, cityId: location.cityId, screenX: screen.x, screenY: screen.y, radius: Math.max(18, 45 * this.camera.zoom) });
    }
  }

  private drawCityBuilding(x: number, y: number, width: number, height: number, kind: string, label: string): void {
    const color = kind === "studio" ? PALETTE.studio : kind === "creator" ? PALETTE.creator : kind === "shop" ? PALETTE.shop : "#c9b798";
    this.ctx.fillStyle = "rgba(18,35,34,.24)";
    roundedRect(this.ctx, x - width / 2 + 10, y - height / 2 + 14, width, height, 8);
    this.ctx.fill();
    this.ctx.fillStyle = color;
    roundedRect(this.ctx, x - width / 2, y - height / 2, width, height, 7);
    this.ctx.fill();
    this.ctx.fillStyle = "rgba(245,236,208,.78)";
    const windows = Math.max(2, Math.floor(width / 30));
    for (let windowIndex = 0; windowIndex < windows; windowIndex += 1) {
      this.ctx.fillRect(x - width / 2 + 12 + windowIndex * 28, y - 17, 13, 18);
    }
    this.drawSign(x, y + height / 2 + 8, label);
    this.drawCalls += windows + 4;
  }

  private drawCityHeader(viewport: { x: number; y: number; width: number; height: number }, name: string, treatment: string, accent: string): void {
    const x = viewport.x + 22;
    const y = viewport.y + 20;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    roundedRect(this.ctx, x, y, Math.min(260, viewport.width - 44), 59, 8);
    this.ctx.fillStyle = "rgba(17,38,37,.87)";
    this.ctx.fill();
    this.ctx.fillStyle = accent;
    this.ctx.fillRect(x, y, 4, 59);
    this.ctx.textAlign = "left";
    this.ctx.fillStyle = PALETTE.paper;
    this.ctx.font = "700 16px Georgia, serif";
    this.ctx.fillText(name, x + 16, y + 24);
    this.ctx.fillStyle = "rgba(244,233,202,.72)";
    this.ctx.font = "700 9px ui-monospace, monospace";
    this.ctx.fillText(treatment.toUpperCase(), x + 16, y + 44);
    this.drawCalls += 4;
  }

  private drawVignette(width: number, height: number): void {
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    const ratio = this.canvas.width / Math.max(1, this.canvas.clientWidth);
    this.ctx.scale(ratio, ratio);
    const gradient = this.ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.35, width / 2, height / 2, Math.max(width, height) * 0.72);
    gradient.addColorStop(0, "rgba(8,25,24,0)");
    gradient.addColorStop(1, "rgba(8,25,24,.22)");
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(0, 0, width, height);
    this.drawCalls += 1;
  }
}

/** Mounts an isolated renderer on a caller-owned canvas. The caller retains snapshot ownership. */
export function mountRenderer(canvas: HTMLCanvasElement): RendererController {
  return new WorldRenderer(canvas);
}

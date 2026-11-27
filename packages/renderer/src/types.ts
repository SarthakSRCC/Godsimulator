export interface Point {
  readonly x: number;
  readonly y: number;
}

export type WorldKind = "valley" | "city-comparison";
export type ResidentActivity = "walk" | "farm" | "hammer" | "create" | "shop" | "game" | "rest";

export interface TerrainCell extends Point {
  readonly id?: string;
  readonly elevation: number;
  readonly rainfall?: number;
  readonly moisture: number;
  readonly cropHealth: number;
  readonly biome: "meadow" | "forest" | "field" | "rock" | "urban";
  readonly ridge?: boolean;
  readonly ridgePreview?: boolean;
}

export interface ResidentSnapshot {
  readonly id: string;
  readonly name: string;
  readonly position: Point;
  readonly facing: -1 | 1;
  readonly activity: ResidentActivity;
  readonly activityProgress: number;
  readonly cityId?: string;
  readonly destination?: Point;
  readonly activeLoad?: { readonly id: string; readonly amount: number; readonly phase: "pickup" | "carry" | "unload" };
  readonly selected?: boolean;
}

export interface LocationSnapshot {
  readonly id: string;
  readonly name: string;
  readonly kind: "settlement" | "farm" | "workshop" | "home" | "shop" | "game-studio" | "creator-workspace";
  readonly position: Point;
  readonly cityId?: string;
  readonly depleted?: boolean;
  readonly moisture?: number;
  readonly dailyHarvest?: number;
  readonly rainfall?: number;
  readonly availableFood?: number;
}

export interface CitySnapshot {
  readonly id: string;
  readonly name: string;
  readonly treatment: string;
  readonly accent: string;
  readonly population: number;
}

export interface WorldConditions {
  readonly wind: Point;
  readonly waterLevel: number;
  readonly waterFlow: number;
  readonly cropHealth: number;
  readonly smoke: number;
  readonly timeOfDay: number;
}

export interface RendererSnapshot {
  readonly version: 1;
  readonly id: string;
  readonly kind: WorldKind;
  readonly tick: number;
  readonly year: number;
  /** Expected interval between live gameplay updates. Zero when paused. */
  readonly tickIntervalMs?: number;
  readonly worldSize: { readonly width: number; readonly height: number };
  readonly terrain: readonly TerrainCell[];
  readonly residents: readonly ResidentSnapshot[];
  readonly locations: readonly LocationSnapshot[];
  readonly cities?: readonly CitySnapshot[];
  readonly conditions: WorldConditions;
  readonly ridge?: {
    readonly visible: boolean;
    readonly raised: boolean;
    readonly label: string;
    readonly cellIds?: readonly string[];
    readonly preview?: boolean;
  };
}

export type CameraCommand =
  | { readonly type: "pan"; readonly dx: number; readonly dy: number }
  | { readonly type: "zoom"; readonly zoom: number; readonly anchor?: Point }
  | { readonly type: "overview" }
  | { readonly type: "follow-person"; readonly personId: string; readonly zoom?: number }
  | { readonly type: "focus-location"; readonly locationId: string; readonly zoom?: number }
  | { readonly type: "focus-point"; readonly point: Point; readonly zoom?: number }
  | { readonly type: "comparison"; readonly synchronized: boolean };

export interface PickResult {
  readonly type: "resident" | "location" | "terrain";
  readonly id: string;
  readonly name: string;
  readonly worldPoint: Point;
  readonly cityId?: string;
}

export interface RendererMetrics {
  readonly backend: "canvas2d";
  readonly fallback: "canvas2d-reduced-atmospherics" | "none";
  readonly frameCount: number;
  readonly averageFrameMs: number;
  readonly p95FrameMs: number;
  readonly fps: number;
  readonly drawCalls: number;
  readonly visibleResidents: number;
  readonly detailTier: "regional" | "settlement" | "close-up";
}

export interface RendererController {
  render(snapshot: Readonly<RendererSnapshot>): void;
  setCamera(command: CameraCommand): void;
  pick(screenPoint: Point): PickResult | null;
  getMetrics(): RendererMetrics;
  dispose(): void;
}

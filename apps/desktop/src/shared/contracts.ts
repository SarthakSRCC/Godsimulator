export type ScenarioId = "living-valley" | "reels-vs-games";
export type OverlayId = "terrain" | "rainfall" | "harvest" | "food" | "income" | "leisure" | "participation";
export type SimulationSpeed = 1 | 2 | 4;

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface ResidentSnapshot {
  readonly id: string;
  readonly name: string;
  readonly cityId?: string;
  readonly position: Point;
  readonly age: number;
  readonly household: string;
  readonly activity: string;
  readonly yesterdayIncome: number;
  readonly todayChoices: readonly string[];
  readonly reason: string;
}

export interface HistoricalEventSnapshot {
  readonly id: string;
  readonly tick: number;
  readonly title: string;
  readonly summary: string;
  readonly subjects: readonly string[];
  readonly contributingEventIds: readonly string[];
  readonly position: Point;
  readonly tone: "world" | "people" | "economy" | "intervention";
}

export interface MetricSnapshot {
  readonly id: string;
  readonly label: string;
  readonly unit: string;
  readonly value: number;
  readonly perCapita?: number;
  readonly baselineValue?: number;
}

export interface CitySnapshot {
  readonly id: string;
  readonly name: string;
  readonly treatment: string;
  readonly population: number;
  readonly metrics: readonly MetricSnapshot[];
}

export interface RidgeSnapshot {
  readonly raised: boolean;
  readonly raisedAtTick?: number;
  readonly choice?: RidgeChoiceId;
  readonly checkpointId?: string;
  readonly previewChoice?: RidgeChoiceId;
  readonly baseBranchId: string;
  readonly interventionBranchId: string;
  readonly comparison: readonly MetricSnapshot[];
  readonly sites: readonly RidgeSiteSnapshot[];
}

export type RidgeSiteId = "alder-ridge" | "dunmere-ridge";
export type RidgeChoiceId = RidgeSiteId | "leave-unchanged";

export interface RidgeSiteSnapshot {
  readonly id: RidgeSiteId;
  readonly name: string;
  readonly settlementId: string;
  readonly cellIds: readonly string[];
}

export interface TerrainCellSnapshot extends Point {
  readonly id: string;
  readonly elevation: number;
  readonly rainfall: number;
  readonly moisture: number;
  readonly biome: "grassland" | "woodland" | "river" | "upland";
  readonly ridge: boolean;
}

export interface FarmSnapshot extends Point {
  readonly id: string;
  readonly cellId: string;
  readonly settlementId: string;
  readonly moisture: number;
  readonly dailyHarvest: number;
  readonly fieldInventory: number;
}

export interface DeliverySnapshot extends Point {
  readonly id: string;
  readonly sourceFarmId: string;
  readonly ownerResidentId: string;
  readonly ownerName: string;
  readonly amount: number;
  readonly destinationSettlementId: string;
  readonly destinationName: string;
  readonly phase: "harvest" | "pickup" | "carry" | "unload" | "delivered";
  readonly progress: number;
}

export interface SettlementSnapshot extends Point {
  readonly id: string;
  readonly name: string;
  readonly rainfall: number;
  readonly dailyHarvest: number;
  readonly availableFood: number;
}

export interface WorldSnapshot {
  readonly source: "development-fixture" | "production-adapter";
  readonly scenarioId: ScenarioId;
  readonly scenarioName: string;
  readonly seed: string;
  readonly branchId: string;
  readonly tick: number;
  readonly year: number;
  readonly paused: boolean;
  readonly speed: SimulationSpeed;
  readonly overlay: OverlayId;
  readonly presentation: {
    readonly sequence: number;
    readonly wallClockMilliseconds: number;
  };
  readonly cameraMode: "automatic" | "manual";
  readonly saveAvailable: boolean;
  readonly residents: readonly ResidentSnapshot[];
  readonly events: readonly HistoricalEventSnapshot[];
  readonly metrics: readonly MetricSnapshot[];
  readonly terrain?: readonly TerrainCellSnapshot[];
  readonly farms?: readonly FarmSnapshot[];
  readonly settlements?: readonly SettlementSnapshot[];
  readonly deliveries?: readonly DeliverySnapshot[];
  readonly worldBounds?: { readonly width: number; readonly height: number };
  readonly wind?: Point;
  readonly cities?: readonly CitySnapshot[];
  readonly ridge?: RidgeSnapshot;
}

export type WorkerCommand =
  | { readonly type: "configure"; readonly scenarioId: ScenarioId }
  | { readonly type: "play" }
  | { readonly type: "pause" }
  | { readonly type: "step" }
  | { readonly type: "speed"; readonly speed: SimulationSpeed }
  | { readonly type: "overlay"; readonly overlay: OverlayId }
  | { readonly type: "preview-ridge"; readonly choice: RidgeChoiceId }
  | { readonly type: "cancel-ridge-preview" }
  | { readonly type: "commit-ridge"; readonly choice: RidgeChoiceId; readonly checkpointId: string }
  | { readonly type: "try-another-history" }
  | { readonly type: "save-original" }
  | { readonly type: "reload-original" }
  | { readonly type: "camera"; readonly mode: "automatic" | "manual" };

export type WorkerMessage =
  | { readonly type: "snapshot"; readonly snapshot: WorldSnapshot }
  | { readonly type: "error"; readonly message: string };

export type RecordingStatus = "idle" | "starting" | "recording" | "stopping" | "error";
export type RecordingHealth = "ready" | "healthy" | "degraded" | "unavailable";

export interface RecordingState {
  readonly status: RecordingStatus;
  readonly health: RecordingHealth;
  readonly sessionId?: string;
  readonly outputFolder?: string;
  readonly startedAt?: string;
  readonly elapsedMilliseconds: number;
  readonly droppedFrames: number;
  readonly encoder: {
    readonly attached: boolean;
    readonly name: string;
    readonly achievedSettings: string;
  };
  readonly message: string;
}

export interface StartRecordingInput {
  readonly scenarioId: ScenarioId;
  readonly branchId: string;
  readonly tick: number;
  readonly worldYear: number;
}

export interface BookmarkInput {
  readonly tick: number;
  readonly worldYear: number;
  readonly eventId?: string;
  readonly note: string;
}

export interface OmniHostApi {
  readonly council?: import("./council").CouncilHost;
  readonly getRecordingState: () => Promise<RecordingState>;
  readonly startRecording: (input: StartRecordingInput) => Promise<RecordingState>;
  readonly stopRecording: () => Promise<RecordingState>;
  readonly addBookmark: (input: BookmarkInput) => Promise<RecordingState>;
  readonly openExportFolder: () => Promise<{ readonly opened: boolean; readonly message: string }>;
}


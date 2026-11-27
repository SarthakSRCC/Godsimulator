/** A point in world-space units. */
export interface Point {
  x: number;
  y: number;
}

export interface WorldBounds {
  width: number;
  height: number;
}

export interface TerrainCell extends Point {
  id: string;
  elevation: number;
  baseRainfall: number;
  rainfall: number;
  soilCapacity: number;
  soilMoisture: number;
  biome: "grassland" | "woodland" | "river" | "upland";
  ridge: boolean;
}

export interface Farm {
  id: string;
  settlementId: string;
  cellId: string;
  area: number;
  workers: number;
  moisture: number;
  lastYield: number;
  cumulativeYield: number;
  fieldInventory: number;
}

export type DeliveryPhase = "harvest" | "pickup" | "carry" | "unload" | "delivered";

export interface DeliveryJob {
  id: string;
  sourceFarmId: string;
  ownerResidentId: string;
  amount: number;
  destinationSettlementId: string;
  phase: DeliveryPhase;
  progress: number;
  position: Point;
  credited: boolean;
}

export interface FoodLedger {
  initial: number;
  produced: number;
  imported: number;
  exported: number;
  consumed: number;
  lost: number;
}

export interface PopulationLedger {
  initial: number;
  births: number;
  deaths: number;
  transfersIn: number;
  transfersOut: number;
}

export interface Settlement {
  id: string;
  name: string;
  position: Point;
  farmIds: string[];
  householdIds: string[];
  food: number;
  shortageDays: number;
  foodLedger: FoodLedger;
  populationLedger: PopulationLedger;
}

export interface Household {
  id: string;
  name: string;
  settlementId: string;
  memberIds: string[];
  foodShare: number;
  migrationPressure: number;
}

export type Activity = "farm" | "carry" | "unload" | "consume" | "trade" | "migrate" | "care";

export interface Resident {
  id: string;
  name: string;
  householdId: string;
  settlementId: string;
  position: Point;
  ageDays: number;
  alive: boolean;
  activity: Activity;
  skills: { farming: number; trading: number };
}

export interface WeatherState {
  windDirection: "east";
  windVector: Point;
  season: number;
  meanRainfall: number;
  settlementRainfall: Record<string, number>;
}

export interface MeasurementChange {
  measure: string;
  unit: string;
  before: number | string;
  after: number | string;
}

export type ChronicleEventType =
  | "ridge-raised"
  | "rainfall"
  | "soil-moisture"
  | "food-produced"
  | "food-picked-up"
  | "food-delivered"
  | "food-consumed"
  | "food-shortage"
  | "food-traded"
  | "household-migrated"
  | "birth"
  | "death";

export interface ChronicleEvent {
  id: string;
  type: ChronicleEventType;
  tick: number;
  location: Point & { settlementId?: string; cellId?: string };
  affectedPeople: string[];
  beforeAfter: MeasurementChange[];
  contributingEventIds: string[];
  provenance: "simulation" | "player-command";
  summary: string;
}

export interface AccountingState {
  food: FoodLedger & { current: number; discrepancy: number };
  population: PopulationLedger & { current: number; discrepancy: number };
}

export interface World {
  formatVersion: 1;
  seed: string;
  branchId: string;
  tick: number;
  ticksPerYear: number;
  bounds: WorldBounds;
  terrain: TerrainCell[];
  settlements: Settlement[];
  farms: Farm[];
  households: Household[];
  residents: Resident[];
  weather: WeatherState;
  chronicle: ChronicleEvent[];
  accounting: AccountingState;
  eventSequence: number;
  commandSequence: number;
  branchSequence: number;
  randomState: number;
  lastRainEventBySettlement: Record<string, string>;
  lastMoistureEventByFarm: Record<string, string>;
  lastProductionEventBySettlement: Record<string, string>;
  lastConsumptionEventBySettlement: Record<string, string>;
  deliveries: DeliveryJob[];
  deliverySequence: number;
}

export interface RaiseRidgeCommand {
  type: "raise-ridge";
  /** Stable caller ID. Generated deterministically when omitted. */
  id?: string;
  /** Validated gameplay site. Coordinates remain supported for save compatibility. */
  siteId?: RidgeSiteId;
  /** X coordinate of the north/south ridge. Required when siteId is omitted. */
  x?: number;
  /** Elevation added to affected cells. Required when siteId is omitted. */
  height?: number;
  /** Half-width of the affected band. Defaults to 4. */
  halfWidth?: number;
}

export type RidgeSiteId = "alder-ridge" | "dunmere-ridge";

export interface RidgeSite {
  readonly id: RidgeSiteId;
  readonly name: string;
  readonly settlementId: string;
  readonly x: number;
  readonly height: number;
  readonly halfWidth: number;
}

export interface AdvanceTimeCommand {
  type: "advance-time";
  id?: string;
  ticks: number;
}

export interface SaveCommand {
  type: "save";
  id?: string;
}

export interface LoadCommand {
  type: "load";
  id?: string;
  save: string;
}

export interface ForkCommand {
  type: "fork";
  id?: string;
  branchId?: string;
}

export type WorldCommand =
  | RaiseRidgeCommand
  | AdvanceTimeCommand
  | SaveCommand
  | LoadCommand
  | ForkCommand;

export type CommandResult =
  | { commandId: string; type: "raise-ridge" | "advance-time"; tick: number }
  | { commandId: string; type: "save"; tick: number; save: string }
  | { commandId: string; type: "load"; tick: number }
  | { commandId: string; type: "fork"; tick: number; fork: World };

export interface ResidentSnapshot extends Point {
  id: string;
  name: string;
  householdId: string;
  settlementId: string;
  activity: Activity;
  alive: boolean;
}

export interface WorldSnapshot {
  seed: string;
  branchId: string;
  tick: number;
  year: number;
  dayOfYear: number;
  bounds: WorldBounds;
  terrain: TerrainCell[];
  farms: Farm[];
  deliveries: DeliveryJob[];
  settlements: Array<Pick<Settlement, "id" | "name" | "position" | "food" | "shortageDays"> & { population: number }>;
  residents: ResidentSnapshot[];
  activeWeather: WeatherState;
  accounting: AccountingState;
  chronicleLength: number;
}

/**
 * Optional independently-owned module advanced once after every valley tick.
 * Its state lives in the binding, never in World or its save format.
 */
export interface TickExtension<State> {
  readonly id: string;
  advance(input: { tick: number; previousTick: number; snapshot: WorldSnapshot }, state: State): State;
}

export interface ExtensionBinding<State = unknown> {
  module: TickExtension<State>;
  state: State;
}

export interface StepOptions {
  /** Type-erased list permits independently authored modules with different state types. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  extensions?: ExtensionBinding<any>[];
}

export interface StepResult {
  world: World;
  commandResults: CommandResult[];
}

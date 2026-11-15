export type Interest = "beauty" | "games" | "finance" | "comedy" | "music";
export type ActivityKind = "work" | "feed" | "game" | "beauty" | "investing" | "rest";

export interface Subject {
  id: string;
  name: string;
}

export interface ObservedChange {
  field: string;
  before: number | string | boolean;
  after: number | string | boolean;
  delta?: number;
  unit?: string;
}

export interface SocietyEvent {
  id: string;
  tick: number;
  type: string;
  subjects: Subject[];
  changes: ObservedChange[];
  references: string[];
}

export interface LedgerEntry {
  id: string;
  tick: number;
  from: string;
  to: string;
  amount: number;
  reason: string;
  references: string[];
}

export interface Household {
  id: string;
  name: string;
  cash: number;
  savings: number;
  hoursRemaining: number;
  employed: boolean;
  employerId?: string;
  wage: number;
  skills: Record<string, number>;
  interests: Record<Interest, number>;
  timeUse: Record<ActivityKind, number>;
  ownedGames: string[];
  followedCreators: string[];
  inventory: Record<string, number>;
  shares: Record<string, number>;
}

export interface Post {
  id: string;
  creatorId: string;
  interest: Interest;
  createdTick: number;
  durationHours: number;
  views: number;
  skips: number;
  shares: number;
  taggedProductId?: string;
}

export interface ViewRecord {
  id: string;
  tick: number;
  householdId: string;
  postId: string;
  watchedHours: number;
  skipped: boolean;
  shared: boolean;
}

export interface Game {
  id: string;
  name: string;
  studioId: string;
  price: number;
  releasedTick?: number;
  adoption: string[];
}

export interface GameStudio {
  id: string;
  name: string;
  cash: number;
  employees: string[];
  projectProgress: number;
  productionCostPerTick: number;
  gameIds: string[];
  sharesOutstanding: number;
  retainedEarnings: number;
}

export interface GameGroup {
  id: string;
  name: string;
  memberIds: string[];
  gameId: string;
  sessions: number;
  lastPlayedTick: number;
}

export interface BeautyCreator {
  id: string;
  name: string;
  householdId: string;
  reputation: number;
  commissionRate: number;
  commissionEarned: number;
  tutorialPostIds: string[];
}

export interface Product {
  id: string;
  name: string;
  price: number;
  unitCost: number;
  retailerStock: number;
  supplierStock: number;
  reorderPoint: number;
  reorderQuantity: number;
  unitsSold: number;
}

export interface SupplierOrder {
  id: string;
  productId: string;
  quantity: number;
  fulfilled: number;
  status: "open" | "partial" | "fulfilled";
  createdTick: number;
}

export interface Retailer {
  id: string;
  name: string;
  cash: number;
  productIds: string[];
  orders: SupplierOrder[];
}

export interface ShareOrder {
  id: string;
  householdId: string;
  companyId: string;
  side: "buy" | "sell";
  quantity: number;
  limitPrice: number;
}

export interface Company {
  id: string;
  name: string;
  cash: number;
  sharesOutstanding: number;
  holdings: Record<string, number>;
  lastPrice: number;
  dividendPerShare: number;
}

export interface ExternalShock {
  tick: number;
  id: string;
  type: "retailer-stock-loss" | "income-grant" | "studio-cost-spike";
  amount: number;
}

export interface SocietyRules {
  feedDiscovery: "ranked" | "chronological";
  feedWeight: number;
  gameWeight: number;
  beautyWeight: number;
  investingWeight: number;
  hoursPerTick: number;
  workHours: number;
  feedSessionHours: number;
  gameSessionHours: number;
  beautySessionHours: number;
  savingsRate: number;
  enableStockMarket: boolean;
  enablePrimaryIssuance: boolean;
  retailerReorders: boolean;
  externalShocks: ExternalShock[];
}

export interface SocietyState {
  version: 1;
  seed: number;
  tick: number;
  rngState: number;
  nextEventSequence: number;
  households: Household[];
  posts: Post[];
  views: ViewRecord[];
  studio: GameStudio;
  games: Game[];
  groups: GameGroup[];
  beautyCreators: BeautyCreator[];
  retailer: Retailer;
  products: Product[];
  companies: Company[];
  ledger: LedgerEntry[];
  events: SocietyEvent[];
}

export interface SocietyMetrics {
  tick: number;
  totalTimeUse: Record<ActivityKind, number>;
  medianHouseholdWealth: number;
  employmentRate: number;
  participation: {
    feed: number;
    games: number;
    beautyPurchasers: number;
    investors: number;
  };
  feedAudienceConcentration: number;
  gameAdoption: number;
  retailerStock: number;
  sharesOutstanding: number;
  eventCount: number;
}

export interface SocietySnapshot {
  tick: number;
  seed: number;
  metrics: SocietyMetrics;
  households: Household[];
  posts: Post[];
  games: Game[];
  groups: GameGroup[];
  products: Product[];
  companies: Company[];
  ledger: LedgerEntry[];
  events: SocietyEvent[];
}

export interface PairedExperimentConfig {
  seed: number;
  ticks: number;
  left: { name: string; rules: Partial<SocietyRules> };
  right: { name: string; rules: Partial<SocietyRules> };
  externalShocks?: ExternalShock[];
}

export interface PairedExperimentResult {
  seed: number;
  ticks: number;
  declaredRuleDifferences: Record<string, { left: unknown; right: unknown }>;
  left: { name: string; rules: SocietyRules; snapshot: SocietySnapshot };
  right: { name: string; rules: SocietyRules; snapshot: SocietySnapshot };
  metricDelta: {
    medianHouseholdWealth: number;
    employmentRate: number;
    feedParticipation: number;
    gameParticipation: number;
  };
}

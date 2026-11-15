import { nextRandom, normalizeSeed, pickIndex } from "./rng.js";
import type {
  ActivityKind,
  Company,
  Household,
  Interest,
  ObservedChange,
  Post,
  SocietyEvent,
  SocietyMetrics,
  SocietyRules,
  SocietySnapshot,
  SocietyState,
  Subject,
} from "./types.js";

export const DEFAULT_RULES: SocietyRules = {
  feedDiscovery: "ranked",
  feedWeight: 1,
  gameWeight: 1,
  beautyWeight: 0.7,
  investingWeight: 0.35,
  hoursPerTick: 16,
  workHours: 8,
  feedSessionHours: 1,
  gameSessionHours: 2,
  beautySessionHours: 1,
  savingsRate: 0.1,
  enableStockMarket: true,
  enablePrimaryIssuance: true,
  retailerReorders: true,
  externalShocks: [],
};

const HOUSEHOLD_NAMES = ["Asha Rao", "Ben Ortiz", "Chen Wei", "Dalia Noor", "Eli Brooks", "Farah Khan", "Gita Sen", "Hugo Silva"];
const INTERESTS: Interest[] = ["beauty", "games", "finance", "comedy", "music"];

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function householdSubject(household: Household): Subject {
  return { id: household.id, name: household.name };
}

function companySubject(company: Company): Subject {
  return { id: company.id, name: company.name };
}

function entityName(state: SocietyState, id: string): string {
  return state.households.find((item) => item.id === id)?.name
    ?? state.companies.find((item) => item.id === id)?.name
    ?? (id === state.studio.id ? state.studio.name : undefined)
    ?? (id === state.retailer.id ? state.retailer.name : undefined)
    ?? id;
}

function emitEvent(
  state: SocietyState,
  type: string,
  subjects: Subject[],
  changes: ObservedChange[],
  references: string[] = [],
): SocietyEvent {
  const sequence = state.nextEventSequence++;
  const event: SocietyEvent = {
    id: `evt-${state.tick.toString().padStart(6, "0")}-${sequence.toString().padStart(4, "0")}`,
    tick: state.tick,
    type,
    subjects,
    changes,
    references: [...references].sort(),
  };
  state.events.push(event);
  return event;
}

function accountBalance(state: SocietyState, id: string): number | undefined {
  const household = state.households.find((item) => item.id === id);
  if (household) return household.cash;
  if (state.studio.id === id) return state.studio.cash;
  if (state.retailer.id === id) return state.retailer.cash;
  return state.companies.find((item) => item.id === id)?.cash;
}

function setAccountBalance(state: SocietyState, id: string, value: number): void {
  const household = state.households.find((item) => item.id === id);
  if (household) {
    household.cash = roundMoney(value);
    return;
  }
  if (state.studio.id === id) {
    state.studio.cash = roundMoney(value);
    return;
  }
  if (state.retailer.id === id) {
    state.retailer.cash = roundMoney(value);
    return;
  }
  const company = state.companies.find((item) => item.id === id);
  if (company) company.cash = roundMoney(value);
}

function transfer(
  state: SocietyState,
  from: string,
  to: string,
  amount: number,
  reason: string,
  references: string[] = [],
): string | undefined {
  const rounded = roundMoney(amount);
  const fromBalance = accountBalance(state, from);
  const toBalance = accountBalance(state, to);
  if (rounded <= 0 || fromBalance === undefined || toBalance === undefined || fromBalance < rounded) return undefined;
  setAccountBalance(state, from, fromBalance - rounded);
  setAccountBalance(state, to, toBalance + rounded);
  const entry = {
    id: `ledger-${state.tick.toString().padStart(6, "0")}-${state.ledger.length.toString().padStart(5, "0")}`,
    tick: state.tick,
    from,
    to,
    amount: rounded,
    reason,
    references: [...references].sort(),
  };
  state.ledger.push(entry);
  return entry.id;
}

function consumeTime(household: Household, activity: ActivityKind, requested: number): number {
  const spent = Math.max(0, Math.min(household.hoursRemaining, requested));
  household.hoursRemaining -= spent;
  household.timeUse[activity] += spent;
  return spent;
}

function makeInterests(index: number): Record<Interest, number> {
  return {
    beauty: ((index * 7 + 3) % 10) / 10,
    games: ((index * 5 + 8) % 10) / 10,
    finance: ((index * 3 + 2) % 10) / 10,
    comedy: ((index * 9 + 6) % 10) / 10,
    music: ((index * 4 + 5) % 10) / 10,
  };
}

export function createSociety(seed: number): SocietyState {
  const rngState = normalizeSeed(seed);
  const households: Household[] = HOUSEHOLD_NAMES.map((name, index) => ({
    id: `hh-${(index + 1).toString().padStart(3, "0")}`,
    name,
    cash: 80 + index * 7,
    savings: 20 + index * 3,
    hoursRemaining: DEFAULT_RULES.hoursPerTick,
    employed: index < 5,
    ...(index < 3 ? { employerId: "studio-lantern" } : {}),
    wage: 18 + (index % 3) * 2,
    skills: { work: 0.45 + index * 0.05, games: ((index * 3) % 8) / 8, beauty: ((index * 5 + 1) % 8) / 8 },
    interests: makeInterests(index),
    timeUse: { work: 0, feed: 0, game: 0, beauty: 0, investing: 0, rest: 0 },
    ownedGames: index < 2 ? ["game-orbit"] : [],
    followedCreators: index === 2 ? ["creator-lina"] : [],
    inventory: {},
    shares: (index === 0 ? { "company-northstar": 50 } : index === 1 ? { "company-northstar": 30 } : {}) as Record<string, number>,
  }));
  const tutorial: Post = {
    id: "post-glow-001",
    creatorId: "creator-lina",
    interest: "beauty",
    createdTick: 0,
    durationHours: 0.5,
    views: 0,
    skips: 0,
    shares: 0,
    taggedProductId: "product-glow",
  };
  return {
    version: 1,
    seed: Math.trunc(seed),
    tick: 0,
    rngState,
    nextEventSequence: 0,
    households,
    posts: [
      tutorial,
      { id: "post-game-001", creatorId: "hh-002", interest: "games", createdTick: 0, durationHours: 0.4, views: 0, skips: 0, shares: 0 },
      { id: "post-comedy-001", creatorId: "hh-004", interest: "comedy", createdTick: 0, durationHours: 0.25, views: 0, skips: 0, shares: 0 },
    ],
    views: [],
    studio: {
      id: "studio-lantern",
      name: "Lantern Games",
      cash: 500,
      employees: ["hh-001", "hh-002", "hh-003"],
      projectProgress: 0,
      productionCostPerTick: 12,
      gameIds: ["game-orbit"],
      sharesOutstanding: 0,
      retainedEarnings: 0,
    },
    games: [{ id: "game-orbit", name: "Pocket Orbit", studioId: "studio-lantern", price: 24, releasedTick: 0, adoption: ["hh-001", "hh-002"] }],
    groups: [{ id: "group-night-owls", name: "Night Owls", memberIds: ["hh-001", "hh-002"], gameId: "game-orbit", sessions: 0, lastPlayedTick: -1 }],
    beautyCreators: [{
      id: "creator-lina",
      name: "Lina Vale",
      householdId: "hh-007",
      reputation: 0.7,
      commissionRate: 0.1,
      commissionEarned: 0,
      tutorialPostIds: [tutorial.id],
    }],
    retailer: { id: "retailer-petal", name: "Petal Market", cash: 350, productIds: ["product-glow"], orders: [] },
    products: [{
      id: "product-glow",
      name: "Glow Tint",
      price: 30,
      unitCost: 12,
      retailerStock: 4,
      supplierStock: 20,
      reorderPoint: 2,
      reorderQuantity: 6,
      unitsSold: 0,
    }],
    companies: [{
      id: "company-northstar",
      name: "Northstar Networks",
      cash: 1_000,
      sharesOutstanding: 80,
      holdings: { "hh-001": 50, "hh-002": 30 },
      lastPrice: 10,
      dividendPerShare: 0.2,
    }],
    ledger: [],
    events: [],
  };
}

function applyShocks(state: SocietyState, rules: SocietyRules): void {
  for (const shock of rules.externalShocks.filter((item) => item.tick === state.tick).sort((a, b) => a.id.localeCompare(b.id))) {
    if (shock.type === "retailer-stock-loss") {
      const product = state.products[0];
      if (!product) continue;
      const before = product.retailerStock;
      product.retailerStock = Math.max(0, before - Math.floor(shock.amount));
      emitEvent(state, "external-shock", [{ id: state.retailer.id, name: state.retailer.name }], [
        { field: "retailerStock", before, after: product.retailerStock, delta: product.retailerStock - before, unit: "units" },
      ], [shock.id]);
    } else if (shock.type === "income-grant") {
      for (const household of state.households) household.cash = roundMoney(household.cash + shock.amount);
      emitEvent(state, "external-shock", state.households.map(householdSubject), [
        { field: "cashPerHousehold", before: 0, after: shock.amount, delta: shock.amount, unit: "currency" },
      ], [shock.id]);
    } else {
      const before = state.studio.productionCostPerTick;
      state.studio.productionCostPerTick = roundMoney(before + shock.amount);
      emitEvent(state, "external-shock", [{ id: state.studio.id, name: state.studio.name }], [
        { field: "productionCostPerTick", before, after: state.studio.productionCostPerTick, delta: shock.amount, unit: "currency" },
      ], [shock.id]);
    }
  }
}

function work(state: SocietyState, household: Household, rules: SocietyRules): void {
  if (!household.employed || !household.employerId || household.hoursRemaining < rules.workHours) return;
  const employerBalance = accountBalance(state, household.employerId);
  if (employerBalance === undefined || employerBalance < household.wage) return;
  const hours = consumeTime(household, "work", rules.workHours);
  const ledgerId = transfer(state, household.employerId, household.id, household.wage, "wage");
  if (!ledgerId) return;
  emitEvent(state, "work-shift", [householdSubject(household), { id: household.employerId, name: entityName(state, household.employerId) }], [
    { field: "time.work", before: household.timeUse.work - hours, after: household.timeUse.work, delta: hours, unit: "hours" },
    { field: "cash", before: household.cash - household.wage, after: household.cash, delta: household.wage, unit: "currency" },
  ], [ledgerId]);
}

function createScheduledPost(state: SocietyState): void {
  if (state.tick % 6 !== 0) return;
  const creator = state.households[(state.tick / 6) % state.households.length];
  if (!creator || creator.hoursRemaining < 1) return;
  const interest = [...INTERESTS].sort((a, b) => creator.interests[b] - creator.interests[a] || a.localeCompare(b))[0]!;
  const hours = consumeTime(creator, "feed", 1);
  const post: Post = {
    id: `post-${state.tick.toString().padStart(6, "0")}-${creator.id}`,
    creatorId: creator.id,
    interest,
    createdTick: state.tick,
    durationHours: 0.3,
    views: 0,
    skips: 0,
    shares: 0,
  };
  state.posts.push(post);
  emitEvent(state, "post-created", [householdSubject(creator)], [
    { field: "time.feed", before: creator.timeUse.feed - hours, after: creator.timeUse.feed, delta: hours, unit: "hours" },
    { field: "postCount", before: state.posts.length - 1, after: state.posts.length, delta: 1, unit: "posts" },
  ], [post.id]);
}

function rankedPosts(state: SocietyState, household: Household, rules: SocietyRules): Post[] {
  const posts = [...state.posts];
  if (rules.feedDiscovery === "chronological") {
    return posts.sort((a, b) => b.createdTick - a.createdTick || a.id.localeCompare(b.id));
  }
  return posts.sort((a, b) => {
    const score = (post: Post): number => household.interests[post.interest] * 4 + post.shares * 0.3 + post.views * 0.05 - (state.tick - post.createdTick) * 0.08;
    return score(b) - score(a) || a.id.localeCompare(b.id);
  });
}

function viewFeed(state: SocietyState, household: Household, rules: SocietyRules): void {
  if (household.hoursRemaining < rules.feedSessionHours || state.posts.length === 0) return;
  const candidates = rankedPosts(state, household, rules);
  const post = candidates[Math.min(candidates.length - 1, pickIndex(state, Math.min(2, candidates.length)))];
  if (!post) return;
  const spent = consumeTime(household, "feed", rules.feedSessionHours);
  const affinity = household.interests[post.interest];
  const skipped = nextRandom(state) > affinity + 0.2;
  const shared = !skipped && nextRandom(state) < affinity * 0.25;
  const watchedHours = skipped ? Math.min(0.1, spent) : Math.min(post.durationHours, spent);
  post.views += 1;
  if (skipped) post.skips += 1;
  if (shared) post.shares += 1;
  const view = {
    id: `view-${state.tick.toString().padStart(6, "0")}-${state.views.length.toString().padStart(5, "0")}`,
    tick: state.tick,
    householdId: household.id,
    postId: post.id,
    watchedHours,
    skipped,
    shared,
  };
  state.views.push(view);
  const event = emitEvent(state, skipped ? "post-skipped" : "post-viewed", [householdSubject(household), { id: post.creatorId, name: entityName(state, post.creatorId) }], [
    { field: "watchTime", before: 0, after: watchedHours, delta: watchedHours, unit: "hours" },
    { field: "shared", before: false, after: shared },
  ], [view.id, post.id]);
  if (!skipped && post.taggedProductId && nextRandom(state) < affinity * rules.beautyWeight * 0.55) {
    purchaseProduct(state, household.id, post.taggedProductId, post.id, event.id);
  }
}

export function purchaseProduct(
  state: SocietyState,
  householdId: string,
  productId: string,
  postId?: string,
  viewEventId?: string,
): boolean {
  const household = state.households.find((item) => item.id === householdId);
  const product = state.products.find((item) => item.id === productId);
  const post = postId ? state.posts.find((item) => item.id === postId) : undefined;
  if (!household || !product) return false;
  if (product.retailerStock <= 0) {
    emitEvent(state, "purchase-unfulfilled", [householdSubject(household), { id: state.retailer.id, name: state.retailer.name }], [
      { field: "retailerStock", before: 0, after: 0, delta: 0, unit: "units" },
    ], [product.id, ...(viewEventId ? [viewEventId] : [])]);
    return false;
  }
  if (household.cash < product.price) {
    emitEvent(state, "purchase-unaffordable", [householdSubject(household)], [
      { field: "cash", before: household.cash, after: household.cash, delta: 0, unit: "currency" },
    ], [product.id, ...(viewEventId ? [viewEventId] : [])]);
    return false;
  }
  const creator = post ? state.beautyCreators.find((item) => item.id === post.creatorId) : undefined;
  const commission = creator ? roundMoney(product.price * creator.commissionRate) : 0;
  const retailerAmount = roundMoney(product.price - commission);
  const purchaseLedgerId = transfer(state, household.id, state.retailer.id, retailerAmount, "beauty-purchase", [product.id]);
  const commissionLedgerId = creator ? transfer(state, household.id, creator.householdId, commission, "creator-commission", [post?.id ?? product.id]) : undefined;
  if (!purchaseLedgerId || (commission > 0 && !commissionLedgerId)) return false;
  const beforeStock = product.retailerStock;
  product.retailerStock -= 1;
  product.unitsSold += 1;
  household.inventory[product.id] = (household.inventory[product.id] ?? 0) + 1;
  if (creator) creator.commissionEarned = roundMoney(creator.commissionEarned + commission);
  emitEvent(state, "beauty-purchase", [householdSubject(household), { id: state.retailer.id, name: state.retailer.name }, ...(creator ? [{ id: creator.id, name: creator.name }] : [])], [
    { field: "buyerCash", before: household.cash + product.price, after: household.cash, delta: -product.price, unit: "currency" },
    { field: "retailerStock", before: beforeStock, after: product.retailerStock, delta: -1, unit: "units" },
    { field: "creatorCommission", before: creator ? creator.commissionEarned - commission : 0, after: creator?.commissionEarned ?? 0, delta: commission, unit: "currency" },
  ], [product.id, ...(post ? [post.id] : []), ...(viewEventId ? [viewEventId] : []), purchaseLedgerId, ...(commissionLedgerId ? [commissionLedgerId] : [])]);
  return true;
}

function playGame(state: SocietyState, household: Household, rules: SocietyRules): void {
  if (household.hoursRemaining < rules.gameSessionHours) return;
  const released = state.games.filter((game) => game.releasedTick !== undefined && game.releasedTick <= state.tick);
  if (released.length === 0) return;
  let game = released.find((item) => household.ownedGames.includes(item.id));
  if (!game) {
    game = released[pickIndex(state, released.length)];
    if (!game || household.cash < game.price || state.studio.cash < 0) return;
    const ledgerId = transfer(state, household.id, state.studio.id, game.price, "game-purchase", [game.id]);
    if (!ledgerId) return;
    household.ownedGames.push(game.id);
    if (!game.adoption.includes(household.id)) game.adoption.push(household.id);
    emitEvent(state, "game-adopted", [householdSubject(household), { id: state.studio.id, name: state.studio.name }], [
      { field: "adoption", before: game.adoption.length - 1, after: game.adoption.length, delta: 1, unit: "players" },
    ], [game.id, ledgerId]);
  }
  const hours = consumeTime(household, "game", rules.gameSessionHours);
  const group = state.groups.find((item) => item.gameId === game?.id && item.memberIds.includes(household.id));
  if (group && group.memberIds.every((memberId) => state.households.find((item) => item.id === memberId)?.ownedGames.includes(game!.id))) {
    group.sessions += 1;
    group.lastPlayedTick = state.tick;
  }
  emitEvent(state, group ? "group-game-session" : "solo-game-session", [householdSubject(household), ...(group ? [{ id: group.id, name: group.name }] : [])], [
    { field: "time.game", before: household.timeUse.game - hours, after: household.timeUse.game, delta: hours, unit: "hours" },
  ], [game.id]);
}

function chooseLeisure(state: SocietyState, household: Household, rules: SocietyRules): void {
  const feed = rules.feedWeight * (0.4 + household.interests.comedy + household.interests.music + household.interests.beauty * 0.5);
  const games = rules.gameWeight * (0.4 + household.interests.games);
  const beauty = rules.beautyWeight * household.interests.beauty;
  const investing = rules.enableStockMarket ? rules.investingWeight * household.interests.finance : 0;
  const options = [
    { kind: "feed", score: feed },
    { kind: "game", score: games },
    { kind: "beauty", score: beauty },
    { kind: "investing", score: investing },
    { kind: "rest", score: 0.5 },
  ] as const;
  const total = options.reduce((sum, option) => sum + option.score, 0);
  let roll = nextRandom(state) * total;
  const selected = options.find((option) => (roll -= option.score) <= 0) ?? options[options.length - 1]!;
  if (selected.kind === "feed") viewFeed(state, household, rules);
  else if (selected.kind === "game") playGame(state, household, rules);
  else if (selected.kind === "beauty") {
    const hours = consumeTime(household, "beauty", rules.beautySessionHours);
    const tutorial = state.posts.find((post) => post.taggedProductId);
    if (tutorial && hours > 0) {
      const event = emitEvent(state, "tutorial-discovery", [householdSubject(household)], [
        { field: "time.beauty", before: household.timeUse.beauty - hours, after: household.timeUse.beauty, delta: hours, unit: "hours" },
      ], [tutorial.id]);
      if (nextRandom(state) < household.interests.beauty * 0.45) purchaseProduct(state, household.id, tutorial.taggedProductId!, tutorial.id, event.id);
    }
  } else if (selected.kind === "investing") {
    consumeTime(household, "investing", 0.5);
  } else {
    consumeTime(household, "rest", Math.min(2, household.hoursRemaining));
  }
}

function operateStudio(state: SocietyState): void {
  if (state.studio.cash < state.studio.productionCostPerTick) return;
  const beforeCash = state.studio.cash;
  state.studio.cash = roundMoney(state.studio.cash - state.studio.productionCostPerTick);
  state.studio.retainedEarnings = roundMoney(state.studio.retainedEarnings - state.studio.productionCostPerTick);
  const before = state.studio.projectProgress;
  state.studio.projectProgress += state.studio.employees.length * 6;
  const event = emitEvent(state, "studio-production", [{ id: state.studio.id, name: state.studio.name }], [
    { field: "cash", before: beforeCash, after: state.studio.cash, delta: -state.studio.productionCostPerTick, unit: "currency" },
    { field: "projectProgress", before, after: state.studio.projectProgress, delta: state.studio.projectProgress - before, unit: "points" },
  ]);
  if (state.studio.projectProgress >= 100) {
    const number = state.games.length + 1;
    const game = { id: `game-lantern-${number}`, name: `Lantern ${number}`, studioId: state.studio.id, price: 20 + number, releasedTick: state.tick, adoption: [] as string[] };
    state.games.push(game);
    state.studio.gameIds.push(game.id);
    state.studio.projectProgress -= 100;
    emitEvent(state, "game-released", [{ id: state.studio.id, name: state.studio.name }, { id: game.id, name: game.name }], [
      { field: "released", before: false, after: true },
    ], [event.id]);
  }
}

function handleRetailSupply(state: SocietyState, rules: SocietyRules): void {
  if (!rules.retailerReorders) return;
  for (const product of state.products) {
    if (product.retailerStock <= product.reorderPoint && !state.retailer.orders.some((order) => order.productId === product.id && order.status !== "fulfilled")) {
      const affordable = Math.min(product.reorderQuantity, Math.floor(state.retailer.cash / product.unitCost));
      if (affordable > 0) {
        const order = { id: `order-${state.tick.toString().padStart(6, "0")}-${state.retailer.orders.length.toString().padStart(3, "0")}`, productId: product.id, quantity: affordable, fulfilled: 0, status: "open" as const, createdTick: state.tick };
        state.retailer.orders.push(order);
        emitEvent(state, "supplier-order-placed", [{ id: state.retailer.id, name: state.retailer.name }], [
          { field: "orderQuantity", before: 0, after: affordable, delta: affordable, unit: "units" },
        ], [order.id, product.id]);
      }
    }
    for (const order of state.retailer.orders.filter((item) => item.productId === product.id && item.status !== "fulfilled" && item.createdTick < state.tick)) {
      const fill = Math.min(order.quantity - order.fulfilled, product.supplierStock, Math.floor(state.retailer.cash / product.unitCost));
      if (fill <= 0) continue;
      const beforeCash = state.retailer.cash;
      state.retailer.cash = roundMoney(state.retailer.cash - fill * product.unitCost);
      product.supplierStock -= fill;
      product.retailerStock += fill;
      order.fulfilled += fill;
      order.status = order.fulfilled === order.quantity ? "fulfilled" : "partial";
      emitEvent(state, "supplier-order-fulfilled", [{ id: state.retailer.id, name: state.retailer.name }], [
        { field: "retailerCash", before: beforeCash, after: state.retailer.cash, delta: state.retailer.cash - beforeCash, unit: "currency" },
        { field: "retailerStock", before: product.retailerStock - fill, after: product.retailerStock, delta: fill, unit: "units" },
      ], [order.id, product.id]);
    }
  }
}

export function issuePrimaryShares(state: SocietyState, companyId: string, buyerId: string, quantity: number, price: number): boolean {
  const company = state.companies.find((item) => item.id === companyId);
  const buyer = state.households.find((item) => item.id === buyerId);
  const units = Math.floor(quantity);
  if (!company || !buyer || units <= 0 || price <= 0 || buyer.cash < units * price) return false;
  const ledgerId = transfer(state, buyer.id, company.id, units * price, "primary-share-issuance", [company.id]);
  if (!ledgerId) return false;
  const beforeShares = company.sharesOutstanding;
  company.sharesOutstanding += units;
  company.holdings[buyer.id] = (company.holdings[buyer.id] ?? 0) + units;
  buyer.shares[company.id] = (buyer.shares[company.id] ?? 0) + units;
  company.lastPrice = price;
  emitEvent(state, "primary-share-issued", [companySubject(company), householdSubject(buyer)], [
    { field: "sharesOutstanding", before: beforeShares, after: company.sharesOutstanding, delta: units, unit: "shares" },
    { field: "companyCash", before: company.cash - units * price, after: company.cash, delta: units * price, unit: "currency" },
  ], [ledgerId]);
  return true;
}

export function tradeSecondaryShares(state: SocietyState, companyId: string, sellerId: string, buyerId: string, quantity: number, price: number): boolean {
  const company = state.companies.find((item) => item.id === companyId);
  const seller = state.households.find((item) => item.id === sellerId);
  const buyer = state.households.find((item) => item.id === buyerId);
  const units = Math.floor(quantity);
  if (!company || !seller || !buyer || units <= 0 || price <= 0 || (company.holdings[seller.id] ?? 0) < units || buyer.cash < units * price) return false;
  const ledgerId = transfer(state, buyer.id, seller.id, units * price, "secondary-share-trade", [company.id]);
  if (!ledgerId) return false;
  company.holdings[seller.id] = (company.holdings[seller.id] ?? 0) - units;
  company.holdings[buyer.id] = (company.holdings[buyer.id] ?? 0) + units;
  seller.shares[company.id] = (seller.shares[company.id] ?? 0) - units;
  buyer.shares[company.id] = (buyer.shares[company.id] ?? 0) + units;
  company.lastPrice = price;
  emitEvent(state, "secondary-share-traded", [companySubject(company), householdSubject(seller), householdSubject(buyer)], [
    { field: "sellerCash", before: seller.cash - units * price, after: seller.cash, delta: units * price, unit: "currency" },
    { field: "sharesOutstanding", before: company.sharesOutstanding, after: company.sharesOutstanding, delta: 0, unit: "shares" },
  ], [ledgerId]);
  return true;
}

function runMarket(state: SocietyState, rules: SocietyRules): void {
  if (!rules.enableStockMarket || state.tick % 5 !== 0) return;
  const company = state.companies[0];
  if (!company) return;
  const buyer = state.households.find((household) => (company.holdings[household.id] ?? 0) === 0 && household.cash >= company.lastPrice * 2);
  const seller = state.households.find((household) => (company.holdings[household.id] ?? 0) >= 2);
  if (buyer && seller) tradeSecondaryShares(state, company.id, seller.id, buyer.id, 2, company.lastPrice);
  if (rules.enablePrimaryIssuance && state.tick % 10 === 0) {
    const primaryBuyer = [...state.households].reverse().find((household) => household.cash >= company.lastPrice);
    if (primaryBuyer) issuePrimaryShares(state, company.id, primaryBuyer.id, 1, company.lastPrice);
  }
  if (state.tick % 10 === 0 && company.dividendPerShare > 0) {
    for (const [ownerId, shares] of Object.entries(company.holdings).sort(([a], [b]) => a.localeCompare(b))) {
      const amount = roundMoney(shares * company.dividendPerShare);
      const ledgerId = transfer(state, company.id, ownerId, amount, "dividend", [company.id]);
      if (ledgerId) emitEvent(state, "dividend-paid", [companySubject(company), { id: ownerId, name: entityName(state, ownerId) }], [
        { field: "dividend", before: 0, after: amount, delta: amount, unit: "currency" },
      ], [ledgerId]);
    }
  }
}

function moveSavings(state: SocietyState, rules: SocietyRules): void {
  for (const household of state.households) {
    const amount = roundMoney(Math.max(0, household.cash - 50) * rules.savingsRate);
    if (amount <= 0) continue;
    household.cash = roundMoney(household.cash - amount);
    household.savings = roundMoney(household.savings + amount);
    emitEvent(state, "household-saved", [householdSubject(household)], [
      { field: "savings", before: household.savings - amount, after: household.savings, delta: amount, unit: "currency" },
    ]);
  }
}

export function stepSociety(input: SocietyState, partialRules: Partial<SocietyRules> = {}): SocietyState {
  const state = clone(input);
  const rules: SocietyRules = { ...DEFAULT_RULES, ...partialRules, externalShocks: partialRules.externalShocks ?? DEFAULT_RULES.externalShocks };
  state.tick += 1;
  state.nextEventSequence = 0;
  for (const household of state.households) household.hoursRemaining = rules.hoursPerTick;
  applyShocks(state, rules);
  for (const household of [...state.households].sort((a, b) => a.id.localeCompare(b.id))) work(state, household, rules);
  createScheduledPost(state);
  operateStudio(state);
  for (const household of [...state.households].sort((a, b) => a.id.localeCompare(b.id))) {
    while (household.hoursRemaining >= 0.5) {
      const before = household.hoursRemaining;
      chooseLeisure(state, household, rules);
      if (household.hoursRemaining >= before) break;
    }
  }
  handleRetailSupply(state, rules);
  runMarket(state, rules);
  moveSavings(state, rules);
  return state;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

function metrics(state: SocietyState): SocietyMetrics {
  const totalTimeUse: Record<ActivityKind, number> = { work: 0, feed: 0, game: 0, beauty: 0, investing: 0, rest: 0 };
  for (const household of state.households) {
    for (const key of Object.keys(totalTimeUse) as ActivityKind[]) totalTimeUse[key] += household.timeUse[key];
  }
  const wealth = state.households.map((household) => household.cash + household.savings + Object.entries(household.shares).reduce((sum, [companyId, shares]) => sum + shares * (state.companies.find((company) => company.id === companyId)?.lastPrice ?? 0), 0));
  const totalViews = state.posts.reduce((sum, post) => sum + post.views, 0);
  const maxViews = Math.max(0, ...state.posts.map((post) => post.views));
  return {
    tick: state.tick,
    totalTimeUse,
    medianHouseholdWealth: roundMoney(median(wealth)),
    employmentRate: state.households.length ? state.households.filter((household) => household.employed).length / state.households.length : 0,
    participation: {
      feed: state.households.filter((household) => household.timeUse.feed > 0).length,
      games: state.households.filter((household) => household.timeUse.game > 0).length,
      beautyPurchasers: state.households.filter((household) => Object.values(household.inventory).some((quantity) => quantity > 0)).length,
      investors: state.households.filter((household) => Object.values(household.shares).some((quantity) => quantity > 0)).length,
    },
    feedAudienceConcentration: totalViews ? maxViews / totalViews : 0,
    gameAdoption: new Set(state.games.flatMap((game) => game.adoption)).size,
    retailerStock: state.products.reduce((sum, product) => sum + product.retailerStock, 0),
    sharesOutstanding: state.companies.reduce((sum, company) => sum + company.sharesOutstanding, 0),
    eventCount: state.events.length,
  };
}

export function getSocietySnapshot(state: SocietyState): SocietySnapshot {
  return clone({
    tick: state.tick,
    seed: state.seed,
    metrics: metrics(state),
    households: state.households,
    posts: state.posts,
    games: state.games,
    groups: state.groups,
    products: state.products,
    companies: state.companies,
    ledger: state.ledger,
    events: state.events,
  });
}

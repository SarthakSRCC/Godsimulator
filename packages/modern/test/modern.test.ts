import assert from "node:assert/strict";
import test from "node:test";
import {
  createSociety,
  DEFAULT_RULES,
  getPreset,
  getSocietySnapshot,
  issuePrimaryShares,
  purchaseProduct,
  runPairedExperiment,
  stepSociety,
  tradeSecondaryShares,
} from "../src/index.js";

test("equal treatments reproduce byte-for-byte across paired clones", () => {
  const result = runPairedExperiment({
    seed: 991,
    ticks: 12,
    left: { name: "A", rules: { feedWeight: 1.2 } },
    right: { name: "B", rules: { feedWeight: 1.2 } },
    externalShocks: [{ tick: 3, id: "same-shock", type: "income-grant", amount: 2 }],
  });
  assert.deepEqual(result.left.snapshot, result.right.snapshot);
  assert.deepEqual(result.declaredRuleDifferences, {});
});

test("same seed and rules are reproducible and different seeds may diverge", () => {
  const run = (seed: number) => {
    let state = createSociety(seed);
    for (let index = 0; index < 8; index += 1) state = stepSociety(state, DEFAULT_RULES);
    return getSocietySnapshot(state);
  };
  assert.deepEqual(run(42), run(42));
  assert.notDeepEqual(run(42).events, run(43).events);
});

test("activities never overspend the per-tick time budget", () => {
  const before = createSociety(7);
  const after = stepSociety(before, { hoursPerTick: 12, workHours: 8 });
  for (const household of after.households) {
    const total = Object.values(household.timeUse).reduce((sum, hours) => sum + hours, 0);
    assert.ok(total <= 12, `${household.name} used ${total} hours`);
    assert.ok(household.hoursRemaining >= 0);
  }
  assert.equal(before.tick, 0, "stepSociety does not mutate its input");
});

test("creating a post consumes finite household time", () => {
  let state = createSociety(70);
  for (let tick = 0; tick < 6; tick += 1) state = stepSociety(state, DEFAULT_RULES);
  const event = state.events.find((item) => item.type === "post-created");
  assert.ok(event);
  assert.equal(event.changes.find((change) => change.field === "time.feed")?.delta, 1);
  assert.ok(state.posts.some((post) => post.createdTick === 6));
});

test("beauty transaction traces view to purchase to commission and reconciles cash", () => {
  const state = createSociety(123);
  const buyer = state.households[2]!;
  const creatorHousehold = state.households.find((item) => item.id === "hh-007")!;
  const retailerCash = state.retailer.cash;
  const buyerCash = buyer.cash;
  const creatorCash = creatorHousehold.cash;
  const view = state.views.push({ id: "trace-view-001", tick: 0, householdId: buyer.id, postId: "post-glow-001", watchedHours: 0.5, skipped: false, shared: false });
  assert.equal(view, 1);
  assert.equal(purchaseProduct(state, buyer.id, "product-glow", "post-glow-001", "trace-view-001"), true);
  assert.equal(buyer.cash, buyerCash - 30);
  assert.equal(state.retailer.cash, retailerCash + 27);
  assert.equal(creatorHousehold.cash, creatorCash + 3);
  assert.equal(state.ledger.filter((entry) => entry.reason === "beauty-purchase").at(-1)?.amount, 27);
  assert.equal(state.ledger.filter((entry) => entry.reason === "creator-commission").at(-1)?.amount, 3);
  const event = state.events.at(-1)!;
  assert.equal(event.type, "beauty-purchase");
  assert.ok(event.references.includes("trace-view-001"));
});

test("purchases require stock and funds and zero stock does not transfer cash", () => {
  const state = createSociety(12);
  const buyer = state.households[0]!;
  const product = state.products[0]!;
  product.retailerStock = 0;
  const before = { buyer: buyer.cash, retailer: state.retailer.cash, ledger: state.ledger.length };
  assert.equal(purchaseProduct(state, buyer.id, product.id, "post-glow-001"), false);
  assert.deepEqual({ buyer: buyer.cash, retailer: state.retailer.cash, ledger: state.ledger.length }, before);
  product.retailerStock = 1;
  buyer.cash = 0;
  assert.equal(purchaseProduct(state, buyer.id, product.id, "post-glow-001"), false);
  assert.equal(product.retailerStock, 1);
});

test("supplier orders fulfill only from available supplier stock", () => {
  let state = createSociety(15);
  const product = state.products[0]!;
  product.retailerStock = 1;
  product.supplierStock = 2;
  state = stepSociety(state, { feedWeight: 0, gameWeight: 0, beautyWeight: 0, investingWeight: 0, retailerReorders: true });
  assert.equal(state.retailer.orders.length, 1);
  state = stepSociety(state, { feedWeight: 0, gameWeight: 0, beautyWeight: 0, investingWeight: 0, retailerReorders: true });
  assert.equal(state.retailer.orders[0]?.fulfilled, 2);
  assert.equal(state.retailer.orders[0]?.status, "partial");
  assert.equal(state.products[0]?.supplierStock, 0);
});

test("primary issuance pays company and increases total shares", () => {
  const state = createSociety(8);
  const company = state.companies[0]!;
  const buyer = state.households[3]!;
  const cash = { company: company.cash, buyer: buyer.cash };
  assert.equal(issuePrimaryShares(state, company.id, buyer.id, 3, 10), true);
  assert.equal(company.cash, cash.company + 30);
  assert.equal(buyer.cash, cash.buyer - 30);
  assert.equal(company.sharesOutstanding, 83);
  assert.equal(Object.values(company.holdings).reduce((sum, shares) => sum + shares, 0), 83);
});

test("secondary trade pays seller, not company, and preserves share total", () => {
  const state = createSociety(8);
  const company = state.companies[0]!;
  const seller = state.households[0]!;
  const buyer = state.households[3]!;
  const cash = { company: company.cash, seller: seller.cash, buyer: buyer.cash };
  assert.equal(tradeSecondaryShares(state, company.id, seller.id, buyer.id, 2, 10), true);
  assert.equal(company.cash, cash.company);
  assert.equal(seller.cash, cash.seller + 20);
  assert.equal(buyer.cash, cash.buyer - 20);
  assert.equal(company.sharesOutstanding, 80);
  assert.equal(Object.values(company.holdings).reduce((sum, shares) => sum + shares, 0), 80);
});

test("all four presets run and report required metrics", () => {
  const names = ["reels-vs-games", "ranked-vs-chronological", "beauty-limited-supply", "stock-exchange-vs-savings"] as const;
  for (const name of names) {
    const result = runPairedExperiment(getPreset(name, 4, 6));
    assert.equal(result.left.snapshot.metrics.tick, 6);
    assert.ok(Number.isFinite(result.left.snapshot.metrics.medianHouseholdWealth));
    assert.ok("employmentRate" in result.left.snapshot.metrics);
    assert.ok("feed" in result.left.snapshot.metrics.totalTimeUse);
    assert.ok("games" in result.left.snapshot.metrics.participation);
  }
});

test("several seeds run without assuming activity or a winning treatment", () => {
  const deltas = [1, 2, 17].map((seed) => runPairedExperiment(getPreset("stock-exchange-vs-savings", seed, 12)).metricDelta.medianHouseholdWealth);
  assert.ok(deltas.some((delta) => delta > 0));
  assert.ok(deltas.some((delta) => delta < 0));
  const quiet = runPairedExperiment(getPreset("reels-vs-games", 5, 0));
  assert.equal(quiet.left.snapshot.metrics.eventCount, 0);
  assert.equal(quiet.right.snapshot.metrics.eventCount, 0);
});

test("events have stable IDs, integer ticks, named subjects, changes, and references", () => {
  const state = stepSociety(createSociety(22), DEFAULT_RULES);
  assert.ok(state.events.length > 0);
  for (const event of state.events) {
    assert.match(event.id, /^evt-\d{6}-\d{4}$/);
    assert.ok(Number.isInteger(event.tick));
    assert.ok(event.subjects.every((subject) => subject.id && subject.name));
    assert.ok(event.changes.length > 0);
    assert.ok(Array.isArray(event.references));
  }
});

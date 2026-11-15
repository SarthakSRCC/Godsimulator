# Reproducibility observations

Recorded with Node 22.17.1 using the committed package and this command pattern:

```powershell
npm run preset -- <preset> <seed> 12
```

At seeds 1, 2, and 17, the `reels-vs-games` treatment shifted cumulative feed/game time from 938/90 to 75/948 hours, 903/108 to 59/948 hours, and 942/110 to 72/1002 hours respectively. The direction was consistent; wealth and beauty purchases were not fixed to a prescribed winner.

`ranked-vs-chronological` produced relatively small differences: seed 2 had 609 versus 634 feed hours and both branches had five beauty purchasers. This is an example where the declared rule differs but relatively little happens in the selected headline outcomes.

Under `beauty-limited-supply`, responsive supply reached 7, 5, and 6 purchasers while the limited branch reached 2 in each run. Supplier availability, household interest, affordability, and seeded choices still determine individual traces.

For `stock-exchange-vs-savings`, the right-minus-left median-wealth difference changed sign across the same seeds: +13.90, -16.30, and +30.80. The simulation therefore does not script either treatment as the winning civilization.

A zero-tick seed-5 control produced zero events on both sides. Equal-treatment seed-991 tests with a shared tick-3 shock produce byte-identical snapshots after 12 ticks.

These figures are observations of this small fictional model, not empirical claims or forecasts.

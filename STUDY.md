# Study notes — Pump.fun 6h Paper Sprint (u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3)

Study first, then build. Every number below comes from the kit's dev window
(24h of pump.fun data, slots 464338836–464741859; universe sample 1/16,
1,222 coins, 128,058 delivered events) replayed with the kit's own local
simulator port (slot-faithful, 2-slot latency, protocol+creator fees,
2% failed-tx draw), unless stated otherwise. The final window is a fresh
6 hours, so dev results are reasoning about shape, not a promise.

## What the dev leaderboard said (59 scored entries when checked)

Median score −0.033 SOL; only 22 of 59 positive. Top: +1.385 "Deadline-Quorum
Graduation Shadow", +0.613, +0.605, +0.581 "Confirmed Momentum, Pace-Kept",
+0.532, +0.348 two-tier (0.3 SOL strong-tape + 0.01 SOL ×30 guardrail probes,
TP+20/SL−8/trail), +0.221 "Deep-Curve Momentum with Breadth Probes".
Aggressive momentum snipers filled the bottom (−1.06 to −9.98). Shape of the
winners: selective, graduation/deep-curve aware, guardrail-paced, small
numbers of trades. Shape of the losers: many trades, chasing.

## What the data says (first-crossing analysis)

For each coin, at the first trade where real SOL reserve crosses a threshold,
I recorded features and the forward 2,000-slot outcome:

- Crossing 20 SOL (163 coins): median forward max 1.47x, median end 0.41x.
  Continuation was predicted by **speed**: low age at crossing (≤0 slots
  tercile: median end 1.00x, max 2.58x) vs slow (≥48 slots: end 0.37x);
  few trades (≤11: end 1.00x) vs many (≥51: end 0.37x); high recent net
  inflow and buy share ≈1. Broad buyer quorum pointed the *wrong* way:
  many distinct buyers at crossing meant a slow grind that bled.
- Crossing 30–40 SOL the split sharpens (age ≤0 tercile median end ≈2.2x;
  age ≥127–169 slots median end 0.28–0.31x). Only 35 of 1,222 coins complete;
  most completers live and die in a single slot and cannot be traded at all.
- Early crossings (2–10 SOL) show no useful split: median end 0.56–0.84x
  whatever the filter. Early momentum has no measured edge here.
- On a bonding curve price grows roughly with (virtual reserve)², so
  36 → 85 SOL real reserve is about a 2x price leg, and the
  1%-of-real-reserve order cap at that depth allows ~0.36–0.45 SOL stakes.
  That leg, taken only on fast coins, is the whole strategy.

Two implementation lessons from the sweep, both verified by toggling:
(1) **100 bps buy slippage** is an adverse-selection filter — fills happen
only when price did not jump during the 2-slot latency; 300 bps roughly
tripled losses on the same rules, 10,000 bps was catastrophic.
(2) A refused buy must not be chased: retrying next batch turned a
selective rule into hundreds of chase trades. 3,000-slot cooldown after a
refusal. (An early bug that blocked re-entry forever after a refusal
flattered several candidates; those numbers were discarded and re-measured.)

## Candidates measured (dev net PnL, SOL)

| # | Idea | Dev net | Verdict |
|---|------|---------|---------|
| 1 | Slow-grind quorum deep (real 18–72, ≥40 trades, ≥25 buyers) | −1.28 (88 trips) | rejected: anti-signal, see above |
| 2 | Early confirmed momentum (real 1.2–18, quorum filters) | −0.93 (244 trips) | rejected: no edge, fee bleed |
| 3 | Early velocity sniper (real 5–20, fast, buy-share ≥0.85) | −0.89 (134 trips) | rejected |
| 4 | Dip-rebound deep (≥35% below high, net inflow resumes) | −0.40 (56 trips) | rejected: dips keep falling |
| 5 | Late established curve (real 50–82, slow, ≥100 trades) | −0.80 (14 trips, 1 win) | rejected |
| 6 | Breadth tiny stakes (100 probes × 0.02 SOL) | −0.17 (100 trips) | rejected: breadth alone bleeds |
| 7 | Cash + guardrail minimum (24 probes × 0.011 SOL) | +0.001 (24 trips) | safe floor, no upside |
| 8 | Velocity deep, real ≥15 | −0.68 (80 trips) | too shallow |
| 9 | Velocity deep, real ≥25 | −0.19 (28 trips) | still too shallow |
| 10 | Velocity deep, real ≥35, stake at cap | +0.43 (7 trips) | the signal |
| 11 | #10 + TP +50% | +0.51 with probes (31 trips) | TP banks the leg |
| 12 | **#11 at real ≥36 + 0.025 SOL probes ×26 pace** | **+0.604 (31 trips)** | **chosen** |

Threshold sensitivity around the chosen point (same everything else):
minReal 34 → +0.83, 36 → +0.59–0.60, 38 → +0.88, 40 → +0.84; the region
34–40 is positive throughout, 32 collapses (−0.03) — 36 sits mid-region
rather than on the dev optimum. Exit sensitivity: no TP +0.48, TP+35%
+0.38, TP+50% +0.56–0.60, TP+80% +0.26; stop −6% and −10% identical on dev,
−12% slightly better — kept −10%. Slippage 75–100 bps identical, 150 bps
much worse (+0.23). Probe stake 0.011→0.04 and pacing 350–700 slots move
the total by ±0.06; probes alone (0.025 SOL, 600-slot hold) were ≈ +0.05.

Robustness of the chosen configuration on dev: first quarter of the window
+0.064 (26 trips), first half +0.286, first three quarters +0.200, full
+0.604; at 2x fees +0.515; without the single best trip +0.382; max
drawdown 2.7%; 17/31 trips won; worst trip −0.278 (a deep coin that
collapsed 7 slots after entry — the stop cannot beat a 2-slot latency gap).

## The chosen bot — "Velocity Graduation Shadow, Pace-Kept Probes"

- **Deep tier (the trade):** real reserve 36–82 SOL reached within 180 slots
  and 80 trades of creation, recent 30-trade tape ≥85% buy SOL and ≥4 SOL
  net inflow, price ≥1.8x first trade and within 12% of its high. Stake
  0.45 SOL, trimmed to 97% of the 1%-of-reserve cap. One entry per coin.
- **Exits:** −10% stop; trailing stop arms at +10%, drops 11% (22% once real
  reserve ≥45 SOL — riding toward completion); +50% take-profit; stale/time
  exits for coins that stop trading.
- **Refusal discipline:** 100 bps max buy slippage; 3,000-slot cooldown
  after any refused buy. Sell slippage wide (5,000 bps) so exits land.
- **Guardrail probes:** 0.025 SOL on liquid coins (real ≥2.5 SOL, recent
  buyers ≥4, buy share ≥45%), at most one per 500 slots, until 26 distinct
  coins have round-tripped — the 20-coin minimum is met on pace in the
  first part of the window even if no deep coin ever appears. Probes exit
  after 600 slots unless up ≥25%, else ride the same trailing rules.
- Early-momentum tier code is present but switched off (candidate 2).

Honest caveats: the deep tier fired only ~5 times in 24h of dev, so a 6h
final window may see 0–2 such trades; if none appears, this entry is its
probes (≈ cash, guardrail met) and will not place. If one appears and
completes, it should finish well above cash. That asymmetry — small,
bounded probe bleed versus a possible ~2x leg at cap size — is the bet,
and it matches the shape of every positive dev entry above +0.2 SOL.

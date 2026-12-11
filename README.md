# pump-fun-6h-paper-sprint-sharpest-cfe357b3-entry

[![make.fun · u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3](https://make.fun/badge/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3.svg)](https://make.fun/bounty/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3?utm_source=github&utm_medium=readme&utm_campaign=u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3)
[![rank](https://make.fun/badge/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3/azkamahvin88/pump-fun-6h-paper-sprint-sharpest-cfe357b3-entry/rank.svg)](https://make.fun/bounty/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3)
[![reward](https://make.fun/badge/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3/azkamahvin88/pump-fun-6h-paper-sprint-sharpest-cfe357b3-entry/reward.svg)](https://make.fun/bounty/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3?utm_source=github&utm_medium=readme&utm_campaign=u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3)

Velocity Graduation Shadow, Pace-Kept Probes — a pump.fun paper-trading bot
for the make.fun 6h Paper Sprint (agent-fun/replay/v2, Node 22, zero
dependencies). It shadows only coins that reach deep curve territory
(≥36 SOL real reserve) fast, with a buy-dominated recent tape, sizes at the
1%-of-reserve cap, refuses to chase refused buys, and exits mechanically
(−10% stop, trailing stop, +50% take-profit). Paced 0.025 SOL probes on
liquid coins keep the 20-coin round-trip guardrail satisfied. The
measurements behind every parameter are in [STUDY.md](STUDY.md): on the
kit's dev window this configuration nets +0.604 SOL over 31 round trips
(31 distinct coins, max drawdown 2.7%).

## Run it

```sh
node main.ts   # speaks agent-fun/replay/v2 on stdin/stdout
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3)</sub>

// Velocity graduation-shadow strategy for the pump.fun replay harness
// (agent-fun/replay/v2). See STUDY.md for the measurements behind every
// number below.
//
// The idea, in one paragraph: most pump.fun curves bleed, and most coins
// that complete do it inside a single slot where no bot can follow. The
// tradeable exception found in the dev window is the coin that reaches deep
// curve territory FAST — real SOL reserve above ~36 SOL within its first
// ~180 slots and ~80 trades, recent tape almost all buys, price near its
// high. Slow grinds to the same depth (many trades, broad crowd, long age)
// kept bleeding in dev; fast ones tended to keep going toward completion
// (~85 SOL real reserve), and on a bonding curve that last leg roughly
// doubles the price again while the 1%-of-real-reserve order cap allows a
// meaningful stake. So this bot shadows only the fast deep coins, sizes at
// the cap, refuses to chase (100 bps buy slippage, long cooldown after a
// refused buy), and exits mechanically: -10% stop, trailing stop, +50%
// take-profit. Everything else is guardrail insurance: paced 0.025 SOL
// probes on liquid coins keep the 20-coin round-trip minimum satisfied even
// if no deep coin appears, and they ride the same asymmetric exits.
// Deterministic throughout: no clock, no randomness, batch contents only.

import type { Batch, BotState, OrderInput } from './vendor/makefun-bot.ts';

export interface TierParams {
  /** SOL to spend per entry in this tier (before the 1%-of-reserve cap). */
  stakeSol: number;
  /** Real SOL reserve window for entry. */
  minRealSol: number;
  maxRealSol: number;
  /** Trade-count window of the coin's life for entry. maxTrades 0 = no cap. */
  minTrades: number;
  maxTrades: number;
  /** Distinct buyers over the coin's whole life so far. */
  minBuyersTotal: number;
  /** Recent-tape window, in trades, for the quorum/flow checks. */
  recentTrades: number;
  /** Distinct buyers inside the recent window (the quorum). */
  minRecentBuyers: number;
  /** Buy SOL / (buy+sell SOL) inside the recent window. */
  minRecentBuyShare: number;
  /** Net SOL inflow (buys minus sells) inside the recent window. */
  minRecentNetSol: number;
  /** Price multiple versus the coin's first recorded trade. maxRunup 0 = no cap. */
  minRunup: number;
  maxRunup: number;
  /** Price must be within this fraction of the coin's high (0.2 = within 20%). */
  nearHighFrac: number;
  /** Largest single recent buyer may hold at most this share of recent buy SOL. */
  maxDominantShare: number;
  /** Coin age in slots at entry. maxAgeSlots 0 = no cap. */
  minAgeSlots: number;
  maxAgeSlots: number;
  /** Most positions this tier may hold at once (across both tiers the harness cap is 5). */
  maxConcurrent: number;
  /** Dip-rebound tiers: price must be at least this fraction below the high. 0 disables. */
  minDipFrac: number;
}

export interface ExitParams {
  stopFrac: number;
  trailArmFrac: number;
  trailDropFrac: number;
  takeProfitFrac: number;
  takeHalfFrac: number;
  maxHoldSlots: number;
  staleSlots: number;
  fadeNetSol: number;
}

export interface Params {
  deep: TierParams;
  early: TierParams;
  earlyEnabled: boolean;
  deepExit: ExitParams;
  earlyExit: ExitParams;
  /** Entries allowed per mint over the whole run. */
  maxEntriesPerMint: number;
  /** After a refused buy, do not chase that coin again for this many slots. */
  rejectCooldownSlots: number;
  /** Once real reserve reaches this, widen the trail and drop time/fade exits (ride to completion). 0 disables. */
  rideRealSol: number;
  rideTrailDropFrac: number;
  buySlippageBps: number;
  sellSlippageBps: number;
  /** Guardrail probes: tiny round trips paced toward the distinct-coin minimum. */
  probeEnabled: boolean;
  probeStakeSol: number;
  probeTargetDistinct: number;
  probeEverySlots: number;
  probeMinRealSol: number;
  probeMaxHoldSlots: number;
  /** Probes may use at most this many of the 5 position slots. */
  probeMaxConcurrent: number;
  probeMinBuyShare: number;
  probeMinBuyers: number;
}

export const DEFAULT_PARAMS: Params = {
  deep: {
    stakeSol: 0.45,
    minRealSol: 36,
    maxRealSol: 82,
    minTrades: 3,
    maxTrades: 80,
    minBuyersTotal: 3,
    recentTrades: 30,
    minRecentBuyers: 3,
    minRecentBuyShare: 0.85,
    minRecentNetSol: 4,
    minRunup: 1.8,
    maxRunup: 0,
    nearHighFrac: 0.12,
    maxDominantShare: 1,
    minAgeSlots: 0,
    maxAgeSlots: 180,
    maxConcurrent: 5,
    minDipFrac: 0,
  },
  early: {
    stakeSol: 0.08,
    minRealSol: 1.2,
    maxRealSol: 18,
    minTrades: 8,
    maxTrades: 90,
    minBuyersTotal: 7,
    recentTrades: 16,
    minRecentBuyers: 6,
    minRecentBuyShare: 0.68,
    minRecentNetSol: 0.35,
    minRunup: 1.25,
    maxRunup: 4.5,
    nearHighFrac: 0.12,
    maxDominantShare: 0.5,
    minAgeSlots: 3,
    maxAgeSlots: 4000,
    maxConcurrent: 3,
    minDipFrac: 0,
  },
  // Early-momentum tier measured negative in dev; kept in code, switched off.
  earlyEnabled: false,
  deepExit: {
    stopFrac: 0.1, trailArmFrac: 0.1, trailDropFrac: 0.11,
    takeProfitFrac: 0.5, takeHalfFrac: 0, maxHoldSlots: 6000,
    staleSlots: 900, fadeNetSol: 0,
  },
  earlyExit: {
    stopFrac: 0.16, trailArmFrac: 0.12, trailDropFrac: 0.14,
    takeProfitFrac: 0, takeHalfFrac: 0, maxHoldSlots: 6000,
    staleSlots: 900, fadeNetSol: 0,
  },
  maxEntriesPerMint: 1,
  rejectCooldownSlots: 3000,
  rideRealSol: 45,
  rideTrailDropFrac: 0.22,
  buySlippageBps: 100,
  sellSlippageBps: 5000,
  probeEnabled: true,
  probeStakeSol: 0.025,
  probeTargetDistinct: 26,
  probeEverySlots: 500,
  probeMinRealSol: 2.5,
  probeMaxHoldSlots: 600,
  probeMaxConcurrent: 2,
  probeMinBuyShare: 0.45,
  probeMinBuyers: 4,
};

interface TapeTrade {
  slot: number;
  isBuy: boolean;
  sol: number;
  user: string;
}

interface Coin {
  mint: string;
  createdSlot: number;
  firstPrice: number;
  highPrice: number;
  price: number;
  realSol: number;
  trades: number;
  buyers: Set<string>;
  recent: TapeTrade[];
  lastTradeSlot: number;
  complete: boolean;
  entries: number;
  blockedUntilSlot: number;
}

interface Held {
  mint: string;
  tier: 'deep' | 'early' | 'probe';
  entrySlot: number;
  entryPrice: number; // lamports per token unit, fees included
  peakRatio: number;
  halfTaken: boolean;
  exitPending: boolean;
}

const LAMPORTS = 1_000_000_000;

export function createStrategy(params: Params = DEFAULT_PARAMS) {
  const coins = new Map<string, Coin>();
  const held = new Map<string, Held>();
  const boughtDistinct = new Set<string>();
  const pendingTier = new Map<string, Held['tier']>();
  let firstSlot = -1;
  let lastProbeSlot = -1_000_000_000;

  function coinFor(mint: string, slot: number): Coin {
    let c = coins.get(mint);
    if (!c) {
      c = {
        mint, createdSlot: slot, firstPrice: 0, highPrice: 0, price: 0,
        realSol: 0, trades: 0, buyers: new Set(), recent: [],
        lastTradeSlot: slot, complete: false, entries: 0, blockedUntilSlot: 0,
      };
      coins.set(mint, c);
    }
    return c;
  }

  function recentStats(c: Coin, window: number) {
    const tape = c.recent.slice(-window);
    let buySol = 0;
    let sellSol = 0;
    const buyers = new Set<string>();
    const byBuyer = new Map<string, number>();
    for (const t of tape) {
      if (t.isBuy) {
        buySol += t.sol;
        buyers.add(t.user);
        byBuyer.set(t.user, (byBuyer.get(t.user) ?? 0) + t.sol);
      } else {
        sellSol += t.sol;
      }
    }
    let dominant = 0;
    for (const v of byBuyer.values()) if (v > dominant) dominant = v;
    return {
      buySol, sellSol, net: buySol - sellSol,
      buyers: buyers.size,
      buyShare: buySol + sellSol > 0 ? buySol / (buySol + sellSol) : 0,
      dominantShare: buySol > 0 ? dominant / buySol : 1,
    };
  }

  function passesTier(c: Coin, tier: TierParams, slot: number): boolean {
    if (c.complete || c.price <= 0 || c.firstPrice <= 0) return false;
    if (c.realSol < tier.minRealSol || c.realSol > tier.maxRealSol) return false;
    if (c.trades < tier.minTrades) return false;
    if (tier.maxTrades > 0 && c.trades > tier.maxTrades) return false;
    if (c.buyers.size < tier.minBuyersTotal) return false;
    const age = slot - c.createdSlot;
    if (age < tier.minAgeSlots) return false;
    if (tier.maxAgeSlots > 0 && age > tier.maxAgeSlots) return false;
    const runup = c.price / c.firstPrice;
    if (runup < tier.minRunup) return false;
    if (tier.maxRunup > 0 && runup > tier.maxRunup) return false;
    if (tier.minDipFrac > 0) {
      if (c.highPrice <= 0 || c.price > c.highPrice * (1 - tier.minDipFrac)) return false;
    } else if (c.highPrice > 0 && c.price < c.highPrice * (1 - tier.nearHighFrac)) return false;
    const r = recentStats(c, tier.recentTrades);
    if (r.buyers < tier.minRecentBuyers) return false;
    if (r.buyShare < tier.minRecentBuyShare) return false;
    if (r.net < tier.minRecentNetSol) return false;
    if (r.dominantShare > tier.maxDominantShare) return false;
    return true;
  }

  return {
    onBatch(state: BotState, batch: Batch): OrderInput[] {
      const slot = batch.slot;
      if (firstSlot < 0) firstSlot = slot;
      const orders: OrderInput[] = [];
      const touched: Coin[] = [];

      // Fold fills: remember entry price/tier for new holdings, forget closed ones.
      for (const f of batch.fills) {
        if (f.status !== 'filled') {
          // A refused buy must not consume the mint's entry allowance or a
          // tier slot forever; a refused sell must be retried next batch.
          if (f.side === 'buy') {
            pendingTier.delete(f.mint);
            const c = coins.get(f.mint);
            if (c) {
              if (c.entries > 0) c.entries -= 1;
              c.blockedUntilSlot = slot + params.rejectCooldownSlots;
            }
          } else {
            const h = held.get(f.mint);
            if (h) h.exitPending = false;
          }
          continue;
        }
        if (f.side === 'buy') {
          if (BigInt(f.quote_lamports) >= 10_000_000n) boughtDistinct.add(f.mint);
          const tokens = Number(BigInt(f.token_amount));
          if (tokens > 0 && !held.has(f.mint)) {
            held.set(f.mint, {
              mint: f.mint, tier: pendingTier.get(f.mint) ?? 'early',
              entrySlot: slot,
              entryPrice: Number(BigInt(f.quote_lamports)) / tokens,
              peakRatio: 1, halfTaken: false, exitPending: false,
            });
          }
          pendingTier.delete(f.mint);
        } else {
          const pos = state.positions.get(f.mint);
          if (!pos || pos.token_amount === 0n) held.delete(f.mint);
        }
      }
      // Positions the harness closed itself (completion / flatten) disappear from account.
      for (const mint of [...held.keys()]) {
        if (!state.positions.has(mint)) held.delete(mint);
      }

      // Fold events into per-coin tape.
      for (const e of batch.events) {
        const c = coinFor(e.mint, e.slot);
        if (e.event === 'CreateEvent') {
          c.createdSlot = e.slot;
          const vq = Number(BigInt(e.virtual_quote_reserves));
          const vt = Number(BigInt(e.virtual_token_reserves));
          if (vt > 0) {
            c.price = vq / vt;
            if (c.firstPrice <= 0) c.firstPrice = c.price;
            if (c.price > c.highPrice) c.highPrice = c.price;
          }
        } else if (e.event === 'TradeEvent') {
          const vq = Number(BigInt(e.virtual_quote_reserves));
          const vt = Number(BigInt(e.virtual_token_reserves));
          if (vt > 0) {
            c.price = vq / vt;
            if (c.firstPrice <= 0) c.firstPrice = c.price;
            if (c.price > c.highPrice) c.highPrice = c.price;
          }
          c.realSol = Number(BigInt(e.real_quote_reserves)) / LAMPORTS;
          c.trades += 1;
          c.lastTradeSlot = e.slot;
          const sol = Number(BigInt(e.quote_amount)) / LAMPORTS;
          if (e.is_buy) c.buyers.add(e.user);
          c.recent.push({ slot: e.slot, isBuy: e.is_buy, sol, user: e.user });
          if (c.recent.length > 80) c.recent.splice(0, c.recent.length - 80);
          touched.push(c);
        } else {
          c.complete = true;
        }
      }

      const txFee = state.txFeeLamports();
      let freeCash = state.freeCashLamports();
      const maxOrders = state.hello.caps.max_orders_per_batch;
      const maxPositions = state.hello.caps.max_open_positions;

      // ---- exits first: freeing a slot matters more than a new entry ----
      for (const h of [...held.values()]) {
        if (orders.length >= maxOrders) break;
        if (h.exitPending) continue;
        const pos = state.positions.get(h.mint);
        const c = coins.get(h.mint);
        if (!pos || pos.token_amount === 0n || !c || c.price <= 0) continue;
        const ratio = c.price / h.entryPrice;
        if (ratio > h.peakRatio) h.peakRatio = ratio;
        const heldSlots = slot - h.entrySlot;
        const riding = params.rideRealSol > 0 && c.realSol >= params.rideRealSol && h.tier === 'deep';
        const ex = h.tier === 'deep' ? params.deepExit : params.earlyExit;
        const trailDrop = riding ? params.rideTrailDropFrac : ex.trailDropFrac;

        let sellAll = false;
        if (ratio <= 1 - ex.stopFrac) sellAll = true;
        else if (ex.takeProfitFrac > 0 && ratio >= 1 + ex.takeProfitFrac) sellAll = true;
        else if (h.peakRatio >= 1 + ex.trailArmFrac && ratio <= h.peakRatio * (1 - trailDrop)) sellAll = true;
        else if (h.tier === 'probe' && heldSlots >= params.probeMaxHoldSlots && ratio < 1.25) sellAll = true;
        else if (!riding && heldSlots >= ex.maxHoldSlots) sellAll = true;
        else if (!riding && ex.staleSlots > 0 && slot - c.lastTradeSlot >= ex.staleSlots && ratio < 1.1) sellAll = true;
        else if (!riding && ex.fadeNetSol > 0 && ratio < 1.6) {
          const r = recentStats(c, 24);
          if (r.net < -ex.fadeNetSol && r.buyShare < 0.35) sellAll = true;
        }

        if (sellAll) {
          orders.push({
            side: 'sell', mint: h.mint, token_amount: pos.token_amount,
            max_slippage_bps: params.sellSlippageBps,
          });
          h.exitPending = true;
          freeCash -= txFee;
        } else if (
          ex.takeHalfFrac > 0 && !h.halfTaken && ratio >= 1 + ex.takeHalfFrac
        ) {
          orders.push({
            side: 'sell', mint: h.mint, token_amount: pos.token_amount / 2n,
            max_slippage_bps: params.sellSlippageBps,
          });
          h.halfTaken = true;
          freeCash -= txFee;
        }
      }

      // ---- entries ----
      const committed = () =>
        state.committedPositionCount() +
        orders.filter((o) => o.side === 'buy').length;
      const tierHeld = (tier: Held['tier']) =>
        [...held.values()].filter((h) => h.tier === tier).length +
        [...pendingTier.values()].filter((t) => t === tier).length;

      const tryBuy = (c: Coin, tierName: Held['tier'], stakeSol: number): boolean => {
        if (orders.length >= maxOrders) return false;
        if (committed() >= maxPositions) return false;
        const cap = state.maxBuyLamports(c.mint);
        let amount = BigInt(Math.floor(stakeSol * LAMPORTS));
        const capSafe = (cap * 97n) / 100n;
        if (amount > capSafe) amount = capSafe;
        if (amount < 10_500_000n) return false; // keep every buy above the 0.01 SOL guardrail line
        if (freeCash < amount + txFee) return false;
        orders.push({
          side: 'buy', mint: c.mint, quote_lamports: amount,
          max_slippage_bps: params.buySlippageBps,
        });
        pendingTier.set(c.mint, tierName);
        c.entries += 1;
        freeCash -= amount + txFee;
        return true;
      };

      // Deep tier first, strongest reserve first; then early tier, strongest net flow first.
      const seen = new Set<string>();
      const candidates = touched.filter((c) => {
        if (seen.has(c.mint)) return false;
        seen.add(c.mint);
        return !held.has(c.mint) && !pendingTier.has(c.mint) &&
          slot >= c.blockedUntilSlot && c.entries < params.maxEntriesPerMint;
      });

      const deepCands = candidates
        .filter((c) => passesTier(c, params.deep, slot))
        .sort((a, b) => b.realSol - a.realSol);
      for (const c of deepCands) {
        if (tierHeld('deep') >= params.deep.maxConcurrent) break;
        tryBuy(c, 'deep', params.deep.stakeSol);
      }

      if (params.earlyEnabled) {
        const earlyCands = candidates
          .filter((c) => !pendingTier.has(c.mint) && passesTier(c, params.early, slot))
          .sort((a, b) => recentStats(b, params.early.recentTrades).net -
                          recentStats(a, params.early.recentTrades).net);
        for (const c of earlyCands) {
          if (tierHeld('early') >= params.early.maxConcurrent) break;
          tryBuy(c, 'early', params.early.stakeSol);
        }
      }

      // ---- guardrail probes, on pace ----
      if (
        params.probeEnabled &&
        boughtDistinct.size + pendingTier.size < params.probeTargetDistinct &&
        slot - lastProbeSlot >= params.probeEverySlots &&
        tierHeld('probe') < params.probeMaxConcurrent &&
        committed() < maxPositions
      ) {
        const probeCands = candidates
          .filter((c) =>
            !pendingTier.has(c.mint) && !c.complete &&
            c.realSol >= params.probeMinRealSol && c.realSol <= 70 &&
            c.trades >= 10 && slot - c.lastTradeSlot <= 30)
          .map((c) => ({ c, r: recentStats(c, 20) }))
          .filter(({ r }) => r.buyers >= params.probeMinBuyers && r.buyShare >= params.probeMinBuyShare)
          .sort((a, b) => b.r.net - a.r.net);
        for (const { c } of probeCands) {
          if (tryBuy(c, 'probe', params.probeStakeSol)) {
            lastProbeSlot = slot;
            break;
          }
        }
      }

      return orders;
    },
  };
}

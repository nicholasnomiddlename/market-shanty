# CEX Cross-Venue Arbitrage Monitoring

## Overview

This system monitors price differences between **Kraken (tier-1)** and **tier-2 CEXs** (MEXC, Gate.io, HTX) for arbitrage opportunities.

**Target Assets:**
- **SOL** - High volatility, frequent dislocations expected
- **PAXG** - Gold-backed stablecoin, zero volatility risk

**Strategy:** Exploit slower price updates on tier-2 exchanges vs efficient tier-1 pricing.

## What's Built

### CEX Adapters (Read-Only, No Auth Required)

- **Kraken** - [src/monitors/cex/kraken.ts](src/monitors/cex/kraken.ts)
- **MEXC** - [src/monitors/cex/mexc.ts](src/monitors/cex/mexc.ts)
- **Gate.io** - [src/monitors/cex/gateio.ts](src/monitors/cex/gateio.ts)
- **HTX** - [src/monitors/cex/htx.ts](src/monitors/cex/htx.ts)

Each adapter fetches:
- **Ticker prices** (bid, ask, last)
- **Order book depth** (up to $5K liquidity)
- **24h volume**

### Cross-Venue Monitor

[src/monitors/cross-venue-monitor.ts](src/monitors/cross-venue-monitor.ts)

**What it does:**
1. Polls all venues every 5 seconds
2. Compares Kraken (tier-1) vs each tier-2 CEX
3. Detects spreads >1.5%
4. Calculates arbitrage profit for $200 trade
5. Logs all opportunities with detailed metrics

## API Request Volume

**Per 5-second polling cycle:**
- 13 total requests across all venues
- **156 requests/minute**
- **9,360 requests/hour**

**Rate Limits:**
- Kraken: 15 req/sec (we use 0.6) ✅
- MEXC: 20 req/sec (we use 0.8) ✅
- Gate.io: 90 req/sec (we use 0.6) ✅
- HTX: 10 req/sec (we use 0.6) ✅

**All well below limits** - no concerns about rate limiting.

## Usage

### Quick Test (30 seconds)

```bash
npm run monitor:cex
```

This will:
- Connect to all 4 venues
- Poll prices every 5 seconds
- Show any dislocations >1.5%
- Exit after 30 seconds with summary

### Continuous Monitoring

```bash
# Run indefinitely, save to log
npm run monitor:cex | tee logs/cex-monitor-$(date +%Y%m%d).log
```

### Configuration

Edit [.env](.env):

```env
# Minimum spread to log (percent)
MIN_CEX_SPREAD_PERCENT=1.5

# Polling frequency (milliseconds)
CEX_POLL_INTERVAL_MS=5000
```

## What You'll See

### When Running

```
🌐 Starting Cross-Venue Price Monitor...
✅ Cross-venue monitoring active

# Every 5 seconds it checks prices
# If spread >1.5%, you'll see:

💰 CROSS-VENUE DISLOCATION DETECTED
  asset: SOL
  spread: 2.34%
  direction: tier2_cheap
  tier1: Kraken: $203.45
  tier2: MEXC: $199.12
  arbitrage:
    buy: MEXC @ $199.50
    sell: Kraken @ $202.89
    profit: $4.12 (2.06%)
```

### Summary (Every 5 Minutes)

```
📈 CROSS-VENUE SUMMARY
  totalDislocations: 12
  lastHour: 3
  byAsset: { SOL: 2, PAXG: 1 }
  byTier2: { MEXC: 1, Gate.io: 2 }

💎 Dislocation stats (last hour)
  avgSpread: 1.89%
  maxSpread: 3.12%
  avgProfit: $3.45
  profitable: 3
```

## Data Collection Goals

Run for **2 weeks** to answer:

### Key Questions

1. **Frequency**: How many opportunities per day?
2. **Spreads**: Average spread size? Typically >2%?
3. **Duration**: How long do opportunities last?
4. **Venue Patterns**: Which CEX is most inefficient?
5. **Asset Patterns**: SOL or PAXG better?
6. **Time Patterns**: Specific hours with more activity?

### Decision Criteria

**Proceed to Phase 2 if:**
- ✅ >3 opportunities per week on SOL
- ✅ Average spread >1.5% after fees
- ✅ Opportunities last >90 seconds
- ✅ Clear winner among tier-2 CEXs

**Stop if:**
- ❌ <2 opportunities per week
- ❌ Average spread <1%
- ❌ Opportunities disappear <60 seconds
- ❌ All tier-2 CEXs equally efficient (no edge)

## Analysis Commands

After running for a few days:

```bash
# Count total dislocations logged
grep "CROSS-VENUE DISLOCATION" logs/cex-monitor-*.log | wc -l

# See all SOL opportunities
grep "CROSS-VENUE DISLOCATION" logs/cex-monitor-*.log | grep "SOL"

# See all PAXG opportunities
grep "CROSS-VENUE DISLOCATION" logs/cex-monitor-*.log | grep "PAXG"

# Extract profit amounts
grep "profit:" logs/cex-monitor-*.log
```

## Technical Details

### Asset Coverage

| Asset | Kraken | MEXC | Gate.io | HTX |
|-------|--------|------|---------|-----|
| **SOL** | ✅ SOL/USD | ✅ SOL/USDT | ✅ SOL/USDT | ✅ SOL/USDT |
| **PAXG** | ✅ PAXG/USD | ✅ PAXG/USDT | ✅ PAXG/USDT | ❌ Not listed |

### Profit Calculation

For a **$200 trade**:

```typescript
buyQuantity = $200 / buyPrice
sellProceeds = buyQuantity × sellPrice
grossProfit = sellProceeds - $200

fees = $200 × 0.003  // 0.3% total (tier-1 + tier-2)
netProfit = grossProfit - fees
```

### Liquidity Depth

Each venue price includes:
- **Bid depth**: USD value of bids up to $5K
- **Ask depth**: USD value of asks up to $5K

This ensures we can actually execute trades of our size.

## Known Issues

1. **HTX doesn't list PAXG** - Only SOL available
2. **USDT vs USD** - Assumes 1:1 (ignores small USDT premium)
3. **No WebSockets yet** - Polling only (fine for Phase 1)

## Next Steps

### After 2 Weeks of Data

**If opportunities exist:**
1. Analyze which CEX is most inefficient
2. Determine optimal trade size
3. Research account opening requirements
4. Decide on entity structure (if needed)
5. Move to Phase 2: Paper trading

**If opportunities don't exist:**
1. Try other assets (TRX, XRP)
2. Lower spread threshold (try 1.0%)
3. Try different tier-2 CEXs (KuCoin, BitMart)
4. Pivot strategy

## Comparison to Pump.fun Strategy

| Factor | Pump.fun | CEX/DEX Tier-2 |
|--------|----------|----------------|
| **Risk** | High (shitcoins) | Low (established assets) |
| **Frequency** | 2-5/week | 3-10/week (estimated) |
| **Window** | 30-120 seconds | 2-5 minutes |
| **Profit/trade** | 2-5% | 1-2% |
| **Custody risk** | None | Medium (CEX deposits) |
| **Scalability** | Low | Higher |
| **Competition** | MEV bots | Slow market makers |

**Why pursue both?**
- Diversification of strategies
- Different risk profiles
- CEX strategy may be more reliable
- Can run both monitors simultaneously

---

## Files Created

```
src/types/cex.ts                    # CEX adapter interfaces
src/monitors/cex/kraken.ts          # Kraken adapter
src/monitors/cex/mexc.ts            # MEXC adapter
src/monitors/cex/gateio.ts          # Gate.io adapter
src/monitors/cex/htx.ts             # HTX adapter
src/monitors/cross-venue-monitor.ts # Main orchestrator
test-cex-monitor.ts                 # Test script
```

## Resources

- [Strategy Doc](docs/07-cex-dex-cross-venue-revised.md) - Full strategy details
- [Kraken API Docs](https://docs.kraken.com/rest/)
- [MEXC API Docs](https://mexcdevelop.github.io/apidocs/)
- [Gate.io API Docs](https://www.gate.io/docs/developers/apiv4/)
- [HTX API Docs](https://huobiapi.github.io/docs/spot/v1/en/)

---

**Status**: ✅ Phase 1A Complete - Ready for monitoring
**Next**: Run for 2 weeks, collect data, analyze results

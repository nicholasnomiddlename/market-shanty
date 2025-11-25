# CEX Cross-Venue Monitoring - Quick Start

## TL;DR

You now have **monitoring infrastructure for tier-1 vs tier-2 CEX arbitrage** on SOL and PAXG.

**Run this:**
```bash
npm run monitor:cex
```

**What it does:**
- Checks Kraken vs (MEXC, Gate.io, HTX) every 5 seconds
- Logs any spread >1.5%
- Calculates arbitrage profit for $200 trades
- Zero API auth required (read-only public APIs)

## Why This Strategy

**Better than Pump.fun chaos window:**
- ✅ **Lower risk** - Holding SOL/PAXG, not shitcoins
- ✅ **PAXG = zero volatility** - Gold-backed, safe inventory
- ✅ **Longer windows** - 2-5 minutes vs 30 seconds
- ✅ **Less competition** - Tier-2 CEXs are slow, not MEV
- ✅ **Scalable** - Can trade larger sizes on established assets

**The thesis:**
Tier-2 CEXs (MEXC, Gate.io, HTX) have slower market makers than tier-1 (Kraken). This creates brief pricing inefficiencies you can exploit.

## API Request Volume

**13 requests per 5 seconds** across all venues

**Per hour: ~9,360 requests**

**Rate limits:**
- All exchanges: 10-90 req/sec
- Our usage: 0.6-0.8 req/sec per exchange

**Result: 15-150x headroom on all APIs** ✅

## What to Expect

### If Opportunities Exist

```
💰 CROSS-VENUE DISLOCATION DETECTED
  asset: SOL
  spread: 2.34%
  buy: MEXC @ $199.50
  sell: Kraken @ $202.89
  profit: $4.12 (2.06%)
```

### If No Opportunities (More Likely)

```
✅ Test Results
  total: 0
  profitable: 0
```

**This is normal!** Opportunities are rare. Need to run for days/weeks.

## Configuration

**In [.env](.env):**

```env
# Minimum spread to log
MIN_CEX_SPREAD_PERCENT=1.5

# How often to check (milliseconds)
CEX_POLL_INTERVAL_MS=5000
```

**Adjust these if:**
- Want to see smaller spreads (try 1.0%)
- Want faster polling (try 3000ms)
- Want to reduce API load (try 10000ms)

## Run for 2 Weeks

```bash
# Run continuously, save to log
mkdir -p logs
npm run monitor:cex | tee logs/cex-monitor-$(date +%Y%m%d).log

# Or run in background (nohup)
nohup npm run monitor:cex > logs/cex-monitor-$(date +%Y%m%d).log 2>&1 &
```

## After 2 Weeks

### Analyze Results

```bash
# Count opportunities
grep "DISLOCATION DETECTED" logs/cex-monitor-*.log | wc -l

# SOL vs PAXG
grep "DISLOCATION" logs/cex-monitor-*.log | grep "SOL" | wc -l
grep "DISLOCATION" logs/cex-monitor-*.log | grep "PAXG" | wc -l

# Which CEX is worst (most inefficient)
grep "tier2: MEXC" logs/cex-monitor-*.log | wc -l
grep "tier2: Gate.io" logs/cex-monitor-*.log | wc -l
grep "tier2: HTX" logs/cex-monitor-*.log | wc -l
```

### Decision Criteria

**Proceed to Phase 2 (Open CEX accounts) if:**
- ✅ **>3 opportunities per week**
- ✅ **Average spread >1.5%**
- ✅ **At least one CEX clearly inefficient**

**Stop / Pivot if:**
- ❌ **<2 opportunities per week**
- ❌ **All spreads <1%**
- ❌ **All CEXs equally efficient**

## What's NOT Implemented (Yet)

This is **Phase 1 - Monitoring Only**:

- ❌ No trading execution
- ❌ No CEX accounts needed
- ❌ No wallet integration
- ❌ No database storage
- ❌ No historical analysis tools

**That's intentional!** Prove opportunities exist before investing in:
- CEX account opening
- Entity formation (if needed)
- Trading infrastructure

## Dual Strategy Approach

You can run **both monitors simultaneously**:

```bash
# Terminal 1: Pump.fun monitoring
npm run monitor

# Terminal 2: CEX cross-venue monitoring
npm run monitor:cex
```

After 2 weeks, you'll know which strategy (if either) is viable.

## Key Differences: SOL vs PAXG

| Factor | SOL | PAXG |
|--------|-----|------|
| **Volatility** | High | None (gold-pegged) |
| **Risk** | Price swings | Zero price risk |
| **Frequency** | More opportunities | Fewer opportunities |
| **Spread Size** | Larger (1-3%) | Smaller (0.5-1.5%) |
| **Inventory Risk** | Yes | No |
| **Best For** | Active trading | Safe yield |

**Strategy:**
- **SOL** for profit potential
- **PAXG** for safe, consistent yield

## Next Steps

1. ✅ **Run monitor for 2 weeks**
2. 📊 **Collect data** on frequency and spreads
3. 🔍 **Analyze results** after 14 days
4. 🎯 **Decide**: Phase 2 or pivot?

---

**Questions?**
- Full strategy: [docs/07-cex-dex-cross-venue-revised.md](docs/07-cex-dex-cross-venue-revised.md)
- Technical details: [CEX-MONITORING.md](CEX-MONITORING.md)

**Current Status:** ✅ Ready to monitor
**Phase:** 1A - Venue Discovery & Price Monitoring
**Capital Required:** $0 (monitoring only)
**Time Commitment:** 2 weeks data collection

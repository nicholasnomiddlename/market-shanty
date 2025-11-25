# Quick Start Guide

## Installation

Dependencies are already installed. If you need to reinstall:

```bash
npm install
```

## Test the Setup

Verify connections are working:

```bash
npm run test-connection
```

This will:
1. Connect to Pump.fun WebSocket
2. Test Jupiter API
3. Show sample data

You should see:
```
✅ Pump.fun connection working
✅ Jupiter API working
```

## Start Monitoring

Run the main monitor:

```bash
npm run monitor
```

## What You'll See

### On Startup
```
🚀 Starting Arbitrage Monitor...
Connected to Pump.fun WebSocket
Subscribed to new token launches
✅ All monitors active. Waiting for opportunities...
```

### New Token Launch
```
🚀 NEW TOKEN LAUNCHED
  mint: CctsjizSC6pwf2T8bhdHdZTEV4PEcfXoumjeK7FBbonk
  name: DOGE KILLER
  symbol: DOGKILL
  marketCap: 5.234
```

### Token Graduation (This is what we care about!)
```
🎓 TOKEN GRADUATED TO RAYDIUM
  mint: CctsjizSC6pwf2T8bhdHdZTEV4PEcfXoumjeK7FBbonk
  raydiumPool: 58oQChx4yWmvKdwLLZzBi4ChoCc2fqCUWBkwMihLYQo2

📊 Starting dislocation monitoring
  duration: 5 minutes
```

### Price Dislocation Detected
```
💰 PRICE DISLOCATION DETECTED
  token: DOGKILL
  dislocation: 3.45%
  venue1: Jupiter
  price1: 0.00012
  venue2: Raydium
  price2: 0.000116
```

### Periodic Summary
```
📈 MONITORING SUMMARY
  totalGraduations: 12
  dislocationsLastHour: 3
  totalDislocations: 45

💎 Dislocation stats (last hour)
  avgDislocation: 2.34%
  maxDislocation: 5.67%
  count: 3
```

## Configuration

Edit [.env](.env):

```env
# RPC endpoint
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com

# Minimum dislocation to log (%)
MIN_DISLOCATION_PERCENT=1.0

# Log level
LOG_LEVEL=info
```

## Stop Monitoring

Press `Ctrl+C` to gracefully shutdown.

## Save Logs to File

```bash
npm run monitor | tee logs/monitor-$(date +%Y%m%d).log
```

## What's Next?

1. **Run for 2+ weeks** to collect meaningful data
2. **Analyze the data** - Are opportunities frequent enough?
3. **Phase 2 decision** - If viable, implement paper trading

## Key Metrics to Track

During Phase 1, you're looking for:

- **Graduation frequency**: How many tokens graduate per day?
- **Dislocation frequency**: What % have >3% price differences?
- **Duration**: How long do opportunities last?
- **Size**: What's the typical dislocation magnitude?

### Decision Criteria

**Proceed to Phase 2 if:**
- ✅ 10+ graduations per week
- ✅ 5+ dislocations >3% per week
- ✅ Opportunities lasting >30 seconds
- ✅ Average dislocation >2.5%

**Stop if:**
- ❌ <5 graduations per week
- ❌ <2 meaningful dislocations per week
- ❌ Opportunities disappearing in <15 seconds
- ❌ Average dislocation <1.5%

## Troubleshooting

### No events appearing
- Be patient - graduations aren't constant
- Check Pump.fun is operating: https://pump.fun
- Try during US trading hours (more activity)

### WebSocket keeps disconnecting
- Normal behavior - auto-reconnects
- If frequent, check internet connection

### Want more detail
Change in [.env](.env):
```env
LOG_LEVEL=debug
MIN_DISLOCATION_PERCENT=0.5
```

## Files Overview

- [README.md](README.md) - Full documentation
- [SETUP.md](SETUP.md) - Detailed setup guide
- [docs/](docs/) - Strategy documentation
- [src/monitor.ts](src/monitor.ts) - Main monitoring logic

## Support

Questions? Check:
1. [SETUP.md](SETUP.md) - Detailed explanations
2. [docs/06-delta-neutral-strategy.md](docs/06-delta-neutral-strategy.md) - Strategy details
3. [docs/README.md](docs/README.md) - Complete design docs

---

**Current Phase**: Phase 1 - Monitoring Only
**Goal**: Collect 50+ opportunity observations
**Timeline**: 2+ weeks
**Risk**: None (no trading, no wallet needed)

Happy monitoring! 📊

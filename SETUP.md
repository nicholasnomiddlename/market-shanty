# Setup Complete - Phase 1: Monitoring

## What's Been Built

I've set up the initial monitoring infrastructure for your SOL arbitrage strategy. Here's what you have:

### 🏗️ Project Structure

```
diangle/
├── src/
│   ├── monitors/
│   │   ├── pumpfun.ts      # Pump.fun WebSocket monitor
│   │   ├── raydium.ts      # Raydium pool monitor
│   │   └── jupiter.ts      # Jupiter price aggregator
│   ├── types/
│   │   └── index.ts        # TypeScript interfaces
│   ├── utils/
│   │   └── logger.ts       # Structured logging
│   ├── monitor.ts          # Main orchestrator
│   └── index.ts            # Package exports
├── docs/                   # Your strategy documentation
├── package.json            # Dependencies
├── tsconfig.json           # TypeScript config
├── .env                    # Configuration
└── README.md               # Usage instructions
```

### 📦 Key Components

#### 1. Pump.fun Monitor ([src/monitors/pumpfun.ts](src/monitors/pumpfun.ts))
- WebSocket connection to `wss://pumpportal.fun/api/data`
- Detects new token launches
- Detects graduations to Raydium
- Auto-reconnect with exponential backoff
- Can subscribe to specific token trades

#### 2. Raydium Monitor ([src/monitors/raydium.ts](src/monitors/raydium.ts))
- Watches for new pool creations
- Can monitor specific pools for price updates
- Uses Solana RPC account subscriptions
- Tracks multiple pools simultaneously

#### 3. Jupiter Monitor ([src/monitors/jupiter.ts](src/monitors/jupiter.ts))
- Fetches aggregated prices via Jupiter API
- Compares prices across DEXs
- Shows which venue Jupiter routes through
- No rate limits on public API

#### 4. Main Orchestrator ([src/monitor.ts](src/monitor.ts))
- Coordinates all monitors
- Detects price dislocations during graduation events
- Logs opportunities when dislocation > threshold
- Provides periodic summary statistics

### 🎯 What It Does

The monitor follows this workflow:

```
1. Connect to Pump.fun WebSocket
   ↓
2. Listen for token graduations to Raydium
   ↓
3. When graduation detected:
   - Subscribe to token trades
   - Watch Raydium pool
   - Check for price dislocations every 5s for 5 minutes
   ↓
4. Log any dislocation > MIN_DISLOCATION_PERCENT
   ↓
5. Collect data for analysis
```

### 📊 Data You'll Collect

Over the next 2 weeks, you'll gather:

- **Token graduations**: How many per day?
- **Price dislocations**: Frequency and magnitude
- **Dislocation duration**: How long do opportunities last?
- **Timing patterns**: When do graduations happen?
- **Venue comparison**: Pump.fun vs Raydium vs Jupiter

This data is CRITICAL for Phase 2 decisions.

## Next Steps

### 1. Install Dependencies (Required)

```bash
npm install
```

### 2. Verify Configuration

Check [.env](.env):
- `SOLANA_RPC_URL` is set (currently using free public endpoint)
- `MIN_DISLOCATION_PERCENT` is 1.0 (will log opportunities >1%)
- `LOG_LEVEL` is info

### 3. Run the Monitor

```bash
npm run monitor
```

You should see:
```
🚀 Starting Arbitrage Monitor...
Connected to Pump.fun WebSocket
Subscribed to new token launches
Successfully subscribed to Raydium pool creation events
✅ All monitors active. Waiting for opportunities...
```

### 4. Let It Run

The monitor will:
- Run continuously until you stop it (Ctrl+C)
- Auto-reconnect if WebSocket drops
- Log summary stats every 5 minutes
- Save all dislocations in memory

**Recommendation**: Run for at least 1-2 weeks to collect meaningful data.

### 5. Consider RPC Upgrade

The free public RPC endpoint will work but has limitations:
- Rate limiting (may miss some events)
- Slower than premium endpoints
- Less reliable

**Recommended upgrades:**
- **Helius**: $50/month - https://helius.dev
- **QuickNode**: $50-200/month - https://quicknode.com
- **Get free trial**: Both offer free tiers to start

Update `.env` with your RPC URL once you have one.

## Monitoring Tips

### What to Watch For

**Good signs:**
- 🎓 Multiple graduations per day
- 💰 Dislocations >3% appearing regularly
- 📊 Opportunities lasting >30 seconds

**Warning signs:**
- Very few graduations (<5 per week)
- Dislocations disappearing in <10 seconds
- Most tokens are obvious scams/honeypots

### Expected Output

You'll see events like:

```
🚀 NEW TOKEN LAUNCHED
  mint: ABC123...
  name: Moon Token
  symbol: MOON
  marketCap: 12.5 SOL

🎓 TOKEN GRADUATED TO RAYDIUM
  mint: ABC123...
  raydiumPool: XYZ789...

📊 Starting dislocation monitoring
  mint: ABC123...
  duration: 5 minutes

💰 PRICE DISLOCATION DETECTED
  token: MOON
  dislocation: 4.23%
  venue1: Jupiter
  venue2: Raydium
```

### Logs Location

All output goes to console. To save to file:

```bash
npm run monitor | tee monitor-$(date +%Y%m%d).log
```

## What's NOT Implemented (Yet)

This is Phase 1 - monitoring only. NOT included:

- ❌ Trading execution
- ❌ Wallet integration
- ❌ Transaction building
- ❌ Safety filters (honeypot detection, etc.)
- ❌ Position management
- ❌ Paper trading
- ❌ Database storage
- ❌ Advanced analytics

Those come in Phase 2-3 after you have data showing opportunities exist.

## Troubleshooting

### "Cannot find module" errors
```bash
npm install
npm run build
```

### WebSocket keeps disconnecting
- Check internet connection
- May be Pump.fun API issues (it will auto-reconnect)
- Try upgrading RPC endpoint

### No events showing
- Graduations aren't constant - could be hours between them
- Try running during US market hours (more activity)
- Lower `MIN_DISLOCATION_PERCENT` to see more data

### Rate limiting errors
- Upgrade to paid RPC endpoint
- Reduce polling frequency in code

## Decision Points After Phase 1

After 2 weeks of monitoring, you'll know:

1. **Are opportunities real?**
   - If seeing <5 dislocations per week: Strategy may not be viable
   - If seeing 10+ per week >3%: Worth continuing to Phase 2

2. **How long do they last?**
   - If <15 seconds: Execution will be very difficult
   - If >30 seconds: Feasible for triangle execution

3. **What's the typical size?**
   - Need >3% to cover fees and slippage
   - If most are 1-2%: May not be profitable after costs

**Only proceed to Phase 2 if data supports viability!**

## Support

- Full strategy: [docs/06-delta-neutral-strategy.md](docs/06-delta-neutral-strategy.md)
- DEX integration: [docs/02-dex-api-integration.md](docs/02-dex-api-integration.md)
- Complete docs: [docs/README.md](docs/README.md)

## Current Status

✅ Phase 1 infrastructure complete
📊 Ready to collect data
⏳ Run for 2+ weeks
🔍 Analyze results before Phase 2

**Next milestone**: 50+ observed opportunities logged

Good luck with your data collection! 🚀

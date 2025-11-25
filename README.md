# Diangle - SOL Arbitrage Monitor

Delta-neutral arbitrage monitoring for SOL/memecoin price dislocations on Solana.

## Strategy Overview

This bot monitors for price dislocations between venues (primarily Pump.fun bonding curves and Raydium pools) during token graduation events. The goal is to identify opportunities to increase SOL holdings through delta-neutral triangular arbitrage.

**Phase 1 (Current): Monitoring Only** - No trading, just data collection

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` and set your RPC endpoint:

```env
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
MIN_DISLOCATION_PERCENT=1.0
LOG_LEVEL=info
```

**Recommended RPC Providers:**
- Free: `https://api.mainnet-beta.solana.com` (rate limited)
- Helius: `https://mainnet.helius-rpc.com/?api-key=YOUR_KEY`
- QuickNode: `https://YOUR_ENDPOINT.quiknode.pro/`

### 3. Run the Monitor

```bash
npm run monitor
```

## What It Does (Phase 1)

The monitor currently:

1. **Connects to Pump.fun WebSocket** - Listens for new token launches and graduations
2. **Monitors Raydium** - Watches for new pool creations
3. **Tracks Graduations** - When a token migrates from Pump.fun → Raydium
4. **Detects Dislocations** - Compares prices across venues every 5 seconds
5. **Logs Opportunities** - Records any price difference >1% (configurable)

### Sample Output

```
🚀 NEW TOKEN LAUNCHED
  mint: CctsjizSC6pwf2T8bhdHdZTEV4PEcfXoumjeK7FBbonk
  name: DOGE KILLER
  symbol: DOGKILL
  marketCap: 5.234

🎓 TOKEN GRADUATED TO RAYDIUM
  mint: CctsjizSC6pwf2T8bhdHdZTEV4PEcfXoumjeK7FBbonk
  raydiumPool: 58oQChx4yWmvKdwLLZzBi4ChoCc2fqCUWBkwMihLYQo2

💰 PRICE DISLOCATION DETECTED
  token: DOGKILL
  dislocation: 3.45%
  venue1: Jupiter
  price1: 0.00012
  venue2: Raydium
  price2: 0.000116
```

## Data Collection Goals

During Phase 1, we're collecting data to answer:

- How many tokens graduate from Pump.fun daily?
- What % of graduations have >3% price dislocations?
- How long do dislocations last?
- What's the average liquidity at graduation?
- Are there patterns in profitable opportunities?

**Goal: Collect 50+ observed opportunities before Phase 2**

## Project Structure

```
src/
├── monitors/
│   ├── pumpfun.ts    # Pump.fun WebSocket monitoring
│   ├── raydium.ts    # Raydium pool monitoring
│   └── jupiter.ts    # Jupiter price aggregation
├── types/
│   └── index.ts      # TypeScript types
├── utils/
│   └── logger.ts     # Logging utilities
├── monitor.ts        # Main monitoring orchestrator
└── index.ts          # Package exports
```

## Next Steps

### Phase 2: Paper Trading (Weeks 3-4)
- Implement triangle execution logic
- Add safety filters (honeypot detection, liquidity checks)
- Simulate trades without sending transactions
- Calculate theoretical P&L

### Phase 3: Micro-Trading (Weeks 5-6)
- Execute real trades with $20-50 capital
- Validate execution speed and slippage
- Refine filters based on real results

## Key Venues Monitored

1. **Pump.fun** - Bonding curve launchpad for meme coins
2. **Raydium** - Primary DEX on Solana (AMM + CLMM)
3. **Jupiter** - DEX aggregator for price comparison

## Safety Notes

- This is currently monitoring only (no trading)
- No wallet private keys required at this stage
- RPC endpoint should have reasonable rate limits
- Free tier RPCs may miss fast-moving opportunities

## Costs

**Phase 1 (Monitoring Only):**
- RPC: $0-50/month (free tier usually sufficient)
- Compute: Minimal (can run on laptop)

**Total: ~$0-50/month**

## Troubleshooting

### WebSocket Disconnects
The monitor has automatic reconnection logic with exponential backoff. If you see frequent disconnects, check your internet connection.

### No Events Showing
- Pump.fun graduations are not constant - might be hours between events
- Try lowering `MIN_DISLOCATION_PERCENT` to see more activity
- Check that RPC endpoint is working

### Rate Limiting
If using free RPC, you may hit rate limits. Consider upgrading to Helius/QuickNode paid tiers.

## Development

```bash
# Development mode with auto-reload
npm run dev

# Build TypeScript
npm run build

# Run compiled version
npm start
```

## Resources

- [Strategy Documentation](./docs/06-delta-neutral-strategy.md)
- [DEX API Integration](./docs/02-dex-api-integration.md)
- [Full Design Docs](./docs/README.md)

## Disclaimer

This is an experimental monitoring tool for educational purposes. No trading functionality is currently implemented. See [docs/README.md](./docs/README.md) for full risk disclaimers and strategy assessment.

**Start with monitoring only. Do not trade until you have weeks of data.**

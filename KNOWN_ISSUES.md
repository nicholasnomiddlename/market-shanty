# Known Issues & Notes

## Jupiter API in WSL/Testing

If you see "Jupiter API not responding" during the connection test, this is **not a blocker** for Phase 1 monitoring.

**Why this happens:**
- Network/DNS issues in WSL environment
- Jupiter API rate limiting
- CORS or connectivity restrictions

**Impact:**
- **Low** - Jupiter is only used for price comparison after graduations are detected
- The core Pump.fun monitoring still works perfectly
- You'll still see all token launches and graduations

**Workarounds:**

1. **Just run the monitor anyway** - It will work for detecting graduations:
   ```bash
   npm run monitor
   ```

2. **Test Jupiter separately** - Try this from your terminal:
   ```bash
   curl "https://quote-api.jup.ag/v6/quote?inputMint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&outputMint=So11111111111111111111111111111111111111112&amount=1000000&slippageBps=50"
   ```

   If this works, the monitor will work too.

3. **For WSL users** - Try adding to `/etc/wsl.conf`:
   ```ini
   [network]
   generateResolvConf = false
   ```

   Then create `/etc/resolv.conf`:
   ```
   nameserver 8.8.8.8
   nameserver 8.8.4.4
   ```

4. **Alternative:** Use a different RPC endpoint that includes Jupiter routing, or implement direct Raydium price fetching (Phase 2 work).

## What Still Works

Even with Jupiter issues, you can:

✅ Monitor Pump.fun token launches in real-time
✅ Detect graduation events to Raydium
✅ Track token metadata (name, symbol, market cap)
✅ See bonding curve data
✅ Collect graduation frequency data

The Jupiter integration is mainly for Phase 2 (price comparison and dislocation detection). For Phase 1 data collection, **Pump.fun monitoring alone is valuable**.

## Phase 1 Focus

Remember, Phase 1 is about:
- How many tokens graduate per day?
- What time do graduations happen?
- Can we detect them in real-time?

You can answer all these questions without Jupiter API working.

## When Jupiter Becomes Critical

Jupiter API is needed for:
- Phase 2: Paper trading with price comparisons
- Phase 3: Live trading execution
- Cross-venue arbitrage detection

We'll ensure it's working before those phases.

## Getting Help

If you want to debug Jupiter API specifically:
1. Check if `curl` command above works
2. Try from native Windows (not WSL)
3. Check firewall/proxy settings
4. Consider using a VPN if regionally blocked

But again: **Not critical for Phase 1 monitoring** ✅

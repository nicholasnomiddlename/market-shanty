# Solana DEX API Integration Guide

## Overview

This document details the API integrations needed for each Solana DEX. Based on current market data (Q4 2024), we'll prioritize DEXs by liquidity and relevance to meme coin trading.

## DEX Priority Ranking

| Rank | DEX | Market Share | Meme Coin Focus | API Quality | Priority |
|------|-----|--------------|-----------------|-------------|----------|
| 1 | **Raydium** | ~55% | ★★★★★ | Good | **CRITICAL** |
| 2 | **Jupiter** | 60% routing | ★★★★ | Excellent | **CRITICAL** |
| 3 | **Pump.fun** | Meme launches | ★★★★★ | Good | **HIGH** |
| 4 | **Meteora** | Growing | ★★★ | Good | **MEDIUM** |
| 5 | **Orca** | Declining | ★★ | Excellent | **LOW** |

### Rationale
- **Raydium**: Highest liquidity, 55%+ of Jupiter routes settle here, meme coin launch hub
- **Jupiter**: Aggregator that finds best routes, essential for price discovery
- **Pump.fun**: Primary meme coin launchpad, high early opportunity potential
- **Meteora**: Growing DLMM platform, good for volatile pairs
- **Orca**: Losing market share but still useful for specific pairs

---

## 1. RAYDIUM Integration

### Overview
Raydium is the dominant DEX on Solana with the deepest liquidity. Most meme coins launch on Raydium first.

### Key Programs
- **AMM V4**: `675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8`
- **CLMM (Concentrated Liquidity)**: `CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK`
- **CPMM (Constant Product)**: `CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C`
- **LaunchLab**: `LanMV9sAd7wArD4vJFi2qDdfnVhFxYSUg6eADduJ3uj`

### Data Sources

#### Official SDK
```typescript
// Raydium SDK V2
import { Raydium } from '@raydium-io/raydium-sdk-v2';

const raydium = await Raydium.load({
  connection,
  owner: wallet,
  cluster: 'mainnet'
});

// Get pool info
const poolInfo = await raydium.api.fetchPoolById({ ids: poolId });
```

**GitHub**: https://github.com/raydium-io/raydium-sdk-V2  
**Examples**: https://github.com/raydium-io/raydium-sdk-V2-demo

#### Third-Party APIs (Recommended)

**Bitquery** - Real-time pool and trade data
```graphql
subscription NewRaydiumPools {
  Solana {
    Instructions(
      where: {
        Instruction: {
          Program: {
            Address: { is: "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8" }
            Method: { is: "initialize2" }
          }
        }
        Transaction: { Result: { Success: true } }
      }
    ) {
      Transaction { Signature }
      Block { Time }
      Instruction {
        Accounts { Address }
        Program { Method }
      }
    }
  }
}
```
**API**: https://docs.bitquery.io/docs/blockchain/Solana/Solana-Raydium-DEX-API/  
**Cost**: Free tier available, $99+/month for production

**Moralis** - OHLCV and swap data
```javascript
const response = await Moralis.SolApi.token.getTokenPairs({
  network: "mainnet",
  exchange: "raydium",
  token: tokenAddress
});
```
**API**: https://moralis.com/moralis-raydium-api/  
**Cost**: Free tier (25 req/sec), $49+/month

#### WebSocket Streams

**bloXroute** - Low latency pool updates
```typescript
import WebSocket from 'ws';

const ws = new WebSocket('wss://solana.raydium.api.bloxroute.com');

ws.on('open', () => {
  ws.send(JSON.stringify({
    method: 'subscribe',
    params: ['newRaydiumPools']
  }));
});

ws.on('message', (data) => {
  const pool = JSON.parse(data);
  // Process new pool
});
```
**API**: https://docs.bloxroute.com/solana/trader-api/  
**Cost**: $200-500/month for trader API

### Essential Data Points
- Pool address
- Token A/B mint addresses
- Reserves (liquidity)
- Current price
- 24h volume
- Pool creation timestamp
- Fee tier

### Sample Response
```json
{
  "poolAddress": "58oQChx4yWmvKdwLLZzBi4ChoCc2fqCUWBkwMihLYQo2",
  "baseMint": "So11111111111111111111111111111111111111112",
  "quoteMint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "baseReserve": "15234.567",
  "quoteReserve": "1523456.78",
  "price": 100.02,
  "volume24h": 2500000,
  "feeTier": 0.0025,
  "createdAt": "2024-11-20T10:30:00Z"
}
```

### Integration Strategy
1. **Real-time**: Subscribe to new pool creations via WebSocket
2. **Pricing**: Query pool reserves every 1-5 seconds for active pools
3. **Execution**: Use SDK for swap transactions
4. **Fallback**: Use Bitquery if SDK calls fail

---

## 2. JUPITER Integration

### Overview
Jupiter is the leading DEX aggregator on Solana. It routes through 20+ DEXs including Raydium, Orca, Meteora to find best prices.

### Key Features
- Aggregates liquidity from all major DEXs
- Smart routing with split trades
- Optimized for best execution
- Built-in slippage protection

### API Endpoints

#### Official Jupiter API v6
**Base URL**: `https://quote-api.jup.ag/v6`

**Get Quote**
```bash
GET /quote?inputMint={mint}&outputMint={mint}&amount={lamports}&slippageBps={bps}

Example:
https://quote-api.jup.ag/v6/quote?inputMint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&outputMint=So11111111111111111111111111111111111111112&amount=1000000&slippageBps=50
```

**Get Swap Transaction**
```bash
POST /swap
{
  "quoteResponse": {...},
  "userPublicKey": "wallet_address",
  "wrapAndUnwrapSol": true,
  "prioritizationFeeLamports": "auto"
}
```

#### QuickNode Jupiter Plugin
QuickNode hosts a public Jupiter API with enhanced features:
```bash
# Via QuickNode Metis add-on
https://your-endpoint.quiknode.pro/jupiter/v6/quote
```
**Fee**: 0.2% platform fee on swaps  
**Benefit**: No rate limits, better uptime

### TypeScript SDK
```typescript
import { createJupiterApiClient } from '@jup-ag/api';

const jupiterQuoteApi = createJupiterApiClient();

// Get quote
const quote = await jupiterQuoteApi.quoteGet({
  inputMint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  outputMint: 'So11111111111111111111111111111111111111112',
  amount: 1000000,
  slippageBps: 50
});

// Get swap transaction
const swapObj = await jupiterQuoteApi.swapPost({
  swapRequest: {
    quoteResponse: quote,
    userPublicKey: wallet.publicKey.toBase58(),
    prioritizationFeeLamports: 'auto'
  }
});
```

### Essential Data Points
- Input/output amounts
- Price impact
- Route plan (which DEXs)
- Market info per DEX
- Expected slippage
- Swap fee

### Sample Quote Response
```json
{
  "inputMint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "inAmount": "1000000",
  "outputMint": "So11111111111111111111111111111111111111112",
  "outAmount": "9985230",
  "otherAmountThreshold": "9935605",
  "swapMode": "ExactIn",
  "slippageBps": 50,
  "priceImpactPct": "0.0234",
  "routePlan": [
    {
      "swapInfo": {
        "ammKey": "58oQChx4yWmvKdwLLZzBi4ChoCc2fqCUWBkwMihLYQo2",
        "label": "Raydium",
        "inputMint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
        "outputMint": "So11111111111111111111111111111111111111112",
        "inAmount": "1000000",
        "outAmount": "9985230",
        "feeAmount": "2500",
        "feeMint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
      },
      "percent": 100
    }
  ]
}
```

### Integration Strategy
1. **Price Discovery**: Use Jupiter to find best route for each leg
2. **Comparison**: Compare Jupiter aggregated price vs direct DEX prices
3. **Execution**: Use Jupiter for complex routes, direct DEX for simple swaps
4. **Monitoring**: Track which DEXs Jupiter routes through

**Documentation**: https://station.jup.ag/docs/apis/swap-api

---

## 3. PUMP.FUN Integration

### Overview
Pump.fun is THE launchpad for meme coins on Solana. Tokens launch on a bonding curve and migrate to Raydium once they hit a market cap threshold.

### Key Program
- **Pump Program**: `6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P`

### Data Sources

#### PumpPortal API (Recommended)
**Website**: https://pumpportal.fun  
**GitHub**: https://github.com/thetateman/Pump-Fun-API

**WebSocket - Real-time Events**
```javascript
import WebSocket from 'ws';

const ws = new WebSocket('wss://pumpportal.fun/api/data');

ws.on('open', () => {
  // Subscribe to new token launches
  ws.send(JSON.stringify({
    method: "subscribeNewToken"
  }));
  
  // Subscribe to trades on specific tokens
  ws.send(JSON.stringify({
    method: "subscribeTokenTrade",
    keys: ["token_mint_address_1", "token_mint_address_2"]
  }));
});

ws.on('message', (data) => {
  const event = JSON.parse(data);
  
  if (event.txType === 'create') {
    // New token launched
    console.log('New token:', event.mint, event.name, event.symbol);
  }
  
  if (event.txType === 'buy' || event.txType === 'sell') {
    // Trade on token
    console.log('Trade:', event.mint, event.solAmount);
  }
});
```

**REST API - Trading**
```javascript
// Get quote for buy/sell
const response = await fetch('https://pumpportal.fun/api/trade-local', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    publicKey: wallet.publicKey.toBase58(),
    action: 'buy',  // or 'sell'
    mint: 'token_mint_address',
    amount: 0.1,  // SOL amount
    denominatedInSol: 'true',
    slippage: 10,
    priorityFee: 0.0001,
    pool: 'pump'
  })
});

const { signature } = await response.json();
```

**Fee**: 0.5% per trade (built into the API)  
**Rate Limit**: Free tier has limits, premium available

#### Moralis Pump.fun API
```javascript
const newTokens = await Moralis.SolApi.token.getNewTokensByExchange({
  exchange: 'pumpfun',
  limit: 100
});

const bondingStatus = await Moralis.SolApi.token.getTokenBondingStatus({
  network: 'mainnet',
  address: tokenAddress
});
```
**API**: https://docs.moralis.com/web3-data-api/solana/pump-fun-tutorials

#### Bitquery
```graphql
subscription NewPumpFunTokens {
  Solana {
    DEXTradeByTokens(
      where: {
        Trade: {
          Dex: {
            ProtocolName: { is: "pump" }
          }
        }
      }
    ) {
      Trade {
        Currency {
          Name
          Symbol
          MintAddress
        }
        Price
        Market { MarketAddress }
      }
      Block { Time }
    }
  }
}
```

### Essential Data Points
- Token mint address
- Token name, symbol, metadata
- Bonding curve progress (0-100%)
- Current market cap
- Creator address
- Launch timestamp
- Migration status (bonded vs graduated to Raydium)

### Sample New Token Event
```json
{
  "txType": "create",
  "signature": "tx_signature",
  "mint": "CctsjizSC6pwf2T8bhdHdZTEV4PEcfXoumjeK7FBbonk",
  "traderPublicKey": "creator_wallet",
  "name": "DOGE KILLER",
  "symbol": "DOGKILL",
  "uri": "https://ipfs.io/ipfs/...",
  "initialBuy": 0.5,
  "bondingCurveKey": "bonding_curve_address",
  "marketCapSol": 5.234,
  "timestamp": 1700567890
}
```

### Integration Strategy
1. **Monitor Launches**: Subscribe to `subscribeNewToken` for all new launches
2. **Early Opportunities**: Target tokens <2 hours old (high volatility)
3. **Graduation Monitoring**: Watch for bonding curve completion (migration to Raydium)
4. **Risk Filter**: Avoid tokens with suspicious metadata or low initial liquidity

---

## 4. METEORA Integration

### Overview
Meteora uses Dynamic Liquidity Market Maker (DLMM) pools with concentrated liquidity. Good for volatile pairs.

### Key Program
- **DLMM**: `LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo`

### Data Sources

#### Meteora API (Official)
**Base URL**: `https://dlmm-api.meteora.ag`

```bash
# Get all pools
GET /pools

# Get specific pool
GET /pool/{pool_address}

# Get pool APR
GET /pool/{pool_address}/apr
```

#### Bitquery
```graphql
subscription MeteoraDLMMPools {
  Solana {
    DEXPools(
      where: {
        Pool: {
          Dex: {
            ProgramAddress: { is: "LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo" }
          }
        }
      }
    ) {
      Pool {
        Market { MarketAddress }
        Base { Symbol MintAddress Balance }
        Quote { Symbol MintAddress Balance }
      }
    }
  }
}
```

### Essential Data Points
- Pool address
- Active bin (current price level)
- Liquidity distribution across bins
- Fee structure (dynamic)
- Volume metrics

### Integration Strategy
1. **Selective Use**: Only use Meteora for specific high-volume pairs
2. **Fee Awareness**: Dynamic fees can be higher during volatility
3. **Bin Analysis**: Check liquidity depth in active bin

---

## 5. ORCA Integration

### Overview
Orca has clean APIs but declining market share. Still useful for specific pairs.

### Key Programs
- **Whirlpool (CLMM)**: `whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc`

### Data Sources

#### Orca SDK
```typescript
import { WhirlpoolContext, buildWhirlpoolClient } from "@orca-so/whirlpools-sdk";

const ctx = WhirlpoolContext.withProvider(provider, ORCA_WHIRLPOOL_PROGRAM_ID);
const client = buildWhirlpoolClient(ctx);

const whirlpool = await client.getPool(poolAddress);
const quote = await swapQuoteByInputToken(
  whirlpool,
  inputTokenMint,
  new BN(amount),
  slippage,
  ctx.program.programId,
  fetcher,
  true
);
```

#### Third-Party APIs
**Moralis** and **Bitquery** both support Orca data with similar endpoints to Raydium.

### Integration Strategy
1. **Secondary Option**: Use Orca as fallback or for specific stable pairs
2. **Lower Priority**: Focus on Raydium/Jupiter first

---

## API Integration Architecture

### Connection Management

```typescript
class DEXConnectionManager {
  private connections: Map<string, WebSocket>;
  private reconnectAttempts: Map<string, number>;
  
  async connect(dex: string, url: string) {
    const ws = new WebSocket(url);
    
    ws.on('open', () => {
      console.log(`Connected to ${dex}`);
      this.reconnectAttempts.set(dex, 0);
    });
    
    ws.on('close', () => {
      this.handleReconnect(dex, url);
    });
    
    ws.on('error', (error) => {
      console.error(`${dex} error:`, error);
    });
    
    this.connections.set(dex, ws);
  }
  
  private handleReconnect(dex: string, url: string) {
    const attempts = this.reconnectAttempts.get(dex) || 0;
    const delay = Math.min(1000 * Math.pow(2, attempts), 30000);
    
    setTimeout(() => {
      this.reconnectAttempts.set(dex, attempts + 1);
      this.connect(dex, url);
    }, delay);
  }
}
```

### Rate Limiting

```typescript
class RateLimiter {
  private requests: Map<string, number[]>;
  
  async throttle(key: string, maxRequests: number, windowMs: number) {
    const now = Date.now();
    const requests = this.requests.get(key) || [];
    
    // Remove old requests outside window
    const validRequests = requests.filter(time => now - time < windowMs);
    
    if (validRequests.length >= maxRequests) {
      const oldestRequest = validRequests[0];
      const waitTime = windowMs - (now - oldestRequest);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
    
    validRequests.push(now);
    this.requests.set(key, validRequests);
  }
}
```

---

## Cost Summary

| Service | Tier | Cost/Month | Features |
|---------|------|------------|----------|
| **Raydium SDK** | Free | $0 | Basic pool queries |
| **Bitquery** | Pro | $99-299 | Real-time WebSocket, unlimited queries |
| **Moralis** | Pro | $49-299 | OHLCV data, price feeds |
| **bloXroute** | Trader | $200-500 | Ultra low-latency streams |
| **Jupiter API** | Free | $0 | Unlimited (via QuickNode: 0.2% fee) |
| **PumpPortal** | Free | $0 | 0.5% trade fee |
| **RPC (Helius/QuickNode)** | Pro | $50-200 | High rate limits, priority access |

**Recommended Stack for MVP**:
- Jupiter API (free)
- Raydium SDK (free)
- PumpPortal (free, 0.5% fee)
- Bitquery (free tier initially)
- Helius RPC ($50/month)

**Total MVP Cost**: ~$50-100/month

---

**Next Document**: [03-trading-strategy-filters.md](./03-trading-strategy-filters.md)

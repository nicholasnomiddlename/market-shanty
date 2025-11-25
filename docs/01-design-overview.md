# Solana Triangular Arbitrage Bot - Design Overview

## Executive Summary

A high-frequency trading bot that scans for triangular arbitrage opportunities on Solana DEXs using the triangle: **USDC → SOL → MEME_COIN → USDC**. The bot will monitor multiple DEXs (Raydium, Orca, Meteora, Jupiter, Pump.fun) to exploit pricing inefficiencies in near real-time.

**Key Advantages on Solana:**
- Ultra-low transaction fees (~$0.00025 per transaction)
- Sub-second block times (~400ms)
- High throughput (65,000+ TPS theoretical)
- Vibrant meme coin ecosystem with frequent mispricings

## Project Goals

### Primary Objectives
1. **Identify profitable triangular arbitrage opportunities** across Solana DEXs
2. **Execute trades with minimal latency** to capture fleeting opportunities
3. **Manage risk** through position sizing, slippage controls, and circuit breakers
4. **Generate consistent returns** while maintaining capital preservation

### Success Metrics
- Opportunity detection latency: < 500ms
- Trade execution time: < 2 seconds end-to-end
- Minimum profit threshold: 0.3% after fees
- Success rate: > 60% of attempted arbitrages are profitable
- Daily return target: 0.5-2% of deployed capital

## Core Architecture

### High-Level System Design

```
┌─────────────────────────────────────────────────────────────┐
│                     Data Collection Layer                    │
├─────────────────────────────────────────────────────────────┤
│  WebSocket Streams:                                          │
│  • Raydium Pool Updates    • Pump.fun New Tokens             │
│  • Orca Price Feeds        • Jupiter Route Changes           │
│  • Meteora DLMM Updates    • Market Events                   │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                  Opportunity Detection Engine                │
├─────────────────────────────────────────────────────────────┤
│  • Price aggregation across DEXs                             │
│  • Triangular path calculation (USDC→SOL→MEME→USDC)         │
│  • Profit margin calculation (accounting for fees/slippage)  │
│  • Opportunity scoring and prioritization                    │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                      Filter & Validation                     │
├─────────────────────────────────────────────────────────────┤
│  • Liquidity depth check (min $10K per leg)                  │
│  • Token age filter (>24hrs OR <2hrs for new launches)       │
│  • Recent volatility analysis                                │
│  • Blacklist/whitelist enforcement                           │
│  • Risk scoring                                              │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                     Execution Engine                         │
├─────────────────────────────────────────────────────────────┤
│  • Transaction building (Versioned Transactions)             │
│  • Priority fee optimization (Jito bundles or compute units) │
│  • Multi-hop swap execution                                  │
│  • Slippage management                                       │
│  • Failure handling & retry logic                            │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                   Monitoring & Logging                       │
├─────────────────────────────────────────────────────────────┤
│  • Trade history & P&L tracking                              │
│  • Performance metrics (latency, success rate)               │
│  • Alert system (Telegram/Discord notifications)             │
│  • Error logging and debugging                               │
└─────────────────────────────────────────────────────────────┘
```

## Trading Triangle Structure

### The Basic Path
```
Starting Capital: 1000 USDC

Leg 1: USDC → SOL
  • Buy SOL with USDC
  • Example: 1000 USDC → 10 SOL (@ $100/SOL)

Leg 2: SOL → MEME_COIN
  • Buy MEME with SOL
  • Example: 10 SOL → 50,000 MEME (@ 0.0002 SOL/MEME)

Leg 3: MEME_COIN → USDC
  • Sell MEME for USDC
  • Example: 50,000 MEME → 1015 USDC (@ $0.0203/MEME)

Net Profit: 15 USDC (1.5% return before fees)
```

### Why This Triangle Works

1. **USDC as Base**: Stable starting point, easy P&L calculation
2. **SOL as Bridge**: Most liquid trading pair on Solana, every token pairs with SOL
3. **MEME as Opportunity**: High volatility + low liquidity = frequent mispricings
4. **Multiple Paths**: Can execute on different DEXs per leg for optimal pricing

## Key Design Principles

### 1. Speed Over Perfection
- **Real-time data processing**: WebSocket streams, not REST polling
- **Pre-computed routes**: Cache common triangle paths
- **Async execution**: Non-blocking I/O throughout
- **Optimized RPC**: Use high-performance RPC providers (Helius, QuickNode, Triton)

### 2. Risk Management First
- **Position sizing**: Never risk more than 2% of capital per trade
- **Circuit breakers**: Auto-pause after 3 consecutive losses
- **Slippage limits**: Maximum 1% slippage per leg
- **Liquidity checks**: Ensure sufficient depth before trade
- **Token filtering**: Avoid rug pulls, scams, and illiquid tokens

### 3. Fee Optimization
- **Gas efficiency**: Batch transactions where possible
- **Priority fees**: Dynamic adjustment based on network congestion
- **DEX fee awareness**: Account for each DEX's trading fees
- **Jito bundles**: Consider using MEV protection for larger trades

### 4. Modularity & Extensibility
- **Pluggable DEX adapters**: Easy to add new DEXs
- **Strategy templates**: Framework for different arb strategies
- **Configuration-driven**: Adjust parameters without code changes
- **Clean interfaces**: Separation of concerns between modules

## Technology Stack

### Core Technologies
- **Language**: TypeScript/Node.js or Rust
  - TypeScript: Faster development, rich ecosystem
  - Rust: Better performance, lower latency
  - **Recommendation**: Start with TypeScript, optimize to Rust later

- **Solana SDK**: @solana/web3.js (v2.x)
- **DEX SDKs**: 
  - Raydium SDK V2
  - Orca Whirlpool SDK
  - Jupiter SDK (for aggregation)
  
- **Database**: PostgreSQL or TimescaleDB (for time-series data)
- **Caching**: Redis (for price caching, rate limiting)
- **Message Queue**: Optional - RabbitMQ or Redis Pub/Sub for async processing

### Infrastructure
- **RPC Provider**: Helius, QuickNode, or Triton (with fallbacks)
- **WebSocket Connections**: Multiple persistent connections per DEX
- **Hosting**: VPS near Solana validators (low latency)
  - **Recommended**: AWS us-east-1 or Equinix metal in Dallas/NYC
- **Monitoring**: Grafana + Prometheus or DataDog

## Initial Scope & MVP

### Phase 1: MVP (Weeks 1-2)
- [ ] Basic triangular arbitrage detection on Raydium + Jupiter
- [ ] Simple execution engine (sequential swaps)
- [ ] Basic filters (liquidity, age)
- [ ] Console logging
- [ ] Paper trading mode

### Phase 2: Enhanced Detection (Weeks 3-4)
- [ ] Add Orca, Meteora, Pump.fun data sources
- [ ] Cross-DEX routing optimization
- [ ] Advanced filters (volatility, whale wallets)
- [ ] PostgreSQL logging and analytics
- [ ] Live trading with small capital ($100-500)

### Phase 3: Optimization (Weeks 5-6)
- [ ] Latency optimization (<200ms detection)
- [ ] Priority fee optimization
- [ ] Jito bundle integration
- [ ] Advanced risk management
- [ ] Telegram/Discord alerts
- [ ] Scale to larger capital ($5K-10K)

### Phase 4: Advanced Features (Future)
- [ ] ML-based opportunity scoring
- [ ] Flash loan integration for capital efficiency
- [ ] Multi-triangle strategies
- [ ] Automated parameter tuning
- [ ] Web dashboard for monitoring

## Key Risks & Mitigations

### Technical Risks
| Risk | Impact | Mitigation |
|------|--------|-----------|
| RPC rate limits | High | Multiple providers with failover |
| WebSocket disconnections | High | Auto-reconnect with exponential backoff |
| Transaction failures | Medium | Retry logic + simulation before submission |
| Front-running by MEV bots | High | Jito bundles, private mempools |
| Network congestion | Medium | Dynamic priority fees |

### Market Risks
| Risk | Impact | Mitigation |
|------|--------|-----------|
| Slippage exceeds profit | High | Pre-trade simulation, strict limits |
| Rug pulls / scam tokens | Critical | Token whitelist/blacklist, age filters |
| Insufficient liquidity | Medium | Min liquidity thresholds per leg |
| Rapid price movements | Medium | Fast execution, position sizing |
| Cascading failures | High | Circuit breakers, max loss per day |

## Cost Analysis

### Per-Trade Costs
- Solana transaction fee: ~0.000005 SOL (~$0.0005)
- DEX trading fees: 0.25% - 0.30% per swap
- Priority fees: 0.00001 - 0.0001 SOL ($0.001 - $0.01)
- **Total per triangle**: ~1% in fees

**Minimum profitable spread: 1.3% (with 0.3% safety margin)**

### Infrastructure Costs (Monthly)
- RPC provider: $50-200 (Helius/QuickNode tier)
- Server hosting: $100-300 (optimized VPS/bare metal)
- Database: $20-50 (managed PostgreSQL)
- Monitoring: $30-100 (DataDog or similar)
- **Total**: ~$200-650/month

**Break-even**: Need to generate ~$10-20/day to cover costs

## Success Criteria

### Technical Performance
- ✅ Detect opportunities within 500ms of price update
- ✅ Execute full triangle in under 3 seconds
- ✅ 99% uptime over 30-day period
- ✅ Handle 1000+ price updates per second

### Financial Performance
- ✅ Positive P&L over 30-day period
- ✅ Sharpe ratio > 1.5
- ✅ Maximum drawdown < 10%
- ✅ Win rate > 55%

## Next Steps

1. **Review and refine requirements** with stakeholders
2. **Set up development environment** and tooling
3. **Implement DEX integration layer** (see document 02)
4. **Build detection engine** (see document 03)
5. **Develop execution system** (see document 04)
6. **Test and deploy** (see document 05)

---

**Document Version**: 1.0  
**Last Updated**: November 2024  
**Next Document**: [02-dex-api-integration.md](./02-dex-api-integration.md)

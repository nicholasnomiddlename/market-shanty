# Trading Strategy & Filters

## Overview

This document defines the core trading logic, opportunity detection algorithms, and risk filters for the triangular arbitrage bot.

## Arbitrage Detection Algorithm

### Core Formula

For a triangular arbitrage path `USDC → SOL → MEME → USDC`:

```
Starting amount: A₀ (in USDC)

Leg 1: USDC → SOL
  Amount out: A₁ = (A₀ × (1 - fee₁)) / price_USDC_SOL

Leg 2: SOL → MEME
  Amount out: A₂ = (A₁ × (1 - fee₂)) / price_SOL_MEME

Leg 3: MEME → USDC
  Amount out: A₃ = (A₂ × (1 - fee₃)) × price_MEME_USDC

Profit: P = A₃ - A₀
Profit %: (P / A₀) × 100

Profitable if: A₃ > A₀ × (1 + min_profit_threshold)
```

### Accounting for Slippage

```
Expected slippage per leg: s₁, s₂, s₃ (typically 0.1% - 1%)

Adjusted amounts:
  A₁' = A₁ × (1 - s₁)
  A₂' = A₂ × (1 - s₂)
  A₃' = A₃ × (1 - s₃)

Conservative profit estimate: P' = A₃' - A₀
```

### Including Transaction Costs

```
Priority fee: f_priority (0.00001 - 0.0001 SOL)
Base fee: f_base (0.000005 SOL per transaction)

Total SOL cost: f_total = 3 × (f_base + f_priority)
USDC cost: f_total_usdc = f_total × price_SOL_USDC

Net profit: P_net = P' - f_total_usdc
```

## Opportunity Detection Engine

### 1. Price Collection

```typescript
interface PriceData {
  dex: string;
  pair: string;
  baseMint: string;
  quoteMint: string;
  price: number;
  bidPrice: number;
  askPrice: number;
  liquidity: number;
  timestamp: number;
  source: 'websocket' | 'api';
}

class PriceAggregator {
  private priceCache: Map<string, PriceData[]>;
  
  // Collect prices from all sources
  async collectPrices(): Promise<Map<string, PriceData[]>> {
    const prices = new Map();
    
    // Collect from each DEX
    const raydiumPrices = await this.getRaydiumPrices();
    const jupiterPrices = await this.getJupiterPrices();
    const pumpfunPrices = await this.getPumpfunPrices();
    const meteoraPrices = await this.getMeteoraPrices();
    
    // Aggregate by pair
    for (const price of [...raydiumPrices, ...jupiterPrices, ...pumpfunPrices, ...meteoraPrices]) {
      const key = `${price.baseMint}-${price.quoteMint}`;
      if (!prices.has(key)) {
        prices.set(key, []);
      }
      prices.get(key).push(price);
    }
    
    return prices;
  }
  
  // Get best price across DEXs
  getBestPrice(baseMint: string, quoteMint: string, side: 'buy' | 'sell'): PriceData | null {
    const key = `${baseMint}-${quoteMint}`;
    const prices = this.priceCache.get(key) || [];
    
    if (prices.length === 0) return null;
    
    // Filter out stale prices (>10 seconds old)
    const fresh = prices.filter(p => Date.now() - p.timestamp < 10000);
    
    if (side === 'buy') {
      // Best buy = lowest ask price
      return fresh.sort((a, b) => a.askPrice - b.askPrice)[0];
    } else {
      // Best sell = highest bid price
      return fresh.sort((a, b) => b.bidPrice - a.bidPrice)[0];
    }
  }
}
```

### 2. Triangle Path Generation

```typescript
interface TrianglePath {
  leg1: { from: string, to: string, dex: string };
  leg2: { from: string, to: string, dex: string };
  leg3: { from: string, to: string, dex: string };
  estimatedProfit: number;
  estimatedProfitPercent: number;
  totalFees: number;
  executionRisk: 'low' | 'medium' | 'high';
}

class TriangleGenerator {
  private readonly USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
  private readonly SOL_MINT = 'So11111111111111111111111111111111111111112';
  
  generatePaths(memeToken: string, priceData: Map<string, PriceData[]>): TrianglePath[] {
    const paths: TrianglePath[] = [];
    
    // Get all available DEXs for each leg
    const leg1DEXs = this.getAvailableDEXs(this.USDC_MINT, this.SOL_MINT, priceData);
    const leg2DEXs = this.getAvailableDEXs(this.SOL_MINT, memeToken, priceData);
    const leg3DEXs = this.getAvailableDEXs(memeToken, this.USDC_MINT, priceData);
    
    // Generate all combinations
    for (const dex1 of leg1DEXs) {
      for (const dex2 of leg2DEXs) {
        for (const dex3 of leg3DEXs) {
          const path = this.evaluatePath(
            { from: this.USDC_MINT, to: this.SOL_MINT, dex: dex1 },
            { from: this.SOL_MINT, to: memeToken, dex: dex2 },
            { from: memeToken, to: this.USDC_MINT, dex: dex3 },
            priceData
          );
          
          if (path.estimatedProfitPercent > 0) {
            paths.push(path);
          }
        }
      }
    }
    
    // Sort by estimated profit
    return paths.sort((a, b) => b.estimatedProfit - a.estimatedProfit);
  }
  
  private evaluatePath(leg1, leg2, leg3, priceData): TrianglePath {
    const startAmount = 1000; // 1000 USDC
    
    // Leg 1: USDC → SOL
    const price1 = this.getPrice(leg1.from, leg1.to, leg1.dex, priceData);
    const fee1 = this.getDEXFee(leg1.dex);
    const amount1 = (startAmount * (1 - fee1)) / price1.askPrice;
    const slippage1 = this.estimateSlippage(startAmount, price1.liquidity);
    const amount1Adjusted = amount1 * (1 - slippage1);
    
    // Leg 2: SOL → MEME
    const price2 = this.getPrice(leg2.from, leg2.to, leg2.dex, priceData);
    const fee2 = this.getDEXFee(leg2.dex);
    const amount2 = (amount1Adjusted * (1 - fee2)) / price2.askPrice;
    const slippage2 = this.estimateSlippage(amount1Adjusted * price1.askPrice, price2.liquidity);
    const amount2Adjusted = amount2 * (1 - slippage2);
    
    // Leg 3: MEME → USDC
    const price3 = this.getPrice(leg3.from, leg3.to, leg3.dex, priceData);
    const fee3 = this.getDEXFee(leg3.dex);
    const amount3 = (amount2Adjusted * (1 - fee3)) * price3.bidPrice;
    const slippage3 = this.estimateSlippage(amount2Adjusted * price3.bidPrice, price3.liquidity);
    const amount3Adjusted = amount3 * (1 - slippage3);
    
    // Calculate profit
    const txCost = 3 * 0.000015 * price1.askPrice; // 3 txs × 0.000015 SOL × SOL price
    const profit = amount3Adjusted - startAmount - txCost;
    const profitPercent = (profit / startAmount) * 100;
    
    // Assess execution risk
    const risk = this.assessRisk(slippage1, slippage2, slippage3, price1, price2, price3);
    
    return {
      leg1,
      leg2,
      leg3,
      estimatedProfit: profit,
      estimatedProfitPercent: profitPercent,
      totalFees: (fee1 + fee2 + fee3) * 100,
      executionRisk: risk
    };
  }
}
```

### 3. Real-time Monitoring

```typescript
class OpportunityMonitor {
  private priceAggregator: PriceAggregator;
  private triangleGenerator: TriangleGenerator;
  private opportunities: TrianglePath[] = [];
  
  async start() {
    // Update prices every 100ms
    setInterval(() => this.updatePrices(), 100);
    
    // Scan for opportunities every 500ms
    setInterval(() => this.scanOpportunities(), 500);
    
    // Prune stale opportunities every 2s
    setInterval(() => this.pruneOpportunities(), 2000);
  }
  
  private async scanOpportunities() {
    const priceData = await this.priceAggregator.collectPrices();
    const memeTokens = this.getActiveMemе();
    
    for (const token of memeTokens) {
      const paths = this.triangleGenerator.generatePaths(token, priceData);
      
      for (const path of paths) {
        if (this.isProfitable(path)) {
          this.opportunities.push(path);
          this.emit('opportunity', path);
        }
      }
    }
  }
  
  private isProfitable(path: TrianglePath): boolean {
    return path.estimatedProfitPercent >= 0.5 && // Min 0.5% profit
           path.executionRisk !== 'high';
  }
}
```

## Filtering Strategies

### 1. Token Filters

#### Age-Based Filtering
```typescript
enum TokenAgeFilter {
  ULTRA_NEW = 'ultra_new',    // 0-2 hours
  NEW = 'new',                 // 2-24 hours
  ESTABLISHED = 'established', // 24+ hours
  ALL = 'all'
}

class TokenAgeFilter {
  filter(tokens: TokenInfo[], mode: TokenAgeFilter): TokenInfo[] {
    const now = Date.now();
    
    return tokens.filter(token => {
      const ageHours = (now - token.createdAt) / (1000 * 60 * 60);
      
      switch (mode) {
        case TokenAgeFilter.ULTRA_NEW:
          return ageHours < 2;
        case TokenAgeFilter.NEW:
          return ageHours >= 2 && ageHours < 24;
        case TokenAgeFilter.ESTABLISHED:
          return ageHours >= 24;
        case TokenAgeFilter.ALL:
          return true;
      }
    });
  }
}
```

**Rationale**:
- **Ultra-new (<2hrs)**: Highest volatility, highest risk, highest potential profit
- **New (2-24hrs)**: Moderate volatility, decent opportunities
- **Established (24+hrs)**: Lower volatility, safer but less profitable

#### Liquidity Filter
```typescript
interface LiquidityRequirements {
  minLiquidity: number;      // Min total liquidity in USD
  minLiquidityPerLeg: number; // Min liquidity per trading leg
  maxPriceImpact: number;     // Max acceptable price impact %
}

class LiquidityFilter {
  private requirements: LiquidityRequirements = {
    minLiquidity: 50000,        // $50K min
    minLiquidityPerLeg: 10000,  // $10K per leg
    maxPriceImpact: 2.0         // 2% max impact
  };
  
  isLiquidEnough(path: TrianglePath, priceData: Map<string, PriceData[]>): boolean {
    // Check each leg
    const leg1Liquidity = this.getLegLiquidity(path.leg1, priceData);
    const leg2Liquidity = this.getLegLiquidity(path.leg2, priceData);
    const leg3Liquidity = this.getLegLiquidity(path.leg3, priceData);
    
    // All legs must meet minimum
    if (leg1Liquidity < this.requirements.minLiquidityPerLeg ||
        leg2Liquidity < this.requirements.minLiquidityPerLeg ||
        leg3Liquidity < this.requirements.minLiquidityPerLeg) {
      return false;
    }
    
    // Calculate price impact
    const impact = this.calculatePriceImpact(path, priceData);
    
    return impact < this.requirements.maxPriceImpact;
  }
  
  private calculatePriceImpact(path: TrianglePath, priceData): number {
    // Simplified price impact calculation
    // Real implementation would use pool depth curves
    const tradeSize = 1000; // $1000
    
    const impact1 = (tradeSize / this.getLegLiquidity(path.leg1, priceData)) * 100;
    const impact2 = (tradeSize / this.getLegLiquidity(path.leg2, priceData)) * 100;
    const impact3 = (tradeSize / this.getLegLiquidity(path.leg3, priceData)) * 100;
    
    return Math.max(impact1, impact2, impact3);
  }
}
```

#### Volatility Filter
```typescript
interface VolatilityMetrics {
  stdDev: number;           // Standard deviation of price
  priceRange: number;       // High - Low over period
  averageVolume: number;    // Average trading volume
  recentSpike: boolean;     // Recent unusual price movement
}

class VolatilityFilter {
  async getVolatilityMetrics(token: string, timeWindowMinutes: number = 60): Promise<VolatilityMetrics> {
    const prices = await this.getHistoricalPrices(token, timeWindowMinutes);
    
    const stdDev = this.calculateStdDev(prices);
    const high = Math.max(...prices);
    const low = Math.min(...prices);
    const priceRange = ((high - low) / low) * 100;
    
    const recentSpike = this.detectSpike(prices);
    
    return {
      stdDev,
      priceRange,
      averageVolume: await this.getAverageVolume(token, timeWindowMinutes),
      recentSpike
    };
  }
  
  shouldTrade(metrics: VolatilityMetrics): { trade: boolean, reason: string } {
    // Too volatile - avoid
    if (metrics.priceRange > 50) {
      return { trade: false, reason: 'Excessive volatility (>50% range)' };
    }
    
    // Recent spike - wait for settlement
    if (metrics.recentSpike) {
      return { trade: false, reason: 'Recent price spike detected' };
    }
    
    // Too stable - unlikely to have arb opportunities
    if (metrics.priceRange < 1) {
      return { trade: false, reason: 'Insufficient volatility (<1% range)' };
    }
    
    return { trade: true, reason: 'Volatility within acceptable range' };
  }
}
```

### 2. Safety Filters

#### Blacklist/Whitelist
```typescript
class TokenSafetyFilter {
  private blacklist: Set<string> = new Set();
  private whitelist: Set<string> = new Set();
  
  // Add known scam tokens
  addToBlacklist(mint: string, reason: string) {
    this.blacklist.add(mint);
    logger.warn(`Blacklisted token ${mint}: ${reason}`);
  }
  
  // Add trusted tokens
  addToWhitelist(mint: string) {
    this.whitelist.add(mint);
  }
  
  isSafe(mint: string): boolean {
    // Whitelist overrides blacklist
    if (this.whitelist.has(mint)) return true;
    
    // Check blacklist
    if (this.blacklist.has(mint)) return false;
    
    // Additional safety checks
    return this.checkMetadata(mint) &&
           this.checkLiquidity(mint) &&
           this.checkRugPullSigns(mint);
  }
  
  private async checkRugPullSigns(mint: string): Promise<boolean> {
    const token = await this.getTokenInfo(mint);
    
    // Red flags
    if (token.creatorHoldings > 50) return false;  // Creator holds >50%
    if (token.topHolderPercent > 30) return false; // Top holder >30%
    if (!token.isLPBurned) return false;           // LP not burned
    if (token.mintAuthority !== null) return false; // Can still mint tokens
    
    return true;
  }
}
```

#### Whale Wallet Detection
```typescript
class WhaleMonitor {
  private whaleWallets: Set<string> = new Set();
  private readonly WHALE_THRESHOLD = 1000000; // $1M SOL value
  
  async trackWhaleTrades() {
    // Monitor large wallet movements
    this.subscribeToLargeTransfers(async (transfer) => {
      if (transfer.amount > this.WHALE_THRESHOLD) {
        this.whaleWallets.add(transfer.wallet);
        
        // Alert if whale is trading a token we're watching
        if (this.isWatchingToken(transfer.token)) {
          this.emit('whale-activity', {
            wallet: transfer.wallet,
            token: transfer.token,
            amount: transfer.amount,
            side: transfer.side
          });
        }
      }
    });
  }
  
  // Avoid trading immediately after whale moves
  shouldAvoidToken(token: string, durationMinutes: number = 5): boolean {
    const recentWhaleActivity = this.getRecentActivity(token, durationMinutes);
    return recentWhaleActivity.length > 0;
  }
}
```

### 3. Timing Filters

#### Market Condition Filter
```typescript
enum MarketCondition {
  QUIET = 'quiet',           // Low volatility, few opportunities
  NORMAL = 'normal',         // Standard conditions
  ACTIVE = 'active',         // High activity, many opportunities
  VOLATILE = 'volatile',     // Extreme volatility, high risk
  CONGESTED = 'congested'    // Network congestion, high fees
}

class MarketConditionMonitor {
  async getCurrentCondition(): Promise<MarketCondition> {
    const networkLoad = await this.getNetworkLoad();
    const volatilityIndex = await this.getVolatilityIndex();
    const opportunityCount = this.recentOpportunityCount();
    
    if (networkLoad > 80) return MarketCondition.CONGESTED;
    if (volatilityIndex > 50) return MarketCondition.VOLATILE;
    if (opportunityCount > 100) return MarketCondition.ACTIVE;
    if (opportunityCount < 10) return MarketCondition.QUIET;
    
    return MarketCondition.NORMAL;
  }
  
  shouldTrade(condition: MarketCondition): boolean {
    switch (condition) {
      case MarketCondition.QUIET:
        return false; // Not enough opportunities
      case MarketCondition.CONGESTED:
        return false; // Fees too high
      case MarketCondition.VOLATILE:
        return false; // Too risky
      case MarketCondition.NORMAL:
      case MarketCondition.ACTIVE:
        return true;
    }
  }
}
```

#### Time-of-Day Filter
```typescript
class TimeBasedFilter {
  // Peak trading hours (UTC)
  private readonly PEAK_HOURS = [
    { start: 13, end: 17 }, // US market open
    { start: 0, end: 4 }     // Asia market active
  ];
  
  isPeakTime(): boolean {
    const hour = new Date().getUTCHours();
    
    return this.PEAK_HOURS.some(period => 
      hour >= period.start && hour < period.end
    );
  }
  
  // Adjust strategy based on time
  getTimeBasedMultipliers(): { riskMultiplier: number, profitThreshold: number } {
    if (this.isPeakTime()) {
      return {
        riskMultiplier: 1.0,    // Normal risk
        profitThreshold: 0.5    // 0.5% min profit
      };
    } else {
      return {
        riskMultiplier: 0.7,    // More conservative
        profitThreshold: 0.8    // 0.8% min profit (higher threshold)
      };
    }
  }
}
```

## Opportunity Scoring System

```typescript
interface OpportunityScore {
  profitScore: number;      // 0-100 based on expected profit
  liquidityScore: number;   // 0-100 based on liquidity depth
  speedScore: number;       // 0-100 based on execution speed
  riskScore: number;        // 0-100 based on various risks
  totalScore: number;       // Weighted average
  confidence: number;       // 0-1, confidence in the estimate
}

class OpportunityScorer {
  score(path: TrianglePath, context: MarketContext): OpportunityScore {
    const profitScore = this.scoreProfitability(path);
    const liquidityScore = this.scoreLiquidity(path, context);
    const speedScore = this.scoreExecutionSpeed(path);
    const riskScore = this.scoreRisk(path, context);
    
    // Weighted average (adjust weights based on strategy)
    const weights = {
      profit: 0.35,
      liquidity: 0.25,
      speed: 0.20,
      risk: 0.20
    };
    
    const totalScore = 
      profitScore * weights.profit +
      liquidityScore * weights.liquidity +
      speedScore * weights.speed +
      (100 - riskScore) * weights.risk; // Invert risk (lower is better)
    
    const confidence = this.calculateConfidence(path, context);
    
    return {
      profitScore,
      liquidityScore,
      speedScore,
      riskScore,
      totalScore,
      confidence
    };
  }
  
  private scoreProfitability(path: TrianglePath): number {
    // Score from 0-100 based on profit %
    // 0.5% = 50, 1% = 75, 2%+ = 100
    const profit = path.estimatedProfitPercent;
    
    if (profit < 0.5) return 0;
    if (profit >= 2) return 100;
    
    return ((profit - 0.5) / 1.5) * 50 + 50;
  }
  
  private scoreLiquidity(path: TrianglePath, context: MarketContext): number {
    // Score based on liquidity depth relative to trade size
    const minLiquidity = Math.min(
      context.getLiquidity(path.leg1),
      context.getLiquidity(path.leg2),
      context.getLiquidity(path.leg3)
    );
    
    const tradeSize = 1000; // $1000
    const ratio = minLiquidity / tradeSize;
    
    if (ratio < 10) return 0;      // Too thin
    if (ratio >= 100) return 100;  // Excellent depth
    
    return (ratio / 100) * 100;
  }
  
  private scoreExecutionSpeed(path: TrianglePath): number {
    // Faster execution = higher score
    // Same DEX for all legs = fastest
    const dexes = new Set([path.leg1.dex, path.leg2.dex, path.leg3.dex]);
    
    if (dexes.size === 1) return 100; // All same DEX
    if (dexes.size === 2) return 70;  // Two DEXs
    return 40;                         // Three different DEXs
  }
  
  private scoreRisk(path: TrianglePath, context: MarketContext): number {
    let riskScore = 0;
    
    // Volatility risk
    if (context.volatility > 30) riskScore += 30;
    else if (context.volatility > 15) riskScore += 15;
    
    // Age risk (very new tokens)
    if (context.tokenAge < 1) riskScore += 25; // <1 hour
    
    // Whale activity risk
    if (context.recentWhaleActivity) riskScore += 20;
    
    // Network congestion risk
    if (context.networkLoad > 70) riskScore += 15;
    
    // Execution risk from path
    if (path.executionRisk === 'high') riskScore += 20;
    else if (path.executionRisk === 'medium') riskScore += 10;
    
    return Math.min(riskScore, 100);
  }
}
```

## Dynamic Parameter Adjustment

```typescript
class StrategyAdapter {
  private params = {
    minProfitThreshold: 0.5,
    maxPositionSize: 1000,
    maxSlippage: 1.0,
    confidenceThreshold: 0.7
  };
  
  // Adjust based on performance
  adjustParameters(recentTrades: Trade[]) {
    const successRate = this.calculateSuccessRate(recentTrades);
    const avgProfit = this.calculateAvgProfit(recentTrades);
    
    if (successRate < 0.5) {
      // Performing poorly - be more conservative
      this.params.minProfitThreshold *= 1.2;
      this.params.maxSlippage *= 0.8;
      this.params.confidenceThreshold *= 1.1;
    } else if (successRate > 0.7 && avgProfit > 1.0) {
      // Performing well - slightly more aggressive
      this.params.minProfitThreshold *= 0.95;
      this.params.maxSlippage *= 1.05;
    }
    
    logger.info('Parameters adjusted', this.params);
  }
}
```

## Implementation Priority

### Phase 1 (MVP)
1. ✅ Basic liquidity filter (min $10K per leg)
2. ✅ Token age filter (24+ hours only)
3. ✅ Profit threshold (min 0.5%)
4. ✅ Basic blacklist support

### Phase 2
5. ✅ Volatility analysis
6. ✅ Whale wallet detection
7. ✅ Market condition monitoring
8. ✅ Opportunity scoring

### Phase 3
9. ✅ Advanced rug pull detection
10. ✅ Dynamic parameter adjustment
11. ✅ ML-based opportunity prediction
12. ✅ Flash loan integration

---

**Next Document**: [04-technical-implementation.md](./04-technical-implementation.md)

# Testing & Monitoring Guide

## Testing Strategy

### 1. Unit Tests

Test individual components in isolation.

```typescript
// tests/unit/opportunity-scorer.test.ts
import { OpportunityScorer } from '../../src/strategy/opportunity-scorer';

describe('OpportunityScorer', () => {
  let scorer: OpportunityScorer;
  
  beforeEach(() => {
    scorer = new OpportunityScorer();
  });
  
  describe('scoreProfitability', () => {
    it('should return 0 for unprofitable trades', () => {
      const path = createMockPath({ profitPercent: 0.3 });
      const score = scorer['scoreProfitability'](path);
      expect(score).toBe(0);
    });
    
    it('should return 50 for 0.5% profit', () => {
      const path = createMockPath({ profitPercent: 0.5 });
      const score = scorer['scoreProfitability'](path);
      expect(score).toBe(50);
    });
    
    it('should return 100 for 2%+ profit', () => {
      const path = createMockPath({ profitPercent: 2.5 });
      const score = scorer['scoreProfitability'](path);
      expect(score).toBe(100);
    });
  });
  
  describe('scoreLiquidity', () => {
    it('should return 0 for insufficient liquidity', () => {
      const context = createMockContext({ minLiquidity: 5000 });
      const path = createMockPath({});
      const score = scorer['scoreLiquidity'](path, context);
      expect(score).toBe(0);
    });
    
    it('should return 100 for excellent liquidity', () => {
      const context = createMockContext({ minLiquidity: 150000 });
      const path = createMockPath({});
      const score = scorer['scoreLiquidity'](path, context);
      expect(score).toBe(100);
    });
  });
});
```

### 2. Integration Tests

Test interaction between components.

```typescript
// tests/integration/price-aggregator.test.ts
import { PriceAggregator } from '../../src/data/price-aggregator';
import { Connection } from '@solana/web3.js';

describe('PriceAggregator Integration', () => {
  let aggregator: PriceAggregator;
  let connection: Connection;
  
  beforeAll(async () => {
    connection = new Connection(process.env.TEST_RPC_URL!);
    const config = loadTestConfig();
    aggregator = new PriceAggregator(config, connection);
    await aggregator.connect();
  });
  
  afterAll(async () => {
    await aggregator.disconnect();
  });
  
  it('should collect prices from all enabled DEXs', async () => {
    const prices = await aggregator.collectPrices();
    
    expect(prices.size).toBeGreaterThan(0);
    
    // Should have USDC-SOL pair from at least one DEX
    const usdcSolKey = `${USDC_MINT}-${SOL_MINT}`;
    expect(prices.has(usdcSolKey)).toBe(true);
    
    const usdcSolPrices = prices.get(usdcSolKey)!;
    expect(usdcSolPrices.length).toBeGreaterThan(0);
    
    // Prices should be recent
    const now = Date.now();
    usdcSolPrices.forEach(price => {
      expect(now - price.timestamp).toBeLessThan(10000);
    });
  });
  
  it('should return best price across DEXs', () => {
    const bestBuy = aggregator.getBestPrice(USDC_MINT, SOL_MINT, 'buy');
    const bestSell = aggregator.getBestPrice(SOL_MINT, USDC_MINT, 'sell');
    
    expect(bestBuy).toBeDefined();
    expect(bestSell).toBeDefined();
    expect(bestBuy!.askPrice).toBeGreaterThan(0);
    expect(bestSell!.bidPrice).toBeGreaterThan(0);
  });
});
```

### 3. End-to-End Tests

Test complete workflows without executing real trades.

```typescript
// tests/e2e/arbitrage-flow.test.ts
import { ArbitrageBot } from '../../src/core/bot';

describe('Complete Arbitrage Flow (Paper Trading)', () => {
  let bot: ArbitrageBot;
  
  beforeAll(() => {
    const config = loadTestConfig();
    config.paperTrading = true; // Don't execute real trades
    bot = new ArbitrageBot(config);
  });
  
  it('should detect and evaluate opportunities', async () => {
    await bot.start();
    
    // Wait for opportunities to be detected
    await new Promise(resolve => setTimeout(resolve, 30000));
    
    const opportunities = bot.getDetectedOpportunities();
    
    expect(opportunities.length).toBeGreaterThan(0);
    
    // Validate opportunity structure
    opportunities.forEach(opp => {
      expect(opp.estimatedProfitPercent).toBeGreaterThan(0);
      expect(opp.leg1).toBeDefined();
      expect(opp.leg2).toBeDefined();
      expect(opp.leg3).toBeDefined();
    });
    
    await bot.stop();
  });
  
  it('should simulate trade execution', async () => {
    const opportunity = createMockOpportunity();
    
    const result = await bot.simulateTrade(opportunity);
    
    expect(result.wouldSucceed).toBeDefined();
    expect(result.estimatedProfit).toBeGreaterThan(0);
    expect(result.gasEstimate).toBeGreaterThan(0);
  });
});
```

### 4. Backtesting

Test strategies against historical data.

```typescript
// scripts/backtest.ts
import { BacktestEngine } from '../src/testing/backtest-engine';
import { loadHistoricalData } from '../src/testing/data-loader';

async function runBacktest() {
  const startDate = new Date('2024-01-01');
  const endDate = new Date('2024-01-31');
  
  // Load historical price data
  const priceData = await loadHistoricalData(startDate, endDate);
  
  // Create backtest engine
  const engine = new BacktestEngine({
    initialCapital: 1000,
    minProfitPercent: 0.5,
    maxSlippage: 1.0,
    // ... other config
  });
  
  // Run backtest
  const results = await engine.run(priceData);
  
  // Print results
  console.log('Backtest Results:');
  console.log('=================');
  console.log(`Total Trades: ${results.totalTrades}`);
  console.log(`Winning Trades: ${results.winningTrades}`);
  console.log(`Win Rate: ${results.winRate.toFixed(2)}%`);
  console.log(`Total Profit: $${results.totalProfit.toFixed(2)}`);
  console.log(`ROI: ${results.roi.toFixed(2)}%`);
  console.log(`Max Drawdown: ${results.maxDrawdown.toFixed(2)}%`);
  console.log(`Sharpe Ratio: ${results.sharpeRatio.toFixed(2)}`);
  
  // Generate detailed report
  await engine.generateReport('./backtest-results.html');
}

runBacktest();
```

## Monitoring Setup

### 1. Logging

```typescript
// src/utils/logger.ts
import pino from 'pino';

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  transport: {
    targets: [
      {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'HH:MM:ss',
          ignore: 'pid,hostname'
        }
      },
      {
        target: 'pino/file',
        options: {
          destination: './logs/app.log',
          mkdir: true
        }
      }
    ]
  }
});

export class Logger {
  private context: string;
  
  constructor(context: string) {
    this.context = context;
  }
  
  info(message: string, data?: any) {
    logger.info({ context: this.context, ...data }, message);
  }
  
  warn(message: string, data?: any) {
    logger.warn({ context: this.context, ...data }, message);
  }
  
  error(message: string, error?: Error, data?: any) {
    logger.error({ 
      context: this.context, 
      error: error?.message,
      stack: error?.stack,
      ...data 
    }, message);
  }
  
  debug(message: string, data?: any) {
    logger.debug({ context: this.context, ...data }, message);
  }
}

export { logger };
```

### 2. Prometheus Metrics

```typescript
// src/monitoring/metrics-exporter.ts
import { Registry, Counter, Gauge, Histogram } from 'prom-client';
import express from 'express';

export class MetricsExporter {
  private registry: Registry;
  
  // Counters
  public opportunitiesDetected: Counter;
  public tradesExecuted: Counter;
  public tradesSuccessful: Counter;
  public tradesFailed: Counter;
  
  // Gauges
  public currentBalance: Gauge;
  public activeDEXConnections: Gauge;
  public circuitBreakerStatus: Gauge;
  
  // Histograms
  public opportunityDetectionLatency: Histogram;
  public tradeExecutionLatency: Histogram;
  public profitDistribution: Histogram;
  
  constructor(port: number = 9090) {
    this.registry = new Registry();
    
    // Initialize metrics
    this.opportunitiesDetected = new Counter({
      name: 'arb_opportunities_detected_total',
      help: 'Total number of arbitrage opportunities detected',
      registers: [this.registry]
    });
    
    this.tradesExecuted = new Counter({
      name: 'arb_trades_executed_total',
      help: 'Total number of trades executed',
      labelNames: ['outcome'],
      registers: [this.registry]
    });
    
    this.tradesSuccessful = new Counter({
      name: 'arb_trades_successful_total',
      help: 'Total number of successful trades',
      registers: [this.registry]
    });
    
    this.tradesFailed = new Counter({
      name: 'arb_trades_failed_total',
      help: 'Total number of failed trades',
      labelNames: ['reason'],
      registers: [this.registry]
    });
    
    this.currentBalance = new Gauge({
      name: 'arb_current_balance_usdc',
      help: 'Current wallet balance in USDC',
      registers: [this.registry]
    });
    
    this.activeDEXConnections = new Gauge({
      name: 'arb_active_dex_connections',
      help: 'Number of active DEX connections',
      registers: [this.registry]
    });
    
    this.circuitBreakerStatus = new Gauge({
      name: 'arb_circuit_breaker_status',
      help: 'Circuit breaker status (0=closed, 1=open)',
      registers: [this.registry]
    });
    
    this.opportunityDetectionLatency = new Histogram({
      name: 'arb_opportunity_detection_latency_ms',
      help: 'Latency of opportunity detection in milliseconds',
      buckets: [10, 50, 100, 200, 500, 1000, 2000],
      registers: [this.registry]
    });
    
    this.tradeExecutionLatency = new Histogram({
      name: 'arb_trade_execution_latency_ms',
      help: 'Latency of trade execution in milliseconds',
      buckets: [100, 500, 1000, 2000, 5000, 10000],
      registers: [this.registry]
    });
    
    this.profitDistribution = new Histogram({
      name: 'arb_profit_distribution_percent',
      help: 'Distribution of profit percentages',
      buckets: [0, 0.25, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0, 5.0],
      registers: [this.registry]
    });
    
    // Start metrics server
    this.startServer(port);
  }
  
  private startServer(port: number) {
    const app = express();
    
    app.get('/metrics', async (req, res) => {
      res.set('Content-Type', this.registry.contentType);
      res.end(await this.registry.metrics());
    });
    
    app.listen(port, () => {
      console.log(`Metrics server listening on port ${port}`);
    });
  }
}
```

### 3. Telegram Alerts

```typescript
// src/monitoring/alerts.ts
import { Telegraf } from 'telegraf';

export class TelegramAlerts {
  private bot: Telegraf;
  private chatId: string;
  private enabled: boolean;
  
  constructor(config: { token?: string; chatId?: string; enabled: boolean }) {
    this.enabled = config.enabled;
    
    if (this.enabled && config.token && config.chatId) {
      this.bot = new Telegraf(config.token);
      this.chatId = config.chatId;
    }
  }
  
  async sendAlert(level: 'info' | 'warning' | 'error', message: string, data?: any) {
    if (!this.enabled) return;
    
    const emoji = {
      info: 'ℹ️',
      warning: '⚠️',
      error: '🚨'
    }[level];
    
    const formattedMessage = `
${emoji} *${level.toUpperCase()}*

${message}

${data ? `\`\`\`json\n${JSON.stringify(data, null, 2)}\n\`\`\`` : ''}
    `.trim();
    
    try {
      await this.bot.telegram.sendMessage(this.chatId, formattedMessage, {
        parse_mode: 'Markdown'
      });
    } catch (error) {
      console.error('Failed to send Telegram alert:', error);
    }
  }
  
  async notifyOpportunity(opportunity: Opportunity) {
    await this.sendAlert('info', 
      `New Opportunity: ${opportunity.estimatedProfitPercent.toFixed(2)}% profit`,
      {
        path: `${opportunity.leg1.dex} → ${opportunity.leg2.dex} → ${opportunity.leg3.dex}`,
        estimatedProfit: opportunity.estimatedProfit
      }
    );
  }
  
  async notifyTradeSuccess(result: ExecutionResult) {
    await this.sendAlert('info',
      `✅ Trade Successful! Profit: ${result.actualProfit.toFixed(2)} USDC`,
      {
        signatures: result.signatures
      }
    );
  }
  
  async notifyTradeFail(error: string) {
    await this.sendAlert('warning',
      `❌ Trade Failed: ${error}`
    );
  }
  
  async notifyCircuitBreaker(reason: string) {
    await this.sendAlert('error',
      `🛑 Circuit Breaker Triggered: ${reason}`
    );
  }
  
  async notifyLowBalance(balance: number, threshold: number) {
    await this.sendAlert('warning',
      `💰 Low Balance Alert: ${balance} USDC (threshold: ${threshold})`
    );
  }
}
```

### 4. Dashboard (Grafana)

Create a Grafana dashboard with the following panels:

**docker-compose.yml**
```yaml
version: '3.8'

services:
  app:
    build: .
    environment:
      - NODE_ENV=production
    volumes:
      - ./logs:/app/logs
    ports:
      - "9090:9090"  # Metrics port
    depends_on:
      - postgres
      - redis
  
  postgres:
    image: postgres:15
    environment:
      POSTGRES_DB: arbbot
      POSTGRES_USER: arbuser
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - pgdata:/var/lib/postgresql/data
    ports:
      - "5432:5432"
  
  redis:
    image: redis:7
    ports:
      - "6379:6379"
    volumes:
      - redisdata:/data
  
  prometheus:
    image: prom/prometheus:latest
    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml
      - promdata:/prometheus
    ports:
      - "9091:9090"
    command:
      - '--config.file=/etc/prometheus/prometheus.yml'
  
  grafana:
    image: grafana/grafana:latest
    environment:
      - GF_SECURITY_ADMIN_PASSWORD=${GRAFANA_PASSWORD}
    volumes:
      - grafanadata:/var/lib/grafana
      - ./grafana/dashboards:/etc/grafana/provisioning/dashboards
      - ./grafana/datasources:/etc/grafana/provisioning/datasources
    ports:
      - "3000:3000"
    depends_on:
      - prometheus

volumes:
  pgdata:
  redisdata:
  promdata:
  grafanadata:
```

**prometheus.yml**
```yaml
global:
  scrape_interval: 15s
  evaluation_interval: 15s

scrape_configs:
  - job_name: 'arbitrage-bot'
    static_configs:
      - targets: ['app:9090']
```

## Performance Monitoring

### Key Metrics to Track

1. **Opportunity Metrics**
   - Opportunities detected per minute
   - Average profit percentage
   - Distribution of profit across ranges

2. **Execution Metrics**
   - Trade success rate
   - Average execution time
   - Failed trade reasons

3. **Financial Metrics**
   - Total profit/loss
   - Daily P&L
   - ROI
   - Sharpe ratio
   - Max drawdown

4. **System Metrics**
   - CPU usage
   - Memory usage
   - Network latency
   - RPC response times
   - DEX connection status

5. **Risk Metrics**
   - Circuit breaker triggers
   - Consecutive losses
   - Slippage occurrences
   - Failed simulations

### Sample Grafana Panels

```json
{
  "dashboard": {
    "title": "Solana Arbitrage Bot",
    "panels": [
      {
        "title": "Total Profit",
        "type": "stat",
        "targets": [{
          "expr": "sum(arb_profit_distribution_percent)"
        }]
      },
      {
        "title": "Trade Success Rate",
        "type": "gauge",
        "targets": [{
          "expr": "rate(arb_trades_successful_total[5m]) / rate(arb_trades_executed_total[5m]) * 100"
        }]
      },
      {
        "title": "Opportunities Detected",
        "type": "graph",
        "targets": [{
          "expr": "rate(arb_opportunities_detected_total[1m])"
        }]
      },
      {
        "title": "Execution Latency",
        "type": "heatmap",
        "targets": [{
          "expr": "rate(arb_trade_execution_latency_ms_bucket[5m])"
        }]
      }
    ]
  }
}
```

## Operational Procedures

### Daily Operations

**Morning Checklist**
- [ ] Check bot status (is it running?)
- [ ] Review overnight P&L
- [ ] Check for any alerts/errors
- [ ] Verify wallet balance
- [ ] Check circuit breaker status
- [ ] Review top opportunities from last 24h

**Throughout the Day**
- [ ] Monitor Telegram alerts
- [ ] Check Grafana dashboard periodically
- [ ] Watch for unusual market conditions
- [ ] Adjust parameters if needed

**Evening Checklist**
- [ ] Review daily performance
- [ ] Analyze trade history
- [ ] Check for any anomalies
- [ ] Update blacklist if needed
- [ ] Backup logs and database

### Emergency Procedures

**Bot Crashes**
1. Check logs for error message
2. Restart bot with PM2: `pm2 restart arb-bot`
3. If persistent, check RPC connection
4. Verify wallet has sufficient balance
5. Review recent code changes

**Circuit Breaker Trips**
1. Check what triggered it (consecutive losses, daily loss limit)
2. Review recent trades to understand why
3. Assess market conditions
4. Decide whether to:
   - Let it auto-resume after cooldown
   - Adjust parameters
   - Keep paused for manual investigation

**Excessive Losses**
1. IMMEDIATELY stop the bot
2. Review all recent trades
3. Check for:
   - Smart contract bugs
   - Incorrect price feeds
   - MEV attacks
   - Rug pulls in token list
4. Analyze root cause
5. Fix issue before resuming

**RPC Issues**
1. Check RPC provider status page
2. Switch to backup RPC
3. If all RPCs down, pause trading
4. Contact RPC provider support

### Maintenance

**Weekly**
- Update token blacklist
- Review and optimize filters
- Analyze performance metrics
- Adjust parameters based on results
- Update dependencies (if needed)
- Backup database

**Monthly**
- Comprehensive performance review
- Backtest recent strategy changes
- Optimize code for better latency
- Review and update DEX integrations
- Security audit of code changes
- Cost analysis (RPC, infrastructure)

### Scaling Checklist

**Ready to Scale Up Capital?**
- [ ] Win rate > 60% over 30 days
- [ ] Positive P&L every week for 4+ weeks
- [ ] Max drawdown < 10%
- [ ] No major bugs or issues
- [ ] Circuit breaker working correctly
- [ ] All monitoring in place
- [ ] Profitable across different market conditions

**Scaling Steps**
1. Increase position size gradually (20% increments)
2. Monitor for increased slippage
3. Adjust priority fees for larger trades
4. Consider using Jito bundles
5. Continue monitoring closely
6. Increase RPC tier if hitting rate limits

---

## Summary

This comprehensive design document set covers:

1. **Design Overview** - Architecture and high-level approach
2. **DEX Integration** - Detailed API specs for each exchange
3. **Trading Strategy** - Opportunity detection and filtering
4. **Implementation** - Code structure and execution
5. **Testing & Monitoring** - Quality assurance and operations

**Total Estimated Timeline**: 6-8 weeks from start to production-ready bot

**Recommended Next Steps**:
1. Set up development environment
2. Implement core DEX adapters (Raydium, Jupiter, Pump.fun)
3. Build opportunity detection engine
4. Add basic filters
5. Paper trade for 1-2 weeks
6. Go live with small capital ($100-500)
7. Scale gradually based on performance

Good luck with your arbitrage bot! 🚀

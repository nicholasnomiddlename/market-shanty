# Technical Implementation Guide

## Project Structure

```
solana-arb-bot/
├── src/
│   ├── core/
│   │   ├── bot.ts                    # Main bot orchestrator
│   │   ├── config.ts                 # Configuration management
│   │   └── types.ts                  # Shared type definitions
│   │
│   ├── data/
│   │   ├── price-aggregator.ts       # Collect prices from all DEXs
│   │   ├── dex-adapters/
│   │   │   ├── base.ts              # Base adapter interface
│   │   │   ├── raydium.ts           # Raydium integration
│   │   │   ├── jupiter.ts           # Jupiter integration
│   │   │   ├── pumpfun.ts           # Pump.fun integration
│   │   │   ├── meteora.ts           # Meteora integration
│   │   │   └── orca.ts              # Orca integration
│   │   └── websocket-manager.ts     # WebSocket connection management
│   │
│   ├── strategy/
│   │   ├── opportunity-detector.ts   # Find arbitrage opportunities
│   │   ├── triangle-generator.ts     # Generate triangle paths
│   │   ├── opportunity-scorer.ts     # Score opportunities
│   │   └── filters/
│   │       ├── liquidity-filter.ts
│   │       ├── age-filter.ts
│   │       ├── volatility-filter.ts
│   │       ├── safety-filter.ts
│   │       └── market-condition-filter.ts
│   │
│   ├── execution/
│   │   ├── executor.ts               # Execute trades
│   │   ├── transaction-builder.ts    # Build Solana transactions
│   │   ├── simulation.ts             # Pre-flight simulation
│   │   └── priority-fee-manager.ts   # Dynamic fee optimization
│   │
│   ├── risk/
│   │   ├── position-manager.ts       # Position sizing
│   │   ├── circuit-breaker.ts        # Stop-loss logic
│   │   └── pnl-tracker.ts            # P&L calculation
│   │
│   ├── utils/
│   │   ├── logger.ts                 # Logging utilities
│   │   ├── metrics.ts                # Performance metrics
│   │   ├── retry.ts                  # Retry logic
│   │   └── rpc-client.ts             # RPC connection with failover
│   │
│   ├── storage/
│   │   ├── database.ts               # PostgreSQL connection
│   │   ├── cache.ts                  # Redis cache
│   │   └── models/
│   │       ├── trade.ts
│   │       ├── opportunity.ts
│   │       └── token.ts
│   │
│   └── monitoring/
│       ├── alerts.ts                 # Telegram/Discord alerts
│       ├── metrics-exporter.ts       # Prometheus metrics
│       └── health-check.ts           # Health monitoring
│
├── config/
│   ├── default.json                  # Default configuration
│   ├── production.json               # Production overrides
│   └── development.json              # Development overrides
│
├── scripts/
│   ├── setup-db.ts                   # Database migrations
│   ├── backtest.ts                   # Backtesting tool
│   └── analyze-performance.ts        # Performance analysis
│
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
│
├── docker/
│   ├── Dockerfile
│   └── docker-compose.yml
│
├── package.json
├── tsconfig.json
├── .env.example
└── README.md
```

## Core Dependencies

### package.json
```json
{
  "name": "solana-arb-bot",
  "version": "1.0.0",
  "dependencies": {
    "@solana/web3.js": "^2.0.0",
    "@solana/spl-token": "^0.4.0",
    "@raydium-io/raydium-sdk-v2": "^0.1.0",
    "@orca-so/whirlpools-sdk": "^0.13.0",
    "@jup-ag/api": "^6.0.0",
    
    "ws": "^8.14.0",
    "axios": "^1.6.0",
    "decimal.js": "^10.4.3",
    
    "pg": "^8.11.0",
    "redis": "^4.6.0",
    "ioredis": "^5.3.0",
    
    "pino": "^8.16.0",
    "pino-pretty": "^10.2.0",
    
    "dotenv": "^16.3.0",
    "config": "^3.3.9",
    
    "telegraf": "^4.15.0",
    "discord.js": "^14.14.0",
    
    "prom-client": "^15.0.0"
  },
  "devDependencies": {
    "@types/node": "^20.10.0",
    "@types/ws": "^8.5.0",
    "typescript": "^5.3.0",
    "ts-node": "^10.9.0",
    "nodemon": "^3.0.0",
    
    "jest": "^29.7.0",
    "@types/jest": "^29.5.0",
    "ts-jest": "^29.1.0",
    
    "eslint": "^8.55.0",
    "@typescript-eslint/eslint-plugin": "^6.13.0",
    "@typescript-eslint/parser": "^6.13.0"
  }
}
```

## Core Implementation

### 1. Main Bot Orchestrator

```typescript
// src/core/bot.ts
import { Connection, Keypair } from '@solana/web3.js';
import { PriceAggregator } from '../data/price-aggregator';
import { OpportunityDetector } from '../strategy/opportunity-detector';
import { TradeExecutor } from '../execution/executor';
import { CircuitBreaker } from '../risk/circuit-breaker';
import { Logger } from '../utils/logger';
import { Config } from './config';

export class ArbitrageBot {
  private connection: Connection;
  private wallet: Keypair;
  private priceAggregator: PriceAggregator;
  private opportunityDetector: OpportunityDetector;
  private executor: TradeExecutor;
  private circuitBreaker: CircuitBreaker;
  private logger: Logger;
  private isRunning: boolean = false;
  
  constructor(config: Config) {
    this.logger = new Logger('ArbitrageBot');
    this.connection = new Connection(config.rpcUrl, 'confirmed');
    this.wallet = Keypair.fromSecretKey(
      Buffer.from(config.privateKey, 'base64')
    );
    
    this.priceAggregator = new PriceAggregator(config, this.connection);
    this.opportunityDetector = new OpportunityDetector(config);
    this.executor = new TradeExecutor(config, this.connection, this.wallet);
    this.circuitBreaker = new CircuitBreaker(config.circuitBreakerConfig);
  }
  
  async start() {
    this.logger.info('Starting arbitrage bot...');
    this.isRunning = true;
    
    // Initialize connections
    await this.priceAggregator.connect();
    
    // Start monitoring loop
    this.monitorOpportunities();
    
    // Start health check
    this.startHealthCheck();
    
    this.logger.info('Bot started successfully');
  }
  
  async stop() {
    this.logger.info('Stopping bot...');
    this.isRunning = false;
    await this.priceAggregator.disconnect();
    this.logger.info('Bot stopped');
  }
  
  private async monitorOpportunities() {
    while (this.isRunning) {
      try {
        // Check circuit breaker
        if (this.circuitBreaker.isTripped()) {
          this.logger.warn('Circuit breaker tripped, pausing trading');
          await this.sleep(60000); // Wait 1 minute
          continue;
        }
        
        // Collect latest prices
        const priceData = await this.priceAggregator.collectPrices();
        
        // Detect opportunities
        const opportunities = await this.opportunityDetector.findOpportunities(priceData);
        
        // Execute best opportunity
        if (opportunities.length > 0) {
          const best = opportunities[0];
          this.logger.info('Found opportunity', {
            profit: best.estimatedProfitPercent,
            path: `${best.leg1.dex} → ${best.leg2.dex} → ${best.leg3.dex}`
          });
          
          await this.executeOpportunity(best);
        }
        
        // Small delay to avoid hammering
        await this.sleep(100);
        
      } catch (error) {
        this.logger.error('Error in monitoring loop', error);
        await this.sleep(1000);
      }
    }
  }
  
  private async executeOpportunity(opportunity: Opportunity) {
    try {
      const result = await this.executor.execute(opportunity);
      
      if (result.success) {
        this.logger.info('Trade executed successfully', {
          profit: result.actualProfit,
          signatures: result.signatures
        });
        this.circuitBreaker.recordSuccess();
      } else {
        this.logger.warn('Trade failed', {
          reason: result.error
        });
        this.circuitBreaker.recordFailure();
      }
      
    } catch (error) {
      this.logger.error('Execution error', error);
      this.circuitBreaker.recordFailure();
    }
  }
  
  private startHealthCheck() {
    setInterval(async () => {
      const health = {
        isRunning: this.isRunning,
        circuitBreakerStatus: this.circuitBreaker.getStatus(),
        connectionHealth: await this.checkConnectionHealth(),
        balance: await this.getWalletBalance()
      };
      
      this.logger.debug('Health check', health);
    }, 30000); // Every 30s
  }
  
  private async checkConnectionHealth(): Promise<boolean> {
    try {
      await this.connection.getSlot();
      return true;
    } catch {
      return false;
    }
  }
  
  private async getWalletBalance(): Promise<number> {
    const balance = await this.connection.getBalance(this.wallet.publicKey);
    return balance / 1e9; // Convert lamports to SOL
  }
  
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
```

### 2. Price Aggregator

```typescript
// src/data/price-aggregator.ts
import { Connection } from '@solana/web3.js';
import { RaydiumAdapter } from './dex-adapters/raydium';
import { JupiterAdapter } from './dex-adapters/jupiter';
import { PumpfunAdapter } from './dex-adapters/pumpfun';
import { PriceData } from '../core/types';

export class PriceAggregator {
  private adapters: Map<string, IDEXAdapter>;
  private priceCache: Map<string, PriceData[]>;
  private cacheTimeout: number = 5000; // 5 seconds
  
  constructor(config: Config, connection: Connection) {
    this.adapters = new Map();
    this.priceCache = new Map();
    
    // Initialize adapters
    this.adapters.set('raydium', new RaydiumAdapter(config, connection));
    this.adapters.set('jupiter', new JupiterAdapter(config, connection));
    this.adapters.set('pumpfun', new PumpfunAdapter(config, connection));
  }
  
  async connect() {
    for (const [name, adapter] of this.adapters) {
      await adapter.connect();
      console.log(`Connected to ${name}`);
    }
  }
  
  async disconnect() {
    for (const adapter of this.adapters.values()) {
      await adapter.disconnect();
    }
  }
  
  async collectPrices(): Promise<Map<string, PriceData[]>> {
    const prices = new Map<string, PriceData[]>();
    
    // Collect from all adapters in parallel
    const results = await Promise.allSettled(
      Array.from(this.adapters.entries()).map(async ([name, adapter]) => {
        try {
          const adapterPrices = await adapter.getPrices();
          return { name, prices: adapterPrices };
        } catch (error) {
          console.error(`Error collecting prices from ${name}:`, error);
          return { name, prices: [] };
        }
      })
    );
    
    // Aggregate by pair
    for (const result of results) {
      if (result.status === 'fulfilled') {
        const { prices: adapterPrices } = result.value;
        
        for (const price of adapterPrices) {
          const key = `${price.baseMint}-${price.quoteMint}`;
          
          if (!prices.has(key)) {
            prices.set(key, []);
          }
          prices.get(key)!.push(price);
        }
      }
    }
    
    // Update cache
    this.priceCache = prices;
    
    return prices;
  }
  
  getBestPrice(baseMint: string, quoteMint: string, side: 'buy' | 'sell'): PriceData | null {
    const key = `${baseMint}-${quoteMint}`;
    const prices = this.priceCache.get(key) || [];
    
    if (prices.length === 0) return null;
    
    // Filter stale prices
    const now = Date.now();
    const fresh = prices.filter(p => now - p.timestamp < this.cacheTimeout);
    
    if (fresh.length === 0) return null;
    
    // Sort by best price
    if (side === 'buy') {
      return fresh.sort((a, b) => a.askPrice - b.askPrice)[0];
    } else {
      return fresh.sort((a, b) => b.bidPrice - a.bidPrice)[0];
    }
  }
}
```

### 3. Trade Executor

```typescript
// src/execution/executor.ts
import { Connection, Keypair, Transaction, VersionedTransaction } from '@solana/web3.js';
import { TransactionBuilder } from './transaction-builder';
import { Simulator } from './simulation';
import { PriorityFeeManager } from './priority-fee-manager';

export class TradeExecutor {
  private connection: Connection;
  private wallet: Keypair;
  private txBuilder: TransactionBuilder;
  private simulator: Simulator;
  private feeManager: PriorityFeeManager;
  
  constructor(config: Config, connection: Connection, wallet: Keypair) {
    this.connection = connection;
    this.wallet = wallet;
    this.txBuilder = new TransactionBuilder(connection, wallet);
    this.simulator = new Simulator(connection);
    this.feeManager = new PriorityFeeManager(connection);
  }
  
  async execute(opportunity: Opportunity): Promise<ExecutionResult> {
    try {
      // Build transactions for all three legs
      const transactions = await this.txBuilder.buildTrianglePath(opportunity);
      
      // Simulate first to check if it will succeed
      const simResult = await this.simulator.simulateAll(transactions);
      
      if (!simResult.success) {
        return {
          success: false,
          error: `Simulation failed: ${simResult.error}`
        };
      }
      
      // Get optimal priority fee
      const priorityFee = await this.feeManager.getOptimalFee();
      
      // Add priority fee to transactions
      for (const tx of transactions) {
        await this.feeManager.addPriorityFee(tx, priorityFee);
      }
      
      // Execute transactions sequentially
      const signatures: string[] = [];
      let actualProfit = 0;
      
      for (let i = 0; i < transactions.length; i++) {
        const tx = transactions[i];
        
        // Sign transaction
        tx.sign([this.wallet]);
        
        // Send and confirm
        const signature = await this.connection.sendRawTransaction(
          tx.serialize(),
          {
            skipPreflight: false,
            maxRetries: 3
          }
        );
        
        signatures.push(signature);
        
        // Wait for confirmation
        const confirmation = await this.connection.confirmTransaction(
          signature,
          'confirmed'
        );
        
        if (confirmation.value.err) {
          return {
            success: false,
            error: `Transaction ${i + 1} failed: ${confirmation.value.err}`,
            signatures
          };
        }
        
        // Small delay between legs
        await this.sleep(500);
      }
      
      // Calculate actual profit
      actualProfit = await this.calculateActualProfit(opportunity, signatures);
      
      return {
        success: true,
        signatures,
        actualProfit
      };
      
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }
  
  private async calculateActualProfit(
    opportunity: Opportunity,
    signatures: string[]
  ): Promise<number> {
    // Fetch actual transaction results
    const txs = await Promise.all(
      signatures.map(sig => this.connection.getTransaction(sig, {
        maxSupportedTransactionVersion: 0
      }))
    );
    
    // Parse token balances from transactions
    // ... implementation details
    
    return 0; // Placeholder
  }
  
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
```

### 4. Transaction Builder

```typescript
// src/execution/transaction-builder.ts
import { 
  Connection, 
  Keypair, 
  Transaction,
  SystemProgram,
  PublicKey 
} from '@solana/web3.js';
import { TOKEN_PROGRAM_ID, createTransferInstruction } from '@solana/spl-token';

export class TransactionBuilder {
  private connection: Connection;
  private wallet: Keypair;
  
  constructor(connection: Connection, wallet: Keypair) {
    this.connection = connection;
    this.wallet = wallet;
  }
  
  async buildTrianglePath(opportunity: Opportunity): Promise<Transaction[]> {
    const transactions: Transaction[] = [];
    
    // Leg 1: USDC → SOL
    const tx1 = await this.buildSwapTransaction(
      opportunity.leg1.from,
      opportunity.leg1.to,
      opportunity.amount,
      opportunity.leg1.dex
    );
    transactions.push(tx1);
    
    // Leg 2: SOL → MEME
    const amount2 = this.calculateOutputAmount(opportunity, 1);
    const tx2 = await this.buildSwapTransaction(
      opportunity.leg2.from,
      opportunity.leg2.to,
      amount2,
      opportunity.leg2.dex
    );
    transactions.push(tx2);
    
    // Leg 3: MEME → USDC
    const amount3 = this.calculateOutputAmount(opportunity, 2);
    const tx3 = await this.buildSwapTransaction(
      opportunity.leg3.from,
      opportunity.leg3.to,
      amount3,
      opportunity.leg3.dex
    );
    transactions.push(tx3);
    
    return transactions;
  }
  
  private async buildSwapTransaction(
    inputMint: string,
    outputMint: string,
    amount: number,
    dex: string
  ): Promise<Transaction> {
    // Get DEX-specific swap instruction
    switch (dex) {
      case 'raydium':
        return this.buildRaydiumSwap(inputMint, outputMint, amount);
      case 'jupiter':
        return this.buildJupiterSwap(inputMint, outputMint, amount);
      case 'pumpfun':
        return this.buildPumpfunSwap(inputMint, outputMint, amount);
      default:
        throw new Error(`Unsupported DEX: ${dex}`);
    }
  }
  
  private async buildRaydiumSwap(
    inputMint: string,
    outputMint: string,
    amount: number
  ): Promise<Transaction> {
    // Use Raydium SDK to build swap instruction
    // ... implementation using @raydium-io/raydium-sdk-v2
    
    const transaction = new Transaction();
    // Add swap instruction
    return transaction;
  }
  
  private async buildJupiterSwap(
    inputMint: string,
    outputMint: string,
    amount: number
  ): Promise<Transaction> {
    // Use Jupiter API to get swap transaction
    const { createJupiterApiClient } = await import('@jup-ag/api');
    const jupiterApi = createJupiterApiClient();
    
    // Get quote
    const quote = await jupiterApi.quoteGet({
      inputMint,
      outputMint,
      amount: amount.toString(),
      slippageBps: 50
    });
    
    // Get swap transaction
    const swapResult = await jupiterApi.swapPost({
      swapRequest: {
        quoteResponse: quote,
        userPublicKey: this.wallet.publicKey.toBase58(),
        prioritizationFeeLamports: 'auto'
      }
    });
    
    // Deserialize transaction
    const transaction = Transaction.from(
      Buffer.from(swapResult.swapTransaction, 'base64')
    );
    
    return transaction;
  }
  
  private calculateOutputAmount(opportunity: Opportunity, legNumber: number): number {
    // Calculate expected output from previous leg
    // ... implementation
    return 0;
  }
}
```

## Configuration Management

```typescript
// src/core/config.ts
import * as dotenv from 'dotenv';
import * as config from 'config';

dotenv.config();

export interface Config {
  // RPC
  rpcUrl: string;
  rpcBackups: string[];
  
  // Wallet
  privateKey: string;
  
  // Trading parameters
  minProfitPercent: number;
  maxSlippagePercent: number;
  maxPositionSize: number;
  
  // DEX configuration
  dexes: {
    raydium: { enabled: boolean; apiKey?: string };
    jupiter: { enabled: boolean };
    pumpfun: { enabled: boolean; apiKey?: string };
    meteora: { enabled: boolean };
    orca: { enabled: boolean };
  };
  
  // Risk management
  circuitBreakerConfig: {
    maxConsecutiveLosses: number;
    maxDailyLoss: number;
    pauseDurationMinutes: number;
  };
  
  // Monitoring
  telegram: {
    enabled: boolean;
    botToken?: string;
    chatId?: string;
  };
  
  // Database
  database: {
    host: string;
    port: number;
    database: string;
    username: string;
    password: string;
  };
}

export function loadConfig(): Config {
  return {
    rpcUrl: process.env.RPC_URL || config.get('rpc.url'),
    rpcBackups: config.get('rpc.backups') || [],
    
    privateKey: process.env.PRIVATE_KEY!,
    
    minProfitPercent: config.get('trading.minProfitPercent'),
    maxSlippagePercent: config.get('trading.maxSlippagePercent'),
    maxPositionSize: config.get('trading.maxPositionSize'),
    
    dexes: config.get('dexes'),
    circuitBreakerConfig: config.get('risk.circuitBreaker'),
    telegram: config.get('monitoring.telegram'),
    database: config.get('database')
  };
}
```

### config/default.json
```json
{
  "rpc": {
    "url": "https://api.mainnet-beta.solana.com",
    "backups": [
      "https://solana-api.projectserum.com"
    ]
  },
  "trading": {
    "minProfitPercent": 0.5,
    "maxSlippagePercent": 1.0,
    "maxPositionSize": 1000
  },
  "dexes": {
    "raydium": { "enabled": true },
    "jupiter": { "enabled": true },
    "pumpfun": { "enabled": true },
    "meteora": { "enabled": false },
    "orca": { "enabled": false }
  },
  "risk": {
    "circuitBreaker": {
      "maxConsecutiveLosses": 3,
      "maxDailyLoss": 100,
      "pauseDurationMinutes": 60
    }
  },
  "monitoring": {
    "telegram": {
      "enabled": false
    }
  }
}
```

## Running the Bot

### Development
```bash
# Install dependencies
npm install

# Set up environment
cp .env.example .env
# Edit .env with your credentials

# Run database migrations
npm run setup-db

# Start in development mode
npm run dev
```

### Production
```bash
# Build
npm run build

# Start
npm start

# Or with PM2
pm2 start dist/index.js --name "arb-bot"
```

### Docker
```bash
# Build image
docker build -t solana-arb-bot .

# Run with docker-compose
docker-compose up -d
```

## Performance Optimization Tips

1. **Use multiple RPC endpoints** with automatic failover
2. **Cache frequently accessed data** (token metadata, pool info)
3. **Batch read operations** when possible
4. **Use WebSockets** for real-time price updates instead of polling
5. **Pre-compute** common triangle paths
6. **Optimize transaction size** - minimize compute units
7. **Use priority fees strategically** - higher fees during congestion
8. **Consider Jito bundles** for MEV protection on larger trades

---

**Next Document**: [05-testing-monitoring.md](./05-testing-monitoring.md)

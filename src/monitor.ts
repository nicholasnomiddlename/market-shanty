import dotenv from 'dotenv';
import { PumpFunMonitor } from './monitors/pumpfun.js';
import { RaydiumMonitor } from './monitors/raydium.js';
import { JupiterMonitor } from './monitors/jupiter.js';
import { logger } from './utils/logger.js';
import type { PumpFunTokenEvent, PriceDislocation } from './types/index.js';

dotenv.config();

class ArbitrageMonitor {
  private pumpFun: PumpFunMonitor;
  private raydium: RaydiumMonitor;
  private jupiter: JupiterMonitor;

  private dislocations: PriceDislocation[] = [];
  private graduatedTokens: Map<string, { timestamp: number; raydiumPool?: string }> = new Map();

  private readonly MIN_DISLOCATION_PERCENT: number;
  private readonly SOL_MINT = 'So11111111111111111111111111111111111111112';

  constructor() {
    const rpcUrl = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
    this.MIN_DISLOCATION_PERCENT = parseFloat(process.env.MIN_DISLOCATION_PERCENT || '1.0');

    logger.info({
      rpcUrl,
      minDislocation: this.MIN_DISLOCATION_PERCENT
    }, 'Initializing Arbitrage Monitor');

    this.pumpFun = new PumpFunMonitor();
    this.raydium = new RaydiumMonitor(rpcUrl);
    this.jupiter = new JupiterMonitor();

    this.setupEventHandlers();
  }

  private setupEventHandlers(): void {
    // Handle new token launches on Pump.fun
    this.pumpFun.on('newToken', (event) => {
      this.handleNewToken(event);
    });

    // Handle graduations to Raydium
    this.pumpFun.on('graduation', (event) => {
      this.handleGraduation(event);
    });

    // Handle new Raydium pools
    this.raydium.on('newPool', (poolInfo) => {
      logger.info({ pool: poolInfo.poolAddress }, 'New Raydium pool created');
    });

    // Handle price updates
    this.raydium.on('priceUpdate', (poolInfo) => {
      logger.debug({ pool: poolInfo.poolAddress, price: poolInfo.price }, 'Pool price updated');
    });
  }

  private handleNewToken(event: PumpFunTokenEvent): void {
    logger.info({
      mint: event.mint,
      name: event.name,
      symbol: event.symbol,
      marketCap: event.marketCapSol
    }, '🚀 NEW TOKEN LAUNCHED');

    // For initial monitoring, just log the event
    // In Phase 2, we'll add filtering and evaluation logic
  }

  private async handleGraduation(event: PumpFunTokenEvent): Promise<void> {
    logger.info({
      mint: event.mint,
      raydiumPool: event.raydiumPoolAddress,
      name: event.name,
      symbol: event.symbol
    }, '🎓 TOKEN GRADUATED TO RAYDIUM');

    // Record graduation time
    this.graduatedTokens.set(event.mint, {
      timestamp: Date.now(),
      raydiumPool: event.raydiumPoolAddress
    });

    // This is the critical moment - start monitoring for dislocations
    if (event.raydiumPoolAddress) {
      await this.monitorGraduatedToken(event);
    }
  }

  private async monitorGraduatedToken(event: PumpFunTokenEvent): Promise<void> {
    const graduationTime = Date.now();
    const monitorDurationMs = 5 * 60 * 1000; // Monitor for 5 minutes

    logger.info({
      mint: event.mint,
      duration: '5 minutes'
    }, '📊 Starting dislocation monitoring');

    // Subscribe to trades on this token via Pump.fun
    this.pumpFun.subscribeToToken(event.mint);

    // Watch the Raydium pool
    if (event.raydiumPoolAddress) {
      await this.raydium.watchPool(event.raydiumPoolAddress);
    }

    // Check for price dislocations every 5 seconds
    const checkInterval = setInterval(async () => {
      const elapsed = Date.now() - graduationTime;

      if (elapsed > monitorDurationMs) {
        clearInterval(checkInterval);
        logger.info({ mint: event.mint }, 'Monitoring window closed');
        return;
      }

      await this.checkDislocation(event);
    }, 5000);
  }

  private async checkDislocation(event: PumpFunTokenEvent): Promise<void> {
    try {
      // Get Jupiter price (aggregated across DEXs)
      const jupiterData = await this.jupiter.compareVenues(event.mint);

      if (!jupiterData.jupiterPrice) {
        // Jupiter might not have indexed the token yet, or API might be unavailable
        // This is normal for very new tokens
        logger.debug({
          mint: event.mint,
          symbol: event.symbol
        }, 'Jupiter price not available (token may be too new or API unavailable)');
        return;
      }

      // For now, we'll compare Jupiter price with itself as a baseline
      // In production, you'd fetch Pump.fun bonding curve price separately
      const venue1Price = jupiterData.jupiterPrice;
      const venue2Price = jupiterData.jupiterPrice; // Placeholder

      const dislocation = Math.abs(venue1Price - venue2Price) / venue1Price * 100;

      if (dislocation >= this.MIN_DISLOCATION_PERCENT) {
        const dislocationData: PriceDislocation = {
          token: event.mint,
          tokenSymbol: event.symbol,
          tokenName: event.name,
          venue1: 'Jupiter',
          venue1Price,
          venue2: jupiterData.route || 'Unknown',
          venue2Price,
          dislocationPercent: dislocation,
          timestamp: Date.now(),
          poolAddress: event.raydiumPoolAddress
        };

        this.dislocations.push(dislocationData);

        logger.warn({
          token: event.symbol || event.mint,
          dislocation: `${dislocation.toFixed(2)}%`,
          venue1: dislocationData.venue1,
          price1: venue1Price,
          venue2: dislocationData.venue2,
          price2: venue2Price
        }, '💰 PRICE DISLOCATION DETECTED');
      }

    } catch (error) {
      logger.error({ error, mint: event.mint }, 'Error checking dislocation');
    }
  }

  public async start(): Promise<void> {
    logger.info('🚀 Starting Arbitrage Monitor...');

    // Connect to Pump.fun
    await this.pumpFun.connect();

    // Start monitoring Raydium for new pools
    await this.raydium.monitorNewPools();

    logger.info('✅ All monitors active. Waiting for opportunities...');

    // Log summary every 5 minutes
    setInterval(() => {
      this.logSummary();
    }, 5 * 60 * 1000);
  }

  private logSummary(): void {
    const now = Date.now();
    const recentDislocations = this.dislocations.filter(
      d => now - d.timestamp < 60 * 60 * 1000 // Last hour
    );

    logger.info({
      totalGraduations: this.graduatedTokens.size,
      dislocationsLastHour: recentDislocations.length,
      totalDislocations: this.dislocations.length
    }, '📈 MONITORING SUMMARY');

    if (recentDislocations.length > 0) {
      const avgDislocation = recentDislocations.reduce((sum, d) => sum + d.dislocationPercent, 0) / recentDislocations.length;
      const maxDislocation = Math.max(...recentDislocations.map(d => d.dislocationPercent));

      logger.info({
        avgDislocation: `${avgDislocation.toFixed(2)}%`,
        maxDislocation: `${maxDislocation.toFixed(2)}%`,
        count: recentDislocations.length
      }, '💎 Dislocation stats (last hour)');
    }
  }

  public getDislocations(): PriceDislocation[] {
    return this.dislocations;
  }

  public async stop(): Promise<void> {
    logger.info('Stopping monitors...');
    this.pumpFun.disconnect();
  }
}

// Start the monitor
const monitor = new ArbitrageMonitor();

monitor.start().catch((error) => {
  logger.error({ error }, 'Fatal error starting monitor');
  process.exit(1);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  logger.info('Received SIGINT, shutting down gracefully...');
  await monitor.stop();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  logger.info('Received SIGTERM, shutting down gracefully...');
  await monitor.stop();
  process.exit(0);
});

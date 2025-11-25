import dotenv from 'dotenv';
import { logger } from '../utils/logger.js';
import { KrakenAdapter } from './cex/kraken.js';
import { MEXCAdapter } from './cex/mexc.js';
import { GateIOAdapter } from './cex/gateio.js';
import { HTXAdapter } from './cex/htx.js';
import type { VenuePrice, CrossVenueDislocation } from '../types/cex.js';

dotenv.config();

export class CrossVenueMonitor {
  private kraken: KrakenAdapter;
  private mexc: MEXCAdapter;
  private gateio: GateIOAdapter;
  private htx: HTXAdapter;

  private readonly assets = ['SOL', 'PAXG'];
  private readonly tier2Venues: string[];

  private readonly MIN_SPREAD_PERCENT: number;
  private readonly POLLING_INTERVAL_MS: number;

  private dislocations: CrossVenueDislocation[] = [];
  private pollingTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.MIN_SPREAD_PERCENT = parseFloat(process.env.MIN_CEX_SPREAD_PERCENT || '1.5');
    this.POLLING_INTERVAL_MS = parseInt(process.env.CEX_POLL_INTERVAL_MS || '5000');

    logger.info({
      assets: this.assets,
      minSpread: this.MIN_SPREAD_PERCENT,
      pollInterval: this.POLLING_INTERVAL_MS
    }, 'Initializing Cross-Venue Monitor');

    this.kraken = new KrakenAdapter();
    this.mexc = new MEXCAdapter();
    this.gateio = new GateIOAdapter();
    this.htx = new HTXAdapter();

    this.tier2Venues = ['MEXC', 'Gate.io', 'HTX'];
  }

  public async start(): Promise<void> {
    logger.info('🌐 Starting Cross-Venue Price Monitor...');

    // Initial check
    await this.checkAllVenues();

    // Set up polling
    this.pollingTimer = setInterval(async () => {
      await this.checkAllVenues();
    }, this.POLLING_INTERVAL_MS);

    logger.info('✅ Cross-venue monitoring active');

    // Summary every 5 minutes
    setInterval(() => {
      this.logSummary();
    }, 5 * 60 * 1000);
  }

  private async checkAllVenues(): Promise<void> {
    for (const asset of this.assets) {
      await this.checkAsset(asset);
    }
  }

  private async checkAsset(asset: string): Promise<void> {
    try {
      // Get tier-1 price (Kraken as baseline)
      const krakenPrice = await this.kraken.getVenuePrice(asset, 'USD');

      if (!krakenPrice) {
        logger.debug({ asset }, 'Kraken price not available');
        return;
      }

      // Get tier-2 prices in parallel
      // HTX doesn't list PAXG, so skip it for that asset
      const tier2PricePromises = [
        this.mexc.getVenuePrice(asset, 'USDT'),
        this.gateio.getVenuePrice(asset, 'USDT')
      ];

      if (asset !== 'PAXG') {
        tier2PricePromises.push(this.htx.getVenuePrice(asset, 'USDT'));
      }

      const tier2Prices = await Promise.all(tier2PricePromises);

      // Compare each tier-2 with tier-1
      for (const tier2Price of tier2Prices) {
        if (!tier2Price) continue;

        const dislocation = this.calculateDislocation(krakenPrice, tier2Price);

        if (dislocation && dislocation.spreadPercent >= this.MIN_SPREAD_PERCENT) {
          this.dislocations.push(dislocation);
          this.logDislocation(dislocation);
        }
      }

    } catch (error) {
      const err = error as Error;
      logger.error({ error: err.message, asset }, 'Error checking asset prices');
    }
  }

  private calculateDislocation(
    tier1: VenuePrice,
    tier2: VenuePrice
  ): CrossVenueDislocation | null {
    try {
      // Normalize USD vs USDT (assume 1:1 for now, could add USDT premium adjustment)
      const tier1Mid = (tier1.bid + tier1.ask) / 2;
      const tier2Mid = (tier2.bid + tier2.ask) / 2;

      const spreadPercent = Math.abs(tier1Mid - tier2Mid) / tier1Mid * 100;

      // Determine arbitrage direction
      // If tier2 is cheaper, we buy on tier2, sell on tier1
      const tier2IsCheaper = tier2.ask < tier1.bid;
      const tier2IsExpensive = tier2.bid > tier1.ask;

      if (!tier2IsCheaper && !tier2IsExpensive) {
        // No arbitrage opportunity (spreads overlap)
        return null;
      }

      const buyVenue = tier2IsCheaper ? tier2.venue : tier1.venue;
      const buyPrice = tier2IsCheaper ? tier2.ask : tier1.ask;
      const sellVenue = tier2IsCheaper ? tier1.venue : tier2.venue;
      const sellPrice = tier2IsCheaper ? tier1.bid : tier2.bid;

      // Calculate profit for a $200 trade
      const tradeSize = 200;
      const buyQuantity = tradeSize / buyPrice;
      const sellProceeds = buyQuantity * sellPrice;
      const grossProfit = sellProceeds - tradeSize;

      // Estimate fees (0.2% maker on tier-1, 0.1% taker on tier-2 typical)
      const estimatedFees = tradeSize * 0.003; // 0.3% total
      const netProfit = grossProfit - estimatedFees;
      const netProfitPercent = (netProfit / tradeSize) * 100;

      return {
        asset: tier1.asset,
        tier1Venue: tier1.venue,
        tier1Price: tier1Mid,
        tier1Bid: tier1.bid,
        tier1Ask: tier1.ask,
        tier2Venue: tier2.venue,
        tier2Price: tier2Mid,
        tier2Bid: tier2.bid,
        tier2Ask: tier2.ask,
        spreadPercent,
        direction: tier2IsCheaper ? 'tier2_cheap' : 'tier2_expensive',
        arbitrageOpportunity: {
          buyVenue,
          buyPrice,
          sellVenue,
          sellPrice,
          estimatedProfitPercent: netProfitPercent,
          estimatedProfitUSD: netProfit
        },
        timestamp: Date.now()
      };

    } catch (error) {
      logger.error({ error }, 'Error calculating dislocation');
      return null;
    }
  }

  private logDislocation(d: CrossVenueDislocation): void {
    const profitColor = d.arbitrageOpportunity.estimatedProfitUSD > 0 ? '💰' : '⚠️';

    logger.warn({
      asset: d.asset,
      spread: `${d.spreadPercent.toFixed(2)}%`,
      direction: d.direction,
      tier1: `${d.tier1Venue}: $${d.tier1Price.toFixed(2)}`,
      tier2: `${d.tier2Venue}: $${d.tier2Price.toFixed(2)}`,
      arbitrage: {
        buy: `${d.arbitrageOpportunity.buyVenue} @ $${d.arbitrageOpportunity.buyPrice.toFixed(2)}`,
        sell: `${d.arbitrageOpportunity.sellVenue} @ $${d.arbitrageOpportunity.sellPrice.toFixed(2)}`,
        profit: `$${d.arbitrageOpportunity.estimatedProfitUSD.toFixed(2)} (${d.arbitrageOpportunity.estimatedProfitPercent.toFixed(2)}%)`
      }
    }, `${profitColor} CROSS-VENUE DISLOCATION DETECTED`);
  }

  private logSummary(): void {
    const now = Date.now();
    const lastHour = this.dislocations.filter(
      d => now - d.timestamp < 60 * 60 * 1000
    );

    logger.info({
      totalDislocations: this.dislocations.length,
      lastHour: lastHour.length,
      byAsset: this.getDislocationsBy(lastHour, 'asset'),
      byTier2: this.getDislocationsBy(lastHour, 'tier2Venue')
    }, '📈 CROSS-VENUE SUMMARY');

    if (lastHour.length > 0) {
      const avgSpread = lastHour.reduce((sum, d) => sum + d.spreadPercent, 0) / lastHour.length;
      const avgProfit = lastHour.reduce((sum, d) => sum + d.arbitrageOpportunity.estimatedProfitUSD, 0) / lastHour.length;
      const maxSpread = Math.max(...lastHour.map(d => d.spreadPercent));

      logger.info({
        avgSpread: `${avgSpread.toFixed(2)}%`,
        maxSpread: `${maxSpread.toFixed(2)}%`,
        avgProfit: `$${avgProfit.toFixed(2)}`,
        profitable: lastHour.filter(d => d.arbitrageOpportunity.estimatedProfitUSD > 0).length
      }, '💎 Dislocation stats (last hour)');
    }
  }

  private getDislocationsBy(dislocations: CrossVenueDislocation[], key: 'asset' | 'tier2Venue'): Record<string, number> {
    const result: Record<string, number> = {};
    for (const d of dislocations) {
      const value = d[key];
      result[value] = (result[value] || 0) + 1;
    }
    return result;
  }

  public getDislocations(): CrossVenueDislocation[] {
    return this.dislocations;
  }

  public stop(): void {
    if (this.pollingTimer) {
      clearInterval(this.pollingTimer);
      this.pollingTimer = null;
    }
    logger.info('Cross-venue monitor stopped');
  }
}

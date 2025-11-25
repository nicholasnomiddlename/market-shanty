import { logger } from '../../utils/logger.js';
import type { CEXAdapter, TickerPrice, OrderBook, VenuePrice, OrderBookLevel } from '../../types/cex.js';

export class HTXAdapter implements CEXAdapter {
  public readonly name = 'HTX';
  private readonly API_BASE = 'https://api.huobi.pro';

  // HTX symbol format: solusdt, paxgusdt (lowercase)
  private readonly symbolMap: Record<string, string> = {
    'SOL/USDT': 'solusdt',
    'PAXG/USDT': 'paxgusdt',
    'BTC/USDT': 'btcusdt',
    'ETH/USDT': 'ethusdt',
    'TRX/USDT': 'trxusdt',
    'XRP/USDT': 'xrpusdt'
  };

  constructor() {
    logger.info({ venue: this.name }, 'HTX adapter initialized');
  }

  public async getTicker(symbol: string): Promise<TickerPrice | null> {
    try {
      const htxSymbol = this.symbolMap[symbol] || symbol.replace('/', '').toLowerCase();
      const url = `${this.API_BASE}/market/detail/merged?symbol=${htxSymbol}`;

      const response = await fetch(url);

      if (!response.ok) {
        logger.warn({ status: response.status, symbol }, 'HTX ticker request failed');
        return null;
      }

      const data = await response.json() as any;

      if (data.status !== 'ok' || !data.tick) {
        logger.warn({ symbol, error: data.status }, 'Invalid HTX ticker response');
        return null;
      }

      const tick = data.tick;

      // HTX ticker format
      const price = parseFloat(tick.close);
      const bid = parseFloat(tick.bid?.[0] || tick.close);
      const ask = parseFloat(tick.ask?.[0] || tick.close);
      const volume24h = parseFloat(tick.vol) * price; // Convert to quote currency

      return {
        symbol,
        price,
        bid,
        ask,
        volume24h,
        timestamp: Date.now()
      };

    } catch (error) {
      const err = error as Error;
      logger.error({ error: err.message, symbol }, 'Error fetching HTX ticker');
      return null;
    }
  }

  public async getOrderBook(symbol: string, depth: number = 10): Promise<OrderBook | null> {
    try {
      const htxSymbol = this.symbolMap[symbol] || symbol.replace('/', '').toLowerCase();
      // HTX depth types: step0 (highest precision), step1, step2...
      const url = `${this.API_BASE}/market/depth?symbol=${htxSymbol}&type=step0&depth=${depth}`;

      const response = await fetch(url);

      if (!response.ok) {
        logger.warn({ status: response.status, symbol }, 'HTX depth request failed');
        return null;
      }

      const data = await response.json() as any;

      if (data.status !== 'ok' || !data.tick) {
        logger.warn({ symbol }, 'Invalid HTX depth response');
        return null;
      }

      const tick = data.tick;

      // HTX format: [[price, quantity], ...]
      const bids: OrderBookLevel[] = (tick.bids || []).slice(0, depth).map((bid: number[]) => ({
        price: bid[0],
        quantity: bid[1]
      }));

      const asks: OrderBookLevel[] = (tick.asks || []).slice(0, depth).map((ask: number[]) => ({
        price: ask[0],
        quantity: ask[1]
      }));

      return {
        bids,
        asks,
        timestamp: tick.ts || Date.now()
      };

    } catch (error) {
      const err = error as Error;
      logger.error({ error: err.message, symbol }, 'Error fetching HTX order book');
      return null;
    }
  }

  public async getVenuePrice(asset: string, quote: string = 'USDT'): Promise<VenuePrice | null> {
    try {
      const symbol = `${asset}/${quote}`;

      const [ticker, orderBook] = await Promise.all([
        this.getTicker(symbol),
        this.getOrderBook(symbol, 20)
      ]);

      if (!ticker || !orderBook) {
        return null;
      }

      // Calculate liquidity depth up to $5000
      const bidDepth = this.calculateDepth(orderBook.bids, 5000);
      const askDepth = this.calculateDepth(orderBook.asks, 5000);

      const spread = ((ticker.ask - ticker.bid) / ticker.price) * 100;

      return {
        venue: this.name,
        asset,
        quoteCurrency: quote,
        price: ticker.price,
        bid: ticker.bid,
        ask: ticker.ask,
        spread,
        liquidity: {
          bidDepth,
          askDepth
        },
        timestamp: Date.now()
      };

    } catch (error) {
      const err = error as Error;
      logger.error({ error: err.message, asset, quote }, 'Error getting HTX venue price');
      return null;
    }
  }

  private calculateDepth(levels: OrderBookLevel[], maxUSD: number): number {
    let totalUSD = 0;

    for (const level of levels) {
      const usdValue = level.price * level.quantity;
      if (totalUSD + usdValue > maxUSD) {
        totalUSD += (maxUSD - totalUSD);
        break;
      }
      totalUSD += usdValue;
    }

    return totalUSD;
  }
}

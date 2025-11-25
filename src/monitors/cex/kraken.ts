import { logger } from '../../utils/logger.js';
import type { CEXAdapter, TickerPrice, OrderBook, VenuePrice, OrderBookLevel } from '../../types/cex.js';

export class KrakenAdapter implements CEXAdapter {
  public readonly name = 'Kraken';
  private readonly API_BASE = 'https://api.kraken.com/0/public';

  // Kraken symbol mappings
  private readonly symbolMap: Record<string, string> = {
    'SOL/USD': 'SOLUSD',
    'PAXG/USD': 'PAXGUSD',
    'BTC/USD': 'XBTUSD',
    'ETH/USD': 'ETHUSD'
  };

  constructor() {
    logger.info({ venue: this.name }, 'Kraken adapter initialized');
  }

  public async getTicker(symbol: string): Promise<TickerPrice | null> {
    try {
      const krakenSymbol = this.symbolMap[symbol] || symbol;
      const url = `${this.API_BASE}/Ticker?pair=${krakenSymbol}`;

      const response = await fetch(url);

      if (!response.ok) {
        logger.warn({ status: response.status, symbol }, 'Kraken ticker request failed');
        return null;
      }

      const data = await response.json() as any;

      if (data.error && data.error.length > 0) {
        logger.warn({ error: data.error, symbol }, 'Kraken API returned error');
        return null;
      }

      // Kraken returns data with the pair name as key
      const pairData = data.result[krakenSymbol] || data.result[Object.keys(data.result)[0]];

      if (!pairData) {
        logger.warn({ symbol, data }, 'No pair data in Kraken response');
        return null;
      }

      // Kraken ticker format: [last, volume, ...]
      // a = ask [price, whole lot volume, lot volume]
      // b = bid [price, whole lot volume, lot volume]
      // c = last trade [price, lot volume]
      // v = volume [today, last 24 hours]

      const price = parseFloat(pairData.c[0]);
      const bid = parseFloat(pairData.b[0]);
      const ask = parseFloat(pairData.a[0]);
      const volume24h = parseFloat(pairData.v[1]);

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
      logger.error({ error: err.message, symbol }, 'Error fetching Kraken ticker');
      return null;
    }
  }

  public async getOrderBook(symbol: string, depth: number = 10): Promise<OrderBook | null> {
    try {
      const krakenSymbol = this.symbolMap[symbol] || symbol;
      const url = `${this.API_BASE}/Depth?pair=${krakenSymbol}&count=${depth}`;

      const response = await fetch(url);

      if (!response.ok) {
        logger.warn({ status: response.status, symbol }, 'Kraken depth request failed');
        return null;
      }

      const data = await response.json() as any;

      if (data.error && data.error.length > 0) {
        logger.warn({ error: data.error, symbol }, 'Kraken depth API returned error');
        return null;
      }

      const pairData = data.result[krakenSymbol] || data.result[Object.keys(data.result)[0]];

      if (!pairData) {
        logger.warn({ symbol }, 'No depth data in Kraken response');
        return null;
      }

      // Kraken format: [[price, volume, timestamp], ...]
      const bids: OrderBookLevel[] = pairData.bids.map((bid: any[]) => ({
        price: parseFloat(bid[0]),
        quantity: parseFloat(bid[1])
      }));

      const asks: OrderBookLevel[] = pairData.asks.map((ask: any[]) => ({
        price: parseFloat(ask[0]),
        quantity: parseFloat(ask[1])
      }));

      return {
        bids,
        asks,
        timestamp: Date.now()
      };

    } catch (error) {
      const err = error as Error;
      logger.error({ error: err.message, symbol }, 'Error fetching Kraken order book');
      return null;
    }
  }

  public async getVenuePrice(asset: string, quote: string = 'USD'): Promise<VenuePrice | null> {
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
      logger.error({ error: err.message, asset, quote }, 'Error getting Kraken venue price');
      return null;
    }
  }

  private calculateDepth(levels: OrderBookLevel[], maxUSD: number): number {
    let totalUSD = 0;
    let totalQuantity = 0;

    for (const level of levels) {
      const usdValue = level.price * level.quantity;
      if (totalUSD + usdValue > maxUSD) {
        // Partial fill of this level
        const remainingUSD = maxUSD - totalUSD;
        totalQuantity += remainingUSD / level.price;
        break;
      }
      totalUSD += usdValue;
      totalQuantity += level.quantity;
    }

    return totalUSD;
  }
}

import { logger } from '../../utils/logger.js';
import type { CEXAdapter, TickerPrice, OrderBook, VenuePrice, OrderBookLevel } from '../../types/cex.js';

export class MEXCAdapter implements CEXAdapter {
  public readonly name = 'MEXC';
  private readonly API_BASE = 'https://api.mexc.com/api/v3';

  // MEXC symbol format: SOLUSDT, PAXGUSDT
  private readonly symbolMap: Record<string, string> = {
    'SOL/USDT': 'SOLUSDT',
    'PAXG/USDT': 'PAXGUSDT',
    'BTC/USDT': 'BTCUSDT',
    'ETH/USDT': 'ETHUSDT',
    'TRX/USDT': 'TRXUSDT',
    'XRP/USDT': 'XRPUSDT'
  };

  constructor() {
    logger.info({ venue: this.name }, 'MEXC adapter initialized');
  }

  public async getTicker(symbol: string): Promise<TickerPrice | null> {
    try {
      const mexcSymbol = this.symbolMap[symbol] || symbol.replace('/', '');
      const url = `${this.API_BASE}/ticker/24hr?symbol=${mexcSymbol}`;

      const response = await fetch(url);

      if (!response.ok) {
        logger.warn({ status: response.status, symbol }, 'MEXC ticker request failed');
        return null;
      }

      const data = await response.json() as any;

      if (!data || !data.lastPrice) {
        logger.warn({ symbol, data }, 'Invalid MEXC ticker response');
        return null;
      }

      // MEXC 24hr ticker format
      const price = parseFloat(data.lastPrice);
      const bid = parseFloat(data.bidPrice);
      const ask = parseFloat(data.askPrice);
      const volume24h = parseFloat(data.quoteVolume);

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
      logger.error({ error: err.message, symbol }, 'Error fetching MEXC ticker');
      return null;
    }
  }

  public async getOrderBook(symbol: string, depth: number = 10): Promise<OrderBook | null> {
    try {
      const mexcSymbol = this.symbolMap[symbol] || symbol.replace('/', '');
      const url = `${this.API_BASE}/depth?symbol=${mexcSymbol}&limit=${depth}`;

      const response = await fetch(url);

      if (!response.ok) {
        logger.warn({ status: response.status, symbol }, 'MEXC depth request failed');
        return null;
      }

      const data = await response.json() as any;

      if (!data || !data.bids || !data.asks) {
        logger.warn({ symbol }, 'Invalid MEXC depth response');
        return null;
      }

      // MEXC format: [[price, quantity], ...]
      const bids: OrderBookLevel[] = data.bids.map((bid: string[]) => ({
        price: parseFloat(bid[0]),
        quantity: parseFloat(bid[1])
      }));

      const asks: OrderBookLevel[] = data.asks.map((ask: string[]) => ({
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
      logger.error({ error: err.message, symbol }, 'Error fetching MEXC order book');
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
      logger.error({ error: err.message, asset, quote }, 'Error getting MEXC venue price');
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

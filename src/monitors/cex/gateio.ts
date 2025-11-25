import { logger } from '../../utils/logger.js';
import type { CEXAdapter, TickerPrice, OrderBook, VenuePrice, OrderBookLevel } from '../../types/cex.js';

export class GateIOAdapter implements CEXAdapter {
  public readonly name = 'Gate.io';
  private readonly API_BASE = 'https://api.gateio.ws/api/v4';

  // Gate.io symbol format: SOL_USDT, PAXG_USDT
  private readonly symbolMap: Record<string, string> = {
    'SOL/USDT': 'SOL_USDT',
    'PAXG/USDT': 'PAXG_USDT',
    'BTC/USDT': 'BTC_USDT',
    'ETH/USDT': 'ETH_USDT',
    'TRX/USDT': 'TRX_USDT',
    'XRP/USDT': 'XRP_USDT'
  };

  constructor() {
    logger.info({ venue: this.name }, 'Gate.io adapter initialized');
  }

  public async getTicker(symbol: string): Promise<TickerPrice | null> {
    try {
      const gateSymbol = this.symbolMap[symbol] || symbol.replace('/', '_');
      const url = `${this.API_BASE}/spot/tickers?currency_pair=${gateSymbol}`;

      const response = await fetch(url);

      if (!response.ok) {
        logger.warn({ status: response.status, symbol }, 'Gate.io ticker request failed');
        return null;
      }

      const data = await response.json() as any[];

      if (!data || data.length === 0) {
        logger.warn({ symbol }, 'No ticker data from Gate.io');
        return null;
      }

      const ticker = data[0];

      // Gate.io ticker format
      const price = parseFloat(ticker.last);
      const bid = parseFloat(ticker.highest_bid);
      const ask = parseFloat(ticker.lowest_ask);
      const volume24h = parseFloat(ticker.quote_volume);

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
      logger.error({ error: err.message, symbol }, 'Error fetching Gate.io ticker');
      return null;
    }
  }

  public async getOrderBook(symbol: string, depth: number = 10): Promise<OrderBook | null> {
    try {
      const gateSymbol = this.symbolMap[symbol] || symbol.replace('/', '_');
      const url = `${this.API_BASE}/spot/order_book?currency_pair=${gateSymbol}&limit=${depth}`;

      const response = await fetch(url);

      if (!response.ok) {
        logger.warn({ status: response.status, symbol }, 'Gate.io depth request failed');
        return null;
      }

      const data = await response.json() as any;

      if (!data || !data.bids || !data.asks) {
        logger.warn({ symbol }, 'Invalid Gate.io depth response');
        return null;
      }

      // Gate.io format: [["price", "quantity"], ...]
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
      logger.error({ error: err.message, symbol }, 'Error fetching Gate.io order book');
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
      logger.error({ error: err.message, asset, quote }, 'Error getting Gate.io venue price');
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

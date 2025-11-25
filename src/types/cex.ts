export interface OrderBookLevel {
  price: number;
  quantity: number;
}

export interface OrderBook {
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  timestamp: number;
}

export interface TickerPrice {
  symbol: string;
  price: number;
  bid: number;
  ask: number;
  volume24h?: number;
  timestamp: number;
}

export interface VenuePrice {
  venue: string;
  asset: string;
  quoteCurrency: string;
  price: number;
  bid: number;
  ask: number;
  spread: number;
  liquidity: {
    bidDepth: number;  // USD value of bids up to $5k
    askDepth: number;  // USD value of asks up to $5k
  };
  timestamp: number;
}

export interface CrossVenueDislocation {
  asset: string;
  tier1Venue: string;
  tier1Price: number;
  tier1Bid: number;
  tier1Ask: number;
  tier2Venue: string;
  tier2Price: number;
  tier2Bid: number;
  tier2Ask: number;
  spreadPercent: number;
  direction: 'tier2_cheap' | 'tier2_expensive';
  arbitrageOpportunity: {
    buyVenue: string;
    buyPrice: number;
    sellVenue: string;
    sellPrice: number;
    estimatedProfitPercent: number;
    estimatedProfitUSD: number;  // For $200 trade
  };
  timestamp: number;
}

export interface CEXAdapter {
  name: string;
  getTicker(symbol: string): Promise<TickerPrice | null>;
  getOrderBook(symbol: string, depth?: number): Promise<OrderBook | null>;
  getVenuePrice(asset: string, quote: string): Promise<VenuePrice | null>;
}

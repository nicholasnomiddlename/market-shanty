export interface PumpFunTokenEvent {
  txType: 'create' | 'buy' | 'sell' | 'graduate';
  signature: string;
  mint: string;
  traderPublicKey: string;
  name?: string;
  symbol?: string;
  uri?: string;
  initialBuy?: number;
  bondingCurveKey?: string;
  marketCapSol?: number;
  timestamp: number;
  raydiumPoolAddress?: string;
}

export interface RaydiumPoolInfo {
  poolAddress: string;
  baseMint: string;
  quoteMint: string;
  baseReserve: string;
  quoteReserve: string;
  price: number;
  volume24h?: number;
  feeTier: number;
  createdAt: string;
}

export interface PriceDislocation {
  token: string;
  tokenSymbol?: string;
  tokenName?: string;
  venue1: string;
  venue1Price: number;
  venue2: string;
  venue2Price: number;
  dislocationPercent: number;
  timestamp: number;
  poolAddress?: string;
  estimatedProfit?: number;
  liquidity?: {
    venue1: number;
    venue2: number;
  };
}

export interface MonitorConfig {
  minDislocationPercent: number;
  logLevel: string;
  solanaRpcUrl: string;
}

export interface ArbitrageOpportunity extends PriceDislocation {
  windowOpenSeconds: number;
  estimatedSlippage: number;
  estimatedExecutionTime: number;
  filters: {
    passed: boolean;
    reasons: string[];
  };
}

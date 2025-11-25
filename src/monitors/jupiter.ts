import { logger } from '../utils/logger.js';

export class JupiterMonitor {
  private readonly API_BASE = 'https://quote-api.jup.ag/v6';

  constructor() {
    logger.info('Jupiter monitor initialized');
  }

  public async getQuote(
    inputMint: string,
    outputMint: string,
    amount: number,
    slippageBps: number = 50
  ): Promise<{ price: number; route: any } | null> {
    try {
      const url = `${this.API_BASE}/quote?inputMint=${inputMint}&outputMint=${outputMint}&amount=${amount}&slippageBps=${slippageBps}`;

      logger.debug({ url }, 'Fetching Jupiter quote');

      const response = await fetch(url);

      if (!response.ok) {
        const errorText = await response.text();
        logger.warn({
          status: response.status,
          statusText: response.statusText,
          error: errorText,
          inputMint,
          outputMint
        }, 'Jupiter API request failed');
        return null;
      }

      const data = await response.json() as any;

      if (!data.outAmount || !data.inAmount) {
        logger.warn({ data }, 'Jupiter response missing price data');
        return null;
      }

      const price = parseFloat(data.outAmount) / parseFloat(data.inAmount);

      logger.debug({
        inputMint,
        outputMint,
        price,
        route: data.routePlan?.[0]?.swapInfo?.label
      }, 'Got Jupiter quote');

      return {
        price,
        route: data
      };
    } catch (error) {
      const err = error as Error;
      logger.error({
        error: err.message,
        stack: err.stack
      }, 'Error fetching Jupiter quote');
      return null;
    }
  }

  public async getTokenPrice(
    tokenMint: string,
    quoteMint: string = 'So11111111111111111111111111111111111111112', // SOL
    amountInLamports: number = 1_000_000_000 // 1 SOL
  ): Promise<number | null> {
    try {
      const quote = await this.getQuote(quoteMint, tokenMint, amountInLamports);
      return quote?.price || null;
    } catch (error) {
      logger.error({ error, tokenMint }, 'Error getting token price from Jupiter');
      return null;
    }
  }

  public async compareVenues(
    tokenMint: string,
    amount: number = 1_000_000_000
  ): Promise<{
    jupiterPrice: number | null;
    route: string | null;
  }> {
    const SOL_MINT = 'So11111111111111111111111111111111111111112';

    const quote = await this.getQuote(SOL_MINT, tokenMint, amount);

    return {
      jupiterPrice: quote?.price || null,
      route: quote?.route?.routePlan?.[0]?.swapInfo?.label || null
    };
  }
}

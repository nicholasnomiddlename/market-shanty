import WebSocket from 'ws';
import { logger } from '../utils/logger.js';
import type { PumpFunTokenEvent } from '../types/index.js';

export class PumpFunMonitor {
  private ws: WebSocket | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private reconnectDelay = 1000;
  private isConnecting = false;

  private eventHandlers: {
    onNewToken?: (event: PumpFunTokenEvent) => void;
    onGraduation?: (event: PumpFunTokenEvent) => void;
    onTrade?: (event: PumpFunTokenEvent) => void;
  } = {};

  constructor() {}

  public on(event: 'newToken' | 'graduation' | 'trade', handler: (event: PumpFunTokenEvent) => void) {
    if (event === 'newToken') {
      this.eventHandlers.onNewToken = handler;
    } else if (event === 'graduation') {
      this.eventHandlers.onGraduation = handler;
    } else if (event === 'trade') {
      this.eventHandlers.onTrade = handler;
    }
  }

  public async connect(): Promise<void> {
    if (this.isConnecting) {
      logger.debug('Already attempting to connect to Pump.fun');
      return;
    }

    this.isConnecting = true;

    try {
      logger.info('Connecting to Pump.fun WebSocket...');
      this.ws = new WebSocket('wss://pumpportal.fun/api/data');

      this.ws.on('open', () => {
        logger.info('Connected to Pump.fun WebSocket');
        this.reconnectAttempts = 0;
        this.isConnecting = false;

        // Subscribe to new token launches
        this.ws?.send(JSON.stringify({
          method: 'subscribeNewToken'
        }));
        logger.info('Subscribed to new token launches');
      });

      this.ws.on('message', (data: Buffer) => {
        this.handleMessage(data);
      });

      this.ws.on('close', () => {
        logger.warn('Pump.fun WebSocket closed');
        this.isConnecting = false;
        this.handleReconnect();
      });

      this.ws.on('error', (error) => {
        logger.error({ error }, 'Pump.fun WebSocket error');
        this.isConnecting = false;
      });

    } catch (error) {
      logger.error({ error }, 'Failed to connect to Pump.fun');
      this.isConnecting = false;
      this.handleReconnect();
    }
  }

  private handleMessage(data: Buffer): void {
    try {
      const event = JSON.parse(data.toString()) as PumpFunTokenEvent;

      logger.debug({ event }, 'Received Pump.fun event');

      if (event.txType === 'create') {
        logger.info({
          mint: event.mint,
          name: event.name,
          symbol: event.symbol,
          marketCap: event.marketCapSol
        }, 'New token launched on Pump.fun');

        this.eventHandlers.onNewToken?.(event);
      } else if (event.txType === 'graduate' || event.raydiumPoolAddress) {
        logger.info({
          mint: event.mint,
          raydiumPool: event.raydiumPoolAddress
        }, 'Token graduated to Raydium');

        this.eventHandlers.onGraduation?.(event);
      } else if (event.txType === 'buy' || event.txType === 'sell') {
        this.eventHandlers.onTrade?.(event);
      }

    } catch (error) {
      logger.error({ error }, 'Error parsing Pump.fun message');
    }
  }

  private handleReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      logger.error('Max reconnection attempts reached for Pump.fun');
      return;
    }

    const delay = Math.min(
      this.reconnectDelay * Math.pow(2, this.reconnectAttempts),
      30000
    );

    this.reconnectAttempts++;

    logger.info({
      attempt: this.reconnectAttempts,
      delayMs: delay
    }, 'Reconnecting to Pump.fun...');

    setTimeout(() => {
      this.connect();
    }, delay);
  }

  public subscribeToToken(mintAddress: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      logger.warn('WebSocket not connected, cannot subscribe to token');
      return;
    }

    this.ws.send(JSON.stringify({
      method: 'subscribeTokenTrade',
      keys: [mintAddress]
    }));

    logger.debug({ mint: mintAddress }, 'Subscribed to token trades');
  }

  public disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}

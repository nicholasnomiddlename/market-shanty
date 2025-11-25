import { logger } from './src/utils/logger.js';
import { PumpFunMonitor } from './src/monitors/pumpfun.js';
import { JupiterMonitor } from './src/monitors/jupiter.js';

// Temporarily set to debug for testing
process.env.LOG_LEVEL = 'debug';

async function testConnections() {
  logger.info('Testing connections...');

  // Test Pump.fun connection
  logger.info('1. Testing Pump.fun WebSocket...');
  const pumpFun = new PumpFunMonitor();

  pumpFun.on('newToken', (event) => {
    logger.info('✅ Pump.fun connection working - received event');
    logger.info({ event }, 'Sample event');
  });

  await pumpFun.connect();

  // Wait a few seconds
  await new Promise(resolve => setTimeout(resolve, 5000));

  // Test Jupiter API
  logger.info('2. Testing Jupiter API...');
  const jupiter = new JupiterMonitor();

  const SOL_MINT = 'So11111111111111111111111111111111111111112';
  const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

  const quote = await jupiter.getQuote(USDC_MINT, SOL_MINT, 1000000, 50);

  if (quote) {
    logger.info('✅ Jupiter API working');
    logger.info({ price: quote.price }, 'SOL/USDC price');
  } else {
    logger.error('❌ Jupiter API not responding');
  }

  logger.info('Connection tests complete. Disconnecting...');
  pumpFun.disconnect();

  process.exit(0);
}

testConnections();

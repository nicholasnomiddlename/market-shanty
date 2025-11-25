import { CrossVenueMonitor } from './src/monitors/cross-venue-monitor.js';
import { logger } from './src/utils/logger.js';

async function testCEXMonitoring() {
  logger.info('🧪 Testing CEX Cross-Venue Monitoring...\n');

  const monitor = new CrossVenueMonitor();

  logger.info('Starting monitor for 30 seconds...\n');

  await monitor.start();

  // Run for 30 seconds
  await new Promise(resolve => setTimeout(resolve, 30000));

  logger.info('\n📊 Test complete. Stopping monitor...');
  monitor.stop();

  const dislocations = monitor.getDislocations();

  logger.info({
    total: dislocations.length,
    profitable: dislocations.filter(d => d.arbitrageOpportunity.estimatedProfitUSD > 0).length
  }, '✅ Test Results');

  if (dislocations.length > 0) {
    logger.info('\n💰 Top 3 opportunities:');
    dislocations
      .sort((a, b) => b.arbitrageOpportunity.estimatedProfitUSD - a.arbitrageOpportunity.estimatedProfitUSD)
      .slice(0, 3)
      .forEach((d, i) => {
        logger.info({
          rank: i + 1,
          asset: d.asset,
          spread: `${d.spreadPercent.toFixed(2)}%`,
          profit: `$${d.arbitrageOpportunity.estimatedProfitUSD.toFixed(2)}`,
          buy: `${d.arbitrageOpportunity.buyVenue} @ $${d.arbitrageOpportunity.buyPrice.toFixed(2)}`,
          sell: `${d.arbitrageOpportunity.sellVenue} @ $${d.arbitrageOpportunity.sellPrice.toFixed(2)}`
        });
      });
  }

  process.exit(0);
}

testCEXMonitoring();

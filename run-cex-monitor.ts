import { CrossVenueMonitor } from './src/monitors/cross-venue-monitor.js';
import { logger } from './src/utils/logger.js';

async function runContinuousMonitoring() {
  logger.info('🚀 Starting Continuous CEX Cross-Venue Monitoring...');
  logger.info('📅 This will run indefinitely until you stop it (CTRL+C)');
  logger.info('📊 Recommended: Run for 2 weeks to collect meaningful data\n');

  const monitor = new CrossVenueMonitor();

  // Graceful shutdown on CTRL+C
  process.on('SIGINT', () => {
    logger.info('\n\n⏹️  Shutdown signal received. Stopping monitor...');
    monitor.stop();

    const dislocations = monitor.getDislocations();
    logger.info({
      total: dislocations.length,
      profitable: dislocations.filter(d => d.arbitrageOpportunity.estimatedProfitUSD > 0).length
    }, '📊 Final Results');

    if (dislocations.length > 0) {
      logger.info('\n💰 Top 5 opportunities found:');
      dislocations
        .sort((a, b) => b.arbitrageOpportunity.estimatedProfitUSD - a.arbitrageOpportunity.estimatedProfitUSD)
        .slice(0, 5)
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

    logger.info('\n✅ Monitor stopped successfully');
    process.exit(0);
  });

  // Handle other termination signals
  process.on('SIGTERM', () => {
    logger.info('\n⏹️  SIGTERM received. Stopping monitor...');
    monitor.stop();
    process.exit(0);
  });

  // Start monitoring
  await monitor.start();

  logger.info('✅ Monitoring active. Press CTRL+C to stop.\n');
}

runContinuousMonitoring().catch((error) => {
  logger.error({ error }, '❌ Fatal error in monitoring');
  process.exit(1);
});

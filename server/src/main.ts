import { loadConfig } from './config/app.js';
import { logger } from './logger.js';
import { toolRegistry } from './tools/registry.js';
import { startServer } from './api/server.js';

async function main() {
  try {
    loadConfig();
    logger.info('Configuration loaded');

    toolRegistry.loadFromYaml();
    logger.info('Tool registry initialized');

    await startServer();
  } catch (err) {
    logger.fatal({ err }, 'Failed to start server');
    process.exit(1);
  }
}

main();

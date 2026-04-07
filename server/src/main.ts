import { loadConfig } from './config/app.js';
import { logger } from './logger.js';
import { toolRegistry } from './tools/registry.js';
import { startServer } from './api/server.js';
import { initDatabase } from './storage/database.js';
import { sqliteConversationStore } from './storage/conversation-store.js';
import { setConversationStore } from './conversation/memory.js';
import { loadModels } from './llm/models.js';

async function main() {
  try {
    loadConfig();
    logger.info('Configuration loaded');

    initDatabase();
    setConversationStore(sqliteConversationStore);
    logger.info('SQLite conversation store initialized');

    loadModels();
    logger.info('LLM model configurations loaded');

    toolRegistry.loadFromYaml();
    toolRegistry.watch();
    logger.info('Tool registry initialized (with file watcher)');

    await startServer();
  } catch (err) {
    logger.fatal({ err }, 'Failed to start server');
    process.exit(1);
  }
}

main();

import Fastify from 'fastify';
import { getConfig } from '../config/app.js';
import { logger } from '../logger.js';
import { chatRoutes } from './routes/chat.js';
import { toolRoutes } from './routes/tools.js';
import { statsRoutes } from './routes/stats.js';
import { modelRoutes } from './routes/models.js';

export async function createServer() {
  const app = Fastify({
    logger: false,
  });

  app.addHook('onRequest', (request, _reply, done) => {
    logger.debug({ method: request.method, url: request.url }, 'incoming request');
    done();
  });

  app.addHook('onResponse', (request, reply, done) => {
    logger.info({
      method: request.method,
      url: request.url,
      statusCode: reply.statusCode,
      responseTime: reply.elapsedTime,
    }, 'request completed');
    done();
  });

  await app.register(chatRoutes);
  await app.register(toolRoutes);
  await app.register(statsRoutes);
  await app.register(modelRoutes);

  app.get('/api/health', async () => ({ status: 'ok' }));

  return app;
}

export async function startServer() {
  const config = getConfig();
  const app = await createServer();

  await app.listen({ port: config.PORT, host: config.HOST });
  logger.info(`Server listening on http://${config.HOST}:${config.PORT}`);

  return app;
}

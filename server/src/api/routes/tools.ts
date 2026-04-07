import type { FastifyInstance } from 'fastify';
import { toolRegistry } from '../../tools/registry.js';

export async function toolRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/tools', async (_request, reply) => {
    const tools = toolRegistry.getAll().map((t) => ({
      name: t.name,
      description: t.description,
      parameters: t.parameters,
      endpoint: {
        url: t.endpoint.url,
        method: t.endpoint.method,
      },
    }));

    return reply.send({ tools });
  });

  app.post('/api/tools/reload', async (_request, reply) => {
    try {
      toolRegistry.reload();
      const tools = toolRegistry.getAll().map((t) => t.name);
      return reply.send({ success: true, tools });
    } catch (err) {
      return reply.status(500).send({
        success: false,
        error: (err as Error).message,
      });
    }
  });
}

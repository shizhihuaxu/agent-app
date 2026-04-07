import type { FastifyInstance } from 'fastify';
import { getUsageSummary } from '../../stats/usage-stats.js';

export async function statsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/stats/usage', async (request, reply) => {
    const query = request.query as {
      since?: string;
      until?: string;
      conversation_id?: string;
    };

    const summary = getUsageSummary({
      since: query.since,
      until: query.until,
      conversationId: query.conversation_id,
    });

    return reply.send(summary);
  });
}

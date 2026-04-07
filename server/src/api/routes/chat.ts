import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { runAgent, type AgentEvent } from '../../agent/agent.js';

const chatBodySchema = z.object({
  conversation_id: z.string().optional(),
  message: z.string().min(1, 'message is required'),
});

export async function chatRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/chat', async (request, reply) => {
    const parsed = chatBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: parsed.error.issues.map((i) => i.message).join(', '),
      });
    }

    const { conversation_id, message } = parsed.data;

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const sendSSE = (event: AgentEvent) => {
      reply.raw.write(`event: ${event.event}\ndata: ${JSON.stringify(event.data)}\n\n`);
    };

    try {
      await runAgent(message, conversation_id, sendSSE);
    } catch (err) {
      sendSSE({
        event: 'error',
        data: { content: `服务异常: ${(err as Error).message}` },
      });
      sendSSE({ event: 'done', data: {} });
    }

    reply.raw.end();
  });
}

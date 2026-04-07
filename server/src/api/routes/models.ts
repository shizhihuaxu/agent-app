import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { listModels, setActiveModel } from '../../llm/models.js';

const switchBodySchema = z.object({
  model_id: z.string().min(1),
});

export async function modelRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/models', async (_request, reply) => {
    return reply.send(listModels());
  });

  app.post('/api/models/switch', async (request, reply) => {
    const parsed = switchBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: parsed.error.issues.map((i) => i.message).join(', '),
      });
    }

    const success = setActiveModel(parsed.data.model_id);
    if (!success) {
      return reply.status(404).send({ error: `Model not found: ${parsed.data.model_id}` });
    }

    return reply.send(listModels());
  });
}

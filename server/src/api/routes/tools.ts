import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { toolRegistry } from '../../tools/registry.js';
import { parseOpenAPISpec, toolsToYaml } from '../../tools/openapi-importer.js';

const importBodySchema = z.object({
  spec: z.string().min(1, 'OpenAPI spec content is required'),
  auth_env_var: z.string().optional(),
  auth_key_name: z.string().optional(),
  auth_location: z.enum(['header', 'query']).optional(),
  merge: z.boolean().optional().default(false),
});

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

  app.post('/api/tools/import-openapi', async (request, reply) => {
    const parsed = importBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: parsed.error.issues.map((i) => i.message).join(', '),
      });
    }

    try {
      const result = parseOpenAPISpec(parsed.data.spec, {
        authEnvVar: parsed.data.auth_env_var,
        authKeyName: parsed.data.auth_key_name,
        authLocation: parsed.data.auth_location,
      });

      const yaml = toolsToYaml(result.tools);

      return reply.send({
        success: true,
        toolCount: result.tools.length,
        tools: result.tools.map((t) => t.name),
        warnings: result.warnings,
        yaml,
      });
    } catch (err) {
      return reply.status(400).send({
        success: false,
        error: (err as Error).message,
      });
    }
  });
}

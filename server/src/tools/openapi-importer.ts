import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { logger } from '../logger.js';
import type { ToolDefinition } from './registry.js';

interface OpenAPIParameter {
  name: string;
  in: string;
  description?: string;
  required?: boolean;
  schema?: {
    type?: string;
    enum?: string[];
    description?: string;
  };
}

interface OpenAPIRequestBody {
  content?: Record<string, {
    schema?: {
      type?: string;
      properties?: Record<string, {
        type?: string;
        description?: string;
        enum?: string[];
      }>;
      required?: string[];
    };
  }>;
}

interface OpenAPIOperation {
  operationId?: string;
  summary?: string;
  description?: string;
  parameters?: OpenAPIParameter[];
  requestBody?: OpenAPIRequestBody;
}

interface OpenAPISpec {
  openapi?: string;
  swagger?: string;
  info?: { title?: string; version?: string };
  servers?: { url: string }[];
  host?: string;
  basePath?: string;
  schemes?: string[];
  paths?: Record<string, Record<string, OpenAPIOperation>>;
}

export interface ImportResult {
  tools: ToolDefinition[];
  warnings: string[];
}

function resolveBaseUrl(spec: OpenAPISpec): string {
  if (spec.servers && spec.servers.length > 0) {
    return spec.servers[0].url.replace(/\/$/, '');
  }

  if (spec.host) {
    const scheme = spec.schemes?.[0] ?? 'https';
    const basePath = spec.basePath ?? '';
    return `${scheme}://${spec.host}${basePath}`.replace(/\/$/, '');
  }

  return 'https://api.example.com';
}

function sanitizeToolName(method: string, path: string, operationId?: string): string {
  if (operationId) {
    return operationId.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
  }

  const parts = path
    .replace(/\{[^}]+\}/g, '')
    .split('/')
    .filter(Boolean);

  return `${method.toLowerCase()}_${parts.join('_')}`;
}

function extractParametersSchema(
  params?: OpenAPIParameter[],
  requestBody?: OpenAPIRequestBody,
): { properties: Record<string, unknown>; required: string[] } {
  const properties: Record<string, unknown> = {};
  const required: string[] = [];

  if (params) {
    for (const param of params) {
      if (param.in === 'header' || param.in === 'cookie') continue;

      properties[param.name] = {
        type: param.schema?.type ?? 'string',
        description: param.description ?? param.name,
        ...(param.schema?.enum ? { enum: param.schema.enum } : {}),
      };

      if (param.required) {
        required.push(param.name);
      }
    }
  }

  if (requestBody?.content) {
    const jsonContent =
      requestBody.content['application/json'] ??
      Object.values(requestBody.content)[0];

    if (jsonContent?.schema?.properties) {
      for (const [key, prop] of Object.entries(jsonContent.schema.properties)) {
        properties[key] = {
          type: prop.type ?? 'string',
          description: prop.description ?? key,
          ...(prop.enum ? { enum: prop.enum } : {}),
        };
      }

      if (jsonContent.schema.required) {
        required.push(...jsonContent.schema.required);
      }
    }
  }

  return { properties, required };
}

export function parseOpenAPISpec(
  content: string,
  options?: {
    authEnvVar?: string;
    authKeyName?: string;
    authLocation?: 'header' | 'query';
  },
): ImportResult {
  const warnings: string[] = [];

  let spec: OpenAPISpec;
  try {
    spec = JSON.parse(content);
  } catch {
    try {
      spec = parseYaml(content) as OpenAPISpec;
    } catch (err) {
      throw new Error(`Failed to parse OpenAPI spec: ${(err as Error).message}`);
    }
  }

  if (!spec.paths || Object.keys(spec.paths).length === 0) {
    throw new Error('OpenAPI spec contains no paths');
  }

  const baseUrl = resolveBaseUrl(spec);
  const tools: ToolDefinition[] = [];
  const httpMethods = ['get', 'post', 'put', 'delete'] as const;

  for (const [pathStr, pathItem] of Object.entries(spec.paths)) {
    for (const method of httpMethods) {
      const operation = pathItem[method];
      if (!operation) continue;

      const name = sanitizeToolName(method, pathStr, operation.operationId);
      const description =
        operation.summary || operation.description || `${method.toUpperCase()} ${pathStr}`;

      const { properties, required } = extractParametersSchema(
        operation.parameters,
        operation.requestBody,
      );

      if (Object.keys(properties).length === 0) {
        warnings.push(`Skipping ${method.toUpperCase()} ${pathStr}: no parameters found`);
      }

      const url = `${baseUrl}${pathStr}`;

      const tool: ToolDefinition = {
        name,
        description,
        parameters: {
          type: 'object' as const,
          properties,
          required,
        },
        endpoint: {
          url,
          method: method.toUpperCase() as 'GET' | 'POST' | 'PUT' | 'DELETE',
          timeout: 5000,
        },
        auth: options?.authEnvVar
          ? {
              type: 'api_key' as const,
              keyName: options.authKeyName ?? 'X-API-Key',
              location: options.authLocation ?? 'header',
              envVar: options.authEnvVar,
            }
          : undefined,
        responseMapping: undefined,
      };

      tools.push(tool);
      logger.debug(`Imported tool: ${name} from ${method.toUpperCase()} ${pathStr}`);
    }
  }

  logger.info(`Imported ${tools.length} tools from OpenAPI spec`);
  return { tools, warnings };
}

export function toolsToYaml(tools: ToolDefinition[]): string {
  const output = {
    tools: tools.map((t) => ({
      name: t.name,
      description: t.description,
      parameters: t.parameters,
      endpoint: {
        url: t.endpoint.url,
        method: t.endpoint.method,
        timeout: t.endpoint.timeout,
      },
      ...(t.auth ? { auth: t.auth } : {}),
      ...(t.responseMapping ? { responseMapping: t.responseMapping } : {}),
    })),
  };

  return stringifyYaml(output, { lineWidth: 120 });
}

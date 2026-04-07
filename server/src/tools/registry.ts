import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';
import { getConfig } from '../config/app.js';
import { logger } from '../logger.js';
import type { ToolSchema } from '../llm/types.js';

type FSWatcher = ReturnType<typeof fs.watch>;

const endpointSchema = z.object({
  url: z.string().url(),
  method: z.enum(['GET', 'POST', 'PUT', 'DELETE']),
  headers: z.record(z.string()).optional(),
  defaultParams: z.record(z.union([z.string(), z.number(), z.boolean()])).optional(),
  timeout: z.number().optional().default(5000),
});

const authItemSchema = z.object({
  type: z.literal('api_key'),
  keyName: z.string(),
  location: z.enum(['header', 'query']),
  envVar: z.string(),
});

const authSchema = z.union([
  authItemSchema,
  z.array(authItemSchema),
]).optional();

const responseMappingSchema = z.object({
  extractPath: z.string().optional(),
  maxItems: z.number().optional(),
}).optional();

const toolDefinitionSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  parameters: z.object({
    type: z.literal('object'),
    properties: z.record(z.any()),
    required: z.array(z.string()).optional().default([]),
  }),
  endpoint: endpointSchema,
  auth: authSchema,
  responseMapping: responseMappingSchema,
});

const toolsConfigSchema = z.object({
  tools: z.array(toolDefinitionSchema),
});

export type ToolDefinition = z.infer<typeof toolDefinitionSchema>;

class ToolRegistry {
  private tools: Map<string, ToolDefinition> = new Map();
  private watcher: FSWatcher | null = null;
  private resolvedConfigPath: string | null = null;

  loadFromYaml(filePath?: string): void {
    const config = getConfig();
    const resolvedPath = filePath ?? config.TOOL_CONFIG_PATH;
    const absolutePath = path.isAbsolute(resolvedPath)
      ? resolvedPath
      : path.resolve(resolvedPath);

    if (!fs.existsSync(absolutePath)) {
      logger.warn(`Tool config not found at ${absolutePath}, starting with empty registry`);
      return;
    }

    this.resolvedConfigPath = absolutePath;

    const raw = fs.readFileSync(absolutePath, 'utf-8');
    const parsed = parseYaml(raw);
    const validated = toolsConfigSchema.parse(parsed);

    this.tools.clear();
    for (const tool of validated.tools) {
      this.tools.set(tool.name, tool);
      logger.info(`Registered tool: ${tool.name}`);
    }

    logger.info(`Loaded ${this.tools.size} tools from ${absolutePath}`);
  }

  get(name: string): ToolDefinition | undefined {
    return this.tools.get(name);
  }

  getAll(): ToolDefinition[] {
    return Array.from(this.tools.values());
  }

  getToolSchemas(): ToolSchema[] {
    return this.getAll().map((tool) => ({
      type: 'function' as const,
      function: {
        name: tool.name,
        description: tool.description,
        parameters: {
          type: 'object' as const,
          properties: tool.parameters.properties,
          required: tool.parameters.required,
        },
      },
    }));
  }

  reload(): void {
    logger.info('Reloading tool configuration...');
    this.loadFromYaml();
  }

  /**
   * Watch tools.yaml for changes and auto-reload.
   * Uses a debounce to avoid reloading multiple times on rapid edits.
   */
  watch(): void {
    if (this.watcher) return;

    const filePath = this.resolvedConfigPath;
    if (!filePath) {
      logger.warn('Cannot watch: no config file loaded yet');
      return;
    }

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    this.watcher = fs.watch(filePath, (eventType) => {
      if (eventType !== 'change') return;

      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        logger.info('tools.yaml changed on disk, reloading...');
        try {
          this.reload();
        } catch (err) {
          logger.error({ err }, 'Failed to reload tools after file change');
        }
      }, 300);
    });

    logger.info(`Watching ${filePath} for changes`);
  }

  stopWatch(): void {
    this.watcher?.close();
    this.watcher = null;
  }
}

export const toolRegistry = new ToolRegistry();

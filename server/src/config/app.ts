import { config } from 'dotenv';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../../../.env') });

const envSchema = z.object({
  DEEPSEEK_API_KEY: z.string().min(1, 'DEEPSEEK_API_KEY is required'),
  BACKEND_API_KEY: z.string().default(''),
  LLM_BASE_URL: z.string().default('https://api.deepseek.com'),
  LLM_MODEL: z.string().default('deepseek-chat'),
  PORT: z.coerce.number().default(3000),
  HOST: z.string().default('0.0.0.0'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  MAX_TOOL_ROUNDS: z.coerce.number().default(5),
  TOOL_CONFIG_PATH: z.string().default('src/config/tools.yaml'),
  DB_PATH: z.string().default('data/agent-app.db'),
  LLM_MODELS: z.string().optional(),
});

export type AppConfig = z.infer<typeof envSchema>;

let _config: AppConfig | null = null;

export function loadConfig(): AppConfig {
  if (_config) return _config;
  _config = envSchema.parse(process.env);
  return _config;
}

export function getConfig(): AppConfig {
  if (!_config) return loadConfig();
  return _config;
}

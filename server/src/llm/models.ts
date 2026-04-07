import { z } from 'zod';
import { getConfig } from '../config/app.js';
import { logger } from '../logger.js';

const modelConfigSchema = z.object({
  id: z.string(),
  name: z.string(),
  baseURL: z.string().url(),
  apiKey: z.string().min(1),
  model: z.string(),
});

export type ModelConfig = z.infer<typeof modelConfigSchema>;

const modelsArraySchema = z.array(modelConfigSchema);

let _models: ModelConfig[] = [];
let _activeModelId: string | null = null;

/**
 * Load model configurations from environment.
 *
 * LLM_MODELS accepts a JSON array of model configs, e.g.:
 * [{"id":"deepseek","name":"DeepSeek V3","baseURL":"https://api.deepseek.com","apiKey":"sk-xxx","model":"deepseek-chat"},
 *  {"id":"gpt4o","name":"GPT-4o","baseURL":"https://api.openai.com/v1","apiKey":"sk-yyy","model":"gpt-4o"}]
 *
 * If LLM_MODELS is not set, a default model is built from DEEPSEEK_API_KEY / LLM_BASE_URL / LLM_MODEL.
 */
export function loadModels(): void {
  const config = getConfig();

  if (config.LLM_MODELS) {
    try {
      const parsed = JSON.parse(config.LLM_MODELS);
      _models = modelsArraySchema.parse(parsed);
      logger.info(`Loaded ${_models.length} model configurations`);
    } catch (err) {
      logger.error({ err }, 'Failed to parse LLM_MODELS, falling back to default');
      _models = [];
    }
  }

  if (_models.length === 0) {
    _models = [
      {
        id: 'default',
        name: 'DeepSeek V3',
        baseURL: config.LLM_BASE_URL,
        apiKey: config.DEEPSEEK_API_KEY,
        model: config.LLM_MODEL,
      },
    ];
  }

  _activeModelId = _models[0].id;
  logger.info(`Active model: ${_activeModelId} (${_models[0].name})`);
}

export function getActiveModel(): ModelConfig {
  if (_models.length === 0) {
    loadModels();
  }
  const active = _models.find((m) => m.id === _activeModelId) ?? _models[0];
  return active;
}

export function getModelById(id: string): ModelConfig | undefined {
  return _models.find((m) => m.id === id);
}

export function setActiveModel(id: string): boolean {
  const model = _models.find((m) => m.id === id);
  if (!model) return false;
  _activeModelId = id;
  logger.info(`Active model switched to: ${id} (${model.name})`);
  return true;
}

export function listModels(): { models: ModelConfig[]; activeId: string } {
  return {
    models: _models.map((m) => ({ ...m, apiKey: m.apiKey.slice(0, 6) + '***' })),
    activeId: _activeModelId ?? _models[0]?.id ?? '',
  };
}

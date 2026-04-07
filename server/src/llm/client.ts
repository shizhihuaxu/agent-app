import OpenAI from 'openai';
import type { ChatMessage, LLMResponse, ToolSchema } from './types.js';
import { getActiveModel, getModelById, type ModelConfig } from './models.js';
import { logger } from '../logger.js';

const clientCache = new Map<string, OpenAI>();

function getClient(modelConfig: ModelConfig): OpenAI {
  const cacheKey = `${modelConfig.baseURL}::${modelConfig.apiKey}`;
  let client = clientCache.get(cacheKey);
  if (client) return client;

  client = new OpenAI({
    apiKey: modelConfig.apiKey,
    baseURL: modelConfig.baseURL,
  });
  clientCache.set(cacheKey, client);
  return client;
}

export async function chatCompletion(
  messages: ChatMessage[],
  tools?: ToolSchema[],
  modelId?: string,
): Promise<LLMResponse> {
  const modelConfig = modelId ? getModelById(modelId) ?? getActiveModel() : getActiveModel();
  const client = getClient(modelConfig);
  const startTime = Date.now();

  const params: OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming = {
    model: modelConfig.model,
    messages: messages as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
  };

  if (tools && tools.length > 0) {
    params.tools = tools;
    params.tool_choice = 'auto';
  }

  const response = await client.chat.completions.create(params);
  const duration = Date.now() - startTime;
  const choice = response.choices[0];

  const usage = {
    inputTokens: response.usage?.prompt_tokens ?? 0,
    outputTokens: response.usage?.completion_tokens ?? 0,
    durationMs: duration,
  };

  logger.info({
    type: 'llm_call',
    model: modelConfig.model,
    modelId: modelConfig.id,
    ...usage,
  });

  if (choice.message.tool_calls && choice.message.tool_calls.length > 0) {
    return {
      type: 'tool_calls',
      calls: choice.message.tool_calls.map((tc) => ({
        id: tc.id,
        type: 'function' as const,
        function: {
          name: tc.function.name,
          arguments: tc.function.arguments,
        },
      })),
      content: choice.message.content,
      usage,
    };
  }

  return {
    type: 'answer',
    content: choice.message.content ?? '',
    usage,
  };
}

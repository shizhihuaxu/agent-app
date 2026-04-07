import OpenAI from 'openai';
import { getConfig } from '../config/app.js';
import type { ChatMessage, LLMResponse, ToolSchema } from './types.js';
import { logger } from '../logger.js';

let _client: OpenAI | null = null;

function getClient(): OpenAI {
  if (_client) return _client;
  const config = getConfig();
  _client = new OpenAI({
    apiKey: config.DEEPSEEK_API_KEY,
    baseURL: config.LLM_BASE_URL,
  });
  return _client;
}

export async function chatCompletion(
  messages: ChatMessage[],
  tools?: ToolSchema[],
): Promise<LLMResponse> {
  const config = getConfig();
  const client = getClient();
  const startTime = Date.now();

  const params: OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming = {
    model: config.LLM_MODEL,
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
    model: config.LLM_MODEL,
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

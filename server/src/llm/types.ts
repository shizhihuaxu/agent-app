import type OpenAI from 'openai';

export type ChatMessage =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: ToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };

export interface ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface LLMUsage {
  inputTokens: number;
  outputTokens: number;
  durationMs: number;
}

export type LLMResponse =
  | { type: 'tool_calls'; calls: ToolCall[]; content: string | null; usage: LLMUsage }
  | { type: 'answer'; content: string; usage: LLMUsage };

export type ToolSchema = OpenAI.Chat.Completions.ChatCompletionTool;

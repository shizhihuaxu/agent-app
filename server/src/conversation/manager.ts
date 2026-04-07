import { v4 as uuidv4 } from 'uuid';
import { conversationMemory, type ConversationRecord } from './memory.js';
import type { ChatMessage, ToolCall } from '../llm/types.js';
import { SYSTEM_PROMPT } from '../agent/prompt.js';

export function getOrCreateConversation(conversationId?: string): ConversationRecord {
  if (conversationId) {
    const existing = conversationMemory.get(conversationId);
    if (existing) return existing;
  }

  const id = conversationId || uuidv4();
  const record = conversationMemory.create(id);
  record.messages.push({ role: 'system', content: SYSTEM_PROMPT });
  return record;
}

export function addUserMessage(conversationId: string, content: string): void {
  conversationMemory.appendMessage(conversationId, { role: 'user', content });
}

export function addAssistantMessage(
  conversationId: string,
  content: string | null,
  toolCalls?: ToolCall[],
): void {
  const msg: ChatMessage = { role: 'assistant', content, tool_calls: toolCalls };
  conversationMemory.appendMessage(conversationId, msg);
}

export function addToolResult(
  conversationId: string,
  toolCallId: string,
  content: string,
): void {
  conversationMemory.appendMessage(conversationId, {
    role: 'tool',
    tool_call_id: toolCallId,
    content,
  });
}

export function getMessages(conversationId: string): ChatMessage[] {
  const record = conversationMemory.get(conversationId);
  return record?.messages ?? [];
}

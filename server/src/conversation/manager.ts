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

const MAX_MESSAGE_COUNT = 40;
const TOOL_RESULT_TRUNCATE_LENGTH = 500;

export function getMessages(conversationId: string): ChatMessage[] {
  const record = conversationMemory.get(conversationId);
  if (!record) return [];

  let messages = record.messages;

  if (messages.length <= MAX_MESSAGE_COUNT) {
    return messages;
  }

  return compressMessages(messages);
}

/**
 * Compress conversation history to fit within context limits:
 * 1. Always keep the system prompt (first message)
 * 2. Keep the most recent messages intact
 * 3. For older messages: truncate long tool results to summaries
 */
function compressMessages(messages: ChatMessage[]): ChatMessage[] {
  const systemMsg = messages[0];
  const tail = messages.slice(-MAX_MESSAGE_COUNT + 1);

  const oldMessages = messages.slice(1, messages.length - MAX_MESSAGE_COUNT + 1);

  const compressed: ChatMessage[] = [systemMsg];

  for (const msg of oldMessages) {
    if (msg.role === 'tool') {
      const content = msg.content;
      if (content.length > TOOL_RESULT_TRUNCATE_LENGTH) {
        compressed.push({
          ...msg,
          content: content.slice(0, TOOL_RESULT_TRUNCATE_LENGTH) + '...[已截断]',
        });
      } else {
        compressed.push(msg);
      }
    } else if (msg.role === 'assistant' && msg.tool_calls) {
      compressed.push(msg);
    } else {
      compressed.push(msg);
    }
  }

  compressed.push(...tail);
  return compressed;
}

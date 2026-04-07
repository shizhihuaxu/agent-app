import type { ChatMessage } from '../llm/types.js';

export interface ConversationRecord {
  id: string;
  messages: ChatMessage[];
  metadata: {
    createdAt: Date;
    lastActiveAt: Date;
    toolCallCount: number;
  };
}

/**
 * In-memory conversation storage.
 * Can be replaced with a persistent backend (SQLite, PostgreSQL) in Phase 4.
 */
class ConversationMemory {
  private store: Map<string, ConversationRecord> = new Map();

  create(id: string): ConversationRecord {
    const record: ConversationRecord = {
      id,
      messages: [],
      metadata: {
        createdAt: new Date(),
        lastActiveAt: new Date(),
        toolCallCount: 0,
      },
    };
    this.store.set(id, record);
    return record;
  }

  get(id: string): ConversationRecord | undefined {
    return this.store.get(id);
  }

  appendMessage(id: string, message: ChatMessage): void {
    const record = this.store.get(id);
    if (!record) return;
    record.messages.push(message);
    record.metadata.lastActiveAt = new Date();
  }

  incrementToolCallCount(id: string, count: number = 1): void {
    const record = this.store.get(id);
    if (!record) return;
    record.metadata.toolCallCount += count;
  }

  list(): ConversationRecord[] {
    return Array.from(this.store.values()).sort(
      (a, b) => b.metadata.lastActiveAt.getTime() - a.metadata.lastActiveAt.getTime(),
    );
  }

  delete(id: string): boolean {
    return this.store.delete(id);
  }
}

export const conversationMemory = new ConversationMemory();

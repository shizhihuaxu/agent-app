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

export interface ConversationStore {
  create(id: string): ConversationRecord;
  get(id: string): ConversationRecord | undefined;
  appendMessage(id: string, message: ChatMessage): void;
  incrementToolCallCount(id: string, count?: number): void;
  list(): ConversationRecord[];
  delete(id: string): boolean;
}

class InMemoryConversationStore implements ConversationStore {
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

let _store: ConversationStore = new InMemoryConversationStore();

export function setConversationStore(store: ConversationStore): void {
  _store = store;
}

export const conversationMemory: ConversationStore = {
  create: (id) => _store.create(id),
  get: (id) => _store.get(id),
  appendMessage: (id, message) => _store.appendMessage(id, message),
  incrementToolCallCount: (id, count) => _store.incrementToolCallCount(id, count),
  list: () => _store.list(),
  delete: (id) => _store.delete(id),
};

import type { ChatMessage, ToolCall } from '../llm/types.js';
import type { ConversationRecord } from '../conversation/memory.js';
import { getDb } from './database.js';
import { logger } from '../logger.js';

function serializeMessage(msg: ChatMessage): {
  role: string;
  content: string | null;
  tool_calls: string | null;
  tool_call_id: string | null;
} {
  const base = {
    role: msg.role,
    content: null as string | null,
    tool_calls: null as string | null,
    tool_call_id: null as string | null,
  };

  switch (msg.role) {
    case 'system':
    case 'user':
      base.content = msg.content;
      break;
    case 'assistant':
      base.content = msg.content;
      if (msg.tool_calls) {
        base.tool_calls = JSON.stringify(msg.tool_calls);
      }
      break;
    case 'tool':
      base.content = msg.content;
      base.tool_call_id = msg.tool_call_id;
      break;
  }
  return base;
}

function deserializeMessage(row: {
  role: string;
  content: string | null;
  tool_calls: string | null;
  tool_call_id: string | null;
}): ChatMessage {
  switch (row.role) {
    case 'system':
      return { role: 'system', content: row.content ?? '' };
    case 'user':
      return { role: 'user', content: row.content ?? '' };
    case 'assistant': {
      const msg: ChatMessage = { role: 'assistant', content: row.content };
      if (row.tool_calls) {
        msg.tool_calls = JSON.parse(row.tool_calls) as ToolCall[];
      }
      return msg;
    }
    case 'tool':
      return {
        role: 'tool',
        tool_call_id: row.tool_call_id ?? '',
        content: row.content ?? '',
      };
    default:
      return { role: 'user', content: row.content ?? '' };
  }
}

export class SqliteConversationStore {
  create(id: string): ConversationRecord {
    const db = getDb();
    db.prepare(
      `INSERT INTO conversations (id, title, created_at, last_active_at, tool_call_count)
       VALUES (?, '新对话', datetime('now'), datetime('now'), 0)`,
    ).run(id);

    return {
      id,
      messages: [],
      metadata: {
        createdAt: new Date(),
        lastActiveAt: new Date(),
        toolCallCount: 0,
      },
    };
  }

  get(id: string): ConversationRecord | undefined {
    const db = getDb();
    const conv = db
      .prepare('SELECT * FROM conversations WHERE id = ?')
      .get(id) as
      | { id: string; title: string; created_at: string; last_active_at: string; tool_call_count: number }
      | undefined;

    if (!conv) return undefined;

    const rows = db
      .prepare(
        'SELECT role, content, tool_calls, tool_call_id FROM messages WHERE conversation_id = ? ORDER BY id',
      )
      .all(id) as { role: string; content: string | null; tool_calls: string | null; tool_call_id: string | null }[];

    return {
      id: conv.id,
      messages: rows.map(deserializeMessage),
      metadata: {
        createdAt: new Date(conv.created_at),
        lastActiveAt: new Date(conv.last_active_at),
        toolCallCount: conv.tool_call_count,
      },
    };
  }

  appendMessage(id: string, message: ChatMessage): void {
    const db = getDb();
    const serialized = serializeMessage(message);
    db.prepare(
      `INSERT INTO messages (conversation_id, role, content, tool_calls, tool_call_id)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(id, serialized.role, serialized.content, serialized.tool_calls, serialized.tool_call_id);

    db.prepare(
      `UPDATE conversations SET last_active_at = datetime('now') WHERE id = ?`,
    ).run(id);

    if (message.role === 'user') {
      const content = message.content;
      const title = content.length > 20 ? content.slice(0, 20) + '...' : content;
      const existing = db
        .prepare('SELECT title FROM conversations WHERE id = ?')
        .get(id) as { title: string } | undefined;
      if (existing?.title === '新对话') {
        db.prepare('UPDATE conversations SET title = ? WHERE id = ?').run(title, id);
      }
    }
  }

  incrementToolCallCount(id: string, count: number = 1): void {
    const db = getDb();
    db.prepare(
      'UPDATE conversations SET tool_call_count = tool_call_count + ? WHERE id = ?',
    ).run(count, id);
  }

  list(): ConversationRecord[] {
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM conversations ORDER BY last_active_at DESC')
      .all() as { id: string; title: string; created_at: string; last_active_at: string; tool_call_count: number }[];

    return rows.map((row) => ({
      id: row.id,
      messages: [],
      metadata: {
        createdAt: new Date(row.created_at),
        lastActiveAt: new Date(row.last_active_at),
        toolCallCount: row.tool_call_count,
      },
    }));
  }

  delete(id: string): boolean {
    const db = getDb();
    const result = db.prepare('DELETE FROM conversations WHERE id = ?').run(id);
    return result.changes > 0;
  }
}

export const sqliteConversationStore = new SqliteConversationStore();

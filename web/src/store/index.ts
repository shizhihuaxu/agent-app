import { create } from 'zustand';
import type { Conversation, Message, ToolCallInfo } from '../types';

interface AppState {
  conversations: Conversation[];
  activeConversationId: string | null;
  isStreaming: boolean;
  sidebarOpen: boolean;

  // actions
  createConversation: () => string;
  setActiveConversation: (id: string) => void;
  deleteConversation: (id: string) => void;
  addMessage: (conversationId: string, message: Message) => void;
  updateLastAssistantMessage: (conversationId: string, content: string) => void;
  addToolCall: (conversationId: string, toolCall: ToolCallInfo) => void;
  updateToolCallStatus: (
    conversationId: string,
    toolName: string,
    update: Partial<ToolCallInfo>,
  ) => void;
  setStreaming: (streaming: boolean) => void;
  setConversationId: (oldId: string, newId: string) => void;
  toggleSidebar: () => void;
}

let idCounter = 0;
function genId(): string {
  return `msg-${Date.now()}-${++idCounter}`;
}

function genConvId(): string {
  return `conv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function deriveTitle(messages: Message[]): string {
  const firstUser = messages.find((m) => m.role === 'user');
  if (!firstUser) return '新对话';
  const text = firstUser.content;
  return text.length > 20 ? text.slice(0, 20) + '...' : text;
}

export const useAppStore = create<AppState>((set, _get) => ({
  conversations: [],
  activeConversationId: null,
  isStreaming: false,
  sidebarOpen: true,

  createConversation: () => {
    const id = genConvId();
    const conv: Conversation = {
      id,
      title: '新对话',
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    set((s) => ({
      conversations: [conv, ...s.conversations],
      activeConversationId: id,
    }));
    return id;
  },

  setActiveConversation: (id) => {
    set({ activeConversationId: id });
  },

  deleteConversation: (id) => {
    set((s) => {
      const filtered = s.conversations.filter((c) => c.id !== id);
      const newActive =
        s.activeConversationId === id
          ? filtered[0]?.id ?? null
          : s.activeConversationId;
      return { conversations: filtered, activeConversationId: newActive };
    });
  },

  addMessage: (conversationId, message) => {
    if (!message.id) message.id = genId();
    set((s) => ({
      conversations: s.conversations.map((c) => {
        if (c.id !== conversationId) return c;
        const msgs = [...c.messages, message];
        return {
          ...c,
          messages: msgs,
          title: deriveTitle(msgs),
          updatedAt: Date.now(),
        };
      }),
    }));
  },

  updateLastAssistantMessage: (conversationId, content) => {
    set((s) => ({
      conversations: s.conversations.map((c) => {
        if (c.id !== conversationId) return c;
        const msgs = [...c.messages];
        for (let i = msgs.length - 1; i >= 0; i--) {
          if (msgs[i].role === 'assistant') {
            msgs[i] = { ...msgs[i], content };
            break;
          }
        }
        return { ...c, messages: msgs, updatedAt: Date.now() };
      }),
    }));
  },

  addToolCall: (conversationId, toolCall) => {
    set((s) => ({
      conversations: s.conversations.map((c) => {
        if (c.id !== conversationId) return c;
        const msgs = [...c.messages];
        for (let i = msgs.length - 1; i >= 0; i--) {
          if (msgs[i].role === 'assistant' && msgs[i].toolCalls) {
            msgs[i] = {
              ...msgs[i],
              toolCalls: [...(msgs[i].toolCalls ?? []), toolCall],
            };
            break;
          }
        }
        return { ...c, messages: msgs, updatedAt: Date.now() };
      }),
    }));
  },

  updateToolCallStatus: (conversationId, toolName, update) => {
    set((s) => ({
      conversations: s.conversations.map((c) => {
        if (c.id !== conversationId) return c;
        const msgs = [...c.messages];
        for (let i = msgs.length - 1; i >= 0; i--) {
          const msg = msgs[i];
          if (msg.role === 'assistant' && msg.toolCalls) {
            const toolCalls = msg.toolCalls.map((tc) =>
              tc.tool === toolName && tc.status === 'calling'
                ? { ...tc, ...update }
                : tc,
            );
            msgs[i] = { ...msg, toolCalls };
            break;
          }
        }
        return { ...c, messages: msgs, updatedAt: Date.now() };
      }),
    }));
  },

  setStreaming: (streaming) => {
    set({ isStreaming: streaming });
  },

  setConversationId: (oldId, newId) => {
    set((s) => ({
      conversations: s.conversations.map((c) =>
        c.id === oldId ? { ...c, id: newId } : c,
      ),
      activeConversationId:
        s.activeConversationId === oldId ? newId : s.activeConversationId,
    }));
  },

  toggleSidebar: () => {
    set((s) => ({ sidebarOpen: !s.sidebarOpen }));
  },
}));

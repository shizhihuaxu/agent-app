import { useCallback, useRef } from 'react';
import { useAppStore } from '../store';
import { sendChatSSE } from '../services/api';
import type { Message, ToolCallInfo } from '../types';

export function useChat() {
  const {
    activeConversationId,
    isStreaming,
    createConversation,
    addMessage,
    updateLastAssistantMessage,
    addToolCall,
    updateToolCallStatus,
    setStreaming,
    setConversationId,
  } = useAppStore();

  const abortRef = useRef<AbortController | null>(null);

  const sendMessage = useCallback(
    async (content: string) => {
      if (isStreaming) return;

      let convId = activeConversationId;
      if (!convId) {
        convId = createConversation();
      }

      const userMsg: Message = {
        id: `msg-${Date.now()}`,
        role: 'user',
        content,
        timestamp: Date.now(),
      };
      addMessage(convId, userMsg);

      setStreaming(true);
      abortRef.current = new AbortController();

      let serverConvId: string | null = null;

      try {
        await sendChatSSE(
          { conversation_id: convId, message: content },
          (event, data) => {
            const cid = serverConvId ?? convId!;

            switch (event) {
              case 'thinking': {
                addMessage(cid, {
                  id: `msg-${Date.now()}-thinking`,
                  role: 'thinking',
                  content: (data.content as string) ?? '',
                  timestamp: Date.now(),
                });
                break;
              }
              case 'tool_call': {
                const tc: ToolCallInfo = {
                  tool: data.tool as string,
                  params: data.params as Record<string, unknown>,
                  status: 'calling',
                };
                const existing = useAppStore.getState().conversations.find(
                  (c) => c.id === cid,
                );
                const lastMsg = existing?.messages[existing.messages.length - 1];
                if (lastMsg?.role === 'assistant' && lastMsg.toolCalls) {
                  addToolCall(cid, tc);
                } else {
                  addMessage(cid, {
                    id: `msg-${Date.now()}-tools`,
                    role: 'assistant',
                    content: '',
                    toolCalls: [tc],
                    timestamp: Date.now(),
                  });
                }
                break;
              }
              case 'tool_result': {
                const status = data.status === 'success' ? 'success' : 'error';
                updateToolCallStatus(cid, data.tool as string, {
                  status: status as ToolCallInfo['status'],
                  summary: data.summary as string | undefined,
                  error: data.error as string | undefined,
                });
                break;
              }
              case 'answer': {
                addMessage(cid, {
                  id: `msg-${Date.now()}-answer`,
                  role: 'assistant',
                  content: (data.content as string) ?? '',
                  timestamp: Date.now(),
                });
                break;
              }
              case 'error': {
                addMessage(cid, {
                  id: `msg-${Date.now()}-error`,
                  role: 'assistant',
                  content: `⚠️ ${(data.content as string) ?? '发生错误'}`,
                  timestamp: Date.now(),
                });
                break;
              }
              case 'done': {
                if (data.conversation_id && data.conversation_id !== convId) {
                  serverConvId = data.conversation_id as string;
                  setConversationId(convId!, serverConvId);
                }
                break;
              }
            }
          },
          abortRef.current.signal,
        );
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          const cid = serverConvId ?? convId;
          addMessage(cid, {
            id: `msg-${Date.now()}-err`,
            role: 'assistant',
            content: `⚠️ 请求失败：${(err as Error).message}`,
            timestamp: Date.now(),
          });
        }
      } finally {
        setStreaming(false);
        abortRef.current = null;
      }
    },
    [
      activeConversationId,
      isStreaming,
      createConversation,
      addMessage,
      updateLastAssistantMessage,
      addToolCall,
      updateToolCallStatus,
      setStreaming,
      setConversationId,
    ],
  );

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  return { sendMessage, stopStreaming, isStreaming };
}

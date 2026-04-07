import { useEffect, useRef } from 'react';
import { useConversation } from '../hooks/useConversation';
import { useAppStore } from '../store';
import { MessageBubble } from './MessageBubble';
import { InputBar } from './InputBar';

export function ChatWindow() {
  const { activeConversation } = useConversation();
  const isStreaming = useAppStore((s) => s.isStreaming);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConversation?.messages]);

  if (!activeConversation) {
    return <EmptyState />;
  }

  const messages = activeConversation.messages;

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-4 py-6">
          {messages.length === 0 && (
            <div className="text-center text-gray-400 mt-20">
              <BotIcon />
              <p className="mt-4 text-lg font-medium text-gray-600">有什么可以帮助你的？</p>
              <p className="mt-1 text-sm">输入问题开始对话，我会调用工具帮你查询数据</p>
            </div>
          )}
          {messages.map((msg) => (
            <MessageBubble key={msg.id} message={msg} />
          ))}
          {isStreaming && messages.length > 0 && (
            <div className="flex justify-start mb-4">
              <div className="flex items-center gap-1.5 px-3 py-2 text-gray-400">
                <span className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-pulse" />
                <span className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-pulse" style={{ animationDelay: '300ms' }} />
                <span className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-pulse" style={{ animationDelay: '600ms' }} />
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>
      <InputBar />
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center px-4">
          <BotIcon />
          <h2 className="mt-6 text-xl font-semibold text-gray-700">
            欢迎使用 Agent App
          </h2>
          <p className="mt-2 text-sm text-gray-500 max-w-md">
            我是智能数据助手，可以帮助你查询和分析业务数据。
            <br />
            在左侧创建新对话开始使用。
          </p>
        </div>
      </div>
      <InputBar />
    </div>
  );
}

function BotIcon() {
  return (
    <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 mx-auto">
      <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round"
          d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5
             0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0
             00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0
             00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18
             2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375
             3.375 0 00-2.456 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0
             00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394
             1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z" />
      </svg>
    </div>
  );
}

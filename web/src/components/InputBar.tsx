import { useState, useRef, useCallback } from 'react';
import { useChat } from '../hooks/useChat';

export function InputBar() {
  const [input, setInput] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { sendMessage, stopStreaming, isStreaming } = useChat();

  const handleSubmit = useCallback(() => {
    const text = input.trim();
    if (!text || isStreaming) return;
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    sendMessage(text);
  }, [input, isStreaming, sendMessage]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 160) + 'px';
  };

  return (
    <div className="border-t border-gray-200 bg-white px-4 py-3">
      <div className="max-w-3xl mx-auto flex items-end gap-3">
        <div className="flex-1 relative">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={handleInput}
            onKeyDown={handleKeyDown}
            placeholder="请输入您的问题..."
            rows={1}
            disabled={isStreaming}
            className="w-full resize-none rounded-xl border border-gray-300 bg-gray-50
                       px-4 py-3 pr-12 text-sm leading-relaxed
                       placeholder:text-gray-400
                       focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent
                       disabled:opacity-60 disabled:cursor-not-allowed
                       transition-shadow"
          />
        </div>
        {isStreaming ? (
          <button
            onClick={stopStreaming}
            className="shrink-0 w-10 h-10 flex items-center justify-center rounded-xl
                       bg-red-500 text-white hover:bg-red-600 transition-colors shadow-sm"
            title="停止"
          >
            <StopIcon />
          </button>
        ) : (
          <button
            onClick={handleSubmit}
            disabled={!input.trim()}
            className="shrink-0 w-10 h-10 flex items-center justify-center rounded-xl
                       bg-blue-600 text-white hover:bg-blue-700 transition-colors shadow-sm
                       disabled:opacity-40 disabled:cursor-not-allowed"
            title="发送"
          >
            <SendIcon />
          </button>
        )}
      </div>
    </div>
  );
}

function SendIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round"
        d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0
           013.269 20.876L5.999 12zm0 0h7.5" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  );
}

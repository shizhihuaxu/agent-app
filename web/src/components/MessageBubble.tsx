import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Message } from '../types';
import { ToolCallCard } from './ToolCallCard';

interface MessageBubbleProps {
  message: Message;
}

export function MessageBubble({ message }: MessageBubbleProps) {
  if (message.role === 'thinking') {
    return (
      <div className="flex justify-start mb-4">
        <div className="flex items-center gap-2 px-4 py-2 text-sm text-gray-500 italic">
          <ThinkingDots />
          <span>{message.content}</span>
        </div>
      </div>
    );
  }

  if (message.role === 'user') {
    return (
      <div className="flex justify-end mb-4">
        <div className="max-w-[75%] px-4 py-3 rounded-2xl rounded-tr-sm bg-blue-600 text-white shadow-sm">
          <p className="text-sm leading-relaxed whitespace-pre-wrap">{message.content}</p>
        </div>
      </div>
    );
  }

  // assistant
  const hasToolCalls = message.toolCalls && message.toolCalls.length > 0;
  const hasContent = message.content && message.content.trim().length > 0;

  if (!hasToolCalls && !hasContent) return null;

  return (
    <div className="flex justify-start mb-4">
      <div className="max-w-[80%]">
        {hasToolCalls && (
          <div className="mb-2">
            {message.toolCalls!.map((tc, i) => (
              <ToolCallCard key={`${tc.tool}-${i}`} toolCall={tc} />
            ))}
          </div>
        )}
        {hasContent && (
          <div className="px-4 py-3 rounded-2xl rounded-tl-sm bg-white border border-gray-200 shadow-sm">
            <div className="prose prose-sm prose-gray max-w-none
                            prose-table:border prose-table:border-gray-200
                            prose-th:bg-gray-50 prose-th:px-3 prose-th:py-2
                            prose-td:px-3 prose-td:py-2 prose-td:border-t prose-td:border-gray-100
                            prose-pre:bg-gray-900 prose-pre:text-gray-100
                            prose-code:text-pink-600 prose-code:before:content-none prose-code:after:content-none">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {message.content}
              </ReactMarkdown>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ThinkingDots() {
  return (
    <span className="flex gap-1">
      <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
      <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
      <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
    </span>
  );
}

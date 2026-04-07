import { useConversation } from '../hooks/useConversation';
import { useAppStore } from '../store';

export function Sidebar() {
  const {
    conversations,
    activeConversationId,
    createConversation,
    setActiveConversation,
    deleteConversation,
  } = useConversation();

  const isStreaming = useAppStore((s) => s.isStreaming);

  return (
    <aside className="flex flex-col h-full bg-gray-900 text-gray-100">
      <div className="p-4 border-b border-gray-700">
        <button
          onClick={() => createConversation()}
          disabled={isStreaming}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5
                     rounded-lg border border-gray-600 text-sm font-medium
                     hover:bg-gray-800 transition-colors
                     disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <PlusIcon />
          <span>新对话</span>
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-2">
        {conversations.length === 0 && (
          <p className="text-center text-gray-500 text-sm mt-8 px-4">
            暂无对话，点击上方按钮开始
          </p>
        )}
        {conversations.map((conv) => (
          <div
            key={conv.id}
            onClick={() => setActiveConversation(conv.id)}
            className={`group flex items-center mx-2 px-3 py-2.5 rounded-lg cursor-pointer
                        text-sm transition-colors ${
                          conv.id === activeConversationId
                            ? 'bg-gray-700 text-white'
                            : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
                        }`}
          >
            <ChatIcon />
            <span className="ml-3 flex-1 truncate">{conv.title}</span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                deleteConversation(conv.id);
              }}
              className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400
                         transition-opacity"
              title="删除对话"
            >
              <TrashIcon />
            </button>
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-gray-700 text-xs text-gray-500 text-center">
        Agent App · Powered by DeepSeek
      </div>
    </aside>
  );
}

function PlusIcon() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round"
        d="M8.625 12a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H8.25m4.125 0a.375.375 0 1 1-.75 0
           .375.375 0 0 1 .75 0Zm0 0H12m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0h-.375M21
           12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 0 1-2.555-.337A5.972 5.972 0 0 1 5.41
           20.97a5.969 5.969 0 0 1-.474-.065 4.48 4.48 0 0 0 .978-2.025c.09-.457-.133-.901-.467-1.226C3.93
           16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25Z" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round"
        d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16
           19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772
           5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114
           1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964
           51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
    </svg>
  );
}

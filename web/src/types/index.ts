export interface ToolCallInfo {
  tool: string;
  params: Record<string, unknown>;
  status: 'calling' | 'success' | 'error';
  summary?: string;
  error?: string;
}

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'thinking' | 'tool';
  content: string;
  toolCalls?: ToolCallInfo[];
  timestamp: number;
}

export interface Conversation {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
  updatedAt: number;
}

export interface SSEEvent {
  event: 'thinking' | 'tool_call' | 'tool_result' | 'answer' | 'error' | 'done';
  data: Record<string, unknown>;
}

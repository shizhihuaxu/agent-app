export interface ChatRequest {
  conversation_id?: string;
  message: string;
}

export interface ToolInfo {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  endpoint: { url: string; method: string };
}

export async function fetchTools(): Promise<ToolInfo[]> {
  const res = await fetch('/api/tools');
  if (!res.ok) throw new Error(`Failed to fetch tools: ${res.status}`);
  const data = await res.json();
  return data.tools;
}

export async function reloadTools(): Promise<{ success: boolean; tools: string[] }> {
  const res = await fetch('/api/tools/reload', { method: 'POST' });
  if (!res.ok) throw new Error(`Failed to reload tools: ${res.status}`);
  return res.json();
}

export type SSECallback = (event: string, data: Record<string, unknown>) => void;

/**
 * Send a chat message via POST and read SSE stream from the response body.
 * Standard EventSource only supports GET, so we use fetch + ReadableStream.
 */
export async function sendChatSSE(
  request: ChatRequest,
  onEvent: SSECallback,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
    signal,
  });

  if (!res.ok) {
    throw new Error(`Chat request failed: ${res.status}`);
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error('No response body');

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    let currentEvent = '';
    for (const line of lines) {
      if (line.startsWith('event: ')) {
        currentEvent = line.slice(7).trim();
      } else if (line.startsWith('data: ') && currentEvent) {
        try {
          const data = JSON.parse(line.slice(6));
          onEvent(currentEvent, data);
        } catch {
          // skip malformed JSON
        }
        currentEvent = '';
      }
    }
  }
}

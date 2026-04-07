import { getConfig } from '../config/app.js';
import { chatCompletion } from '../llm/client.js';
import type { ChatMessage, ToolCall } from '../llm/types.js';
import { toolRegistry } from '../tools/registry.js';
import { executeHttpTool } from '../tools/http-tool.js';
import { conversationMemory } from '../conversation/memory.js';
import {
  getOrCreateConversation,
  addUserMessage,
  addAssistantMessage,
  addToolResult,
  getMessages,
} from '../conversation/manager.js';
import { logger } from '../logger.js';
import { RequestTracer, type Trace } from '../tracer.js';
import { recordUsage } from '../stats/usage-stats.js';
import { getActiveModel } from '../llm/models.js';

export interface AgentEvent {
  event: 'thinking' | 'tool_call' | 'tool_result' | 'answer' | 'error' | 'done';
  data: Record<string, unknown>;
}

export type AgentEventCallback = (event: AgentEvent) => void;

export async function runAgent(
  userMessage: string,
  conversationId?: string,
  onEvent?: AgentEventCallback,
): Promise<{ conversationId: string; answer: string; trace: Trace }> {
  const config = getConfig();
  const conversation = getOrCreateConversation(conversationId);
  const cid = conversation.id;

  const tracer = new RequestTracer(cid, userMessage);

  addUserMessage(cid, userMessage);
  onEvent?.({ event: 'thinking', data: { content: '正在分析您的问题...' } });

  const toolSchemas = toolRegistry.getToolSchemas();
  let finalAnswer = '';

  for (let round = 0; round < config.MAX_TOOL_ROUNDS; round++) {
    const messages = getMessages(cid);

    let response;
    try {
      response = await chatCompletion(messages, toolSchemas);
    } catch (err) {
      const errMsg = `LLM 调用失败: ${(err as Error).message}`;
      logger.error({ err }, errMsg);
      onEvent?.({ event: 'error', data: { content: errMsg } });
      finalAnswer = '抱歉，AI 服务暂时不可用，请稍后重试。';
      break;
    }

    tracer.addLLMStep({
      model: getActiveModel().model,
      inputTokens: response.usage.inputTokens,
      outputTokens: response.usage.outputTokens,
      durationMs: response.usage.durationMs,
    });

    if (response.type === 'answer') {
      finalAnswer = response.content;
      addAssistantMessage(cid, finalAnswer);
      onEvent?.({ event: 'answer', data: { content: finalAnswer } });
      break;
    }

    // response.type === 'tool_calls'
    addAssistantMessage(cid, response.content, response.calls);

    const toolResults = await executeToolCalls(cid, response.calls, onEvent, tracer);
    conversationMemory.incrementToolCallCount(cid, response.calls.length);

    if (round === config.MAX_TOOL_ROUNDS - 1) {
      finalAnswer = buildPartialAnswer(toolResults);
      addAssistantMessage(cid, finalAnswer);
      onEvent?.({
        event: 'answer',
        data: { content: finalAnswer },
      });
    }
  }

  const trace = tracer.finish();
  try {
    recordUsage(trace);
  } catch (err) {
    logger.warn({ err }, 'Failed to record usage stats');
  }
  onEvent?.({ event: 'done', data: { conversation_id: cid } });
  return { conversationId: cid, answer: finalAnswer, trace };
}

async function executeToolCalls(
  conversationId: string,
  calls: ToolCall[],
  onEvent?: AgentEventCallback,
  tracer?: RequestTracer,
): Promise<{ name: string; result: string }[]> {
  const results: { name: string; result: string }[] = [];

  const tasks = calls.map(async (call) => {
    const toolName = call.function.name;
    const tool = toolRegistry.get(toolName);

    let args: Record<string, unknown>;
    try {
      args = JSON.parse(call.function.arguments);
    } catch {
      logger.warn(`Invalid tool call arguments for ${toolName}: ${call.function.arguments}`);
      const errContent = JSON.stringify({ error: '参数解析失败，请重试' });
      addToolResult(conversationId, call.id, errContent);
      return { name: toolName, result: errContent };
    }

    onEvent?.({
      event: 'tool_call',
      data: { tool: toolName, params: args },
    });

    if (!tool) {
      const errContent = JSON.stringify({ error: `未知工具: ${toolName}` });
      addToolResult(conversationId, call.id, errContent);
      onEvent?.({
        event: 'tool_result',
        data: { tool: toolName, status: 'error', error: `未知工具: ${toolName}` },
      });
      return { name: toolName, result: errContent };
    }

    const execResult = await executeHttpTool(tool, args);

    logger.info({
      type: 'tool_call',
      tool: toolName,
      params: args,
      httpStatus: execResult.httpStatus,
      durationMs: execResult.durationMs,
      success: execResult.success,
    });

    tracer?.addToolStep({
      tool: toolName,
      params: args,
      httpStatus: execResult.httpStatus,
      durationMs: execResult.durationMs,
      error: execResult.error,
    });

    const resultContent = execResult.success
      ? JSON.stringify(execResult.data)
      : JSON.stringify({ error: execResult.error });

    addToolResult(conversationId, call.id, resultContent);

    const summary = execResult.success
      ? summarizeResult(execResult.data)
      : execResult.error ?? '调用失败';

    onEvent?.({
      event: 'tool_result',
      data: {
        tool: toolName,
        status: execResult.success ? 'success' : 'error',
        summary,
      },
    });

    return { name: toolName, result: resultContent };
  });

  const settled = await Promise.all(tasks);
  results.push(...settled);
  return results;
}

function summarizeResult(data: unknown): string {
  if (Array.isArray(data)) {
    return `返回 ${data.length} 条记录`;
  }
  if (data && typeof data === 'object') {
    const keys = Object.keys(data);
    return `返回数据包含 ${keys.length} 个字段`;
  }
  return '已返回结果';
}

function buildPartialAnswer(
  toolResults: { name: string; result: string }[],
): string {
  const parts = toolResults.map(
    (r) => `工具 ${r.name} 的结果: ${r.result}`,
  );
  return `已达到最大工具调用轮次，以下是已获取的数据：\n${parts.join('\n')}`;
}

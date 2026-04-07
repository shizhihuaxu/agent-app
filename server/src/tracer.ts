import { v4 as uuidv4 } from 'uuid';
import { logger } from './logger.js';

export interface TraceStep {
  type: 'llm_call' | 'tool_call';
  model?: string;
  tool?: string;
  params?: Record<string, unknown>;
  input_tokens?: number;
  output_tokens?: number;
  http_status?: number;
  duration_ms: number;
  error?: string;
}

export interface Trace {
  trace_id: string;
  conversation_id: string;
  user_message: string;
  steps: TraceStep[];
  total_duration_ms: number;
  total_tokens: number;
}

export class RequestTracer {
  readonly traceId: string;
  readonly conversationId: string;
  readonly userMessage: string;
  private steps: TraceStep[] = [];
  private startTime: number;
  private totalInputTokens = 0;
  private totalOutputTokens = 0;

  constructor(conversationId: string, userMessage: string) {
    this.traceId = uuidv4();
    this.conversationId = conversationId;
    this.userMessage = userMessage;
    this.startTime = Date.now();
  }

  addLLMStep(step: {
    model: string;
    inputTokens?: number;
    outputTokens?: number;
    durationMs: number;
  }): void {
    this.steps.push({
      type: 'llm_call',
      model: step.model,
      input_tokens: step.inputTokens,
      output_tokens: step.outputTokens,
      duration_ms: step.durationMs,
    });
    this.totalInputTokens += step.inputTokens ?? 0;
    this.totalOutputTokens += step.outputTokens ?? 0;
  }

  addToolStep(step: {
    tool: string;
    params: Record<string, unknown>;
    httpStatus?: number;
    durationMs: number;
    error?: string;
  }): void {
    this.steps.push({
      type: 'tool_call',
      tool: step.tool,
      params: step.params,
      http_status: step.httpStatus,
      duration_ms: step.durationMs,
      error: step.error,
    });
  }

  finish(): Trace {
    const trace: Trace = {
      trace_id: this.traceId,
      conversation_id: this.conversationId,
      user_message: this.userMessage,
      steps: this.steps,
      total_duration_ms: Date.now() - this.startTime,
      total_tokens: this.totalInputTokens + this.totalOutputTokens,
    };

    logger.info({ trace }, 'request trace completed');
    return trace;
  }
}

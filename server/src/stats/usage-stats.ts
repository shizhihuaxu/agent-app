import { getDb } from '../storage/database.js';
import type { Trace } from '../tracer.js';
import { logger } from '../logger.js';

const MODEL_COST_PER_MILLION: Record<string, { input: number; output: number }> = {
  'deepseek-chat': { input: 0.27, output: 1.10 },
  'deepseek-reasoner': { input: 0.55, output: 2.19 },
  'gpt-4o': { input: 2.50, output: 10.00 },
  'gpt-4o-mini': { input: 0.15, output: 0.60 },
  'claude-3-5-sonnet': { input: 3.00, output: 15.00 },
};

function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const pricing = MODEL_COST_PER_MILLION[model];
  if (!pricing) return 0;
  return (inputTokens * pricing.input + outputTokens * pricing.output) / 1_000_000;
}

export function recordUsage(trace: Trace): void {
  const db = getDb();

  let totalInput = 0;
  let totalOutput = 0;
  let toolCallCount = 0;
  let model = '';

  for (const step of trace.steps) {
    if (step.type === 'llm_call') {
      totalInput += step.input_tokens ?? 0;
      totalOutput += step.output_tokens ?? 0;
      if (step.model) model = step.model;
    } else if (step.type === 'tool_call') {
      toolCallCount++;
    }
  }

  db.prepare(
    `INSERT INTO usage_stats
       (conversation_id, trace_id, model, input_tokens, output_tokens, total_tokens, tool_calls, duration_ms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    trace.conversation_id,
    trace.trace_id,
    model,
    totalInput,
    totalOutput,
    totalInput + totalOutput,
    toolCallCount,
    trace.total_duration_ms,
  );

  logger.debug({
    traceId: trace.trace_id,
    model,
    tokens: totalInput + totalOutput,
    cost: estimateCostUsd(model, totalInput, totalOutput).toFixed(6),
  }, 'usage recorded');
}

export interface UsageSummary {
  totalRequests: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  totalToolCalls: number;
  totalDurationMs: number;
  estimatedCostUsd: number;
  byModel: {
    model: string;
    requests: number;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    estimatedCostUsd: number;
  }[];
}

export function getUsageSummary(options?: {
  since?: string;
  until?: string;
  conversationId?: string;
}): UsageSummary {
  const db = getDb();

  let whereClause = '1=1';
  const params: unknown[] = [];

  if (options?.since) {
    whereClause += ' AND created_at >= ?';
    params.push(options.since);
  }
  if (options?.until) {
    whereClause += ' AND created_at <= ?';
    params.push(options.until);
  }
  if (options?.conversationId) {
    whereClause += ' AND conversation_id = ?';
    params.push(options.conversationId);
  }

  const totals = db.prepare(`
    SELECT
      COUNT(*) as total_requests,
      COALESCE(SUM(input_tokens), 0) as total_input_tokens,
      COALESCE(SUM(output_tokens), 0) as total_output_tokens,
      COALESCE(SUM(total_tokens), 0) as total_tokens,
      COALESCE(SUM(tool_calls), 0) as total_tool_calls,
      COALESCE(SUM(duration_ms), 0) as total_duration_ms
    FROM usage_stats WHERE ${whereClause}
  `).get(...params) as {
    total_requests: number;
    total_input_tokens: number;
    total_output_tokens: number;
    total_tokens: number;
    total_tool_calls: number;
    total_duration_ms: number;
  };

  const byModel = db.prepare(`
    SELECT
      model,
      COUNT(*) as requests,
      COALESCE(SUM(input_tokens), 0) as input_tokens,
      COALESCE(SUM(output_tokens), 0) as output_tokens,
      COALESCE(SUM(total_tokens), 0) as total_tokens
    FROM usage_stats WHERE ${whereClause}
    GROUP BY model ORDER BY total_tokens DESC
  `).all(...params) as {
    model: string;
    requests: number;
    input_tokens: number;
    output_tokens: number;
    total_tokens: number;
  }[];

  let totalCost = 0;
  const byModelResult = byModel.map((row) => {
    const cost = estimateCostUsd(row.model, row.input_tokens, row.output_tokens);
    totalCost += cost;
    return {
      model: row.model,
      requests: row.requests,
      inputTokens: row.input_tokens,
      outputTokens: row.output_tokens,
      totalTokens: row.total_tokens,
      estimatedCostUsd: Math.round(cost * 1_000_000) / 1_000_000,
    };
  });

  return {
    totalRequests: totals.total_requests,
    totalInputTokens: totals.total_input_tokens,
    totalOutputTokens: totals.total_output_tokens,
    totalTokens: totals.total_tokens,
    totalToolCalls: totals.total_tool_calls,
    totalDurationMs: totals.total_duration_ms,
    estimatedCostUsd: Math.round(totalCost * 1_000_000) / 1_000_000,
    byModel: byModelResult,
  };
}

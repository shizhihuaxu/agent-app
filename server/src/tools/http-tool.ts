import axios, { AxiosError } from 'axios';
import type { ToolDefinition } from './registry.js';
import { logger } from '../logger.js';

function getNestedValue(obj: unknown, path: string): unknown {
  return path.split('.').reduce((current: any, key) => current?.[key], obj);
}

function applyResponseMapping(
  data: unknown,
  mapping: ToolDefinition['responseMapping'],
): unknown {
  if (!mapping) return data;

  let result = data;

  if (mapping.extractPath) {
    result = getNestedValue(result, mapping.extractPath);
  }

  if (mapping.maxItems && Array.isArray(result)) {
    result = result.slice(0, mapping.maxItems);
  }

  return result;
}

function resolveAuth(
  tool: ToolDefinition,
): { headers?: Record<string, string>; params?: Record<string, string> } {
  if (!tool.auth) return {};

  const items = Array.isArray(tool.auth) ? tool.auth : [tool.auth];
  const headers: Record<string, string> = {};
  const params: Record<string, string> = {};

  for (const item of items) {
    const value = process.env[item.envVar];
    if (!value) {
      logger.warn(`Missing env var ${item.envVar} for tool ${tool.name}`);
      continue;
    }
    if (item.location === 'header') {
      headers[item.keyName] = value;
    } else {
      params[item.keyName] = value;
    }
  }

  return {
    ...(Object.keys(headers).length > 0 && { headers }),
    ...(Object.keys(params).length > 0 && { params }),
  };
}

export interface ToolExecutionResult {
  success: boolean;
  data?: unknown;
  error?: string;
  httpStatus?: number;
  durationMs: number;
}

export async function executeHttpTool(
  tool: ToolDefinition,
  args: Record<string, unknown>,
): Promise<ToolExecutionResult> {
  const startTime = Date.now();
  const auth = resolveAuth(tool);

  const requestConfig: Record<string, unknown> = {
    url: tool.endpoint.url,
    method: tool.endpoint.method,
    timeout: tool.endpoint.timeout,
    headers: {
      'Content-Type': 'application/json',
      ...tool.endpoint.headers,
      ...auth.headers,
    },
  };

  const defaultParams = tool.endpoint.defaultParams;

  if (tool.endpoint.method === 'GET') {
    requestConfig.params = { ...defaultParams, ...args, ...auth.params };
  } else {
    requestConfig.data = args;
    requestConfig.params = { ...defaultParams, ...auth.params };
  }

  const attempt = async (retry: boolean): Promise<ToolExecutionResult> => {
    try {
      const response = await axios(requestConfig as any);
      const mapped = applyResponseMapping(response.data, tool.responseMapping);

      return {
        success: true,
        data: mapped,
        httpStatus: response.status,
        durationMs: Date.now() - startTime,
      };
    } catch (err) {
      if (retry && err instanceof AxiosError && err.code === 'ECONNABORTED') {
        logger.warn(`Tool ${tool.name} timed out, retrying...`);
        return attempt(false);
      }

      const axiosErr = err instanceof AxiosError ? err : null;
      const status = axiosErr?.response?.status;
      let errorMsg: string;

      if (status && status >= 400 && status < 500) {
        const detail = axiosErr?.response?.data;
        errorMsg = `请求错误 (${status}): ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`;
      } else if (status && status >= 500) {
        errorMsg = '后端服务异常，请稍后重试';
      } else if (axiosErr?.code === 'ECONNABORTED') {
        errorMsg = '该服务暂时不可用（请求超时）';
      } else {
        errorMsg = `工具调用失败: ${(err as Error).message}`;
      }

      logger.error({ tool: tool.name, status, error: (err as Error).message }, 'Tool execution failed');

      return {
        success: false,
        error: errorMsg,
        httpStatus: status,
        durationMs: Date.now() - startTime,
      };
    }
  };

  return attempt(true);
}

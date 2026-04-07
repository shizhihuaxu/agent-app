import { useState } from 'react';
import type { ToolCallInfo } from '../types';

interface ToolCallCardProps {
  toolCall: ToolCallInfo;
}

export function ToolCallCard({ toolCall }: ToolCallCardProps) {
  const [expanded, setExpanded] = useState(false);

  const statusConfig = {
    calling: { icon: <SpinnerIcon />, label: '调用中...', color: 'text-blue-500' },
    success: { icon: <CheckIcon />, label: toolCall.summary ?? '成功', color: 'text-green-600' },
    error: { icon: <ErrorIcon />, label: toolCall.error ?? '失败', color: 'text-red-500' },
  };

  const status = statusConfig[toolCall.status];

  return (
    <div className="my-1.5 rounded-lg border border-gray-200 bg-gray-50 text-sm overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2 px-3 py-2 hover:bg-gray-100 transition-colors text-left"
      >
        <span className={status.color}>{status.icon}</span>
        <span className="font-medium text-gray-700">{toolCall.tool}</span>
        <span className={`ml-auto text-xs ${status.color}`}>{status.label}</span>
        <ChevronIcon expanded={expanded} />
      </button>

      {expanded && (
        <div className="px-3 pb-3 border-t border-gray-200">
          <div className="mt-2">
            <p className="text-xs font-medium text-gray-500 mb-1">参数</p>
            <pre className="text-xs bg-white rounded p-2 border border-gray-100 overflow-x-auto">
              {JSON.stringify(toolCall.params, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

function SpinnerIcon() {
  return (
    <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
    </svg>
  );
}

function ErrorIcon() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round"
        d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0
           2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697
           16.126zM12 15.75h.007v.008H12v-.008z" />
    </svg>
  );
}

function ChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg
      className={`w-3.5 h-3.5 text-gray-400 transition-transform ${expanded ? 'rotate-180' : ''}`}
      fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
    </svg>
  );
}

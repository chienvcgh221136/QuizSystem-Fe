import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import type { TutorStepEvent } from '../../../api/services';

export interface TutorStepTraceProps {
  steps: TutorStepEvent[];
  isRunning: boolean;
}

/**
 * Hiển thị các bước xử lý trực tiếp (`data-buoc`) từ server:
 * đang chạy hiện đầy đủ từng bước, khi hoàn tất tự thu gọn thành 1 dòng tóm tắt bấm mở lại được.
 */
export const TutorStepTrace: React.FC<TutorStepTraceProps> = ({ steps, isRunning }) => {
  const [expandedAfterDone, setExpandedAfterDone] = useState(false);

  if (steps.length === 0) return null;

  const isExpanded = isRunning || expandedAfterDone;
  const lastStep = steps[steps.length - 1];
  const hasError = steps.some((s) => s.status === 'error');
  const totalMs = steps.reduce((acc, s) => acc + (s.elapsedMs || 0), 0);

  return (
    <div
      className="rounded-xl border border-slate-200/90 bg-slate-50/90 px-2.5 py-1.5 text-[11.5px] text-slate-600"
      aria-live="polite"
    >
      <button
        type="button"
        onClick={() => setExpandedAfterDone((prev) => !prev)}
        disabled={isRunning}
        className="w-full flex items-center justify-between gap-2 text-left font-medium text-slate-700 disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
      >
        <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
          {isRunning ? (
            <Loader2 size={12} className="shrink-0 animate-spin text-primary" aria-hidden="true" />
          ) : hasError ? (
            <AlertCircle size={12} className="shrink-0 text-red-500" aria-hidden="true" />
          ) : (
            <CheckCircle2 size={12} className="shrink-0 text-emerald-600" aria-hidden="true" />
          )}
          <span className="truncate">
            {isRunning
              ? lastStep.label || 'Đang xử lý...'
              : `${steps.length} bước xử lý${totalMs > 0 ? ` · ${totalMs < 1000 ? `${totalMs}ms` : `${(totalMs / 1000).toFixed(1)}s`}` : ''}`}
          </span>
        </span>
        {!isRunning && (
          <span className="shrink-0 text-slate-400">
            {isExpanded ? <ChevronUp size={13} aria-hidden="true" /> : <ChevronDown size={13} aria-hidden="true" />}
          </span>
        )}
      </button>

      {isExpanded && (
        <ul className="mt-1.5 pt-1.5 border-t border-slate-200/70 space-y-1">
          {steps.map((step) => (
            <li key={step.stepId} className="flex items-start justify-between gap-2 leading-snug">
              <span className="inline-flex items-start gap-1.5 min-w-0">
                {step.status === 'running' ? (
                  <Loader2 size={11} className="mt-0.5 shrink-0 animate-spin text-primary" aria-hidden="true" />
                ) : step.status === 'error' ? (
                  <AlertCircle size={11} className="mt-0.5 shrink-0 text-red-500" aria-hidden="true" />
                ) : (
                  <CheckCircle2 size={11} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
                )}
                <span className="min-w-0 break-words">
                  <strong className="font-semibold text-slate-700">{step.label}</strong>
                  {step.summary ? <span className="text-slate-500"> — {step.summary}</span> : null}
                </span>
              </span>
              {step.elapsedMs > 0 && step.status !== 'running' && (
                <span className="shrink-0 text-[10.5px] text-slate-400 tabular-nums">
                  {step.elapsedMs < 1000 ? `${step.elapsedMs}ms` : `${(step.elapsedMs / 1000).toFixed(1)}s`}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

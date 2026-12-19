import React from 'react';
import { BookOpen, CheckCircle2, Clock } from 'lucide-react';

export interface ExamOverviewStripProps {
  total: number;
  passedCount: number;
  failedCount: number;
  pendingCount: number;
  isAssignedScope: boolean;
}

export const ExamOverviewStrip: React.FC<ExamOverviewStripProps> = ({
  total,
  passedCount,
  failedCount,
  pendingCount,
  isAssignedScope,
}) => (
  <div
    className="grid grid-cols-3 gap-2 sm:gap-3 w-full lg:w-auto lg:min-w-[400px]"
    aria-label="Tổng quan tiến độ đề thi"
  >
    {/* Total */}
    <div className="rounded-xl bg-white/95 border border-slate-200/80 px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2.5 min-w-0">
      <div className="flex items-center gap-2 sm:contents">
        <div
          className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <BookOpen size={15} strokeWidth={2} />
        </div>
        <span className="sm:hidden text-base font-extrabold text-[#172033] leading-none tabular-nums">
          {total}
        </span>
      </div>
      <div className="min-w-0">
        <div className="text-[11px] font-semibold text-slate-500 leading-tight whitespace-nowrap">
          {isAssignedScope ? 'Được giao' : 'Tổng số đề'}
        </div>
        <div className="hidden sm:block text-lg font-extrabold text-[#172033] leading-tight tabular-nums">
          {total}
        </div>
      </div>
    </div>

    {/* Passed */}
    <div className="rounded-xl bg-white/95 border border-emerald-200/75 px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-[0_1px_2px_rgba(16,185,129,0.05)] flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2.5 min-w-0">
      <div className="flex items-center gap-2 sm:contents">
        <div
          className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <CheckCircle2 size={15} strokeWidth={2} />
        </div>
        <span className="sm:hidden text-base font-extrabold text-emerald-700 leading-none tabular-nums">
          {passedCount}
        </span>
      </div>
      <div className="min-w-0">
        <div className="text-[11px] font-semibold text-slate-500 leading-tight whitespace-nowrap">
          Đề đạt
        </div>
        <div className="hidden sm:flex items-baseline gap-1.5 min-w-0">
          <span className="text-lg font-extrabold text-emerald-700 leading-tight tabular-nums">
            {passedCount}
          </span>
          {failedCount > 0 && (
            <span
              className="text-[10.5px] font-semibold text-red-600 truncate tabular-nums"
              title={`${failedCount} đề chưa đạt`}
            >
              · {failedCount} chưa đạt
            </span>
          )}
        </div>
      </div>
    </div>

    {/* Pending / Uncompleted */}
    <div className="rounded-xl bg-white/95 border border-amber-200/75 px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-[0_1px_2px_rgba(245,158,11,0.05)] flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2.5 min-w-0">
      <div className="flex items-center gap-2 sm:contents">
        <div
          className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <Clock size={15} strokeWidth={2} />
        </div>
        <span className="sm:hidden text-base font-extrabold text-amber-700 leading-none tabular-nums">
          {pendingCount}
        </span>
      </div>
      <div className="min-w-0">
        <div className="text-[11px] font-semibold text-slate-500 leading-tight whitespace-nowrap">
          Chưa xong
        </div>
        <div className="hidden sm:block text-lg font-extrabold text-amber-700 leading-tight tabular-nums">
          {pendingCount}
        </div>
      </div>
    </div>
  </div>
);

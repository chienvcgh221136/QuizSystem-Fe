import React from 'react';

export interface ExamCardSkeletonProps {
  count?: number;
}

export const ExamCardSkeleton: React.FC<ExamCardSkeletonProps> = ({ count = 3 }) => (
  <div
    className="qc-av-skeleton-grid"
    role="status"
    aria-label="Đang tải danh sách đề thi"
  >
    {Array.from({ length: count }, (_, idx) => (
      <div
        key={idx}
        className="bg-surface-card border border-slate-200/85 rounded-[18px] p-5 flex flex-col gap-3.5 animate-pulse"
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="w-11 h-11 rounded-[12px] bg-slate-200/80" />
          <div className="w-20 h-6 rounded-full bg-slate-200/80" />
        </div>

        <div className="flex flex-col gap-2">
          <div className="w-20 h-5 rounded-full bg-slate-200/75" />
          <div className="w-11/12 h-4 rounded bg-slate-200/85" />
          <div className="w-3/4 h-4 rounded bg-slate-200/70" />
        </div>

        <div className="rounded-xl bg-slate-100/90 border border-slate-200/60 px-3.5 py-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <div className="w-18 h-2.5 rounded bg-slate-200/75" />
              <div className="w-14 h-5 rounded bg-slate-200/85" />
            </div>
            <div className="w-11 h-5 rounded-full bg-slate-200/80" />
          </div>
          <div className="w-full h-2 rounded-full bg-slate-200/80" />
        </div>

        <div className="mt-auto flex flex-col gap-3">
          <div className="pt-3 border-t border-slate-100 flex items-center gap-3.5">
            <div className="w-14 h-3.5 rounded bg-slate-200/75" />
            <div className="w-14 h-3.5 rounded bg-slate-200/75" />
            <div className="w-12 h-3.5 rounded bg-slate-200/75" />
          </div>

          <div className="flex items-center gap-2">
            <div className="flex-1 h-[40px] rounded-xl bg-slate-200/85" />
            <div className="w-20 h-[40px] rounded-xl bg-slate-100" />
          </div>
        </div>
      </div>
    ))}
    <span className="sr-only">Đang tải danh sách đề thi có sẵn...</span>
  </div>
);

import React from 'react';

export interface ExamScoreProps {
  score: number;
  maxScore: number;
  scorePct: number;
  textClass: string;
  barClass: string;
  passed: boolean | null;
}

export const ExamScore: React.FC<ExamScoreProps> = ({
  score,
  maxScore,
  scorePct,
  textClass,
  barClass,
  passed,
}) => {
  const clampedPct = Math.min(100, Math.max(0, scorePct));
  const visualWidth = clampedPct > 0 ? `${Math.max(clampedPct, 4)}%` : '0%';

  const surfaceToneClass =
    passed === false
      ? 'bg-gradient-to-br from-red-50/80 to-rose-50/45 border-red-200/70'
      : passed === true
        ? 'bg-gradient-to-br from-emerald-50/80 to-teal-50/45 border-emerald-200/75'
        : 'bg-slate-50/95 border-slate-200/80';

  const pctBadgeToneClass =
    passed === false
      ? 'bg-red-100/90 text-red-700 border-red-200/80'
      : passed === true
        ? 'bg-emerald-100/90 text-emerald-800 border-emerald-200/80'
        : 'bg-slate-200/75 text-slate-700 border-slate-300/60';

  const enhancedBarClass =
    barClass === 'bg-red-500'
      ? 'bg-gradient-to-r from-red-500 to-rose-500'
      : barClass === 'bg-emerald-500'
        ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
        : barClass === 'bg-sky-500'
          ? 'bg-gradient-to-r from-sky-500 to-blue-500'
          : barClass;

  return (
    <div className={`rounded-xl border px-3.5 py-2.5 ${surfaceToneClass}`}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="min-w-0">
          <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
            Điểm gần nhất
          </span>
          <div className="flex items-baseline gap-1 mt-0.5 tabular-nums">
            <span
              className={`text-[25px] font-extrabold leading-none tracking-[-0.03em] ${textClass}`}
            >
              {score}
            </span>
            <span className="text-[13px] font-semibold text-slate-400">/{maxScore}</span>
          </div>
        </div>
        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-extrabold tabular-nums shrink-0 ${pctBadgeToneClass}`}
        >
          {clampedPct}%
        </span>
      </div>

      <div
        className="h-2 w-full rounded-full bg-white/90 ring-1 ring-inset ring-slate-200/85 overflow-hidden"
        role="progressbar"
        aria-label={`Mức điểm ${clampedPct}%`}
        aria-valuenow={clampedPct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={`qc-av-progress-fill h-full rounded-full ${enhancedBarClass}`}
          style={{ width: visualWidth }}
        />
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import type { ChartBlockData, ChartDatum, ComparisonBlockData } from '../../utils/richVisualParsers';

const CHART_PALETTE = [
  '#1B8F3D', // primary emerald
  '#0284C7', // sky-600
  '#D97706', // amber-600
  '#6366F1', // indigo-500
  '#E11D48', // rose-600
  '#0D9488', // teal-600
];

export const ComparisonCardBlock: React.FC<{ data: ComparisonBlockData }> = ({ data }) => (
  <div className="my-2 first:mt-0 last:mb-0 rounded-xl border border-surface-border bg-surface-card overflow-hidden">
    {data.title && (
      <div className="px-3 py-1.5 bg-slate-50 border-b border-surface-border text-[12px] font-bold text-slate-800">
        {data.title}
      </div>
    )}
    <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-surface-border">
      <div className="p-2.5 space-y-2 bg-emerald-50/30">
        <div className="inline-flex items-center rounded-md bg-emerald-100/90 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
          {data.leftTitle}
        </div>
        <dl className="space-y-1.5">
          {data.rows.map((row, idx) => (
            <div key={`l-${idx}`} className="text-[12px] leading-snug">
              <dt className="font-semibold text-slate-500 text-[11px]">{row.label}</dt>
              <dd className="text-slate-800 break-words">{row.left}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="p-2.5 space-y-2 bg-sky-50/30">
        <div className="inline-flex items-center rounded-md bg-sky-100/90 px-2 py-0.5 text-[11px] font-bold text-sky-800">
          {data.rightTitle}
        </div>
        <dl className="space-y-1.5">
          {data.rows.map((row, idx) => (
            <div key={`r-${idx}`} className="text-[12px] leading-snug">
              <dt className="font-semibold text-slate-500 text-[11px]">{row.label}</dt>
              <dd className="text-slate-800 break-words">{row.right}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  </div>
);

export const TutorChartBlock: React.FC<{ data: ChartBlockData }> = ({ data }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const unitSuffix = data.unit ? ` ${data.unit}` : '';

  if (data.type === 'cot') {
    const maxVal = Math.max(...data.data.map((d) => d.value), 1);
    const rowHeight = 32;
    const labelWidth = 112;
    const chartWidth = 220;
    const valueWidth = 48;
    const totalWidth = labelWidth + chartWidth + valueWidth;
    const totalHeight = Math.max(data.data.length * rowHeight + 8, 44);

    return (
      <figure className="my-2 first:mt-0 last:mb-0 rounded-xl border border-surface-border bg-surface-card p-3 space-y-2">
        <figcaption className="text-[12px] font-bold text-slate-800">{data.title}</figcaption>
        <svg
          viewBox={`0 0 ${totalWidth} ${totalHeight}`}
          className="w-full h-auto max-w-full overflow-visible"
          role="img"
          aria-label={`${data.title}: ${data.data.map((d) => `${d.label} ${d.value}${unitSuffix}`).join(', ')}`}
        >
          {data.data.map((item, idx) => {
            const y = idx * rowHeight + 6;
            const barW = Math.max(4, (item.value / maxVal) * chartWidth);
            const color = CHART_PALETTE[idx % CHART_PALETTE.length];
            const isHovered = hoverIdx === idx;
            return (
              <g
                key={`${item.label}-${idx}`}
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
                className="cursor-default"
              >
                <text
                  x={labelWidth - 8}
                  y={y + 14}
                  textAnchor="end"
                  className="fill-slate-700 text-[11px] font-medium"
                >
                  {item.label}
                </text>
                <rect
                  x={labelWidth}
                  y={y + 2}
                  width={chartWidth}
                  height={16}
                  rx={5}
                  className="fill-slate-100"
                />
                <rect
                  x={labelWidth}
                  y={y + 2}
                  width={barW}
                  height={16}
                  rx={5}
                  fill={color}
                  opacity={hoverIdx === null || isHovered ? 0.95 : 0.45}
                />
                <text
                  x={labelWidth + chartWidth + 6}
                  y={y + 14}
                  className="fill-slate-900 text-[11px] font-bold"
                >
                  {item.value}
                  {unitSuffix}
                </text>
              </g>
            );
          })}
        </svg>
        {hoverIdx !== null && data.data[hoverIdx]?.subLabel && (
          <p className="text-[11px] text-slate-500">
            <strong className="text-slate-700">{data.data[hoverIdx].subLabel}:</strong>{' '}
            {data.data[hoverIdx].value}
            {unitSuffix}
          </p>
        )}
      </figure>
    );
  }

  if (data.type === 'tron') {
    const total = Math.max(
      data.data.reduce((sum, d) => sum + d.value, 0),
      1
    );
    const radius = 44;
    const circumference = 2 * Math.PI * radius;
    const slices = data.data.reduce<
      Array<{ item: ChartDatum; idx: number; dashLen: number; offset: number; color: string }>
    >((acc, item, idx) => {
      const prevLen = acc.length > 0 ? acc[acc.length - 1].offset + acc[acc.length - 1].dashLen : 0;
      const dashLen = (item.value / total) * circumference;
      acc.push({
        item,
        idx,
        dashLen,
        offset: prevLen,
        color:
          item.label.toLowerCase().includes('chưa')
            ? '#D97706'
            : item.label.toLowerCase().includes('chủ')
              ? '#1B8F3D'
              : CHART_PALETTE[idx % CHART_PALETTE.length],
      });
      return acc;
    }, []);

    return (
      <figure className="my-2 first:mt-0 last:mb-0 rounded-xl border border-surface-border bg-surface-card p-3 space-y-2">
        <figcaption className="text-[12px] font-bold text-slate-800">{data.title}</figcaption>
        <div className="flex flex-wrap items-center gap-4">
          <svg
            viewBox="0 0 120 120"
            className="w-28 h-28 shrink-0"
            role="img"
            aria-label={`${data.title}: ${data.data.map((d) => `${d.label} ${d.value}${unitSuffix}`).join(', ')}`}
          >
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke="#e2e8f0"
              strokeWidth="16"
            />
            {slices.map((s) => (
              <circle
                key={`${s.item.label}-${s.idx}`}
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke={s.color}
                strokeWidth={hoverIdx === s.idx ? '19' : '16'}
                strokeDasharray={`${s.dashLen} ${circumference - s.dashLen}`}
                strokeDashoffset={-s.offset}
                transform="rotate(-90 60 60)"
                opacity={hoverIdx === null || hoverIdx === s.idx ? 1 : 0.45}
                onMouseEnter={() => setHoverIdx(s.idx)}
                onMouseLeave={() => setHoverIdx(null)}
                className="transition-all duration-150"
              />
            ))}
            <text
              x="60"
              y="57"
              textAnchor="middle"
              className="fill-slate-900 text-[15px] font-extrabold"
            >
              {total}
            </text>
            <text
              x="60"
              y="72"
              textAnchor="middle"
              className="fill-slate-500 text-[9.5px] font-medium"
            >
              {data.unit || 'tổng'}
            </text>
          </svg>

          <ul className="flex-1 min-w-[140px] space-y-1.5 text-[12px]">
            {slices.map((s) => {
              const pct = Math.round((s.item.value / total) * 100);
              return (
                <li
                  key={`leg-${s.idx}`}
                  onMouseEnter={() => setHoverIdx(s.idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                  className="flex items-center justify-between gap-2 text-slate-700 cursor-default"
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: s.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{s.item.label}</span>
                  </span>
                  <span className="font-bold text-slate-900 whitespace-nowrap">
                    {s.item.value} ({pct}%)
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </figure>
    );
  }

  // tien-do: biểu đồ đường / miền tiến độ
  const width = 360;
  const height = 148;
  const padL = 32;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxVal = data.unit === '%' ? 100 : Math.max(...data.data.map((d) => d.value), 10);
  const stepX = data.data.length > 1 ? plotW / (data.data.length - 1) : plotW / 2;

  const points = data.data.map((d, idx) => ({
    x: padL + (data.data.length > 1 ? idx * stepX : plotW / 2),
    y: padT + plotH - (Math.min(d.value, maxVal) / maxVal) * plotH,
    d,
    idx,
  }));

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(' ');
  const areaPath =
    points.length > 1
      ? `M ${points[0].x},${padT + plotH} L ${points.map((p) => `${p.x},${p.y}`).join(' L ')} L ${points[points.length - 1].x},${padT + plotH} Z`
      : '';

  return (
    <figure className="my-2 first:mt-0 last:mb-0 rounded-xl border border-surface-border bg-surface-card p-3 space-y-1.5">
      <figcaption className="text-[12px] font-bold text-slate-800">{data.title}</figcaption>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto max-w-full"
        role="img"
        aria-label={`${data.title}: ${data.data.map((d) => `${d.label} ${d.value}${unitSuffix}`).join(', ')}`}
      >
        {[0, 0.5, 1].map((ratio) => {
          const y = padT + plotH * (1 - ratio);
          return (
            <g key={ratio}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="#e2e8f0"
                strokeDasharray={ratio === 0 ? undefined : '3 3'}
              />
              <text
                x={padL - 6}
                y={y + 3.5}
                textAnchor="end"
                className="fill-slate-400 text-[9.5px]"
              >
                {Math.round(maxVal * ratio)}
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill="#1B8F3D" opacity="0.1" />}
        {points.length > 1 && (
          <polyline
            fill="none"
            stroke="#1B8F3D"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polylinePoints}
          />
        )}

        {points.map((p) => (
          <g
            key={`pt-${p.idx}`}
            onMouseEnter={() => setHoverIdx(p.idx)}
            onMouseLeave={() => setHoverIdx(null)}
            className="cursor-default"
          >
            <circle
              cx={p.x}
              cy={p.y}
              r={hoverIdx === p.idx ? 5.5 : 3.8}
              fill="#ffffff"
              stroke="#1B8F3D"
              strokeWidth="2.2"
            />
            <text
              x={p.x}
              y={height - 8}
              textAnchor="middle"
              className="fill-slate-500 text-[9.5px]"
            >
              {p.d.label}
            </text>
          </g>
        ))}
      </svg>
      {hoverIdx !== null && data.data[hoverIdx] && (
        <p className="text-[11px] text-slate-600">
          <strong className="text-slate-800">
            {data.data[hoverIdx].subLabel || data.data[hoverIdx].label}:
          </strong>{' '}
          {data.data[hoverIdx].value}
          {unitSuffix}
        </p>
      )}
    </figure>
  );
};

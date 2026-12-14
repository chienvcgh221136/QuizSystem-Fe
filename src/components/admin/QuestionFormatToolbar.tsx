import React, { useState } from 'react';
import {
  Bold,
  Italic,
  Code,
  FileCode2,
  List,
  Table2,
  Sigma,
  Subscript,
  Superscript,
  HelpCircle,
} from 'lucide-react';
import type { MarkdownFormatAction } from '../../utils/markdownInsert';

export interface QuestionFormatToolbarProps {
  mode: 'block' | 'inline';
  onAction: (action: MarkdownFormatAction) => void;
  disabled?: boolean;
  targetLabel?: string;
  showHelpToggle?: boolean;
}

interface ToolbarItem {
  action: MarkdownFormatAction;
  label: string;
  title: string;
  content: React.ReactNode;
  blockOnly?: boolean;
  dividerBefore?: boolean;
}

const TOOLBAR_ITEMS: ToolbarItem[] = [
  {
    action: 'bold',
    label: 'Chữ đậm',
    title: 'In đậm (**text**) — Ctrl+B',
    content: <Bold size={13} aria-hidden="true" />,
  },
  {
    action: 'italic',
    label: 'Chữ nghiêng',
    title: 'In nghiêng (*text*) — Ctrl+I',
    content: <Italic size={13} aria-hidden="true" />,
  },
  {
    action: 'sub',
    label: 'Chỉ số dưới',
    title: 'Chỉ số dưới (H<sub>2</sub>O)',
    content: <Subscript size={13} aria-hidden="true" />,
  },
  {
    action: 'sup',
    label: 'Chỉ số trên',
    title: 'Chỉ số trên (x<sup>2</sup>)',
    content: <Superscript size={13} aria-hidden="true" />,
  },
  {
    action: 'inlineCode',
    label: 'Mã nội tuyến',
    title: 'Mã nội tuyến (`code`) — Ctrl+E',
    content: <Code size={13} aria-hidden="true" />,
    dividerBefore: true,
  },
  {
    action: 'codeBlock',
    label: 'Khối mã nguồn',
    title: 'Chèn khối mã có highlight (```python ... ```)',
    content: (
      <span className="inline-flex items-center gap-1">
        <FileCode2 size={13} aria-hidden="true" />
        <span className="hidden sm:inline text-[11px] font-semibold">Code</span>
      </span>
    ),
    blockOnly: true,
  },
  {
    action: 'inlineMath',
    label: 'Công thức inline',
    title: 'Công thức toán cùng dòng ($x^2$) — Ctrl+M',
    content: (
      <span className="inline-flex items-center gap-0.5 font-mono text-[11px] font-bold">
        <Sigma size={12} aria-hidden="true" />
        <span>x</span>
      </span>
    ),
    dividerBefore: true,
  },
  {
    action: 'fraction',
    label: 'Phân số LaTeX',
    title: 'Chèn phân số ($\\frac{a}{b}$)',
    content: <span className="font-mono text-[11px] font-bold leading-none">a/b</span>,
  },
  {
    action: 'blockMath',
    label: 'Công thức khối',
    title: 'Chèn công thức toán căn giữa ($$...$$)',
    content: <span className="font-mono text-[11px] font-bold leading-none">$$</span>,
    blockOnly: true,
  },
  {
    action: 'bulletList',
    label: 'Danh sách',
    title: 'Chèn danh sách gạch đầu dòng (- mục)',
    content: <List size={13} aria-hidden="true" />,
    blockOnly: true,
    dividerBefore: true,
  },
  {
    action: 'table',
    label: 'Bảng dữ liệu',
    title: 'Chèn bảng Markdown 2 cột',
    content: <Table2 size={13} aria-hidden="true" />,
    blockOnly: true,
  },
];

export const QuestionFormatToolbar: React.FC<QuestionFormatToolbarProps> = ({
  mode,
  onAction,
  disabled = false,
  targetLabel,
  showHelpToggle = false,
}) => {
  const [showHelp, setShowHelp] = useState(false);

  const visibleItems = TOOLBAR_ITEMS.filter((item) => mode === 'block' || !item.blockOnly);

  return (
    <div className="space-y-1.5">
      <div
        role="toolbar"
        aria-label={targetLabel ? `Thanh công cụ định dạng cho ${targetLabel}` : 'Thanh công cụ định dạng'}
        className="flex flex-wrap items-center justify-between gap-1.5 px-2 py-1.5 rounded-xl border border-surface-border bg-slate-50/90"
      >
        <div className="flex flex-wrap items-center gap-1">
          {visibleItems.map((item, idx) => (
            <React.Fragment key={item.action}>
              {item.dividerBefore && idx > 0 && (
                <span
                  aria-hidden="true"
                  className="mx-0.5 h-4 w-px bg-slate-200 hidden sm:inline-block"
                />
              )}
              <button
                type="button"
                disabled={disabled}
                title={item.title}
                aria-label={item.label}
                onMouseDown={(e) => {
                  // Prevent stealing focus so the active textarea/input keeps its selection range
                  e.preventDefault();
                }}
                onClick={() => onAction(item.action)}
                className="inline-flex items-center justify-center min-w-[28px] h-7 px-1.5 rounded-lg border border-transparent text-slate-700 hover:bg-white hover:border-slate-200 hover:text-primary active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                {item.content}
              </button>
            </React.Fragment>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {targetLabel && (
            <span className="text-[10px] font-semibold text-slate-500 px-1.5 py-0.5 rounded-md bg-white border border-slate-200/80">
              Đang chèn vào: <strong className="text-primary">{targetLabel}</strong>
            </span>
          )}
          {showHelpToggle && (
            <button
              type="button"
              onClick={() => setShowHelp((prev) => !prev)}
              aria-expanded={showHelp}
              title="Xem hướng dẫn cú pháp nhanh"
              className={`inline-flex items-center gap-1 px-2 h-7 rounded-lg text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                showHelp
                  ? 'bg-primary-light text-primary-dark border border-primary/25'
                  : 'text-slate-500 hover:text-slate-800 hover:bg-white'
              }`}
            >
              <HelpCircle size={12} aria-hidden="true" />
              <span className="hidden sm:inline">Cú pháp</span>
            </button>
          )}
        </div>
      </div>

      {showHelp && (
        <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[11px] text-slate-600 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
          <div>
            <code className="font-mono text-slate-800 bg-slate-100 px-1 rounded">**đậm**</code> ·{' '}
            <code className="font-mono text-slate-800 bg-slate-100 px-1 rounded">*nghiêng*</code> ·{' '}
            <code className="font-mono text-slate-800 bg-slate-100 px-1 rounded">`code`</code>
          </div>
          <div>
            <code className="font-mono text-slate-800 bg-slate-100 px-1 rounded">$x^2 + y^2$</code>{' '}
            (cùng dòng) ·{' '}
            <code className="font-mono text-slate-800 bg-slate-100 px-1 rounded">$$...$$</code> (khối)
          </div>
          <div>
            <code className="font-mono text-slate-800 bg-slate-100 px-1 rounded">
              H&lt;sub&gt;2&lt;/sub&gt;O
            </code>{' '}
            ·{' '}
            <code className="font-mono text-slate-800 bg-slate-100 px-1 rounded">
              m&lt;sup&gt;2&lt;/sup&gt;
            </code>
          </div>
          <div>
            Tiền tệ (<code className="font-mono text-slate-800 bg-slate-100 px-1 rounded">$50</code>) &amp;
            chỗ trống (<code className="font-mono text-slate-800 bg-slate-100 px-1 rounded">____</code>)
            tự giữ nguyên
          </div>
        </div>
      )}
    </div>
  );
};

export default QuestionFormatToolbar;

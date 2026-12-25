import React, { useMemo, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import 'katex/dist/katex.min.css';
import {
  Copy,
  Check,
  Info,
  AlertTriangle,
  Lightbulb,
  CheckCircle2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { normalizeMathMarkdown } from '../../utils/mathMarkdown';
import { remarkRichMarkdown } from '../../utils/remarkRichMarkdown';
import { remarkHighlightMark } from '../../utils/tutorMarkdown';
import { ComparisonCardBlock, TutorChartBlock } from './RichVisualBlocks';
import { parseChartBlock, parseComparisonBlock } from '../../utils/richVisualParsers';
import './MarkdownRenderer.css';

export interface MarkdownRendererProps {
  content: string;
  isStreaming?: boolean;
  inline?: boolean;
  onInternalLinkClick?: () => void;
  className?: string;
}

const REMARK_PLUGINS_DONE: React.ComponentProps<typeof Markdown>['remarkPlugins'] = [
  remarkGfm,
  remarkMath,
  remarkRichMarkdown,
  [remarkHighlightMark, { isStreaming: false }],
];
const REMARK_PLUGINS_STREAMING: React.ComponentProps<typeof Markdown>['remarkPlugins'] = [
  remarkGfm,
  remarkMath,
  remarkRichMarkdown,
  [remarkHighlightMark, { isStreaming: true }],
];
const REHYPE_PLUGINS: React.ComponentProps<typeof Markdown>['rehypePlugins'] = [
  [rehypeKatex, { throwOnError: false, strict: 'ignore', errorColor: '#64748b' }],
  [rehypeHighlight, { detect: false, ignoreMissing: true }],
];

const extractPlainText = (node: React.ReactNode): string => {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractPlainText).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractPlainText(node.props.children);
  }
  return '';
};

const MarkdownCodeBlock: React.FC<{ children: React.ReactNode; isStreaming?: boolean }> = ({
  children,
  isStreaming = false,
}) => {
  const [copied, setCopied] = useState(false);

  let language = '';
  if (React.isValidElement<{ className?: string }>(children)) {
    const cls = children.props.className ?? '';
    const langMatch = cls.match(/language-([a-zA-Z0-9_+-]+)/);
    if (langMatch) {
      language = langMatch[1];
    }
  }

  const rawCode = extractPlainText(children).replace(/\n$/, '');
  const normalizedLang = language.toLowerCase();

  if (normalizedLang === 'so-sanh' || normalizedLang === 'sosanh') {
    const parsedComparison = parseComparisonBlock(rawCode);
    if (parsedComparison) {
      return <ComparisonCardBlock data={parsedComparison} />;
    }
    if (isStreaming) {
      return (
        <div className="my-2 rounded-xl border border-surface-border bg-slate-50 px-3 py-2.5 text-[12px] text-slate-500 animate-pulse">
          Đang dựng bảng so sánh...
        </div>
      );
    }
  }

  if (normalizedLang === 'bieu-do' || normalizedLang === 'bieudo') {
    const parsedChart = parseChartBlock(rawCode);
    if (parsedChart) {
      return <TutorChartBlock data={parsedChart} />;
    }
    if (isStreaming) {
      return (
        <div className="my-2 rounded-xl border border-surface-border bg-slate-50 px-3 py-2.5 text-[12px] text-slate-500 animate-pulse">
          Đang vẽ biểu đồ thống kê...
        </div>
      );
    }
  }

  const handleCopyCode = async () => {
    if (!rawCode) return;
    try {
      await navigator.clipboard.writeText(rawCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Bỏ qua nếu trình duyệt chặn clipboard API
    }
  };

  return (
    <div className="my-2 first:mt-0 last:mb-0 rounded-lg overflow-hidden border border-slate-800 bg-slate-900 text-slate-100 max-w-full">
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-slate-950/60 border-b border-slate-800/80 text-[11px]">
        <span className="font-mono uppercase tracking-wider text-slate-400 select-none">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={() => void handleCopyCode()}
          aria-label="Sao chép đoạn mã"
          className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-400 rounded px-1 py-0.5"
        >
          {copied ? (
            <>
              <Check size={12} className="text-emerald-400" aria-hidden="true" />
              <span className="text-emerald-400 font-medium">Đã sao chép</span>
            </>
          ) : (
            <>
              <Copy size={12} aria-hidden="true" />
              <span>Sao chép</span>
            </>
          )}
        </button>
      </div>
      <pre className="qc-md-code-pre p-3 m-0 text-[12px] leading-relaxed font-mono overflow-x-auto">
        {children}
      </pre>
    </div>
  );
};

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  isStreaming = false,
  inline = false,
  onInternalLinkClick,
  className = '',
}) => {
  const preparedText = normalizeMathMarkdown(content, isStreaming);

  const components = useMemo<React.ComponentProps<typeof Markdown>['components']>(
    () => ({
      p: ({ children }) =>
        inline ? (
          <span className="whitespace-pre-wrap break-words">{children}</span>
        ) : (
          <p className="mb-1.5 last:mb-0 whitespace-pre-wrap break-words">{children}</p>
        ),
      ul: ({ children, className: ulClass }) => {
        const isTaskList = ulClass?.includes('contains-task-list');
        return (
          <ul
            className={
              isTaskList
                ? 'list-none pl-0 mb-1.5 last:mb-0 space-y-1'
                : 'list-disc pl-4 mb-1.5 last:mb-0 space-y-0.5'
            }
          >
            {children}
          </ul>
        );
      },
      ol: ({ children }) => (
        <ol className="list-decimal pl-5 mb-2 last:mb-0 space-y-1.5 marker:font-semibold marker:text-primary">
          {children}
        </ol>
      ),
      li: ({ children, className: liClass }) => {
        const isTaskItem = liClass?.includes('task-list-item');
        return (
          <li className={isTaskItem ? 'leading-relaxed flex items-start gap-1.5' : 'leading-relaxed'}>
            {children}
          </li>
        );
      },
      input: ({ type, checked }) => {
        if (type === 'checkbox') {
          return (
            <input
              type="checkbox"
              checked={Boolean(checked)}
              disabled
              readOnly
              className="mt-1 h-3.5 w-3.5 shrink-0 rounded border-slate-300 accent-primary"
            />
          );
        }
        return null;
      },
      del: ({ children }) => <del className="line-through text-slate-500">{children}</del>,
      strong: ({ children }) => <strong className="font-bold">{children}</strong>,
      em: ({ children }) => <em className="italic">{children}</em>,
      mark: ({ children }) => <mark className="qc-md-highlight">{children}</mark>,
      sub: ({ children }) => (
        <sub className="text-[0.75em] leading-none align-baseline relative -bottom-[0.2em]">
          {children}
        </sub>
      ),
      sup: ({ children }) => (
        <sup className="text-[0.75em] leading-none align-baseline relative -top-[0.38em]">
          {children}
        </sup>
      ),
      blockquote: ({ children, ...props }) => {
        const dataProps = props as Record<string, unknown>;
        const calloutVariant =
          typeof dataProps['data-callout'] === 'string' ? dataProps['data-callout'] : null;
        const calloutTitle =
          typeof dataProps['data-callout-title'] === 'string' ? dataProps['data-callout-title'] : '';

        if (calloutVariant) {
          const styleMap: Record<
            string,
            { wrap: string; title: string; icon: React.ReactNode }
          > = {
            info: {
              wrap: 'border-sky-300 bg-sky-50/80 text-slate-800',
              title: 'text-sky-800',
              icon: <Info size={14} className="shrink-0 text-sky-600" aria-hidden="true" />,
            },
            warning: {
              wrap: 'border-amber-300 bg-amber-50/85 text-slate-800',
              title: 'text-amber-800',
              icon: <AlertTriangle size={14} className="shrink-0 text-amber-600" aria-hidden="true" />,
            },
            tip: {
              wrap: 'border-emerald-300 bg-emerald-50/80 text-slate-800',
              title: 'text-emerald-800',
              icon: <Lightbulb size={14} className="shrink-0 text-emerald-600" aria-hidden="true" />,
            },
            conclusion: {
              wrap: 'border-indigo-300 bg-indigo-50/80 text-slate-800',
              title: 'text-indigo-800',
              icon: <CheckCircle2 size={14} className="shrink-0 text-indigo-600" aria-hidden="true" />,
            },
          };

          const config = styleMap[calloutVariant] ?? styleMap.info;
          return (
            <div
              className={`my-2 first:mt-0 last:mb-0 rounded-lg border border-l-[3.5px] px-3 py-2.5 ${config.wrap}`}
            >
              <div className={`flex items-center gap-1.5 text-xs font-bold mb-1 ${config.title}`}>
                {config.icon}
                <span>{calloutTitle}</span>
              </div>
              <div className="min-w-0">{children}</div>
            </div>
          );
        }

        return (
          <blockquote className="my-1.5 first:mt-0 last:mb-0 border-l-[3px] border-primary/40 bg-slate-50/80 pl-3 pr-2 py-1.5 rounded-r-md text-slate-700">
            {children}
          </blockquote>
        );
      },
      hr: () => <hr className="my-2.5 border-surface-border" />,
      img: ({ alt }) => {
        const label = typeof alt === 'string' ? alt.trim() : '';
        return (
          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[12px] border border-slate-200">
            {label ? `[Ảnh: ${label}]` : '[Ảnh đã bị ẩn vì bảo mật]'}
          </span>
        );
      },
      table: ({ children }) => (
        <div className="qc-md-table-wrap my-2 first:mt-0 last:mb-0 w-full max-w-full overflow-x-auto rounded-lg border border-surface-border bg-surface-card">
          <table className="w-full border-collapse text-left text-[12px] leading-relaxed">
            {children}
          </table>
        </div>
      ),
      thead: ({ children }) => (
        <thead className="bg-slate-50 border-b border-surface-border text-slate-900">
          {children}
        </thead>
      ),
      tbody: ({ children }) => (
        <tbody className="divide-y divide-slate-200/80">{children}</tbody>
      ),
      tr: ({ children }) => <tr className="qc-md-table-row">{children}</tr>,
      th: ({ children, style }) => (
        <th
          style={style}
          className="px-2.5 py-2 font-semibold text-slate-800 align-top whitespace-nowrap border-r border-slate-200/80 last:border-r-0"
        >
          {children}
        </th>
      ),
      td: ({ children, style }) => (
        <td
          style={style}
          className="px-2.5 py-2 text-slate-700 align-top break-words border-r border-slate-200/80 last:border-r-0"
        >
          {children}
        </td>
      ),
      h1: ({ children }) => (
        <h1 className="text-[15px] font-bold text-slate-900 mt-2.5 first:mt-0 mb-1.5 leading-snug">
          {children}
        </h1>
      ),
      h2: ({ children }) => (
        <h2 className="text-[14px] font-bold text-slate-900 mt-2 first:mt-0 mb-1 leading-snug">
          {children}
        </h2>
      ),
      h3: ({ children }) => (
        <h3 className="text-[13.5px] font-semibold text-slate-900 mt-1.5 first:mt-0 mb-1 leading-snug">
          {children}
        </h3>
      ),
      h4: ({ children }) => (
        <h4 className="text-[13px] font-semibold text-slate-800 mt-1.5 first:mt-0 mb-1 leading-snug">
          {children}
        </h4>
      ),
      pre: ({ children }) => <MarkdownCodeBlock isStreaming={isStreaming}>{children}</MarkdownCodeBlock>,
      code: ({ children, className: codeClass }) => {
        const isBlockCode = Boolean(
          codeClass && (codeClass.includes('language-') || codeClass.includes('hljs'))
        );
        if (isBlockCode) {
          return <code className={codeClass}>{children}</code>;
        }
        return (
          <code className="bg-slate-900/[0.06] text-slate-800 border border-slate-900/[0.08] px-1.5 py-[1px] rounded-[5px] text-[0.9em] font-mono [overflow-wrap:anywhere]">
            {children}
          </code>
        );
      },
      a: ({ href, children }) => {
        const rawHref = (href ?? '').trim();
        if (!rawHref) return <span>{children}</span>;

        if (/^https?:\/\//i.test(rawHref)) {
          return (
            <a
              href={rawHref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline font-bold hover:text-primary-dark break-words focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
            >
              {children}
            </a>
          );
        }

        if (rawHref.startsWith('/') || !rawHref.includes(':')) {
          let toPath = rawHref.startsWith('/') ? rawHref : `/${rawHref}`;
          if (toPath.startsWith('/exam/')) {
            const examId = toPath.split('/').pop();
            if (examId && /^\d+$/.test(examId)) {
              toPath = `/user/exams?examId=${examId}`;
            }
          }
          return (
            <Link
              to={toPath}
              onClick={onInternalLinkClick}
              className="text-primary underline font-bold hover:text-primary-dark break-words focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
            >
              {children}
            </Link>
          );
        }

        return <span>{children}</span>;
      },
    }),
    [inline, isStreaming, onInternalLinkClick]
  );

  if (inline) {
    return (
      <span className={`qc-md min-w-0 break-words ${className}`.trim()}>
        <Markdown
          remarkPlugins={isStreaming ? REMARK_PLUGINS_STREAMING : REMARK_PLUGINS_DONE}
          rehypePlugins={REHYPE_PLUGINS}
          components={components}
        >
          {preparedText}
        </Markdown>
      </span>
    );
  }

  return (
    <div className={`qc-md min-w-0 max-w-full break-words ${className}`.trim()}>
      <Markdown
        remarkPlugins={isStreaming ? REMARK_PLUGINS_STREAMING : REMARK_PLUGINS_DONE}
        rehypePlugins={REHYPE_PLUGINS}
        components={components}
      >
        {preparedText}
      </Markdown>
    </div>
  );
};

export default MarkdownRenderer;

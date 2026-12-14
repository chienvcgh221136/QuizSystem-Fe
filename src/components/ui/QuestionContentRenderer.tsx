import React, { memo, useState } from 'react';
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
import {
  normalizeQuestionMarkdown,
  type QuestionRenderVariant,
} from '../../utils/questionMarkdown';
import { remarkQuestionMarkdown } from '../../utils/remarkQuestionMarkdown';
import './MarkdownRenderer.css';
import './QuestionContentRenderer.css';

export interface QuestionContentRendererProps {
  content?: string | null;
  variant?: QuestionRenderVariant;
  allowCodeCopy?: boolean;
  className?: string;
}

type MarkdownComponents = NonNullable<React.ComponentProps<typeof Markdown>['components']>;

const BLOCK_REMARK_PLUGINS: React.ComponentProps<typeof Markdown>['remarkPlugins'] = [
  remarkGfm,
  remarkMath,
  [remarkQuestionMarkdown, { allowCallouts: true }],
];

const INLINE_REMARK_PLUGINS: React.ComponentProps<typeof Markdown>['remarkPlugins'] = [
  remarkGfm,
  remarkMath,
  [remarkQuestionMarkdown, { allowCallouts: false }],
];

const BLOCK_REHYPE_PLUGINS: React.ComponentProps<typeof Markdown>['rehypePlugins'] = [
  [rehypeKatex, { throwOnError: false, strict: 'ignore', errorColor: '#64748b' }],
  [rehypeHighlight, { detect: false, ignoreMissing: true }],
];

const INLINE_REHYPE_PLUGINS: React.ComponentProps<typeof Markdown>['rehypePlugins'] = [
  [rehypeKatex, { throwOnError: false, strict: 'ignore', errorColor: '#64748b' }],
];

const extractPlainText = (node: React.ReactNode): string => {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractPlainText).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractPlainText(node.props.children);
  }
  return '';
};

const QuestionCodeBlock: React.FC<{ children: React.ReactNode; allowCopy: boolean }> = ({
  children,
  allowCopy,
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

  const handleCopyCode = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!rawCode) return;
    try {
      await navigator.clipboard.writeText(rawCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted browser contexts
    }
  };

  return (
    <div className="my-2 first:mt-0 last:mb-0 rounded-lg overflow-hidden border border-slate-800 bg-slate-900 text-slate-100 max-w-full font-normal text-left">
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-slate-950/60 border-b border-slate-800/80 text-[11px]">
        <span className="font-mono uppercase tracking-wider text-slate-400 select-none">
          {language || 'code'}
        </span>
        {allowCopy && (
          <button
            type="button"
            onClick={(e) => void handleCopyCode(e)}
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
        )}
      </div>
      <pre className="qc-md-code-pre p-3 m-0 text-[12.5px] leading-relaxed font-mono overflow-x-auto">
        {children}
      </pre>
    </div>
  );
};

const createBlockComponents = (allowCodeCopy: boolean): MarkdownComponents => ({
  p: ({ children }) => (
    <p className="mb-2 last:mb-0 whitespace-pre-wrap break-words">{children}</p>
  ),
  ul: ({ children, className: ulClass }) => {
    const isTaskList = ulClass?.includes('contains-task-list');
    return (
      <ul
        className={
          isTaskList
            ? 'list-none pl-0 mb-2 last:mb-0 space-y-1 font-normal'
            : 'list-disc pl-5 mb-2 last:mb-0 space-y-1'
        }
      >
        {children}
      </ul>
    );
  },
  ol: ({ children }) => (
    <ol className="list-decimal pl-5 mb-2 last:mb-0 space-y-1 marker:font-semibold marker:text-primary">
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
  del: ({ children }) => <del className="line-through opacity-75">{children}</del>,
  strong: ({ children }) => <strong className="qc-q-strong font-bold">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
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
          className={`my-2 first:mt-0 last:mb-0 rounded-lg border border-l-[3.5px] px-3 py-2 font-normal ${config.wrap}`}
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
      <blockquote className="my-2 first:mt-0 last:mb-0 border-l-[3px] border-primary/40 bg-slate-50/80 pl-3 pr-2 py-1.5 rounded-r-md text-slate-700 font-normal">
        {children}
      </blockquote>
    );
  },
  hr: () => <hr className="my-2.5 border-surface-border" />,
  table: ({ children }) => (
    <div className="qc-md-table-wrap my-2 first:mt-0 last:mb-0 w-full max-w-full overflow-x-auto rounded-lg border border-surface-border bg-surface-card font-normal">
      <table className="w-full border-collapse text-left text-[12.5px] leading-relaxed">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="bg-slate-50 border-b border-surface-border text-slate-900">
      {children}
    </thead>
  ),
  tbody: ({ children }) => <tbody className="divide-y divide-slate-200/80">{children}</tbody>,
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
    <h1 className="text-[1.12em] font-bold text-inherit mt-2 first:mt-0 mb-1.5 leading-snug">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="text-[1.06em] font-bold text-inherit mt-2 first:mt-0 mb-1 leading-snug">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="text-[1.02em] font-semibold text-inherit mt-1.5 first:mt-0 mb-1 leading-snug">
      {children}
    </h3>
  ),
  h4: ({ children }) => (
    <h4 className="text-[1em] font-semibold text-inherit mt-1.5 first:mt-0 mb-1 leading-snug">
      {children}
    </h4>
  ),
  pre: ({ children }) => (
    <QuestionCodeBlock allowCopy={allowCodeCopy}>{children}</QuestionCodeBlock>
  ),
  code: ({ children, className: codeClass }) => {
    const isBlockCode = Boolean(
      codeClass && (codeClass.includes('language-') || codeClass.includes('hljs'))
    );
    if (isBlockCode) {
      return <code className={codeClass}>{children}</code>;
    }
    return (
      <code className="bg-slate-900/[0.06] text-slate-800 border border-slate-900/[0.08] px-1.5 py-[1px] rounded-[5px] text-[0.9em] font-mono font-normal [overflow-wrap:anywhere]">
        {children}
      </code>
    );
  },
  a: ({ href, children }) => {
    const rawHref = (href ?? '').trim();
    if (/^https?:\/\//i.test(rawHref)) {
      return (
        <a
          href={rawHref}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline font-semibold hover:text-primary-dark break-words focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
        >
          {children}
        </a>
      );
    }
    return <span>{children}</span>;
  },
  img: ({ alt }) => (alt ? <span>{alt}</span> : null),
});

const BLOCK_COMPONENTS_WITH_COPY = createBlockComponents(true);
const BLOCK_COMPONENTS_NO_COPY = createBlockComponents(false);

/**
 * Strictly phrasing-only components for `variant="inline"` (answer options A/B/C/D and
 * compact clamped rows): guarantees zero nested `<button>`, `<a>`, or block elements inside
 * `<button role="radio">` and `<label>`.
 */
const INLINE_COMPONENTS: MarkdownComponents = {
  p: ({ children }) => (
    <span className="qc-q-inline-p whitespace-pre-wrap break-words">{children}</span>
  ),
  strong: ({ children }) => <strong className="qc-q-strong font-bold">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  del: ({ children }) => <del className="line-through opacity-75">{children}</del>,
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
  code: ({ children }) => (
    <code className="bg-slate-900/[0.06] text-current border border-slate-900/[0.08] px-1.5 py-[1px] rounded-[5px] text-[0.9em] font-mono font-normal [overflow-wrap:anywhere]">
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <span className="inline font-mono text-[0.9em] whitespace-pre-wrap break-words">
      {children}
    </span>
  ),
  a: ({ children }) => <span>{children}</span>,
  img: ({ alt }) => (alt ? <span>{alt}</span> : null),
  blockquote: ({ children }) => <span className="italic">{children}</span>,
  ul: ({ children }) => <span className="qc-q-inline-p">{children}</span>,
  ol: ({ children }) => <span className="qc-q-inline-p">{children}</span>,
  li: ({ children }) => <span className="block">{children}</span>,
  h1: ({ children }) => <span className="qc-q-inline-p font-bold">{children}</span>,
  h2: ({ children }) => <span className="qc-q-inline-p font-bold">{children}</span>,
  h3: ({ children }) => <span className="qc-q-inline-p font-semibold">{children}</span>,
  h4: ({ children }) => <span className="qc-q-inline-p font-semibold">{children}</span>,
  h5: ({ children }) => <span className="qc-q-inline-p font-semibold">{children}</span>,
  h6: ({ children }) => <span className="qc-q-inline-p font-semibold">{children}</span>,
  table: ({ children }) => <span className="qc-q-inline-p">{children}</span>,
  thead: ({ children }) => <span>{children}</span>,
  tbody: ({ children }) => <span>{children}</span>,
  tr: ({ children }) => <span className="block">{children}</span>,
  th: ({ children }) => <span className="font-semibold mr-2">{children}</span>,
  td: ({ children }) => <span className="mr-2">{children}</span>,
  hr: () => <span>---</span>,
  input: () => null,
};

const QuestionContentRendererComponent: React.FC<QuestionContentRendererProps> = ({
  content,
  variant = 'block',
  allowCodeCopy = true,
  className = '',
}) => {
  if (!content) return null;

  const preparedText = normalizeQuestionMarkdown(content, variant);
  if (!preparedText) return null;

  if (variant === 'inline') {
    return (
      <span className={`qc-md qc-q-inline min-w-0 max-w-full break-words ${className}`.trim()}>
        <Markdown
          remarkPlugins={INLINE_REMARK_PLUGINS}
          rehypePlugins={INLINE_REHYPE_PLUGINS}
          components={INLINE_COMPONENTS}
        >
          {preparedText}
        </Markdown>
      </span>
    );
  }

  return (
    <div className={`qc-md qc-q-block min-w-0 max-w-full break-words ${className}`.trim()}>
      <Markdown
        remarkPlugins={BLOCK_REMARK_PLUGINS}
        rehypePlugins={BLOCK_REHYPE_PLUGINS}
        components={allowCodeCopy ? BLOCK_COMPONENTS_WITH_COPY : BLOCK_COMPONENTS_NO_COPY}
      >
        {preparedText}
      </Markdown>
    </div>
  );
};

export const QuestionContentRenderer = memo(QuestionContentRendererComponent);
QuestionContentRenderer.displayName = 'QuestionContentRenderer';

export default QuestionContentRenderer;

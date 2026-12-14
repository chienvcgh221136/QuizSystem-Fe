export type MarkdownFormatAction =
  | 'bold'
  | 'italic'
  | 'inlineCode'
  | 'inlineMath'
  | 'fraction'
  | 'sub'
  | 'sup'
  | 'blockMath'
  | 'codeBlock'
  | 'bulletList'
  | 'table';

export interface FormatInsertResult {
  nextValue: string;
  nextSelectionStart: number;
  nextSelectionEnd: number;
}

const wrapSelection = (
  value: string,
  start: number,
  end: number,
  prefix: string,
  suffix: string,
  placeholder: string
): FormatInsertResult => {
  const before = value.slice(0, start);
  const selected = value.slice(start, end);
  const after = value.slice(end);
  const inner = selected.length > 0 ? selected : placeholder;
  const nextValue = `${before}${prefix}${inner}${suffix}${after}`;
  const nextSelectionStart = before.length + prefix.length;
  const nextSelectionEnd = nextSelectionStart + inner.length;
  return { nextValue, nextSelectionStart, nextSelectionEnd };
};

const insertBlockTemplate = (
  value: string,
  start: number,
  end: number,
  beforeBlock: string,
  placeholder: string,
  afterBlock: string
): FormatInsertResult => {
  const before = value.slice(0, start);
  const selected = value.slice(start, end);
  const after = value.slice(end);
  const needsLeadingNewline = before.length > 0 && !before.endsWith('\n');
  const needsTrailingNewline = after.length > 0 && !after.startsWith('\n');
  const lead = needsLeadingNewline ? '\n' : '';
  const trail = needsTrailingNewline ? '\n' : '';
  const inner = selected.length > 0 ? selected : placeholder;
  const nextValue = `${before}${lead}${beforeBlock}${inner}${afterBlock}${trail}${after}`;
  const nextSelectionStart = before.length + lead.length + beforeBlock.length;
  const nextSelectionEnd = nextSelectionStart + inner.length;
  return { nextValue, nextSelectionStart, nextSelectionEnd };
};

/**
 * Applies a Markdown or LaTeX snippet/wrapper at the current cursor/selection range
 * and returns the updated text plus the new selection range so users can immediately
 * type over placeholders or keep their wrapped selection highlighted.
 */
export const applyMarkdownFormat = (
  value: string,
  rawStart: number | null | undefined,
  rawEnd: number | null | undefined,
  action: MarkdownFormatAction
): FormatInsertResult => {
  const safeStart = Math.max(0, Math.min(rawStart ?? value.length, value.length));
  const safeEnd = Math.max(safeStart, Math.min(rawEnd ?? safeStart, value.length));

  switch (action) {
    case 'bold':
      return wrapSelection(value, safeStart, safeEnd, '**', '**', 'chữ đậm');
    case 'italic':
      return wrapSelection(value, safeStart, safeEnd, '*', '*', 'chữ nghiêng');
    case 'inlineCode':
      return wrapSelection(value, safeStart, safeEnd, '`', '`', 'code');
    case 'inlineMath':
      return wrapSelection(value, safeStart, safeEnd, '$', '$', 'x^2 + 1');
    case 'fraction': {
      const selected = value.slice(safeStart, safeEnd);
      if (selected.length > 0) {
        return wrapSelection(value, safeStart, safeEnd, '$\\frac{', '}{b}$', selected);
      }
      const before = value.slice(0, safeStart);
      const after = value.slice(safeEnd);
      const snippet = '$\\frac{a}{b}$';
      const nextValue = `${before}${snippet}${after}`;
      // Select numerator `a` so admin can type immediately
      const numStart = before.length + '$\\frac{'.length;
      return { nextValue, nextSelectionStart: numStart, nextSelectionEnd: numStart + 1 };
    }
    case 'sub':
      return wrapSelection(value, safeStart, safeEnd, '<sub>', '</sub>', '2');
    case 'sup':
      return wrapSelection(value, safeStart, safeEnd, '<sup>', '</sup>', '2');
    case 'blockMath':
      return insertBlockTemplate(value, safeStart, safeEnd, '$$\n', '\\frac{a}{b} = c', '\n$$');
    case 'codeBlock':
      return insertBlockTemplate(
        value,
        safeStart,
        safeEnd,
        '```python\n',
        '# nhập mã nguồn tại đây',
        '\n```'
      );
    case 'bulletList': {
      const selected = value.slice(safeStart, safeEnd);
      if (selected.length > 0) {
        const prefixed = selected
          .split('\n')
          .map((line) => (line.trim() ? `- ${line}` : line))
          .join('\n');
        const before = value.slice(0, safeStart);
        const after = value.slice(safeEnd);
        const lead = before.length > 0 && !before.endsWith('\n') ? '\n' : '';
        const nextValue = `${before}${lead}${prefixed}${after}`;
        const nextStart = before.length + lead.length;
        return {
          nextValue,
          nextSelectionStart: nextStart,
          nextSelectionEnd: nextStart + prefixed.length,
        };
      }
      return insertBlockTemplate(value, safeStart, safeEnd, '- ', 'Mục 1', '\n- Mục 2');
    }
    case 'table':
      return insertBlockTemplate(
        value,
        safeStart,
        safeEnd,
        '| Cột 1 | Cột 2 |\n| --- | --- |\n| ',
        'Giá trị 1',
        ' | Giá trị 2 |'
      );
  }
};

/**
 * Checks whether a string likely contains Markdown or LaTeX formatting syntax
 * (used to decide whether to show an inline mini-preview underneath option inputs).
 */
export const hasFormattingSyntax = (text: string): boolean => {
  if (!text) return false;
  return (
    /\$[^$\s]/.test(text) ||
    /\\\(|\\\[/.test(text) ||
    /`[^`]+`/.test(text) ||
    /\*\*[^*]+\*\*/.test(text) ||
    /(^|[^*])\*[^*\s][^*]*\*/.test(text) ||
    /~~[^~]+~~/.test(text) ||
    /<\/?(?:sub|sup)>/i.test(text)
  );
};

/**
 * Resolves standard keyboard shortcuts (Ctrl/Cmd + B / I / E / M) to a format action.
 */
export const resolveFormatShortcut = (
  event: { ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; key: string }
): MarkdownFormatAction | null => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) {
    return null;
  }
  const key = event.key.toLowerCase();
  if (key === 'b') return 'bold';
  if (key === 'i') return 'italic';
  if (key === 'e') return 'inlineCode';
  if (key === 'm') return 'inlineMath';
  return null;
};

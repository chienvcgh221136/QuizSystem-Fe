import type { Node, Parent } from 'unist';

interface AstNode extends Node {
  type: string;
  value?: string;
  children?: AstNode[];
  data?: {
    hName?: string;
    hProperties?: Record<string, unknown>;
    [key: string]: unknown;
  };
}

/** Đúng hai dấu bằng; ba dấu trở lên (===) là đường kẻ hoặc toán tử gõ tay. */
const HIGHLIGHT_DELIMITER = /(?<!=)==(?!=)/;
const SKIP_HIGHLIGHT_NODE_TYPES = new Set(['code', 'inlineCode', 'math', 'inlineMath', 'html']);
const INCOMPLETE_MARKER_LINE = /^\s*(?:[-*+]|\d+[.)]?|#{1,6}|>|-{2,}|\*{1,3}|_+|`{1,2})\s*$/;

const makeTextNode = (value: string): AstNode => ({ type: 'text', value });
const makeMarkNode = (children: AstNode[]): AstNode => ({
  type: 'highlightMark',
  data: { hName: 'mark', hProperties: { className: ['qc-md-highlight'] } },
  children,
});

function highlightBlockChildren(node: AstNode, isStreaming: boolean): void {
  if (!Array.isArray(node.children) || SKIP_HIGHLIGHT_NODE_TYPES.has(node.type)) {
    return;
  }

  const nextChildren: AstNode[] = [];
  let inMark: AstNode[] | null = null;

  for (const child of node.children) {
    highlightBlockChildren(child, isStreaming);

    if (child.type !== 'text') {
      (inMark ?? nextChildren).push(child);
      continue;
    }

    const parts = (child.value ?? '').split(HIGHLIGHT_DELIMITER);
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i];
      if (i > 0 && inMark) {
        if (inMark.length > 0) {
          nextChildren.push(makeMarkNode(inMark));
        } else {
          nextChildren.push(makeTextNode('===='));
        }
        inMark = null;
      } else if (i > 0) {
        // `a == b` (có khoảng trắng ngay sau `==`) giữ nguyên chữ thường
        if (/^\s/.test(part) || part.length === 0) {
          nextChildren.push(makeTextNode('=='));
        } else {
          inMark = [];
        }
      }

      if (part) {
        (inMark ?? nextChildren).push(makeTextNode(part));
      }
    }
  }

  if (inMark) {
    if (isStreaming && inMark.length > 0) {
      nextChildren.push(makeMarkNode(inMark));
    } else {
      nextChildren.push(makeTextNode('=='), ...inMark);
    }
  }

  node.children = nextChildren;
}

/**
 * Plugin remark bút nhớ (`butNho`): biến `==chữ quan trọng==` thành `<mark class="qc-md-highlight">`.
 * Không đụng code/math, bỏ qua `===` và `a == b`. Khi `isStreaming` = true, tự đóng vệt tô đang viết dở.
 */
export function remarkHighlightMark({ isStreaming = false }: { isStreaming?: boolean } = {}) {
  return (tree: Parent) => {
    highlightBlockChildren(tree as AstNode, isStreaming);
  };
}

const isEscapedAt = (text: string, index: number): boolean => {
  let backslashes = 0;
  let i = index - 1;
  while (i >= 0 && text[i] === '\\') {
    backslashes += 1;
    i -= 1;
  }
  return backslashes % 2 === 1;
};

/**
 * Cắt bỏ phần công thức KaTeX đang mở dở ở cuối đoạn (ngoài code block/inline code):
 * hỗ trợ `$$...$$`, `\[...\]`, `\(...\)`, và `$...$` (bỏ qua `\$` và tiền tệ kiểu `$100`).
 */
function trimUnclosedKatexInParagraph(text: string): string {
  if (!text) return text;

  const len = text.length;
  let i = 0;
  let inInlineCode = false;
  let inlineCodeTicks = 0;

  let openDoubleDollar = -1;
  let openSingleDollar = -1;
  let openBracketMath = -1;
  let openParenMath = -1;

  while (i < len) {
    const ch = text[i];

    // Bỏ qua inline code spans
    if (ch === '`' && !isEscapedAt(text, i)) {
      let ticks = 0;
      while (i + ticks < len && text[i + ticks] === '`') ticks += 1;
      if (!inInlineCode) {
        inInlineCode = true;
        inlineCodeTicks = ticks;
      } else if (ticks === inlineCodeTicks) {
        inInlineCode = false;
        inlineCodeTicks = 0;
      }
      i += ticks;
      continue;
    }

    if (inInlineCode) {
      i += 1;
      continue;
    }

    // \[ và \]
    if (ch === '\\' && !isEscapedAt(text, i) && i + 1 < len) {
      const next = text[i + 1];
      if (next === '[' && openBracketMath < 0 && openDoubleDollar < 0 && openSingleDollar < 0) {
        openBracketMath = i;
        i += 2;
        continue;
      }
      if (next === ']' && openBracketMath >= 0) {
        openBracketMath = -1;
        i += 2;
        continue;
      }
      if (next === '(' && openParenMath < 0 && openDoubleDollar < 0 && openSingleDollar < 0) {
        openParenMath = i;
        i += 2;
        continue;
      }
      if (next === ')' && openParenMath >= 0) {
        openParenMath = -1;
        i += 2;
        continue;
      }
    }

    // $$ (block math)
    if (
      ch === '$' &&
      text[i + 1] === '$' &&
      !isEscapedAt(text, i) &&
      openBracketMath < 0 &&
      openParenMath < 0 &&
      openSingleDollar < 0
    ) {
      if (openDoubleDollar < 0) {
        openDoubleDollar = i;
      } else {
        openDoubleDollar = -1;
      }
      i += 2;
      continue;
    }

    // $ đơn (inline math) — bỏ qua nếu đang ở trong $$...$$ hoặc là ký hiệu tiền tệ như `$100`
    if (ch === '$' && text[i + 1] !== '$' && !isEscapedAt(text, i) && openDoubleDollar < 0 && openBracketMath < 0 && openParenMath < 0) {
      if (openSingleDollar < 0) {
        const after = text.slice(i + 1);
        const looksLikeCurrency = /^\d[\d.,]*(?:\s|$|[.,;:!?)])/.test(after);
        const nextIsSpace = i + 1 < len && /\s/.test(text[i + 1]);
        if (!looksLikeCurrency && !nextIsSpace) {
          openSingleDollar = i;
        }
      } else {
        const prevIsSpace = i > 0 && /\s/.test(text[i - 1]);
        if (!prevIsSpace) {
          openSingleDollar = -1;
        }
      }
      i += 1;
      continue;
    }

    i += 1;
  }

  const unclosedIndices = [openDoubleDollar, openBracketMath, openParenMath, openSingleDollar].filter((idx) => idx >= 0);
  if (unclosedIndices.length === 0) {
    return text;
  }

  const cutAt = Math.min(...unclosedIndices);
  return text.slice(0, cutAt).trimEnd();
}

/**
 * Vá Markdown & KaTeX đang viết dở (`vaMarkdown`) để màn hình stream mượt, không nháy đỏ KaTeX hay vỡ bảng:
 * - Trong rào code ``` mở dở: ẩn dòng cuối chưa có `\n`.
 * - Trong bảng Markdown đang viết dở: ẩn dòng chưa đủ cột hoặc tiêu đề chưa có dòng kẻ `| --- |`.
 * - Ẩn dòng chỉ có ký hiệu đầu dòng dở dang, link `[...` / `](...` chưa đóng, tự đóng `` ` `` và `**` lẻ.
 * - Giữ cân dấu KaTeX (`$$`, `$`, `\(...\)`, `\[...\]`) ở phần ngoài code block.
 */
export function patchStreamingMarkdown(text: string): string {
  if (!text) return '';

  const lines = text.trimEnd().split('\n');
  const isFence = (line: string) => line.trimStart().startsWith('```');
  const fenceCount = lines.filter(isFence).length;
  if (fenceCount % 2 === 1) {
    if (!text.endsWith('\n')) {
      lines.pop();
    }
    return lines.join('\n');
  }

  const isTableLine = (line: string | undefined) => line?.trimStart().startsWith('|') ?? false;
  const pipeCount = (line: string) => (line.match(/\|/g) ?? []).length;

  const lastLine = lines[lines.length - 1] ?? '';
  let prevTableLine: string | undefined;
  for (let idx = lines.length - 2; idx >= 0; idx -= 1) {
    if (isTableLine(lines[idx])) {
      prevTableLine = lines[idx];
      break;
    }
  }

  if (
    isTableLine(lastLine) &&
    (!lastLine.trimEnd().endsWith('|') ||
      pipeCount(lastLine) < 2 ||
      (prevTableLine && isTableLine(lines[lines.length - 2]) && pipeCount(lastLine) < pipeCount(prevTableLine)))
  ) {
    lines.pop();
  }

  let tableStart = lines.length;
  while (tableStart > 0 && isTableLine(lines[tableStart - 1])) {
    tableStart -= 1;
  }
  const tableBlock = lines.slice(tableStart);
  if (
    tableBlock.length === 1 ||
    (tableBlock.length === 2 && !/^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/.test(tableBlock[1]))
  ) {
    lines.length = tableStart;
  }

  if (INCOMPLETE_MARKER_LINE.test(lines[lines.length - 1] ?? '')) {
    lines.pop();
  }

  let out = lines.join('\n');

  // Cân bằng KaTeX & inline markdown trên đoạn cuối ngoài code block
  const lastParagraphStart = out.lastIndexOf('\n\n') + 1;
  const prefix = lastParagraphStart > 0 ? out.slice(0, lastParagraphStart) : '';
  let lastPara = lastParagraphStart > 0 ? out.slice(lastParagraphStart) : out;

  if ((lastPara.match(/```/g) ?? []).length === 0) {
    lastPara = trimUnclosedKatexInParagraph(lastPara)
      .replace(/(?<!\\)\[[^\]\n]{0,40}$/, '')
      .replace(/\]\([^)\n]*$/, ']');
    if ((lastPara.match(/`/g) ?? []).length % 2 === 1) {
      lastPara += '`';
    }
    if ((lastPara.match(/\*\*/g) ?? []).length % 2 === 1) {
      lastPara = /\*\*$/.test(lastPara) ? lastPara.slice(0, -2) : `${lastPara.replace(/\*$/, '').trimEnd()}**`;
    }
    out = prefix + lastPara;
  } else {
    out = out
      .replace(/(?<!\\)\[[^\]\n]{0,40}$/, '')
      .replace(/\]\([^)\n]*$/, ']');
  }

  return out;
}

/**
 * Chuyển phản hồi Markdown/thẻ hệ thống/bút nhớ sang văn bản thuần sạch để sao chép clipboard (`hinhThanhChu`).
 */
export function markdownToPlainText(markdown: string): string {
  if (!markdown) return '';

  return markdown
    // Giữ nội dung bên trong bút nhớ ==...==
    .replace(/(?<!=)==(?=\S)([^\n]*?\S)==(?!=)/g, '$1')
    // Đổi thẻ đề thi / kết quả sang nhãn dễ đọc
    .replace(/\[CARD_EXAM\|(\d+)\|([^|\]]+)\|([^|\]]+)\]/g, 'Đề thi: $2 ($3)')
    .replace(/\[CARD_RESULT\|(\d+)\|([^|\]]+)\|([^|\]]+)\]/g, 'Kết quả bài thi: $2 ($3)')
    // Dọn callout & details tags
    .replace(/^>\s*\[!(NOTE|INFO|WARNING|CAUTION|TIP|HINT|IMPORTANT|SUMMARY|CONCLUSION)\]\s*/gim, '')
    .replace(/<\/?(?:details(?:\s+open)?|summary)>/gi, '')
    // Dọn markdown link [label](url) -> label (url) hoặc label
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    // Dọn heading, bold, italic, strikethrough
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

interface MarkdownSegment {
  type: 'code' | 'text';
  content: string;
}

const isEscaped = (text: string, index: number): boolean => {
  let backslashes = 0;
  let i = index - 1;
  while (i >= 0 && text[i] === '\\') {
    backslashes += 1;
    i -= 1;
  }
  return backslashes % 2 === 1;
};

/**
 * Splits Markdown into code segments (fenced blocks & inline code spans) and plain text segments
 * so math normalization never touches anything inside code.
 */
const splitCodeAndText = (rawText: string): MarkdownSegment[] => {
  const segments: MarkdownSegment[] = [];
  const len = rawText.length;
  let textStart = 0;
  let i = 0;

  const pushText = (end: number) => {
    if (end > textStart) {
      segments.push({ type: 'text', content: rawText.slice(textStart, end) });
    }
  };

  while (i < len) {
    const atLineStart = i === 0 || rawText[i - 1] === '\n';

    // Check for fenced code block (``` or ~~~) at line start (up to 3 leading spaces)
    if (atLineStart) {
      let j = i;
      while (j < len && j - i < 3 && rawText[j] === ' ') {
        j += 1;
      }
      const fenceChar = rawText[j];
      if (fenceChar === '`' || fenceChar === '~') {
        let fenceLen = 0;
        while (j + fenceLen < len && rawText[j + fenceLen] === fenceChar) {
          fenceLen += 1;
        }
        // Per CommonMark: info string on backtick fence cannot contain backticks
        const lineEndIdx = rawText.indexOf('\n', j + fenceLen);
        const infoString =
          lineEndIdx === -1
            ? rawText.slice(j + fenceLen)
            : rawText.slice(j + fenceLen, lineEndIdx);

        if (fenceLen >= 3 && (fenceChar === '~' || !infoString.includes('`'))) {
          pushText(i);
          if (lineEndIdx === -1) {
            segments.push({ type: 'code', content: rawText.slice(i) });
            return segments;
          }

          // Search for closing fence line
          let scan = lineEndIdx + 1;
          let closeEnd = len;
          while (scan < len) {
            const nextNl = rawText.indexOf('\n', scan);
            const currentLineEnd = nextNl === -1 ? len : nextNl;
            const line = rawText.slice(scan, currentLineEnd).replace(/\r$/, '');
            const trimmedStart = line.replace(/^ {0,3}/, '');
            if (
              trimmedStart.startsWith(fenceChar.repeat(fenceLen)) &&
              /^[`~]*[ \t]*$/.test(trimmedStart) &&
              trimmedStart.trim().split('').every((ch) => ch === fenceChar)
            ) {
              closeEnd = nextNl === -1 ? len : nextNl + 1;
              break;
            }
            if (nextNl === -1) break;
            scan = nextNl + 1;
          }

          segments.push({ type: 'code', content: rawText.slice(i, closeEnd) });
          i = closeEnd;
          textStart = i;
          continue;
        }
      }
    }

    // Check for inline code span (`...`)
    if (rawText[i] === '`' && !isEscaped(rawText, i)) {
      let tickLen = 0;
      while (i + tickLen < len && rawText[i + tickLen] === '`') {
        tickLen += 1;
      }

      // Find matching run of exact tickLen backticks
      let scan = i + tickLen;
      let matchedEnd = -1;
      while (scan < len) {
        if (rawText[scan] === '`') {
          let closeLen = 0;
          while (scan + closeLen < len && rawText[scan + closeLen] === '`') {
            closeLen += 1;
          }
          if (closeLen === tickLen) {
            matchedEnd = scan + closeLen;
            break;
          }
          scan += closeLen;
          continue;
        }
        scan += 1;
      }

      if (matchedEnd !== -1) {
        pushText(i);
        segments.push({ type: 'code', content: rawText.slice(i, matchedEnd) });
        i = matchedEnd;
        textStart = i;
        continue;
      }

      // Unclosed inline backticks (e.g. during streaming): protect until end of line
      const nlIdx = rawText.indexOf('\n', i + tickLen);
      const safeEnd = nlIdx === -1 ? len : nlIdx;
      pushText(i);
      segments.push({ type: 'code', content: rawText.slice(i, safeEnd) });
      i = safeEnd;
      textStart = i;
      continue;
    }

    i += 1;
  }

  pushText(len);
  return segments;
};

const findUnescapedSequence = (text: string, seq: string, fromIndex: number): number => {
  let idx = text.indexOf(seq, fromIndex);
  while (idx !== -1) {
    if (!isEscaped(text, idx)) {
      return idx;
    }
    idx = text.indexOf(seq, idx + 1);
  }
  return -1;
};

const isInsideTableRow = (text: string, index: number): boolean => {
  const lineStart = text.lastIndexOf('\n', index - 1) + 1;
  const prefix = text.slice(lineStart, index);
  return /^[ \t]*\|/.test(prefix);
};

const normalizeDelimitersInText = (text: string): string => {
  let out = '';
  let i = 0;
  const len = text.length;

  while (i < len) {
    // Preserve already-delimited $$...$$ blocks without touching their interior (e.g. \\[4pt])
    if (text[i] === '$' && text[i + 1] === '$' && !isEscaped(text, i)) {
      const closeIdx = findUnescapedSequence(text, '$$', i + 2);
      if (closeIdx !== -1) {
        const inner = text.slice(i + 2, closeIdx);
        if (inner.includes('\n') && !isInsideTableRow(text, i)) {
          const trimmed = inner.trim();
          if (trimmed.length > 0) {
            const lineStart = text.lastIndexOf('\n', i - 1) + 1;
            const beforeOnLine = text.slice(lineStart, i);
            const indentMatch = /^[ \t]*$/.test(beforeOnLine) ? beforeOnLine : '';
            const needsLeadingNewline = out.length > 0 && !out.endsWith('\n') && indentMatch === '';
            const nextChar = text[closeIdx + 2];
            const needsTrailingNewline = nextChar !== undefined && nextChar !== '\n' && nextChar !== '\r';
            out += `${needsLeadingNewline ? '\n' : ''}$$\n${indentMatch}${trimmed}\n${indentMatch}$$${needsTrailingNewline ? '\n' : ''}`;
            i = closeIdx + 2;
            continue;
          }
        }
        out += text.slice(i, closeIdx + 2);
        i = closeIdx + 2;
        continue;
      }
      out += '$$';
      i += 2;
      continue;
    }

    // Convert \[...\] -> display math ($$...$$) or inline math inside table rows
    if (text[i] === '\\' && text[i + 1] === '[' && !isEscaped(text, i)) {
      const closeIdx = findUnescapedSequence(text, '\\]', i + 2);
      if (closeIdx !== -1) {
        const inner = text.slice(i + 2, closeIdx).trim();
        if (inner.length > 0) {
          if (isInsideTableRow(text, i) && !inner.includes('\n')) {
            out += `$${inner}$`;
          } else {
            const lineStart = text.lastIndexOf('\n', i - 1) + 1;
            const beforeOnLine = text.slice(lineStart, i);
            const indentMatch = /^[ \t]*$/.test(beforeOnLine) ? beforeOnLine : '';
            const needsLeadingNewline = out.length > 0 && !out.endsWith('\n') && indentMatch === '';
            const nextChar = text[closeIdx + 2];
            const needsTrailingNewline = nextChar !== undefined && nextChar !== '\n' && nextChar !== '\r';
            out += `${needsLeadingNewline ? '\n' : ''}$$\n${indentMatch}${inner}\n${indentMatch}$$${needsTrailingNewline ? '\n' : ''}`;
          }
        }
        i = closeIdx + 2;
        continue;
      }
    }

    // Convert \(...\) -> inline math ($...$)
    if (text[i] === '\\' && text[i + 1] === '(' && !isEscaped(text, i)) {
      const closeIdx = findUnescapedSequence(text, '\\)', i + 2);
      if (closeIdx !== -1) {
        const inner = text.slice(i + 2, closeIdx).trim();
        if (inner.length > 0) {
          out += `$${inner}$`;
        }
        i = closeIdx + 2;
        continue;
      }
    }

    out += text[i];
    i += 1;
  }

  // Promote standalone single-line $$...$$ to multi-line $$\n...\n$$ so remark-math v6 renders display math
  const mathNormalized = out
    .split('\n')
    .map((line) => {
      const match = line.match(/^([ \t]*)\$\$((?:(?!\$\$).)+?)\$\$([ \t]*\r?)$/);
      if (!match) return line;
      const [, indent, inner] = match;
      const trimmed = inner.trim();
      if (!trimmed) return line;
      return `${indent}$$\n${indent}${trimmed}\n${indent}$$`;
    })
    .join('\n');

  // Ensure <details>/<summary> blocks outside code always have blank lines around inner content
  // so CommonMark parses Markdown, LaTeX, tables, and code inside collapsible blocks.
  return mathNormalized
    .replace(/([^\n])[ \t]*(<details(?:\s+open)?\s*>)/gi, '$1\n\n$2')
    .replace(/(<details(?:\s+open)?\s*>)[ \t]*(<summary>)/gi, '$1\n$2')
    .replace(/(<\/summary>)[ \t]*\r?\n?(?!\r?\n)/gi, '$1\n\n')
    .replace(/([^\n])[ \t]*(<\/details>)/gi, '$1\n\n$2')
    .replace(/(<\/details>)[ \t]*\r?\n?(?!\r?\n|$)/gi, '$1\n\n');
};

const escapeTrailingUnclosedDoubleDollar = (segments: MarkdownSegment[]): MarkdownSegment[] => {
  let totalCount = 0;
  let lastSegIdx = -1;
  let lastOffset = -1;

  for (let s = 0; s < segments.length; s += 1) {
    const seg = segments[s];
    if (seg.type !== 'text') continue;

    let pos = 0;
    while (pos < seg.content.length) {
      const idx = findUnescapedSequence(seg.content, '$$', pos);
      if (idx === -1) break;
      totalCount += 1;
      lastSegIdx = s;
      lastOffset = idx;
      pos = idx + 2;
    }
  }

  if (totalCount % 2 === 1 && lastSegIdx !== -1 && lastOffset !== -1) {
    return segments.map((seg, idx) => {
      if (idx !== lastSegIdx) return seg;
      return {
        ...seg,
        content:
          seg.content.slice(0, lastOffset) +
          '\\$\\$' +
          seg.content.slice(lastOffset + 2),
      };
    });
  }

  return segments;
};

/**
 * Normalizes LaTeX delimiters (\(...\), \[...\], single-line $$...$$) outside code blocks/spans
 * for remark-math + rehype-katex, and safely guards unclosed trailing block math during streaming.
 */
export const normalizeMathMarkdown = (rawText: string, isStreaming = false): string => {
  if (!rawText) return rawText;

  const segments = splitCodeAndText(rawText).map((seg) =>
    seg.type === 'text' ? { ...seg, content: normalizeDelimitersInText(seg.content) } : seg
  );

  const safeSegments = isStreaming ? escapeTrailingUnclosedDoubleDollar(segments) : segments;
  return safeSegments.map((seg) => seg.content).join('');
};

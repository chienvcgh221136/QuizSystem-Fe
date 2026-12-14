export type QuestionRenderVariant = 'block' | 'inline';

interface MarkdownSegment {
  type: 'code' | 'text';
  content: string;
  startsAtLineStart: boolean;
}

interface TextPart {
  type: 'math' | 'prose';
  content: string;
}

const VIETNAMESE_DIACRITIC_REGEX =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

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
 * Splits Markdown into code segments (fenced blocks & inline code spans) and text segments
 * so question normalization never alters anything inside code.
 */
const splitCodeAndText = (rawText: string): MarkdownSegment[] => {
  const segments: MarkdownSegment[] = [];
  const len = rawText.length;
  let textStart = 0;
  let i = 0;

  const pushText = (end: number) => {
    if (end > textStart) {
      const startsAtLineStart = textStart === 0 || rawText[textStart - 1] === '\n';
      segments.push({ type: 'text', content: rawText.slice(textStart, end), startsAtLineStart });
    }
  };

  while (i < len) {
    const atLineStart = i === 0 || rawText[i - 1] === '\n';

    // Fenced code block (``` or ~~~) at line start (up to 3 leading spaces)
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
        const lineEndIdx = rawText.indexOf('\n', j + fenceLen);
        const infoString =
          lineEndIdx === -1
            ? rawText.slice(j + fenceLen)
            : rawText.slice(j + fenceLen, lineEndIdx);

        if (fenceLen >= 3 && (fenceChar === '~' || !infoString.includes('`'))) {
          pushText(i);
          if (lineEndIdx === -1) {
            segments.push({ type: 'code', content: rawText.slice(i), startsAtLineStart: atLineStart });
            return segments;
          }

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

          segments.push({
            type: 'code',
            content: rawText.slice(i, closeEnd),
            startsAtLineStart: atLineStart,
          });
          i = closeEnd;
          textStart = i;
          continue;
        }
      }
    }

    // Inline code span (`...`)
    if (rawText[i] === '`' && !isEscaped(rawText, i)) {
      let tickLen = 0;
      while (i + tickLen < len && rawText[i + tickLen] === '`') {
        tickLen += 1;
      }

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
        segments.push({
          type: 'code',
          content: rawText.slice(i, matchedEnd),
          startsAtLineStart: atLineStart,
        });
        i = matchedEnd;
        textStart = i;
        continue;
      }

      const nlIdx = rawText.indexOf('\n', i + tickLen);
      const safeEnd = nlIdx === -1 ? len : nlIdx;
      pushText(i);
      segments.push({
        type: 'code',
        content: rawText.slice(i, safeEnd),
        startsAtLineStart: atLineStart,
      });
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

const findNextUnescapedSingleDollar = (text: string, fromIndex: number): number => {
  let idx = fromIndex;
  while (idx < text.length) {
    if (text[idx] === '\n') return -1;
    if (text[idx] === '$' && !isEscaped(text, idx)) {
      if (text[idx + 1] === '$') {
        // Encountered a $$ delimiter before a single closing $
        return -1;
      }
      return idx;
    }
    idx += 1;
  }
  return -1;
};

const isInsideTableRow = (text: string, index: number): boolean => {
  const lineStart = text.lastIndexOf('\n', index - 1) + 1;
  const prefix = text.slice(lineStart, index);
  return /^[ \t]*\|/.test(prefix);
};

/**
 * Removes LaTeX text macros (\text{...}, \mathrm{...}, \mbox{...}, \operatorname{...})
 * so Vietnamese diacritic checks don't false-positive on valid LaTeX labels.
 */
const stripLatexTextMacros = (latex: string): string =>
  latex.replace(/\\(?:text|mathrm|mbox|operatorname)\s*\{[^{}]*\}/g, '');

/**
 * Checks whether a single-dollar `$...$` span is genuine inline math rather than
 * legacy currency (`$50 ... $10`, `10$ ... 20$`) or shell/PHP variables (`$HOME/$USER`).
 */
const isValidSingleDollarMath = (text: string, openIdx: number, closeIdx: number): boolean => {
  if (closeIdx <= openIdx + 1) return false;

  const inner = text.slice(openIdx + 1, closeIdx);
  if (inner.includes('\n') || inner.includes('\r')) return false;
  if (/^\s/.test(inner) || /\s$/.test(inner)) return false;

  // Reject currency suffix before opening $ (e.g. "10$ - 20$")
  const beforeOpen = openIdx > 0 ? text[openIdx - 1] : '';
  if (beforeOpen && /\d/.test(beforeOpen)) return false;

  // Reject currency prefix after closing $ (e.g. "$50, giảm $10" or "$10-$20")
  const afterClose = closeIdx + 1 < text.length ? text[closeIdx + 1] : '';
  if (afterClose && /\d/.test(afterClose)) return false;

  // Reject adjacent variable syntax like "$HOME/$USER" or "$a+$b"
  if (afterClose && /[A-Za-z_]/.test(afterClose) && /[/+=,-]$/.test(inner)) {
    return false;
  }

  // Reject Vietnamese prose accidentally caught between two $ symbols
  const mathCore = stripLatexTextMacros(inner);
  if (VIETNAMESE_DIACRITIC_REGEX.test(mathCore)) {
    return false;
  }

  return true;
};

const collapseToSingleLineMath = (inner: string): string =>
  inner
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' ');

const formatDisplayMath = (
  text: string,
  openIdx: number,
  closeEndIdx: number,
  inner: string,
  currentOutEndsWithNewline: boolean,
  hasPriorContent: boolean,
  variant: QuestionRenderVariant
): string => {
  const trimmed = inner.trim();
  if (!trimmed) return '';

  if (variant === 'inline') {
    const collapsed = collapseToSingleLineMath(trimmed);
    return collapsed ? `$${collapsed}$` : '';
  }

  if (isInsideTableRow(text, openIdx) && !trimmed.includes('\n')) {
    return `$${trimmed}$`;
  }

  const lineStart = text.lastIndexOf('\n', openIdx - 1) + 1;
  const beforeOnLine = text.slice(lineStart, openIdx);
  const indentMatch = /^[ \t]*$/.test(beforeOnLine) ? beforeOnLine : '';
  const needsLeadingNewline = hasPriorContent && !currentOutEndsWithNewline && indentMatch === '';
  const nextChar = text[closeEndIdx];
  const needsTrailingNewline = nextChar !== undefined && nextChar !== '\n' && nextChar !== '\r';
  return `${needsLeadingNewline ? '\n' : ''}$$\n${indentMatch}${trimmed}\n${indentMatch}$$${needsTrailingNewline ? '\n' : ''}`;
};

/**
 * Protects legacy fill-in-the-blank runs of 3+ underscores (e.g., `____`, `___`)
 * in non-math, non-code prose so CommonMark never converts them into `<hr>` or `<strong>`/`<em>`.
 */
const protectLegacyBlanksInProse = (prose: string): string => {
  if (!prose.includes('___')) return prose;

  let out = '';
  let i = 0;
  const len = prose.length;

  while (i < len) {
    if (prose[i] === '_' && !isEscaped(prose, i)) {
      let runEnd = i;
      while (runEnd < len && prose[runEnd] === '_') {
        runEnd += 1;
      }
      const runLen = runEnd - i;
      if (runLen >= 3) {
        out += '\\_'.repeat(runLen);
      } else {
        out += prose.slice(i, runEnd);
      }
      i = runEnd;
      continue;
    }

    out += prose[i];
    i += 1;
  }

  return out;
};

/**
 * Escapes CommonMark block-level line prefixes (`+`, `-`, `*`, `#`, `>`, `1.`, `---`, `***`)
 * when rendering `variant="inline"` (answer options A/B/C/D) so single operator/symbol answers
 * like `+`, `#`, `-`, `>`, `1.` never disappear as empty bullet lists, headings, or blockquotes.
 */
const protectInlineBlockMarkers = (prose: string, startsAtLineStart: boolean): string => {
  const lines = prose.split('\n');
  let changed = false;

  const escapedLines = lines.map((line, idx) => {
    if (idx === 0 && !startsAtLineStart) {
      return line;
    }

    // 1. ATX heading (`#`, `## Title`, ...)
    const headingMatch = line.match(/^( {0,3})(#{1,6})(?=[ \t]|$)/);
    if (headingMatch) {
      changed = true;
      return `${headingMatch[1]}\\${headingMatch[2]}${line.slice(headingMatch[0].length)}`;
    }

    // 2. Blockquote (`>`, `> text`)
    const quoteMatch = line.match(/^( {0,3})>/);
    if (quoteMatch) {
      changed = true;
      return `${quoteMatch[1]}\\>${line.slice(quoteMatch[0].length)}`;
    }

    // 3. Thematic break (`---`, `***`, `- - -`, `* * *`)
    const hrMatch = line.match(/^( {0,3})([-*])(?:[ \t]*\2){2,}[ \t]*\r?$/);
    if (hrMatch) {
      changed = true;
      const prefixLen = hrMatch[1].length + 1;
      return `${hrMatch[1]}\\${hrMatch[2]}${line.slice(prefixLen)}`;
    }

    // 4. Bullet list marker (`+`, `-`, `*` followed by space/tab or end of line)
    const bulletMatch = line.match(/^( {0,3})([-+*])(?=[ \t]|\r?$)/);
    if (bulletMatch) {
      changed = true;
      return `${bulletMatch[1]}\\${bulletMatch[2]}${line.slice(bulletMatch[0].length)}`;
    }

    // 5. Ordered list marker (`1.`, `1)`, `2. Foo`)
    const orderedMatch = line.match(/^( {0,3})(\d{1,9})([.)])(?=[ \t]|\r?$)/);
    if (orderedMatch) {
      changed = true;
      return `${orderedMatch[1]}${orderedMatch[2]}\\${orderedMatch[3]}${line.slice(orderedMatch[0].length)}`;
    }

    // 6. Setext heading underline (`===`, `---`) on subsequent lines
    if (idx > 0) {
      const setextMatch = line.match(/^( {0,3})(=+|-+)[ \t]*\r?$/);
      if (setextMatch) {
        changed = true;
        const firstChar = setextMatch[2][0];
        return `${setextMatch[1]}\\${firstChar}${line.slice(setextMatch[1].length + 1)}`;
      }
    }

    return line;
  });

  return changed ? escapedLines.join('\n') : prose;
};

/**
 * Splits a non-code text segment into protected math parts and prose parts,
 * normalizing LaTeX delimiters while escaping non-math single `$` signs.
 */
const normalizeMathAndProseInText = (
  text: string,
  variant: QuestionRenderVariant,
  startsAtLineStart: boolean
): string => {
  const parts: TextPart[] = [];
  let proseBuf = '';
  let i = 0;
  const len = text.length;

  const flushProse = () => {
    if (proseBuf.length > 0) {
      parts.push({ type: 'prose', content: proseBuf });
      proseBuf = '';
    }
  };

  const endsWithNewline = (): boolean => {
    if (proseBuf.length > 0) return proseBuf.endsWith('\n');
    if (parts.length > 0) return parts[parts.length - 1].content.endsWith('\n');
    return false;
  };

  const hasPriorContent = (): boolean => proseBuf.length > 0 || parts.length > 0;

  while (i < len) {
    // 1. $$...$$ block/display math
    if (text[i] === '$' && text[i + 1] === '$' && !isEscaped(text, i)) {
      const closeIdx = findUnescapedSequence(text, '$$', i + 2);
      if (closeIdx !== -1) {
        const inner = text.slice(i + 2, closeIdx);
        const trimmed = inner.trim();
        flushProse();

        if (variant === 'inline') {
          const collapsed = collapseToSingleLineMath(trimmed);
          if (collapsed) {
            parts.push({ type: 'math', content: `$${collapsed}$` });
          }
        } else if (trimmed.length > 0) {
          const lineStart = text.lastIndexOf('\n', i - 1) + 1;
          const lineEndIdx = text.indexOf('\n', closeIdx + 2);
          const afterCloseOnLine =
            lineEndIdx === -1 ? text.slice(closeIdx + 2) : text.slice(closeIdx + 2, lineEndIdx);
          const beforeOnLine = text.slice(lineStart, i);
          const isStandaloneSingleLine =
            !inner.includes('\n') &&
            /^[ \t]*$/.test(beforeOnLine) &&
            /^[ \t]*\r?$/.test(afterCloseOnLine);

          if ((inner.includes('\n') || isStandaloneSingleLine) && !isInsideTableRow(text, i)) {
            const formatted = formatDisplayMath(
              text,
              i,
              closeIdx + 2,
              inner,
              endsWithNewline(),
              hasPriorContent(),
              variant
            );
            parts.push({ type: 'math', content: formatted });
          } else {
            parts.push({ type: 'math', content: text.slice(i, closeIdx + 2) });
          }
        }
        i = closeIdx + 2;
        continue;
      }

      // Unclosed $$: escape to prevent runaway math parsing
      proseBuf += '\\$\\$';
      i += 2;
      continue;
    }

    // 2. \[...\] display math
    if (text[i] === '\\' && text[i + 1] === '[' && !isEscaped(text, i)) {
      const closeIdx = findUnescapedSequence(text, '\\]', i + 2);
      if (closeIdx !== -1) {
        const inner = text.slice(i + 2, closeIdx);
        if (inner.trim().length > 0) {
          flushProse();
          const formatted = formatDisplayMath(
            text,
            i,
            closeIdx + 2,
            inner,
            endsWithNewline(),
            hasPriorContent(),
            variant
          );
          if (formatted) {
            parts.push({ type: 'math', content: formatted });
          }
        }
        i = closeIdx + 2;
        continue;
      }
    }

    // 3. \(...\) inline math
    if (text[i] === '\\' && text[i + 1] === '(' && !isEscaped(text, i)) {
      const closeIdx = findUnescapedSequence(text, '\\)', i + 2);
      if (closeIdx !== -1) {
        const inner = text.slice(i + 2, closeIdx).trim();
        if (inner.length > 0) {
          flushProse();
          const normalizedInner = variant === 'inline' ? collapseToSingleLineMath(inner) : inner;
          parts.push({ type: 'math', content: `$${normalizedInner}$` });
        }
        i = closeIdx + 2;
        continue;
      }
    }

    // 4. Single $...$ inline math vs currency/variable
    if (text[i] === '$' && !isEscaped(text, i)) {
      const closeIdx = findNextUnescapedSingleDollar(text, i + 1);
      if (closeIdx !== -1 && isValidSingleDollarMath(text, i, closeIdx)) {
        flushProse();
        parts.push({ type: 'math', content: text.slice(i, closeIdx + 1) });
        i = closeIdx + 1;
        continue;
      }

      // Not valid inline math -> escape literal '$' so remark-math leaves it intact
      proseBuf += '\\$';
      i += 1;
      continue;
    }

    proseBuf += text[i];
    i += 1;
  }

  flushProse();

  let runningAtLineStart = startsAtLineStart;
  return parts
    .map((part) => {
      const partStartsAtLineStart = runningAtLineStart;
      if (part.content.length > 0) {
        runningAtLineStart = part.content.endsWith('\n');
      }
      if (part.type !== 'prose') return part.content;
      const blankSafe = protectLegacyBlanksInProse(part.content);
      return variant === 'inline'
        ? protectInlineBlockMarkers(blankSafe, partStartsAtLineStart)
        : blankSafe;
    })
    .join('');
};

/**
 * Normalizes question content or answer option text for safe Markdown + LaTeX rendering:
 * - Preserves code blocks & inline code verbatim
 * - Preserves valid LaTeX (`\(...\)`, `\[...\]`, `$$...$$`, valid `$...$`)
 * - Escapes currency/non-math `$` signs (e.g. `$50 và $10`, `10$`, `$HOME/$USER`)
 * - Escapes fill-in-the-blank underscores (`____`, `___`) outside code/math
 * - Escapes CommonMark block prefixes (`+`, `#`, `-`, `*`, `>`, `1.`) in `variant="inline"`
 * - Forces inline math in `variant="inline"` so options never emit block math inside `<button>`
 */
export const normalizeQuestionMarkdown = (
  rawText: string,
  variant: QuestionRenderVariant = 'block'
): string => {
  if (!rawText) return '';

  return splitCodeAndText(rawText)
    .map((seg) =>
      seg.type === 'text'
        ? normalizeMathAndProseInText(seg.content, variant, seg.startsAtLineStart)
        : seg.content
    )
    .join('');
};

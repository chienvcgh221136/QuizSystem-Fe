export type QuizOptionLetter = 'A' | 'B' | 'C' | 'D';

export interface ParsedQuizOption {
  letter: QuizOptionLetter;
  text: string;
}

export interface ParsedQuizMessage {
  beforeText: string;
  options: ParsedQuizOption[];
  afterText: string;
}

const OPTION_LETTERS: readonly QuizOptionLetter[] = ['A', 'B', 'C', 'D'];

const FENCE_LINE_REGEX = /^\s*```/;
const TABLE_SEPARATOR_REGEX = /^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/;

// Khớp phương án dạng bullet (- **A.** ..., * A) ...), chữ thường (A. ..., **A.** ...),
// hoặc bên trong blockquote (> A. ...) sau khi đã bóc tiền tố `>`
const LIST_OR_PLAIN_OPTION_REGEX =
  /^(?:[-*+]\s+)?(\*{1,2})?([A-D])(?:\*{1,2})?\s*[.):\-–]\s*(.+)$/;

// Khớp phương án dạng bảng Markdown: | A | nội dung | hoặc | **A** | nội dung |
const TABLE_OPTION_REGEX =
  /^\|\s*(?:\*{1,2})?([A-D])(?:\*{1,2})?\s*\|\s*(.+?)\s*\|$/;

// Khớp các dòng tiết lộ đáp án/giải thích — không biến tin nhắn giải thích thành nút chọn đáp án
const REVEAL_HEADER_REGEX =
  /^(?:đáp\s*án(?:\s*(?:đúng|chính\s*xác|chuẩn))?(?:\s*[:\-–]|\s+là\b|\s*$)|giải\s*thích(?:\s*(?:ngắn\s*gọn|chi\s*tiết|đáp\s*án|tham\s*khảo))?(?:\s*[:\-–]|\s*$)|lời\s*giải(?:\s*(?:chi\s*tiết|ngắn\s*gọn))?(?:\s*[:\-–]|\s*$)|(?:học\s*viên|bạn)\s*(?:đã\s*)?chọn(?:\s*[:\-–]|\s+là\b|\s*$)|lựa\s*chọn\s*của\s*(?:bạn|học\s*viên)|(?:correct\s*answer|answer|explanation)\s*(?:[:\-–]|$))/i;

function stripBlockquotePrefix(line: string): string {
  return line.replace(/^\s*(?:>\s*)+/, '').trim();
}

function isBlankOrEmptyQuoteLine(line: string): boolean {
  return stripBlockquotePrefix(line).length === 0;
}

function stripMarkdownDecorationsForCheck(line: string): string {
  return stripBlockquotePrefix(line)
    .replace(/^#{1,6}\s*/, '')
    .replace(/^(?:[-*+]|\d+[.)])\s+/, '')
    .replace(/^\*{1,2}|\*{1,2}$/g, '')
    .replace(/^_{1,2}|_{1,2}$/g, '')
    .trim();
}

function cleanOptionText(raw: string, openedBoldBeforeLetter: boolean): string {
  let cleaned = raw.trim();
  // Nếu AI viết `**A. Nội dung**`, dấu `**` mở đã được khớp cùng chữ cái A -> bóc cặp `**` còn dư ở cuối
  if (openedBoldBeforeLetter && cleaned.endsWith('**')) {
    const doubleStarCount = (cleaned.match(/\*\*/g) ?? []).length;
    if (doubleStarCount % 2 === 1) {
      cleaned = cleaned.slice(0, -2).trim();
    }
  } else if (cleaned.startsWith('**') && !cleaned.endsWith('**')) {
    // Trường hợp `**A.** **Nội dung` hoặc regex lỡ giữ `**` thừa ở đầu sau dấu `.`
    const doubleStarCount = (cleaned.match(/\*\*/g) ?? []).length;
    if (doubleStarCount === 1) {
      cleaned = cleaned.slice(2).trim();
    }
  }
  return cleaned;
}

function matchOptionLine(line: string): { letter: QuizOptionLetter; text: string; isTable: boolean } | null {
  const inner = stripBlockquotePrefix(line);
  if (!inner) return null;

  const tableMatch = inner.match(TABLE_OPTION_REGEX);
  if (tableMatch) {
    const letter = tableMatch[1] as QuizOptionLetter;
    const text = tableMatch[2].trim();
    if (text && !/^:?-+:?$/.test(text)) {
      return { letter, text, isTable: true };
    }
    return null;
  }

  const listMatch = inner.match(LIST_OR_PLAIN_OPTION_REGEX);
  if (!listMatch) return null;

  const openedBold = Boolean(listMatch[1] === '**');
  const letter = listMatch[2] as QuizOptionLetter;
  const text = cleanOptionText(listMatch[3], openedBold);
  if (!text) return null;

  return { letter, text, isTable: false };
}

function trimEdgeEmptyLines(lines: string[]): string {
  let start = 0;
  let end = lines.length;
  while (start < end && isBlankOrEmptyQuoteLine(lines[start])) start += 1;
  while (end > start && isBlankOrEmptyQuoteLine(lines[end - 1])) end -= 1;
  return lines.slice(start, end).join('\n').trim();
}

function hasRevealHeader(lines: string[]): boolean {
  let inFence = false;
  for (const line of lines) {
    if (FENCE_LINE_REGEX.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const check = stripMarkdownDecorationsForCheck(line);
    if (check && REVEAL_HEADER_REGEX.test(check)) {
      return true;
    }
  }
  return false;
}

/**
 * Tách câu hỏi đố lại (Flashcard) chưa tiết lộ đáp án thành phần đầu, danh sách lựa chọn A/B/C/D
 * để render thành nút bấm được, và phần kết (lời mời chọn đáp án).
 * Trả về `null` nếu tin nhắn không phải câu hỏi trắc nghiệm hoặc đã chứa đáp án/giải thích.
 */
export function parseQuizChoiceMessage(rawText: string): ParsedQuizMessage | null {
  if (!rawText || !rawText.trim()) return null;
  if (rawText.includes('[CARD_EXAM|') || rawText.includes('[CARD_RESULT|')) return null;

  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  let inFence = false;
  const fenceFlags: boolean[] = lines.map((line) => {
    if (FENCE_LINE_REGEX.test(line)) {
      inFence = !inFence;
      return true;
    }
    return inFence;
  });

  // Tìm khối phương án liên tiếp bắt đầu từ 'A' và tăng dần đúng thứ tự A -> B ( -> C -> D )
  let bestStart = -1;
  let bestEnd = -1;
  let bestOptions: ParsedQuizOption[] = [];
  let bestIsTable = false;

  for (let i = 0; i < lines.length; i += 1) {
    if (fenceFlags[i]) continue;
    const first = matchOptionLine(lines[i]);
    if (!first || first.letter !== 'A') continue;

    const collected: ParsedQuizOption[] = [{ letter: first.letter, text: first.text }];
    let lastOptionIdx = i;
    let cursor = i + 1;
    const isTableBlock = first.isTable;

    while (cursor < lines.length && collected.length < OPTION_LETTERS.length) {
      if (fenceFlags[cursor]) break;

      const curLine = lines[cursor];
      if (isBlankOrEmptyQuoteLine(curLine) || (isTableBlock && TABLE_SEPARATOR_REGEX.test(stripBlockquotePrefix(curLine)))) {
        cursor += 1;
        continue;
      }

      const next = matchOptionLine(curLine);
      const expectedLetter = OPTION_LETTERS[collected.length];
      if (!next || next.letter !== expectedLetter || next.isTable !== isTableBlock) {
        break;
      }

      collected.push({ letter: next.letter, text: next.text });
      lastOptionIdx = cursor;
      cursor += 1;
    }

    if (collected.length >= 2 && collected.length > bestOptions.length) {
      bestStart = i;
      bestEnd = lastOptionIdx;
      bestOptions = collected;
      bestIsTable = isTableBlock;
      if (collected.length === 4) break;
    }
  }

  if (bestStart < 0 || bestOptions.length < 2) return null;

  // Nếu là bảng Markdown, bỏ dòng phân cách và header bảng ngay trước dòng A để không bị vỡ bảng
  let beforeEnd = bestStart;
  if (bestIsTable) {
    while (beforeEnd > 0 && isBlankOrEmptyQuoteLine(lines[beforeEnd - 1])) {
      beforeEnd -= 1;
    }
    if (beforeEnd > 0 && TABLE_SEPARATOR_REGEX.test(stripBlockquotePrefix(lines[beforeEnd - 1]))) {
      beforeEnd -= 1;
      if (beforeEnd > 0 && stripBlockquotePrefix(lines[beforeEnd - 1]).startsWith('|')) {
        beforeEnd -= 1;
      }
    }
  }

  const beforeLines = lines.slice(0, beforeEnd);
  const afterLines = lines.slice(bestEnd + 1);

  if (hasRevealHeader(beforeLines) || hasRevealHeader(afterLines)) {
    return null;
  }

  const beforeText = trimEdgeEmptyLines(beforeLines);
  const afterText = trimEdgeEmptyLines(afterLines);
  if (!beforeText) return null;

  return {
    beforeText,
    options: bestOptions,
    afterText,
  };
}

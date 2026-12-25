import React from 'react';
import { Bot, CheckCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MarkdownRenderer } from '../../ui';
import { parseQuizChoiceMessage, type QuizOptionLetter } from '../../../utils/tutorQuizParser';
import { parseQuizCardJson } from '../../../utils/tutorQuizCardParser';
import { TutorPracticeCard } from './TutorPracticeCard';

const INTERNAL_TAG_TEST_REGEX =
  /\[(?:PRACTICE_Q[^\]]*|ResultId\s*=\s*\d+|ĐỀ THI ĐANG XEM[^\]]*|NGUỒN_GIẢNG_BÀI|HÌNH_ẢNH|TRỐNG)\]\s*:?|<\/?(?:student_memory|strict_rules)>/i;

const INTERNAL_TAG_REPLACE_REGEX =
  /\[(?:PRACTICE_Q[^\]]*|ResultId\s*=\s*\d+|ĐỀ THI ĐANG XEM[^\]]*|NGUỒN_GIẢNG_BÀI|HÌNH_ẢNH|TRỐNG)\]\s*:?|<\/?(?:student_memory|strict_rules)>/gi;

function sanitizeTutorDisplayText(rawText: string): string {
  if (!INTERNAL_TAG_TEST_REGEX.test(rawText)) return rawText;
  return rawText
    .split('\n')
    .map((line) => {
      if (!INTERNAL_TAG_TEST_REGEX.test(line)) return line;
      const leadingMatch = line.match(/^[ \t]*/);
      const indent = leadingMatch ? leadingMatch[0] : '';
      const cleaned = line
        .slice(indent.length)
        .replace(INTERNAL_TAG_REPLACE_REGEX, ' ')
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/[ \t]+([.,;:!?)\]\u00bb\u201d])/g, '$1')
        .replace(/([([\u00ab\u201c])[ \t]+/g, '$1')
        .replace(/[ \t]*\(\s*\)/g, '')
        .trim();
      return cleaned ? indent + cleaned : '';
    })
    .join('\n')
    .replace(/(\r?\n){3,}/g, '\n\n')
    .trim();
}

export interface TutorMessageBodyProps {
  rawText: string;
  isStreaming?: boolean;
  quizInteractive?: boolean;
  onSelectQuizOption?: (letter: QuizOptionLetter, optionText: string) => void;
  onRequestNextQuiz?: () => void;
  onExplainQuizQuestion?: (questionId: number, resultId?: number | null, category?: string) => void;
  onInternalLinkClick: () => void;
}

const QUIZ_CARD_BLOCK_REGEX = /```quiz-card\s*\r?\n([\s\S]*?)```/gi;
const OPEN_QUIZ_CARD_TAIL_REGEX = /```quiz-card\s*\r?\n[\s\S]*$/i;

/**
 * Hiển thị nội dung câu trả lời Gia sư AI: lọc thẻ prompt nội bộ, render Markdown/KaTeX/Highlight,
 * biến đáp án câu hỏi đố lại (A/B/C/D) thành nút bấm được khi ở lượt hỏi đang mở,
 * render thẻ "Đố lại câu sai" 1-click (```quiz-card```),
 * và chuyển đổi các thẻ `[CARD_RESULT|...]` / `[CARD_EXAM|...]` thành thẻ điều hướng.
 */
export const TutorMessageBody: React.FC<TutorMessageBodyProps> = ({
  rawText,
  isStreaming = false,
  quizInteractive = false,
  onSelectQuizOption,
  onRequestNextQuiz,
  onExplainQuizQuestion,
  onInternalLinkClick,
}) => {
  const text = sanitizeTutorDisplayText(rawText);

  // Xử lý thẻ "Đố lại câu sai" 1-click (```quiz-card ... ```)
  if (/```quiz-card/i.test(text)) {
    const segments: React.ReactNode[] = [];
    let lastIndex = 0;
    const regex = new RegExp(QUIZ_CARD_BLOCK_REGEX.source, 'gi');
    let match: RegExpExecArray | null;

    while ((match = regex.exec(text)) !== null) {
      const before = text.slice(lastIndex, match.index).trim();
      if (before) {
        segments.push(
          <MarkdownRenderer
            key={`qb-pre-${match.index}`}
            content={before}
            isStreaming={false}
            onInternalLinkClick={onInternalLinkClick}
          />
        );
      }

      const cardData = parseQuizCardJson(match[1].trim());
      if (cardData) {
        segments.push(
          <TutorPracticeCard
            key={`qc-${cardData.questionId}-${match.index}`}
            data={cardData}
            isStreaming={isStreaming}
            onRequestNextQuiz={onRequestNextQuiz}
            onExplainWithAi={onExplainQuizQuestion}
          />
        );
      } else {
        segments.push(
          <div
            key={`qc-err-${match.index}`}
            className="my-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-900"
          >
            Không thể hiển thị thẻ câu hỏi ôn tập này.
          </div>
        );
      }

      lastIndex = regex.lastIndex;
    }

    const tail = text.slice(lastIndex);
    if (tail.trim()) {
      if (isStreaming && OPEN_QUIZ_CARD_TAIL_REGEX.test(tail)) {
        const prefix = tail.replace(OPEN_QUIZ_CARD_TAIL_REGEX, '').trim();
        if (prefix) {
          segments.push(
            <MarkdownRenderer
              key="qb-tail-pre"
              content={prefix}
              isStreaming={false}
              onInternalLinkClick={onInternalLinkClick}
            />
          );
        }
        segments.push(
          <div
            key="qc-loading"
            className="my-1.5 rounded-xl border border-surface-border bg-slate-50 px-3 py-3 text-[12px] text-slate-500 animate-pulse"
          >
            Đang tạo thẻ câu hỏi ôn tập...
          </div>
        );
      } else {
        segments.push(
          <MarkdownRenderer
            key="qb-tail"
            content={tail.trim()}
            isStreaming={isStreaming}
            onInternalLinkClick={onInternalLinkClick}
          />
        );
      }
    }

    return <div className="space-y-2">{segments}</div>;
  }

  const cardRegex = /\[(CARD_RESULT|CARD_EXAM)\|([^|\]]+)\|([^|\]]+)\|([^|\]]*)\]/g;
  const parts = text.split(cardRegex);

  if (parts.length === 1) {
    const parsedQuiz =
      !isStreaming && quizInteractive && onSelectQuizOption
        ? parseQuizChoiceMessage(text)
        : null;

    if (parsedQuiz && onSelectQuizOption) {
      return (
        <div className="space-y-2.5">
          <MarkdownRenderer
            content={parsedQuiz.beforeText}
            onInternalLinkClick={onInternalLinkClick}
          />
          <div
            role="group"
            aria-label="Chọn đáp án"
            className="flex flex-col gap-1.5"
          >
            {parsedQuiz.options.map((opt) => (
              <button
                key={opt.letter}
                type="button"
                onClick={() => onSelectQuizOption(opt.letter, opt.text)}
                aria-label={`Chọn đáp án ${opt.letter}: ${opt.text}`}
                className="group/opt w-full text-left flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/90 hover:bg-primary/5 hover:border-primary/60 active:scale-[0.99] px-3 py-2 text-[12.5px] leading-snug text-slate-800 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <span
                  aria-hidden="true"
                  className="mt-0.5 w-5 h-5 rounded-full bg-white border border-slate-300 text-slate-700 font-bold text-[11px] flex items-center justify-center shrink-0 transition-colors group-hover/opt:bg-primary group-hover/opt:border-primary group-hover/opt:text-white"
                >
                  {opt.letter}
                </span>
                <MarkdownRenderer
                  content={opt.text}
                  inline
                  className="flex-1 text-slate-800"
                />
              </button>
            ))}
          </div>
          {parsedQuiz.afterText && (
            <MarkdownRenderer
              content={parsedQuiz.afterText}
              onInternalLinkClick={onInternalLinkClick}
            />
          )}
        </div>
      );
    }

    return (
      <MarkdownRenderer
        content={text}
        isStreaming={isStreaming}
        onInternalLinkClick={onInternalLinkClick}
      />
    );
  }

  const elements: React.ReactNode[] = [];
  for (let i = 0; i < parts.length; i += 5) {
    const textSegment = parts[i];
    if (textSegment && textSegment.trim()) {
      const isLastSegment = i + 5 >= parts.length;
      elements.push(
        <React.Fragment key={`md-${i}`}>
          <MarkdownRenderer
            content={textSegment}
            isStreaming={isStreaming && isLastSegment}
            onInternalLinkClick={onInternalLinkClick}
          />
        </React.Fragment>
      );
    }

    if (i + 1 < parts.length) {
      const cardType = parts[i + 1];
      const rawId = parts[i + 2].trim();
      const title = parts[i + 3].trim();
      const category = parts[i + 4].trim() || 'Chung';

      if (!/^\d+$/.test(rawId)) {
        elements.push(
          <span key={`invalid-${i}`} className="font-medium">
            {title}
          </span>
        );
        continue;
      }

      const isResult = cardType === 'CARD_RESULT';
      const linkTo = isResult ? `/user/result/${rawId}` : `/user/exams?examId=${rawId}`;
      const badgeText = isResult ? 'Đã hoàn thành' : 'Đề thi';
      const badgeColor = isResult ? 'bg-black/80' : 'bg-orange-500/90';

      elements.push(
        <Link
          key={`card-${i}`}
          to={linkTo}
          onClick={onInternalLinkClick}
          className="block my-3 w-full border border-surface-border rounded-xl overflow-hidden hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300 bg-surface-card group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <div className="w-full h-[96px] relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-primary to-sidebar group-hover:scale-105 transition-transform duration-500 ease-out flex items-center justify-center">
              <Bot
                size={52}
                aria-hidden="true"
                className="text-white opacity-20 group-hover:opacity-30 transition-opacity duration-300"
              />
            </div>

            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors duration-300 flex items-center justify-center">
              <div className="bg-white text-primary rounded-full p-2.5 opacity-0 group-hover:opacity-100 transform translate-y-3 group-hover:translate-y-0 transition-all duration-300 shadow-lg">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </div>
            </div>

            <div
              className={`absolute bottom-2 right-2 ${badgeColor} text-white text-[11px] px-2 py-0.5 rounded-md font-medium backdrop-blur-sm border border-white/10 z-10`}
            >
              {badgeText}
            </div>
          </div>

          <div className="p-3 flex gap-3 relative bg-surface-card z-10">
            <div className="w-8 h-8 rounded-full bg-primary-light flex items-center justify-center shrink-0 mt-0.5 text-primary group-hover:bg-primary group-hover:text-white transition-colors duration-300">
              <CheckCircle size={16} aria-hidden="true" />
            </div>

            <div className="flex-1 min-w-0">
              <h4 className="font-bold text-slate-900 text-[13px] line-clamp-2 leading-snug group-hover:text-primary transition-colors duration-300">
                {title}
              </h4>
              <div className="text-[11px] text-slate-600 mt-1.5 flex flex-wrap items-center gap-1.5 font-medium">
                <span className="bg-surface-muted px-1.5 py-0.5 rounded text-slate-700">
                  Môn: {category}
                </span>
                <span className="w-1 h-1 rounded-full bg-slate-300" aria-hidden="true" />
                <span className="text-primary font-semibold group-hover:underline">
                  Xem chi tiết
                </span>
              </div>
            </div>
          </div>
        </Link>
      );
    }
  }

  return <div>{elements}</div>;
};

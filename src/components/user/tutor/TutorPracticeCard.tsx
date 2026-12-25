import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  MessageSquarePlus,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { examResultsApi, parseStudentAiAccessError } from '../../../api/services';
import { getImageUrl } from '../../../utils/imageUrl';
import { QuestionContentRenderer } from '../../ui';
import type { TutorQuizCardData } from '../../../utils/tutorQuizCardParser';

export interface TutorPracticeCardProps {
  data: TutorQuizCardData;
  isStreaming?: boolean;
  onRequestNextQuiz?: () => void;
  onExplainWithAi?: (questionId: number, resultId?: number | null, category?: string) => void;
}

/**
 * Thẻ "Đố lại câu sai" 1-click trong khung chat (0 LLM khi ra đề và chấm điểm):
 * chấm trực tiếp qua API PracticeWrongQuestion rồi mới mở khóa giải thích hoặc nút hỏi sâu AI.
 */
export const TutorPracticeCard: React.FC<TutorPracticeCardProps> = ({
  data,
  onRequestNextQuiz,
  onExplainWithAi,
}) => {
  const [submittingLetter, setSubmittingLetter] = useState<string | null>(null);
  const [selectedLetter, setSelectedLetter] = useState<string | null>(null);
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null);
  const [explanation, setExplanation] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [alreadyMastered, setAlreadyMastered] = useState(false);

  const imageUrl = getImageUrl(data.imageUrl);
  const isLocked = isCorrect === true || alreadyMastered || submittingLetter !== null;

  const handleChoose = async (letter: string) => {
    if (isLocked) return;
    setSelectedLetter(letter);
    setSubmittingLetter(letter);
    setErrorMsg(null);

    try {
      const res = await examResultsApi.practiceWrongQuestion(data.questionId, letter);
      const result = res.data;
      setIsCorrect(result.isCorrect);
      setExplanation(result.explanation ?? null);

      if (result.isCorrect) {
        try {
          const statsRes = await examResultsApi.getWrongQuestions({ page: 1, pageSize: 1 });
          if (typeof statsRes.data?.unmasteredCount === 'number') {
            window.dispatchEvent(
              new CustomEvent('quizchat:wrong-count-updated', {
                detail: { unmasteredCount: statsRes.data.unmasteredCount },
              })
            );
          }
        } catch {
          // Không chặn hiển thị kết quả nếu đồng bộ badge nền thất bại
        }
      }
    } catch (e: unknown) {
      const parsed = parseStudentAiAccessError(e);
      if (parsed.code === 'QUESTION_ALREADY_MASTERED') {
        setAlreadyMastered(true);
        setIsCorrect(true);
        setErrorMsg('Câu hỏi này bạn đã trả lời đúng trước đó rồi!');
      } else {
        setErrorMsg(parsed.message || 'Không thể kiểm tra đáp án lúc này. Vui lòng thử lại.');
      }
    } finally {
      setSubmittingLetter(null);
    }
  };

  return (
    <div className="my-1.5 rounded-xl border border-surface-border bg-slate-50/70 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center rounded-md bg-primary/10 px-2 py-0.5 text-[10.5px] font-bold text-primary">
            {data.category || 'Ôn tập'}
          </span>
          {data.level && (
            <span className="inline-flex items-center rounded-md bg-slate-200/80 px-2 py-0.5 text-[10.5px] font-semibold text-slate-700">
              {data.level}
            </span>
          )}
        </div>
        <span className="text-[10.5px] font-semibold text-emerald-700">
          0 lượt AI
        </span>
      </div>

      <div className="text-[12.5px] font-semibold text-slate-900 leading-relaxed break-words">
        <QuestionContentRenderer content={data.content} variant="block" />
      </div>

      {imageUrl && (
        <img
          src={imageUrl}
          alt={`Hình minh họa cho câu hỏi ${data.questionId}`}
          className="max-h-48 w-auto rounded-lg border border-surface-border bg-white object-contain"
        />
      )}

      <div role="group" aria-label="Chọn đáp án đố lại" className="flex flex-col gap-1.5">
        {data.options.map((opt) => {
          const isPicked = selectedLetter === opt.letter;
          const isBusy = submittingLetter === opt.letter;
          let cls =
            'border-slate-200 bg-white text-slate-800 hover:border-primary/60 hover:bg-primary/5';

          if (isPicked && isCorrect === true) {
            cls = 'border-emerald-500 bg-emerald-50 text-emerald-950';
          } else if (isPicked && isCorrect === false) {
            cls = 'border-red-400 bg-red-50 text-red-900';
          } else if (isLocked) {
            cls = 'border-slate-200 bg-slate-100/70 text-slate-500';
          }

          return (
            <button
              key={opt.letter}
              type="button"
              disabled={isLocked}
              onClick={() => void handleChoose(opt.letter)}
              className={`w-full text-left flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[12px] leading-snug transition-colors disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${cls}`}
            >
              <span className="mt-0.5 w-5 h-5 rounded-full border border-current/25 font-bold text-[10.5px] flex items-center justify-center shrink-0">
                {isBusy ? (
                  <RefreshCw size={11} className="animate-spin" aria-hidden="true" />
                ) : (
                  opt.letter
                )}
              </span>
              <span className="flex-1 min-w-0 break-words">
                <QuestionContentRenderer content={opt.text} variant="inline" />
              </span>
            </button>
          );
        })}
      </div>

      {isCorrect === false && (
        <div
          role="status"
          className="flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[11.5px] text-red-800"
        >
          <XCircle size={14} className="mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
          <span>Chưa đúng rồi! Bạn thử chọn lại phương án khác nhé.</span>
        </div>
      )}

      {isCorrect === true && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[11.5px] text-emerald-950 space-y-1"
        >
          <div className="flex items-center gap-1.5 font-bold text-emerald-800">
            <CheckCircle2 size={14} className="shrink-0 text-emerald-700" aria-hidden="true" />
            <span>{alreadyMastered ? 'Đã hoàn thành trước đó!' : 'Chính xác! Bạn đã làm chủ câu này.'}</span>
          </div>
          {explanation && (
            <div className="text-emerald-900 leading-relaxed break-words">
              <QuestionContentRenderer content={explanation} variant="block" />
            </div>
          )}
        </div>
      )}

      {errorMsg && !alreadyMastered && (
        <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11.5px] text-amber-900">
          {errorMsg}
        </div>
      )}

      <div className="pt-1 flex flex-wrap items-center gap-1.5">
        {onRequestNextQuiz && (
          <button
            type="button"
            onClick={onRequestNextQuiz}
            className="inline-flex items-center gap-1 rounded-lg bg-primary hover:bg-primary-dark px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <span>Câu tiếp theo</span>
            <ArrowRight size={12} aria-hidden="true" />
          </button>
        )}
        {onExplainWithAi && (
          <button
            type="button"
            onClick={() => onExplainWithAi(data.questionId, data.resultId, data.category)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <MessageSquarePlus size={12} aria-hidden="true" />
            <span>{isCorrect === true ? 'Giải thích sâu hơn' : 'Gợi ý bằng AI'}</span>
          </button>
        )}
      </div>
    </div>
  );
};

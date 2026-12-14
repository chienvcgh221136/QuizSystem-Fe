import React, { memo } from 'react';
import { Check, Eye, Lightbulb } from 'lucide-react';
import { QuestionContentRenderer } from '../ui';
import { getImageUrl } from '../../utils/imageUrl';

export interface QuestionLivePreviewProps {
  content: string;
  options: string[];
  correctOption: number;
  explanation?: string;
  category?: string;
  level?: string;
  imageUrl?: string;
}

const getLevelBadgeStyle = (level?: string) => {
  if (level === 'Sơ cấp') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (level === 'Trung cấp') return 'bg-amber-50 text-amber-800 border-amber-200';
  if (level === 'Cao cấp') return 'bg-rose-50 text-rose-700 border-rose-200';
  return 'bg-slate-100 text-slate-700 border-slate-200';
};

const QuestionLivePreviewComponent: React.FC<QuestionLivePreviewProps> = ({
  content,
  options,
  correctOption,
  explanation,
  category,
  level,
  imageUrl,
}) => {
  const hasContent = content.trim().length > 0;
  const hasExplanation = Boolean(explanation && explanation.trim().length > 0);
  const resolvedImageSrc = getImageUrl(imageUrl);

  const visibleOptions = options
    .map((text, idx) => ({
      idx,
      letter: String.fromCharCode(65 + idx),
      text,
      isCorrect: correctOption === idx,
    }))
    .filter((opt) => opt.idx < 2 || opt.text.trim().length > 0 || opt.isCorrect);

  return (
    <section
      aria-label="Xem trước câu hỏi trực tiếp"
      className="rounded-2xl border border-surface-border bg-surface-bg/70 overflow-hidden flex flex-col"
    >
      <div className="px-4 py-2.5 border-b border-surface-border bg-white flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
          <Eye size={14} className="text-primary shrink-0" aria-hidden="true" />
          Xem trước hiển thị thực tế
        </span>
        <div className="flex items-center gap-1.5 flex-wrap justify-end">
          {category && category.trim() && (
            <span className="text-[10px] font-bold text-primary-dark px-2 py-0.5 bg-primary-light rounded-full border border-primary/20 max-w-[140px] truncate">
              {category.trim()}
            </span>
          )}
          {level && (
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getLevelBadgeStyle(level)}`}
            >
              {level}
            </span>
          )}
        </div>
      </div>

      <div className="p-4 space-y-4">
        {/* Card giống góc nhìn học viên */}
        <div className="rounded-2xl border border-surface-border bg-surface-card p-4 shadow-sm space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
              Câu hỏi mẫu
            </span>
            <span className="text-[11px] text-slate-400">Hiển thị giống trang thi</span>
          </div>

          {hasContent ? (
            <div className="text-[15px] font-bold text-slate-900 leading-relaxed break-words">
              <QuestionContentRenderer content={content} variant="block" allowCodeCopy={false} />
            </div>
          ) : (
            <p className="text-sm italic text-slate-400">
              Nội dung câu hỏi sẽ hiển thị trực tiếp tại đây khi bạn nhập...
            </p>
          )}

          {resolvedImageSrc && (
            <div className="rounded-xl overflow-hidden border border-surface-border bg-surface-bg flex items-center justify-center p-2">
              <img
                src={resolvedImageSrc}
                alt="Ảnh đính kèm xem trước"
                className="max-h-48 w-auto object-contain rounded-lg"
              />
            </div>
          )}

          <div className="space-y-2 pt-0.5">
            {visibleOptions.map((opt) => {
              const hasText = opt.text.trim().length > 0;
              return (
                <div
                  key={opt.letter}
                  className={`flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl border text-sm transition-colors ${
                    opt.isCorrect
                      ? 'border-emerald-400 bg-emerald-50/90 text-emerald-950 font-semibold'
                      : 'border-surface-border bg-white text-slate-800'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 mt-0.5 ${
                      opt.isCorrect
                        ? 'bg-primary text-white shadow-sm'
                        : 'bg-slate-100 border border-slate-200 text-slate-600'
                    }`}
                  >
                    {opt.letter}
                  </span>
                  <span className="flex-1 min-w-0 leading-snug break-words pt-0.5">
                    {hasText ? (
                      <QuestionContentRenderer content={opt.text} variant="inline" />
                    ) : (
                      <span className="italic text-slate-400 font-normal text-xs">
                        (Chưa nhập đáp án {opt.letter})
                      </span>
                    )}
                  </span>
                  {opt.isCorrect && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold shrink-0 mt-0.5">
                      <Check size={10} aria-hidden="true" />
                      Đúng
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Xem trước giải thích (nếu có) */}
        {hasExplanation && (
          <div className="rounded-xl border border-sky-200/80 bg-sky-50/70 px-3.5 py-2.5 flex items-start gap-2 text-xs text-slate-700">
            <Lightbulb size={14} className="shrink-0 mt-0.5 text-sky-600" aria-hidden="true" />
            <div className="min-w-0 flex-1 leading-relaxed space-y-1">
              <div className="font-bold text-sky-900">Giải thích:</div>
              <QuestionContentRenderer content={explanation} variant="block" />
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

export const QuestionLivePreview = memo(QuestionLivePreviewComponent);
QuestionLivePreview.displayName = 'QuestionLivePreview';

export default QuestionLivePreview;

import React, { useState } from 'react';
import { Check, Copy, Sparkles, ThumbsDown, ThumbsUp } from 'lucide-react';
import { tutorApi } from '../../../api/services';
import { markdownToPlainText } from '../../../utils/tutorMarkdown';

export interface TutorMessageFooterProps {
  text: string;
  messageId?: number;
  feedback?: 1 | -1 | null;
  fromCache?: boolean;
  reason?: string | null;
  onFeedbackUpdated?: (messageId: number, feedback: 1 | -1 | null) => void;
}

/**
 * Thanh chân tin (`ChanTin`): sao chép plain text sạch (`hinhThanhChu`),
 * Thích / Không thích (optimistic + rollback), và nhãn phụ (bộ nhớ đệm / đã dừng).
 */
export const TutorMessageFooter: React.FC<TutorMessageFooterProps> = ({
  text,
  messageId,
  feedback = null,
  fromCache = false,
  reason = null,
  onFeedbackUpdated,
}) => {
  const [copied, setCopied] = useState(false);
  const [savingFeedback, setSavingFeedback] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const handleCopy = async () => {
    const plain = markdownToPlainText(text);
    if (!plain) return;
    try {
      await navigator.clipboard.writeText(plain);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Bỏ qua nếu trình duyệt chặn clipboard API
    }
  };

  const handleToggleFeedback = async (value: 1 | -1) => {
    if (!messageId || savingFeedback) return;
    const prev = feedback ?? null;
    const next: 1 | -1 | null = prev === value ? null : value;

    setFeedbackError(null);
    setSavingFeedback(true);
    onFeedbackUpdated?.(messageId, next);

    try {
      await tutorApi.setMessageFeedback(messageId, next);
    } catch {
      onFeedbackUpdated?.(messageId, prev);
      setFeedbackError('Chưa lưu được đánh giá.');
    } finally {
      setSavingFeedback(false);
    }
  };

  const notes: string[] = [];
  if (fromCache) notes.push('Trả lời nhanh từ bộ nhớ đệm');
  if (reason === 'client_aborted') notes.push('Đã dừng giữa chừng');

  return (
    <div className="mt-1.5 pt-1.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
      <div className="flex items-center gap-1 min-w-0">
        {notes.length > 0 && (
          <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-500">
            {fromCache && <Sparkles size={11} className="text-primary shrink-0" aria-hidden="true" />}
            <span>{notes.join(' · ')}</span>
          </span>
        )}
        {feedbackError && (
          <span className="text-[10.5px] text-red-500" role="status">
            {feedbackError}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1 ml-auto">
        {typeof messageId === 'number' && messageId > 0 && (
          <>
            <button
              type="button"
              disabled={savingFeedback}
              onClick={() => void handleToggleFeedback(1)}
              aria-label="Trả lời hữu ích"
              aria-pressed={feedback === 1}
              title="Trả lời hữu ích"
              className={`inline-flex items-center justify-center w-6 h-6 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                feedback === 1
                  ? 'bg-emerald-50 text-emerald-600'
                  : 'text-slate-400 hover:text-emerald-600 hover:bg-slate-100'
              }`}
            >
              <ThumbsUp
                size={12.5}
                fill={feedback === 1 ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              disabled={savingFeedback}
              onClick={() => void handleToggleFeedback(-1)}
              aria-label="Trả lời chưa tốt"
              aria-pressed={feedback === -1}
              title="Trả lời chưa tốt"
              className={`inline-flex items-center justify-center w-6 h-6 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                feedback === -1
                  ? 'bg-red-50 text-red-600'
                  : 'text-slate-400 hover:text-red-600 hover:bg-slate-100'
              }`}
            >
              <ThumbsDown
                size={12.5}
                fill={feedback === -1 ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label="Sao chép văn bản thuần"
          title="Sao chép câu trả lời"
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-semibold text-slate-400 hover:text-primary hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          {copied ? (
            <>
              <Check size={12} className="text-emerald-600" aria-hidden="true" />
              <span className="text-emerald-600">Đã chép</span>
            </>
          ) : (
            <>
              <Copy size={12} aria-hidden="true" />
              <span>Chép</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};

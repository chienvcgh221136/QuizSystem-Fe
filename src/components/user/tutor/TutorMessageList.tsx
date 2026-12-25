import React from 'react';
import { AlertCircle, AlertTriangle, ArrowRight, Bot, User as UserIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getActiveExamResumePath } from '../../../api/services';
import type { QuizOptionLetter } from '../../../utils/tutorQuizParser';
import { TutorMessageBody } from './TutorMessageBody';
import { TutorMessageFooter } from './TutorMessageFooter';

export interface TutorChatItem {
  role: 'user' | 'ai';
  text: string;
  sentAt?: string;
  messageId?: number;
  status?: 'complete' | 'incomplete';
  reason?: string | null;
  revision?: number;
  canContinue?: boolean;
  continueCount?: number;
  maxContinueCount?: number;
  feedback?: 1 | -1 | null;
  fromCache?: boolean;
  imageRestored?: boolean;
  errorBanner?: string;
  errorCode?: string;
  errorResultId?: number;
  errorExamId?: number;
  retryAfterSeconds?: number;
}

const getIncompleteReasonLabel = (reason?: string | null): string => {
  switch (reason) {
    case 'length':
      return 'Câu trả lời đã chạm giới hạn độ dài nên chưa kết thúc trọn vẹn.';
    case 'timeout':
      return 'Phản hồi bị ngắt do quá thời gian chờ của máy chủ.';
    case 'client_aborted':
      return 'Bạn đã dừng câu trả lời giữa chừng.';
    case 'stream_interrupted':
    case 'internal_canceled':
    case 'error':
      return 'Phản hồi bị gián đoạn trước khi hoàn tất.';
    default:
      return 'Câu trả lời này chưa hoàn tất.';
  }
};

export interface TutorMessageListProps {
  messages: TutorChatItem[];
  isRunning: boolean;
  isContinuingActive: boolean;
  continuingTargetMessageId: number | null;
  continueBaseText: string;
  revealedStreamDelta: string;
  sendStatus: 'sending' | 'sent' | null;
  onContinueMessage: (item: TutorChatItem) => void;
  onSelectQuizOption?: (letter: QuizOptionLetter, optionText: string) => void;
  onRequestNextQuiz?: () => void;
  onExplainQuizQuestion?: (questionId: number, resultId?: number | null, category?: string) => void;
  onFeedbackUpdated: (messageId: number, feedback: 1 | -1 | null) => void;
  onInternalLinkClick: () => void;
}

/**
 * Danh sách tin nhắn trong khung nổi Gia sư AI (bong bóng người dùng, phản hồi AI,
 * trạng thái đang stream/viết tiếp, bước xử lý `data-buoc`, thanh chân tin `ChanTin`, và banner lỗi/tiếp tục).
 */
export const TutorMessageList: React.FC<TutorMessageListProps> = ({
  messages,
  isRunning,
  isContinuingActive,
  continuingTargetMessageId,
  continueBaseText,
  revealedStreamDelta,
  sendStatus,
  onContinueMessage,
  onSelectQuizOption,
  onRequestNextQuiz,
  onExplainQuizQuestion,
  onFeedbackUpdated,
  onInternalLinkClick,
}) => {
  let lastUserMsgIdx = -1;
  for (let idx = messages.length - 1; idx >= 0; idx -= 1) {
    if (messages[idx].role === 'user') {
      lastUserMsgIdx = idx;
      break;
    }
  }

  return (
    <>
      {messages.map((msg, i) => {
        const isLastUserMsg = i === lastUserMsgIdx;
        const isContinuingThis =
          isContinuingActive &&
          typeof msg.messageId === 'number' &&
          continuingTargetMessageId === msg.messageId;
        const displayText = isContinuingThis
          ? `${continueBaseText}${revealedStreamDelta}`
          : msg.text;
        const hasDisplayText = displayText.trim().length > 0;

        return (
          <div
            key={`${msg.messageId ?? 'local'}-${msg.role}-${i}`}
            className={`flex gap-2 max-w-[88%] sm:max-w-[85%] ${
              msg.role === 'user' ? 'ml-auto flex-row-reverse' : ''
            }`}
          >
            {msg.role === 'ai' ? (
              <div
                aria-hidden="true"
                className="w-7 h-7 rounded-full bg-primary-light text-primary flex items-center justify-center shrink-0 mt-0.5"
              >
                <Bot size={14} />
              </div>
            ) : (
              <div
                aria-hidden="true"
                className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5"
              >
                <UserIcon size={14} />
              </div>
            )}

            <div className={msg.role === 'user' ? 'flex flex-col items-end min-w-0' : 'contents'}>
              <div
                className={`group/msg relative px-3.5 py-2.5 text-[13px] leading-relaxed min-w-0 break-words ${
                  msg.role === 'user'
                    ? 'qc-u450-bb-me rounded-[14px_4px_14px_14px] bg-primary text-white shadow-sm'
                    : 'rounded-[4px_14px_14px_14px] bg-surface-card border border-surface-border text-slate-800 shadow-sm'
                }`}
              >
                {msg.role === 'user' ? (
                  <span className="whitespace-pre-wrap break-words">{msg.text}</span>
                ) : (
                  <>
                    {hasDisplayText && (
                      <TutorMessageBody
                        rawText={displayText}
                        isStreaming={isContinuingThis}
                        quizInteractive={
                          !isRunning &&
                          !isContinuingThis &&
                          i === messages.length - 1 &&
                          msg.status !== 'incomplete' &&
                          !msg.errorBanner
                        }
                        onSelectQuizOption={onSelectQuizOption}
                        onRequestNextQuiz={onRequestNextQuiz}
                        onExplainQuizQuestion={onExplainQuizQuestion}
                        onInternalLinkClick={onInternalLinkClick}
                      />
                    )}
                    {isContinuingThis && (
                      <span
                        aria-hidden="true"
                        className="inline-block w-1.5 h-3.5 bg-primary/70 ml-1 align-middle animate-pulse rounded-sm"
                      />
                    )}
                    {!isContinuingThis && msg.status === 'incomplete' && (
                      <div
                        role="status"
                        className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50/90 px-2.5 py-2 text-[12px] text-amber-950 space-y-1.5"
                      >
                        <div className="flex items-start gap-1.5 font-medium">
                          <AlertTriangle
                            size={14}
                            className="shrink-0 mt-0.5 text-amber-700"
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <span>{getIncompleteReasonLabel(msg.reason)}</span>
                            {typeof msg.continueCount === 'number' &&
                              msg.continueCount > 0 &&
                              typeof msg.maxContinueCount === 'number' && (
                                <span className="ml-1 text-[11px] text-amber-800">
                                  (Đã tiếp tục {msg.continueCount}/{msg.maxContinueCount} lần)
                                </span>
                              )}
                          </div>
                        </div>
                        {msg.imageRestored === false && (
                          <p className="text-[11px] text-amber-800 pl-5">
                            Không khôi phục được hình ảnh gốc; AI tiếp tục trả lời dựa trên ngữ cảnh chữ.
                          </p>
                        )}
                        {msg.canContinue && typeof msg.messageId === 'number' ? (
                          <div className="pl-5 pt-0.5">
                            <button
                              type="button"
                              disabled={isRunning}
                              onClick={() => onContinueMessage(msg)}
                              className="inline-flex items-center gap-1.5 min-h-[30px] px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11.5px] font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600/50"
                            >
                              <span>Tiếp tục trả lời</span>
                              <ArrowRight size={13} aria-hidden="true" />
                            </button>
                          </div>
                        ) : typeof msg.messageId === 'number' && !msg.canContinue ? (
                          <p className="text-[11px] text-amber-800 pl-5">
                            Đã đạt giới hạn tiếp tục cho câu trả lời này. Bạn có thể đặt câu hỏi mới để đi sâu hơn.
                          </p>
                        ) : null}
                      </div>
                    )}
                    {!isContinuingThis && msg.errorBanner && (() => {
                      const examResumePath =
                        msg.errorCode === 'EXAM_IN_PROGRESS'
                          ? getActiveExamResumePath(msg.errorResultId, msg.errorExamId)
                          : null;
                      return (
                        <div
                          role="alert"
                          className="mt-2 first:mt-0 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[12px] text-red-800 space-y-1.5"
                        >
                          <div className="flex items-start gap-1.5">
                            <AlertCircle
                              size={14}
                              className="shrink-0 mt-0.5 text-red-600"
                              aria-hidden="true"
                            />
                            <span className="font-medium break-words">{msg.errorBanner}</span>
                          </div>
                          {examResumePath && (
                            <div className="pl-5 pt-0.5">
                              <Link
                                to={examResumePath}
                                onClick={onInternalLinkClick}
                                className="inline-flex items-center gap-1.5 min-h-[30px] px-3 py-1 rounded-lg bg-primary hover:bg-primary-dark text-white text-[11.5px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                              >
                                <span>Quay lại bài thi</span>
                                <ArrowRight size={13} aria-hidden="true" />
                              </Link>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                    {!isContinuingThis && hasDisplayText && (
                      <TutorMessageFooter
                        text={msg.text}
                        messageId={msg.messageId}
                        feedback={msg.feedback}
                        fromCache={msg.fromCache}
                        reason={msg.reason}
                        onFeedbackUpdated={onFeedbackUpdated}
                      />
                    )}
                  </>
                )}
              </div>
              {isLastUserMsg && sendStatus && (
                <div className={`qc-u005-st ${sendStatus === 'sent' ? 'is-ok' : ''}`}>
                  <span>{sendStatus === 'sent' ? 'Đã gửi' : 'Đang gửi'}</span>
                  <svg viewBox="0 0 16 10" aria-hidden="true">
                    <path d="M1 5.5 4 8.5 9.5 2M7 8.5 15 1" />
                  </svg>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {/* Lượt hỏi mới đang chạy trên server */}
      {isRunning && !isContinuingActive && (
        <div className="flex items-start gap-2 max-w-[88%] sm:max-w-[85%]">
          <div
            aria-hidden="true"
            className="w-7 h-7 rounded-full bg-primary-light text-primary flex items-center justify-center shrink-0 mt-0.5"
          >
            <Bot size={14} />
          </div>
          <div className="flex-1 min-w-0 space-y-2">
            {revealedStreamDelta ? (
              <div className="px-3.5 py-2.5 rounded-[4px_14px_14px_14px] text-[13px] leading-relaxed shadow-sm min-w-0 break-words bg-surface-card border border-surface-border text-slate-800">
                <TutorMessageBody
                  rawText={revealedStreamDelta}
                  isStreaming
                  onInternalLinkClick={onInternalLinkClick}
                />
                <span
                  aria-hidden="true"
                  className="inline-block w-1.5 h-3.5 bg-primary/70 ml-1 align-middle animate-pulse rounded-sm"
                />
              </div>
            ) : (
              <div
                className="px-4 py-3 bg-surface-card border border-surface-border rounded-[4px_14px_14px_14px] inline-flex items-center gap-1.5 shadow-sm"
                role="status"
                aria-label="Gia sư AI đang soạn câu trả lời"
              >
                <div
                  className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce"
                  style={{ animationDelay: '0ms' }}
                />
                <div
                  className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce"
                  style={{ animationDelay: '150ms' }}
                />
                <div
                  className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce"
                  style={{ animationDelay: '300ms' }}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};

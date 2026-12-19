import React from 'react';
import {
  ArrowRight,
  BarChart2,
  CalendarClock,
  Clock,
  HelpCircle,
  Play,
  Sparkles,
} from 'lucide-react';
import type { UserExamItem } from '../../../api/services';
import { Badge, type QuizBadgeStatus } from '../../ui';
import { formatVietnamDateTime } from '../../../utils/examTime';
import { SubjectIcon } from './SubjectIcon';
import { resolveSubjectTheme } from './subjectTheme';
import { ExamStatusBadge } from './ExamStatusBadge';
import { ExamScore } from './ExamScore';

export interface ExamCardAttemptSummary {
  resultId: number;
  score: number;
  maxScore: number;
}

export interface ExamCardProps {
  exam: UserExamItem;
  attempt?: ExamCardAttemptSummary | null;
  isCompleted: boolean;
  isInProgress: boolean;
  passed: boolean | null;
  statusBadge: QuizBadgeStatus;
  availability: string;
  isAssignedExam: boolean;
  scorePct: number;
  scoreStyle: { text: string; bar: string };
  slideIndex: number;
  totalSlides: number;
  isMorphing: boolean;
  onStart: (exam: UserExamItem) => void;
  onAskAi?: (title: string) => void;
}

export const ExamCard: React.FC<ExamCardProps> = ({
  exam,
  attempt,
  isCompleted,
  isInProgress,
  passed,
  statusBadge,
  availability,
  isAssignedExam,
  scorePct,
  scoreStyle,
  slideIndex,
  totalSlides,
  isMorphing,
  onStart,
  onAskAi,
}) => {
  const subjectTheme = resolveSubjectTheme(exam.category);
  const showAiAction = Boolean(isCompleted && attempt && passed === false && onAskAi);

  const primaryActionLabel = isCompleted
    ? 'Xem kết quả'
    : isInProgress
      ? 'Tiếp tục'
      : availability === 'Upcoming'
        ? 'Xem lịch mở'
        : availability === 'Overdue'
          ? 'Quá hạn'
          : 'Bắt đầu làm bài';

  const primaryBtnClass = isCompleted
    ? 'bg-primary hover:bg-primary-dark text-white shadow-sm shadow-primary/20'
    : isInProgress
      ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-sm shadow-amber-600/20'
      : availability === 'Overdue'
        ? 'bg-red-50 hover:bg-red-100 text-red-700 border border-red-200'
        : availability === 'Upcoming'
          ? 'bg-surface-card hover:bg-slate-50 text-[#172033] border border-surface-border shadow-sm'
          : 'bg-primary hover:bg-primary-dark text-white shadow-sm shadow-primary/20';

  return (
    <article
      role="group"
      aria-roledescription="slide"
      aria-label={`${slideIndex + 1} / ${totalSlides}: ${exam.title}`}
      style={isMorphing ? { viewTransitionName: 'exam-card-morph' } : undefined}
      className={`qc-av-card relative overflow-hidden snap-start bg-surface-card border border-slate-200/85 rounded-[18px] p-5 flex flex-col gap-3.5 ${subjectTheme.accentBorderClass}`}
    >
      {/* Subtle top subject accent hairline */}
      <span
        aria-hidden="true"
        className={`qc-av-card-accent absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${subjectTheme.topAccentClass}`}
      />

      {/* Zone 1: Subject Header */}
      <div className="flex items-start justify-between gap-2.5">
        <SubjectIcon category={exam.category} />
        <ExamStatusBadge
          isCompleted={isCompleted}
          isInProgress={isInProgress}
          passed={passed}
          statusBadge={statusBadge}
          isAssignedExam={isAssignedExam}
          availability={availability}
        />
      </div>

      {/* Zone 2: Exam Information */}
      <div className="flex flex-col gap-1.5 min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-bold tracking-wide truncate max-w-[175px] ${subjectTheme.chipClass}`}
          >
            {exam.category || 'Chung'}
          </span>
          {isAssignedExam && <Badge status="Assigned" />}
        </div>

        <h3
          title={exam.title}
          className="text-[15.5px] font-bold text-[#172033] leading-[1.35] tracking-[-0.015em] line-clamp-2 min-h-[2.625rem]"
        >
          {exam.title}
        </h3>
      </div>

      {/* Zone 3: Score Visualization OR Readiness Summary */}
      <div className="flex-1 flex flex-col justify-start">
        {isCompleted && attempt ? (
          <ExamScore
            score={attempt.score}
            maxScore={attempt.maxScore}
            scorePct={scorePct}
            textClass={scoreStyle.text}
            barClass={scoreStyle.bar}
            passed={passed}
          />
        ) : (
          <div className="rounded-xl border border-slate-200/75 bg-slate-50/75 px-3.5 py-2.5 min-h-[70px] flex flex-col justify-center">
            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 mb-0.5">
              {isInProgress ? 'Tiến độ hiện tại' : 'Sẵn sàng luyện tập'}
            </span>
            <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
              {exam.description
                ? exam.description
                : isInProgress
                  ? 'Bạn đang làm dở bài thi này, nhấn tiếp tục để hoàn thành.'
                  : 'Nhấn bắt đầu để xem hướng dẫn chi tiết và làm bài ngay.'}
            </p>
          </div>
        )}
      </div>

      {/* Zone 4: Metadata & Action Buttons */}
      <div className="mt-auto flex flex-col gap-3">
        <div className="pt-3 border-t border-slate-100 flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs font-medium text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Clock size={13} className="shrink-0 text-slate-400" aria-hidden="true" />
              <span className="tabular-nums">{exam.timeLimit} phút</span>
            </span>

            {exam.level && (
              <span className="inline-flex items-center gap-1.5">
                <BarChart2 size={13} className="shrink-0 text-slate-400" aria-hidden="true" />
                <span>{exam.level}</span>
              </span>
            )}

            {typeof exam.questionCount === 'number' && exam.questionCount > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <HelpCircle size={13} className="shrink-0 text-slate-400" aria-hidden="true" />
                <span className="tabular-nums">{exam.questionCount} câu</span>
              </span>
            )}
          </div>

          {isAssignedExam && !isCompleted && !isInProgress && (exam.dueAt || exam.openAt) && (
            <div className="flex items-center gap-1.5 text-[11px] bg-slate-50 rounded-lg px-2 py-1 border border-slate-100">
              <CalendarClock size={12} className="shrink-0 text-slate-500" aria-hidden="true" />
              {availability === 'Upcoming' && exam.openAt ? (
                <span className="text-blue-700 font-semibold truncate">
                  Mở đề: {formatVietnamDateTime(exam.openAt)}
                </span>
              ) : (
                <span
                  className={`truncate ${
                    availability === 'Overdue' ? 'text-red-600 font-semibold' : 'text-slate-600'
                  }`}
                >
                  Hạn nộp: {exam.dueAt ? formatVietnamDateTime(exam.dueAt) : 'Không giới hạn'}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onStart(exam)}
            className={`qc-av-btn qc-av-btn-primary exam-carousel-action flex-1 min-h-[40px] px-3.5 py-2 text-[13px] font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/45 focus-visible:ring-offset-1 disabled:opacity-60 ${primaryBtnClass}`}
          >
            {isInProgress && <Play size={13} fill="currentColor" aria-hidden="true" />}
            <span>{primaryActionLabel}</span>
            {(isCompleted || (!isInProgress && availability === 'Open')) && (
              <ArrowRight size={14} className="qc-av-btn-arrow shrink-0" aria-hidden="true" />
            )}
          </button>

          {showAiAction && onAskAi && (
            <button
              type="button"
              onClick={() => onAskAi(exam.title)}
              title="Nhờ Gia sư AI phân tích bài thi này"
              aria-label={`Nhờ Gia sư AI phân tích bài ${exam.title}`}
              className="qc-av-btn qc-av-ai-btn min-h-[40px] px-3 py-2 rounded-xl bg-gradient-to-r from-violet-50 to-teal-50/90 hover:from-violet-100/90 hover:to-teal-100/80 text-violet-800 border border-violet-200/90 text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/45 focus-visible:ring-offset-1"
            >
              <Sparkles
                size={13}
                className="qc-av-ai-sparkle shrink-0 text-violet-600"
                aria-hidden="true"
              />
              <span>Hỏi AI</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
};

import React from 'react';
import {
  ArrowRight,
  BarChart2,
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock,
  HelpCircle,
  Play,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { UserExamItem } from '../../../api/services';
import { Badge, type QuizBadgeStatus } from '../../ui';
import { formatCountdown, formatVietnamDateTime } from '../../../utils/examTime';
import { ExamScore, SubjectIcon, resolveSubjectTheme } from '../available-exams';

export interface StudentExamAttemptSummary {
  resultId: number;
  score: number;
  maxScore: number;
}

export interface StudentExamGridCardProps {
  exam: UserExamItem;
  attempt?: StudentExamAttemptSummary | null;
  isCompleted: boolean;
  isInProgress: boolean;
  passed: boolean | null;
  statusBadge: QuizBadgeStatus;
  availability: string;
  isAssignedExam: boolean;
  activeTab: 'assigned' | 'all';
  showCategoryChip: boolean;
  isHighlighted: boolean;
  upcomingSeconds: number;
  scorePct: number;
  scoreTextClass: string;
  scoreBarClass: string;
  onStart: (exam: UserExamItem) => void;
  onAskAi?: () => void;
}

export const StudentExamGridCard: React.FC<StudentExamGridCardProps> = ({
  exam,
  attempt,
  isCompleted,
  isInProgress,
  passed,
  statusBadge,
  availability,
  isAssignedExam,
  activeTab,
  showCategoryChip,
  isHighlighted,
  upcomingSeconds,
  scorePct,
  scoreTextClass,
  scoreBarClass,
  onStart,
  onAskAi,
}) => {
  const subjectTheme = resolveSubjectTheme(exam.category);
  const showAiAction = Boolean(isCompleted && attempt && passed === false && onAskAi);
  const showScheduleBox =
    isAssignedExam &&
    (activeTab === 'assigned' || (!isCompleted && !isInProgress && Boolean(exam.openAt || exam.dueAt)));

  const primaryBtnClass = isCompleted
    ? 'bg-primary hover:bg-primary-dark text-white shadow-sm shadow-primary/20'
    : isInProgress
      ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-sm shadow-amber-600/20'
      : isAssignedExam && availability === 'Overdue'
        ? 'bg-red-50 hover:bg-red-100 text-red-700 border border-red-200'
        : isAssignedExam && availability === 'Upcoming'
          ? 'bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200'
          : 'bg-primary hover:bg-primary-dark text-white shadow-sm shadow-primary/20';

  const renderStatusBadge = () => {
    if (isCompleted) {
      if (passed === true) {
        return <Badge status="Passed" icon={<CheckCircle2 size={12} strokeWidth={2.25} />} />;
      }
      if (passed === false) {
        return <Badge status="Failed" icon={<XCircle size={12} strokeWidth={2.25} />} />;
      }
      return <Badge status={statusBadge} dot />;
    }
    if (isInProgress) {
      return (
        <Badge status="In_Progress" icon={<Clock size={12} strokeWidth={2.25} />}>
          Đang thi
        </Badge>
      );
    }
    if (isAssignedExam) {
      return (
        <Badge
          status={(availability as 'Open' | 'Upcoming' | 'Overdue' | 'Cancelled') || 'Open'}
          dot
        />
      );
    }
    return (
      <Badge
        status="NotStarted"
        icon={<Circle size={11} strokeWidth={2.25} className="text-slate-400" />}
      >
        Chưa làm
      </Badge>
    );
  };

  return (
    <article
      id={`exam-${exam.examId}`}
      className={`qc-exams-card relative overflow-hidden h-full bg-surface-card border rounded-2xl p-5 flex flex-col gap-3.5 ${
        isHighlighted
          ? 'border-primary ring-2 ring-primary ring-offset-2 bg-primary-light/15 animate-pulse'
          : `border-slate-200/85 ${subjectTheme.accentBorderClass}`
      }`}
    >
      {/* Subtle subject top hairline accent */}
      <span
        aria-hidden="true"
        className={`qc-exams-card-accent absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${subjectTheme.topAccentClass}`}
      />

      {/* A. Subject Header */}
      <div className="flex items-start justify-between gap-2.5">
        <SubjectIcon category={exam.category} />
        {renderStatusBadge()}
      </div>

      {/* Category & Title */}
      <div className="flex flex-col gap-1.5 min-w-0">
        {(showCategoryChip || (exam.accessMode === 'Assigned' && activeTab === 'all')) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {showCategoryChip && (
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-bold tracking-wide truncate max-w-[180px] ${subjectTheme.chipClass}`}
              >
                {exam.category || 'Chung'}
              </span>
            )}
            {exam.accessMode === 'Assigned' && activeTab === 'all' && <Badge status="Assigned" />}
          </div>
        )}

        <h3
          title={exam.title}
          className="text-[15.5px] font-bold text-[#172033] leading-[1.35] tracking-[-0.015em] line-clamp-2 min-h-[2.625rem]"
        >
          {exam.title}
        </h3>
      </div>

      {/* B / C / D. Score OR Readiness OR In-Progress Body */}
      <div className="flex-1 flex flex-col gap-2.5 justify-start">
        {isCompleted && attempt ? (
          <ExamScore
            score={attempt.score}
            maxScore={attempt.maxScore}
            scorePct={scorePct}
            textClass={scoreTextClass}
            barClass={scoreBarClass}
            passed={passed}
          />
        ) : isInProgress ? (
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 min-h-[70px] flex flex-col justify-center">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-amber-700 mb-0.5">
              Đang làm bài
            </span>
            <p className="text-xs text-amber-900/85 line-clamp-2 leading-relaxed">
              Phiên làm bài của bạn vẫn đang được lưu. Nhấn tiếp tục để hoàn thành trước khi hết giờ.
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200/75 bg-slate-50/75 px-3.5 py-2.5 min-h-[70px] flex flex-col justify-center">
            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 mb-0.5">
              Sẵn sàng luyện tập
            </span>
            <p
              title={exam.description ?? undefined}
              className="text-xs text-slate-600 line-clamp-2 leading-relaxed"
            >
              {exam.description
                ? exam.description
                : 'Xem chi tiết cấu trúc đề thi và bắt đầu làm bài ngay khi bạn sẵn sàng.'}
            </p>
          </div>
        )}

        {/* Assigned Schedule Details */}
        {showScheduleBox && (
          <div className="rounded-xl bg-slate-50/90 border border-slate-200/70 px-3 py-2 text-[11.5px] text-slate-600 flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-slate-500">
                <CalendarClock size={12} aria-hidden="true" />
                Mở đề:
              </span>
              <strong className="text-slate-800 font-semibold truncate">
                {exam.openAt ? formatVietnamDateTime(exam.openAt) : 'Mở ngay'}
              </strong>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Hạn nộp:</span>
              <strong
                className={`font-semibold truncate ${
                  availability === 'Overdue' && !isCompleted && !isInProgress
                    ? 'text-red-600'
                    : 'text-slate-800'
                }`}
              >
                {exam.dueAt ? formatVietnamDateTime(exam.dueAt) : 'Không giới hạn'}
              </strong>
            </div>
            {upcomingSeconds > 0 && (
              <div className="text-blue-700 font-bold tabular-nums pt-0.5 border-t border-slate-200/70">
                Mở sau: {formatCountdown(upcomingSeconds)}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Metadata & E. Actions */}
      <div className="mt-auto flex flex-col gap-3">
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs font-medium text-slate-600">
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

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onStart(exam)}
            className={`qc-exams-action qc-exams-primary-btn flex-1 min-h-[44px] px-3.5 py-2 text-[13px] font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/45 focus-visible:ring-offset-1 disabled:opacity-60 ${primaryBtnClass}`}
          >
            {isCompleted ? (
              <>
                <span>Xem kết quả</span>
                <ArrowRight size={14} className="qc-exams-btn-arrow shrink-0" aria-hidden="true" />
              </>
            ) : isInProgress ? (
              <>
                <Play size={13} fill="currentColor" aria-hidden="true" />
                <span>Tiếp tục làm bài</span>
              </>
            ) : isAssignedExam && availability === 'Upcoming' ? (
              <span>Xem lịch mở đề</span>
            ) : isAssignedExam && availability === 'Overdue' ? (
              <span>Xem chi tiết (Quá hạn)</span>
            ) : (
              <>
                <span>Xem thông tin & Làm bài</span>
                <ArrowRight size={14} className="qc-exams-btn-arrow shrink-0" aria-hidden="true" />
              </>
            )}
          </button>

          {showAiAction && onAskAi && (
            <button
              type="button"
              onClick={onAskAi}
              title="Nhờ Gia sư AI phân tích bài thi này"
              aria-label={`Nhờ Gia sư AI phân tích bài ${exam.title}`}
              className="qc-exams-action qc-exams-ai-btn min-h-[44px] px-3 py-2 rounded-xl bg-gradient-to-r from-violet-50 to-teal-50/90 hover:from-violet-100/90 hover:to-teal-100/80 text-violet-800 border border-violet-200/90 text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/45 focus-visible:ring-offset-1"
            >
              <Sparkles
                size={13}
                className="qc-exams-ai-sparkle shrink-0 text-violet-600"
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

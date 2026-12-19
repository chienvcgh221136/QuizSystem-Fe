import React from 'react';
import { CheckCircle2, Circle, Clock, XCircle } from 'lucide-react';
import { Badge, type QuizBadgeStatus } from '../../ui';

export interface ExamStatusBadgeProps {
  isCompleted: boolean;
  isInProgress: boolean;
  passed: boolean | null;
  statusBadge: QuizBadgeStatus;
  isAssignedExam: boolean;
  availability: string;
}

export const ExamStatusBadge: React.FC<ExamStatusBadgeProps> = ({
  isCompleted,
  isInProgress,
  passed,
  statusBadge,
  isAssignedExam,
  availability,
}) => {
  if (isCompleted) {
    if (passed === true) {
      return (
        <Badge
          status="Passed"
          icon={<CheckCircle2 size={12} strokeWidth={2.25} />}
          className="shadow-[0_1px_2px_rgba(16,185,129,0.08)]"
        />
      );
    }
    if (passed === false) {
      return (
        <Badge
          status="Failed"
          icon={<XCircle size={12} strokeWidth={2.25} />}
          className="shadow-[0_1px_2px_rgba(239,68,68,0.08)]"
        />
      );
    }
    return <Badge status={statusBadge} dot />;
  }

  if (isInProgress) {
    return (
      <Badge status="In_Progress" icon={<Clock size={12} strokeWidth={2.25} />}>
        Đang làm bài
      </Badge>
    );
  }

  if (isAssignedExam && (availability === 'Upcoming' || availability === 'Overdue')) {
    return <Badge status={availability as 'Upcoming' | 'Overdue'} dot />;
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

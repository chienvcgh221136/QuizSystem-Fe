import React from 'react';
import { BookOpen } from 'lucide-react';
import { resolveSubjectTheme } from './subjectTheme';

export interface SubjectIconProps {
  category?: string | null;
  size?: number;
  className?: string;
}

export const SubjectIcon: React.FC<SubjectIconProps> = ({
  category,
  size = 21,
  className = '',
}) => {
  const { Icon, monogram, tileClass } = resolveSubjectTheme(category);
  const ResolvedIcon = Icon ?? BookOpen;

  return (
    <div
      className={`qc-av-subject-tile w-11 h-11 rounded-[12px] ring-1 ring-inset shadow-[0_2px_6px_-3px_rgba(15,23,42,0.14)] flex items-center justify-center shrink-0 ${tileClass} ${className}`}
      aria-hidden="true"
    >
      {monogram ? (
        <span className="font-extrabold text-[14px] tracking-[-0.04em] leading-none select-none">
          {monogram}
        </span>
      ) : (
        <ResolvedIcon size={size} strokeWidth={2} />
      )}
    </div>
  );
};

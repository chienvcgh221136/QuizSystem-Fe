import React from 'react';
import { Sparkles } from 'lucide-react';
import { UserChatAvatarIcon } from '../../ui/UserChatAvatarIcon';
import { buildVietnamGreeting, getPageAwareSuggestions } from '../../../utils/tutorUiHelpers';

export interface TutorWelcomeSuggestionsProps {
  fullName?: string | null;
  pathname: string;
  onSelectPrompt: (prompt: string) => void;
}

/**
 * Màn chào Gia sư AI dùng lại `UserChatAvatarIcon` có sẵn và câu hỏi gợi ý theo trang hiện tại.
 */
export const TutorWelcomeSuggestions: React.FC<TutorWelcomeSuggestionsProps> = ({
  fullName,
  pathname,
  onSelectPrompt,
}) => {
  const greeting = buildVietnamGreeting(fullName);
  const suggestions = getPageAwareSuggestions(pathname);

  return (
    <div className="flex flex-col items-center text-center px-3 py-5 gap-3">
      <div className="w-14 h-14 rounded-2xl bg-primary-light/80 border border-primary/20 flex items-center justify-center shadow-sm">
        <UserChatAvatarIcon size={42} />
      </div>
      <div className="space-y-1 max-w-[290px]">
        <h3 className="text-[14.5px] font-bold text-slate-900">{greeting}</h3>
        <p className="text-[12px] text-slate-500 leading-relaxed">
          Mình là Gia sư AI của QuizChat. Hỏi lý thuyết, giải thích câu sai hay xin gợi ý lộ trình ôn tập nhé!
        </p>
      </div>

      <div className="w-full space-y-1.5 pt-1 text-left">
        <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-400 px-1">
          <Sparkles size={11.5} className="text-primary" aria-hidden="true" />
          <span>Gợi ý cho trang này</span>
        </div>
        {suggestions.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => onSelectPrompt(prompt)}
            className="w-full text-left px-3 py-2 rounded-xl border border-surface-border bg-surface-card hover:border-primary/40 hover:bg-primary-light/30 text-[12.5px] font-medium text-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            {prompt}
          </button>
        ))}
      </div>
    </div>
  );
};

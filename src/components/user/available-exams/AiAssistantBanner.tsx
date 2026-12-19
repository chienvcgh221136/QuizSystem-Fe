import React from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';

export interface AiAssistantBannerProps {
  onStartChat: () => void;
}

export const AiAssistantBanner: React.FC<AiAssistantBannerProps> = ({ onStartChat }) => (
  <div className="qc-av-ai-banner relative overflow-hidden rounded-[18px] border border-violet-200/80 px-4 py-3.5 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-5">
    {/* Decorative soft shapes */}
    <span aria-hidden="true" className="qc-av-ai-orb qc-av-ai-orb--1" />
    <span aria-hidden="true" className="qc-av-ai-orb qc-av-ai-orb--2" />

    <div className="relative z-10 flex items-center gap-3.5 min-w-0">
      <div
        className="w-11 h-11 rounded-xl bg-gradient-to-br from-violet-600 via-indigo-600 to-teal-500 text-white shadow-sm shadow-violet-500/25 flex items-center justify-center shrink-0"
        aria-hidden="true"
      >
        <Sparkles size={20} strokeWidth={2} />
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-[15px] sm:text-base font-extrabold text-[#172033] tracking-tight leading-snug">
            Hỏi AI ngay!
          </h3>
          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-violet-100/90 border border-violet-200/70 text-[10.5px] font-bold text-violet-700 leading-none">
            Gia sư AI
          </span>
        </div>
        <p className="text-xs sm:text-[13px] text-slate-600 mt-0.5 leading-snug line-clamp-2 sm:truncate">
          Giải đáp thắc mắc, phân tích đề thi và nhận gợi ý học tập thông minh.
        </p>
      </div>
    </div>

    <button
      type="button"
      onClick={onStartChat}
      className="qc-av-btn qc-av-btn-primary qc-av-ai-cta relative z-10 w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white text-[13px] font-bold shadow-sm shadow-violet-600/20 inline-flex items-center justify-center gap-1.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/50 focus-visible:ring-offset-2"
    >
      <Sparkles size={14} className="qc-av-ai-sparkle shrink-0" aria-hidden="true" />
      <span>Bắt đầu trò chuyện</span>
      <ArrowRight size={14} className="qc-av-btn-arrow shrink-0" aria-hidden="true" />
    </button>
  </div>
);

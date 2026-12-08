import React, { useCallback, useId, useState, useRef, useEffect } from 'react';
import axios from 'axios';
import Markdown from 'react-markdown';
import { chatbotApi, TutorStreamError, type TutorRequestPayload } from '../../api/services';
import { useAuth } from '../../context/auth-context';
import { Send, Bot, User as UserIcon, X, CheckCircle, RotateCcw, Sparkles } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

interface ChatItem {
  role: 'user' | 'ai';
  text: string;
}

interface ChatState {
  ownerKey: string | null;
  items: ChatItem[];
}

export interface OpenTutorEventDetail {
  prompt?: string;
  resultId?: number;
  questionOrder?: number;
  questionId?: number;
  autoSend?: boolean;
}

const MAX_TUTOR_MESSAGE_CHARS = 2000;

const INITIAL_TUTOR_GREETING: ChatItem = {
  role: 'ai',
  text: 'Xin chào! Mình là Gia sư AI. Bạn có thể hỏi bài, xem phân tích điểm yếu, luyện lại câu từng sai hoặc nhờ gợi ý đề thi phù hợp nhé.',
};

const readStoredMessages = (storageKey: string | null): ChatItem[] => {
  if (!storageKey) return [INITIAL_TUTOR_GREETING];
  try {
    const saved = sessionStorage.getItem(storageKey);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (
        Array.isArray(parsed) &&
        parsed.length > 0 &&
        parsed.every(
          (item): item is ChatItem =>
            Boolean(item) &&
            typeof item === 'object' &&
            ((item as ChatItem).role === 'user' || (item as ChatItem).role === 'ai') &&
            typeof (item as ChatItem).text === 'string'
        )
      ) {
        return parsed;
      }
    }
  } catch {
    // Bỏ qua dữ liệu chat lỗi trong sessionStorage
  }
  return [INITIAL_TUTOR_GREETING];
};

const getTutorErrorMessage = (err: unknown): string => {
  if (err instanceof TutorStreamError) {
    if (err.status === 429) {
      return err.message || 'Bạn đang gửi câu hỏi quá nhanh. Vui lòng đợi ít phút rồi thử lại.';
    }
    if (err.status === 400 || err.status === 413) {
      return err.message || 'Tin nhắn không hợp lệ hoặc cuộc trò chuyện quá dài. Hãy thử làm mới hội thoại.';
    }
    if (err.status && err.status >= 500) {
      return err.message || 'Dịch vụ Gia sư AI tạm thời gián đoạn. Vui lòng thử lại sau.';
    }
    return err.message || 'Không thể nhận phản hồi từ Gia sư AI. Vui lòng thử lại.';
  }
  if (axios.isAxiosError(err)) {
    if (!err.response) {
      return 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng và thử lại.';
    }
    const status = err.response.status;
    const serverMsg = (err.response.data as { message?: string } | undefined)?.message;
    if (typeof serverMsg === 'string' && serverMsg.trim()) {
      return serverMsg.trim();
    }
    if (status === 429) {
      return 'Bạn đang gửi câu hỏi quá nhanh. Vui lòng đợi ít phút rồi thử lại.';
    }
    if (status === 400 || status === 413) {
      return 'Tin nhắn không hợp lệ hoặc cuộc trò chuyện quá dài. Hãy thử làm mới hội thoại.';
    }
    if (status >= 500) {
      return 'Dịch vụ Gia sư AI tạm thời gián đoạn. Vui lòng thử lại sau.';
    }
  }
  if (err instanceof TypeError) {
    return 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng và thử lại.';
  }
  return 'Không thể nhận phản hồi từ Gia sư AI. Vui lòng thử lại.';
};

const UserChatbot: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();

  const resultRouteMatch = location.pathname.match(/^\/user\/result\/(\d+)$/);
  const activeResultId = resultRouteMatch ? Number(resultRouteMatch[1]) : undefined;

  const storageKey =
    typeof user?.userId === 'number'
      ? `user_chat_messages_${user.userId}`
      : user?.username
        ? `user_chat_messages_${user.username.toLowerCase()}`
        : null;

  const [isOpen, setIsOpen] = useState(false);
  const [chatState, setChatState] = useState<ChatState>(() => ({
    ownerKey: storageKey,
    items: readStoredMessages(storageKey),
  }));
  const messages = chatState.ownerKey === storageKey ? chatState.items : readStoredMessages(storageKey);
  const [streamingText, setStreamingText] = useState('');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [clearing, setClearing] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  const busyRef = useRef(false);
  const streamAbortRef = useRef<AbortController | null>(null);
  const inputId = useId();

  const quickPrompts = activeResultId
    ? [
        'Phân tích bài thi này giúp mình',
        'Giải thích các câu sai ở bài này',
        'Phân tích điểm yếu của mình',
        'Đố lại 1 câu từng sai',
      ]
    : [
        'Phân tích điểm yếu của mình',
        'Giải thích các câu sai gần nhất',
        'Đố lại 1 câu từng sai',
        'Gợi ý đề thi phù hợp',
      ];

  // Dọn key legacy dùng chung và đồng bộ lịch sử chat từ DB cho user hiện tại
  useEffect(() => {
    try {
      sessionStorage.removeItem('user_chat_messages');
    } catch {
      // Bỏ qua nếu sessionStorage không khả dụng
    }

    if (!storageKey) return;
    let active = true;
    chatbotApi
      .getTutorHistory()
      .then((res) => {
        if (!active) return;
        const dbItems = res.data?.messages;
        if (!Array.isArray(dbItems) || dbItems.length === 0) return;

        const normalized: ChatItem[] = dbItems.filter(
          (item): item is ChatItem =>
            Boolean(item) &&
            (item.role === 'user' || item.role === 'ai') &&
            typeof item.text === 'string' &&
            item.text.trim().length > 0
        );
        if (normalized.length === 0) return;

        setChatState((prev) => {
          const currentItems =
            prev.ownerKey === storageKey ? prev.items : readStoredMessages(storageKey);
          // Nếu đang có phiên local nhiều tin hơn hoặc tương đương, giữ nguyên; nếu mới mở/thiếu lịch sử thì đồng bộ từ DB
          if (currentItems.length > 1) {
            return prev;
          }
          return {
            ownerKey: storageKey,
            items: [INITIAL_TUTOR_GREETING, ...normalized],
          };
        });
      })
      .catch(() => {
        // Giữ dữ liệu sessionStorage nếu chưa đồng bộ được lịch sử từ DB
      });

    return () => {
      active = false;
    };
  }, [storageKey]);

  useEffect(() => {
    if (chatState.ownerKey && chatState.ownerKey === storageKey) {
      try {
        sessionStorage.setItem(chatState.ownerKey, JSON.stringify(chatState.items));
      } catch {
        // Bỏ qua nếu sessionStorage đầy
      }
    }
    if (isOpen) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatState, streamingText, isOpen, storageKey]);

  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      inputRef.current?.focus();
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setIsOpen(false);
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      launcherRef.current?.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
    };
  }, []);

  const appendMessage = useCallback(
    (item: ChatItem) => {
      setChatState((prev) => {
        const baseItems = prev.ownerKey === storageKey ? prev.items : readStoredMessages(storageKey);
        return {
          ownerKey: storageKey,
          items: [...baseItems, item],
        };
      });
    },
    [storageKey]
  );

  const sendTutorMessage = useCallback(
    async (
      rawText: string,
      options?: { resultId?: number; questionOrder?: number; questionId?: number }
    ) => {
      const userMsg = rawText.trim();
      if (!userMsg || busyRef.current) return;

      if (userMsg.length > MAX_TUTOR_MESSAGE_CHARS) {
        appendMessage({
          role: 'ai',
          text: `Tin nhắn tối đa ${MAX_TUTOR_MESSAGE_CHARS} ký tự. Bạn vui lòng rút gọn câu hỏi nhé.`,
        });
        return;
      }

      busyRef.current = true;
      setInput('');
      setStreamingText('');
      appendMessage({ role: 'user', text: userMsg });
      setSending(true);

      const payload: TutorRequestPayload = {
        message: userMsg,
        resultId: options?.resultId ?? activeResultId,
        questionOrder: options?.questionOrder,
        questionId: options?.questionId,
      };

      const abortController = new AbortController();
      streamAbortRef.current = abortController;

      let accumulated = '';
      try {
        const streamedFinal = await chatbotApi.streamTutor(
          payload,
          (chunk) => {
            accumulated += chunk;
            setStreamingText(accumulated);
          },
          abortController.signal
        );

        const finalReply = (streamedFinal || accumulated).trim();
        appendMessage({
          role: 'ai',
          text: finalReply || 'Mình chưa có câu trả lời phù hợp lúc này.',
        });
      } catch (err) {
        if (abortController.signal.aborted) {
          return;
        }
        // Nếu có chunk trước khi lỗi kết nối streaming hoặc bị lỗi server, thông báo rõ
        if (accumulated.trim()) {
          appendMessage({ role: 'ai', text: accumulated.trim() });
        } else {
          appendMessage({ role: 'ai', text: getTutorErrorMessage(err) });
        }
      } finally {
        streamAbortRef.current = null;
        busyRef.current = false;
        setStreamingText('');
        setSending(false);
      }
    },
    [activeResultId, appendMessage]
  );

  // Lắng nghe sự kiện mở Gia sư AI từ các trang khác (ví dụ ExamResult)
  useEffect(() => {
    const handleOpenTutor = (event: Event) => {
      const customEvt = event as CustomEvent<OpenTutorEventDetail | undefined>;
      const detail = customEvt.detail;
      setIsOpen(true);

      if (!detail?.prompt) return;
      if (detail.autoSend) {
        void sendTutorMessage(detail.prompt, {
          resultId: detail.resultId,
          questionOrder: detail.questionOrder,
          questionId: detail.questionId,
        });
      } else {
        setInput(detail.prompt);
      }
    };

    window.addEventListener('quizchat:open-tutor', handleOpenTutor);
    return () => window.removeEventListener('quizchat:open-tutor', handleOpenTutor);
  }, [sendTutorMessage]);

  const handleSend = () => {
    void sendTutorMessage(input);
  };

  const handleClearHistory = async () => {
    if (busyRef.current || sending || clearing) return;
    busyRef.current = true;
    setClearing(true);
    try {
      await chatbotApi.clearHistory('tutor');
      if (storageKey) {
        try {
          sessionStorage.removeItem(storageKey);
        } catch {
          // Bỏ qua nếu sessionStorage không khả dụng
        }
      }
      setChatState({ ownerKey: storageKey, items: [INITIAL_TUTOR_GREETING] });
    } catch (err) {
      appendMessage({ role: 'ai', text: getTutorErrorMessage(err) });
    } finally {
      busyRef.current = false;
      setClearing(false);
    }
  };

  const renderMarkdownText = (rawText: string) => {
    return (
      <Markdown
        components={{
          p: ({ children }) => (
            <p className="mb-1.5 last:mb-0 whitespace-pre-wrap break-words">{children}</p>
          ),
          ul: ({ children }) => (
            <ul className="list-disc pl-4 mb-1.5 last:mb-0 space-y-0.5">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-4 mb-1.5 last:mb-0 space-y-0.5">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          h1: ({ children }) => <p className="font-bold text-slate-900 mb-1">{children}</p>,
          h2: ({ children }) => <p className="font-bold text-slate-900 mb-1">{children}</p>,
          h3: ({ children }) => <p className="font-bold text-slate-900 mb-1">{children}</p>,
          pre: ({ children }) => (
            <pre className="bg-slate-900 text-slate-100 rounded-lg p-2.5 my-1.5 text-[12px] font-mono overflow-x-auto [&>code]:bg-transparent [&>code]:text-inherit [&>code]:p-0 [&>code]:rounded-none">
              {children}
            </pre>
          ),
          code: ({ children }) => (
            <code className="bg-slate-100 text-slate-800 px-1 py-0.5 rounded text-[12px] font-mono">
              {children}
            </code>
          ),
          a: ({ href, children }) => {
            const rawHref = (href ?? '').trim();
            if (!rawHref) return <span>{children}</span>;

            if (/^https?:\/\//i.test(rawHref)) {
              return (
                <a
                  href={rawHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline font-bold hover:text-primary-dark break-words focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
                >
                  {children}
                </a>
              );
            }

            if (rawHref.startsWith('/') || !rawHref.includes(':')) {
              let toPath = rawHref.startsWith('/') ? rawHref : `/${rawHref}`;
              if (toPath.startsWith('/exam/')) {
                const examId = toPath.split('/').pop();
                if (examId && /^\d+$/.test(examId)) {
                  toPath = `/user/exams?examId=${examId}`;
                }
              }
              return (
                <Link
                  to={toPath}
                  onClick={() => setIsOpen(false)}
                  className="text-primary underline font-bold hover:text-primary-dark break-words focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
                >
                  {children}
                </Link>
              );
            }

            return <span>{children}</span>;
          },
        }}
      >
        {rawText}
      </Markdown>
    );
  };

  // Đưa Markdown thành link và Card kết quả / đề thi nếu có trong tin nhắn AI
  const renderAiMessageText = (text: string) => {
    const cardRegex = /\[(CARD_RESULT|CARD_EXAM)\|([^|\]]+)\|([^|\]]+)\|([^|\]]*)\]/g;
    const parts = text.split(cardRegex);

    if (parts.length === 1) {
      return renderMarkdownText(text);
    }

    const elements: React.ReactNode[] = [];
    for (let i = 0; i < parts.length; i += 5) {
      const textSegment = parts[i];
      if (textSegment && textSegment.trim()) {
        elements.push(<React.Fragment key={`md-${i}`}>{renderMarkdownText(textSegment)}</React.Fragment>);
      }

      if (i + 1 < parts.length) {
        const cardType = parts[i + 1];
        const rawId = parts[i + 2].trim();
        const title = parts[i + 3].trim();
        const category = parts[i + 4].trim() || 'Chung';

        if (!/^\d+$/.test(rawId)) {
          elements.push(
            <span key={`invalid-${i}`} className="font-medium">
              {title}
            </span>
          );
          continue;
        }

        const isResult = cardType === 'CARD_RESULT';
        const linkTo = isResult ? `/user/result/${rawId}` : `/user/exams?examId=${rawId}`;
        const badgeText = isResult ? 'Đã hoàn thành' : 'Đề thi';
        const badgeColor = isResult ? 'bg-black/80' : 'bg-orange-500/90';

        elements.push(
          <Link
            key={`card-${i}`}
            to={linkTo}
            onClick={() => setIsOpen(false)}
            className="block my-3 w-full border border-surface-border rounded-xl overflow-hidden hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300 bg-surface-card group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <div className="w-full h-[96px] relative overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-br from-primary to-sidebar group-hover:scale-105 transition-transform duration-500 ease-out flex items-center justify-center">
                <Bot
                  size={52}
                  aria-hidden="true"
                  className="text-white opacity-20 group-hover:opacity-30 transition-opacity duration-300"
                />
              </div>

              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors duration-300 flex items-center justify-center">
                <div className="bg-white text-primary rounded-full p-2.5 opacity-0 group-hover:opacity-100 transform translate-y-3 group-hover:translate-y-0 transition-all duration-300 shadow-lg">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M5 12h14" />
                    <path d="m12 5 7 7-7 7" />
                  </svg>
                </div>
              </div>

              <div className={`absolute bottom-2 right-2 ${badgeColor} text-white text-[11px] px-2 py-0.5 rounded-md font-medium backdrop-blur-sm border border-white/10 z-10`}>
                {badgeText}
              </div>
            </div>

            <div className="p-3 flex gap-3 relative bg-surface-card z-10">
              <div className="w-8 h-8 rounded-full bg-primary-light flex items-center justify-center shrink-0 mt-0.5 text-primary group-hover:bg-primary group-hover:text-white transition-colors duration-300">
                <CheckCircle size={16} aria-hidden="true" />
              </div>

              <div className="flex-1 min-w-0">
                <h4 className="font-bold text-slate-900 text-[13px] line-clamp-2 leading-snug group-hover:text-primary transition-colors duration-300">
                  {title}
                </h4>
                <div className="text-[11px] text-slate-600 mt-1.5 flex flex-wrap items-center gap-1.5 font-medium">
                  <span className="bg-surface-muted px-1.5 py-0.5 rounded text-slate-700">
                    Môn: {category}
                  </span>
                  <span className="w-1 h-1 rounded-full bg-slate-300" aria-hidden="true" />
                  <span className="text-primary font-semibold group-hover:underline">
                    Xem chi tiết
                  </span>
                </div>
              </div>
            </div>
          </Link>
        );
      }
    }
    return <div>{elements}</div>;
  };

  return (
    <>
      {/* 1. NÚT AI */}
      {!isOpen && (
        <button
          ref={launcherRef}
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Mở cửa sổ Gia sư AI"
          className="fixed bottom-5 right-5 sm:bottom-8 sm:right-8 w-14 h-14 bg-primary text-white rounded-full flex items-center justify-center shadow-2xl shadow-green-900/30 hover:bg-primary-dark hover:-translate-y-1 transition-all z-40 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <Bot size={26} aria-hidden="true" />
          <span
            aria-hidden="true"
            className="hidden sm:block absolute right-full mr-3 bg-slate-900 text-white text-xs font-bold px-3 py-1.5 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap"
          >
            Hỏi Gia sư AI
          </span>
        </button>
      )}

      {/* 2. KHUNG CHAT */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Cửa sổ trò chuyện Gia sư AI"
          className="fixed inset-3 sm:inset-auto sm:bottom-6 sm:right-6 w-auto sm:w-[400px] md:w-[440px] lg:w-[480px] max-w-[calc(100vw-1.5rem)] h-[calc(100dvh-1.5rem)] sm:h-[600px] sm:max-h-[82vh] bg-surface-card rounded-2xl shadow-2xl border border-surface-border flex flex-col overflow-hidden z-50 animate-in slide-in-from-bottom-5 fade-in duration-200"
        >
          {/* Header */}
          <div className="px-4 py-3 bg-primary flex items-center justify-between text-white shadow-sm z-10 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                <Bot size={18} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-sm truncate">Gia sư AI</h3>
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-100 font-medium">
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse"
                    aria-hidden="true"
                  />
                  {activeResultId ? `Đang xem kết quả #${activeResultId}` : 'Đang hoạt động'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => void handleClearHistory()}
                disabled={sending || clearing}
                aria-label="Làm mới cuộc trò chuyện"
                title="Làm mới cuộc trò chuyện"
                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/20 disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white shrink-0"
              >
                <RotateCcw size={16} className={clearing ? 'animate-spin' : ''} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Đóng Gia sư AI"
                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white shrink-0"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div
            role="log"
            aria-live="polite"
            aria-label="Nội dung cuộc trò chuyện"
            className="flex-1 overflow-y-auto p-4 flex flex-col gap-4 bg-surface-bg"
          >
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`flex gap-2 max-w-[88%] sm:max-w-[85%] ${
                  msg.role === 'user' ? 'ml-auto flex-row-reverse' : ''
                }`}
              >
                <div
                  aria-hidden="true"
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                    msg.role === 'ai'
                      ? 'bg-primary text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {msg.role === 'ai' ? <Bot size={14} /> : <UserIcon size={14} />}
                </div>
                <div
                  className={`px-3.5 sm:px-4 py-2.5 rounded-2xl text-[13px] leading-relaxed shadow-sm min-w-0 break-words ${
                    msg.role === 'user'
                      ? 'bg-primary text-white rounded-tr-sm'
                      : 'bg-surface-card border border-surface-border text-slate-800 rounded-tl-sm'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <span className="whitespace-pre-wrap break-words">{msg.text}</span>
                  ) : (
                    renderAiMessageText(msg.text)
                  )}
                </div>
              </div>
            ))}

            {sending && streamingText && (
              <div className="flex gap-2 max-w-[88%] sm:max-w-[85%]">
                <div
                  aria-hidden="true"
                  className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center shrink-0"
                >
                  <Bot size={14} />
                </div>
                <div className="px-3.5 sm:px-4 py-2.5 rounded-2xl rounded-tl-sm text-[13px] leading-relaxed shadow-sm min-w-0 break-words bg-surface-card border border-surface-border text-slate-800">
                  {renderAiMessageText(streamingText)}
                  <span
                    aria-hidden="true"
                    className="inline-block w-1.5 h-3.5 bg-primary/70 ml-1 align-middle animate-pulse rounded-sm"
                  />
                </div>
              </div>
            )}

            {sending && !streamingText && (
              <div
                className="flex gap-2 max-w-[85%]"
                role="status"
                aria-label="Gia sư AI đang soạn câu trả lời"
              >
                <div
                  aria-hidden="true"
                  className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center shrink-0"
                >
                  <Bot size={14} />
                </div>
                <div className="px-4 py-3 bg-surface-card border border-surface-border rounded-2xl rounded-tl-sm flex items-center gap-1.5 shadow-sm">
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
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Quick Prompts */}
          {!sending && !clearing && (
            <div
              aria-label="Gợi ý câu hỏi nhanh"
              className="px-3 pt-2 pb-1 bg-surface-card border-t border-surface-border/70 flex items-center gap-1.5 overflow-x-auto shrink-0"
            >
              <Sparkles size={13} className="text-primary shrink-0" aria-hidden="true" />
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendTutorMessage(prompt)}
                  className="px-2.5 py-1 rounded-full bg-primary-light/70 hover:bg-primary-light text-primary-dark text-[11px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 shrink-0"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          {/* Input Area */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-3 bg-surface-card border-t border-surface-border/60 shrink-0"
          >
            <label htmlFor={inputId} className="sr-only">
              Nhập câu hỏi cho Gia sư AI
            </label>
            <div className="flex items-center gap-2 bg-surface-bg p-1 rounded-full border border-surface-border focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-all">
              <input
                ref={inputRef}
                id={inputId}
                type="text"
                maxLength={MAX_TUTOR_MESSAGE_CHARS}
                disabled={sending || clearing}
                className="flex-1 bg-transparent px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none min-w-0 disabled:opacity-60"
                placeholder="Hỏi bài AI..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />
              <button
                type="submit"
                disabled={!input.trim() || sending || clearing}
                aria-label="Gửi tin nhắn"
                className="w-8 h-8 rounded-full bg-primary text-white flex items-center justify-center hover:bg-primary-dark disabled:opacity-50 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <Send size={14} className="ml-0.5" aria-hidden="true" />
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};

export default UserChatbot;

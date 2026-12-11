import React, { useCallback, useId, useState, useRef, useEffect } from 'react';
import axios from 'axios';
import Markdown from 'react-markdown';
import { chatbotApi, TutorStreamError, type TutorRequestPayload } from '../../api/services';
import { useAuth } from '../../context/auth-context';
import {
  Bot,
  User as UserIcon,
  X,
  CheckCircle,
  RotateCcw,
  Sparkles,
  Maximize2,
  Minimize2,
  Square,
  Copy,
  Check,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import './UserChatbot.css';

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

const FLYING_PLANE_SVG =
  '<svg viewBox="0 0 28 24"><path d="M1 3 27 12 10 13Z" fill="#ffffff"/><path d="M10 13 27 12 6 22Z" fill="#D6F5E3"/><path d="M10 13 27 12 12.5 17Z" fill="#A4E8C1"/><path d="M1 3 27 12 10 13Z" fill="none" stroke="#1B8F3D" stroke-width=".9" stroke-linejoin="round"/><path d="M10 13 27 12 6 22Z" fill="none" stroke="#1B8F3D" stroke-width=".9" stroke-linejoin="round"/></svg>';

const INITIAL_TUTOR_GREETING: ChatItem = {
  role: 'ai',
  text: 'Xin chào! Mình là Gia sư AI. Bạn có thể hỏi bài, xem phân tích điểm yếu, luyện lại câu từng sai hoặc nhờ gợi ý đề thi phù hợp nhé.',
};

const getSessionScopeFromToken = (jwt: string | null): string | null => {
  if (!jwt) return null;
  try {
    const parts = jwt.split('.');
    if (parts.length === 3) {
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
      const payload = JSON.parse(atob(padded)) as { jti?: unknown; iat?: unknown };
      if (typeof payload.jti === 'string' && payload.jti.trim()) {
        return payload.jti.trim();
      }
      if (typeof payload.iat === 'number' || typeof payload.iat === 'string') {
        return `iat_${String(payload.iat)}`;
      }
    }
  } catch {
    // Bỏ qua nếu token không phải JWT chuẩn
  }
  let hash = 0;
  for (let i = 0; i < jwt.length; i++) {
    hash = (hash * 31 + jwt.charCodeAt(i)) | 0;
  }
  return `tok_${Math.abs(hash)}`;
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
  const { user, token } = useAuth();
  const location = useLocation();

  const resultRouteMatch = location.pathname.match(/^\/user\/result\/(\d+)$/);
  const activeResultId = resultRouteMatch ? Number(resultRouteMatch[1]) : undefined;

  const userKey =
    typeof user?.userId === 'number'
      ? String(user.userId)
      : user?.username
        ? user.username.toLowerCase()
        : null;
  const sessionScope = getSessionScopeFromToken(token);
  const storageKey = userKey
    ? sessionScope
      ? `user_chat_messages_${userKey}_${sessionScope}`
      : `user_chat_messages_${userKey}`
    : null;

  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [chatState, setChatState] = useState<ChatState>(() => ({
    ownerKey: storageKey,
    items: readStoredMessages(storageKey),
  }));
  const messages = chatState.ownerKey === storageKey ? chatState.items : readStoredMessages(storageKey);
  const [streamingText, setStreamingText] = useState('');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [isFlyTop, setIsFlyTop] = useState(false);
  const [flightPhase, setFlightPhase] = useState<'idle' | 'fly' | 'done' | 'back'>('idle');
  const [sendStatus, setSendStatus] = useState<'sending' | 'sent' | null>(null);
  const [composerShake, setComposerShake] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const sendBtnRef = useRef<HTMLButtonElement>(null);
  const skySvgRef = useRef<SVGSVGElement>(null);
  const trailPathRef = useRef<SVGPathElement>(null);
  const maskPathRef = useRef<SVGPathElement>(null);
  const wasOpenRef = useRef(false);
  const busyRef = useRef(false);
  const streamAbortRef = useRef<AbortController | null>(null);
  const flyTimerRef = useRef<number | null>(null);
  const flightTimersRef = useRef<number[]>([]);
  const flyingPlaneRef = useRef<HTMLDivElement | null>(null);
  const shakeRafRef = useRef<number | null>(null);
  const inputId = useId();
  const panelId = useId();
  const trailMaskId = useId();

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

  // Dọn key cũ của các lần đăng nhập trước và đồng bộ lịch sử chat trong phiên đăng nhập hiện tại
  useEffect(() => {
    try {
      sessionStorage.removeItem('user_chat_messages');
      const staleKeys: string[] = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const key = sessionStorage.key(i);
        if (key && key.startsWith('user_chat_messages_') && key !== storageKey) {
          staleKeys.push(key);
        }
      }
      staleKeys.forEach((key) => sessionStorage.removeItem(key));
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
    const updateScrollState = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      const progress = maxScroll > 0 ? Math.min(1, Math.max(0, scrollTop / maxScroll)) : 0;
      setScrollProgress(progress);
      setShowScrollTop(scrollTop >= 120);
    };

    updateScrollState();
    window.addEventListener('scroll', updateScrollState, { passive: true });
    window.addEventListener('resize', updateScrollState);
    return () => {
      window.removeEventListener('scroll', updateScrollState);
      window.removeEventListener('resize', updateScrollState);
    };
  }, [location.pathname]);

  useEffect(() => {
    const panelEl = panelRef.current as (HTMLDivElement & { inert?: boolean }) | null;
    if (panelEl) {
      panelEl.inert = !isOpen;
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      const prefersReducedMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const focusTimer = window.setTimeout(
        () => {
          inputRef.current?.focus({ preventScroll: true });
        },
        prefersReducedMotion ? 0 : 280
      );
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          setIsOpen(false);
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => {
        window.clearTimeout(focusTimer);
        window.removeEventListener('keydown', onKeyDown);
      };
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      launcherRef.current?.focus({ preventScroll: true });
    }
  }, [isOpen]);

  const clearFlightAnimations = useCallback(() => {
    flightTimersRef.current.forEach((id) => window.clearTimeout(id));
    flightTimersRef.current = [];
    if (flyingPlaneRef.current) {
      flyingPlaneRef.current.remove();
      flyingPlaneRef.current = null;
    }
    if (trailPathRef.current) {
      trailPathRef.current.style.opacity = '0';
    }
  }, []);

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
      if (flyTimerRef.current !== null) {
        window.clearTimeout(flyTimerRef.current);
      }
      if (shakeRafRef.current !== null) {
        window.cancelAnimationFrame(shakeRafRef.current);
      }
      clearFlightAnimations();
    };
  }, [clearFlightAnimations]);

  const launchPaperPlane = useCallback(() => {
    clearFlightAnimations();

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const panelEl = panelRef.current;
    const btnEl = sendBtnRef.current;

    if (prefersReducedMotion || !panelEl || !btnEl) {
      setSendStatus('sent');
      setFlightPhase('idle');
      return;
    }

    const r = panelEl.getBoundingClientRect();
    const b = btnEl.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) {
      setSendStatus('sent');
      setFlightPhase('idle');
      return;
    }

    const w = r.width;
    const h = r.height;
    const x = b.left - r.left + b.width / 2;
    const y = b.top - r.top + b.height / 2;
    const sx = Math.min(w * 0.42, 180);
    const sy = Math.min(h * 0.56, 330);

    const d =
      `M${x} ${y} ` +
      `C${x - sx * 0.22} ${y - sy * 0.18} ${x - sx} ${y - sy * 0.22} ${x - sx} ${y - sy * 0.44} ` +
      `C${x - sx} ${y - sy * 0.64} ${x - sx * 0.45} ${y - sy * 0.68} ${x - sx * 0.4} ${y - sy * 0.52} ` +
      `C${x - sx * 0.34} ${y - sy * 0.38} ${x - sx * 0.82} ${y - sy * 0.34} ${x - sx * 0.78} ${y - sy * 0.54} ` +
      `C${x - sx * 0.74} ${y - sy * 0.74} ${x - sx * 0.08} ${y - sy * 0.88} ${x + sx * 0.55} ${y - sy * 1.05}`;

    skySvgRef.current?.setAttribute('viewBox', `0 0 ${Math.round(w)} ${Math.round(h)}`);
    if (trailPathRef.current) {
      trailPathRef.current.setAttribute('d', d);
      trailPathRef.current.style.opacity = '';
    }
    maskPathRef.current?.setAttribute('d', d);

    setSendStatus('sending');
    setFlightPhase('fly');

    const fp = document.createElement('div');
    fp.className = 'qc-u005-fp';
    fp.setAttribute('aria-hidden', 'true');
    fp.innerHTML = FLYING_PLANE_SVG;
    panelEl.appendChild(fp);
    flyingPlaneRef.current = fp;

    const dur = 1100;
    const ease = 'cubic-bezier(0.45, 0, 0.3, 1)';
    const canPath =
      typeof CSS !== 'undefined' &&
      typeof CSS.supports === 'function' &&
      CSS.supports('offset-path', 'path("M0 0L1 1")');

    if (canPath && fp.animate) {
      fp.style.offsetPath = `path("${d}")`;
      fp.style.offsetRotate = 'auto';
      fp.animate(
        [
          { offsetDistance: '0%', transform: 'scale(0.75)' },
          { offsetDistance: '35%', transform: 'scale(1.22)', offset: 0.35 },
          { offsetDistance: '100%', transform: 'scale(0.7)' },
        ],
        { duration: dur, easing: ease, fill: 'forwards' }
      );
    } else if (fp.animate) {
      fp.animate(
        [
          { transform: `translate(${x - 16}px, ${y - 14}px)` },
          {
            transform: `translate(${x + sx * 0.55 - 16}px, ${y - sy * 1.05 - 14}px) rotate(-40deg)`,
          },
        ],
        { duration: dur, easing: ease, fill: 'forwards' }
      );
    }

    if (maskPathRef.current?.animate) {
      maskPathRef.current.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
        duration: dur,
        easing: ease,
        fill: 'forwards',
      });
    }

    const tDone = window.setTimeout(() => {
      setFlightPhase('done');
      setSendStatus('sent');
    }, dur - 80);

    const tCleanup = window.setTimeout(() => {
      if (flyingPlaneRef.current) {
        flyingPlaneRef.current.remove();
        flyingPlaneRef.current = null;
      }
      if (trailPathRef.current) {
        trailPathRef.current.style.opacity = '0';
      }
    }, dur + 60);

    const tBack = window.setTimeout(() => {
      setFlightPhase('back');
    }, dur + 680);

    const tIdle = window.setTimeout(() => {
      setFlightPhase('idle');
    }, dur + 1280);

    flightTimersRef.current = [tDone, tCleanup, tBack, tIdle];
  }, [clearFlightAnimations]);

  const handleBackToTop = () => {
    setIsFlyTop(false);
    window.requestAnimationFrame(() => setIsFlyTop(true));
    if (flyTimerRef.current !== null) {
      window.clearTimeout(flyTimerRef.current);
    }
    flyTimerRef.current = window.setTimeout(() => {
      setIsFlyTop(false);
    }, 750);

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  };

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
      launchPaperPlane();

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
          if (accumulated.trim()) {
            appendMessage({ role: 'ai', text: accumulated.trim() });
          }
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
    [activeResultId, appendMessage, launchPaperPlane]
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

  const triggerComposerShake = () => {
    if (shakeRafRef.current !== null) {
      window.cancelAnimationFrame(shakeRafRef.current);
    }
    setComposerShake(false);
    shakeRafRef.current = window.requestAnimationFrame(() => {
      setComposerShake(true);
      shakeRafRef.current = null;
    });
    inputRef.current?.focus({ preventScroll: true });
  };

  const handleSend = () => {
    if (sending || clearing) return;
    if (!input.trim()) {
      triggerComposerShake();
      return;
    }
    void sendTutorMessage(input);
  };

  const handleStopStream = () => {
    streamAbortRef.current?.abort();
  };

  const handleCopyMessage = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      window.setTimeout(() => {
        setCopiedIdx((prev) => (prev === idx ? null : prev));
      }, 1800);
    } catch {
      // Bỏ qua nếu clipboard không khả dụng
    }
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
      clearFlightAnimations();
      setSendStatus(null);
      setFlightPhase('idle');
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

  let lastUserMsgIdx = -1;
  for (let idx = messages.length - 1; idx >= 0; idx -= 1) {
    if (messages[idx].role === 'user') {
      lastUserMsgIdx = idx;
      break;
    }
  }

  return (
    <div className={`qc-u450 ${isOpen ? 'is-open' : ''} ${isExpanded ? 'is-expanded' : ''}`}>
      {/* Back to top với vòng tiến độ cuộn */}
      <button
        type="button"
        onClick={handleBackToTop}
        aria-label="Lên đầu trang"
        title="Lên đầu trang"
        style={{ '--p': scrollProgress.toFixed(3) } as React.CSSProperties}
        className={`qc-u450-top focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
          !showScrollTop ? 'is-hide' : ''
        } ${isFlyTop ? 'is-fly' : ''}`}
      >
        <svg className="qc-rg" viewBox="0 0 44 44" aria-hidden="true">
          <circle className="qc-tr" cx="22" cy="22" r="19.5" />
          <circle className="qc-pr" cx="22" cy="22" r="19.5" />
        </svg>
        <svg className="qc-ar" viewBox="0 0 18 18" aria-hidden="true">
          <path d="M9 14.5V4M4.5 8 9 3.5 13.5 8" />
        </svg>
      </button>

      {/* Tooltip desktop khi hover nút chatbot */}
      <span aria-hidden="true" className="qc-u450-tip">
        Hỏi Gia sư AI
      </span>

      {/* Morphing FAB -> Khung chat */}
      <div className="qc-u450-fab">
        <button
          ref={launcherRef}
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Mở cửa sổ Gia sư AI"
          aria-expanded={isOpen}
          aria-controls={panelId}
          className="qc-u450-open focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary"
        >
          <Bot size={26} aria-hidden="true" className="qc-u450-logo-icon" />
        </button>

        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-modal="false"
          aria-label="Cửa sổ trò chuyện Gia sư AI"
          className="qc-u450-p"
        >
          {/* #005 Paper-plane flight trail overlay */}
          <svg ref={skySvgRef} className="qc-u005-sky" aria-hidden="true">
            <defs>
              <mask id={trailMaskId} maskUnits="userSpaceOnUse">
                <path
                  ref={maskPathRef}
                  className="qc-u005-mk"
                  fill="none"
                  stroke="#fff"
                  strokeWidth="10"
                  strokeLinecap="round"
                  pathLength={1}
                  strokeDasharray="1 1"
                  strokeDashoffset={1}
                />
              </mask>
            </defs>
            <path ref={trailPathRef} className="qc-u005-tr" mask={`url(#${trailMaskId})`} />
          </svg>
          {/* Header */}
          <div
            style={{ '--i': 0 } as React.CSSProperties}
            className="px-4 py-3 bg-surface-card border-b border-surface-border flex items-center justify-between gap-2 shrink-0"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="qc-u450-av" aria-hidden="true">
                <Bot size={18} />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-sm text-slate-900 truncate">Gia sư AI</h3>
                <p className="text-[11.5px] text-slate-500 font-medium truncate">
                  {activeResultId ? `Đang xem kết quả #${activeResultId}` : 'Sẵn sàng hỗ trợ học tập'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                aria-label={isExpanded ? 'Thu nhỏ cửa sổ chat' : 'Phóng to cửa sổ chat'}
                title={isExpanded ? 'Thu nhỏ' : 'Phóng to'}
                className="hidden lg:flex w-8 h-8 items-center justify-center rounded-[9px] text-slate-500 hover:bg-surface-muted hover:text-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 shrink-0"
              >
                {isExpanded ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={15} aria-hidden="true" />}
              </button>
              <button
                type="button"
                onClick={() => void handleClearHistory()}
                disabled={sending || clearing}
                aria-label="Làm mới cuộc trò chuyện"
                title="Làm mới cuộc trò chuyện"
                className="w-8 h-8 flex items-center justify-center rounded-[9px] text-slate-500 hover:bg-surface-muted hover:text-slate-800 disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 shrink-0"
              >
                <RotateCcw size={15} className={clearing ? 'animate-spin' : ''} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Đóng Gia sư AI"
                className="w-8 h-8 flex items-center justify-center rounded-[9px] text-slate-500 hover:bg-surface-muted hover:text-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 shrink-0"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div
            role="log"
            aria-live="polite"
            aria-label="Nội dung cuộc trò chuyện"
            style={{ '--i': 1 } as React.CSSProperties}
            className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-3 bg-surface-bg"
          >
            {messages.map((msg, i) => {
              const isLastUserMsg = i === lastUserMsgIdx;
              return (
              <div
                key={i}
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
                        {renderAiMessageText(msg.text)}
                        {i > 0 && (
                          <div className="mt-1.5 pt-1 border-t border-slate-100 flex justify-end">
                            <button
                              type="button"
                              onClick={() => void handleCopyMessage(msg.text, i)}
                              aria-label="Sao chép câu trả lời"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-primary transition-colors"
                            >
                              {copiedIdx === i ? (
                                <>
                                  <Check size={12} className="text-emerald-600" aria-hidden="true" />
                                  <span className="text-emerald-600">Đã sao chép</span>
                                </>
                              ) : (
                                <>
                                  <Copy size={12} aria-hidden="true" />
                                  <span>Sao chép</span>
                                </>
                              )}
                            </button>
                          </div>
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

            {sending && streamingText && (
              <div className="flex gap-2 max-w-[88%] sm:max-w-[85%]">
                <div
                  aria-hidden="true"
                  className="w-7 h-7 rounded-full bg-primary-light text-primary flex items-center justify-center shrink-0 mt-0.5"
                >
                  <Bot size={14} />
                </div>
                <div className="px-3.5 py-2.5 rounded-[4px_14px_14px_14px] text-[13px] leading-relaxed shadow-sm min-w-0 break-words bg-surface-card border border-surface-border text-slate-800">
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
                  className="w-7 h-7 rounded-full bg-primary-light text-primary flex items-center justify-center shrink-0 mt-0.5"
                >
                  <Bot size={14} />
                </div>
                <div className="px-4 py-3 bg-surface-card border border-surface-border rounded-[4px_14px_14px_14px] flex items-center gap-1.5 shadow-sm">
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

          {/* Quick Prompts + Input Area */}
          <div
            style={{ '--i': 2 } as React.CSSProperties}
            className="bg-surface-card border-t border-surface-border/70 shrink-0"
          >
            {!sending && !clearing && (
              <div
                aria-label="Gợi ý câu hỏi nhanh"
                className="qc-u450-prompts px-3 pt-2.5 pb-1.5 flex items-center gap-1.5 overflow-x-auto"
              >
                <Sparkles size={13} className="qc-u450-sparkle text-primary shrink-0" aria-hidden="true" />
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendTutorMessage(prompt)}
                    className="qc-u450-chip"
                  >
                    <span>{prompt}</span>
                  </button>
                ))}
              </div>
            )}

            {sending && (
              <div className="px-3.5 pt-2.5 pb-1 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[11.5px] font-semibold text-slate-500">
                  <span className="w-2 h-2 rounded-full bg-primary animate-pulse" aria-hidden="true" />
                  Gia sư AI đang trả lời...
                </span>
                <button
                  type="button"
                  onClick={handleStopStream}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-50 hover:bg-red-100 text-red-600 text-[11px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
                >
                  <Square size={10} fill="currentColor" aria-hidden="true" />
                  <span>Dừng trả lời</span>
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="p-3"
            >
              <label htmlFor={inputId} className="sr-only">
                Nhập câu hỏi cho Gia sư AI
              </label>
              <div
                className={`qc-u005-cp ${composerShake ? 'is-shake' : ''}`}
                onAnimationEnd={() => setComposerShake(false)}
              >
                <input
                  ref={inputRef}
                  id={inputId}
                  type="text"
                  maxLength={MAX_TUTOR_MESSAGE_CHARS}
                  disabled={sending || clearing}
                  className="qc-u005-in"
                  placeholder="Hỏi bài AI..."
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && e.nativeEvent.isComposing) {
                      e.preventDefault();
                    }
                  }}
                />
                <button
                  ref={sendBtnRef}
                  type="submit"
                  disabled={sending || clearing}
                  aria-label="Gửi tin nhắn"
                  className={[
                    'qc-u005-btn',
                    flightPhase === 'fly' ? 'is-fly' : '',
                    flightPhase === 'done' ? 'is-done' : '',
                    flightPhase === 'back' ? 'is-back' : '',
                    sending && flightPhase === 'idle' ? 'is-dim' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <svg className="qc-u005-rg" viewBox="0 0 50 50" aria-hidden="true">
                    <circle cx="25" cy="25" r="23" />
                  </svg>
                  <svg className="qc-u005-pl" viewBox="0 0 28 24" aria-hidden="true">
                    <path d="M1 3 27 12 10 13Z" fill="#ffffff" />
                    <path d="M10 13 27 12 6 22Z" fill="#D6F5E3" />
                    <path d="M10 13 27 12 12.5 17Z" fill="#A4E8C1" />
                  </svg>
                  <svg className="qc-u005-ck" viewBox="0 0 20 20" aria-hidden="true">
                    <path d="M4 10.5 8.3 14.5 16 6" />
                  </svg>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default UserChatbot;

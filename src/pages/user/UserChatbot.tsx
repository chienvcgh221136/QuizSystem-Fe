import React, { useId, useState, useRef, useEffect } from 'react';
import { chatbotApi } from '../../api/services';
import { Send, Bot, User as UserIcon, X, CheckCircle } from 'lucide-react';
import { Link } from 'react-router-dom';

const UserChatbot: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<{ role: 'user' | 'ai'; text: string }[]>(() => {
    const saved = sessionStorage.getItem('user_chat_messages');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        // Bỏ qua dữ liệu chat lỗi trong sessionStorage
      }
    }
    return [{ role: 'ai', text: 'Xin chào! Mình là Gia sư AI. Bạn cần hỗ trợ gì nào?' }];
  });
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  useEffect(() => {
    sessionStorage.setItem('user_chat_messages', JSON.stringify(messages));
    if (isOpen) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    inputRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const handleSend = async () => {
    if (!input.trim() || sending) return;
    const userMsg = input.trim();
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text: userMsg }]);
    setSending(true);

    try {
      const res = await chatbotApi.tutor(userMsg);
      setMessages((prev) => [...prev, { role: 'ai', text: res.data.message }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'ai', text: 'Xin lỗi, kết nối mạng đang gián đoạn. Vui lòng thử lại.' },
      ]);
    } finally {
      setSending(false);
    }
  };

  // Đưa Markdown thành link và Card kết quả / đề thi nếu có trong tin nhắn AI
  const renderMessageText = (text: string) => {
    // 1. Tách chuỗi bằng mật mã [CARD_RESULT|id|title|category] hoặc [CARD_EXAM|id|title|category]
    const cardRegex = /\[(CARD_RESULT|CARD_EXAM)\|(.*?)\|(.*?)\|(.*?)\]/g;
    const parts = text.split(cardRegex);

    // Nếu không có mật mã card, xử lý link markdown bình thường
    if (parts.length === 1) {
      return renderStandardLinks(text);
    }

    const elements = [];
    for (let i = 0; i < parts.length; i += 5) {
      // In ra phần chữ bình thường (nếu có) trước cái card
      if (parts[i]) elements.push(renderStandardLinks(parts[i]));

      // Vẽ Card nếu có dữ liệu
      if (i + 1 < parts.length) {
        const cardType = parts[i + 1];
        const id = parts[i + 2];
        const title = parts[i + 3];
        const category = parts[i + 4];

        const isResult = cardType === 'CARD_RESULT';
        const linkTo = isResult ? `/user/result/${id}` : `/user/exams?examId=${id}`;
        const badgeText = isResult ? 'Đã hoàn thành' : 'Chưa làm';
        const badgeColor = isResult ? 'bg-black/80' : 'bg-orange-500/90';

        elements.push(
          <Link
            key={`card-${i}`}
            to={linkTo}
            className="block my-3 w-full border border-surface-border rounded-xl overflow-hidden hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300 bg-surface-card group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {/* Định dạng card */}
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

            {/* Thông tin bên dưới */}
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

  // Xử lý Link Markdown
  const renderStandardLinks = (rawText: string) => {
    const parts = rawText.split(/\[([^\]]+)\]\(([^)]+)\)/g);
    if (parts.length === 1) return <span className="whitespace-pre-wrap break-words">{rawText}</span>;

    const elements = [];
    for (let i = 0; i < parts.length; i += 3) {
      elements.push(
        <span key={i} className="whitespace-pre-wrap break-words">
          {parts[i]}
        </span>
      );
      if (i + 1 < parts.length) {
        let toPath = parts[i + 2].trim();

        if (!toPath.startsWith('/') && !toPath.startsWith('http')) {
          toPath = '/' + toPath;
        }
        if (toPath.startsWith('/exam/')) {
          const id = toPath.split('/').pop();
          toPath = `/user/exams?examId=${id}`;
        }

        if (toPath.startsWith('http')) {
          elements.push(
            <a
              key={i + 1}
              href={toPath}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline font-bold hover:text-primary-dark break-words focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
            >
              {parts[i + 1]}
            </a>
          );
        } else {
          elements.push(
            <Link
              key={i + 1}
              to={toPath}
              className="text-primary underline font-bold hover:text-primary-dark break-words focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
            >
              {parts[i + 1]}
            </Link>
          );
        }
      }
    }
    return <>{elements}</>;
  };

  return (
    <>
      {/* 1. NÚT AI */}
      {!isOpen && (
        <button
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
                  Đang hoạt động
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Đóng Gia sư AI"
              className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white shrink-0"
            >
              <X size={18} aria-hidden="true" />
            </button>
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
                  {renderMessageText(msg.text)}
                </div>
              </div>
            ))}
            {sending && (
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

          {/* Input Area */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="p-3 bg-surface-card border-t border-surface-border shrink-0"
          >
            <label htmlFor={inputId} className="sr-only">
              Nhập câu hỏi cho Gia sư AI
            </label>
            <div className="flex items-center gap-2 bg-surface-bg p-1 rounded-full border border-surface-border focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-all">
              <input
                ref={inputRef}
                id={inputId}
                type="text"
                className="flex-1 bg-transparent px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none min-w-0"
                placeholder="Hỏi bài AI..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />
              <button
                type="submit"
                disabled={!input.trim() || sending}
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
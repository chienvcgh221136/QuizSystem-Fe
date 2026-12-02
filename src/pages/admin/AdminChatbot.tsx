import React, { useId, useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminLayout from '../../layouts/AdminLayout';
import { chatbotApi, examsApi } from '../../api/services';
import { Send, Bot, User, Pencil, Upload, Settings, History as HistoryIcon, Paperclip, X, FileText, Lightbulb } from 'lucide-react';
import { stripCreatedByAI } from '../../utils/strings';
import { getImageUrl } from '../../utils/imageUrl';
import { Modal, Toast } from '../../components/ui';
import './AdminChatbot.css';

interface QuestionDraft {
  id: number;
  text: string;
  type: string;
  options?: string[];
  answer?: string;
}

interface DraftExam {
  examId: number;
  title: string;
  description?: string;
  category?: string;
  level?: string;
  status?: string;
  timeLimit?: number;
  totalScore?: number;
  questions?: QuestionDraft[];
  progress: number;
  createdByAI?: boolean;
}

interface Msg {
  role: 'user' | 'ai';
  text: string;
  hasDraft?: boolean;
  attachedFileName?: string;  // file attachment shown as card in bubble
}

interface ChatbotResponseDraft {
  intent?: string;
  hasDraft?: boolean;
  message?: string;
  response?: string;
  warning?: string | null;
  questionCountRequested?: number;
  questionCountActual?: number;
  questionCountAdjusted?: boolean;
  examId?: number;
  title?: string;
  category?: string;
  level?: string;
  timeLimit?: number;
  totalScore?: number;
  questions?: QuestionDraft[];
}

interface AttachedFile {
  name: string;
  content: string;
  charCount: number;
  imageUrls?: string[];  // Ảnh upload lên Cloudinary
}

const repairTruncatedJson = (json: string) => {
  const trimmed = json.trim();
  if (!trimmed) return '{}';

  const stack: string[] = [];
  let inQuote = false;
  let escaped = false;

  for (let i = 0; i < trimmed.length; i++) {
    const c = trimmed[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (c === '\\') {
      escaped = true;
      continue;
    }
    if (c === '"') {
      inQuote = !inQuote;
      continue;
    }
    if (!inQuote) {
      if (c === '{' || c === '[') {
        stack.push(c);
      } else if (c === '}' || c === ']') {
        if (stack.length > 0) {
          const expected = c === '}' ? '{' : '[';
          if (stack[stack.length - 1] === expected) {
            stack.pop();
          }
        }
      }
    }
  }

  let repaired = trimmed;
  if (inQuote) {
    repaired += '"';
  }

  repaired = repaired.replace(/,\s*([}\]])/g, '$1');

  for (let i = stack.length - 1; i >= 0; i--) {
    repaired += stack[i] === '{' ? '}' : ']';
  }

  return repaired;
};

const extractJsonCandidate = (rawText: string) => {
  const cleaned = rawText.replace(/```json|```/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    return null;
  }

  return cleaned.substring(start, end + 1);
};

const tryParseChatbotJson = (rawText: string) => {
  const candidate = extractJsonCandidate(rawText);
  if (!candidate) return null;

  try {
    return JSON.parse(candidate);
  } catch {
    try {
      return JSON.parse(repairTruncatedJson(candidate));
    } catch {
      return null;
    }
  }
};

const buildFriendlyDraftMessage = (parsed: any) => {
  const title = typeof parsed?.title === 'string' && parsed.title.trim() ? parsed.title.trim() : 'đề thi mới';
  const category = typeof parsed?.category === 'string' && parsed.category.trim() ? parsed.category.trim() : '';
  const count = typeof parsed?.questionCountActual === 'number'
    ? parsed.questionCountActual
    : Array.isArray(parsed?.questions)
      ? parsed.questions.length
      : undefined;

  if (count && category) {
    return `Tôi đã tạo xong ${count} câu cho đề "${title}" (${category}). Bạn có thể xem bản thảo ở khung bên phải.`;
  }

  if (count) {
    return `Tôi đã tạo xong ${count} câu cho đề "${title}". Bạn có thể xem bản thảo ở khung bên phải.`;
  }

  if (category) {
    return `Tôi đã tạo xong đề "${title}" (${category}). Bạn có thể xem bản thảo ở khung bên phải.`;
  }

  return `Tôi đã tạo xong đề "${title}". Bạn có thể xem bản thảo ở khung bên phải.`;
};

const normalizeAssistantText = (text: unknown) => {
  if (typeof text !== 'string') return 'Tôi đã nhận được yêu cầu của bạn.';

  const trimmed = text.trim();
  if (!trimmed) return 'Tôi đã nhận được yêu cầu của bạn.';

  const parsed = tryParseChatbotJson(trimmed);
  if (parsed) {
    if (typeof parsed.message === 'string' && parsed.message.trim()) {
      return parsed.message.trim();
    }

    if (typeof parsed.response === 'string' && parsed.response.trim()) {
      return parsed.response.trim();
    }

    if (parsed.intent === 'create_exam' || Array.isArray(parsed.questions)) {
      return buildFriendlyDraftMessage(parsed);
    }

    return 'Tôi đã nhận được yêu cầu của bạn.';
  }

  const messageMatch = trimmed.match(/"message"\s*:\s*"([\s\S]*?)"\s*$/);
  if (messageMatch?.[1]) {
    return messageMatch[1].replace(/\\"/g, '"');
  }

  if (trimmed.startsWith('{') && (trimmed.includes('"intent"') || trimmed.includes('"questions"'))) {
    const titleMatch = trimmed.match(/"title"\s*:\s*"([^"]+)"/);
    const categoryMatch = trimmed.match(/"category"\s*:\s*"([^"]+)"/);
    const countMatch = trimmed.match(/"questionCountActual"\s*:\s*(\d+)/) || trimmed.match(/"questions"\s*:\s*\[(.*?)\]/s);
    const preview = {
      title: titleMatch?.[1],
      category: categoryMatch?.[1],
      questionCountActual: countMatch?.[1] ? Number(countMatch[1]) : undefined,
    };

    return buildFriendlyDraftMessage(preview);
  }

  return trimmed.replace(/^"|"$/g, '');
};

const isDraftQuestionList = (value: unknown): value is QuestionDraft[] => Array.isArray(value) && value.length > 0;

const buildDraftFromResponse = (data: any) => {
  const responseLike: ChatbotResponseDraft = data ?? {};
  const parsedMessage = typeof responseLike.message === 'string' ? tryParseChatbotJson(responseLike.message) : null;
  const parsedResponse = typeof responseLike.response === 'string' ? tryParseChatbotJson(responseLike.response) : null;
  const parsed = parsedMessage || parsedResponse || responseLike;
  const questions = isDraftQuestionList(parsed.questions) ? parsed.questions : isDraftQuestionList(responseLike.questions) ? responseLike.questions : undefined;
  const hasDraft = Boolean(responseLike.hasDraft || parsed.intent === 'create_exam' || questions);

  return {
    hasDraft,
    title: parsed.title || responseLike.title,
    category: parsed.category || responseLike.category,
    level: parsed.level || responseLike.level,
    timeLimit: parsed.timeLimit || responseLike.timeLimit,
    totalScore: parsed.totalScore || responseLike.totalScore,
    examId: parsed.examId || responseLike.examId,
    warning: parsed.warning || responseLike.warning || null,
    questionCountRequested: parsed.questionCountRequested || responseLike.questionCountRequested,
    questionCountActual: parsed.questionCountActual || responseLike.questionCountActual,
    questionCountAdjusted: Boolean(parsed.questionCountAdjusted || responseLike.questionCountAdjusted),
    questions
  };
};

const mergeQuestionLists = (current: QuestionDraft[], newQs: QuestionDraft[]) => {
  return [...current, ...newQs];
};

const AdminChatbot: React.FC = () => {
  const navigate = useNavigate();
  const chatInputId = useId();
  const settingTitleId = useId();
  const settingCategoryId = useId();
  const settingLevelId = useId();
  const settingTimeId = useId();
  const settingScoreId = useId();

 // Khôi phục tin nhắn từ sessionStorage (nếu có)
  const [messages, setMessages] = useState<Msg[]>(() => {
    const saved = sessionStorage.getItem('quiz_chat_messages');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return [{ role: 'ai', text: "Xin chào! Tôi đã sẵn sàng hỗ trợ bạn soạn thảo đề thi. Hôm nay chúng ta sẽ xây dựng bộ đề thuộc chủ đề nào?" }];
  });

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [attachedFile, setAttachedFile] = useState<AttachedFile | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Track whether the current draftExam has been persisted to DB (has a real DB examId)
  // We use a separate ref so we can distinguish fake random IDs from real DB IDs
  const [dbExamId, setDbExamId] = useState<number | null>(null);

  // Khôi phục bản thảo đề thi từ sessionStorage (nếu có)
  const [draftExam, setDraftExam] = useState<DraftExam | null>(() => {
    const saved = sessionStorage.getItem('quiz_draft_exam');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return null;
  });
  const [publishing, setPublishing] = useState(false);
  const [highlightDraft, setHighlightDraft] = useState(false);
  const [toast, setToast] = useState<{message: string, type: 'success' | 'error' | 'info'} | null>(null);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settingsForm, setSettingsForm] = useState({
    title: '',
    category: '',
    level: 'Trung cấp',
    timeLimit: 30,
    totalScore: 10,
  });

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const openSettingsModal = () => {
    if (!draftExam) return;
    setSettingsForm({
      title: draftExam.title || '',
      category: draftExam.category || 'Chung',
      level: draftExam.level || 'Trung cấp',
      timeLimit: draftExam.timeLimit || 30,
      totalScore: draftExam.totalScore || 10,
    });
    setShowSettingsModal(true);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftExam || dbExamId) {
      setShowSettingsModal(false);
      return;
    }
    setDraftExam(prev =>
      prev
        ? {
            ...prev,
            title: settingsForm.title.trim() || prev.title,
            category: settingsForm.category.trim() || 'Chung',
            level: settingsForm.level || 'Trung cấp',
            timeLimit: Math.max(1, Number(settingsForm.timeLimit) || 30),
            totalScore: Math.max(1, Number(settingsForm.totalScore) || 10),
          }
        : null
    );
    setShowSettingsModal(false);
    showToast('Đã cập nhật cấu hình bản thảo đề thi.', 'success');
  };

  const bottomRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef<HTMLDivElement>(null);
// Tự động lưu lịch sử chat mỗi khi có tin nhắn mới
  useEffect(() => {
    sessionStorage.setItem('quiz_chat_messages', JSON.stringify(messages));
  }, [messages]);

  // Tự động lưu đề thi nháp mỗi khi AI cập nhật
  useEffect(() => {
    if (draftExam) {
      sessionStorage.setItem('quiz_draft_exam', JSON.stringify(draftExam));
    } else {
      sessionStorage.removeItem('quiz_draft_exam');
    }
  }, [draftExam]);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);


  const handleFileUpload = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'pdf' && ext !== 'docx') {
      showToast(`Chỉ chấp nhận tệp định dạng .pdf hoặc .docx. Tệp "${file.name}" không được hỗ trợ.`, 'error');
      return;
    }
    setUploadingFile(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await chatbotApi.uploadFile(fd);
      const imgs: string[] = res.data.imageUrls ?? [];
      setAttachedFile({ name: res.data.fileName, content: res.data.text, charCount: res.data.charCount, imageUrls: imgs });
      const imgMsg = imgs.length > 0 ? ` + ${imgs.length} hình ảnh` : '';
      showToast(`Đã đính kèm tài liệu "${res.data.fileName}" (${Math.round(res.data.charCount / 1000)}K ký tự${imgMsg}).`, 'success');
    } catch (err: unknown) {
      const errorMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Không thể đọc tệp. Vui lòng thử lại.';
      showToast(errorMsg, 'error');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleSend = async () => {
    if (!input.trim() || sending) return;
    const userMsg = input.trim();
    const lowerUserMsg = userMsg.toLowerCase();
    const isAddQuestionsRequest = lowerUserMsg.includes('thêm câu hỏi') || lowerUserMsg.includes('bổ sung') || lowerUserMsg.includes('tạo thêm');
    
    setInput('');
    setMessages(prev => [...prev, { role: 'user', text: userMsg, attachedFileName: attachedFile?.name }]);
    setSending(true);

    try {
      const res = await chatbotApi.chat(userMsg, attachedFile?.content, attachedFile?.name, attachedFile?.imageUrls);
      // Clear attached file after sending
      setAttachedFile(null);
      const data = res.data;
      
      const draftData = buildDraftFromResponse(data);
      const aiText = normalizeAssistantText(data.message ?? data.response ?? data);

      setMessages(prev => [...prev, { role: 'ai', text: aiText, hasDraft: draftData.hasDraft }]);

      if (draftData.warning) {
        setMessages(prev => [...prev, { role: 'ai', text: `⚠️ ${draftData.warning}` }]);
      }

      if (draftData.hasDraft && draftData.questions) {
        const currentQuestions = Array.isArray(draftExam?.questions) ? draftExam.questions : [];
        const totalQuestions = isAddQuestionsRequest && currentQuestions.length > 0
          ? mergeQuestionLists(currentQuestions, draftData.questions)
          : draftData.questions;
        const isModification = isAddQuestionsRequest || lowerUserMsg.includes('sửa') || lowerUserMsg.includes('thay đổi') || lowerUserMsg.includes('đổi');
        
        // Nếu đây là yêu cầu tạo đề mới hoàn toàn (không phải sửa/thêm câu hỏi),
        // reset dbExamId để khi lưu sẽ tạo thành 1 record mới trong DB.
        if (!isModification) {
          setDbExamId(null);
        }

        let p = 0;
        setDraftExam({
          examId: draftData.examId || Math.floor(Math.random() * 9000) + 1000,
          title: draftData.title || 'Đề thi mới tạo bởi AI',
          category: draftData.category || 'Chung',
          level: draftData.level || 'Trung cấp',
          status: 'Nháp',
          timeLimit: draftData.timeLimit || 30,
          totalScore: draftData.totalScore || 10,
          progress: 0,
          questions: []
        });

        const interval = setInterval(() => {
          p += 10;
          setDraftExam(prev => {
            if (!prev) return null;
            const showCount = Math.floor((p / 100) * totalQuestions.length);
            return {
              ...prev,
              progress: p,
              questions: totalQuestions.slice(0, showCount)
            };
          });
          if (p >= 100) {
            clearInterval(interval);
            setHighlightDraft(true);
            setTimeout(() => setHighlightDraft(false), 2000);
          }
        }, 100);
      }
    } catch (err) {
      console.error(err);
      showToast('Đã xảy ra lỗi khi kết nối AI. Vui lòng thử lại bằng tiếng Việt hoặc rút gọn yêu cầu.', 'error');
    } finally {
      setSending(false);
    }
  };


  const handleViewDraft = () => {
    draftRef.current?.scrollIntoView({ behavior: 'smooth' });
    setHighlightDraft(true);
    setTimeout(() => setHighlightDraft(false), 2000);
  };

  const handleEdit = () => {
    navigate('/admin/exams');
  };

  const handleSaveDraft = async () => {
    if (!draftExam) return;
    if (draftExam.status === 'Draft' || draftExam.status === 'Published') {
      showToast('Đề thi này đã được lưu trước đó.', 'info');
      return;
    }
    setPublishing(true);
    try {
      if (dbExamId) {
        // Đã lưu nháp DB trước rồi -> chỉ cập nhật metadata
        await examsApi.update(dbExamId, {
          examId: dbExamId,
          title: draftExam.title,
          category: draftExam.category,
          level: draftExam.level || 'Trung cấp',
          timeLimit: draftExam.timeLimit,
          totalScore: draftExam.totalScore,
          status: 'Draft',
        });
        showToast(`Đề thi nháp "${stripCreatedByAI(draftExam.title)}" đã được cập nhật.`, 'success');
      } else {
        // Lần đầu lưu nháp -> tạo mới trong DB
        const payload = {
          title: draftExam.title,
          category: draftExam.category,
          createdByAI: draftExam.createdByAI || false,
          level: draftExam.level || 'Trung cấp',
          timeLimit: draftExam.timeLimit,
          totalScore: draftExam.totalScore,
          status: 'Draft',
          questions: draftExam.questions?.map(q => ({
            text: q.text,
            type: q.type,
            options: q.options,
            answer: q.answer,
            imageUrl: (q as any).imageUrl ?? null
          }))
        };
        const res = await examsApi.createFull(payload);
        const newDbId = res.data.examId;
        setDbExamId(newDbId);
        setDraftExam(prev => prev ? { ...prev, examId: newDbId, status: 'Draft' } : null);
        showToast(`Đề thi nháp "${stripCreatedByAI(draftExam.title)}" đã được lưu (Mã: #${newDbId}).`, 'success');
      }
    } catch (e) {
      console.error(e);
      showToast('Lưu nháp thất bại. Vui lòng kiểm tra kết nối.', 'error');
    } finally { setPublishing(false); }
  };

  const handlePublish = async () => {
    if (!draftExam) return;
    if (draftExam.status === 'Published') {
      showToast('Đề thi này đã được xuất bản trước đó.', 'info');
      return;
    }
    setPublishing(true);
    try {
      if (dbExamId) {
        // Đã có trong DB (nháp) -> chỉ cần update status thành Published
        await examsApi.update(dbExamId, {
          examId: dbExamId,
          title: draftExam.title,
          description: draftExam.description,
          category: draftExam.category,
          level: draftExam.level || 'Trung cấp',
          timeLimit: draftExam.timeLimit,
          totalScore: draftExam.totalScore,
          status: 'Published',
        });
        setDraftExam(prev => prev ? { ...prev, status: 'Published' } : null);
        showToast(`Thành công! Đề thi "${stripCreatedByAI(draftExam.title)}" đã được xuất bản công khai (Mã: #${dbExamId}).`, 'success');
      } else {
        // Chưa có trong DB -> tạo mới thẳng với status Published
        const payload = {
          title: draftExam.title,
          description: draftExam.description,
          createdByAI: draftExam.createdByAI || false,
          category: draftExam.category,
          level: draftExam.level || 'Trung cấp',
          timeLimit: draftExam.timeLimit,
          totalScore: draftExam.totalScore,
          status: 'Published',
          questions: draftExam.questions?.map(q => ({
            text: q.text,
            type: q.type,
            options: q.options,
            answer: q.answer,
            imageUrl: (q as any).imageUrl ?? null
          }))
        };
        const res = await examsApi.createFull(payload);
        const newDbId = res.data.examId;
        setDbExamId(newDbId);
        setDraftExam(prev => prev ? { ...prev, examId: newDbId, status: 'Published' } : null);
        showToast(`Thành công! Đề thi "${stripCreatedByAI(draftExam.title)}" đã được xuất bản công khai (Mã: #${newDbId}).`, 'success');
      }
    } catch (e) {
      console.error(e);
      showToast('Xuất bản thất bại. Vui lòng thử lại.', 'error');
    }
    finally { setPublishing(false); }
  };

  const isEmbed = window.self !== window.top;

  return (
    <AdminLayout>
      <div className={`chatbot-container ${isEmbed ? 'h-full m-0' : ''}`}>
        {/* Main Chat Section */}
        <div
          className="chat-section"
          onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); setIsDragging(true); }}
          onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsDragging(false); }}
          onDrop={async (e) => {
            e.preventDefault(); e.stopPropagation(); setIsDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) await handleFileUpload(file);
          }}
        >
          {/* Drag-and-drop overlay */}
          {isDragging && (
            <div className="drop-overlay" aria-hidden="true">
              <div className="drop-overlay-inner">
                <div className="drop-icon-ring">
                  <Paperclip size={32} />
                </div>
                <p className="drop-title">Thả tệp vào đây</p>
                <p className="drop-subtitle">Hỗ trợ tệp định dạng <strong>.PDF</strong> và <strong>.DOCX</strong></p>
              </div>
            </div>
          )}

          <div className="chat-header-custom">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary-light text-primary flex items-center justify-center shrink-0">
                <Bot size={22} aria-hidden="true" />
              </div>
              <div>
                <h2>Trợ lý AI soạn đề</h2>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span aria-hidden="true" className="w-2 h-2 bg-emerald-500 rounded-full" />
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Đang hoạt động</span>
                </div>
              </div>
            </div>
          </div>

          {toast && (
            <div className="absolute top-20 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-md">
              <Toast
                variant={toast.type}
                message={toast.message}
                onClose={() => setToast(null)}
              />
            </div>
          )}

          <div className="messages-container" role="log" aria-label="Lịch sử hội thoại trợ lý AI">
            {messages.map((msg, i) => (
              <div key={i} className={`message-wrapper ${msg.role}`}>
                <div className={`avatar-chat ${msg.role}`} aria-hidden="true">
                  {msg.role === 'ai' ? <Bot size={18} /> : <User size={18} />}
                </div>
                <div className="flex flex-col gap-2 min-w-0">
                  <div className="bubble flex flex-col gap-2">
                    {msg.attachedFileName && (
                      <div className="flex items-center gap-2 px-3 py-2 bg-black/10 rounded-lg border border-black/5 w-fit max-w-full">
                        <FileText size={16} className="opacity-80 shrink-0" aria-hidden="true" />
                        <span className="text-xs font-semibold opacity-95 truncate">{msg.attachedFileName}</span>
                      </div>
                    )}
                    {msg.text && <div>{msg.text}</div>}
                  </div>
                  {msg.hasDraft && (
                    <button
                      type="button"
                      onClick={handleViewDraft}
                      className="flex items-center gap-2 self-start px-3 py-1.5 bg-primary-light text-primary-dark text-xs font-bold rounded-lg hover:bg-primary hover:text-white transition-all border border-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      <HistoryIcon size={12} aria-hidden="true" /> Xem đề thi nháp
                    </button>
                  )}
                </div>
              </div>
            ))}
            {sending && (
              <div className="message-wrapper ai" aria-label="AI đang phản hồi">
                <div className="avatar-chat ai" aria-hidden="true"><Bot size={18} /></div>
                <div className="bubble">
                  <div className="typing-dots" aria-hidden="true">
                    <span></span><span></span><span></span>
                  </div>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <div className="input-area-custom">
            {/* File attachment chip */}
            {attachedFile && (
              <>
                <div className="attached-file-chip">
                  <FileText size={13} aria-hidden="true" className="shrink-0" />
                  <span className="attached-file-name">{attachedFile.name}</span>
                  <span className="attached-file-meta">
                    ({Math.round(attachedFile.charCount / 1000)}K ký tự
                    {attachedFile.imageUrls && attachedFile.imageUrls.length > 0 && ` · ${attachedFile.imageUrls.length} ảnh`})
                  </span>
                  <button
                    type="button"
                    onClick={() => setAttachedFile(null)}
                    className="attached-file-remove"
                    aria-label="Gỡ tệp đính kèm"
                    title="Gỡ tệp đính kèm"
                  >
                    <X size={11} aria-hidden="true" />
                  </button>
                </div>

                {/* Hiển thị thumbnail ảnh đã đọc từ file */}
                {attachedFile.imageUrls && attachedFile.imageUrls.length > 0 && (
                  <div className="flex gap-2 px-1 pb-2 flex-wrap">
                    {attachedFile.imageUrls.map((url, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}
                        aria-label={`Xem ảnh ${i + 1} trong tab mới`}
                        className="relative group rounded-lg overflow-hidden border border-surface-border bg-surface-bg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        <img
                          src={url}
                          alt={`Ảnh ${i + 1}`}
                          className="h-16 w-20 object-cover"
                        />
                        <span className="absolute bottom-0 left-0 right-0 bg-slate-900/65 text-white text-[10px] text-center opacity-0 group-hover:opacity-100 transition-opacity py-0.5">
                          Ảnh {i + 1}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Simple hint row */}
                <div className="file-guide-banner">
                  <div className="file-guide-icon" aria-hidden="true">
                    <Lightbulb size={15} />
                  </div>
                  <div className="file-guide-content">
                    <p className="file-guide-title">File chưa có đáp án / level? Ghi thêm vào ô bên dưới rồi gửi.</p>
                    <p className="file-guide-desc">
                      Ví dụ: <code>Đáp án: 1-A, 2-C, 3-B, 4-D. Level: Trung cấp. Hãy tạo đề từ file này.</code>
                    </p>
                  </div>
                </div>
              </>
            )}

            <div className="input-wrapper-chat">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx"
                aria-hidden="true"
                tabIndex={-1}
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  await handleFileUpload(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                className={`upload-button-chat ${uploadingFile ? 'uploading' : ''} ${attachedFile ? 'has-file' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingFile || sending}
                aria-label={attachedFile ? `Đổi tệp đính kèm (${attachedFile.name})` : 'Tải lên tài liệu PDF hoặc Word'}
                title={attachedFile ? `Đang đính kèm: ${attachedFile.name}` : 'Tải lên tài liệu PDF/Word'}
              >
                {uploadingFile ? (
                  <div
                    aria-hidden="true"
                    className="w-4 h-4 border-2 border-slate-300 border-t-primary rounded-full animate-spin"
                  />
                ) : (
                  <Paperclip size={16} aria-hidden="true" />
                )}
              </button>
              <label htmlFor={chatInputId} className="sr-only">
                Nhập tin nhắn cho trợ lý AI
              </label>
              <textarea
                id={chatInputId}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={attachedFile
                  ? 'Ghi thêm đáp án, level, hoặc yêu cầu... (Shift+Enter xuống dòng)'
                  : 'Gửi tin nhắn cho trợ lý AI... (Shift+Enter xuống dòng)'}
                rows={Math.min(5, Math.max(1, input.split('\n').length))}
                className="chat-textarea"
              />
              <button
                type="button"
                className="send-button-chat"
                onClick={handleSend}
                disabled={sending || !input.trim()}
                aria-label="Gửi tin nhắn"
                title="Gửi tin nhắn"
              >
                <Send size={17} aria-hidden="true" />
              </button>
            </div>
            <div className="text-center mt-2.5">
              <span className="text-[11px] text-slate-500 font-medium">
                AI có thể nhầm lẫn. Hãy kiểm tra lại thông tin quan trọng.&nbsp;&nbsp;|&nbsp;&nbsp;<strong>Shift+Enter</strong> để xuống dòng.
              </span>
            </div>
          </div>
        </div>

        {/* Draft Section */}
        <div className={`draft-section ${highlightDraft ? 'highlight-ring' : ''}`}>
          <div ref={draftRef} />
          <div className="draft-header-custom flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3>Bản thảo đề thi</h3>
              {draftExam && (
                <p className="text-[11px] text-slate-500 font-bold uppercase tracking-wider truncate mt-0.5">
                  {draftExam.title}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={openSettingsModal}
              disabled={!draftExam}
              aria-label="Cấu hình thông tin bản thảo đề thi"
              title={draftExam ? 'Cấu hình đề thi' : 'Chưa có bản thảo để cấu hình'}
              className="w-9 h-9 text-slate-600 hover:text-primary bg-surface-card rounded-xl border border-surface-border shadow-sm transition-colors flex items-center justify-center shrink-0 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <Settings size={16} aria-hidden="true" />
            </button>
          </div>

          <div className="draft-scroll-area">
            {!draftExam ? (
              <div className="flex flex-col items-center justify-center h-full text-center py-12 px-2">
                <div className="w-16 h-16 rounded-2xl bg-surface-bg flex items-center justify-center text-slate-400 mb-4 border border-dashed border-surface-border">
                  <Bot size={34} aria-hidden="true" />
                </div>
                <p className="text-sm text-slate-600 font-medium">
                  Yêu cầu AI tạo đề thi.<br />Bản thảo sẽ xuất hiện tại đây.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {["Tạo đề ASP.NET CORE", "Tạo đề C#", "Tạo đề SQL"].map(hint => (
                    <button
                      type="button"
                      key={hint}
                      onClick={() => setInput(hint)}
                      className="px-3 py-1.5 bg-surface-muted text-slate-700 text-xs font-semibold rounded-lg hover:bg-primary hover:text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      {hint}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="px-3 py-2 rounded-xl bg-amber-50 text-amber-800 text-xs font-medium border border-amber-200">
                  Bản thảo đã sẵn sàng. Nếu số câu bị AI lệch hoặc hệ thống đã tự thêm câu, bạn sẽ thấy thông báo trong khung hội thoại.
                </div>
                {draftExam.questions && draftExam.questions.length > 0 && (
                  <div className="px-3 py-2 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-medium border border-emerald-200">
                    Đề hiện có {draftExam.questions.length} câu trong bản nháp.
                  </div>
                )}
                <div className={`draft-card ${highlightDraft ? 'active' : ''}`}>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-bold text-primary-dark bg-primary-light px-2.5 py-0.5 rounded-full">
                        {draftExam.status === 'Published' ? 'ĐÃ ĐĂNG' : 'NHÁP'}
                      </span>
                      {draftExam.level && (
                        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider border ${
                          draftExam.level === 'Sơ cấp'
                            ? 'text-blue-700 bg-blue-50 border-blue-200'
                            : draftExam.level === 'Cao cấp'
                              ? 'text-amber-700 bg-amber-50 border-amber-200'
                              : 'text-primary-dark bg-primary-light border-primary/20'
                        }`}>
                          {draftExam.level}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-bold text-slate-500">#{draftExam.examId}</span>
                  </div>
                  <h4 className="font-bold text-slate-900 mb-2">{draftExam.title}</h4>
                  <div className="flex flex-wrap gap-3 text-xs text-slate-600 mb-4">
                    <span>Danh mục: <strong>{draftExam.category || 'Chung'}</strong></span>
                    <span>Thời gian: <strong>{draftExam.timeLimit || 30} phút</strong></span>
                    <span>Tổng điểm: <strong>{draftExam.totalScore || 10}</strong></span>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 uppercase">
                      <span>Tiến trình tạo câu hỏi</span>
                      <span>{draftExam.progress}%</span>
                    </div>
                    <div className="progress-bar-container">
                      <div className="progress-bar-fill" style={{ width: `${draftExam.progress}%` }}></div>
                    </div>
                  </div>
                </div>

                <div className="text-xs font-extrabold text-slate-600 uppercase tracking-wider px-1">Xem trước câu hỏi</div>

                {draftExam.questions?.map((q, idx) => (
                  <div key={idx} className="draft-card">
                    <div className="flex items-center justify-between mb-3">
                      <span className="question-tag">Câu hỏi {idx + 1}</span>
                      <span className="text-xs font-semibold text-slate-500">{q.type}</span>
                    </div>
                    <p className="text-sm font-bold text-slate-900 leading-relaxed mb-3">{q.text}</p>

                    {/* Hiển thị ảnh đính kèm câu hỏi (nếu có) */}
                    {(q as any).imageUrl && (
                      <div className="mb-3">
                        <img
                          src={getImageUrl((q as any).imageUrl)!}
                          alt={`Ảnh câu hỏi ${idx + 1}`}
                          className="w-full max-h-56 object-contain rounded-xl border border-surface-border bg-surface-bg"
                          onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                        />
                      </div>
                    )}

                    {q.options && (
                      <div className="space-y-2">
                        {q.options.filter(o => o).map((opt, oIdx) => (
                          <div key={oIdx} className="flex items-center gap-3 p-2.5 bg-surface-bg rounded-xl border border-surface-border">
                            <div className="w-6 h-6 rounded-full bg-surface-card border border-surface-border flex items-center justify-center text-[11px] font-bold text-slate-600 shrink-0">
                              {String.fromCharCode(65 + oIdx)}
                            </div>
                            <span className="text-xs text-slate-700 font-medium">{opt}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {q.answer && (
                      <div className="mt-3 p-3 bg-primary-light/60 rounded-xl border border-primary/25 border-dashed">
                        <span className="text-[11px] font-extrabold text-primary-dark block mb-0.5">ĐÁP ÁN:</span>
                        <span className="text-xs text-primary-dark font-bold">
                          {(() => {
                            const ans = (q.answer || '').toString().trim();
                            if (ans.length === 1 && q.options && q.options.length > 0) {
                              const idx = ans.toUpperCase().charCodeAt(0) - 65;
                              if (idx >= 0 && idx < q.options.length) {
                                return `${ans.toUpperCase()}: ${q.options[idx]}`;
                              }
                            }
                            return ans;
                          })()}
                        </span>
                      </div>
                    )}
                  </div>
                ))}

                {draftExam.progress < 100 && (
                  <div className="flex items-center justify-center py-4 gap-2 text-slate-500">
                    <div aria-hidden="true" className="w-3.5 h-3.5 border-2 border-slate-200 border-t-primary rounded-full animate-spin" />
                    <span className="text-xs font-bold uppercase tracking-wider">AI đang làm việc...</span>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 mt-6">
                  <button
                    type="button"
                    onClick={handleEdit}
                    disabled={draftExam.progress < 100}
                    className="flex-1 min-w-[100px] py-2.5 px-3 bg-surface-muted text-slate-700 text-xs font-bold rounded-xl hover:bg-slate-200 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    <Pencil size={14} aria-hidden="true" /> Chỉnh sửa
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveDraft}
                    disabled={publishing || draftExam.progress < 100}
                    className="flex-1 min-w-[100px] py-2.5 px-3 bg-surface-card text-primary border border-primary/25 text-xs font-bold rounded-xl hover:bg-primary-light transition-colors flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    {publishing ? 'Đang lưu...' : dbExamId ? 'Cập nhật nháp' : 'Lưu nháp'}
                  </button>
                  <button
                    type="button"
                    onClick={handlePublish}
                    disabled={publishing || draftExam.progress < 100}
                    className="flex-[1.5] min-w-[130px] py-2.5 px-3 bg-primary text-white text-xs font-bold rounded-xl hover:bg-primary-dark transition-colors flex items-center justify-center gap-1.5 shadow-lg shadow-primary/15 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    <Upload size={14} aria-hidden="true" /> {publishing ? 'Đang xử lý...' : dbExamId ? 'Xuất bản' : 'Xuất bản ngay'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal: Cấu hình bản thảo đề thi */}
      <Modal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        title="Cấu hình bản thảo đề thi"
        subtitle={
          dbExamId
            ? `Đề thi đã được lưu trong hệ thống (#${dbExamId}). Chỉnh sửa chi tiết tại trang Quản lý Đề thi.`
            : 'Điều chỉnh thông tin đề thi trước khi Lưu nháp hoặc Xuất bản.'
        }
        size="md"
        headerIcon={<Settings size={20} aria-hidden="true" />}
      >
        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div>
            <label htmlFor={settingTitleId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Tên đề thi
            </label>
            <input
              id={settingTitleId}
              type="text"
              disabled={Boolean(dbExamId)}
              value={settingsForm.title}
              onChange={e => setSettingsForm(prev => ({ ...prev, title: e.target.value }))}
              className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor={settingCategoryId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Danh mục
              </label>
              <input
                id={settingCategoryId}
                type="text"
                disabled={Boolean(dbExamId)}
                value={settingsForm.category}
                onChange={e => setSettingsForm(prev => ({ ...prev, category: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor={settingLevelId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Cấp độ
              </label>
              <select
                id={settingLevelId}
                disabled={Boolean(dbExamId)}
                value={settingsForm.level}
                onChange={e => setSettingsForm(prev => ({ ...prev, level: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 disabled:opacity-60"
              >
                <option value="Sơ cấp">Sơ cấp</option>
                <option value="Trung cấp">Trung cấp</option>
                <option value="Cao cấp">Cao cấp</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor={settingTimeId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Thời gian (phút)
              </label>
              <input
                id={settingTimeId}
                type="number"
                min={1}
                disabled={Boolean(dbExamId)}
                value={settingsForm.timeLimit}
                onChange={e => setSettingsForm(prev => ({ ...prev, timeLimit: Number(e.target.value) }))}
                className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor={settingScoreId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Tổng điểm
              </label>
              <input
                id={settingScoreId}
                type="number"
                min={1}
                step="0.5"
                disabled={Boolean(dbExamId)}
                value={settingsForm.totalScore}
                onChange={e => setSettingsForm(prev => ({ ...prev, totalScore: Number(e.target.value) }))}
                className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 disabled:opacity-60"
              />
            </div>
          </div>

          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowSettingsModal(false)}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-surface-border bg-surface-card text-sm font-semibold text-slate-700 hover:bg-surface-muted transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              Đóng
            </button>
            {dbExamId ? (
              <button
                type="button"
                onClick={() => {
                  setShowSettingsModal(false);
                  navigate('/admin/exams');
                }}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                Mở Quản lý Đề thi
              </button>
            ) : (
              <button
                type="submit"
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                Áp dụng
              </button>
            )}
          </div>
        </form>
      </Modal>
    </AdminLayout>
  );
};

export default AdminChatbot;

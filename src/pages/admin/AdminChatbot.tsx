import React, { useCallback, useId, useMemo, useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminLayout from '../../layouts/AdminLayout';
import {
  chatbotApi,
  examAssignmentsApi,
  examsApi,
  questionsApi,
  type AdminExamItem,
  type BankInventoryDto,
  type FillSummaryDto,
  type SuggestedActionDto,
} from '../../api/services';
import { useAuth } from '../../context/auth-context';
import { getSessionScopeFromToken } from '../../utils/authSession';
import {
  Send,
  Bot,
  User,
  Settings,
  History as HistoryIcon,
  Paperclip,
  X,
  FileText,
  Lightbulb,
  Sparkles,
  RotateCcw,
  SlidersHorizontal,
  Save,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Plus,
  Check,
  Maximize2,
  Minimize2,
  LayoutList,
  List,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Grid2X2,
  Image as ImageIcon,
  AlertCircle,
  AlertTriangle,
  ArrowUp,
  Database,
  RefreshCw,
  CalendarClock,
  Globe,
  Lock,
} from 'lucide-react';
import { stripCreatedByAI } from '../../utils/strings';
import { getImageUrl } from '../../utils/imageUrl';
import { useChatEnterSubmit } from '../../utils/useChatEnterSubmit';
import {
  ConfirmDialog,
  GliderTabs,
  MarkdownRenderer,
  Modal,
  QuestionContentRenderer,
  RefreshCircleIcon,
  SearchMagnifierIcon,
  Toast,
} from '../../components/ui';
import ExamAssignmentsModal from '../../components/admin/ExamAssignmentsModal';
import {
  AiCursorOverlay,
  AiGuideOverlay,
  BotMascot,
  useDraftChoreography,
  useIsFloatingBotActive,
  type BotState,
} from '../../components/admin/ai-assistant';
import './AdminChatbot.css';

const FIXED_TOTAL_SCORE = 10;
const MIN_TIME_LIMIT = 15;
const MAX_TIME_LIMIT = 120;
const MIN_QUESTION_COUNT = 10;
const MAX_QUESTION_COUNT = 100;

interface QuestionDraft {
  id?: number;
  text: string;
  type: string;
  level?: string;
  options?: string[];
  answer?: string;
  imageUrl?: string | null;
  bankStatus?: 'new' | 'existing';
}

interface FileImportSummary {
  totalExtracted: number;
  validCount: number;
  newForBankCount: number;
  existingInBankCount: number;
  duplicateSkippedCount: number;
  invalidSkippedCount: number;
  skippedReasons?: string[];
}

interface DraftExam {
  examId: number;
  dbExamId?: number | null;
  draftId?: string;
  revision?: number;
  title: string;
  description?: string;
  category?: string;
  categories?: string[];
  level?: string;
  levelDistribution?: Record<string, number>;
  imageQuestionCount?: number;
  status?: string;
  accessMode?: 'Public' | 'Assigned';
  timeLimit?: number;
  totalScore?: number;
  questions?: QuestionDraft[];
  progress: number;
  createdByAI?: boolean;
  fromFileImport?: boolean;
  importSummary?: FileImportSummary | null;
  isTruncated?: boolean;
  truncationWarning?: string | null;
}

interface Msg {
  role: 'user' | 'ai';
  text: string;
  hasDraft?: boolean;
  isError?: boolean;
  isTruncated?: boolean;
  attachedFileName?: string;  // file attachment shown as card in bubble
  inventory?: BankInventoryDto | null;
  suggestedActions?: SuggestedActionDto[];
  fillSummary?: FillSummaryDto | null;
  latestDraft?: ChatbotResponseDraft | null;
}

interface ChatbotResponseDraft {
  intent?: string;
  hasDraft?: boolean;
  operationSucceeded?: boolean;
  draftUnchanged?: boolean;
  conflict?: boolean;
  isModification?: boolean;
  createdByAI?: boolean;
  fromFileImport?: boolean;
  status?: string;
  draftId?: string;
  revision?: number;
  linkedExamId?: number | null;
  message?: string;
  response?: string;
  warning?: string | null;
  isTruncated?: boolean;
  finishReason?: string | null;
  retryAfterSeconds?: number;
  code?: string;
  questionCountRequested?: number;
  questionCountActual?: number;
  questionCountAdjusted?: boolean;
  examId?: number;
  title?: string;
  description?: string;
  category?: string;
  categories?: string[];
  level?: string;
  levelDistribution?: Record<string, number>;
  imageQuestionCount?: number;
  timeLimit?: number;
  totalScore?: number;
  questions?: QuestionDraft[];
  importSummary?: FileImportSummary | null;
  fillSummary?: FillSummaryDto | null;
  inventory?: BankInventoryDto | null;
  suggestedActions?: SuggestedActionDto[];
  latestDraft?: ChatbotResponseDraft | null;
}

interface AttachedFile {
  name: string;
  file?: File;
  content: string;
  charCount: number;
  imageUrls?: string[];  // Ảnh upload lên Cloudinary
  imageMap?: Record<string, string>;
  isLikelyScanned?: boolean;
  suggestedCategory?: string | null;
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

const buildFriendlyDraftMessage = (parsed: ChatbotResponseDraft) => {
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

const buildDraftFromResponse = (data: unknown) => {
  const responseLike: ChatbotResponseDraft = (data && typeof data === 'object' ? data : {}) as ChatbotResponseDraft;
  const parsedMessage = typeof responseLike.message === 'string' ? tryParseChatbotJson(responseLike.message) : null;
  const parsedResponse = typeof responseLike.response === 'string' ? tryParseChatbotJson(responseLike.response) : null;
  const parsed = parsedMessage || parsedResponse || responseLike;
  const questions = isDraftQuestionList(parsed.questions) ? parsed.questions : isDraftQuestionList(responseLike.questions) ? responseLike.questions : undefined;
  const operationSucceeded = responseLike.operationSucceeded !== false;
  const draftUnchanged = Boolean(responseLike.draftUnchanged);
  const hasDraft = Boolean(
    operationSucceeded &&
    !draftUnchanged &&
    (responseLike.hasDraft || parsed.intent === 'create_exam' || questions)
  );

  return {
    hasDraft,
    operationSucceeded,
    draftUnchanged,
    isModification: Boolean(responseLike.isModification),
    createdByAI: responseLike.createdByAI ?? true,
    fromFileImport: Boolean(responseLike.fromFileImport),
    status: responseLike.status,
    draftId: parsed.draftId || responseLike.draftId,
    revision: parsed.revision ?? responseLike.revision,
    linkedExamId: parsed.linkedExamId ?? responseLike.linkedExamId ?? null,
    title: parsed.title || responseLike.title,
    description: parsed.description || responseLike.description,
    category: parsed.category || responseLike.category,
    categories: parsed.categories || responseLike.categories,
    level: parsed.level || responseLike.level,
    levelDistribution: parsed.levelDistribution || responseLike.levelDistribution,
    imageQuestionCount: parsed.imageQuestionCount ?? responseLike.imageQuestionCount,
    timeLimit: parsed.timeLimit || responseLike.timeLimit,
    totalScore: parsed.totalScore || responseLike.totalScore,
    examId: parsed.examId || responseLike.examId || parsed.linkedExamId || responseLike.linkedExamId || undefined,
    warning: parsed.warning || responseLike.warning || null,
    isTruncated: Boolean(parsed.isTruncated || responseLike.isTruncated),
    finishReason: parsed.finishReason ?? responseLike.finishReason ?? null,
    importSummary: parsed.importSummary || responseLike.importSummary || null,
    fillSummary: parsed.fillSummary || responseLike.fillSummary || null,
    inventory: parsed.inventory || responseLike.inventory || null,
    suggestedActions: parsed.suggestedActions || responseLike.suggestedActions || [],
    latestDraft: parsed.latestDraft || responseLike.latestDraft || null,
    questionCountRequested: parsed.questionCountRequested || responseLike.questionCountRequested,
    questionCountActual: parsed.questionCountActual || responseLike.questionCountActual,
    questionCountAdjusted: Boolean(parsed.questionCountAdjusted || responseLike.questionCountAdjusted),
    questions
  };
};

const computeLevelCounts = (questions?: QuestionDraft[], fallbackLevel = 'Trung cấp') => {
  const counts: Record<string, number> = { 'Sơ cấp': 0, 'Trung cấp': 0, 'Cao cấp': 0 };
  (questions ?? []).forEach(q => {
    const lvl = q.level && q.level in counts ? q.level : (fallbackLevel in counts ? fallbackLevel : 'Trung cấp');
    counts[lvl] = (counts[lvl] || 0) + 1;
  });
  return counts;
};

const getLevelBadgeClass = (level?: string) => {
  if (level === 'Sơ cấp') return 'text-emerald-700 bg-emerald-50 border-emerald-200';
  if (level === 'Cao cấp') return 'text-rose-700 bg-rose-50 border-rose-200';
  return 'text-amber-800 bg-amber-50 border-amber-200';
};

const resolveCorrectOptionIndex = (q: QuestionDraft): number => {
  const opts = q.options ?? [];
  if (opts.length === 0) return -1;
  const raw = (q.answer ?? '').toString().trim();
  if (!raw) return -1;
  if (/^[A-D]$/i.test(raw)) {
    const idx = raw.toUpperCase().charCodeAt(0) - 65;
    return idx >= 0 && idx < opts.length ? idx : -1;
  }
  const prefixMatch = raw.match(/^([A-D])[.):\-\s]/i);
  if (prefixMatch?.[1]) {
    const idx = prefixMatch[1].toUpperCase().charCodeAt(0) - 65;
    return idx >= 0 && idx < opts.length ? idx : -1;
  }
  const normalizedRaw = raw.toLowerCase();
  return opts.findIndex((o) => (o || '').trim().toLowerCase() === normalizedRaw);
};

const hasDraftQuestionIssue = (q: QuestionDraft): boolean => {
  const validOpts = (q.options ?? []).filter((o) => Boolean(o && o.trim()));
  return !q.text?.trim() || validOpts.length < 2 || !q.answer?.toString().trim();
};

const getApiErrorMessage = (err: unknown, fallback: string): string => {
  const axiosErr = err as {
    response?: {
      status?: number;
      headers?: Record<string, string | undefined>;
      data?: { message?: string; title?: string; error?: string; retryAfterSeconds?: number };
    };
  };
  const msg = axiosErr?.response?.data?.message || axiosErr?.response?.data?.title || axiosErr?.response?.data?.error;
  const retryHeader = axiosErr?.response?.headers?.['retry-after'];
  const retrySeconds =
    typeof axiosErr?.response?.data?.retryAfterSeconds === 'number'
      ? axiosErr.response.data.retryAfterSeconds
      : retryHeader
        ? Number.parseInt(retryHeader, 10)
        : undefined;
  const base = typeof msg === 'string' && msg.trim() ? msg.trim() : fallback;
  if (
    axiosErr?.response?.status === 429 &&
    typeof retrySeconds === 'number' &&
    Number.isFinite(retrySeconds) &&
    retrySeconds > 0 &&
    !base.includes(String(retrySeconds))
  ) {
    return `${base} (Vui lòng thử lại sau khoảng ${retrySeconds} giây).`;
  }
  return base;
};

const INITIAL_AI_GREETING: Msg = {
  role: 'ai',
  text: 'Xin chào! Tôi đã sẵn sàng giúp bạn chọn lọc và soạn bản thảo đề thi. Hôm nay bạn muốn tạo đề cho chủ đề nào?',
};

interface AdminChatbotContentProps {
  messagesStorageKey: string;
  draftStorageKey: string;
}

const AdminChatbotContent: React.FC<AdminChatbotContentProps> = ({
  messagesStorageKey,
  draftStorageKey,
}) => {
  const navigate = useNavigate();

  const chatInputId = useId();
  const settingTitleId = useId();
  const settingDescId = useId();
  const settingCategoryId = useId();
  const settingLevelId = useId();
  const settingTimeId = useId();
  const settingScoreId = useId();
  const categoryListId = useId();
  const draftSearchId = useId();
  const draftPageSizeId = useId();

  // Khôi phục tin nhắn theo từng tài khoản Admin
  const [messages, setMessages] = useState<Msg[]>(() => {
    const saved = sessionStorage.getItem(messagesStorageKey);
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return [INITIAL_AI_GREETING];
  });

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [attachedFile, setAttachedFile] = useState<AttachedFile | null>(null);
  const [fileImportCategory, setFileImportCategory] = useState('');
  const [fileImportLevel, setFileImportLevel] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);
  const [visionParsing, setVisionParsing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearingHistory, setClearingHistory] = useState(false);
  const [knownCategories, setKnownCategories] = useState<string[]>([]);
  const [showLevelBuilder, setShowLevelBuilder] = useState(false);
  const [levelMix, setLevelMix] = useState({
    category: '',
    easy: 4,
    medium: 4,
    hard: 2,
    preferImage: false,
  });
  const [showInventoryModal, setShowInventoryModal] = useState(false);
  const [inventoryLoading, setInventoryLoading] = useState(false);
  const [inventoryData, setInventoryData] = useState<BankInventoryDto | null>(null);
  const [inventorySearch, setInventorySearch] = useState('');
  const [inventoryFocusCategory, setInventoryFocusCategory] = useState<string | null>(null);
  const [restoringDraft, setRestoringDraft] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const localDraftIdSeqRef = useRef(1000);
  const getNextLocalDraftId = () => {
    localDraftIdSeqRef.current += 1;
    return localDraftIdSeqRef.current;
  };

  useEffect(() => {
    let active = true;
    questionsApi.getCategories()
      .then(res => {
        if (!active || !Array.isArray(res.data)) return;
        const cats = (res.data as string[]).filter(c => Boolean(c && c.trim()));
        setKnownCategories(cats);
        if (cats.length > 0) {
          setLevelMix(prev => (prev.category ? prev : { ...prev, category: cats[0] }));
        }
      })
      .catch(() => { });
    return () => { active = false; };
  }, []);

  // Khôi phục bản thảo đề thi từ sessionStorage (kèm dbExamId để F5 không bị mất)
  const [draftExam, setDraftExam] = useState<DraftExam | null>(() => {
    const saved = sessionStorage.getItem(draftStorageKey);
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return null;
  });
  const [dbExamId, setDbExamId] = useState<number | null>(() => {
    const saved = sessionStorage.getItem(draftStorageKey);
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as DraftExam | null;
        return parsed?.dbExamId ?? null;
      } catch {
        return null;
      }
    }
    return null;
  });
  const [savingAction, setSavingAction] = useState<'draft' | 'publish' | null>(null);
  const publishing = savingAction !== null;
  const [showPublishConfirm, setShowPublishConfirm] = useState(false);
  const [publishAccessMode, setPublishAccessMode] = useState<'Public' | 'Assigned'>('Assigned');
  const [assignTarget, setAssignTarget] = useState<AdminExamItem | null>(null);
  const [highlightDraft, setHighlightDraft] = useState(false);
  const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' | 'warning' | 'info' } | null>(null);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [draftExpanded, setDraftExpanded] = useState(false);
  const [draftViewMode, setDraftViewMode] = useState<'detailed' | 'compact'>('detailed');
  const [draftSearch, setDraftSearch] = useState('');
  const [draftLevelFilter, setDraftLevelFilter] = useState<'All' | 'Sơ cấp' | 'Trung cấp' | 'Cao cấp'>('All');
  const [draftTagFilter, setDraftTagFilter] = useState<'all' | 'new' | 'image' | 'issue'>('all');
  const [draftPage, setDraftPage] = useState(1);
  const [draftPageSize, setDraftPageSize] = useState(20);
  const [showJumpGrid, setShowJumpGrid] = useState(false);
  const [expandedDraftIndices, setExpandedDraftIndices] = useState<Record<number, boolean>>({});
  const [focusedDraftIndex, setFocusedDraftIndex] = useState<number | null>(null);
  const [showMetaDetails, setShowMetaDetails] = useState(false);
  const isHeaderBotAway = useIsFloatingBotActive();

  const headerBotRef = useRef<HTMLDivElement>(null);
  const draftScrollRef = useRef<HTMLDivElement>(null);
  const draftMetaCardRef = useRef<HTMLDivElement>(null);
  const draftTitleRef = useRef<HTMLHeadingElement>(null);
  const draftMetaPillsRef = useRef<HTMLDivElement>(null);
  const draftCardRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const draftQuestionTextRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const draftOptionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const draftSettingsBtnRef = useRef<HTMLButtonElement>(null);
  const draftSaveBtnRef = useRef<HTMLButtonElement>(null);
  const draftPublishBtnRef = useRef<HTMLButtonElement>(null);
  const draftPageSizeRef = useRef(draftPageSize);
  const jumpHighlightTimerRef = useRef<number | null>(null);
  const [botMood, setBotMood] = useState<'happy' | 'error' | null>(null);
  const botMoodTimerRef = useRef<number | null>(null);
  const [settingsForm, setSettingsForm] = useState({
    title: '',
    description: '',
    category: '',
    level: 'Trung cấp',
    timeLimit: 30,
    totalScore: FIXED_TOTAL_SCORE,
  });

  useEffect(() => {
    draftPageSizeRef.current = draftPageSize;
  }, [draftPageSize]);

  const triggerBotMood = useCallback((mood: 'happy' | 'error') => {
    if (botMoodTimerRef.current !== null) {
      window.clearTimeout(botMoodTimerRef.current);
    }
    setBotMood(mood);
    botMoodTimerRef.current = window.setTimeout(() => {
      setBotMood(null);
      botMoodTimerRef.current = null;
    }, 2400);
  }, []);

  const resetDraftFilters = useCallback(() => {
    setDraftSearch('');
    setDraftLevelFilter('All');
    setDraftTagFilter('all');
    setDraftPage(1);
  }, []);

  const draftStageRefs = useMemo(
    () => ({
      headerBotRef,
      draftScrollRef,
      draftMetaCardRef,
      draftTitleRef,
      draftMetaPillsRef,
      draftCardRefs,
      draftQuestionTextRefs,
      draftOptionRefs,
      draftSettingsBtnRef,
      draftSaveBtnRef,
      draftPublishBtnRef,
    }),
    [],
  );

  const handleChoreographyComplete = useCallback(() => {
    triggerBotMood('happy');
  }, [triggerBotMood]);

  const {
    isChoreographing,
    stageMessage,
    typingTitle,
    paintingCard,
    guideSteps,
    clearGuide,
    runDraftChoreography,
    skipChoreography,
    cancelChoreography,
  } = useDraftChoreography<QuestionDraft, DraftExam>({
    minQuestionCount: MIN_QUESTION_COUNT,
    maxQuestionCount: MAX_QUESTION_COUNT,
    resolveCorrectOptionIndex,
    setDraftExam,
    setHighlightDraft,
    setDraftPage,
    draftPageSizeRef,
    resetDraftFilters,
    refs: draftStageRefs,
    onChoreographyComplete: handleChoreographyComplete,
  });

  const showToast = (message: string, type: 'success' | 'error' | 'warning' | 'info' = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 5000);
  };

  useEffect(() => {
    return () => {
      if (jumpHighlightTimerRef.current !== null) {
        window.clearTimeout(jumpHighlightTimerRef.current);
      }
      if (botMoodTimerRef.current !== null) {
        window.clearTimeout(botMoodTimerRef.current);
      }
    };
  }, []);

  const openSettingsModal = () => {
    if (!draftExam) return;
    clearGuide();
    setSettingsForm({
      title: draftExam.title || '',
      description: draftExam.description || '',
      category: draftExam.category || 'Chung',
      level: draftExam.level || 'Trung cấp',
      timeLimit: Math.min(MAX_TIME_LIMIT, Math.max(MIN_TIME_LIMIT, draftExam.timeLimit || 30)),
      totalScore: FIXED_TOTAL_SCORE,
    });
    setShowSettingsModal(true);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftExam || draftExam.status === 'Published') {
      setShowSettingsModal(false);
      return;
    }
    const nextTitle = settingsForm.title.trim();
    const nextCategory = settingsForm.category.trim();
    const nextTime = Math.round(Number(settingsForm.timeLimit));
    if (!nextTitle) {
      showToast('Tên đề thi không được để trống.', 'error');
      return;
    }
    if (nextTitle.length > 255) {
      showToast('Tên đề thi không được vượt quá 255 ký tự.', 'error');
      return;
    }
    if (!nextCategory) {
      showToast('Danh mục không được để trống.', 'error');
      return;
    }
    if (nextCategory.length > 50) {
      showToast('Danh mục không được vượt quá 50 ký tự.', 'error');
      return;
    }
    if (!Number.isInteger(nextTime) || nextTime < MIN_TIME_LIMIT || nextTime > MAX_TIME_LIMIT) {
      showToast(`Thời gian làm bài phải từ ${MIN_TIME_LIMIT} đến ${MAX_TIME_LIMIT} phút.`, 'error');
      return;
    }
    setDraftExam(prev =>
      prev
        ? {
          ...prev,
          title: nextTitle,
          description: settingsForm.description.trim() || undefined,
          category: nextCategory,
          level: settingsForm.level || 'Trung cấp',
          timeLimit: nextTime,
          totalScore: FIXED_TOTAL_SCORE,
        }
        : null
    );
    setShowSettingsModal(false);
    showToast(
      dbExamId
        ? 'Đã cập nhật cấu hình bản thảo. Bấm "Cập nhật nháp" hoặc "Xuất bản" để lưu lên hệ thống.'
        : 'Đã cập nhật cấu hình bản thảo đề thi.',
      'success'
    );
  };

  const bottomRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef<HTMLDivElement>(null);

  // Tự động lưu lịch sử chat theo user
  useEffect(() => {
    sessionStorage.setItem(messagesStorageKey, JSON.stringify(messages));
  }, [messages, messagesStorageKey]);

  // Tự động lưu đề thi nháp (gắn kèm dbExamId) theo user
  useEffect(() => {
    if (draftExam) {
      sessionStorage.setItem(draftStorageKey, JSON.stringify({ ...draftExam, dbExamId }));
    } else {
      sessionStorage.removeItem(draftStorageKey);
    }
  }, [draftExam, dbExamId, draftStorageKey]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleFileUpload = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'pdf' && ext !== 'docx') {
      showToast(`Chỉ hỗ trợ tệp định dạng .pdf hoặc .docx. Tệp "${file.name}" không được hỗ trợ.`, 'error');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      showToast('Tệp quá lớn. Kích thước tối đa là 20MB.', 'error');
      return;
    }
    setUploadingFile(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await chatbotApi.uploadFile(fd);
      const data = res.data as {
        fileName?: string;
        text?: string;
        charCount?: number;
        imageUrls?: string[];
        imageMap?: Record<string, string>;
        isLikelyScanned?: boolean;
        suggestedCategory?: string | null;
      };
      const imgs = data.imageUrls ?? [];
      const charCount = data.charCount ?? (data.text?.length || 0);
      const suggestedCat =
        typeof data.suggestedCategory === 'string' && data.suggestedCategory.trim()
          ? data.suggestedCategory.trim()
          : null;
      setAttachedFile({
        name: data.fileName || file.name,
        file,
        content: data.text || '',
        charCount,
        imageUrls: imgs,
        imageMap: data.imageMap ?? {},
        isLikelyScanned: Boolean(data.isLikelyScanned),
        suggestedCategory: suggestedCat,
      });
      const imgMsg = imgs.length > 0 ? ` · ${imgs.length} ảnh` : '';
      const catMsg = suggestedCat ? ` · Chủ đề: ${suggestedCat}` : '';
      showToast(
        `Đã đính kèm tài liệu "${data.fileName || file.name}" (${Math.max(1, Math.round(charCount / 1000))}K ký tự${imgMsg}${catMsg}).`,
        'success'
      );
    } catch (err: unknown) {
      showToast(getApiErrorMessage(err, 'Không thể đọc tệp. Vui lòng thử lại.'), 'error');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleExtractWithVision = async () => {
    if (!attachedFile?.file || visionParsing || sending || uploadingFile) return;
    setVisionParsing(true);
    const fileName = attachedFile.name;
    const fd = new FormData();
    fd.append('file', attachedFile.file);

    setMessages(prev => [
      ...prev,
      { role: 'user', text: 'Trích xuất đề thi trực tiếp bằng Vision AI từ tệp đính kèm.', attachedFileName: fileName },
    ]);

    try {
      const res = await examsApi.parseVisionSmart(fd);
      const visionTruncated = Boolean(res.data?.isTruncated);
      const visionWarning =
        typeof res.data?.warning === 'string' && res.data.warning.trim()
          ? res.data.warning.trim()
          : visionTruncated
            ? 'Một hoặc nhiều phần của tài liệu đã chạm giới hạn độ dài đầu ra của Vision AI; danh sách câu hỏi có thể bị thiếu câu ở cuối phần.'
            : '';
      const rawQuestions = res.data?.questions ?? [];

      const normalizedQuestions: QuestionDraft[] = rawQuestions
        .map(q => ({
          text: (q.text ?? q.Text ?? '').trim(),
          type: 'Multiple Choice',
          options: q.options ?? q.Options ?? [],
          answer: (q.answer ?? q.Answer ?? 'A').trim() || 'A',
          imageUrl: q.imageUrl ?? q.ImageUrl ?? null,
        }))
        .filter(q => q.text.length > 0);

      if (normalizedQuestions.length === 0) {
        const emptyMsg = visionWarning || 'Vision AI không tìm thấy câu hỏi trắc nghiệm nào trong tệp.';
        setMessages(prev => [...prev, { role: 'ai', text: `⚠️ ${emptyMsg}`, isError: true }]);
        showToast(emptyMsg, 'error');
        return;
      }

      const baseTitle = fileName.replace(/\.(pdf|docx)$/i, '').trim() || 'Đề thi từ tài liệu';
      const suggestedTime = Math.min(MAX_TIME_LIMIT, Math.max(MIN_TIME_LIMIT, normalizedQuestions.length * 2));

      const importRes = await chatbotApi.importFileDraft({
        fileName,
        title: baseTitle,
        category: fileImportCategory.trim() || undefined,
        level: fileImportLevel || undefined,
        timeLimit: suggestedTime,
        questions: normalizedQuestions,
      });

      setAttachedFile(null);
      setFileImportCategory('');
      setFileImportLevel('');
      setDbExamId(null);

      const draftData = buildDraftFromResponse(importRes.data);
      const finalQuestions = draftData.questions ?? normalizedQuestions;
      const aiText = normalizeAssistantText(importRes.data?.message ?? importRes.data);
      const effectiveTruncated = visionTruncated || draftData.isTruncated;
      const warningsToDisplay: string[] = [];
      if (visionWarning) warningsToDisplay.push(visionWarning);
      if (draftData.warning && draftData.warning !== visionWarning) {
        warningsToDisplay.push(draftData.warning);
      }

      setMessages(prev => [
        ...prev,
        {
          role: 'ai',
          text: aiText,
          hasDraft: true,
          isTruncated: effectiveTruncated,
        },
        ...warningsToDisplay.map((w): Msg => ({
          role: 'ai',
          text: `⚠️ ${w}`,
          isTruncated: effectiveTruncated,
        })),
      ]);

      const clampedTime = Math.min(MAX_TIME_LIMIT, Math.max(MIN_TIME_LIMIT, Number(draftData.timeLimit) || suggestedTime));

      void runDraftChoreography({
        previousDraft: draftExam,
        nextDraftMeta: {
          examId: getNextLocalDraftId(),
          dbExamId: null,
          title: draftData.title || baseTitle,
          description: draftData.description,
          category: draftData.category || 'Chung',
          level: draftData.level || 'Trung cấp',
          levelDistribution: draftData.levelDistribution || computeLevelCounts(finalQuestions, draftData.level || 'Trung cấp'),
          status: 'Nháp',
          timeLimit: clampedTime,
          totalScore: FIXED_TOTAL_SCORE,
          createdByAI: draftData.createdByAI ?? true,
          fromFileImport: draftData.fromFileImport,
          importSummary: draftData.importSummary,
          isTruncated: effectiveTruncated,
          truncationWarning: effectiveTruncated ? (visionWarning || draftData.warning || null) : null,
        },
        totalQuestions: finalQuestions,
        isModification: false,
        showGuide: true,
      });
    } catch (err: unknown) {
      const errMsg = getApiErrorMessage(err, 'Vision AI không thể trích xuất đề thi từ tệp này.');
      setMessages(prev => [...prev, { role: 'ai', text: `⚠️ ${errMsg}`, isError: true }]);
      triggerBotMood('error');
      showToast(errMsg, 'error');
    } finally {
      setVisionParsing(false);
    }
  };

  const handleClearHistory = async () => {
    setClearingHistory(true);
    try {
      await chatbotApi.clearHistory('admin');
    } catch (err) {
      console.error(err);
    } finally {
      cancelChoreography();
      sessionStorage.removeItem(messagesStorageKey);
      sessionStorage.removeItem(draftStorageKey);
      setMessages([INITIAL_AI_GREETING]);
      setDraftExam(null);
      setDbExamId(null);
      setAssignTarget(null);
      setPublishAccessMode('Assigned');
      setAttachedFile(null);
      setFileImportCategory('');
      setFileImportLevel('');
      setShowClearConfirm(false);
      setClearingHistory(false);
      showToast('Đã bắt đầu cuộc trò chuyện mới.', 'success');
    }
  };

  const loadInventoryModal = async (focusCategory?: string | null) => {
    setShowInventoryModal(true);
    setInventoryFocusCategory(focusCategory ?? null);
    setInventorySearch(focusCategory ?? '');
    setInventoryLoading(true);
    try {
      const res = await chatbotApi.getInventory();
      setInventoryData(res.data);
    } catch (err: unknown) {
      showToast(getApiErrorMessage(err, 'Không thể tải dữ liệu tồn kho Ngân hàng câu hỏi.'), 'error');
    } finally {
      setInventoryLoading(false);
    }
  };

  const applyDraftFromPayload = (
    draftData: ReturnType<typeof buildDraftFromResponse>,
    isModification: boolean,
    options?: { showGuide?: boolean }
  ) => {
    if (!draftData.questions || draftData.questions.length === 0) return;
    const totalQuestions = draftData.questions;
    let nextDbId: number | null = dbExamId;
    if (typeof draftData.examId === 'number' && draftData.examId > 0) {
      nextDbId = draftData.examId;
      setDbExamId(nextDbId);
    } else if (!isModification) {
      nextDbId = null;
      setDbExamId(null);
    }

    const clampedTime = Math.min(MAX_TIME_LIMIT, Math.max(MIN_TIME_LIMIT, Number(draftData.timeLimit) || 30));
    const computedImageCount =
      typeof draftData.imageQuestionCount === 'number'
        ? draftData.imageQuestionCount
        : totalQuestions.filter((q: QuestionDraft) => Boolean(q.imageUrl)).length;

    void runDraftChoreography({
      previousDraft: draftExam,
      nextDraftMeta: {
        examId: nextDbId || getNextLocalDraftId(),
        dbExamId: nextDbId,
        draftId: draftData.draftId ?? (isModification ? draftExam?.draftId : undefined),
        revision: draftData.revision ?? (isModification ? draftExam?.revision : 1),
        title: draftData.title || 'Đề thi mới tạo bởi AI',
        description: draftData.description,
        category: draftData.category || 'Chung',
        categories: draftData.categories,
        level: draftData.level || 'Trung cấp',
        levelDistribution:
          draftData.levelDistribution || computeLevelCounts(totalQuestions, draftData.level || 'Trung cấp'),
        imageQuestionCount: computedImageCount,
        status: nextDbId ? (draftData.status || 'Draft') : 'Nháp',
        timeLimit: clampedTime,
        totalScore: FIXED_TOTAL_SCORE,
        createdByAI: draftData.createdByAI ?? true,
        fromFileImport: draftData.fromFileImport,
        importSummary: draftData.importSummary,
        isTruncated: draftData.isTruncated,
        truncationWarning: draftData.isTruncated
          ? (draftData.warning || 'Phản hồi AI đã chạm giới hạn độ dài đầu ra; danh sách câu hỏi có thể chưa đầy đủ.')
          : null,
      },
      totalQuestions,
      isModification,
      showGuide: options?.showGuide ?? true,
    });
  };

  const handleRestoreLatestDraft = async () => {
    if (restoringDraft || sending) return;
    setRestoringDraft(true);
    try {
      const res = await chatbotApi.getLatestDraft();
      const draftData = buildDraftFromResponse(res.data);
      if (draftData.hasDraft && draftData.questions && draftData.questions.length > 0) {
        applyDraftFromPayload(draftData, false, { showGuide: false });
        showToast('Đã khôi phục bản thảo gần nhất.', 'success');
      } else {
        showToast(
          (res.data as { message?: string })?.message || 'Không có bản thảo nào còn mở để khôi phục.',
          'info'
        );
      }
    } catch (err: unknown) {
      showToast(getApiErrorMessage(err, 'Không thể khôi phục bản thảo gần nhất.'), 'error');
    } finally {
      setRestoringDraft(false);
    }
  };

  const handleSuggestedAction = (action: SuggestedActionDto, msg?: Msg) => {
    if (sending || visionParsing || uploadingFile) return;

    switch (action.actionType) {
      case 'send_prompt':
        if (action.prompt && action.prompt.trim()) {
          void sendChatMessage(action.prompt.trim());
        }
        break;
      case 'open_inventory':
        void loadInventoryModal(action.category ?? null);
        break;
      case 'restore_latest_draft':
        void handleRestoreLatestDraft();
        break;
      case 'sync_draft':
        if (msg?.latestDraft) {
          const parsedLatest = buildDraftFromResponse(msg.latestDraft);
          if (parsedLatest.questions && parsedLatest.questions.length > 0) {
            applyDraftFromPayload(parsedLatest, false);
            showToast('Đã đồng bộ bản thảo mới nhất từ máy chủ.', 'success');
          }
        } else {
          void handleRestoreLatestDraft();
        }
        break;
      case 'start_new_draft':
        handleStartNewDraft();
        break;
      default:
        if (action.prompt && action.prompt.trim()) {
          void sendChatMessage(action.prompt.trim());
        }
        break;
    }
  };

  const sendChatMessage = async (rawMessage: string) => {
    if ((!rawMessage.trim() && !attachedFile) || sending || visionParsing || uploadingFile) return;
    const userMsg = rawMessage.trim() || 'Tạo đề thi từ tài liệu đính kèm.';
    const lowerUserMsg = userMsg.normalize('NFC').toLowerCase();
    const isAddQuestionsRequest =
      lowerUserMsg.includes('thêm câu') ||
      lowerUserMsg.includes('bổ sung') ||
      lowerUserMsg.includes('cộng thêm') ||
      lowerUserMsg.includes('tạo thêm') ||
      lowerUserMsg.includes('tăng lên') ||
      lowerUserMsg.includes('nâng lên') ||
      ((lowerUserMsg.includes('thêm') || lowerUserMsg.includes('bổ sung')) &&
        (lowerUserMsg.includes('câu') || lowerUserMsg.includes('question') || lowerUserMsg.includes('vào đề')));
    const isTimeModificationRequest =
      lowerUserMsg.includes('thời gian') ||
      lowerUserMsg.includes('thời lượng') ||
      lowerUserMsg.includes('phút') ||
      lowerUserMsg.includes('phut') ||
      lowerUserMsg.includes('tiếng') ||
      lowerUserMsg.includes('giờ') ||
      lowerUserMsg.includes('time limit') ||
      lowerUserMsg.includes('duration') ||
      lowerUserMsg.includes('minute');
    const isCreateNewExamRequest =
      lowerUserMsg.includes('tạo đề') ||
      lowerUserMsg.includes('soạn đề') ||
      lowerUserMsg.includes('generate exam') ||
      lowerUserMsg.includes('create exam');

    setInput('');
    cancelChoreography();
    setMessages(prev => [...prev, { role: 'user', text: userMsg, attachedFileName: attachedFile?.name }]);
    setSending(true);

    try {
      const chatOptions = {
        hasOpenDraft: Boolean(draftExam),
        expectedDraftId: draftExam?.draftId,
        expectedRevision: draftExam?.revision,
        dbExamId: dbExamId ?? undefined,
        clientDraftOverrides: draftExam
          ? {
            title: draftExam.title,
            description: draftExam.description,
            category: draftExam.category,
            level: draftExam.level,
            timeLimit: draftExam.timeLimit,
          }
          : undefined,
      };

      const res = await chatbotApi.chat(
        userMsg,
        attachedFile?.content,
        attachedFile?.name,
        attachedFile?.imageUrls,
        attachedFile?.imageMap,
        attachedFile ? fileImportCategory.trim() || undefined : undefined,
        attachedFile ? fileImportLevel || undefined : undefined,
        chatOptions
      );
      setAttachedFile(null);
      setFileImportCategory('');
      setFileImportLevel('');
      const data = res.data as ChatbotResponseDraft;

      const draftData = buildDraftFromResponse(data);
      const aiText = normalizeAssistantText(data.message ?? data.response ?? data);
      const effectiveTruncated = Boolean(data.isTruncated || draftData.isTruncated);
      const effectiveWarning =
        draftData.warning ||
        (effectiveTruncated
          ? 'AI đã chạm giới hạn độ dài khi trích xuất tệp; nội dung hoặc danh sách câu hỏi có thể bị thiếu ở cuối tệp.'
          : null);

      setMessages(prev => [
        ...prev,
        {
          role: 'ai',
          text: aiText,
          hasDraft: draftData.hasDraft,
          isTruncated: effectiveTruncated,
          inventory: draftData.inventory,
          suggestedActions: draftData.suggestedActions,
          fillSummary: draftData.fillSummary,
        },
      ]);

      if (
        effectiveWarning &&
        (effectiveTruncated ||
          !(draftData.fillSummary && draftData.fillSummary.shortfallReasons?.length > 0))
      ) {
        setMessages(prev => [
          ...prev,
          { role: 'ai', text: `⚠️ ${effectiveWarning}`, isTruncated: effectiveTruncated },
        ]);
      }

      // Chỉ cập nhật draftExam khi operationSucceeded === true && hasDraft === true && !draftUnchanged
      if (
        draftData.operationSucceeded &&
        !draftData.draftUnchanged &&
        draftData.hasDraft &&
        Array.isArray(draftData.questions) &&
        draftData.questions.length > 0
      ) {
        const isDeleteQuestionsRequest =
          lowerUserMsg.includes('xóa') ||
          lowerUserMsg.includes('xoá') ||
          lowerUserMsg.includes('bỏ câu') ||
          lowerUserMsg.includes('bỏ bớt') ||
          lowerUserMsg.includes('loại bỏ') ||
          lowerUserMsg.includes('gỡ câu') ||
          lowerUserMsg.includes('bớt ') ||
          lowerUserMsg.includes('rút gọn') ||
          lowerUserMsg.includes('rút xuống') ||
          lowerUserMsg.includes('giảm xuống') ||
          lowerUserMsg.includes('giảm còn') ||
          lowerUserMsg.includes('delete') ||
          lowerUserMsg.includes('remove');

        const isModification =
          draftData.isModification ||
          isAddQuestionsRequest ||
          isDeleteQuestionsRequest ||
          (!isCreateNewExamRequest && isTimeModificationRequest) ||
          lowerUserMsg.includes('sửa') ||
          lowerUserMsg.includes('thay đổi') ||
          lowerUserMsg.includes('đổi câu') ||
          lowerUserMsg.includes('thay câu') ||
          lowerUserMsg.includes('đổi đề') ||
          lowerUserMsg.includes('đổi độ khó');

        applyDraftFromPayload(draftData, isModification);
      }
    } catch (err: unknown) {
      console.error(err);
      const axiosErr = err as { response?: { status?: number; data?: ChatbotResponseDraft } };
      if (axiosErr?.response?.status === 409 && axiosErr.response.data) {
        // 409 Conflict: tuyệt đối giữ nguyên draftExam hiện tại và hiển thị nút "Đồng bộ bản thảo mới nhất"
        const conflictData = axiosErr.response.data;
        const conflictMsg =
          conflictData.message ||
          'Bản thảo đã được cập nhật ở phiên khác. Vui lòng đồng bộ bản thảo mới nhất trước khi tiếp tục.';
        const conflictActions: SuggestedActionDto[] =
          conflictData.suggestedActions && conflictData.suggestedActions.length > 0
            ? conflictData.suggestedActions
            : [
              {
                label: 'Đồng bộ bản thảo mới nhất',
                actionType: 'sync_draft',
                variant: 'primary',
              },
            ];

        setMessages(prev => [
          ...prev,
          {
            role: 'ai',
            text: conflictMsg,
            hasDraft: false,
            suggestedActions: conflictActions,
            latestDraft: conflictData.latestDraft ?? null,
          },
        ]);
        showToast('Phát hiện xung đột phiên bản bản thảo (409). Bản thảo hiện tại được giữ nguyên.', 'info');
      } else {
        const errMsg = getApiErrorMessage(
          err,
          'Đã xảy ra lỗi khi kết nối AI. Vui lòng thử lại hoặc rút gọn yêu cầu.'
        );
        setMessages(prev => [...prev, { role: 'ai', text: `⚠️ ${errMsg}`, isError: true }]);
        triggerBotMood('error');
        showToast(errMsg, 'error');
      }
    } finally {
      setSending(false);
    }
  };

  const handleSend = (textOverride?: string) => {
    const raw = textOverride ?? input;
    void sendChatMessage(raw.trim() ? raw : (attachedFile ? 'Tạo đề thi từ tài liệu đính kèm.' : ''));
  };

  const enterSubmitHandlers = useChatEnterSubmit((currentValue) => handleSend(currentValue));

  const levelMixTotal = Math.max(0, levelMix.easy) + Math.max(0, levelMix.medium) + Math.max(0, levelMix.hard);
  const handleSendLevelMix = () => {
    if (levelMixTotal < MIN_QUESTION_COUNT || levelMixTotal > MAX_QUESTION_COUNT) {
      showToast(`Tổng số câu phải từ ${MIN_QUESTION_COUNT} đến ${MAX_QUESTION_COUNT} câu (hiện là ${levelMixTotal} câu).`, 'error');
      return;
    }
    const parts: string[] = [];
    if (levelMix.easy > 0) parts.push(`${levelMix.easy} câu sơ cấp`);
    if (levelMix.medium > 0) parts.push(`${levelMix.medium} câu trung cấp`);
    if (levelMix.hard > 0) parts.push(`${levelMix.hard} câu cao cấp`);
    const topic = levelMix.category.trim() || knownCategories[0] || 'C#';
    const imageSuffix = levelMix.preferImage ? ', ưu tiên câu có hình ảnh' : '';
    const prompt = `Tạo đề ${topic} gồm ${parts.join(', ')}${imageSuffix}`;
    setShowLevelBuilder(false);
    void sendChatMessage(prompt);
  };

  const handleViewDraft = () => {
    draftRef.current?.scrollIntoView({ behavior: 'smooth' });
    setHighlightDraft(true);
    setTimeout(() => setHighlightDraft(false), 2000);
  };

  const handleOpenInExamManager = () => {
    navigate('/admin/exams?tab=ai');
  };

  const handleStartNewDraft = () => {
    cancelChoreography();
    setDraftExam(null);
    setDbExamId(null);
    setAssignTarget(null);
    setPublishAccessMode('Assigned');
    showToast('Đã sẵn sàng soạn bản thảo đề thi mới.', 'info');
  };

  const validateDraftForSave = (exam: DraftExam): string | null => {
    const title = exam.title.trim();
    if (!title) return 'Tên đề thi không được để trống.';
    if (title.length > 255) return 'Tên đề thi không được vượt quá 255 ký tự.';

    const category = (exam.category || '').trim();
    if (!category) return 'Danh mục không được để trống.';
    if (category.length > 50) return 'Danh mục không được vượt quá 50 ký tự.';

    const timeLimit = Number(exam.timeLimit);
    if (!Number.isInteger(timeLimit) || timeLimit < MIN_TIME_LIMIT || timeLimit > MAX_TIME_LIMIT) {
      return `Thời gian làm bài phải từ ${MIN_TIME_LIMIT} đến ${MAX_TIME_LIMIT} phút.`;
    }

    const qCount = exam.questions?.length ?? 0;
    if (qCount < MIN_QUESTION_COUNT) {
      return `Theo quy định tạo đề, mỗi đề thi phải có tối thiểu ${MIN_QUESTION_COUNT} câu hỏi (hiện có ${qCount} câu). Hãy yêu cầu AI thêm ${MIN_QUESTION_COUNT - qCount} câu nữa.`;
    }
    if (qCount > MAX_QUESTION_COUNT) {
      return `Mỗi đề thi chỉ được có tối đa ${MAX_QUESTION_COUNT} câu hỏi (hiện có ${qCount} câu).`;
    }
    return null;
  };

  const buildExamPayload = (exam: DraftExam) => ({
    title: exam.title.trim(),
    description: exam.description,
    category: (exam.category || 'Chung').trim(),
    createdByAI: exam.createdByAI ?? true,
    fromFileImport: Boolean(exam.fromFileImport || (exam.questions ?? []).some(q => !q.id)),
    draftId: exam.draftId,
    expectedRevision: exam.revision,
    level: exam.level || 'Trung cấp',
    timeLimit: Math.min(MAX_TIME_LIMIT, Math.max(MIN_TIME_LIMIT, Number(exam.timeLimit) || 30)),
    totalScore: FIXED_TOTAL_SCORE,
    status: 'Draft',
    questions: (exam.questions ?? []).map(q => ({
      questionId: q.id ?? null,
      text: q.text,
      type: q.type || 'Multiple Choice',
      level: q.level || exam.level || 'Trung cấp',
      options: q.options ?? [],
      answer: q.answer || 'A',
      imageUrl: q.imageUrl ?? null,
    })),
  });

  const applyCommittedQuestionIds = (questions: QuestionDraft[] | undefined, returnedIds?: unknown): QuestionDraft[] | undefined => {
    if (!questions || !Array.isArray(returnedIds) || returnedIds.length !== questions.length) {
      return questions;
    }
    return questions.map((q, idx) => {
      const nextId = Number(returnedIds[idx]);
      return Number.isInteger(nextId) && nextId > 0
        ? { ...q, id: nextId, bankStatus: 'existing' }
        : q;
    });
  };

  const handleSaveDraft = async () => {
    if (!draftExam) return;
    clearGuide();
    if (draftExam.status === 'Published') {
      showToast('Đề thi này đã được xuất bản. Hãy chỉnh sửa ở trang Quản lý Đề thi.', 'info');
      return;
    }
    const validationError = validateDraftForSave(draftExam);
    if (validationError) {
      showToast(validationError, 'error');
      return;
    }
    setSavingAction('draft');
    try {
      const payload = buildExamPayload(draftExam);
      if (dbExamId) {
        const res = await examsApi.updateFull(dbExamId, payload);
        const committedIds = (res.data as { questionIds?: number[] })?.questionIds;
        setDraftExam(prev =>
          prev
            ? {
              ...prev,
              status: 'Draft',
              totalScore: FIXED_TOTAL_SCORE,
              fromFileImport: false,
              questions: applyCommittedQuestionIds(prev.questions, committedIds),
            }
            : null
        );
        triggerBotMood('happy');
        showToast(`Đã cập nhật bản nháp "${stripCreatedByAI(draftExam.title)}" (#${dbExamId}).`, 'success');
      } else {
        const res = await examsApi.createFull(payload);
        const newDbId = res.data.examId as number;
        const committedIds = (res.data as { questionIds?: number[] })?.questionIds;
        setDbExamId(newDbId);
        setDraftExam(prev =>
          prev
            ? {
              ...prev,
              examId: newDbId,
              dbExamId: newDbId,
              status: 'Draft',
              totalScore: FIXED_TOTAL_SCORE,
              fromFileImport: false,
              questions: applyCommittedQuestionIds(prev.questions, committedIds),
            }
            : null
        );
        triggerBotMood('happy');
        showToast(`Đề thi nháp "${stripCreatedByAI(draftExam.title)}" đã được lưu (Mã: #${newDbId}).`, 'success');
      }
    } catch (err: unknown) {
      console.error(err);
      showToast(getApiErrorMessage(err, 'Lưu nháp thất bại. Vui lòng kiểm tra dữ liệu và thử lại.'), 'error');
    } finally {
      setSavingAction(null);
    }
  };

  const requestPublish = () => {
    if (!draftExam) return;
    clearGuide();
    if (draftExam.status === 'Published') {
      showToast('Đề thi này đã được xuất bản trước đó.', 'info');
      return;
    }
    const validationError = validateDraftForSave(draftExam);
    if (validationError) {
      showToast(validationError, 'error');
      return;
    }
    setPublishAccessMode(draftExam.accessMode === 'Public' ? 'Public' : 'Assigned');
    setShowPublishConfirm(true);
  };

  const handlePublish = async () => {
    if (!draftExam) return;
    setSavingAction('publish');
    let activeExamId = dbExamId;
    try {
      const payload = buildExamPayload(draftExam);
      if (activeExamId) {
        const res = await examsApi.updateFull(activeExamId, payload);
        const committedIds = (res.data as { questionIds?: number[] })?.questionIds;
        setDraftExam(prev =>
          prev
            ? {
              ...prev,
              fromFileImport: false,
              questions: applyCommittedQuestionIds(prev.questions, committedIds),
            }
            : null
        );
      } else {
        const res = await examsApi.createFull(payload);
        activeExamId = res.data.examId as number;
        const committedIds = (res.data as { questionIds?: number[] })?.questionIds;
        setDbExamId(activeExamId);
        setDraftExam(prev =>
          prev
            ? {
              ...prev,
              examId: activeExamId!,
              dbExamId: activeExamId!,
              status: 'Draft',
              totalScore: FIXED_TOTAL_SCORE,
              fromFileImport: false,
              questions: applyCommittedQuestionIds(prev.questions, committedIds),
            }
            : null
        );
      }

      await examsApi.approve(activeExamId, {
        ...(draftExam.draftId
          ? { draftId: draftExam.draftId, expectedRevision: draftExam.revision }
          : {}),
        accessMode: publishAccessMode,
      });
      setDraftExam(prev =>
        prev ? { ...prev, status: 'Published', accessMode: publishAccessMode } : null
      );
      setShowPublishConfirm(false);
      triggerBotMood('happy');
      showToast(
        publishAccessMode === 'Assigned'
          ? `Đã duyệt đề thi "${stripCreatedByAI(draftExam.title)}" (#${activeExamId}) ở chế độ Chỉ định. Bấm "Giao đề" để tạo đợt giao cho học viên.`
          : `Thành công! Đề thi "${stripCreatedByAI(draftExam.title)}" đã được duyệt và xuất bản công khai (Mã: #${activeExamId}).`,
        'success'
      );
    } catch (err: unknown) {
      console.error(err);
      setShowPublishConfirm(false);
      const errMsg = getApiErrorMessage(err, 'Xuất bản thất bại. Vui lòng thử lại.');
      if (activeExamId && !dbExamId) {
        showToast(`Đã lưu bản nháp #${activeExamId}, nhưng chưa thể xuất bản: ${errMsg}`, 'error');
      } else {
        showToast(errMsg, 'error');
      }
    } finally {
      setSavingAction(null);
    }
  };

  const handleOpenAssignModal = () => {
    if (!draftExam || !dbExamId) return;
    setAssignTarget({
      examId: dbExamId,
      title: stripCreatedByAI(draftExam.title),
      description: draftExam.description,
      category: draftExam.category || 'Chung',
      level: draftExam.level || 'Trung cấp',
      timeLimit: Number(draftExam.timeLimit) || 30,
      totalScore: FIXED_TOTAL_SCORE,
      status: draftExam.status || 'Published',
      accessMode: draftExam.accessMode || 'Assigned',
      createdBy: draftExam.createdByAI ? 'AI' : undefined,
      createdAt: new Date().toISOString(),
      questionCount: draftExam.questions?.length ?? 0,
    });
  };

  const handleAssignmentsChanged = async () => {
    if (!dbExamId) return;
    try {
      const res = await examAssignmentsApi.getByExam(dbExamId);
      const nextMode = res.data.accessMode === 'Assigned' ? 'Assigned' : 'Public';
      setDraftExam(prev => (prev ? { ...prev, accessMode: nextMode } : null));
    } catch {
      // Ignore silent background refresh error
    }
  };

  const isEmbed = window.self !== window.top;

  const draftQuestionEntries = useMemo(() => {
    const list = draftExam?.questions ?? [];
    const fallbackLevel = draftExam?.level || 'Trung cấp';
    return list.map((question, originalIndex) => ({
      question,
      originalIndex,
      resolvedLevel: question.level || fallbackLevel,
      hasIssue: hasDraftQuestionIssue(question),
    }));
  }, [draftExam]);

  const draftNavStats = useMemo(() => {
    let easy = 0;
    let medium = 0;
    let hard = 0;
    let newFromFile = 0;
    let withImage = 0;
    let issues = 0;

    for (const entry of draftQuestionEntries) {
      if (entry.resolvedLevel === 'Sơ cấp') easy += 1;
      else if (entry.resolvedLevel === 'Cao cấp') hard += 1;
      else medium += 1;

      if (entry.question.bankStatus === 'new') newFromFile += 1;
      if (entry.question.imageUrl) withImage += 1;
      if (entry.hasIssue) issues += 1;
    }

    return {
      total: draftQuestionEntries.length,
      easy,
      medium,
      hard,
      newFromFile,
      withImage,
      issues,
    };
  }, [draftQuestionEntries]);

  const filteredDraftEntries = useMemo(() => {
    const rawQuery = draftSearch.trim().toLowerCase();
    const numericQuery = rawQuery.replace(/^#/, '');
    const isPureNumber = /^\d+$/.test(numericQuery);

    return draftQuestionEntries.filter(({ question, originalIndex, resolvedLevel, hasIssue }) => {
      if (draftLevelFilter !== 'All' && resolvedLevel !== draftLevelFilter) return false;
      if (draftTagFilter === 'new' && question.bankStatus !== 'new') return false;
      if (draftTagFilter === 'image' && !question.imageUrl) return false;
      if (draftTagFilter === 'issue' && !hasIssue) return false;
      if (!rawQuery) return true;

      const qNum = String(originalIndex + 1);
      if (isPureNumber && qNum === numericQuery) return true;
      return (
        qNum.includes(numericQuery) ||
        question.text.toLowerCase().includes(rawQuery) ||
        (question.options ?? []).some((opt) => (opt || '').toLowerCase().includes(rawQuery)) ||
        (question.answer || '').toString().toLowerCase().includes(rawQuery)
      );
    });
  }, [draftQuestionEntries, draftSearch, draftLevelFilter, draftTagFilter]);

  const draftTotalPages = Math.max(1, Math.ceil(filteredDraftEntries.length / draftPageSize));
  const safeDraftPage = Math.min(draftPage, draftTotalPages);
  const paginatedDraftEntries = filteredDraftEntries.slice(
    (safeDraftPage - 1) * draftPageSize,
    safeDraftPage * draftPageSize
  );
  const draftRangeStart =
    filteredDraftEntries.length === 0 ? 0 : (safeDraftPage - 1) * draftPageSize + 1;
  const draftRangeEnd = Math.min(safeDraftPage * draftPageSize, filteredDraftEntries.length);

  const hasDraftFilters =
    draftSearch.trim().length > 0 || draftLevelFilter !== 'All' || draftTagFilter !== 'all';

  const scrollDraftToTop = () => {
    draftScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const changeDraftPage = (nextPage: number) => {
    setDraftPage(Math.max(1, Math.min(draftTotalPages, nextPage)));
    scrollDraftToTop();
  };

  const toggleExpandDraftQuestion = (origIdx: number) => {
    setExpandedDraftIndices((prev) => ({
      ...prev,
      [origIdx]: !prev[origIdx],
    }));
  };

  const handleJumpToQuestion = (origIdx: number) => {
    const inFilteredIdx = filteredDraftEntries.findIndex(
      (entry) => entry.originalIndex === origIdx
    );

    let targetPage: number;
    if (inFilteredIdx === -1) {
      resetDraftFilters();
      targetPage = Math.floor(origIdx / draftPageSize) + 1;
    } else {
      targetPage = Math.floor(inFilteredIdx / draftPageSize) + 1;
    }

    setDraftPage(targetPage);
    if (draftViewMode === 'compact') {
      setExpandedDraftIndices((prev) => ({ ...prev, [origIdx]: true }));
    }
    setFocusedDraftIndex(origIdx);
    setShowJumpGrid(false);

    if (jumpHighlightTimerRef.current !== null) {
      window.clearTimeout(jumpHighlightTimerRef.current);
    }

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        draftCardRefs.current[origIdx]?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      });
    });

    jumpHighlightTimerRef.current = window.setTimeout(() => {
      setFocusedDraftIndex(null);
      jumpHighlightTimerRef.current = null;
    }, 2200);
  };

  const headerBotState: BotState =
    uploadingFile || visionParsing
      ? 'reading'
      : sending
        ? 'thinking'
        : isChoreographing
          ? 'working'
          : botMood ?? 'idle';

  const headerBotStatusLabel = uploadingFile
    ? 'Đang đọc tài liệu...'
    : visionParsing
      ? 'Đang trích xuất Vision AI...'
      : sending
        ? 'Đang chọn lọc & soạn đề...'
        : isChoreographing
          ? 'Đang điền bản thảo...'
          : 'Đang hoạt động';

  return (
    <AdminLayout>
      <div
        className={`chatbot-container ${isEmbed ? 'h-full m-0' : ''} ${draftExpanded ? 'draft-expanded' : ''
          }`}
      >
        {/* Main Chat Section */}
        <div
          className="chat-section"
          onDragEnter={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (e.dataTransfer.types?.includes('Files')) setIsDragging(true);
          }}
          onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setIsDragging(false);
            }
          }}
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
            <div className="flex items-center gap-3.5">
              <div
                ref={headerBotRef}
                className="shrink-0 -my-1.5 qc-ai-home-slot"
                data-away={isHeaderBotAway ? 'true' : undefined}
              >
                <span className="qc-ai-home-nest" aria-hidden="true" />
                <div className="qc-ai-home-mascot">
                  <BotMascot state={headerBotState} size={68} withAura paused={isHeaderBotAway} />
                </div>
              </div>
              <div>
                <h2>Trợ lý AI soạn đề</h2>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full ${headerBotState === 'error'
                      ? 'bg-red-500'
                      : headerBotState === 'thinking' || headerBotState === 'reading' || headerBotState === 'working'
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                      }`}
                  />
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    {headerBotStatusLabel}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void loadInventoryModal(null)}
                disabled={visionParsing}
                aria-label="Xem tồn kho Ngân hàng câu hỏi"
                title="Xem tồn kho Ngân hàng câu hỏi"
                className="px-3 py-2 text-xs font-semibold text-slate-700 hover:text-primary bg-surface-bg hover:bg-primary-light/60 border border-surface-border hover:border-primary/30 rounded-xl transition-colors flex items-center gap-1.5 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <Database size={14} aria-hidden="true" />
                <span className="hidden sm:inline">Tồn kho</span>
              </button>
              <button
                type="button"
                onClick={() => setShowClearConfirm(true)}
                disabled={sending || visionParsing}
                aria-label="Bắt đầu cuộc trò chuyện mới"
                title="Cuộc trò chuyện mới / Xóa lịch sử"
                className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-red-600 bg-surface-bg hover:bg-red-50 border border-surface-border hover:border-red-200 rounded-xl transition-colors flex items-center gap-1.5 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span className="hidden sm:inline">Làm mới</span>
              </button>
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
                  <div
                    role={msg.isError ? 'alert' : undefined}
                    className={`bubble flex flex-col gap-2 ${msg.isError ? '!bg-red-50 !border-red-200 !text-red-900' : ''
                      }`}
                  >
                    {msg.attachedFileName && (
                      <div className="flex items-center gap-2 px-3 py-2 bg-black/10 rounded-lg border border-black/5 w-fit max-w-full">
                        <FileText size={16} className="opacity-80 shrink-0" aria-hidden="true" />
                        <span className="text-xs font-semibold opacity-95 truncate">{msg.attachedFileName}</span>
                      </div>
                    )}
                    {msg.text &&
                      (msg.role === 'ai' ? (
                        <MarkdownRenderer content={msg.text} />
                      ) : (
                        <div>{msg.text}</div>
                      ))}
                  </div>
                  {msg.fillSummary &&
                    (msg.fillSummary.autoFilledCount > 0 ||
                      (msg.fillSummary.shortfallReasons?.length ?? 0) > 0 ||
                      msg.fillSummary.reusedFromPriorCount > 0 ||
                      msg.fillSummary.withImageCount > 0 ||
                      msg.fillSummary.keywordMatchedCount > 0) && (
                      <div className="ai-fill-summary-card">
                        <div className="ai-card-header">
                          <Sparkles size={13} aria-hidden="true" className="text-amber-600 shrink-0" />
                          <span>Chi tiết lựa chọn từ Ngân hàng câu hỏi</span>
                        </div>
                        <div className="ai-pill-row">
                          {Object.entries(msg.fillSummary.byLevel ?? {})
                            .filter(([, count]) => count > 0)
                            .map(([lvl, count]) => (
                              <span key={lvl} className={`ai-pill ${getLevelBadgeClass(lvl)}`}>
                                {lvl}: {count}
                              </span>
                            ))}
                          {Object.entries(msg.fillSummary.byCategory ?? {}).length > 1 &&
                            Object.entries(msg.fillSummary.byCategory ?? {}).map(([cat, count]) => (
                              <span key={cat} className="ai-pill bg-slate-100 text-slate-700 border-slate-200">
                                {cat}: {count}
                              </span>
                            ))}
                          {msg.fillSummary.withImageCount > 0 && (
                            <span className="ai-pill bg-sky-50 text-sky-700 border-sky-200 inline-flex items-center gap-1">
                              <ImageIcon size={11} aria-hidden="true" />
                              {msg.fillSummary.withImageCount} ảnh / {msg.fillSummary.withoutImageCount} chữ
                            </span>
                          )}
                          {msg.fillSummary.keywordMatchedCount > 0 && (
                            <span className="ai-pill bg-violet-50 text-violet-700 border-violet-200">
                              Khớp từ khóa: {msg.fillSummary.keywordMatchedCount}
                            </span>
                          )}
                          {msg.fillSummary.reusedFromPriorCount > 0 && (
                            <span className="ai-pill bg-amber-50 text-amber-800 border-amber-200">
                              Lấy lại từ kho: {msg.fillSummary.reusedFromPriorCount}
                            </span>
                          )}
                        </div>
                        {msg.fillSummary.shortfallReasons && msg.fillSummary.shortfallReasons.length > 0 && (
                          <ul className="ai-shortfall-list">
                            {msg.fillSummary.shortfallReasons.map((sr, idx) => (
                              <li key={`${sr.criterion}-${idx}`}>{sr.reason}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}

                  {msg.inventory && msg.inventory.categories && msg.inventory.categories.length > 0 && (
                    <div className="ai-inventory-card">
                      <div className="ai-card-header">
                        <Database size={13} aria-hidden="true" className="text-primary shrink-0" />
                        <span>
                          Tồn kho hợp lệ ({msg.inventory.totalValidQuestions} câu · {msg.inventory.totalWithImages} có ảnh)
                        </span>
                      </div>
                      <div className="space-y-1.5 mt-1.5">
                        {msg.inventory.categories.slice(0, 6).map((cat) => (
                          <div key={cat.category} className="ai-inventory-row">
                            <span className="font-bold text-slate-800 text-xs">{cat.category} ({cat.total})</span>
                            <div className="ai-pill-row">
                              <span className="ai-pill text-emerald-700 bg-emerald-50 border-emerald-200">
                                Sơ cấp: {cat.byLevel['Sơ cấp'] ?? 0}
                              </span>
                              <span className="ai-pill text-amber-800 bg-amber-50 border-amber-200">
                                Trung cấp: {cat.byLevel['Trung cấp'] ?? 0}
                              </span>
                              <span className="ai-pill text-rose-700 bg-rose-50 border-rose-200">
                                Cao cấp: {cat.byLevel['Cao cấp'] ?? 0}
                              </span>
                              <span className="ai-pill text-sky-700 bg-sky-50 border-sky-200 inline-flex items-center gap-1">
                                <ImageIcon size={10} aria-hidden="true" />
                                {cat.withImages} ảnh
                              </span>
                              {(cat.duplicateCount ?? 0) > 0 && (
                                <span
                                  className="ai-pill text-slate-600 bg-slate-100 border-slate-200"
                                  title="Số câu trùng nội dung trong Ngân hàng câu hỏi đã được tự động loại khỏi tồn kho chọn đề"
                                >
                                  Đã loại {cat.duplicateCount} trùng
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                        {msg.inventory.categories.length > 6 && (
                          <p className="text-[11px] text-slate-500">
                            ...và {msg.inventory.categories.length - 6} chủ đề khác. Bấm &quot;Xem tồn kho&quot; để xem toàn bộ.
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                    <div className="ai-action-chips">
                      {msg.suggestedActions.map((action, idx) => (
                        <button
                          key={`${action.actionType}-${idx}`}
                          type="button"
                          disabled={sending || visionParsing || uploadingFile || restoringDraft}
                          onClick={() => handleSuggestedAction(action, msg)}
                          className={`ai-action-chip ${action.variant === 'primary' ? 'primary' : 'secondary'}`}
                        >
                          {action.actionType === 'open_inventory' && <Database size={12} aria-hidden="true" />}
                          {action.actionType === 'sync_draft' && <RefreshCw size={12} aria-hidden="true" />}
                          {action.actionType === 'restore_latest_draft' && <HistoryIcon size={12} aria-hidden="true" />}
                          {action.actionType === 'start_new_draft' && <Plus size={12} aria-hidden="true" />}
                          {action.actionType === 'send_prompt' && <Sparkles size={12} aria-hidden="true" />}
                          <span>{action.label}</span>
                        </button>
                      ))}
                    </div>
                  )}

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
            {(sending || visionParsing) && (
              <div className="message-wrapper ai" role="status" aria-live="polite" aria-label="AI đang xử lý yêu cầu">
                <BotMascot state={visionParsing ? 'reading' : 'thinking'} size={44} withAura />
                <div className="bubble flex items-center gap-2.5">
                  <span className="text-xs font-semibold text-slate-600">
                    {visionParsing
                      ? 'AI đang đọc tài liệu bằng Vision...'
                      : 'AI đang chọn lọc câu hỏi & soạn bản thảo...'}
                  </span>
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
                    {attachedFile.imageUrls && attachedFile.imageUrls.length > 0 && ` · ${attachedFile.imageUrls.length} ảnh`}
                    {attachedFile.suggestedCategory && ` · Chủ đề: ${attachedFile.suggestedCategory}`})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachedFile(null);
                      setFileImportCategory('');
                      setFileImportLevel('');
                    }}
                    className="attached-file-remove"
                    aria-label="Gỡ tệp đính kèm"
                    title="Gỡ tệp đính kèm"
                  >
                    <X size={11} aria-hidden="true" />
                  </button>
                </div>

                {/* Chọn nhanh Danh mục & Độ khó mặc định trước khi trích xuất */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 px-1 pb-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Danh mục mặc định (tùy chọn)
                    </label>
                    <input
                      type="text"
                      list={categoryListId}
                      maxLength={50}
                      value={fileImportCategory}
                      onChange={e => setFileImportCategory(e.target.value)}
                      placeholder={
                        attachedFile.suggestedCategory
                          ? `Tự nhận diện: ${attachedFile.suggestedCategory}`
                          : 'Tự nhận diện (VD: C#, Toán...)'
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-surface-border bg-surface-bg text-xs text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Độ khó mặc định (tùy chọn)
                    </label>
                    <select
                      value={fileImportLevel}
                      onChange={e => setFileImportLevel(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-surface-border bg-surface-bg text-xs text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary"
                    >
                      <option value="">Tự nhận diện (mặc định Trung cấp)</option>
                      <option value="Sơ cấp">Sơ cấp</option>
                      <option value="Trung cấp">Trung cấp</option>
                      <option value="Cao cấp">Cao cấp</option>
                    </select>
                  </div>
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

                {/* Simple hint row + Smart Vision OCR button */}
                <div className="file-guide-banner flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                  <div className="flex items-start gap-2.5">
                    <div className="file-guide-icon" aria-hidden="true">
                      <Lightbulb size={15} />
                    </div>
                    <div className="file-guide-content">
                      <p className="file-guide-title">
                        {attachedFile.isLikelyScanned
                          ? 'File có ít văn bản (PDF scan / ảnh). Nên dùng Vision AI để trích xuất trực tiếp.'
                          : 'File chưa có đáp án / level? Ghi thêm vào ô bên dưới rồi gửi, hoặc trích xuất trực tiếp bằng Vision AI.'}
                      </p>
                      <p className="file-guide-desc">
                        Ví dụ: <code>Đáp án: 1-A, 2-C, 3-B, 4-D. Level: Trung cấp. Hãy tạo đề từ file này.</code>
                      </p>
                    </div>
                  </div>
                  {attachedFile.file && (
                    <button
                      type="button"
                      onClick={handleExtractWithVision}
                      disabled={visionParsing || sending}
                      className="shrink-0 px-3 py-2 rounded-xl bg-primary text-white hover:bg-primary-dark text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      <Sparkles size={14} aria-hidden="true" />
                      {visionParsing ? 'Đang trích xuất Vision...' : 'Trích xuất bằng Vision AI'}
                    </button>
                  )}
                </div>
              </>
            )}

            {/* Bộ chọn nhanh phân bổ độ khó (Sơ cấp / Trung cấp / Cao cấp) */}
            {showLevelBuilder && (
              <div className="mb-2.5 p-3 rounded-xl border border-primary/25 bg-primary-light/30 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-primary-dark uppercase tracking-wider">
                    Tạo đề theo phân bổ độ khó ({MIN_QUESTION_COUNT}–{MAX_QUESTION_COUNT} câu)
                  </span>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${levelMixTotal >= MIN_QUESTION_COUNT && levelMixTotal <= MAX_QUESTION_COUNT
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-red-100 text-red-700'
                    }`}>
                    Tổng: {levelMixTotal} câu
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Chủ đề</label>
                    <input
                      type="text"
                      list={categoryListId}
                      value={levelMix.category}
                      onChange={e => setLevelMix(prev => ({ ...prev, category: e.target.value }))}
                      placeholder="VD: C#, SQL, Python..."
                      className="w-full px-2.5 py-1.5 rounded-lg border border-surface-border bg-surface-card text-xs text-slate-900 focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-emerald-700 mb-1">Sơ cấp</label>
                    <input
                      type="number"
                      min={0}
                      max={MAX_QUESTION_COUNT}
                      value={levelMix.easy}
                      onChange={e => setLevelMix(prev => ({ ...prev, easy: Math.max(0, Number(e.target.value) || 0) }))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-surface-border bg-surface-card text-xs text-slate-900 focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-amber-700 mb-1">Trung cấp</label>
                    <input
                      type="number"
                      min={0}
                      max={MAX_QUESTION_COUNT}
                      value={levelMix.medium}
                      onChange={e => setLevelMix(prev => ({ ...prev, medium: Math.max(0, Number(e.target.value) || 0) }))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-surface-border bg-surface-card text-xs text-slate-900 focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-rose-700 mb-1">Cao cấp</label>
                    <input
                      type="number"
                      min={0}
                      max={MAX_QUESTION_COUNT}
                      value={levelMix.hard}
                      onChange={e => setLevelMix(prev => ({ ...prev, hard: Math.max(0, Number(e.target.value) || 0) }))}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-surface-border bg-surface-card text-xs text-slate-900 focus:outline-none focus:border-primary"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={levelMix.preferImage}
                      onChange={e => setLevelMix(prev => ({ ...prev, preferImage: e.target.checked }))}
                      className="w-3.5 h-3.5 rounded border-slate-300 text-primary focus:ring-primary/40"
                    />
                    <ImageIcon size={13} aria-hidden="true" className="text-sky-600" />
                    <span>Ưu tiên câu có hình ảnh</span>
                  </label>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowLevelBuilder(false)}
                      className="px-3 py-1.5 rounded-lg border border-surface-border bg-surface-card text-xs font-semibold text-slate-600 hover:bg-surface-muted"
                    >
                      Đóng
                    </button>
                    <button
                      type="button"
                      onClick={handleSendLevelMix}
                      disabled={sending || visionParsing || levelMixTotal < MIN_QUESTION_COUNT || levelMixTotal > MAX_QUESTION_COUNT}
                      className="px-3.5 py-1.5 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary-dark disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Tạo đề theo phân bổ
                    </button>
                  </div>
                </div>
              </div>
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
                className={`upload-button-chat ${attachedFile ? 'has-file' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingFile || sending || visionParsing}
                aria-label="Đính kèm tệp PDF hoặc Word"
                title="Đính kèm tệp (.pdf, .docx) để tạo đề bằng AI"
              >
                {uploadingFile ? (
                  <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Paperclip size={16} aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                className={`upload-button-chat ${showLevelBuilder ? 'has-file' : ''}`}
                onClick={() => setShowLevelBuilder(prev => !prev)}
                disabled={sending || visionParsing}
                aria-label="Chọn nhanh số câu Sơ cấp, Trung cấp, Cao cấp"
                title="Phân bổ số câu Sơ cấp / Trung cấp / Cao cấp"
              >
                <SlidersHorizontal size={16} aria-hidden="true" />
              </button>
              <label htmlFor={chatInputId} className="sr-only">
                Nhập tin nhắn cho trợ lý AI
              </label>
              <textarea
                id={chatInputId}
                value={input}
                onChange={e => setInput(e.target.value)}
                onCompositionEnd={enterSubmitHandlers.onCompositionEnd}
                onKeyDown={enterSubmitHandlers.onKeyDown}
                onBlur={enterSubmitHandlers.onBlur}
                placeholder={attachedFile
                  ? 'Ghi thêm đáp án, level, hoặc yêu cầu... (Shift+Enter xuống dòng)'
                  : 'Gửi tin nhắn cho trợ lý AI... (Shift+Enter xuống dòng)'}
                rows={Math.min(5, Math.max(1, input.split('\n').length))}
                className="chat-textarea"
              />
              <button
                type="button"
                className="send-button-chat"
                onClick={() => handleSend()}
                disabled={sending || visionParsing || uploadingFile || (!input.trim() && !attachedFile)}
                aria-label="Gửi tin nhắn"
                title="Gửi tin nhắn"
              >
                <Send size={17} aria-hidden="true" />
              </button>
            </div>
            <div className="text-center mt-2.5">
              <span className="text-[11px] text-slate-500 font-medium">
                Hỗ trợ đính kèm tệp <strong>.PDF / .DOCX</strong>&nbsp;&nbsp;|&nbsp;&nbsp;Tự động đồng bộ vào Ngân hàng câu hỏi&nbsp;&nbsp;|&nbsp;&nbsp;<strong>Shift+Enter</strong> để xuống dòng.
              </span>
            </div>
          </div>
        </div>

        {/* Draft Section */}
        <div className={`draft-section ${highlightDraft ? 'highlight-ring' : ''}`}>
          <div ref={draftRef} />
          <div className="draft-header-custom flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="truncate">Bản thảo đề thi</h3>
                {draftExam && (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${draftExam.status === 'Published'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-primary-light text-primary-dark'
                      }`}
                  >
                    {draftExam.status === 'Published' ? 'ĐÃ ĐĂNG' : 'NHÁP'}
                  </span>
                )}
                {draftExam?.status === 'Published' && draftExam.accessMode && (
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${draftExam.accessMode === 'Assigned'
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                      : 'bg-blue-50 text-blue-700 border-blue-200'
                      }`}
                  >
                    {draftExam.accessMode === 'Assigned' ? (
                      <Lock size={10} aria-hidden="true" />
                    ) : (
                      <Globe size={10} aria-hidden="true" />
                    )}
                    <span>{draftExam.accessMode === 'Assigned' ? 'Chỉ định' : 'Công khai'}</span>
                  </span>
                )}
                {draftNavStats.total > 0 && (
                  <span className="text-[11px] font-bold text-slate-500 tabular-nums shrink-0">
                    {draftNavStats.total} câu
                  </span>
                )}
                {(draftExam?.imageQuestionCount ?? draftNavStats.withImage) > 0 && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 shrink-0 tabular-nums">
                    <ImageIcon size={10} aria-hidden="true" />
                    {draftExam?.imageQuestionCount ?? draftNavStats.withImage} câu có ảnh
                  </span>
                )}
              </div>
              {draftExam && (
                <p
                  title={draftExam.title}
                  className="text-[11px] text-slate-500 font-semibold truncate mt-0.5"
                >
                  {draftExam.title}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setDraftExpanded((prev) => !prev)}
                aria-label={draftExpanded ? 'Thu nhỏ vùng bản thảo' : 'Mở rộng vùng bản thảo'}
                title={draftExpanded ? 'Trở về tỉ lệ cân đối' : 'Mở rộng vùng bản thảo để dễ rà soát'}
                className="hidden lg:inline-flex items-center gap-1.5 h-9 px-2.5 text-xs font-semibold text-slate-600 hover:text-primary bg-surface-card rounded-xl border border-surface-border shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                {draftExpanded ? (
                  <>
                    <Minimize2 size={14} aria-hidden="true" />
                    <span>Thu nhỏ</span>
                  </>
                ) : (
                  <>
                    <Maximize2 size={14} aria-hidden="true" />
                    <span>Mở rộng</span>
                  </>
                )}
              </button>
              <button
                ref={draftSettingsBtnRef}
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
          </div>

          {isChoreographing && stageMessage && (
            <div className="qc-ai-stage-banner" role="status" aria-live="polite">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles size={15} className="text-primary shrink-0 animate-pulse" aria-hidden="true" />
                <span className="font-semibold truncate">{stageMessage}</span>
              </div>
              <button
                type="button"
                onClick={skipChoreography}
                className="qc-ai-stage-skip"
              >
                Bỏ qua hiệu ứng
              </button>
            </div>
          )}

          {/* Truncation warning banner when AI hit output length limit */}
          {draftExam?.isTruncated && (
            <div
              role="status"
              className="mx-3 mt-2.5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
            >
              <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
              <span>
                {draftExam.truncationWarning ||
                  'Bản thảo này được trích xuất khi AI chạm giới hạn độ dài đầu ra; hãy kiểm tra kỹ các câu cuối trước khi lưu hoặc xuất bản.'}
              </span>
            </div>
          )}

          {/* Sticky Draft Navigation Toolbar (shown when draft has questions) */}
          {draftExam && draftNavStats.total > 0 && (
            <div className="draft-toolbar space-y-2.5">
              {/* Row 1: Search + Jump Grid + View Mode */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[150px]">
                  <label htmlFor={draftSearchId} className="sr-only">
                    Tìm câu hỏi trong bản thảo
                  </label>
                  <SearchMagnifierIcon
                    size={16}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    id={draftSearchId}
                    type="text"
                    value={draftSearch}
                    onChange={(e) => {
                      setDraftSearch(e.target.value);
                      setDraftPage(1);
                    }}
                    placeholder="Tìm #số câu, nội dung..."
                    className="w-full pl-9 pr-7 py-1.5 rounded-xl border border-surface-border bg-surface-bg text-xs text-slate-900 placeholder:text-slate-400 focus:bg-surface-card focus:outline-none focus:border-primary"
                  />
                  {draftSearch.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftSearch('');
                        setDraftPage(1);
                      }}
                      aria-label="Xóa từ khóa tìm câu hỏi"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
                    >
                      <X size={12} aria-hidden="true" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  aria-expanded={showJumpGrid}
                  onClick={() => setShowJumpGrid((v) => !v)}
                  title="Mở mục lục nhảy nhanh tới bất kỳ câu số nào"
                  className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl border text-xs font-bold transition-colors shrink-0 ${showJumpGrid
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface-bg text-slate-700 border-surface-border hover:bg-slate-100'
                    }`}
                >
                  <Grid2X2 size={13} aria-hidden="true" />
                  <span>Mục lục</span>
                </button>

                <GliderTabs<'detailed' | 'compact'>
                  ariaLabel="Chế độ xem bản thảo"
                  size="sm"
                  className="!pb-0.5 shrink-0"
                  value={draftViewMode}
                  onChange={(next) => setDraftViewMode(next)}
                  items={[
                    {
                      id: 'detailed',
                      label: 'Chi tiết',
                      icon: <LayoutList size={13} />,
                      tone: 'primary',
                    },
                    {
                      id: 'compact',
                      label: 'Thu gọn',
                      icon: <List size={13} />,
                      tone: 'primary',
                    },
                  ]}
                />
              </div>

              {/* Row 2: Level & Quality Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'All', label: 'Tất cả', count: draftNavStats.total },
                    ...(draftNavStats.easy > 0
                      ? [{ id: 'Sơ cấp' as const, label: 'Sơ cấp', count: draftNavStats.easy }]
                      : []),
                    ...(draftNavStats.medium > 0
                      ? [{ id: 'Trung cấp' as const, label: 'Trung cấp', count: draftNavStats.medium }]
                      : []),
                    ...(draftNavStats.hard > 0
                      ? [{ id: 'Cao cấp' as const, label: 'Cao cấp', count: draftNavStats.hard }]
                      : []),
                  ] as const
                ).map((lvl) => {
                  const active = draftLevelFilter === lvl.id && draftTagFilter === 'all';
                  return (
                    <button
                      key={lvl.id}
                      type="button"
                      aria-pressed={draftLevelFilter === lvl.id}
                      onClick={() => {
                        setDraftLevelFilter(lvl.id);
                        if (lvl.id === 'All') setDraftTagFilter('all');
                        setDraftPage(1);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-colors ${active || (lvl.id !== 'All' && draftLevelFilter === lvl.id)
                        ? 'bg-primary text-white border-primary'
                        : 'bg-surface-bg text-slate-700 border-surface-border hover:bg-slate-100'
                        }`}
                    >
                      <span>{lvl.label}</span>
                      <span className="opacity-80 tabular-nums">{lvl.count}</span>
                    </button>
                  );
                })}

                {draftNavStats.newFromFile > 0 && (
                  <button
                    type="button"
                    aria-pressed={draftTagFilter === 'new'}
                    onClick={() => {
                      setDraftTagFilter((v) => (v === 'new' ? 'all' : 'new'));
                      setDraftPage(1);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-colors ${draftTagFilter === 'new'
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100'
                      }`}
                  >
                    <span>Mới từ tệp</span>
                    <span className="tabular-nums">{draftNavStats.newFromFile}</span>
                  </button>
                )}

                {draftNavStats.withImage > 0 && (
                  <button
                    type="button"
                    aria-pressed={draftTagFilter === 'image'}
                    onClick={() => {
                      setDraftTagFilter((v) => (v === 'image' ? 'all' : 'image'));
                      setDraftPage(1);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-colors ${draftTagFilter === 'image'
                      ? 'bg-teal-600 text-white border-teal-600'
                      : 'bg-teal-50 text-teal-700 border-teal-200 hover:bg-teal-100'
                      }`}
                  >
                    <ImageIcon size={10} aria-hidden="true" />
                    <span>Có ảnh</span>
                    <span className="tabular-nums">{draftNavStats.withImage}</span>
                  </button>
                )}

                {draftNavStats.issues > 0 && (
                  <button
                    type="button"
                    aria-pressed={draftTagFilter === 'issue'}
                    onClick={() => {
                      setDraftTagFilter((v) => (v === 'issue' ? 'all' : 'issue'));
                      setDraftPage(1);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border transition-colors ${draftTagFilter === 'issue'
                      ? 'bg-red-600 text-white border-red-600'
                      : 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                      }`}
                  >
                    <AlertCircle size={10} aria-hidden="true" />
                    <span>Cần kiểm tra</span>
                    <span className="tabular-nums">{draftNavStats.issues}</span>
                  </button>
                )}

                {hasDraftFilters && (
                  <button
                    type="button"
                    onClick={resetDraftFilters}
                    className="text-[11px] font-bold text-primary hover:underline px-1"
                  >
                    Xóa lọc
                  </button>
                )}
              </div>

              {/* Collapsible Jump-to-Question Number Grid */}
              {showJumpGrid && (
                <div className="rounded-xl border border-surface-border bg-surface-bg p-2.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-600 mb-2">
                    <span className="font-bold">
                      Nhảy nhanh tới câu hỏi (1–{draftNavStats.total})
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Bấm số câu để chuyển trang &amp; cuộn tới ngay
                    </span>
                  </div>
                  <div className="max-h-36 overflow-y-auto grid grid-cols-8 sm:grid-cols-10 gap-1.5 pr-1">
                    {draftQuestionEntries.map(({ originalIndex, hasIssue, question }) => {
                      const isFocused = focusedDraftIndex === originalIndex;
                      const isInCurrentPage = paginatedDraftEntries.some(
                        (e) => e.originalIndex === originalIndex
                      );
                      return (
                        <button
                          key={originalIndex}
                          type="button"
                          onClick={() => handleJumpToQuestion(originalIndex)}
                          title={`Câu ${originalIndex + 1}${hasIssue ? ' (Cần kiểm tra)' : ''}`}
                          className={`relative h-7 rounded-lg text-[11px] font-bold tabular-nums border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${isFocused
                            ? 'bg-primary text-white border-primary shadow-sm'
                            : hasIssue
                              ? 'bg-red-50 text-red-700 border-red-300 hover:bg-red-100'
                              : isInCurrentPage
                                ? 'bg-primary-light/80 text-primary-dark border-primary/30 hover:bg-primary hover:text-white'
                                : 'bg-surface-card text-slate-700 border-surface-border hover:border-primary/50 hover:text-primary'
                            }`}
                        >
                          {originalIndex + 1}
                          {question.bankStatus === 'new' && !isFocused && (
                            <span
                              aria-hidden="true"
                              className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-sky-500"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div ref={draftScrollRef} className="draft-scroll-area">
            {!draftExam ? (
              <div className="flex flex-col items-center justify-center h-full text-center py-12 px-2">
                <div className="w-16 h-16 rounded-2xl bg-surface-bg flex items-center justify-center text-slate-400 mb-4 border border-dashed border-surface-border">
                  <Bot size={34} aria-hidden="true" />
                </div>
                <p className="text-sm text-slate-600 font-medium">
                  Yêu cầu AI tạo đề thi.<br />Bản thảo sẽ xuất hiện tại đây.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {[
                    'Tạo đề ASP.NET CORE 10 câu',
                    'Tạo đề C# gồm 4 câu sơ cấp, 4 câu trung cấp, 2 câu cao cấp',
                    'Tạo đề SQL 15 câu trung cấp',
                  ].map(hint => (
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
              <div className="space-y-3">
                {/* Compact Metadata & Status Summary */}
                {(() => {
                  const qCount = draftExam.questions?.length ?? 0;
                  const levelCounts =
                    draftExam.levelDistribution ||
                    computeLevelCounts(draftExam.questions, draftExam.level || 'Trung cấp');
                  const countValid = qCount >= MIN_QUESTION_COUNT && qCount <= MAX_QUESTION_COUNT;

                  return (
                    <>
                      {draftExam.progress >= 100 && !countValid && (
                        <div className="px-3 py-2 rounded-xl bg-red-50 text-red-700 text-xs font-semibold border border-red-200 flex items-start gap-2">
                          <AlertCircle size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
                          <span>
                            {qCount < MIN_QUESTION_COUNT
                              ? `Bản thảo hiện có ${qCount}/${MIN_QUESTION_COUNT} câu tối thiểu. Hãy chat: "Thêm ${MIN_QUESTION_COUNT - qCount} câu nữa" trước khi lưu hoặc xuất bản.`
                              : `Bản thảo đang có ${qCount}/${MAX_QUESTION_COUNT} câu tối đa. Vui lòng yêu cầu AI rút gọn về tối đa ${MAX_QUESTION_COUNT} câu.`}
                          </span>
                        </div>
                      )}

                      {draftExam.importSummary && (
                        <div className="px-3 py-2 rounded-xl bg-sky-50 text-sky-900 text-xs font-medium border border-sky-200">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <span>
                              Trích xuất từ tệp: <strong>{draftExam.importSummary.validCount}</strong> câu hợp lệ
                            </span>
                            {draftExam.importSummary.newForBankCount > 0 && (
                              <span className="text-sky-700 font-semibold">
                                · {draftExam.importSummary.newForBankCount} câu mới
                              </span>
                            )}
                            {draftExam.importSummary.existingInBankCount > 0 && (
                              <span className="text-emerald-700 font-semibold">
                                · {draftExam.importSummary.existingInBankCount} có trong kho
                              </span>
                            )}
                            {draftExam.importSummary.duplicateSkippedCount +
                              draftExam.importSummary.invalidSkippedCount >
                              0 && (
                                <span className="text-amber-700 font-semibold">
                                  · Bỏ qua{' '}
                                  {draftExam.importSummary.duplicateSkippedCount +
                                    draftExam.importSummary.invalidSkippedCount}{' '}
                                  trùng/lỗi
                                </span>
                              )}
                          </div>
                        </div>
                      )}

                      <div ref={draftMetaCardRef} className={`draft-card ${highlightDraft ? 'active' : ''}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div ref={draftMetaPillsRef} className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[11px] font-bold text-primary-dark bg-primary-light px-2 py-0.5 rounded-full">
                                {draftExam.category || 'Chung'}
                              </span>
                              {draftExam.level && (
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getLevelBadgeClass(
                                    draftExam.level
                                  )}`}
                                >
                                  {draftExam.level}
                                </span>
                              )}
                              <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                                {draftExam.timeLimit || 30} phút · {FIXED_TOTAL_SCORE} điểm
                              </span>
                            </div>
                            <h4 ref={draftTitleRef} className="font-bold text-slate-900 text-sm mt-1.5 leading-snug">
                              {typingTitle !== null ? (
                                <>
                                  {typingTitle}
                                  <span className="qc-ai-typing-caret" aria-hidden="true" />
                                </>
                              ) : (
                                draftExam.title
                              )}
                            </h4>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowMetaDetails((v) => !v)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-primary shrink-0 px-1.5 py-1 rounded-lg"
                          >
                            <span>{showMetaDetails ? 'Ẩn' : 'Chi tiết'}</span>
                            {showMetaDetails ? (
                              <ChevronUp size={13} aria-hidden="true" />
                            ) : (
                              <ChevronDown size={13} aria-hidden="true" />
                            )}
                          </button>
                        </div>

                        {showMetaDetails && (
                          <div className="mt-2.5 pt-2.5 border-t border-surface-border space-y-2 text-xs text-slate-600">
                            {draftExam.description && (
                              <p className="leading-relaxed">{draftExam.description}</p>
                            )}
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <span>
                                Phân bổ:{' '}
                                <strong>
                                  {[
                                    levelCounts['Sơ cấp'] ? `${levelCounts['Sơ cấp']} Sơ cấp` : null,
                                    levelCounts['Trung cấp']
                                      ? `${levelCounts['Trung cấp']} Trung cấp`
                                      : null,
                                    levelCounts['Cao cấp'] ? `${levelCounts['Cao cấp']} Cao cấp` : null,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ') || 'Chưa phân loại'}
                                </strong>
                              </span>
                              <span className="text-slate-400">#{draftExam.examId}</span>
                            </div>
                            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                              Quy chuẩn: {FIXED_TOTAL_SCORE} điểm, {MIN_TIME_LIMIT}–{MAX_TIME_LIMIT} phút, {MIN_QUESTION_COUNT}–{MAX_QUESTION_COUNT} câu hỏi.
                            </p>
                          </div>
                        )}

                        {draftExam.progress < 100 && (
                          <div className="mt-3 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 uppercase">
                              <span>Tiến trình tạo câu hỏi</span>
                              <span>{draftExam.progress}%</span>
                            </div>
                            <div className="progress-bar-container !mt-1">
                              <div
                                className="progress-bar-fill"
                                style={{ width: `${draftExam.progress}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </>
                  );
                })()}

                {/* Filtered Question List Header */}
                {draftNavStats.total > 0 && (
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider tabular-nums">
                      {hasDraftFilters
                        ? `Khớp ${filteredDraftEntries.length} / ${draftNavStats.total} câu`
                        : `Câu ${draftRangeStart}–${draftRangeEnd} / ${draftNavStats.total}`}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <label htmlFor={draftPageSizeId} className="text-[11px] text-slate-500">
                        Hiển thị:
                      </label>
                      <select
                        id={draftPageSizeId}
                        value={draftPageSize}
                        onChange={(e) => {
                          setDraftPageSize(Number(e.target.value));
                          setDraftPage(1);
                        }}
                        className="px-2 py-0.5 rounded-lg border border-surface-border bg-surface-bg text-[11px] font-bold text-slate-700 cursor-pointer focus:outline-none focus:border-primary"
                      >
                        <option value={10}>10 câu/trang</option>
                        <option value={20}>20 câu/trang</option>
                        <option value={50}>50 câu/trang</option>
                      </select>
                    </div>
                  </div>
                )}

                {/* Paginated Questions */}
                {draftNavStats.total > 0 && filteredDraftEntries.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-surface-border bg-surface-bg/70 py-10 px-4 text-center">
                    <p className="text-xs font-semibold text-slate-700">
                      Không có câu hỏi nào khớp bộ lọc hiện tại.
                    </p>
                    <button
                      type="button"
                      onClick={resetDraftFilters}
                      className="mt-2.5 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-surface-card border border-surface-border text-xs font-bold text-primary hover:bg-primary-light/40"
                    >
                      <X size={12} aria-hidden="true" />
                      Đặt lại bộ lọc
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {paginatedDraftEntries.map(
                      ({ question: q, originalIndex, resolvedLevel, hasIssue }) => {
                        const correctIdx = resolveCorrectOptionIndex(q);
                        const validOptions = (q.options ?? []).filter(Boolean);
                        const isPaintingThisCard = paintingCard?.questionIndex === originalIndex;
                        const isCompactCollapsed =
                          !isPaintingThisCard &&
                          draftViewMode === 'compact' &&
                          !expandedDraftIndices[originalIndex];
                        const isFocused = focusedDraftIndex === originalIndex;
                        const answerLabel =
                          correctIdx >= 0
                            ? String.fromCharCode(65 + correctIdx)
                            : (q.answer || '').toString().trim();

                        const isCardTextPending =
                          isPaintingThisCard && paintingCard.phase === 'card';
                        const isCardTextPainting =
                          isPaintingThisCard && paintingCard.phase === 'text';

                        return (
                          <div
                            key={originalIndex}
                            ref={(el) => {
                              draftCardRefs.current[originalIndex] = el;
                            }}
                            className={`draft-card ${isFocused ? 'draft-card-jump-focus' : ''} ${
                              isPaintingThisCard ? 'qc-ai-card-painting qc-ai-card-sketch-in' : ''
                            } ${hasIssue ? 'border-red-200 bg-red-50/20' : ''
                              } ${isCompactCollapsed ? '!p-3' : ''}`}
                          >
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="question-tag">Câu {originalIndex + 1}</span>
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getLevelBadgeClass(
                                    resolvedLevel
                                  )}`}
                                >
                                  {resolvedLevel}
                                </span>
                                {q.bankStatus === 'new' && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-sky-50 text-sky-700 border-sky-200">
                                    Mới từ tệp
                                  </span>
                                )}
                                {q.bankStatus === 'existing' && q.id && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-emerald-50 text-emerald-700 border-emerald-200">
                                    Kho #{q.id}
                                  </span>
                                )}
                                {q.imageUrl && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-teal-50 text-teal-700 border-teal-200 inline-flex items-center gap-1">
                                    <ImageIcon size={10} aria-hidden="true" /> Ảnh
                                  </span>
                                )}
                                {hasIssue && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-red-50 text-red-700 border-red-200 inline-flex items-center gap-1">
                                    <AlertCircle size={10} aria-hidden="true" /> Thiếu dữ liệu
                                  </span>
                                )}
                              </div>
                              {draftViewMode === 'compact' && (
                                <button
                                  type="button"
                                  onClick={() => toggleExpandDraftQuestion(originalIndex)}
                                  className="inline-flex items-center gap-0.5 text-[11px] font-bold text-primary hover:underline shrink-0"
                                >
                                  <span>{isCompactCollapsed ? 'Chi tiết' : 'Thu gọn'}</span>
                                  {isCompactCollapsed ? (
                                    <ChevronDown size={13} aria-hidden="true" />
                                  ) : (
                                    <ChevronUp size={13} aria-hidden="true" />
                                  )}
                                </button>
                              )}
                            </div>

                            <div
                              ref={(el) => {
                                draftQuestionTextRefs.current[originalIndex] = el;
                              }}
                              className={`text-sm font-bold text-slate-900 leading-relaxed break-words qc-ai-paint-reveal ${
                                isCardTextPainting ? 'is-painting' : ''
                              } ${isCardTextPending ? 'opacity-15' : ''} ${isCompactCollapsed ? 'line-clamp-2 text-[13px]' : 'mb-2.5'
                                }`}
                            >
                              <QuestionContentRenderer
                                content={q.text}
                                variant={isCompactCollapsed ? 'inline' : 'block'}
                              />
                            </div>

                            {isCompactCollapsed ? (
                              <div className="mt-1.5 flex items-center gap-2 text-[11px]">
                                {answerLabel ? (
                                  <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                                    <Check size={12} aria-hidden="true" />
                                    Đáp án: {answerLabel}
                                  </span>
                                ) : (
                                  <span className="font-semibold text-red-600">Chưa có đáp án</span>
                                )}
                                <span className="text-slate-400">·</span>
                                <span className="text-slate-500">{validOptions.length} lựa chọn</span>
                              </div>
                            ) : (
                              <>
                                {q.imageUrl && (
                                  <div className="mb-2.5">
                                    <img
                                      src={getImageUrl(q.imageUrl)!}
                                      alt={`Ảnh câu hỏi ${originalIndex + 1}`}
                                      className="w-full max-h-52 object-contain rounded-xl border border-surface-border bg-surface-bg"
                                      onError={(e) => {
                                        (e.target as HTMLImageElement).style.display = 'none';
                                      }}
                                    />
                                  </div>
                                )}

                                {validOptions.length > 0 && (
                                  <div className="space-y-1.5">
                                    {validOptions.map((opt, oIdx) => {
                                      const isCorrect = correctIdx === oIdx;
                                      const letter = String.fromCharCode(65 + oIdx);
                                      const isOptionPending =
                                        isPaintingThisCard &&
                                        (paintingCard.phase === 'card' ||
                                          paintingCard.phase === 'text' ||
                                          (paintingCard.phase === 'options' && oIdx > paintingCard.activeOptionIndex));
                                      const isOptionPainting =
                                        isPaintingThisCard &&
                                        paintingCard.phase === 'options' &&
                                        paintingCard.activeOptionIndex === oIdx;
                                      const showCorrectStyling =
                                        isCorrect && (!isPaintingThisCard || paintingCard.answerMarked);
                                      const isAnswerJustStamped =
                                        isCorrect && isPaintingThisCard && paintingCard.answerMarked;

                                      return (
                                        <div
                                          key={oIdx}
                                          ref={(el) => {
                                            draftOptionRefs.current[`${originalIndex}-${oIdx}`] = el;
                                          }}
                                          className={`flex items-start gap-2.5 px-2.5 py-2 rounded-xl border text-xs qc-ai-paint-reveal ${
                                            isOptionPainting ? 'is-painting qc-ai-option-active' : ''
                                          } ${isOptionPending ? 'qc-ai-option-pending' : ''} ${
                                            isAnswerJustStamped ? 'qc-ai-answer-stamp' : ''
                                          } ${showCorrectStyling
                                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900 font-semibold'
                                            : 'bg-surface-bg border-surface-border text-slate-700'
                                            }`}
                                        >
                                          <span
                                            className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5 transition-colors ${showCorrectStyling
                                              ? 'bg-primary text-white'
                                              : 'bg-surface-card border border-surface-border text-slate-600'
                                              }`}
                                          >
                                            {letter}
                                          </span>
                                          <span className="flex-1 min-w-0 leading-relaxed break-words">
                                            <QuestionContentRenderer content={opt} variant="inline" />
                                          </span>
                                          {showCorrectStyling && (
                                            <Check
                                              size={13}
                                              className="text-emerald-600 shrink-0 mt-0.5"
                                              aria-hidden="true"
                                            />
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                {/* Chỉ hiện dòng Đáp án riêng nếu đáp án không khớp trực tiếp vào A-D */}
                                {q.answer && correctIdx < 0 && (
                                  <div className="mt-2.5 px-3 py-2 bg-primary-light/60 rounded-xl border border-primary/25 text-xs text-primary-dark font-bold">
                                    Đáp án: {q.answer}
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        );
                      }
                    )}
                  </div>
                )}

                {/* Draft Pagination Controls */}
                {draftTotalPages > 1 && (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-surface-border">
                    <button
                      type="button"
                      disabled={safeDraftPage <= 1}
                      onClick={() => changeDraftPage(safeDraftPage - 1)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-surface-border bg-surface-card text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <ChevronLeft size={14} aria-hidden="true" />
                      <span>Trước</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-700 tabular-nums">
                        Trang {safeDraftPage} / {draftTotalPages}
                      </span>
                      <button
                        type="button"
                        onClick={scrollDraftToTop}
                        title="Cuộn lên đầu trang"
                        aria-label="Cuộn lên đầu danh sách bản thảo"
                        className="w-7 h-7 rounded-lg border border-surface-border bg-surface-bg flex items-center justify-center text-slate-500 hover:text-primary"
                      >
                        <ArrowUp size={13} aria-hidden="true" />
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={safeDraftPage >= draftTotalPages}
                      onClick={() => changeDraftPage(safeDraftPage + 1)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-surface-border bg-surface-card text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <span>Sau</span>
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                )}

                {draftExam.progress < 100 && (
                  <div className="flex items-center justify-center py-4 gap-2 text-slate-500">
                    <div
                      aria-hidden="true"
                      className="w-3.5 h-3.5 border-2 border-slate-200 border-t-primary rounded-full animate-spin"
                    />
                    <span className="text-xs font-bold uppercase tracking-wider">
                      AI đang làm việc...
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Sticky Draft Action Footer */}
          {draftExam && (() => {
            const qCount = draftExam.questions?.length ?? 0;
            const timeVal = Number(draftExam.timeLimit) || 30;
            const countValid = qCount >= MIN_QUESTION_COUNT && qCount <= MAX_QUESTION_COUNT;
            const timeValid = timeVal >= MIN_TIME_LIMIT && timeVal <= MAX_TIME_LIMIT;
            const readyToSave = draftExam.progress >= 100 && countValid && timeValid && !publishing;
            const isPublished = draftExam.status === 'Published';

            return (
              <div className="draft-action-footer">
                <div className="flex items-center justify-between gap-2 text-[11px] mb-2.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`font-bold px-2 py-0.5 rounded-md ${countValid ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                      }`}>
                      {qCount}/{MIN_QUESTION_COUNT}–{MAX_QUESTION_COUNT} câu
                    </span>
                    <span className={`font-semibold px-2 py-0.5 rounded-md ${timeValid ? 'bg-slate-100 text-slate-600' : 'bg-red-50 text-red-700'
                      }`}>
                      {timeVal} phút
                    </span>
                    <span className="font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                      {FIXED_TOTAL_SCORE} điểm
                    </span>
                  </div>
                  <span className="text-slate-500 font-semibold shrink-0">
                    {isPublished ? `Đã đăng #${dbExamId}` : dbExamId ? `Nháp DB #${dbExamId}` : 'Chưa lưu DB'}
                  </span>
                </div>

                {isPublished ? (
                  <div className={`grid grid-cols-1 ${dbExamId ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-2`}>
                    {dbExamId && (
                      <button
                        type="button"
                        onClick={handleOpenAssignModal}
                        className={`h-10 px-3 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${draftExam.accessMode !== 'Public'
                          ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm'
                          : 'border border-indigo-200 bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white'
                          }`}
                      >
                        <CalendarClock size={14} aria-hidden="true" />
                        <span>Giao đề</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleOpenInExamManager}
                      className="h-10 px-3.5 rounded-xl border border-surface-border bg-surface-bg hover:bg-surface-muted text-slate-700 text-xs font-bold transition-colors flex items-center justify-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      <ExternalLink size={14} aria-hidden="true" />
                      <span>Xem trong QL Đề</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleStartNewDraft}
                      className="h-10 px-3.5 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      <Plus size={14} aria-hidden="true" />
                      <span>Soạn đề mới</span>
                    </button>
                  </div>
                ) : (
                  <div className={`grid grid-cols-1 ${dbExamId ? 'sm:grid-cols-[auto_1fr_1.35fr]' : 'sm:grid-cols-[1fr_1.35fr]'} gap-2`}>
                    {dbExamId && (
                      <button
                        type="button"
                        onClick={handleOpenInExamManager}
                        disabled={draftExam.progress < 100 || publishing}
                        title="Mở trong Quản lý Đề thi để sắp xếp hoặc thêm câu từ ngân hàng"
                        className="h-10 px-3 rounded-xl border border-surface-border bg-surface-bg hover:bg-surface-muted text-slate-700 text-xs font-bold transition-colors flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        <ExternalLink size={14} aria-hidden="true" />
                        <span>Chi tiết</span>
                      </button>
                    )}

                    <button
                      ref={draftSaveBtnRef}
                      type="button"
                      onClick={handleSaveDraft}
                      disabled={!readyToSave}
                      className="h-10 px-3 rounded-xl border border-primary/30 bg-primary-light/40 hover:bg-primary-light text-primary-dark text-xs font-bold transition-colors flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      {savingAction === 'draft' ? (
                        <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <Save size={14} aria-hidden="true" />
                      )}
                      <span>
                        {savingAction === 'draft'
                          ? 'Đang lưu...'
                          : dbExamId
                            ? 'Cập nhật nháp'
                            : 'Lưu nháp'}
                      </span>
                    </button>

                    <button
                      ref={draftPublishBtnRef}
                      type="button"
                      onClick={requestPublish}
                      disabled={!readyToSave}
                      className="h-10 px-4 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-md shadow-primary/20 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      {savingAction === 'publish' ? (
                        <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 size={15} aria-hidden="true" />
                      )}
                      <span>
                        {savingAction === 'publish' ? 'Đang duyệt...' : 'Duyệt & Xuất bản'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Modal: Cấu hình bản thảo đề thi */}
      <Modal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        title="Cấu hình bản thảo đề thi"
        subtitle={
          draftExam?.status === 'Published'
            ? `Đề thi đã được xuất bản (#${dbExamId}). Chỉnh sửa chi tiết tại trang Quản lý Đề thi.`
            : `Điều chỉnh thông tin đề thi (thời gian ${MIN_TIME_LIMIT}–${MAX_TIME_LIMIT} phút, thang điểm cố định ${FIXED_TOTAL_SCORE}).`
        }
        size="lg"
        headerIcon={<Settings size={20} aria-hidden="true" />}
      >
        <datalist id={categoryListId}>
          {knownCategories.map(c => (
            <option key={c} value={c} />
          ))}
        </datalist>

        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div>
            <label htmlFor={settingTitleId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Tên đề thi <span className="text-red-500">*</span>
            </label>
            <textarea
              id={settingTitleId}
              rows={2}
              required
              maxLength={255}
              disabled={draftExam?.status === 'Published'}
              value={settingsForm.title}
              onChange={e => setSettingsForm(prev => ({ ...prev, title: e.target.value.replace(/[\r\n]+/g, ' ') }))}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                }
              }}
              className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 leading-relaxed min-h-[60px] max-h-28 overflow-y-auto resize-y focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 disabled:opacity-60"
            />
          </div>

          <div>
            <label htmlFor={settingDescId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Mô tả
            </label>
            <textarea
              id={settingDescId}
              rows={4}
              disabled={draftExam?.status === 'Published'}
              value={settingsForm.description}
              onChange={e => setSettingsForm(prev => ({ ...prev, description: e.target.value }))}
              placeholder="Mô tả đề thi..."
              className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 leading-relaxed min-h-[96px] max-h-48 overflow-y-auto resize-y focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor={settingCategoryId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Danh mục <span className="text-red-500">*</span>
              </label>
              <input
                id={settingCategoryId}
                type="text"
                required
                maxLength={50}
                list={categoryListId}
                disabled={draftExam?.status === 'Published'}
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
                disabled={draftExam?.status === 'Published'}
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
                Thời gian ({MIN_TIME_LIMIT}–{MAX_TIME_LIMIT} phút)
              </label>
              <input
                id={settingTimeId}
                type="number"
                min={MIN_TIME_LIMIT}
                max={MAX_TIME_LIMIT}
                disabled={draftExam?.status === 'Published'}
                value={settingsForm.timeLimit}
                onChange={e => setSettingsForm(prev => ({ ...prev, timeLimit: Number(e.target.value) }))}
                className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor={settingScoreId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Tổng điểm (cố định)
              </label>
              <input
                id={settingScoreId}
                type="number"
                disabled
                value={FIXED_TOTAL_SCORE}
                className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 opacity-60 cursor-not-allowed"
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
            {draftExam?.status === 'Published' ? (
              <button
                type="button"
                onClick={() => {
                  setShowSettingsModal(false);
                  handleOpenInExamManager();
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

      <ConfirmDialog
        isOpen={showPublishConfirm}
        onClose={() => savingAction !== 'publish' && setShowPublishConfirm(false)}
        onConfirm={handlePublish}
        title="Duyệt và xuất bản đề thi?"
        description={
          draftExam ? (
            <div className="space-y-2.5">
              <p>
                Đề thi: <strong>{stripCreatedByAI(draftExam.title)}</strong>
              </p>
              <ul className="text-xs space-y-1 list-disc pl-4 text-emerald-700">
                <li>Danh mục: {draftExam.category || 'Chung'} · Cấp độ: {draftExam.level || 'Trung cấp'}</li>
                <li>Số câu hỏi: {draftExam.questions?.length ?? 0} câu (quy định {MIN_QUESTION_COUNT}–{MAX_QUESTION_COUNT})</li>
                <li>Thời gian: {draftExam.timeLimit || 30} phút · Tổng điểm: {FIXED_TOTAL_SCORE}</li>
              </ul>
              <div className="pt-2 border-t border-slate-100">
                <div className="text-xs font-bold text-slate-700 mb-1.5">Chọn chế độ xuất bản:</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={publishAccessMode === 'Assigned'}
                    onClick={() => setPublishAccessMode('Assigned')}
                    className={`px-3 py-2 rounded-lg border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${publishAccessMode === 'Assigned'
                      ? 'bg-primary text-white border-primary'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                  >
                    <Lock size={13} aria-hidden="true" />
                    <span>Chỉ định (Assigned)</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={publishAccessMode === 'Public'}
                    onClick={() => setPublishAccessMode('Public')}
                    className={`px-3 py-2 rounded-lg border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${publishAccessMode === 'Public'
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                  >
                    <Globe size={13} aria-hidden="true" />
                    <span>Công khai (Public)</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-600 mt-1.5 leading-relaxed">
                  {publishAccessMode === 'Assigned'
                    ? 'Đề thi sẽ không hiển thị công khai và không gửi thông báo toàn hệ thống. Sau khi duyệt, hãy bấm "Giao đề" để tạo đợt giao cho nhóm hoặc học viên cụ thể.'
                    : 'Sau khi duyệt, đề thi sẽ hiển thị công khai cho tất cả học viên và gửi thông báo toàn hệ thống.'}
                </p>
              </div>
            </div>
          ) : null
        }
        confirmLabel={publishAccessMode === 'Assigned' ? 'Duyệt (Chỉ định)' : 'Duyệt & Công khai'}
        cancelLabel="Kiểm tra lại"
        variant="primary"
        loading={savingAction === 'publish'}
      />

      <Modal
        isOpen={showInventoryModal}
        onClose={() => setShowInventoryModal(false)}
        title="Tồn kho Ngân hàng câu hỏi"
        subtitle={
          inventoryData
            ? `Tổng ${inventoryData.totalValidQuestions} câu hợp lệ thuộc ${inventoryData.categories.length} chủ đề (${inventoryData.totalWithImages} câu có hình ảnh)`
            : 'Thống kê trực tiếp câu hỏi hợp lệ có thể đưa vào đề thi'
        }
        size="2xl"
        headerIcon={<Database size={20} aria-hidden="true" />}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <SearchMagnifierIcon
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="text"
                value={inventorySearch}
                onChange={(e) => setInventorySearch(e.target.value)}
                placeholder="Tìm nhanh theo tên chủ đề (VD: C#, SQL, ASP.NET Core...)"
                className="w-full pl-9 pr-8 py-2 rounded-xl border border-surface-border bg-surface-bg text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary"
              />
              {inventorySearch && (
                <button
                  type="button"
                  onClick={() => {
                    setInventorySearch('');
                    setInventoryFocusCategory(null);
                  }}
                  aria-label="Xóa từ khóa lọc tồn kho"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => void loadInventoryModal(inventoryFocusCategory)}
              disabled={inventoryLoading}
              className="px-3 py-2 rounded-xl border border-surface-border bg-surface-card text-xs font-semibold text-slate-700 hover:bg-surface-muted inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCircleIcon size={16} spinning={inventoryLoading} />
              Làm mới số liệu
            </button>
          </div>

          {inventoryLoading ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-500 gap-2">
              <Loader2 size={24} className="animate-spin text-primary" aria-hidden="true" />
              <span className="text-xs font-semibold">Đang tải tồn kho Ngân hàng câu hỏi...</span>
            </div>
          ) : !inventoryData || inventoryData.categories.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Ngân hàng câu hỏi hiện chưa có câu hỏi hợp lệ nào.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[56vh] overflow-y-auto pr-1">
              {inventoryData.categories
                .filter((cat) => {
                  const q = inventorySearch.trim().toLowerCase();
                  return !q || cat.category.toLowerCase().includes(q);
                })
                .map((cat) => {
                  const isFocused =
                    inventoryFocusCategory &&
                    cat.category.toLowerCase() === inventoryFocusCategory.toLowerCase();
                  const canCreate = cat.total >= MIN_QUESTION_COUNT;
                  const quickCount = Math.min(20, cat.total);
                  const quickImgCount = Math.min(10, cat.total);

                  return (
                    <div
                      key={cat.category}
                      className={`inventory-modal-item ${isFocused ? 'focused' : ''}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm font-extrabold text-slate-900 truncate">{cat.category}</span>
                          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 tabular-nums">
                            {cat.total} câu
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 tabular-nums">
                            <ImageIcon size={11} aria-hidden="true" />
                            {cat.withImages} có ảnh
                          </span>
                          {(cat.duplicateCount ?? 0) > 0 && (
                            <span
                              className="inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 tabular-nums"
                              title="Số câu trùng nội dung trong Ngân hàng câu hỏi đã được tự động loại khỏi tồn kho chọn đề"
                            >
                              Đã loại {cat.duplicateCount} trùng
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="ai-pill text-emerald-700 bg-emerald-50 border-emerald-200">
                            Sơ cấp: {cat.byLevel['Sơ cấp'] ?? 0}
                            {(cat.byLevelWithImages['Sơ cấp'] ?? 0) > 0
                              ? ` (${cat.byLevelWithImages['Sơ cấp']} ảnh)`
                              : ''}
                          </span>
                          <span className="ai-pill text-amber-800 bg-amber-50 border-amber-200">
                            Trung cấp: {cat.byLevel['Trung cấp'] ?? 0}
                            {(cat.byLevelWithImages['Trung cấp'] ?? 0) > 0
                              ? ` (${cat.byLevelWithImages['Trung cấp']} ảnh)`
                              : ''}
                          </span>
                          <span className="ai-pill text-rose-700 bg-rose-50 border-rose-200">
                            Cao cấp: {cat.byLevel['Cao cấp'] ?? 0}
                            {(cat.byLevelWithImages['Cao cấp'] ?? 0) > 0
                              ? ` (${cat.byLevelWithImages['Cao cấp']} ảnh)`
                              : ''}
                          </span>
                        </div>
                      </div>

                      {canCreate ? (
                        <div className="flex flex-wrap items-center gap-2 mt-2.5 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            disabled={sending}
                            onClick={() => {
                              setShowInventoryModal(false);
                              void sendChatMessage(
                                `Tạo đề ${cat.category} gồm ${quickCount} câu có nhiều câu cao cấp nhất có thể`
                              );
                            }}
                            className="ai-action-chip primary"
                          >
                            <Sparkles size={12} aria-hidden="true" />
                            <span>Tạo {quickCount} câu nhiều Cao cấp nhất</span>
                          </button>
                          <button
                            type="button"
                            disabled={sending}
                            onClick={() => {
                              setShowInventoryModal(false);
                              void sendChatMessage(
                                `Tạo đề ${cat.category} ${quickImgCount} câu ưu tiên câu có hình ảnh`
                              );
                            }}
                            className="ai-action-chip secondary"
                          >
                            <ImageIcon size={12} aria-hidden="true" />
                            <span>Tạo {quickImgCount} câu ưu tiên ảnh</span>
                          </button>
                        </div>
                      ) : (
                        <p className="text-[11px] text-amber-700 mt-2">
                          Cần tối thiểu {MIN_QUESTION_COUNT} câu hợp lệ để tạo đề riêng cho chủ đề này (có thể kết hợp với chủ đề khác).
                        </p>
                      )}
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={showClearConfirm}
        onClose={() => !clearingHistory && setShowClearConfirm(false)}
        onConfirm={handleClearHistory}
        title="Bắt đầu cuộc trò chuyện mới?"
        description="Toàn bộ lịch sử hội thoại và bản thảo chưa lưu hiện tại sẽ được làm mới."
        confirmLabel="Làm mới"
        cancelLabel="Hủy"
        variant="warning"
        loading={clearingHistory}
      />

      <ExamAssignmentsModal
        exam={assignTarget}
        onClose={() => setAssignTarget(null)}
        onChanged={() => {
          void handleAssignmentsChanged();
        }}
        onToast={({ message, variant }) => showToast(message, variant)}
      />

      <AiCursorOverlay />
      <AiGuideOverlay steps={guideSteps} onClear={clearGuide} />
    </AdminLayout>
  );
};

const AdminChatbot: React.FC = () => {
  const { user, token } = useAuth();
  const userStorageSuffix = (user?.username || 'admin').toLowerCase();
  const tokenScope = getSessionScopeFromToken(token);
  const sessionInstanceKey = `${userStorageSuffix}_${tokenScope ?? 'anon'}`;
  const messagesStorageKey = tokenScope
    ? `quiz_chat_messages_${userStorageSuffix}_${tokenScope}`
    : `quiz_chat_messages_${userStorageSuffix}`;
  const draftStorageKey = tokenScope
    ? `quiz_draft_exam_${userStorageSuffix}_${tokenScope}`
    : `quiz_draft_exam_${userStorageSuffix}`;

  return (
    <AdminChatbotContent
      key={sessionInstanceKey}
      messagesStorageKey={messagesStorageKey}
      draftStorageKey={draftStorageKey}
    />
  );
};

export default AdminChatbot;

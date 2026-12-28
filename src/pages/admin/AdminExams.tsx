import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import AdminLayout from '../../layouts/AdminLayout';
import { examsApi, questionsApi, type AdminExamItem } from '../../api/services';
import {
  Plus,
  Trash2,
  Check,
  ArrowUp,
  ArrowDown,
  AlertCircle,
  Loader2,
  FileText,
  ListChecks,
  Archive,
  RotateCcw,
  FileSpreadsheet,
  Sparkles,
  X,
  Bot,
  Clock,
  Users,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Eye,
  EyeOff,
  CalendarClock,
  Copy,
  Lock,
} from 'lucide-react';
import { stripCreatedByAI } from '../../utils/strings';
import { getImageUrl } from '../../utils/imageUrl';
import {
  Modal,
  ConfirmDialog,
  Toast,
  Badge,
  GliderTabs,
  QuestionContentRenderer,
  RefreshCircleIcon,
} from '../../components/ui';
import ExcelQuestionImportModal from '../../components/admin/ExcelQuestionImportModal';
import ExamAssignmentsModal from '../../components/admin/ExamAssignmentsModal';
import ExamQuickViewModal from '../../components/admin/ExamQuickViewModal';
import ExamActionMenu, {
  ApproveShieldIcon,
  ArchiveBoxIcon,
  CloneExamIcon,
  DeleteTrashIcon,
  DownloadCircleIcon,
  EditPencilIcon,
  MenuItemLockIcon,
  SearchMagnifierIcon,
  type ExamActionMenuBadge,
  type ExamActionMenuItem,
} from '../../components/admin/ExamActionMenu';
import './AdminExams.css';

const FIXED_TOTAL_SCORE = 10;
const MIN_TIME_LIMIT = 15;
const MAX_TIME_LIMIT = 120;
const MIN_QUESTION_COUNT = 10;
const MAX_QUESTION_COUNT = 100;
const PAGE_SIZE = 20;
const LEVELS = ['Sơ cấp', 'Trung cấp', 'Cao cấp'] as const;

const getLevelBadgeStyle = (level?: string) => {
  if (level === 'Sơ cấp') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (level === 'Trung cấp') {
    return 'bg-amber-50 text-amber-800 border-amber-200';
  }
  if (level === 'Cao cấp') {
    return 'bg-rose-50 text-rose-700 border-rose-200';
  }
  return 'bg-slate-100 text-slate-700 border-slate-200';
};

type Exam = AdminExamItem;

interface Question {
  questionId: number;
  content: string;
  category?: string;
  level?: string;
  scorePerQuestion?: number;
  optionA?: string;
  optionB?: string;
  optionC?: string;
  optionD?: string;
  correctOption?: string;
  explanation?: string;
  imageUrl?: string;
}

interface ExamFormState {
  title: string;
  description: string;
  category: string;
  customCategory: string;
  useCustomCategory: boolean;
  level: string;
  timeLimit: number;
  status: string;
  accessMode: 'Public' | 'Assigned';
  questionMode: 'auto' | 'manual';
  questionCount: number;
}

const getApiErrorMessage = (err: unknown, fallback: string): string => {
  const axiosErr = err as { response?: { data?: { message?: string } } };
  const msg = axiosErr?.response?.data?.message;
  return typeof msg === 'string' && msg.trim() ? msg : fallback;
};

const buildSafeExportFilename = (title: string): string => {
  const cleaned = (title || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `DeThi_${cleaned || 'Export'}.xlsx`;
};

const OptionRow = ({ letter, text, isCorrect }: { letter: string; text?: string; isCorrect: boolean }) => {
  if (!text) return null;
  return (
    <div
      className={`flex items-start gap-2 px-2.5 py-1.5 rounded-lg text-xs ${
        isCorrect
          ? 'bg-green-50 border border-green-200 text-green-800 font-semibold'
          : 'bg-gray-50 border border-gray-100 text-gray-600'
      }`}
    >
      <span
        className={`shrink-0 w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center mt-0.5 ${
          isCorrect ? 'bg-green-500 text-white' : 'bg-gray-200 text-gray-500'
        }`}
      >
        {letter}
      </span>
      <span className="leading-relaxed flex-1 min-w-0 break-words">
        <QuestionContentRenderer content={text} variant="inline" />
      </span>
      {isCorrect && <Check size={12} className="ml-auto shrink-0 mt-0.5 text-green-600" />}
    </div>
  );
};

const QuestionImg = ({ url }: { url?: string | null }) => {
  const src = getImageUrl(url);
  if (!src) return null;
  return (
    <div className="rounded-lg overflow-hidden border border-gray-200 bg-gray-50">
      <img
        src={src}
        alt="Ảnh câu hỏi"
        className="w-full max-h-40 object-contain"
        onError={(e) => {
          (e.target as HTMLImageElement).parentElement!.style.display = 'none';
        }}
      />
    </div>
  );
};

const AdminExams: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [exams, setExams] = useState<Exam[]>([]);
  const [questionCategories, setQuestionCategories] = useState<string[]>([]);
  const [examCategories, setExamCategories] = useState<string[]>([]);

  const initialScope = searchParams.get('scope') === 'archived' ? 'archived' : 'active';
  const rawStatusParam = searchParams.get('status');
  const initialStatusFilter: 'All' | 'Draft' | 'Published' =
    rawStatusParam === 'Draft' || rawStatusParam === 'Published' ? rawStatusParam : 'All';
  const initialSearch = searchParams.get('search') ?? '';

  // Area & Filters (server-side)
  const [viewMode, setViewMode] = useState<'active' | 'archived'>(initialScope);
  const [activeTab, setActiveTab] = useState<'admin' | 'ai'>(() =>
    searchParams.get('tab') === 'ai' ? 'ai' : 'admin'
  );
  const [search, setSearch] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState<'All' | 'Draft' | 'Published'>(initialStatusFilter);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [levelFilter, setLevelFilter] = useState('All');
  const [attemptFilter, setAttemptFilter] = useState<'all' | 'none' | 'has_attempts'>('all');
  const [sortOrder, setSortOrder] = useState<'created_desc' | 'created_asc' | 'attempts_desc'>('created_desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [counts, setCounts] = useState({ activeAdmin: 0, activeAi: 0, archived: 0 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Create / Edit modal state
  const [showModal, setShowModal] = useState(() => searchParams.get('action') === 'create');
  const [editExam, setEditExam] = useState<Exam | null>(null);
  const [form, setForm] = useState<ExamFormState>({
    title: '',
    description: '',
    category: '',
    customCategory: '',
    useCustomCategory: false,
    level: 'Trung cấp',
    timeLimit: 30,
    status: 'Draft',
    accessMode: 'Public',
    questionMode: 'auto',
    questionCount: MIN_QUESTION_COUNT,
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Manage questions modal state
  const [managingExam, setManagingExam] = useState<Exam | null>(null);
  const [examQuestions, setExamQuestions] = useState<Question[]>([]);
  const [availableQuestions, setAvailableQuestions] = useState<Question[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [manageError, setManageError] = useState('');
  const [qSearch, setQSearch] = useState('');
  const [bSearch, setBSearch] = useState('');
  const [bankLevelFilter, setBankLevelFilter] = useState<string>('All');
  const [bankShowAllCategories, setBankShowAllCategories] = useState(false);
  const [busyQuestionId, setBusyQuestionId] = useState<number | null>(null);
  const [reordering, setReordering] = useState(false);
  const [compactManageQuestions, setCompactManageQuestions] = useState(false);
  const [showExamExcelImport, setShowExamExcelImport] = useState(false);
  const dragSrc = useRef<{ source: 'bank' | 'exam' | null; questionId: number | null }>({
    source: null,
    questionId: null,
  });
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Approve / Archive / Restore / Delete / Export / Assign state
  const [approveTarget, setApproveTarget] = useState<Exam | null>(null);
  const [approveAccessMode, setApproveAccessMode] = useState<'Public' | 'Assigned'>('Public');
  const [approving, setApproving] = useState(false);
  const [assigningExam, setAssigningExam] = useState<Exam | null>(null);
  const [quickViewExam, setQuickViewExam] = useState<Exam | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Exam | null>(null);
  const [archiving, setArchiving] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<Exam | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Exam | null>(null);
  const [deleteConfirmAck, setDeleteConfirmAck] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [exportingId, setExportingId] = useState<number | null>(null);
  const [cloningId, setCloningId] = useState<number | null>(null);
  const [openMenuExamId, setOpenMenuExamId] = useState<number | null>(null);

  const [toast, setToast] = useState<{
    message: string;
    variant: 'success' | 'error' | 'warning' | 'info';
  } | null>(null);

  const searchInputId = useId();
  const titleInputId = useId();
  const descInputId = useId();
  const categorySelectId = useId();
  const customCategoryInputId = useId();
  const timeInputId = useId();
  const scoreInputId = useId();
  const statusSelectId = useId();
  const qCountInputId = useId();
  const qSearchInputId = useId();
  const bSearchInputId = useId();

  const debouncedSearchRef = useRef(initialSearch);

  useEffect(() => {
    if (search === debouncedSearchRef.current) return;
    const timer = window.setTimeout(() => {
      debouncedSearchRef.current = search;
      setDebouncedSearch(search);
      setCurrentPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const loadQuestionCats = async () => {
      try {
        const catRes = await questionsApi.getCategories();
        if (Array.isArray(catRes.data)) {
          const loadedCats = catRes.data as string[];
          setQuestionCategories(loadedCats);
          if (loadedCats.length > 0) {
            setForm((prev) =>
              prev.category || prev.useCustomCategory ? prev : { ...prev, category: loadedCats[0] }
            );
          }
        }
      } catch (e) {
        console.error('Không thể tải danh mục câu hỏi:', e);
      }
    };
    void loadQuestionCats();
  }, []);

  const fetchExamsPage = useCallback(
    async (isMounted?: () => boolean) => {
      try {
        const res = await examsApi.getAdminList({
          page: currentPage,
          pageSize: PAGE_SIZE,
          scope: viewMode,
          status: viewMode === 'active' ? statusFilter : 'Archived',
          source: viewMode === 'active' ? activeTab : 'all',
          category: categoryFilter,
          level: levelFilter,
          search: debouncedSearch.trim() || undefined,
          attemptFilter: viewMode === 'archived' ? attemptFilter : 'all',
          sort: viewMode === 'archived' ? sortOrder : 'created_desc',
        });

        if (isMounted && !isMounted()) return;

        const data = res.data;
        const items = Array.isArray(data?.items) ? data.items : [];
        setExams(items);
        setTotalCount(data?.totalCount ?? 0);
        setTotalPages(data?.totalPages ?? 0);
        if (data?.counts) {
          setCounts({
            activeAdmin: data.counts.activeAdmin ?? 0,
            activeAi: data.counts.activeAi ?? 0,
            archived: data.counts.archived ?? 0,
          });
        }
        if (Array.isArray(data?.categories)) {
          setExamCategories(data.categories);
        }
        setLoadError('');
      } catch (e) {
        console.error(e);
        if (isMounted && !isMounted()) return;
        setLoadError('Không thể tải danh sách đề thi. Vui lòng thử lại.');
      } finally {
        if (!isMounted || isMounted()) {
          setLoading(false);
        }
      }
    },
    [
      currentPage,
      viewMode,
      activeTab,
      statusFilter,
      categoryFilter,
      levelFilter,
      debouncedSearch,
      attemptFilter,
      sortOrder,
    ]
  );

  useEffect(() => {
    let active = true;
    const run = async () => {
      await fetchExamsPage(() => active);
    };
    void run();
    return () => {
      active = false;
    };
  }, [fetchExamsPage]);

  const refresh = async () => {
    setLoading(true);
    setLoadError('');
    await fetchExamsPage();
  };

  const allKnownCategories = useMemo(() => {
    const set = new Set<string>();
    questionCategories.forEach((c) => {
      if (c && c.trim()) set.add(c.trim());
    });
    examCategories.forEach((c) => {
      if (c && c.trim()) set.add(c.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [questionCategories, examCategories]);

  const openCreate = () => {
    setEditExam(null);
    setFormError('');
    const defaultCat = allKnownCategories[0] || '';
    setForm({
      title: '',
      description: '',
      category: defaultCat,
      customCategory: '',
      useCustomCategory: allKnownCategories.length === 0,
      level: 'Trung cấp',
      timeLimit: 30,
      status: 'Draft',
      accessMode: 'Public',
      questionMode: 'auto',
      questionCount: MIN_QUESTION_COUNT,
    });
    setShowModal(true);
  };

  useEffect(() => {
    if (!searchParams.has('action')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('action');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const openEdit = (exam: Exam) => {
    setEditExam(exam);
    setFormError('');
    const cat = (exam.category || '').trim();
    const matchedCat = allKnownCategories.find((c) => c.toLowerCase() === cat.toLowerCase());
    setForm({
      title: stripCreatedByAI(exam.title),
      description: exam.description || '',
      category: matchedCat ?? '',
      customCategory: matchedCat ? '' : cat,
      useCustomCategory: !matchedCat && Boolean(cat),
      level: LEVELS.includes(exam.level as (typeof LEVELS)[number]) ? exam.level : 'Trung cấp',
      timeLimit: Math.min(MAX_TIME_LIMIT, Math.max(MIN_TIME_LIMIT, exam.timeLimit || MIN_TIME_LIMIT)),
      status: exam.status || 'Draft',
      accessMode: exam.accessMode === 'Assigned' ? 'Assigned' : 'Public',
      questionMode: 'manual',
      questionCount: 0,
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = form.title.trim();
    if (!trimmedTitle) {
      setFormError('Vui lòng nhập tên đề thi.');
      return;
    }
    if (trimmedTitle.length > 255) {
      setFormError('Tên đề thi không được vượt quá 255 ký tự.');
      return;
    }

    const resolvedCategory = (form.useCustomCategory ? form.customCategory : form.category).trim();
    if (!resolvedCategory) {
      setFormError('Vui lòng chọn hoặc nhập danh mục.');
      return;
    }
    if (resolvedCategory.length > 50) {
      setFormError('Danh mục không được vượt quá 50 ký tự.');
      return;
    }

    if (!Number.isInteger(form.timeLimit) || form.timeLimit < MIN_TIME_LIMIT || form.timeLimit > MAX_TIME_LIMIT) {
      setFormError(`Thời gian làm bài phải là số nguyên từ ${MIN_TIME_LIMIT} đến ${MAX_TIME_LIMIT} phút.`);
      return;
    }

    if (!editExam && form.questionMode === 'auto') {
      if (
        !Number.isInteger(form.questionCount) ||
        form.questionCount < MIN_QUESTION_COUNT ||
        form.questionCount > MAX_QUESTION_COUNT
      ) {
        setFormError(
          `Số lượng câu hỏi tự động phải từ ${MIN_QUESTION_COUNT} đến ${MAX_QUESTION_COUNT} câu.`
        );
        return;
      }
    }

    setFormError('');
    setSaving(true);
    try {
      if (editExam) {
        await examsApi.update(editExam.examId, {
          examId: editExam.examId,
          title: trimmedTitle,
          description: form.description.trim() || null,
          category: resolvedCategory,
          level: form.level,
          timeLimit: form.timeLimit,
          totalScore: FIXED_TOTAL_SCORE,
          status: form.status,
          accessMode: form.accessMode,
        });
        setToast({ message: 'Cập nhật đề thi thành công.', variant: 'success' });
      } else {
        const res = await examsApi.create({
          title: trimmedTitle,
          description: form.description.trim() || null,
          category: resolvedCategory,
          level: form.level,
          timeLimit: form.timeLimit,
          totalScore: FIXED_TOTAL_SCORE,
          status: 'Draft',
          accessMode: form.accessMode,
          questionCount: form.questionMode === 'auto' ? form.questionCount : 0,
        });
        const warning = res.data?.warning as string | undefined;
        if (warning) {
          setToast({ message: `Đã tạo Bản nháp. Lưu ý: ${warning}`, variant: 'warning' });
        } else {
          setToast({
            message: 'Tạo đề thi Bản nháp thành công. Hãy kiểm tra câu hỏi và Duyệt để đăng.',
            variant: 'success',
          });
        }
      }
      setShowModal(false);
      await refresh();
    } catch (err) {
      console.error(err);
      setFormError(getApiErrorMessage(err, 'Không thể lưu đề thi. Vui lòng kiểm tra dữ liệu và thử lại.'));
    } finally {
      setSaving(false);
    }
  };

  const fetchManageData = useCallback(
    async (
      exam: Exam,
      options?: { silent?: boolean; level?: string; showAllCategories?: boolean }
    ) => {
      const silent = options?.silent ?? false;
      const lvl = options?.level ?? bankLevelFilter;
      const allCats = options?.showAllCategories ?? bankShowAllCategories;

      if (!silent) {
        setLoadingQuestions(true);
      }
      setManageError('');
      try {
        const [full, avail] = await Promise.all([
          examsApi.getFull(exam.examId),
          examsApi.getAvailableQuestions(exam.examId, {
            includeAllLevels: lvl === 'All',
            level: lvl,
            category: allCats ? 'All' : undefined,
          }),
        ]);
        const nextQuestions = Array.isArray(full.data?.questions)
          ? (full.data.questions as Question[])
          : [];
        setExamQuestions(nextQuestions);
        setAvailableQuestions(Array.isArray(avail.data) ? (avail.data as Question[]) : []);
        setExams((prev) =>
          prev.map((item) =>
            item.examId === exam.examId ? { ...item, questionCount: nextQuestions.length } : item
          )
        );
      } catch (e) {
        console.error(e);
        setManageError('Không thể tải danh sách câu hỏi của đề thi.');
      } finally {
        if (!silent) {
          setLoadingQuestions(false);
        }
      }
    },
    [bankLevelFilter, bankShowAllCategories]
  );

  const openManage = (exam: Exam) => {
    setManagingExam(exam);
    setExamQuestions([]);
    setAvailableQuestions([]);
    setQSearch('');
    setBSearch('');
    setBankLevelFilter('All');
    setBankShowAllCategories(false);
    setDragOverIndex(null);
    void fetchManageData(exam, { silent: false, level: 'All', showAllCategories: false });
  };

  const closeManage = () => {
    setManagingExam(null);
    setShowExamExcelImport(false);
    setExamQuestions([]);
    setAvailableQuestions([]);
    setQSearch('');
    setBSearch('');
    setManageError('');
    setDragOverIndex(null);
  };

  const handleBankFilterChange = (nextLevel: string, nextAllCats: boolean) => {
    setBankLevelFilter(nextLevel);
    setBankShowAllCategories(nextAllCats);
    if (managingExam) {
      void fetchManageData(managingExam, {
        silent: false,
        level: nextLevel,
        showAllCategories: nextAllCats,
      });
    }
  };

  const hasAttemptLock = Boolean(managingExam && (managingExam.attemptCount ?? 0) > 0);
  const isQuestionStructureLocked = Boolean(
    managingExam && (hasAttemptLock || managingExam.status === 'Archived')
  );

  const lockManagingExamInUi = (message?: string) => {
    setShowExamExcelImport(false);
    setManagingExam((prev) =>
      prev ? { ...prev, attemptCount: Math.max(1, prev.attemptCount ?? 0) } : prev
    );
    void refresh();
    setToast({
      message:
        message ||
        'Đề thi đã có lượt làm bài nên cấu trúc câu hỏi đã chuyển sang chế độ chỉ xem. Hãy nhân bản đề để chỉnh sửa.',
      variant: 'warning',
    });
  };

  const handleExamMutationError = (err: unknown, fallback: string) => {
    console.error(err);
    const axiosErr = err as { response?: { status?: number; data?: { code?: string; message?: string } } };
    const msg = getApiErrorMessage(err, fallback);
    if (
      axiosErr?.response?.status === 409 &&
      axiosErr?.response?.data?.code === 'EXAM_ATTEMPT_LOCKED'
    ) {
      lockManagingExamInUi(msg);
      return;
    }
    setToast({
      message: msg,
      variant: 'error',
    });
  };

  const handleCloneExam = async (
    exam: Exam,
    options?: { closeManageOnSuccess?: boolean }
  ) => {
    if (cloningId !== null) return;
    setCloningId(exam.examId);
    try {
      const res = await examsApi.clone(exam.examId);
      const cloned = res.data;
      if (options?.closeManageOnSuccess) {
        closeManage();
      }
      setToast({
        message: `Đã nhân bản thành đề nháp "${cloned.title}" (${cloned.questionCount} câu).`,
        variant: 'success',
      });
      await refresh();
    } catch (e) {
      console.error(e);
      setToast({
        message: getApiErrorMessage(e, 'Không thể nhân bản đề thi.'),
        variant: 'error',
      });
    } finally {
      setCloningId(null);
    }
  };

  const handleDragStart = (source: 'bank' | 'exam', questionId: number, e: React.DragEvent) => {
    if (isQuestionStructureLocked) {
      e.preventDefault();
      return;
    }
    dragSrc.current = { source, questionId };
    try {
      e.dataTransfer.setData('text/plain', JSON.stringify({ source, questionId }));
    } catch (err) {
      console.debug('drag not supported', err);
    }
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOverItem = (index: number, e: React.DragEvent) => {
    if (isQuestionStructureLocked) return;
    e.preventDefault();
    setDragOverIndex(index);
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDropOnItem = async (index: number, e: React.DragEvent) => {
    e.preventDefault();
    if (isQuestionStructureLocked) {
      setDragOverIndex(null);
      return;
    }
    let payload: { source: 'bank' | 'exam' | null; questionId: number | null } | null;
    try {
      payload = JSON.parse(e.dataTransfer.getData('text/plain'));
    } catch {
      payload = dragSrc.current;
    }
    if (!payload?.questionId || !managingExam) {
      setDragOverIndex(null);
      return;
    }

    const qId = payload.questionId;
    if (payload.source === 'bank' && examQuestions.length >= MAX_QUESTION_COUNT) {
      setDragOverIndex(null);
      dragSrc.current = { source: null, questionId: null };
      setToast({
        message: `Mỗi đề thi chỉ được có tối đa ${MAX_QUESTION_COUNT} câu hỏi.`,
        variant: 'error',
      });
      return;
    }

    try {
      if (payload.source === 'bank') {
        await examsApi.addQuestion(managingExam.examId, qId, index + 1);
      } else if (payload.source === 'exam') {
        const ids = examQuestions.map((q) => q.questionId);
        const fromIdx = ids.indexOf(qId);
        if (fromIdx === -1 || fromIdx === index) return;
        ids.splice(fromIdx, 1);
        ids.splice(index, 0, qId);
        await examsApi.reorderQuestions(managingExam.examId, ids);
      }
      await fetchManageData(managingExam, { silent: true });
    } catch (err) {
      handleExamMutationError(err, 'Không thể cập nhật câu hỏi trong đề.');
    } finally {
      setDragOverIndex(null);
      dragSrc.current = { source: null, questionId: null };
    }
  };

  const handleDropOnListEnd = async (e: React.DragEvent) => {
    e.preventDefault();
    if (isQuestionStructureLocked) {
      setDragOverIndex(null);
      return;
    }
    let payload: { source: 'bank' | 'exam' | null; questionId: number | null } | null;
    try {
      payload = JSON.parse(e.dataTransfer.getData('text/plain'));
    } catch {
      payload = dragSrc.current;
    }
    if (!payload?.questionId || !managingExam) {
      setDragOverIndex(null);
      return;
    }

    const qId = payload.questionId;
    if (payload.source === 'bank' && examQuestions.length >= MAX_QUESTION_COUNT) {
      setDragOverIndex(null);
      dragSrc.current = { source: null, questionId: null };
      setToast({
        message: `Mỗi đề thi chỉ được có tối đa ${MAX_QUESTION_COUNT} câu hỏi.`,
        variant: 'error',
      });
      return;
    }

    try {
      if (payload.source === 'bank') {
        await examsApi.addQuestion(managingExam.examId, qId);
      } else if (payload.source === 'exam') {
        const ids = examQuestions.map((q) => q.questionId).filter((id) => id !== qId);
        ids.push(qId);
        await examsApi.reorderQuestions(managingExam.examId, ids);
      }
      await fetchManageData(managingExam, { silent: true });
    } catch (err) {
      handleExamMutationError(err, 'Không thể cập nhật câu hỏi trong đề.');
    } finally {
      setDragOverIndex(null);
      dragSrc.current = { source: null, questionId: null };
    }
  };

  const handleAddQuestion = async (qId: number) => {
    if (!managingExam || busyQuestionId !== null || isQuestionStructureLocked) return;
    if (examQuestions.length >= MAX_QUESTION_COUNT) {
      setToast({
        message: `Mỗi đề thi chỉ được có tối đa ${MAX_QUESTION_COUNT} câu hỏi.`,
        variant: 'error',
      });
      return;
    }
    setBusyQuestionId(qId);
    try {
      await examsApi.addQuestion(managingExam.examId, qId);
      await fetchManageData(managingExam, { silent: true });
    } catch (e) {
      handleExamMutationError(e, 'Không thể thêm câu hỏi vào đề.');
    } finally {
      setBusyQuestionId(null);
    }
  };

  const handleRemoveQuestion = async (qId: number) => {
    if (!managingExam || busyQuestionId !== null || isQuestionStructureLocked) return;
    setBusyQuestionId(qId);
    try {
      await examsApi.removeQuestion(managingExam.examId, qId);
      await fetchManageData(managingExam, { silent: true });
    } catch (e) {
      handleExamMutationError(e, 'Không thể xóa câu hỏi khỏi đề.');
    } finally {
      setBusyQuestionId(null);
    }
  };

  const handleMoveQuestion = async (index: number, direction: 'up' | 'down') => {
    if (!managingExam || reordering || qSearch.trim() || isQuestionStructureLocked) return;
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= examQuestions.length) return;

    const ids = examQuestions.map((q) => q.questionId);
    const [moved] = ids.splice(index, 1);
    ids.splice(targetIdx, 0, moved);

    setReordering(true);
    try {
      await examsApi.reorderQuestions(managingExam.examId, ids);
      await fetchManageData(managingExam, { silent: true });
    } catch (e) {
      handleExamMutationError(e, 'Không thể cập nhật thứ tự câu hỏi.');
    } finally {
      setReordering(false);
    }
  };

  const confirmApprove = async () => {
    if (!approveTarget) return;
    setApproving(true);
    try {
      await examsApi.approve(approveTarget.examId, { accessMode: approveAccessMode });
      setApproveTarget(null);
      setToast({
        message:
          approveAccessMode === 'Assigned'
            ? 'Đã duyệt đề thi ở chế độ Chỉ định. Bạn có thể bấm "Giao đề" để tạo đợt giao.'
            : 'Đã duyệt và xuất bản đề thi công khai thành công.',
        variant: 'success',
      });
      await refresh();
    } catch (e) {
      console.error(e);
      setToast({
        message: getApiErrorMessage(e, 'Không thể duyệt đề thi. Vui lòng kiểm tra điều kiện và thử lại.'),
        variant: 'error',
      });
    } finally {
      setApproving(false);
    }
  };

  const confirmArchive = async () => {
    if (!archiveTarget) return;
    setArchiving(true);
    try {
      const res = await examsApi.archive(archiveTarget.examId);
      const msg =
        typeof res?.data?.message === 'string' && res.data.message.trim()
          ? res.data.message
          : 'Đã chuyển đề thi vào Kho lưu trữ.';
      setArchiveTarget(null);
      setToast({ message: msg, variant: 'success' });
      await refresh();
    } catch (e) {
      console.error(e);
      setToast({
        message: getApiErrorMessage(e, 'Không thể lưu trữ đề thi. Vui lòng thử lại.'),
        variant: 'error',
      });
    } finally {
      setArchiving(false);
    }
  };

  const confirmRestore = async () => {
    if (!restoreTarget) return;
    setRestoring(true);
    try {
      await examsApi.restore(restoreTarget.examId);
      setRestoreTarget(null);
      setToast({
        message: 'Đã khôi phục đề thi về Bản nháp. Bạn có thể kiểm tra và duyệt lại trong Danh sách hoạt động.',
        variant: 'success',
      });
      await refresh();
    } catch (e) {
      console.error(e);
      setToast({
        message: getApiErrorMessage(e, 'Không thể khôi phục đề thi. Vui lòng thử lại.'),
        variant: 'error',
      });
    } finally {
      setRestoring(false);
    }
  };

  const deleteTargetAttempts = deleteTarget?.attemptCount ?? 0;
  const deleteTargetAssignments =
    deleteTarget?.totalAssignmentCount ?? deleteTarget?.activeAssignmentCount ?? 0;
  const deleteTargetHasHistory = Boolean(
    deleteTarget && (deleteTargetAttempts > 0 || deleteTargetAssignments > 0)
  );
  const isForceDeleteTarget = Boolean(
    deleteTarget && deleteTarget.status === 'Archived' && deleteTargetHasHistory
  );

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    if (isForceDeleteTarget && !deleteConfirmAck) return;
    setDeleting(true);
    try {
      await examsApi.delete(
        deleteTarget.examId,
        isForceDeleteTarget ? { force: true } : undefined
      );
      setDeleteTarget(null);
      setDeleteConfirmAck(false);
      setToast({
        message: isForceDeleteTarget
          ? 'Đã xóa vĩnh viễn đề thi cùng toàn bộ lịch sử liên quan.'
          : 'Đã xóa đề thi.',
        variant: 'success',
      });
      if (exams.length === 1 && currentPage > 1) {
        setCurrentPage((p) => p - 1);
      } else {
        await refresh();
      }
    } catch (e) {
      console.error(e);
      setDeleteTarget(null);
      setDeleteConfirmAck(false);
      setToast({
        message: getApiErrorMessage(e, 'Không thể xóa đề thi. Vui lòng thử lại.'),
        variant: 'error',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleExportExam = async (examId: number, title: string) => {
    if (exportingId !== null) return;
    setExportingId(examId);
    try {
      const res = await examsApi.exportExam(examId);
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = buildSafeExportFilename(stripCreatedByAI(title));
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(downloadUrl);
      setToast({ message: 'Đã tải xuống file Excel đề thi.', variant: 'success' });
    } catch (e) {
      console.error(e);
      setToast({ message: 'Có lỗi xảy ra khi xuất Excel.', variant: 'error' });
    } finally {
      setExportingId(null);
    }
  };

  const selectPortfolioSection = (section: 'admin' | 'ai' | 'archived') => {
    setOpenMenuExamId(null);
    if (section === 'archived') {
      if (viewMode === 'archived') return;
      debouncedSearchRef.current = '';
      setViewMode('archived');
      setCurrentPage(1);
      setSearch('');
      setDebouncedSearch('');
      setStatusFilter('All');
      setCategoryFilter('All');
      setLevelFilter('All');
      setAttemptFilter('all');
      setSortOrder('created_desc');
      return;
    }

    if (viewMode === 'archived') {
      debouncedSearchRef.current = '';
      setViewMode('active');
      setActiveTab(section);
      setCurrentPage(1);
      setSearch('');
      setDebouncedSearch('');
      setStatusFilter('All');
      setCategoryFilter('All');
      setLevelFilter('All');
      setAttemptFilter('all');
      setSortOrder('created_desc');
      return;
    }

    if (activeTab !== section) {
      setActiveTab(section);
      setCurrentPage(1);
    }
  };

  const hasActiveFilters =
    search.trim().length > 0 ||
    categoryFilter !== 'All' ||
    levelFilter !== 'All' ||
    (viewMode === 'active' && statusFilter !== 'All') ||
    (viewMode === 'archived' && (attemptFilter !== 'all' || sortOrder !== 'created_desc'));

  const resetFilters = () => {
    setOpenMenuExamId(null);
    debouncedSearchRef.current = '';
    setSearch('');
    setDebouncedSearch('');
    setStatusFilter('All');
    setCategoryFilter('All');
    setLevelFilter('All');
    setAttemptFilter('all');
    setSortOrder('created_desc');
    setCurrentPage(1);
  };

  const levelFieldId = useId();
  const startIndex = totalCount === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(currentPage * PAGE_SIZE, totalCount);

  const inputCls =
    'w-full px-3.5 py-2.5 border border-surface-border rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 bg-surface-bg focus:bg-surface-card transition-all';

  const isAICreated = (exam: Exam) => {
    if (exam.createdBy && exam.createdBy.trim().toLowerCase() === 'ai') return true;
    const t = (exam.title || '').toLowerCase();
    return t.includes('(tạo bởi ai)') || t.includes('- tạo bởi ai') || t.startsWith('tạo bởi ai');
  };

  const filteredExamQuestions = examQuestions.filter((q) =>
    q.content.toLowerCase().includes(qSearch.toLowerCase())
  );

  const filteredAvailableQuestions = availableQuestions.filter((q) => {
    const keyword = bSearch.trim().toLowerCase();
    if (!keyword) return true;
    return (
      q.content.toLowerCase().includes(keyword) ||
      (q.optionA || '').toLowerCase().includes(keyword) ||
      (q.optionB || '').toLowerCase().includes(keyword) ||
      (q.optionC || '').toLowerCase().includes(keyword) ||
      (q.optionD || '').toLowerCase().includes(keyword)
    );
  });

  const approveTargetHasValidQuestions =
    Boolean(approveTarget) &&
    (approveTarget?.questionCount ?? 0) >= MIN_QUESTION_COUNT &&
    (approveTarget?.questionCount ?? 0) <= MAX_QUESTION_COUNT;

  const approveTargetHasValidTime =
    Boolean(approveTarget) &&
    (approveTarget?.timeLimit ?? 0) >= MIN_TIME_LIMIT &&
    (approveTarget?.timeLimit ?? 0) <= MAX_TIME_LIMIT;

  const canApproveTarget = approveTargetHasValidQuestions && approveTargetHasValidTime;

  const isPublishedMinQuestionLocked =
    managingExam?.status === 'Published' && examQuestions.length <= MIN_QUESTION_COUNT;

  const isAtMaxQuestions = examQuestions.length >= MAX_QUESTION_COUNT;

  return (
    <AdminLayout>
      <div className="qc-exm-page flex flex-col gap-5">
        {toast && (
          <div className="fixed top-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-96">
            <Toast
              variant={toast.variant}
              message={toast.message}
              duration={4500}
              onClose={() => setToast(null)}
            />
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Quản lý Đề thi
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Tạo, kiểm duyệt và quản lý đề thi (thang điểm {FIXED_TOTAL_SCORE}, thời gian{' '}
              {MIN_TIME_LIMIT}–{MAX_TIME_LIMIT} phút, từ {MIN_QUESTION_COUNT}–{MAX_QUESTION_COUNT}{' '}
              câu hỏi).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={loading}
              className="qc-exm-btn inline-flex items-center justify-center gap-2 px-3.5 py-2.5 bg-surface-card border border-surface-border hover:bg-surface-muted text-slate-700 text-xs sm:text-sm font-semibold rounded-xl shadow-sm disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <RefreshCircleIcon size={18} spinning={loading} />
              <span>Làm mới</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/chatbot')}
              className="qc-exm-btn inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-surface-card border border-teal-200 hover:bg-teal-50 text-teal-800 text-xs sm:text-sm font-bold rounded-xl shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
            >
              <Sparkles size={16} className="text-teal-600" aria-hidden="true" />
              <span>Soạn đề với AI</span>
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="qc-exm-btn inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 bg-primary hover:bg-primary-dark text-white text-xs sm:text-sm font-bold rounded-xl shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <Plus size={16} aria-hidden="true" />
              <span>Tạo đề mới</span>
            </button>
          </div>
        </div>

        {/* Portfolio Glider Tabs */}
        <section aria-label="Phân loại và chuyển khu vực đề thi">
          <GliderTabs<'admin' | 'ai' | 'archived'>
            ariaLabel="Phân loại và chuyển khu vực đề thi"
            value={viewMode === 'archived' ? 'archived' : activeTab}
            onChange={(section) => selectPortfolioSection(section)}
            items={[
              {
                id: 'admin',
                label: 'Đề Admin tạo',
                count: counts.activeAdmin,
                icon: <FileText size={15} />,
                tone: 'primary',
              },
              {
                id: 'ai',
                label: 'Đề Trợ lý AI tạo',
                count: counts.activeAi,
                icon: <Bot size={15} />,
                tone: 'teal',
              },
              {
                id: 'archived',
                label: 'Kho lưu trữ',
                count: counts.archived,
                icon: <Archive size={15} />,
                tone: 'slate',
              },
            ]}
          />
        </section>

        {/* Unified Search & Filters */}
        <div className="bg-surface-card border border-surface-border rounded-2xl p-4 shadow-sm flex flex-col gap-3.5">
          <div className="flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <label htmlFor={searchInputId} className="sr-only">
                Tìm kiếm đề thi theo tên hoặc danh mục
              </label>
              <SearchMagnifierIcon
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                id={searchInputId}
                type="text"
                placeholder={
                  viewMode === 'archived'
                    ? 'Tìm kiếm đề trong kho lưu trữ...'
                    : 'Tìm kiếm đề thi theo tên hoặc mô tả...'
                }
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                }}
                className="qc-exm-control w-full pl-10 pr-9 py-2.5 border border-surface-border rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:bg-surface-card focus:outline-none focus:border-primary bg-surface-bg"
              />
              {search.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    debouncedSearchRef.current = '';
                    setSearch('');
                    setDebouncedSearch('');
                    setCurrentPage(1);
                  }}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <select
                aria-label="Lọc theo danh mục"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="qc-exm-control px-3 py-2 border border-surface-border rounded-xl text-xs font-semibold text-slate-800 bg-surface-bg focus:bg-surface-card focus:outline-none focus:border-primary cursor-pointer"
              >
                <option value="All">Tất cả danh mục</option>
                {allKnownCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                aria-label="Lọc theo cấp độ"
                value={levelFilter}
                onChange={(e) => {
                  setLevelFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="qc-exm-control px-3 py-2 border border-surface-border rounded-xl text-xs font-semibold text-slate-800 bg-surface-bg focus:bg-surface-card focus:outline-none focus:border-primary cursor-pointer"
              >
                <option value="All">Tất cả cấp độ</option>
                {LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>

              {viewMode === 'archived' && (
                <>
                  <select
                    aria-label="Lọc theo số lượt thi"
                    value={attemptFilter}
                    onChange={(e) => {
                      setAttemptFilter(e.target.value as typeof attemptFilter);
                      setCurrentPage(1);
                    }}
                    className="qc-exm-control px-3 py-2 border border-surface-border rounded-xl text-xs font-semibold text-slate-800 bg-surface-bg focus:bg-surface-card focus:outline-none focus:border-primary cursor-pointer"
                  >
                    <option value="all">Tất cả lượt thi</option>
                    <option value="none">Chưa có lượt thi (0 lượt)</option>
                    <option value="has_attempts">Đã có lượt thi</option>
                  </select>

                  <select
                    aria-label="Sắp xếp kho lưu trữ"
                    value={sortOrder}
                    onChange={(e) => {
                      setSortOrder(e.target.value as typeof sortOrder);
                      setCurrentPage(1);
                    }}
                    className="qc-exm-control px-3 py-2 border border-surface-border rounded-xl text-xs font-semibold text-slate-800 bg-surface-bg focus:bg-surface-card focus:outline-none focus:border-primary cursor-pointer"
                  >
                    <option value="created_desc">Mới nhất</option>
                    <option value="created_asc">Cũ nhất</option>
                    <option value="attempts_desc">Nhiều lượt thi nhất</option>
                  </select>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-2.5 border-t border-surface-border">
            {viewMode === 'active' ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Trạng thái:
                </span>
                <GliderTabs<'All' | 'Published' | 'Draft'>
                  ariaLabel="Lọc theo trạng thái đề thi"
                  size="sm"
                  className="!pb-0.5"
                  value={statusFilter}
                  onChange={(nextStatus) => {
                    setStatusFilter(nextStatus);
                    setCurrentPage(1);
                  }}
                  items={[
                    { id: 'All', label: 'Tất cả', tone: 'primary' },
                    { id: 'Published', label: 'Đã đăng', tone: 'primary' },
                    { id: 'Draft', label: 'Bản nháp', tone: 'amber' },
                  ]}
                />
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-xs font-bold text-primary hover:underline px-1.5 py-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    Xóa bộ lọc
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <Archive size={14} className="text-slate-500 shrink-0" aria-hidden="true" />
                <span>
                  Đề lưu trữ bị ẩn khỏi học viên nhưng vẫn bảo toàn lịch sử thi. Chỉ đề có 0 lượt thi mới được xóa vĩnh viễn.
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-xs font-bold text-primary hover:underline"
                  >
                    Xóa bộ lọc
                  </button>
                )}
              </div>
            )}

            <span className="text-xs font-semibold text-slate-600 tabular-nums shrink-0">
              <span className="font-bold text-primary">{totalCount}</span> đề thi
            </span>
          </div>
        </div>

        {/* Exam Cards List */}
        <div className="flex flex-col gap-3">
          {loading ? (
            <div role="status" aria-label="Đang tải danh sách đề thi" className="flex flex-col gap-3">
              <span className="sr-only">Đang tải danh sách đề thi...</span>
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  aria-hidden="true"
                  className="p-4 sm:p-5 border border-surface-border rounded-2xl bg-surface-card shadow-sm"
                >
                  <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
                    <div className="flex-1 min-w-0 space-y-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="qc-exm-skeleton h-5 w-52 sm:w-72 rounded-lg" />
                        <div className="qc-exm-skeleton h-5 w-20 rounded-full" />
                      </div>
                      <div className="qc-exm-skeleton h-3.5 w-3/4 max-w-md rounded-md" />
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <div className="qc-exm-skeleton h-5 w-20 rounded-full" />
                        <div className="qc-exm-skeleton h-5 w-20 rounded-full" />
                        <div className="qc-exm-skeleton h-5 w-16 rounded-full" />
                        <div className="qc-exm-skeleton h-4 w-24 rounded-md" />
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 pt-2 xl:pt-0 border-t xl:border-t-0 border-surface-border">
                      <div className="qc-exm-skeleton h-9 w-24 rounded-xl" />
                      <div className="qc-exm-skeleton h-9 w-24 rounded-xl" />
                      <div className="qc-exm-skeleton h-9 w-9 rounded-xl" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : loadError ? (
            <div
              role="alert"
              className="flex flex-col items-center justify-center py-12 px-4 gap-3 bg-red-50 border border-red-200 rounded-2xl text-center"
            >
              <AlertCircle size={26} className="text-red-600" aria-hidden="true" />
              <p className="text-sm font-semibold text-red-800">{loadError}</p>
              <button
                type="button"
                onClick={() => void refresh()}
                className="px-4 py-2 rounded-xl bg-surface-card border border-red-200 text-xs font-bold text-red-700 hover:bg-red-100 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
              >
                Thử lại
              </button>
            </div>
          ) : exams.length === 0 ? (
            <div className="text-center py-14 px-4 text-slate-600 bg-surface-card border border-dashed border-surface-border rounded-2xl">
              {viewMode === 'archived' ? (
                <>
                  <Archive size={32} className="mx-auto text-slate-400 mb-2.5" aria-hidden="true" />
                  <p className="text-sm font-semibold text-slate-700">
                    Không có đề thi nào trong Kho lưu trữ phù hợp.
                  </p>
                </>
              ) : (
                <>
                  <FileText size={32} className="mx-auto text-slate-400 mb-2.5" aria-hidden="true" />
                  <p className="text-sm font-semibold text-slate-700">
                    {activeTab === 'admin'
                      ? 'Không có đề do Admin tạo phù hợp.'
                      : 'Không có đề do AI tạo phù hợp.'}
                  </p>
                </>
              )}
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-surface-border bg-surface-bg px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <X size={13} aria-hidden="true" />
                  Đặt lại bộ lọc
                </button>
              )}
            </div>
          ) : (
            <>
              {exams.map((exam) => {
                const qCount = exam.questionCount ?? 0;
                const hasKnownAttemptCount = typeof exam.attemptCount === 'number';
                const attempts = exam.attemptCount ?? 0;
                const inProgressAttempts = exam.inProgressAttemptCount ?? 0;
                const totalAssignments = exam.totalAssignmentCount ?? exam.activeAssignmentCount ?? 0;
                const hasAttempts = attempts > 0;
                const hasAssignments = totalAssignments > 0;
                const hasHistory = hasAttempts || hasAssignments;
                const hasValidQuestionCount =
                  qCount >= MIN_QUESTION_COUNT && qCount <= MAX_QUESTION_COUNT;
                const hasValidTimeLimit =
                  exam.timeLimit >= MIN_TIME_LIMIT && exam.timeLimit <= MAX_TIME_LIMIT;
                const isDraftReadyForApproval =
                  exam.status === 'Draft' && hasValidQuestionCount && hasValidTimeLimit;

                const resolvedStatus: 'Draft' | 'Published' | 'Archived' =
                  exam.status === 'Published'
                    ? 'Published'
                    : exam.status === 'Archived'
                      ? 'Archived'
                      : 'Draft';

                let approveBadge: ExamActionMenuBadge | undefined;
                if (exam.status === 'Draft') {
                  if (isDraftReadyForApproval) {
                    approveBadge = { label: 'Sẵn sàng', tone: 'success' };
                  } else if (qCount < MIN_QUESTION_COUNT) {
                    approveBadge = {
                      label: `Thiếu ${MIN_QUESTION_COUNT - qCount} câu`,
                      tone: 'warning',
                    };
                  } else if (qCount > MAX_QUESTION_COUNT) {
                    approveBadge = {
                      label: `Vượt ${qCount - MAX_QUESTION_COUNT} câu`,
                      tone: 'warning',
                    };
                  } else {
                    approveBadge = { label: 'Sai thời lượng', tone: 'warning' };
                  }
                }

                const cleanTitle = stripCreatedByAI(exam.title);
                const isExporting = exportingId === exam.examId;
                const isMenuOpen = openMenuExamId === exam.examId;

                const menuItems: ExamActionMenuItem[] = [];
                const dangerItems: ExamActionMenuItem[] = [];
                let menuFooterNote: string | undefined;

                if (exam.status === 'Draft') {
                  menuItems.push(
                    {
                      id: 'approve',
                      label: 'Duyệt & đăng',
                      description: isDraftReadyForApproval
                        ? 'Xuất bản đề thi cho học viên'
                        : 'Kiểm tra điều kiện trước khi đăng',
                      icon: <ApproveShieldIcon size={20} />,
                      plainIcon: true,
                      tone: 'primary',
                      badge: approveBadge,
                      onSelect: () => {
                        setApproveAccessMode(exam.accessMode === 'Assigned' ? 'Assigned' : 'Public');
                        setApproveTarget(exam);
                      },
                    },
                    {
                      id: 'edit',
                      label: 'Chỉnh sửa',
                      description: 'Cập nhật thông tin & cấu hình đề',
                      icon: <EditPencilIcon size={20} />,
                      plainIcon: true,
                      onSelect: () => openEdit(exam),
                    },
                    {
                      id: 'clone',
                      label: cloningId === exam.examId ? 'Đang nhân bản...' : 'Nhân bản đề',
                      description: 'Tạo bản nháp mới giữ nguyên câu hỏi',
                      icon:
                        cloningId === exam.examId ? (
                          <Loader2 size={15} className="animate-spin text-blue-600" />
                        ) : (
                          <CloneExamIcon size={20} />
                        ),
                      plainIcon: true,
                      tone: 'info',
                      disabled: cloningId !== null,
                      onSelect: () => void handleCloneExam(exam),
                    },
                    {
                      id: 'export',
                      label: isExporting ? 'Đang tải xuống...' : 'Tải xuống Excel',
                      description: 'Xuất danh sách câu hỏi (.xlsx)',
                      icon: isExporting ? (
                        <Loader2 size={15} className="animate-spin text-emerald-600" />
                      ) : (
                        <DownloadCircleIcon size={20} />
                      ),
                      plainIcon: true,
                      disabled: exportingId !== null,
                      onSelect: () => void handleExportExam(exam.examId, exam.title),
                    },
                    {
                      id: 'archive',
                      label: 'Lưu trữ',
                      description: 'Chuyển vào Kho lưu trữ',
                      icon: <ArchiveBoxIcon size={20} />,
                      plainIcon: true,
                      tone: 'warning',
                      onSelect: () => setArchiveTarget(exam),
                    }
                  );
                } else if (exam.status === 'Published') {
                  menuItems.push(
                    {
                      id: 'edit',
                      label: 'Chỉnh sửa',
                      description: 'Cập nhật thông tin & hiển thị',
                      icon: <EditPencilIcon size={20} />,
                      plainIcon: true,
                      onSelect: () => openEdit(exam),
                    },
                    {
                      id: 'clone',
                      label: cloningId === exam.examId ? 'Đang nhân bản...' : 'Nhân bản đề',
                      description: 'Tạo bản nháp mới để sửa hoặc thi lại',
                      icon:
                        cloningId === exam.examId ? (
                          <Loader2 size={15} className="animate-spin text-blue-600" />
                        ) : (
                          <CloneExamIcon size={20} />
                        ),
                      plainIcon: true,
                      tone: 'info',
                      disabled: cloningId !== null,
                      onSelect: () => void handleCloneExam(exam),
                    },
                    {
                      id: 'export',
                      label: isExporting ? 'Đang tải xuống...' : 'Tải xuống Excel',
                      description: 'Xuất danh sách câu hỏi (.xlsx)',
                      icon: isExporting ? (
                        <Loader2 size={15} className="animate-spin text-emerald-600" />
                      ) : (
                        <DownloadCircleIcon size={20} />
                      ),
                      plainIcon: true,
                      disabled: exportingId !== null,
                      onSelect: () => void handleExportExam(exam.examId, exam.title),
                    },
                    {
                      id: 'archive',
                      label: 'Lưu trữ',
                      description: 'Ẩn khỏi học viên, giữ lịch sử',
                      icon: <ArchiveBoxIcon size={20} />,
                      plainIcon: true,
                      tone: 'warning',
                      onSelect: () => setArchiveTarget(exam),
                    }
                  );
                } else if (exam.status === 'Archived') {
                  menuItems.push(
                    {
                      id: 'restore',
                      label: 'Khôi phục về Bản nháp',
                      description: 'Đưa lại vào danh sách hoạt động',
                      icon: <RotateCcw size={14} />,
                      tone: 'info',
                      onSelect: () => setRestoreTarget(exam),
                    },
                    {
                      id: 'clone',
                      label: cloningId === exam.examId ? 'Đang nhân bản...' : 'Nhân bản đề',
                      description: 'Tạo bản nháp mới giữ nguyên câu hỏi',
                      icon:
                        cloningId === exam.examId ? (
                          <Loader2 size={15} className="animate-spin text-blue-600" />
                        ) : (
                          <CloneExamIcon size={20} />
                        ),
                      plainIcon: true,
                      tone: 'info',
                      disabled: cloningId !== null,
                      onSelect: () => void handleCloneExam(exam),
                    },
                    {
                      id: 'export',
                      label: isExporting ? 'Đang tải xuống...' : 'Tải xuống Excel',
                      description: 'Xuất danh sách câu hỏi (.xlsx)',
                      icon: isExporting ? (
                        <Loader2 size={15} className="animate-spin text-emerald-600" />
                      ) : (
                        <DownloadCircleIcon size={20} />
                      ),
                      plainIcon: true,
                      disabled: exportingId !== null,
                      onSelect: () => void handleExportExam(exam.examId, exam.title),
                    }
                  );
                }

                if (!hasHistory) {
                  dangerItems.push({
                    id: 'delete',
                    label: exam.status === 'Archived' ? 'Xóa vĩnh viễn' : 'Xóa đề thi',
                    description: 'Đề chưa có lượt thi nào',
                    icon: <DeleteTrashIcon size={20} />,
                    plainIcon: true,
                    tone: 'danger',
                    onSelect: () => {
                      setDeleteConfirmAck(false);
                      setDeleteTarget(exam);
                    },
                  });
                } else if (exam.status === 'Archived') {
                  if (inProgressAttempts > 0) {
                    dangerItems.push({
                      id: 'delete',
                      label: 'Xóa vĩnh viễn',
                      description: `Đang có ${inProgressAttempts} người làm bài — chưa thể xóa`,
                      icon: <DeleteTrashIcon size={20} />,
                      plainIcon: true,
                      trailingIcon: <MenuItemLockIcon size={13} />,
                      tone: 'danger',
                      disabled: true,
                      onSelect: () => {},
                    });
                  } else {
                    const historySummary =
                      hasAttempts && hasAssignments
                        ? `Xóa kèm ${attempts} lượt thi & ${totalAssignments} đợt giao`
                        : hasAttempts
                          ? `Xóa kèm ${attempts} lượt thi đã kết thúc`
                          : `Xóa kèm ${totalAssignments} đợt giao đề`;
                    dangerItems.push({
                      id: 'delete',
                      label: 'Xóa vĩnh viễn',
                      description: historySummary,
                      icon: <DeleteTrashIcon size={20} />,
                      plainIcon: true,
                      tone: 'danger',
                      onSelect: () => {
                        setDeleteConfirmAck(false);
                        setDeleteTarget(exam);
                      },
                    });
                  }
                } else if (hasKnownAttemptCount || hasAssignments) {
                  const lockedDescription =
                    inProgressAttempts > 0
                      ? `Đang có ${inProgressAttempts} người làm bài — hãy Lưu trữ trước`
                      : hasAttempts
                        ? `Đã có ${attempts} lượt thi — Lưu trữ trước khi xóa`
                        : `Đã có ${totalAssignments} đợt giao — Lưu trữ trước khi xóa`;
                  dangerItems.push({
                    id: 'delete',
                    label: 'Xóa đề thi',
                    description: lockedDescription,
                    icon: <DeleteTrashIcon size={20} />,
                    plainIcon: true,
                    trailingIcon: <MenuItemLockIcon size={13} />,
                    tone: 'danger',
                    disabled: true,
                    onSelect: () => {},
                  });
                } else {
                  menuFooterNote = `Đã có ${attempts} lượt thi · Hãy Lưu trữ trước khi xóa.`;
                }

                return (
                  <article
                    key={exam.examId}
                    className={`qc-exm-card qc-exm-card-clickable p-4 sm:p-5 border border-surface-border rounded-2xl bg-surface-card shadow-sm ${
                      isMenuOpen ? 'is-menu-open' : ''
                    }`}
                  >
                    <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
                      {/* Left Info Zone */}
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-[15px] font-bold text-slate-900 break-words">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuExamId(null);
                                setQuickViewExam(exam);
                              }}
                              aria-label={`Xem nhanh thông tin đề ${cleanTitle}`}
                              className="qc-exm-card-trigger"
                            >
                              {cleanTitle}
                            </button>
                          </h2>
                          <Badge
                            status={
                              exam.status === 'Published'
                                ? 'Published'
                                : exam.status === 'Archived'
                                  ? 'Archived'
                                  : 'Draft'
                            }
                            dot
                            className="qc-exm-badge"
                          />
                          {isAICreated(exam) && (
                            <Badge variant="ai" className="qc-exm-badge">
                              AI
                            </Badge>
                          )}
                        </div>

                        {exam.description && (
                          <p className="text-xs text-slate-600 line-clamp-2 mt-1 leading-relaxed">
                            {exam.description}
                          </p>
                        )}

                        {/* Scannable Spec Pills */}
                        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                          <Badge variant="primary" className="qc-exm-badge">
                            {exam.category || 'Chung'}
                          </Badge>
                          <Badge
                            status={exam.accessMode === 'Assigned' ? 'Assigned' : 'Public'}
                            className="qc-exm-badge"
                          />
                          {exam.accessMode === 'Assigned' && (exam.activeAssignmentCount ?? 0) > 0 && (
                            <Badge variant="info" className="qc-exm-badge">
                              {exam.activeAssignmentCount} đợt giao
                            </Badge>
                          )}
                          <span
                            className={`qc-exm-badge px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${getLevelBadgeStyle(
                              exam.level
                            )}`}
                          >
                            {exam.level}
                          </span>
                          <Badge
                            variant={hasValidQuestionCount ? 'info' : 'danger'}
                            className="qc-exm-badge"
                          >
                            {hasValidQuestionCount
                              ? `${qCount} câu`
                              : qCount > MAX_QUESTION_COUNT
                                ? `${qCount}/${MAX_QUESTION_COUNT} câu`
                                : `${qCount}/${MIN_QUESTION_COUNT} câu`}
                          </Badge>
                          <span className="inline-flex items-center gap-1 text-slate-600 font-medium tabular-nums">
                            <Clock size={12} className="text-slate-400" aria-hidden="true" />
                            {exam.timeLimit} phút
                          </span>
                          <span className="inline-flex items-center gap-1 text-slate-600 font-medium tabular-nums">
                            <Users size={12} className="text-slate-400" aria-hidden="true" />
                            <span className={hasAttempts ? 'text-slate-800 font-semibold' : 'text-slate-400'}>
                              {attempts} lượt thi
                            </span>
                          </span>
                          {inProgressAttempts > 0 && (
                            <Badge variant="warning" className="qc-exm-badge">
                              {inProgressAttempts} đang thi
                            </Badge>
                          )}
                        </div>

                        {/* Secondary Audit Metadata */}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 mt-2">
                          {exam.createdBy && <span>Tạo bởi: {exam.createdBy}</span>}
                          {exam.createdAt && (
                            <span>
                              Ngày tạo: {new Date(exam.createdAt).toLocaleDateString('vi-VN')}
                            </span>
                          )}
                          {exam.status === 'Published' && exam.approvedAt && (
                            <span className="text-emerald-700 font-medium">
                              Duyệt{exam.approvedByName ? ` bởi ${exam.approvedByName}` : ''}:{' '}
                              {new Date(exam.approvedAt).toLocaleDateString('vi-VN')}
                            </span>
                          )}
                        </div>

                        {/* Draft Missing Questions Inline Callout */}
                        {exam.status === 'Draft' && !hasValidQuestionCount && (
                          <div className="mt-3 inline-flex flex-wrap items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-1.5 text-xs text-amber-900">
                            <AlertCircle size={14} className="text-amber-600 shrink-0" aria-hidden="true" />
                            <span>
                              {qCount > MAX_QUESTION_COUNT
                                ? `Vượt tối đa ${MAX_QUESTION_COUNT} câu hỏi — cần gỡ bớt để duyệt.`
                                : `Cần bổ sung thêm ${MIN_QUESTION_COUNT - qCount} câu nữa để đủ điều kiện duyệt đăng.`}
                            </span>
                            <button
                              type="button"
                              onClick={() => openManage(exam)}
                              className="font-bold text-primary-dark hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                            >
                              Bổ sung ngay →
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Right Action Zone: Max 2 primary actions + Overflow Menu */}
                      <div className="flex items-center justify-end gap-2 shrink-0 pt-2.5 xl:pt-0 border-t xl:border-t-0 border-surface-border">
                        {exam.status !== 'Archived' && (
                          <button
                            type="button"
                            onClick={() => openManage(exam)}
                            aria-label={`Quản lý câu hỏi cho đề ${cleanTitle}`}
                            title="Xem và quản lý câu hỏi của đề thi"
                            className="qc-exm-btn qc-exm-btn-primary-soft h-9 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                          >
                            <ListChecks size={15} aria-hidden="true" />
                            <span>Câu hỏi</span>
                          </button>
                        )}

                        {exam.status === 'Published' && (
                          <button
                            type="button"
                            onClick={() => setAssigningExam(exam)}
                            aria-label={`Giao đề ${cleanTitle}`}
                            title="Giao đề thi cho nhóm hoặc học viên"
                            className="qc-exm-btn qc-exm-btn-indigo-soft h-9 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                          >
                            <CalendarClock size={14} aria-hidden="true" />
                            <span>Giao đề</span>
                          </button>
                        )}

                        <ExamActionMenu
                          examTitle={cleanTitle}
                          examStatus={resolvedStatus}
                          isOpen={isMenuOpen}
                          onOpenChange={(nextOpen) =>
                            setOpenMenuExamId(nextOpen ? exam.examId : null)
                          }
                          items={menuItems}
                          dangerItems={dangerItems}
                          footerNote={menuFooterNote}
                          readyIndicator={isDraftReadyForApproval}
                          busy={isExporting}
                        />
                      </div>
                    </div>
                  </article>
                );
              })}

              {/* Pagination Bar */}
              {totalPages > 0 && (
                <div className="flex flex-col sm:flex-row justify-between items-center gap-3 bg-surface-card border border-surface-border rounded-2xl px-4 sm:px-5 py-3.5 shadow-sm">
                  <span className="text-xs text-slate-600 font-medium tabular-nums">
                    Hiển thị {startIndex}–{endIndex} trên {totalCount} đề thi
                  </span>
                  {totalPages > 1 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuExamId(null);
                          setCurrentPage((p) => Math.max(1, p - 1));
                        }}
                        disabled={currentPage <= 1}
                        className="qc-exm-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-surface-border bg-surface-bg text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <ChevronLeft size={14} aria-hidden="true" />
                        Trước
                      </button>
                      <span className="px-2.5 text-xs font-bold text-slate-700 tabular-nums">
                        Trang {currentPage} / {totalPages}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuExamId(null);
                          setCurrentPage((p) => Math.min(totalPages, p + 1));
                        }}
                        disabled={currentPage >= totalPages}
                        className="qc-exm-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-surface-border bg-surface-bg text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        Sau
                        <ChevronRight size={14} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Modal: Create / Edit Exam */}
      <Modal
        isOpen={showModal}
        onClose={() => !saving && setShowModal(false)}
        title={editExam ? 'Chỉnh sửa đề thi' : 'Tạo đề thi mới'}
        subtitle={
          editExam
            ? 'Cập nhật thông tin cấu hình và chế độ hiển thị cho đề thi.'
            : 'Thiết lập thông tin đề thi, chế độ hiển thị và cách khởi tạo câu hỏi.'
        }
        size="3xl"
        bodyClassName="p-5 sm:p-7"
        closeOnBackdrop={!saving}
        closeOnEsc={!saving}
      >
        <form onSubmit={handleSave} noValidate className="flex flex-col gap-5">
          {formError && (
            <div
              role="alert"
              className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-bold text-red-700"
            >
              <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          <div>
            <label
              htmlFor={titleInputId}
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Tên đề thi <span className="text-red-500">*</span>
            </label>
            <textarea
              id={titleInputId}
              required
              maxLength={255}
              rows={2}
              className={`${inputCls} leading-relaxed min-h-[68px] max-h-32 overflow-y-auto resize-y`}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value.replace(/[\r\n]+/g, ' ') })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                }
              }}
              placeholder="Nhập tên đề thi (duy nhất)..."
            />
          </div>

          <div>
            <label
              htmlFor={descInputId}
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Mô tả
            </label>
            <textarea
              id={descInputId}
              className={`${inputCls} leading-relaxed min-h-[112px] max-h-56 overflow-y-auto resize-y`}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Mô tả..."
              rows={4}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor={form.useCustomCategory ? customCategoryInputId : categorySelectId}
                  className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                >
                  Danh mục <span className="text-red-500">*</span>
                </label>
                {allKnownCategories.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        useCustomCategory: !prev.useCustomCategory,
                      }))
                    }
                    className="text-[11px] font-semibold text-primary hover:underline"
                  >
                    {form.useCustomCategory ? 'Chọn từ danh sách' : '+ Nhập mới'}
                  </button>
                )}
              </div>

              {form.useCustomCategory ? (
                <input
                  id={customCategoryInputId}
                  maxLength={50}
                  className={inputCls}
                  value={form.customCategory}
                  onChange={(e) => setForm({ ...form, customCategory: e.target.value })}
                  placeholder="Nhập tên danh mục..."
                />
              ) : (
                <select
                  id={categorySelectId}
                  className={inputCls}
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                >
                  <option value="" disabled hidden>
                    Chọn danh mục...
                  </option>
                  {allKnownCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <span
                id={levelFieldId}
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Cấp độ
              </span>
              <div role="radiogroup" aria-labelledby={levelFieldId} className="grid grid-cols-3 gap-1.5">
                {LEVELS.map((lvl) => {
                  const active = form.level === lvl;
                  const activeCls =
                    lvl === 'Sơ cấp'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : lvl === 'Trung cấp'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-rose-600 text-white border-rose-600';
                  return (
                    <button
                      key={lvl}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setForm({ ...form, level: lvl })}
                      className={`py-2.5 px-2 rounded-xl border text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        active
                          ? `${activeCls} shadow-sm`
                          : 'bg-surface-bg border-surface-border text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {lvl}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={timeInputId}
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Thời gian (phút) <span className="text-red-500">*</span>
              </label>
              <input
                id={timeInputId}
                type="number"
                min={MIN_TIME_LIMIT}
                max={MAX_TIME_LIMIT}
                step={1}
                className={inputCls}
                value={form.timeLimit}
                onChange={(e) => setForm({ ...form, timeLimit: Number(e.target.value) })}
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Từ {MIN_TIME_LIMIT} đến {MAX_TIME_LIMIT} phút.
              </p>
            </div>

            <div>
              <label
                htmlFor={scoreInputId}
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Tổng điểm
              </label>
              <input
                id={scoreInputId}
                type="number"
                readOnly
                disabled
                className={`${inputCls} opacity-75 cursor-not-allowed`}
                value={FIXED_TOTAL_SCORE}
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Chế độ hiển thị (AccessMode)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setForm({ ...form, accessMode: 'Public' })}
                className={`py-3 px-4 rounded-xl border text-sm font-bold text-left transition-all ${
                  form.accessMode === 'Public'
                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                    : 'bg-surface-bg border-surface-border text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div>Công khai (Public)</div>
                <div className={`text-xs font-normal mt-1 ${form.accessMode === 'Public' ? 'text-blue-100' : 'text-slate-500'}`}>
                  Mọi học viên đều thấy khi xuất bản
                </div>
              </button>
              <button
                type="button"
                onClick={() => setForm({ ...form, accessMode: 'Assigned' })}
                className={`py-3 px-4 rounded-xl border text-sm font-bold text-left transition-all ${
                  form.accessMode === 'Assigned'
                    ? 'bg-primary text-white border-primary shadow-sm'
                    : 'bg-surface-bg border-surface-border text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div>Chỉ định (Assigned)</div>
                <div className={`text-xs font-normal mt-1 ${form.accessMode === 'Assigned' ? 'text-white/85' : 'text-slate-500'}`}>
                  Chỉ nhóm / học viên được giao đề
                </div>
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor={statusSelectId}
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Trạng thái
            </label>
            {!editExam ? (
              <div className="px-3.5 py-2.5 border border-amber-200 bg-amber-50 rounded-xl text-sm text-amber-900 font-semibold flex items-center justify-between">
                <span>Bản nháp (Draft)</span>
                <span className="text-[11px] font-medium text-amber-700">
                  Cần duyệt để đăng công khai
                </span>
              </div>
            ) : (
              <>
                <select
                  id={statusSelectId}
                  className={inputCls}
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                >
                  {editExam.status === 'Published' && (
                    <option value="Published">Đã đăng (Published)</option>
                  )}
                  <option value="Draft">Bản nháp (Draft)</option>
                  <option value="Archived">Lưu trữ (Archived)</option>
                </select>
                {editExam.status !== 'Published' && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Để xuất bản công khai, hãy đảm bảo đề ở Bản nháp có đủ {MIN_QUESTION_COUNT}–{MAX_QUESTION_COUNT} câu và dùng thao tác{' '}
                    <strong>Duyệt &amp; đăng</strong> trong menu (⋯) của đề thi.
                  </p>
                )}
              </>
            )}
          </div>

          {!editExam && (
            <div className="p-4 sm:p-5 rounded-2xl border border-primary/20 bg-primary-light/20 space-y-3.5">
              <div className="text-xs font-bold text-primary-dark uppercase tracking-wider">
                Khởi tạo câu hỏi cho đề
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  role="radio"
                  aria-checked={form.questionMode === 'auto'}
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      questionMode: 'auto',
                      questionCount: Math.max(MIN_QUESTION_COUNT, prev.questionCount || MIN_QUESTION_COUNT),
                    }))
                  }
                  className={`flex flex-col items-start gap-1 rounded-xl border p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    form.questionMode === 'auto'
                      ? 'border-primary bg-surface-card ring-2 ring-primary/15 shadow-sm'
                      : 'border-surface-border bg-surface-card/70 hover:bg-surface-card'
                  }`}
                >
                  <span className="text-sm font-bold text-slate-900">Tự động bốc ngẫu nhiên</span>
                  <span className="text-xs text-slate-500 leading-snug">
                    Lấy từ Ngân hàng ({MIN_QUESTION_COUNT}–{MAX_QUESTION_COUNT} câu) theo danh mục &amp; cấp độ
                  </span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={form.questionMode === 'manual'}
                  onClick={() =>
                    setForm((prev) => ({ ...prev, questionMode: 'manual', questionCount: 0 }))
                  }
                  className={`flex flex-col items-start gap-1 rounded-xl border p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    form.questionMode === 'manual'
                      ? 'border-primary bg-surface-card ring-2 ring-primary/15 shadow-sm'
                      : 'border-surface-border bg-surface-card/70 hover:bg-surface-card'
                  }`}
                >
                  <span className="text-sm font-bold text-slate-900">Tạo Bản nháp 0 câu</span>
                  <span className="text-xs text-slate-500 leading-snug">
                    Tự chọn thủ công từng câu hoặc Import Excel sau
                  </span>
                </button>
              </div>

              {form.questionMode === 'auto' && (
                <div>
                  <label
                    htmlFor={qCountInputId}
                    className="block text-xs font-bold text-primary-dark uppercase tracking-wider mb-1.5"
                  >
                    Số lượng câu hỏi tự động
                  </label>
                  <input
                    id={qCountInputId}
                    type="number"
                    min={MIN_QUESTION_COUNT}
                    max={MAX_QUESTION_COUNT}
                    step={1}
                    className={`${inputCls} border-primary/30 bg-surface-card`}
                    value={form.questionCount}
                    onChange={(e) => setForm({ ...form, questionCount: Number(e.target.value) })}
                  />
                  <p className="text-xs text-slate-600 mt-1">
                    Hệ thống ưu tiên câu đúng Danh mục &amp; Cấp độ (từ {MIN_QUESTION_COUNT} đến {MAX_QUESTION_COUNT} câu).
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-4 border-t border-surface-border">
            <button
              type="button"
              disabled={saving}
              onClick={() => setShowModal(false)}
              className="w-full sm:w-auto px-4 py-2.5 border border-surface-border rounded-xl text-sm font-semibold text-slate-700 hover:bg-surface-muted transition-colors disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto px-5 py-2.5 bg-primary hover:bg-primary-dark text-white text-sm font-semibold rounded-xl disabled:opacity-60 inline-flex items-center justify-center gap-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              {saving && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
              <span>{saving ? 'Đang lưu...' : editExam ? 'Cập nhật' : 'Tạo bản nháp'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Manage Questions */}
      <Modal
        isOpen={Boolean(managingExam)}
        onClose={closeManage}
        title={managingExam ? `Quản lý câu hỏi: ${stripCreatedByAI(managingExam.title)}` : ''}
        subtitle="Gán, gỡ hoặc sắp xếp câu hỏi từ Ngân hàng câu hỏi của hệ thống."
        size="5xl"
        bodyClassName="p-0 flex flex-col min-h-0"
      >
        {managingExam && (
          <div className="flex flex-col flex-1 min-h-0">
            {manageError && (
              <div
                role="alert"
                className="m-4 mb-0 flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-red-700"
              >
                <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
                <span>{manageError}</span>
              </div>
            )}

            {hasAttemptLock && (
              <div
                role="status"
                className="mx-4 mt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs font-semibold text-amber-900"
              >
                <div className="flex items-start gap-2">
                  <Lock size={15} className="shrink-0 text-amber-600 mt-0.5" aria-hidden="true" />
                  <span>
                    Đề thi đã có {managingExam.attemptCount} lượt làm bài — danh sách câu hỏi đang ở chế độ chỉ xem để bảo toàn tính nhất quán kết quả.
                  </span>
                </div>
                <button
                  type="button"
                  disabled={cloningId !== null}
                  onClick={() => void handleCloneExam(managingExam, { closeManageOnSuccess: true })}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0 disabled:opacity-50 transition-colors"
                >
                  {cloningId === managingExam.examId ? (
                    <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Copy size={13} aria-hidden="true" />
                  )}
                  <span>Nhân bản đề để sửa câu hỏi</span>
                </button>
              </div>
            )}

            {!loadingQuestions && examQuestions.length < MIN_QUESTION_COUNT && (
              <div className="mx-4 mt-3 flex items-center gap-2 p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs font-semibold text-amber-800">
                <AlertCircle size={15} className="shrink-0 text-amber-600" aria-hidden="true" />
                <span>
                  Đề thi hiện có {examQuestions.length}/{MIN_QUESTION_COUNT} câu. Cần tối thiểu{' '}
                  {MIN_QUESTION_COUNT} câu hỏi mới có thể Duyệt &amp; Đăng.
                </span>
              </div>
            )}

            {!loadingQuestions && isPublishedMinQuestionLocked && (
              <div className="mx-4 mt-3 flex items-center gap-2 p-2.5 bg-blue-50 border border-blue-200 rounded-xl text-xs font-semibold text-blue-800">
                <AlertCircle size={15} className="shrink-0 text-blue-600" aria-hidden="true" />
                <span>
                  Đề thi đã đăng phải có tối thiểu {MIN_QUESTION_COUNT} câu hỏi (không thể gỡ thêm khi đang ở trạng thái Đã đăng).
                </span>
              </div>
            )}

            {!loadingQuestions && examQuestions.length > MAX_QUESTION_COUNT && (
              <div className="mx-4 mt-3 flex items-center gap-2 p-2.5 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-red-700">
                <AlertCircle size={15} className="shrink-0 text-red-600" aria-hidden="true" />
                <span>
                  Đề thi đang vượt giới hạn tối đa ({examQuestions.length}/{MAX_QUESTION_COUNT} câu). Vui lòng gỡ bớt câu hỏi.
                </span>
              </div>
            )}

            {!loadingQuestions && examQuestions.length === MAX_QUESTION_COUNT && (
              <div className="mx-4 mt-3 flex items-center gap-2 p-2.5 bg-blue-50 border border-blue-200 rounded-xl text-xs font-semibold text-blue-800">
                <AlertCircle size={15} className="shrink-0 text-blue-600" aria-hidden="true" />
                <span>
                  Đề thi đã đạt tối đa {MAX_QUESTION_COUNT}/{MAX_QUESTION_COUNT} câu hỏi.
                </span>
              </div>
            )}

            {/* Compact Mode Toggle & Progress Strip */}
            <div className="mx-4 mt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-surface-bg border border-surface-border">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <span className="text-xs font-bold text-slate-700 whitespace-nowrap tabular-nums">
                  Tiến độ đề: {examQuestions.length}/{MAX_QUESTION_COUNT} câu
                </span>
                <div className="h-2 flex-1 max-w-[200px] rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      examQuestions.length > MAX_QUESTION_COUNT
                        ? 'bg-red-500'
                        : examQuestions.length >= MIN_QUESTION_COUNT
                          ? 'bg-emerald-500'
                          : 'bg-amber-500'
                    }`}
                    style={{
                      width: `${Math.min(100, Math.round((examQuestions.length / MAX_QUESTION_COUNT) * 100))}%`,
                    }}
                  />
                </div>
                <span className="hidden md:inline text-[11px] text-slate-500">
                  (Tối thiểu {MIN_QUESTION_COUNT} câu)
                </span>
              </div>

              <button
                type="button"
                aria-pressed={compactManageQuestions}
                onClick={() => setCompactManageQuestions((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  compactManageQuestions
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface-card text-slate-700 border-surface-border hover:bg-slate-100'
                }`}
              >
                {compactManageQuestions ? (
                  <>
                    <Eye size={13} aria-hidden="true" />
                    <span>Hiện đáp án A–D</span>
                  </>
                ) : (
                  <>
                    <EyeOff size={13} aria-hidden="true" />
                    <span>Thu gọn đáp án</span>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 flex-1 min-h-0 mt-3 border-t border-surface-border">
              {/* Left — Câu hỏi trong đề */}
              <div className="border-b lg:border-b-0 lg:border-r border-surface-border flex flex-col min-h-[280px] lg:min-h-0">
                <div className="px-4 py-3 bg-primary-light/50 border-b border-primary/15 shrink-0">
                  <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                    <span className="text-sm font-bold text-primary-dark">Câu hỏi trong đề</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isAtMaxQuestions || isQuestionStructureLocked}
                        onClick={() => setShowExamExcelImport(true)}
                        title={
                          hasAttemptLock
                            ? 'Đề thi đã có lượt làm bài, hãy nhân bản đề để chỉnh sửa'
                            : isAtMaxQuestions
                              ? `Đề thi đã đạt tối đa ${MAX_QUESTION_COUNT} câu hỏi`
                              : 'Import câu hỏi từ file Excel và gắn vào đề'
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-primary/30 text-primary-dark text-xs font-bold hover:bg-primary hover:text-white hover:border-primary disabled:opacity-45 disabled:cursor-not-allowed transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        <FileSpreadsheet size={13} aria-hidden="true" />
                        <span>Import Excel</span>
                      </button>
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                          examQuestions.length >= MIN_QUESTION_COUNT &&
                          examQuestions.length <= MAX_QUESTION_COUNT
                            ? 'bg-primary-light text-primary-dark'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {examQuestions.length}/{MAX_QUESTION_COUNT} câu
                      </span>
                    </div>
                  </div>
                  <div className="relative">
                    <label htmlFor={qSearchInputId} className="sr-only">
                      Tìm câu hỏi trong đề
                    </label>
                    <SearchMagnifierIcon
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      size={16}
                    />
                    <input
                      id={qSearchInputId}
                      type="text"
                      placeholder="Tìm trong đề..."
                      className="w-full pl-9 pr-3 py-2 bg-surface-card border border-surface-border rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                      value={qSearch}
                      onChange={(e) => setQSearch(e.target.value)}
                    />
                  </div>
                </div>

                <div className="overflow-y-auto p-4 flex flex-col gap-3 flex-1 max-h-[45vh] lg:max-h-[58vh]">
                  {loadingQuestions ? (
                    <div className="flex items-center justify-center py-10 gap-2 text-slate-600 text-sm">
                      <Loader2 size={18} className="animate-spin text-primary" aria-hidden="true" />
                      <span>Đang tải...</span>
                    </div>
                  ) : filteredExamQuestions.length === 0 ? (
                    <div className="text-center py-10 text-slate-500 text-sm italic">
                      Chưa có câu hỏi phù hợp trong đề.
                    </div>
                  ) : (
                    filteredExamQuestions.map((q) => {
                      const realIdx = examQuestions.findIndex(
                        (item) => item.questionId === q.questionId
                      );
                      const isSearching = Boolean(qSearch.trim());
                      const disableRemove =
                        busyQuestionId === q.questionId ||
                        isPublishedMinQuestionLocked ||
                        isQuestionStructureLocked;

                      return (
                        <div
                          key={q.questionId}
                          draggable={!isSearching && !isQuestionStructureLocked}
                          onDragStart={(e) => handleDragStart('exam', q.questionId, e)}
                          onDragEnd={() => setDragOverIndex(null)}
                          onDragOver={(e) => handleDragOverItem(realIdx, e)}
                          onDrop={(e) => void handleDropOnItem(realIdx, e)}
                          className={`border rounded-xl bg-surface-card shadow-sm flex flex-col gap-2.5 p-3.5 transition-all ${
                            dragOverIndex === realIdx
                              ? 'ring-2 ring-dashed ring-primary/50 border-primary/40'
                              : 'border-surface-border hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            {!isSearching && !isQuestionStructureLocked && (
                              <span
                                aria-hidden="true"
                                title="Kéo thả để đổi thứ tự"
                                className="mt-1 text-slate-400 cursor-grab active:cursor-grabbing shrink-0"
                              >
                                <GripVertical size={14} />
                              </span>
                            )}
                            <span className="w-6 h-6 rounded-lg bg-primary-light text-primary-dark text-[11px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5 tabular-nums">
                              {realIdx + 1}
                            </span>
                            <div
                              className={`flex-1 min-w-0 text-sm font-semibold text-slate-900 leading-snug break-words ${
                                compactManageQuestions ? 'line-clamp-2' : ''
                              }`}
                            >
                              <QuestionContentRenderer
                                content={q.content}
                                variant={compactManageQuestions ? 'inline' : 'block'}
                              />
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={
                                  isSearching ||
                                  reordering ||
                                  realIdx <= 0 ||
                                  isQuestionStructureLocked
                                }
                                onClick={() => void handleMoveQuestion(realIdx, 'up')}
                                aria-label={`Di chuyển câu ${realIdx + 1} lên trên`}
                                title={
                                  isQuestionStructureLocked
                                    ? 'Đề thi đã khóa chỉnh sửa câu hỏi'
                                    : isSearching
                                      ? 'Xóa từ khóa tìm kiếm để sắp xếp thứ tự'
                                      : 'Di chuyển lên'
                                }
                                className="w-7 h-7 rounded-lg border border-surface-border flex items-center justify-center text-slate-600 hover:text-primary hover:border-primary disabled:opacity-35 disabled:cursor-not-allowed transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                              >
                                <ArrowUp size={13} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={
                                  isSearching ||
                                  reordering ||
                                  realIdx >= examQuestions.length - 1 ||
                                  isQuestionStructureLocked
                                }
                                onClick={() => void handleMoveQuestion(realIdx, 'down')}
                                aria-label={`Di chuyển câu ${realIdx + 1} xuống dưới`}
                                title={
                                  isQuestionStructureLocked
                                    ? 'Đề thi đã khóa chỉnh sửa câu hỏi'
                                    : isSearching
                                      ? 'Xóa từ khóa tìm kiếm để sắp xếp thứ tự'
                                      : 'Di chuyển xuống'
                                }
                                className="w-7 h-7 rounded-lg border border-surface-border flex items-center justify-center text-slate-600 hover:text-primary hover:border-primary disabled:opacity-35 disabled:cursor-not-allowed transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                              >
                                <ArrowDown size={13} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={disableRemove}
                                onClick={() => void handleRemoveQuestion(q.questionId)}
                                aria-label={`Gỡ câu ${realIdx + 1} khỏi đề`}
                                title={
                                  hasAttemptLock
                                    ? 'Đề thi đã có lượt làm bài, không thể gỡ câu hỏi'
                                    : isPublishedMinQuestionLocked
                                      ? `Đề đã đăng phải có tối thiểu ${MIN_QUESTION_COUNT} câu`
                                      : 'Gỡ khỏi đề'
                                }
                                className="w-7 h-7 rounded-lg flex items-center justify-center text-red-600 hover:bg-red-50 disabled:opacity-35 disabled:cursor-not-allowed transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
                              >
                                <Trash2 size={14} aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                          {!compactManageQuestions && (q.optionA || q.optionB) && (
                            <div className="flex flex-col gap-1 ml-1">
                              {q.imageUrl && <QuestionImg url={q.imageUrl} />}
                              <OptionRow letter="A" text={q.optionA} isCorrect={q.correctOption === 'A'} />
                              <OptionRow letter="B" text={q.optionB} isCorrect={q.correctOption === 'B'} />
                              <OptionRow letter="C" text={q.optionC} isCorrect={q.correctOption === 'C'} />
                              <OptionRow letter="D" text={q.optionD} isCorrect={q.correctOption === 'D'} />
                            </div>
                          )}
                          <div className="flex items-center gap-1.5 ml-1 flex-wrap">
                            {q.category && (
                              <span className="text-[10px] font-bold text-slate-600 px-2 py-0.5 bg-slate-100 rounded-full">
                                {q.category}
                              </span>
                            )}
                            {q.level && (
                              <span
                                className={`text-[10px] font-bold border px-2 py-0.5 rounded-full ${getLevelBadgeStyle(
                                  q.level
                                )}`}
                              >
                                {q.level}
                              </span>
                            )}
                            {q.correctOption && (
                              <span className="text-[10px] font-bold text-emerald-800 px-2 py-0.5 bg-emerald-50 rounded-full inline-flex items-center gap-1">
                                <Check size={10} aria-hidden="true" />
                                Đáp án: {q.correctOption}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                  {!isQuestionStructureLocked && (
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverIndex(examQuestions.length);
                      }}
                      onDrop={(e) => void handleDropOnListEnd(e)}
                      className={`h-10 rounded-xl border-2 border-dashed transition-colors shrink-0 flex items-center justify-center text-[11px] text-slate-400 ${
                        dragOverIndex === examQuestions.length
                          ? 'border-primary/50 bg-primary-light/20 text-primary-dark'
                          : 'border-transparent hover:border-primary/30'
                      }`}
                    >
                      Thả câu hỏi vào cuối danh sách
                    </div>
                  )}
                </div>
              </div>

              {/* Right — Ngân hàng câu hỏi */}
              <div className="flex flex-col min-h-[280px] lg:min-h-0 bg-surface-bg/50">
                <div className="px-4 py-3 bg-blue-50/70 border-b border-blue-100 shrink-0 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-blue-800 truncate">
                      Ngân hàng ({bankShowAllCategories ? 'Tất cả danh mục' : managingExam.category})
                    </span>
                    <span className="text-xs font-bold px-2.5 py-0.5 bg-blue-100 text-blue-800 rounded-full shrink-0">
                      {filteredAvailableQuestions.length} câu
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <label htmlFor={bSearchInputId} className="sr-only">
                        Tìm câu hỏi trong ngân hàng
                      </label>
                      <SearchMagnifierIcon
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        size={16}
                      />
                      <input
                        id={bSearchInputId}
                        type="text"
                        placeholder="Tìm theo nội dung hoặc đáp án..."
                        className="w-full pl-9 pr-3 py-2 bg-surface-card border border-surface-border rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/20"
                        value={bSearch}
                        onChange={(e) => setBSearch(e.target.value)}
                      />
                    </div>
                    <select
                      aria-label="Lọc cấp độ ngân hàng"
                      value={bankLevelFilter}
                      onChange={(e) => handleBankFilterChange(e.target.value, bankShowAllCategories)}
                      className="px-2.5 py-2 bg-surface-card border border-surface-border rounded-xl text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                    >
                      <option value="All">Mọi cấp độ</option>
                      {LEVELS.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl}
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-blue-900 font-medium cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={bankShowAllCategories}
                      onChange={(e) => handleBankFilterChange(bankLevelFilter, e.target.checked)}
                      className="accent-blue-600 rounded"
                    />
                    <span>Hiển thị câu hỏi từ tất cả danh mục</span>
                  </label>
                </div>

                <div className="overflow-y-auto p-4 flex flex-col gap-3 flex-1 max-h-[45vh] lg:max-h-[58vh]">
                  {loadingQuestions ? (
                    <div className="flex items-center justify-center py-10 gap-2 text-slate-600 text-sm">
                      <Loader2 size={18} className="animate-spin text-blue-600" aria-hidden="true" />
                      <span>Đang tải...</span>
                    </div>
                  ) : filteredAvailableQuestions.length === 0 ? (
                    <div className="text-center py-10 text-slate-500 text-sm italic">
                      Không tìm thấy câu hỏi phù hợp.
                    </div>
                  ) : (
                    filteredAvailableQuestions.map((q) => (
                      <div
                        key={q.questionId}
                        draggable={
                          busyQuestionId === null &&
                          !isAtMaxQuestions &&
                          !isQuestionStructureLocked
                        }
                        onDragStart={(e) => handleDragStart('bank', q.questionId, e)}
                        onDragEnd={() => setDragOverIndex(null)}
                        className="border border-surface-border rounded-xl bg-surface-card shadow-sm flex flex-col gap-2.5 p-3.5 hover:border-blue-300 transition-all"
                      >
                        <div className="flex items-start gap-2.5">
                          <div
                            className={`flex-1 min-w-0 text-sm font-semibold text-slate-900 leading-snug break-words ${
                              compactManageQuestions ? 'line-clamp-2' : ''
                            }`}
                          >
                            <QuestionContentRenderer
                              content={q.content}
                              variant={compactManageQuestions ? 'inline' : 'block'}
                            />
                          </div>
                          <button
                            type="button"
                            disabled={
                              busyQuestionId === q.questionId ||
                              isAtMaxQuestions ||
                              isQuestionStructureLocked
                            }
                            onClick={() => void handleAddQuestion(q.questionId)}
                            aria-label={`Thêm câu hỏi ${q.questionId} vào đề`}
                            title={
                              hasAttemptLock
                                ? 'Đề thi đã có lượt làm bài, hãy nhân bản đề để thêm câu hỏi'
                                : isAtMaxQuestions
                                  ? `Đề thi đã đạt tối đa ${MAX_QUESTION_COUNT} câu hỏi`
                                  : 'Thêm vào đề'
                            }
                            className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 bg-blue-50 text-blue-700 rounded-lg text-xs font-bold hover:bg-blue-600 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                          >
                            {busyQuestionId === q.questionId ? (
                              <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                            ) : (
                              <Plus size={13} aria-hidden="true" />
                            )}
                            Thêm
                          </button>
                        </div>
                        {!compactManageQuestions && (q.optionA || q.optionB) && (
                          <div className="flex flex-col gap-1">
                            {q.imageUrl && <QuestionImg url={q.imageUrl} />}
                            <OptionRow letter="A" text={q.optionA} isCorrect={q.correctOption === 'A'} />
                            <OptionRow letter="B" text={q.optionB} isCorrect={q.correctOption === 'B'} />
                            <OptionRow letter="C" text={q.optionC} isCorrect={q.correctOption === 'C'} />
                            <OptionRow letter="D" text={q.optionD} isCorrect={q.correctOption === 'D'} />
                          </div>
                        )}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {q.category && (
                            <span className="text-[10px] font-bold text-slate-600 px-2 py-0.5 bg-slate-100 rounded-full">
                              {q.category}
                            </span>
                          )}
                          {q.level && (
                            <span
                              className={`text-[10px] font-bold border px-2 py-0.5 rounded-full ${getLevelBadgeStyle(
                                q.level
                              )}`}
                            >
                              {q.level}
                            </span>
                          )}
                          {q.correctOption && (
                            <span className="text-[10px] font-bold text-emerald-800 px-2 py-0.5 bg-emerald-50 rounded-full inline-flex items-center gap-1">
                              <Check size={10} aria-hidden="true" />
                              Đáp án: {q.correctOption}
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Import Excel trực tiếp vào đề thi */}
      <ExcelQuestionImportModal
        isOpen={Boolean(managingExam) && showExamExcelImport}
        onClose={() => setShowExamExcelImport(false)}
        categories={allKnownCategories}
        defaultCategory={managingExam?.category || ''}
        defaultLevel={managingExam?.level || 'Sơ cấp'}
        examId={managingExam?.examId}
        examTitle={managingExam ? stripCreatedByAI(managingExam.title) : undefined}
        remainingExamSlots={Math.max(0, MAX_QUESTION_COUNT - examQuestions.length)}
        onExamAttemptLocked={(msg) => lockManagingExamInUi(msg)}
        onSuccess={async (res) => {
          if (managingExam) {
            await fetchManageData(managingExam, { silent: true });
          }
          try {
            const catRes = await questionsApi.getCategories();
            if (Array.isArray(catRes.data)) {
              setQuestionCategories(catRes.data as string[]);
            }
          } catch (e) {
            console.error(e);
          }
          setToast({
            message: res.message,
            variant: res.insertedCount > 0 ? 'success' : 'warning',
          });
        }}
      />

      {/* Confirm Dialog: Duyệt & Đăng đề thi */}
      <ConfirmDialog
        isOpen={Boolean(approveTarget)}
        onClose={() => !approving && setApproveTarget(null)}
        onConfirm={() => {
          if (!canApproveTarget) {
            if (approveTarget) {
              const target = approveTarget;
              setApproveTarget(null);
              if (!approveTargetHasValidQuestions) {
                openManage(target);
              } else {
                openEdit(target);
              }
            }
            return;
          }
          return confirmApprove();
        }}
        title={canApproveTarget ? 'Duyệt và đăng đề thi?' : 'Đề thi chưa đủ điều kiện duyệt'}
        description={
          approveTarget ? (
            <div className="space-y-1.5">
              <p>
                Đề thi: <strong>{stripCreatedByAI(approveTarget.title)}</strong>
              </p>
              <ul className="text-xs space-y-1 list-disc pl-4">
                <li
                  className={
                    approveTargetHasValidQuestions
                      ? 'text-emerald-700'
                      : 'text-red-600 font-semibold'
                  }
                >
                  Số câu hỏi: {approveTarget.questionCount ?? 0} câu (quy định {MIN_QUESTION_COUNT}–{MAX_QUESTION_COUNT} câu)
                </li>
                <li
                  className={
                    approveTargetHasValidTime
                      ? 'text-emerald-700'
                      : 'text-red-600 font-semibold'
                  }
                >
                  Thời gian: {approveTarget.timeLimit} phút (quy định {MIN_TIME_LIMIT}–{MAX_TIME_LIMIT} phút)
                </li>
                <li className="text-emerald-700">Tổng điểm: {FIXED_TOTAL_SCORE} điểm</li>
              </ul>
              {canApproveTarget && (
                <div className="pt-2 border-t border-slate-100">
                  <div className="text-xs font-bold text-slate-700 mb-1.5">Chọn chế độ xuất bản:</div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setApproveAccessMode('Public')}
                      className={`px-3 py-2 rounded-lg border text-xs font-bold ${
                        approveAccessMode === 'Public'
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Công khai (Public)
                    </button>
                    <button
                      type="button"
                      onClick={() => setApproveAccessMode('Assigned')}
                      className={`px-3 py-2 rounded-lg border text-xs font-bold ${
                        approveAccessMode === 'Assigned'
                          ? 'bg-primary text-white border-primary'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Chỉ định (Assigned)
                    </button>
                  </div>
                  {approveAccessMode === 'Assigned' && (
                    <p className="text-[11px] text-slate-500 mt-1">
                      Đề thi sẽ không hiển thị công khai và không gửi thông báo toàn hệ thống. Sau khi duyệt, hãy dùng nút <strong>Giao đề</strong> để tạo đợt giao.
                    </p>
                  )}
                </div>
              )}
              {!canApproveTarget && (
                <p className="text-xs text-amber-700 font-medium pt-1">
                  {!approveTargetHasValidQuestions
                    ? (approveTarget.questionCount ?? 0) > MAX_QUESTION_COUNT
                      ? `Đề thi vượt quá giới hạn tối đa ${MAX_QUESTION_COUNT} câu hỏi. Vui lòng gỡ bớt trước khi duyệt đăng.`
                      : `Hãy bổ sung đủ tối thiểu ${MIN_QUESTION_COUNT} câu hỏi trước khi duyệt đăng.`
                    : `Thời gian làm bài phải từ ${MIN_TIME_LIMIT} đến ${MAX_TIME_LIMIT} phút trước khi duyệt đăng.`}
                </p>
              )}
            </div>
          ) : null
        }
        confirmLabel={
          canApproveTarget
            ? 'Duyệt & Đăng'
            : !approveTargetHasValidQuestions
              ? 'Mở Quản lý câu hỏi'
              : 'Mở Sửa thông tin'
        }
        cancelLabel="Đóng"
        variant={canApproveTarget ? 'primary' : 'warning'}
        loading={approving}
      />

      {/* Confirm Dialog: Chuyển vào Kho lưu trữ */}
      <ConfirmDialog
        isOpen={Boolean(archiveTarget)}
        onClose={() => !archiving && setArchiveTarget(null)}
        onConfirm={confirmArchive}
        title="Chuyển đề thi vào Kho lưu trữ?"
        description={
          archiveTarget ? (
            <div className="space-y-2.5">
              <p>
                Đề <strong>{stripCreatedByAI(archiveTarget.title)}</strong> sẽ được chuyển sang trạng thái{' '}
                <strong>Lưu trữ</strong>, ẩn khỏi danh sách đề thi mới và chặn học viên bắt đầu lượt thi mới.
              </p>
              {(archiveTarget.inProgressAttemptCount ?? 0) > 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Hiện có <strong>{archiveTarget.inProgressAttemptCount}</strong> học viên đang làm bài. Họ vẫn có thể hoàn thành bài thi hiện tại; sau khi không còn ai đang làm, bạn có thể xóa vĩnh viễn đề này trong Kho lưu trữ.
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Trong Kho lưu trữ, bạn có thể khôi phục về Bản nháp hoặc xóa vĩnh viễn đề thi khi không có ai đang làm bài.
                </p>
              )}
            </div>
          ) : null
        }
        confirmLabel="Lưu trữ"
        cancelLabel="Hủy"
        variant="warning"
        loading={archiving}
      />

      {/* Confirm Dialog: Khôi phục về Bản nháp */}
      <ConfirmDialog
        isOpen={Boolean(restoreTarget)}
        onClose={() => !restoring && setRestoreTarget(null)}
        onConfirm={confirmRestore}
        title="Khôi phục đề thi về Bản nháp?"
        description={
          restoreTarget ? (
            <p>
              Đề <strong>{stripCreatedByAI(restoreTarget.title)}</strong> sẽ được chuyển từ{' '}
              <strong>Lưu trữ</strong> về <strong>Bản nháp</strong> để tiếp tục chỉnh sửa hoặc duyệt đăng lại. Lịch sử thi cũ vẫn được giữ nguyên.
            </p>
          ) : null
        }
        confirmLabel="Khôi phục về Nháp"
        cancelLabel="Hủy"
        variant="primary"
        loading={restoring}
      />

      {/* Confirm Dialog: Xóa đề thi */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (deleting) return;
          setDeleteTarget(null);
          setDeleteConfirmAck(false);
        }}
        onConfirm={confirmDelete}
        title={isForceDeleteTarget ? 'Xóa vĩnh viễn đề thi và lịch sử?' : 'Xóa đề thi này?'}
        description={
          deleteTarget ? (
            isForceDeleteTarget ? (
              <div className="space-y-3">
                <p>
                  Đề <strong>{stripCreatedByAI(deleteTarget.title)}</strong> đang ở Kho lưu trữ và không có học viên nào đang làm bài.
                </p>
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-900 space-y-1">
                  <p className="font-bold">Dữ liệu sẽ bị xóa vĩnh viễn và không thể khôi phục:</p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {deleteTargetAttempts > 0 && (
                      <li>
                        <strong>{deleteTargetAttempts}</strong> lượt làm bài đã kết thúc (bài làm, đáp án, snapshot và điểm số)
                      </li>
                    )}
                    {deleteTargetAssignments > 0 && (
                      <li>
                        <strong>{deleteTargetAssignments}</strong> đợt giao đề và lịch sử cấp quyền liên quan
                      </li>
                    )}
                    <li>Các thông báo gắn với đề thi này</li>
                  </ul>
                  <p className="pt-1 text-[11px] text-red-800/90">
                    Ngân hàng câu hỏi gốc (QuestionBank) vẫn được giữ nguyên.
                  </p>
                </div>
                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={deleteConfirmAck}
                    onChange={(e) => setDeleteConfirmAck(e.target.checked)}
                    disabled={deleting}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
                  />
                  <span>
                    Tôi hiểu hành động này không thể hoàn tác và đồng ý xóa vĩnh viễn toàn bộ lịch sử liên quan.
                  </span>
                </label>
              </div>
            ) : (
              <div className="space-y-1.5">
                <p>
                  Đề <strong>{stripCreatedByAI(deleteTarget.title)}</strong> (chưa có lượt thi nào) và các liên kết câu hỏi sẽ bị xóa vĩnh viễn.
                </p>
              </div>
            )
          ) : null
        }
        confirmLabel={isForceDeleteTarget ? 'Xóa vĩnh viễn' : 'Xóa đề thi'}
        cancelLabel="Hủy"
        variant="danger"
        loading={deleting}
        confirmDisabled={isForceDeleteTarget && !deleteConfirmAck}
      />
      <ExamAssignmentsModal
        exam={assigningExam}
        onClose={() => setAssigningExam(null)}
        onChanged={() => void refresh()}
        onToast={setToast}
      />
      <ExamQuickViewModal
        exam={quickViewExam}
        onClose={() => setQuickViewExam(null)}
        onEdit={(target) => {
          setQuickViewExam(null);
          openEdit(target);
        }}
        onManageQuestions={(target) => {
          setQuickViewExam(null);
          void openManage(target);
        }}
        onAssign={(target) => {
          setQuickViewExam(null);
          setAssigningExam(target);
        }}
      />
    </AdminLayout>
  );
};

export default AdminExams;

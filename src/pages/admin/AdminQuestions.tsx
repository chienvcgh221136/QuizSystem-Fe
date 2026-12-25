import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import AdminLayout from '../../layouts/AdminLayout';
import { questionsApi, type ForkQuestionPayload } from '../../api/services';
import {
  PlusCircle,
  Edit2,
  Trash2,
  Database,
  X,
  Check,
  Upload,
  FileSpreadsheet,
  Image as ImageIcon,
  Loader2,
  AlertCircle,
  Download,
  Copy,
  Lightbulb,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  LayoutList,
  List,
  ZoomIn,
  Columns2,
  Eye,
  PenLine,
  Lock,
} from 'lucide-react';
import { getImageUrl } from '../../utils/imageUrl';
import {
  Modal,
  ConfirmDialog,
  Toast,
  GliderTabs,
  QuestionContentRenderer,
  RefreshCircleIcon,
  SearchMagnifierIcon,
} from '../../components/ui';
import ExcelQuestionImportModal from '../../components/admin/ExcelQuestionImportModal';
import QuestionFormatToolbar from '../../components/admin/QuestionFormatToolbar';
import QuestionLivePreview from '../../components/admin/QuestionLivePreview';
import {
  applyMarkdownFormat,
  hasFormattingSyntax,
  resolveFormatShortcut,
  type MarkdownFormatAction,
} from '../../utils/markdownInsert';

interface Question {
  questionId: number;
  content: string;
  category: string;
  level: string;
  optionA?: string;
  optionB?: string;
  optionC?: string;
  optionD?: string;
  correctOption?: string;
  explanation?: string;
  imageUrl?: string;
  isDuplicate?: boolean;
  duplicateOfQuestionId?: number | null;
}

type SortOrder = 'newest' | 'oldest';
type ViewMode = 'detailed' | 'compact';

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

const getApiErrorMessage = (err: unknown, fallback: string): string => {
  const axiosErr = err as { response?: { data?: { message?: string } } };
  const msg = axiosErr?.response?.data?.message;
  return typeof msg === 'string' && msg.trim() ? msg : fallback;
};

const QuestionImagePreview: React.FC<{
  url?: string | null;
  alt: string;
  className?: string;
  onZoom?: (src: string, alt: string) => void;
}> = ({
  url,
  alt,
  className = 'max-h-48 rounded-xl border border-surface-border object-contain bg-surface-bg',
  onZoom,
}) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = getImageUrl(url);
  if (!src) return null;

  if (failedSrc === src) {
    return (
      <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs font-medium">
        <AlertCircle size={14} className="shrink-0 text-amber-600" aria-hidden="true" />
        <span>Không tải được ảnh xem trước</span>
      </div>
    );
  }

  if (onZoom) {
    return (
      <button
        type="button"
        onClick={() => onZoom(src, alt)}
        aria-label={`Phóng to ${alt}`}
        className="group/img relative inline-block rounded-xl overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <img
          key={src}
          src={src}
          alt={alt}
          className={className}
          onError={() => setFailedSrc(src)}
        />
        <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-slate-900/75 px-2 py-1 text-[11px] font-semibold text-white opacity-0 transition-opacity group-hover/img:opacity-100">
          <ZoomIn size={12} aria-hidden="true" />
          Phóng to
        </span>
      </button>
    );
  }

  return (
    <img
      key={src}
      src={src}
      alt={alt}
      className={className}
      onError={() => setFailedSrc(src)}
    />
  );
};

const AdminQuestions: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState('All');
  const [selectedLevel, setSelectedLevel] = useState('All');
  const [onlyWithImage, setOnlyWithImage] = useState(false);
  const [onlyMissingExplanation, setOnlyMissingExplanation] = useState(false);
  const [onlyDuplicates, setOnlyDuplicates] = useState(false);
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [viewMode, setViewMode] = useState<ViewMode>('detailed');
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(20);

  const [showModal, setShowModal] = useState(() => searchParams.get('action') === 'create');
  const [editingQ, setEditingQ] = useState<Question | null>(null);
  const [form, setForm] = useState({
    content: '',
    category: '',
    level: 'Sơ cấp',
    options: ['', '', '', ''],
    correctOption: 0,
    explanation: '',
    imageUrl: '',
  });
  const [useCustomCategory, setUseCustomCategory] = useState(false);
  const [customCategory, setCustomCategory] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [lockedForkCandidate, setLockedForkCandidate] = useState<{
    sourceQuestionId: number;
    requiresRetireConfirm: boolean;
    forkError: string;
  } | null>(null);
  const [forking, setForking] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageUploadError, setImageUploadError] = useState('');
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [zoomedImage, setZoomedImage] = useState<{ src: string; alt: string } | null>(null);
  const [editorLayout, setEditorLayout] = useState<'split' | 'edit' | 'preview'>('split');
  const [activeOptionIdx, setActiveOptionIdx] = useState<number>(0);

  const contentTextareaRef = useRef<HTMLTextAreaElement>(null);
  const explanationTextareaRef = useRef<HTMLTextAreaElement>(null);
  const optionInputRefs = useRef<Array<HTMLInputElement | null>>([null, null, null, null]);

  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState<{
    message: string;
    variant: 'success' | 'error' | 'warning' | 'info';
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Question | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [categories, setCategories] = useState<string[]>([]);

  const [showExportModal, setShowExportModal] = useState(false);
  const [exportAll, setExportAll] = useState(true);
  const [exportCat, setExportCat] = useState('All');
  const [exportLevel, setExportLevel] = useState('All');
  const [exporting, setExporting] = useState(false);

  const searchInputId = useId();
  const categoryFilterId = useId();
  const sortSelectId = useId();
  const pageSizeSelectId = useId();
  const contentInputId = useId();
  const categorySelectId = useId();
  const levelFieldId = useId();
  const explanationInputId = useId();

  // Excel import modal state
  const [showExcelImportModal, setShowExcelImportModal] = useState(
    () => searchParams.get('action') === 'import'
  );

  const showToastMessage = (
    message: string,
    variant: 'success' | 'error' | 'warning' | 'info' = 'info'
  ) => {
    setToast({ message, variant });
  };

  const fetchQuestions = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await questionsApi.getAll();
      setQuestions(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      console.error(e);
      setLoadError('Không thể tải danh sách câu hỏi. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      await fetchQuestions();
      try {
        const r = await questionsApi.getCategories();
        const loadedCats = Array.isArray(r.data) ? (r.data as string[]) : [];
        setCategories(loadedCats);
        if (loadedCats.length > 0) {
          setForm((prev) => (prev.category ? prev : { ...prev, category: loadedCats[0] }));
        }
      } catch (e) {
        console.error(e);
      }
    };
    void init();
  }, [fetchQuestions]);

  useEffect(() => {
    if (!searchParams.has('action')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('action');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const trimmedContent = form.content.trim();
    const trimmedCategory = (useCustomCategory ? customCategory : form.category).trim();
    const trimmedOptions = form.options.map((o) => o.trim());

    if (!trimmedContent) {
      setFormError('Vui lòng nhập nội dung câu hỏi.');
      return;
    }
    if (!trimmedCategory) {
      setFormError('Vui lòng chọn hoặc nhập danh mục.');
      return;
    }
    if (trimmedCategory.length > 50) {
      setFormError('Tên danh mục tối đa 50 ký tự.');
      return;
    }
    if (!trimmedOptions[0] || !trimmedOptions[1]) {
      setFormError('Đáp án A và Đáp án B là bắt buộc.');
      return;
    }
    if (!trimmedOptions[form.correctOption]) {
      const letter = String.fromCharCode(65 + form.correctOption);
      setFormError(
        `Đáp án đúng đang chọn là ${letter} nhưng nội dung đáp án ${letter} đang trống.`
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        content: trimmedContent,
        category: trimmedCategory,
        level: form.level,
        optionA: trimmedOptions[0],
        optionB: trimmedOptions[1],
        optionC: trimmedOptions[2] || null,
        optionD: trimmedOptions[3] || null,
        explanation: form.explanation,
        isActive: true,
        scorePerQuestion: 1.0,
        correctOption: String.fromCharCode(65 + form.correctOption),
        // Khi sửa, gửi "" nếu người dùng đã xóa ảnh để backend biết cần xóa ImageUrl cũ (null = giữ nguyên)
        imageUrl: editingQ ? form.imageUrl : form.imageUrl || null,
      };
      if (editingQ) {
        await questionsApi.update(editingQ.questionId, {
          ...payload,
          questionId: editingQ.questionId,
        });
      } else {
        await questionsApi.create(payload);
      }
      setShowModal(false);
      await fetchQuestions();
      const r = await questionsApi.getCategories();
      setCategories(Array.isArray(r.data) ? r.data : []);
      showToastMessage(
        editingQ ? 'Cập nhật câu hỏi thành công.' : 'Thêm câu hỏi mới thành công.',
        'success'
      );
    } catch (err) {
      console.error(err);
      const axiosErr = err as { response?: { status?: number; data?: { code?: string; message?: string } } };
      const msg = getApiErrorMessage(err, 'Có lỗi xảy ra khi lưu câu hỏi.');
      if (
        editingQ &&
        axiosErr?.response?.status === 409 &&
        axiosErr?.response?.data?.code === 'QUESTION_LOCKED_BY_ATTEMPTS'
      ) {
        setLockedForkCandidate({
          sourceQuestionId: editingQ.questionId,
          requiresRetireConfirm: false,
          forkError: '',
        });
        setFormError('');
        showToastMessage(msg, 'warning');
      } else {
        setFormError(msg);
        showToastMessage(msg, 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleForkLockedQuestion = async (retireOriginal: boolean) => {
    if (!lockedForkCandidate || forking) return;

    const trimmedContent = form.content.trim();
    const trimmedCategory = (useCustomCategory ? customCategory : form.category).trim();
    const trimmedOptions = form.options.map((o) => o.trim());

    if (!trimmedContent || !trimmedCategory || !trimmedOptions[0] || !trimmedOptions[1]) {
      setLockedForkCandidate((prev) =>
        prev
          ? { ...prev, forkError: 'Vui lòng nhập đầy đủ nội dung câu hỏi, danh mục và ít nhất đáp án A, B.' }
          : prev
      );
      return;
    }

    const payload: ForkQuestionPayload = {
      content: trimmedContent,
      category: trimmedCategory,
      level: form.level,
      optionA: trimmedOptions[0],
      optionB: trimmedOptions[1],
      optionC: trimmedOptions[2] || null,
      optionD: trimmedOptions[3] || null,
      correctOption: String.fromCharCode(65 + form.correctOption),
      explanation: form.explanation,
      scorePerQuestion: 1.0,
      imageUrl: form.imageUrl,
      retireOriginal,
    };

    setForking(true);
    setLockedForkCandidate((prev) => (prev ? { ...prev, forkError: '' } : prev));
    try {
      const res = await questionsApi.fork(lockedForkCandidate.sourceQuestionId, payload);
      setLockedForkCandidate(null);
      setShowModal(false);
      await fetchQuestions();
      const r = await questionsApi.getCategories();
      setCategories(Array.isArray(r.data) ? r.data : []);
      showToastMessage(
        res.data.retiredOriginal
          ? `Đã tạo câu hỏi mới #${res.data.questionId} và ngừng dùng câu cũ ở ngân hàng (lịch sử đề cũ vẫn bảo toàn).`
          : `Đã tạo câu hỏi mới #${res.data.questionId} trong ngân hàng (câu hỏi gốc được giữ nguyên).`,
        'success'
      );
    } catch (err) {
      console.error(err);
      const axiosErr = err as { response?: { status?: number; data?: { code?: string; message?: string } } };
      const code = axiosErr?.response?.data?.code;
      const msg = getApiErrorMessage(err, 'Không thể tạo câu hỏi mới từ bản sửa.');
      // Luôn giữ nguyên modal, dữ liệu form và lockedForkCandidate khi gặp 409
      setLockedForkCandidate((prev) =>
        prev
          ? {
              ...prev,
              requiresRetireConfirm:
                prev.requiresRetireConfirm || code === 'RETIRE_ORIGINAL_REQUIRED',
              forkError: msg,
            }
          : prev
      );
      showToastMessage(msg, code === 'RETIRE_ORIGINAL_REQUIRED' ? 'warning' : 'error');
    } finally {
      setForking(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await questionsApi.delete(deleteTarget.questionId);
      setDeleteTarget(null);
      await fetchQuestions();
      showToastMessage('Đã xóa câu hỏi khỏi ngân hàng.', 'success');
    } catch (err) {
      console.error(err);
      setDeleteTarget(null);
      showToastMessage(
        getApiErrorMessage(err, 'Không thể xóa câu hỏi. Vui lòng thử lại.'),
        'error'
      );
    } finally {
      setDeleting(false);
    }
  };

  const uploadImageFile = async (file: File) => {
    const allowedExts = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
    const lowerName = file.name.toLowerCase();
    const isImageMime = file.type.startsWith('image/');
    if (!isImageMime && !allowedExts.some((ext) => lowerName.endsWith(ext))) {
      setImageUploadError('Chỉ hỗ trợ ảnh định dạng JPG, PNG, GIF, WEBP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setImageUploadError('Ảnh tối đa 5MB.');
      return;
    }

    setUploadingImage(true);
    setImageUploadError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await questionsApi.uploadImage(fd);
      const imageUrl = res.data?.imageUrl;
      if (typeof imageUrl !== 'string' || !imageUrl.trim()) {
        setImageUploadError('Máy chủ không trả về đường dẫn ảnh hợp lệ.');
        return;
      }
      setForm((f) => ({ ...f, imageUrl }));
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } } };
      setImageUploadError(
        axiosErr.response?.data?.message ||
          'Tải ảnh lên thất bại. Vui lòng kiểm tra file hoặc kết nối.'
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleQuestionImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await uploadImageFile(file);
  };

  const handleImageDrop = async (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDraggingImage(false);
    if (uploadingImage || saving) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await uploadImageFile(file);
    }
  };

  const handleModalPaste = async (e: React.ClipboardEvent<HTMLFormElement>) => {
    if (uploadingImage || saving) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          await uploadImageFile(file);
          return;
        }
      }
    }
  };

  const restoreInputSelection = (
    el: HTMLTextAreaElement | HTMLInputElement | null,
    start: number,
    end: number
  ) => {
    if (!el) return;
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start, end);
    });
  };

  const applyFormatToContent = (action: MarkdownFormatAction) => {
    const el = contentTextareaRef.current;
    const result = applyMarkdownFormat(form.content, el?.selectionStart, el?.selectionEnd, action);
    setForm((prev) => ({ ...prev, content: result.nextValue }));
    restoreInputSelection(el, result.nextSelectionStart, result.nextSelectionEnd);
  };

  const applyFormatToExplanation = (action: MarkdownFormatAction) => {
    const el = explanationTextareaRef.current;
    const result = applyMarkdownFormat(
      form.explanation,
      el?.selectionStart,
      el?.selectionEnd,
      action
    );
    setForm((prev) => ({ ...prev, explanation: result.nextValue }));
    restoreInputSelection(el, result.nextSelectionStart, result.nextSelectionEnd);
  };

  const applyFormatToOption = (idx: number, action: MarkdownFormatAction) => {
    const el = optionInputRefs.current[idx];
    const currentValue = form.options[idx] ?? '';
    const result = applyMarkdownFormat(currentValue, el?.selectionStart, el?.selectionEnd, action);
    setForm((prev) => {
      const nextOptions = [...prev.options];
      nextOptions[idx] = result.nextValue;
      return { ...prev, options: nextOptions };
    });
    restoreInputSelection(el, result.nextSelectionStart, result.nextSelectionEnd);
  };

  const openEdit = (q: Question) => {
    setImageUploadError('');
    setFormError('');
    setLockedForkCandidate(null);
    setActiveOptionIdx(0);
    setEditingQ(q);
    const normalizedCorrect = (q.correctOption || 'A').trim().toUpperCase();
    const correctIdx = Math.max(0, Math.min(3, normalizedCorrect.charCodeAt(0) - 65));
    const hasCategoryInList = Boolean(q.category && categories.includes(q.category));
    setUseCustomCategory(!hasCategoryInList && Boolean(q.category));
    setCustomCategory(!hasCategoryInList ? q.category || '' : '');
    setForm({
      content: q.content,
      category: hasCategoryInList ? q.category : '',
      level: q.level || 'Sơ cấp',
      options: [q.optionA || '', q.optionB || '', q.optionC || '', q.optionD || ''],
      correctOption: correctIdx,
      explanation: q.explanation || '',
      imageUrl: q.imageUrl || '',
    });
    setShowModal(true);
  };

  const openCreate = () => {
    setImageUploadError('');
    setFormError('');
    setLockedForkCandidate(null);
    setActiveOptionIdx(0);
    setEditingQ(null);
    setUseCustomCategory(false);
    setCustomCategory('');
    setForm({
      content: '',
      category: selectedCat !== 'All' ? selectedCat : categories[0] || '',
      level: selectedLevel !== 'All' ? selectedLevel : 'Sơ cấp',
      options: ['', '', '', ''],
      correctOption: 0,
      explanation: '',
      imageUrl: '',
    });
    setShowModal(true);
  };

  const openExcelImportModal = () => {
    setShowExcelImportModal(true);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      let url = `${import.meta.env.VITE_API_URL}/Questions/export?`;
      if (!exportAll) {
        url += `category=${encodeURIComponent(exportCat)}&level=${encodeURIComponent(exportLevel)}`;
        if (search) {
          url += `&search=${encodeURIComponent(search)}`;
        }
      } else {
        url += `category=All&level=All`;
      }

      url += `&t=${new Date().getTime()}`;

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      });

      if (!res.ok) throw new Error('Network response was not ok');
      const blob = await res.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;

      let fileName = 'NganHangCauHoi.xlsx';
      if (!exportAll) {
        const parts = [];
        if (exportCat !== 'All') parts.push(exportCat);
        if (exportLevel !== 'All') parts.push(exportLevel);
        if (search) parts.push(`TimKiem_${search.substring(0, 20)}`);
        if (parts.length > 0) {
          fileName = `${parts.join(' - ')}.xlsx`;
        }
      }
      a.download = fileName;

      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(downloadUrl);
      setShowExportModal(false);
    } catch (e) {
      console.error(e);
      showToastMessage('Có lỗi xảy ra khi xuất Excel.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const openExportModal = () => {
    if (selectedCat !== 'All' || selectedLevel !== 'All' || search) {
      setExportAll(false);
      setExportCat(selectedCat);
      setExportLevel(selectedLevel);
    } else {
      setExportAll(true);
      setExportCat('All');
      setExportLevel('All');
    }
    setShowExportModal(true);
  };

  const summaryStats = useMemo(() => {
    let easy = 0;
    let medium = 0;
    let hard = 0;
    let withImage = 0;
    let missingExplanation = 0;
    let duplicateCount = 0;
    const catCounts: Record<string, number> = {};

    for (const q of questions) {
      if (q.level === 'Sơ cấp') easy += 1;
      else if (q.level === 'Trung cấp') medium += 1;
      else if (q.level === 'Cao cấp') hard += 1;

      if (q.imageUrl) withImage += 1;
      if (!q.explanation || !q.explanation.trim()) missingExplanation += 1;
      if (q.isDuplicate) duplicateCount += 1;

      const cat = q.category?.trim();
      if (cat) {
        catCounts[cat] = (catCounts[cat] || 0) + 1;
      }
    }

    return {
      total: questions.length,
      easy,
      medium,
      hard,
      withImage,
      missingExplanation,
      duplicateCount,
      catCounts,
    };
  }, [questions]);

  const filteredAndSorted = useMemo(() => {
    const qLower = search.trim().toLowerCase();
    const filtered = questions.filter((q) => {
      if (selectedCat !== 'All' && q.category !== selectedCat) return false;
      if (selectedLevel !== 'All' && q.level !== selectedLevel) return false;
      if (onlyWithImage && !q.imageUrl) return false;
      if (onlyMissingExplanation && q.explanation && q.explanation.trim()) return false;
      if (onlyDuplicates && !q.isDuplicate) return false;
      if (!qLower) return true;

      return (
        String(q.questionId).includes(qLower) ||
        q.content.toLowerCase().includes(qLower) ||
        q.category.toLowerCase().includes(qLower) ||
        (q.optionA?.toLowerCase().includes(qLower) ?? false) ||
        (q.optionB?.toLowerCase().includes(qLower) ?? false) ||
        (q.optionC?.toLowerCase().includes(qLower) ?? false) ||
        (q.optionD?.toLowerCase().includes(qLower) ?? false) ||
        (q.explanation?.toLowerCase().includes(qLower) ?? false)
      );
    });

    return [...filtered].sort((a, b) =>
      sortOrder === 'oldest' ? a.questionId - b.questionId : b.questionId - a.questionId
    );
  }, [
    questions,
    search,
    selectedCat,
    selectedLevel,
    onlyWithImage,
    onlyMissingExplanation,
    onlyDuplicates,
    sortOrder,
  ]);

  const exportMatchCount = useMemo(() => {
    if (exportAll) return questions.length;
    const qLower = search.trim().toLowerCase();
    return questions.filter((q) => {
      if (exportCat !== 'All' && q.category !== exportCat) return false;
      if (exportLevel !== 'All' && q.level !== exportLevel) return false;
      if (!qLower) return true;
      return (
        q.content.toLowerCase().includes(qLower) ||
        q.category.toLowerCase().includes(qLower)
      );
    }).length;
  }, [questions, exportAll, exportCat, exportLevel, search]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / itemsPerPage));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedQuestions = filteredAndSorted.slice(
    (safeCurrentPage - 1) * itemsPerPage,
    safeCurrentPage * itemsPerPage
  );
  const startIndex = filteredAndSorted.length === 0 ? 0 : (safeCurrentPage - 1) * itemsPerPage + 1;
  const endIndex = Math.min(safeCurrentPage * itemsPerPage, filteredAndSorted.length);

  const hasActiveFilters =
    search.trim().length > 0 ||
    selectedCat !== 'All' ||
    selectedLevel !== 'All' ||
    onlyWithImage ||
    onlyMissingExplanation ||
    onlyDuplicates;

  const resetFilters = () => {
    setSearch('');
    setSelectedCat('All');
    setSelectedLevel('All');
    setOnlyWithImage(false);
    setOnlyMissingExplanation(false);
    setOnlyDuplicates(false);
    setCurrentPage(1);
  };

  const toggleExpandQuestion = (questionId: number) => {
    setExpandedIds((prev) => ({
      ...prev,
      [questionId]: !prev[questionId],
    }));
  };

  return (
    <AdminLayout>
      <div className="flex flex-col gap-5 sm:gap-6">
        {toast && (
          <div className="fixed top-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-96">
            <Toast
              variant={toast.variant}
              message={toast.message}
              duration={4000}
              onClose={() => setToast(null)}
            />
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Ngân hàng câu hỏi
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Quản lý kho câu hỏi dùng chung, phân loại độ khó và lời giải thích chi tiết.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void fetchQuestions()}
              disabled={loading}
              className="inline-flex items-center gap-2 bg-surface-card text-slate-700 border border-surface-border px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold hover:bg-surface-muted transition-colors shadow-sm disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <RefreshCircleIcon size={18} spinning={loading} />
              <span>Làm mới</span>
            </button>
            <button
              type="button"
              onClick={openExcelImportModal}
              className="inline-flex items-center gap-2 bg-surface-card text-slate-800 border border-surface-border px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold hover:bg-surface-muted transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <FileSpreadsheet size={17} className="text-primary" aria-hidden="true" />
              <span>Import Excel</span>
            </button>
            <button
              type="button"
              onClick={openExportModal}
              className="inline-flex items-center gap-2 bg-surface-card text-slate-800 border border-surface-border px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold hover:bg-surface-muted transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <Download size={17} className="text-primary" aria-hidden="true" />
              <span>Xuất Excel</span>
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 bg-primary text-white px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold hover:bg-primary-dark transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <PlusCircle size={17} aria-hidden="true" />
              <span>Thêm câu hỏi</span>
            </button>
          </div>
        </div>

        {/* Level Glider Tabs */}
        <section aria-label="Lọc câu hỏi theo độ khó">
          <GliderTabs
            ariaLabel="Lọc câu hỏi theo độ khó"
            value={selectedLevel}
            onChange={(nextLevel) => {
              setSelectedLevel(nextLevel);
              setCurrentPage(1);
            }}
            items={[
              {
                id: 'All',
                label: 'Tất cả câu hỏi',
                count: loading ? '...' : summaryStats.total,
                icon: <Database size={14} />,
                tone: 'primary',
              },
              {
                id: 'Sơ cấp',
                label: 'Sơ cấp',
                count: loading ? '...' : summaryStats.easy,
                tone: 'primary',
              },
              {
                id: 'Trung cấp',
                label: 'Trung cấp',
                count: loading ? '...' : summaryStats.medium,
                tone: 'amber',
              },
              {
                id: 'Cao cấp',
                label: 'Cao cấp',
                count: loading ? '...' : summaryStats.hard,
                tone: 'rose',
              },
            ]}
          />
        </section>

        {/* Duplicate Warning Banner */}
        {!loading && summaryStats.duplicateCount > 0 && (
          <div
            role="status"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-2xl border border-rose-200 bg-rose-50/80 text-rose-900 shadow-sm"
          >
            <div className="flex items-start gap-2.5 text-xs sm:text-sm">
              <AlertCircle size={18} className="text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed">
                Phát hiện <strong className="tabular-nums">{summaryStats.duplicateCount}</strong> câu hỏi trùng nội dung trong Ngân hàng câu hỏi. Trợ lý AI tạo đề sẽ tự động loại các câu trùng này khi tính tồn kho và bốc đề.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setOnlyDuplicates((v) => !v);
                setCurrentPage(1);
              }}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                onlyDuplicates
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-white text-rose-700 border-rose-200 hover:bg-rose-100'
              }`}
            >
              <Copy size={13} aria-hidden="true" />
              <span>{onlyDuplicates ? 'Đang lọc câu trùng' : `Lọc ${summaryStats.duplicateCount} câu trùng`}</span>
            </button>
          </div>
        )}

        {/* Unified Filter & View Bar */}
        <div className="bg-surface-card border border-surface-border rounded-2xl p-4 shadow-sm flex flex-col gap-3.5">
          <div className="flex flex-col lg:flex-row lg:items-center gap-3">
            {/* Search */}
            <div className="relative flex-1 min-w-0">
              <label htmlFor={searchInputId} className="sr-only">
                Tìm kiếm nội dung, ID hoặc đáp án câu hỏi
              </label>
              <SearchMagnifierIcon
                className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                size={18}
              />
              <input
                id={searchInputId}
                type="text"
                placeholder="Tìm theo nội dung, ID (#), đáp án hoặc giải thích..."
                className="w-full pl-10 pr-9 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 transition-all"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
              />
              {search.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setCurrentPage(1);
                  }}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Category & Sort */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <div className="flex items-center gap-2">
                <label
                  htmlFor={categoryFilterId}
                  className="text-xs font-semibold text-slate-500 whitespace-nowrap"
                >
                  Danh mục:
                </label>
                <select
                  id={categoryFilterId}
                  value={selectedCat}
                  onChange={(e) => {
                    setSelectedCat(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="px-3 py-2 bg-surface-bg border border-surface-border rounded-xl text-xs font-semibold text-slate-800 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 cursor-pointer max-w-[210px]"
                >
                  <option value="All">Tất cả danh mục ({questions.length})</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat} ({summaryStats.catCounts[cat] ?? 0})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor={sortSelectId}
                  className="text-xs font-semibold text-slate-500 whitespace-nowrap"
                >
                  Sắp xếp:
                </label>
                <select
                  id={sortSelectId}
                  value={sortOrder}
                  onChange={(e) => {
                    setSortOrder(e.target.value as SortOrder);
                    setCurrentPage(1);
                  }}
                  className="px-3 py-2 bg-surface-bg border border-surface-border rounded-xl text-xs font-semibold text-slate-800 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 cursor-pointer"
                >
                  <option value="newest">Mới nhất (ID giảm dần)</option>
                  <option value="oldest">Cũ nhất (ID tăng dần)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Quality Filter Chips + View Mode Switch */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2.5 border-t border-surface-border">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1">
                Lọc nhanh:
              </span>
              <button
                type="button"
                aria-pressed={onlyWithImage}
                onClick={() => {
                  setOnlyWithImage((v) => !v);
                  setCurrentPage(1);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  onlyWithImage
                    ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                    : 'bg-surface-bg text-slate-700 border-surface-border hover:bg-slate-100'
                }`}
              >
                <ImageIcon size={12} aria-hidden="true" />
                <span>Có ảnh</span>
                <span
                  className={`px-1.5 rounded-full text-[10px] font-bold tabular-nums ${
                    onlyWithImage ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'
                  }`}
                >
                  {summaryStats.withImage}
                </span>
              </button>

              <button
                type="button"
                aria-pressed={onlyMissingExplanation}
                onClick={() => {
                  setOnlyMissingExplanation((v) => !v);
                  setCurrentPage(1);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  onlyMissingExplanation
                    ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                    : 'bg-surface-bg text-slate-700 border-surface-border hover:bg-slate-100'
                }`}
              >
                <Lightbulb size={12} aria-hidden="true" />
                <span>Thiếu giải thích</span>
                <span
                  className={`px-1.5 rounded-full text-[10px] font-bold tabular-nums ${
                    onlyMissingExplanation
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/80 text-slate-700'
                  }`}
                >
                  {summaryStats.missingExplanation}
                </span>
              </button>

              {(summaryStats.duplicateCount > 0 || onlyDuplicates) && (
                <button
                  type="button"
                  aria-pressed={onlyDuplicates}
                  onClick={() => {
                    setOnlyDuplicates((v) => !v);
                    setCurrentPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                    onlyDuplicates
                      ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                      : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                  }`}
                >
                  <Copy size={12} aria-hidden="true" />
                  <span>Bị trùng</span>
                  <span
                    className={`px-1.5 rounded-full text-[10px] font-bold tabular-nums ${
                      onlyDuplicates ? 'bg-white/20 text-white' : 'bg-rose-200/70 text-rose-800'
                    }`}
                  >
                    {summaryStats.duplicateCount}
                  </span>
                </button>
              )}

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

            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
              <span className="text-xs font-semibold text-slate-600 tabular-nums">
                <span className="font-bold text-primary">{filteredAndSorted.length}</span> /{' '}
                {questions.length} câu hỏi
              </span>

              <GliderTabs<ViewMode>
                ariaLabel="Chế độ hiển thị danh sách"
                size="sm"
                className="!pb-0.5"
                value={viewMode}
                onChange={(next) => setViewMode(next)}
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
          </div>
        </div>

        {/* Question List */}
        <div className="flex flex-col gap-3.5">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3 bg-surface-card border border-surface-border rounded-2xl text-slate-600">
              <Loader2 size={24} className="animate-spin text-primary" aria-hidden="true" />
              <span className="text-sm font-medium">Đang tải danh sách câu hỏi...</span>
            </div>
          ) : loadError ? (
            <div
              role="alert"
              className="flex flex-col items-center justify-center py-14 px-4 gap-3 bg-red-50 border border-red-200 rounded-2xl text-center"
            >
              <AlertCircle size={28} className="text-red-600" aria-hidden="true" />
              <p className="text-sm font-semibold text-red-800">{loadError}</p>
              <button
                type="button"
                onClick={() => void fetchQuestions()}
                className="px-4 py-2 rounded-xl bg-surface-card border border-red-200 text-xs font-bold text-red-700 hover:bg-red-100 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
              >
                Thử lại
              </button>
            </div>
          ) : filteredAndSorted.length === 0 ? (
            <div className="text-center py-16 px-4 text-slate-600 bg-surface-card border border-dashed border-surface-border rounded-2xl">
              <Database size={32} className="mx-auto text-slate-400 mb-3" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-700">
                Không tìm thấy câu hỏi nào phù hợp.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Thử thay đổi bộ lọc hoặc thêm câu hỏi mới vào ngân hàng.
              </p>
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
              {paginatedQuestions.map((q) => {
                const isCompactCollapsed = viewMode === 'compact' && !expandedIds[q.questionId];
                const hasExplanation = Boolean(q.explanation && q.explanation.trim());

                return (
                  <article
                    key={q.questionId}
                    className={`bg-surface-card border border-surface-border rounded-2xl transition-all shadow-sm hover:border-primary/40 ${
                      isCompactCollapsed ? 'px-4 py-3.5' : 'p-4 sm:p-5'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3 sm:gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2 flex-wrap">
                          <span className="px-2.5 py-0.5 bg-slate-100 text-slate-700 text-[11px] font-bold rounded-full tabular-nums">
                            #{q.questionId}
                          </span>
                          <span className="px-2.5 py-0.5 bg-primary-light text-primary-dark text-[11px] font-bold rounded-full tracking-wide">
                            {q.category}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 border text-[11px] font-bold rounded-full ${getLevelBadgeStyle(
                              q.level
                            )}`}
                          >
                            {q.level}
                          </span>
                          {q.imageUrl && (
                            <span className="px-2.5 py-0.5 bg-teal-50 text-teal-800 border border-teal-200 text-[11px] font-bold rounded-full inline-flex items-center gap-1">
                              <ImageIcon size={11} aria-hidden="true" /> Có ảnh
                            </span>
                          )}
                          {hasExplanation ? (
                            <span className="px-2.5 py-0.5 bg-sky-50 text-sky-700 border border-sky-200 text-[11px] font-semibold rounded-full inline-flex items-center gap-1">
                              <Lightbulb size={11} aria-hidden="true" /> Có giải thích
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 bg-amber-50/70 text-amber-700 border border-amber-200/80 text-[11px] font-semibold rounded-full">
                              Chưa có giải thích
                            </span>
                          )}
                          {q.isDuplicate && (
                            <span
                              className="px-2.5 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold rounded-full inline-flex items-center gap-1"
                              title="Câu hỏi trùng nội dung với câu gốc đã tồn tại trong cùng danh mục"
                            >
                              <Copy size={11} aria-hidden="true" />
                              {q.duplicateOfQuestionId
                                ? `Trùng với #${q.duplicateOfQuestionId}`
                                : 'Bị trùng nội dung'}
                            </span>
                          )}
                        </div>

                        <div
                          role="heading"
                          aria-level={3}
                          className={`text-slate-900 font-bold leading-relaxed break-words ${
                            isCompactCollapsed ? 'text-sm line-clamp-2' : 'text-[15px]'
                          }`}
                        >
                          <QuestionContentRenderer
                            content={q.content}
                            variant={isCompactCollapsed ? 'inline' : 'block'}
                          />
                        </div>

                        {isCompactCollapsed ? (
                          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                            {q.correctOption && (
                              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                                <Check size={13} aria-hidden="true" />
                                Đáp án đúng: <strong>{q.correctOption}</strong>
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => toggleExpandQuestion(q.questionId)}
                              className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                            >
                              <span>Xem chi tiết</span>
                              <ChevronDown size={13} aria-hidden="true" />
                            </button>
                          </div>
                        ) : (
                          <>
                            {q.imageUrl && (
                              <div className="mt-3">
                                <QuestionImagePreview
                                  url={q.imageUrl}
                                  alt={`Ảnh đính kèm câu hỏi ${q.questionId}`}
                                  onZoom={(src, alt) => setZoomedImage({ src, alt })}
                                />
                              </div>
                            )}

                            {(q.optionA || q.optionB) && (
                              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {[
                                  { letter: 'A', text: q.optionA },
                                  { letter: 'B', text: q.optionB },
                                  { letter: 'C', text: q.optionC },
                                  { letter: 'D', text: q.optionD },
                                ]
                                  .filter((o) => o.text)
                                  .map(({ letter, text }) => {
                                    const isCorrect = q.correctOption === letter;
                                    return (
                                      <div
                                        key={letter}
                                        className={`flex items-start gap-2 px-3 py-2 rounded-xl text-xs ${
                                          isCorrect
                                            ? 'bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold'
                                            : 'bg-surface-bg border border-surface-border text-slate-700'
                                        }`}
                                      >
                                        <span
                                          className={`shrink-0 w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center ${
                                            isCorrect
                                              ? 'bg-primary text-white'
                                              : 'bg-slate-200 text-slate-700'
                                          }`}
                                        >
                                          {letter}
                                        </span>
                                        <span className="leading-relaxed break-words flex-1 min-w-0">
                                          <QuestionContentRenderer content={text} variant="inline" />
                                        </span>
                                        {isCorrect && (
                                          <Check
                                            size={13}
                                            className="shrink-0 mt-0.5 text-emerald-600"
                                            aria-hidden="true"
                                          />
                                        )}
                                      </div>
                                    );
                                  })}
                              </div>
                            )}

                            {hasExplanation && (
                              <div className="mt-3 rounded-xl border border-sky-200/80 bg-sky-50/60 px-3.5 py-2.5 flex items-start gap-2 text-xs text-slate-700">
                                <Lightbulb
                                  size={14}
                                  className="shrink-0 mt-0.5 text-sky-600"
                                  aria-hidden="true"
                                />
                                <div className="min-w-0 flex-1 leading-relaxed space-y-1">
                                  <div className="font-bold text-sky-900">Giải thích:</div>
                                  <QuestionContentRenderer content={q.explanation} variant="block" />
                                </div>
                              </div>
                            )}

                            {viewMode === 'compact' && (
                              <button
                                type="button"
                                onClick={() => toggleExpandQuestion(q.questionId)}
                                className="mt-2.5 inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                              >
                                <span>Thu gọn</span>
                                <ChevronUp size={13} aria-hidden="true" />
                              </button>
                            )}
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEdit(q)}
                          aria-label={`Sửa câu hỏi ${q.questionId}`}
                          title="Sửa câu hỏi"
                          className="w-9 h-9 flex items-center justify-center text-blue-700 hover:bg-blue-50 rounded-xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                        >
                          <Edit2 size={16} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(q)}
                          aria-label={`Xóa câu hỏi ${q.questionId}`}
                          title="Xóa câu hỏi"
                          className="w-9 h-9 flex items-center justify-center text-red-600 hover:bg-red-50 rounded-xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
                        >
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}

              {/* Pagination Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-surface-card border border-surface-border rounded-2xl px-4 sm:px-5 py-3.5 shadow-sm">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs font-medium text-slate-600 tabular-nums">
                    Hiển thị {startIndex}–{endIndex} trên {filteredAndSorted.length} câu hỏi
                  </span>
                  <div className="flex items-center gap-1.5">
                    <label
                      htmlFor={pageSizeSelectId}
                      className="text-xs text-slate-500 font-medium"
                    >
                      Mỗi trang:
                    </label>
                    <select
                      id={pageSizeSelectId}
                      value={itemsPerPage}
                      onChange={(e) => {
                        setItemsPerPage(Number(e.target.value));
                        setCurrentPage(1);
                      }}
                      className="px-2 py-1 rounded-lg border border-surface-border bg-surface-bg text-xs font-bold text-slate-800 cursor-pointer focus:outline-none focus:border-primary"
                    >
                      <option value={10}>10</option>
                      <option value={20}>20</option>
                      <option value={50}>50</option>
                    </select>
                  </div>
                </div>

                {totalPages > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safeCurrentPage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-surface-border bg-surface-bg text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronLeft size={14} aria-hidden="true" />
                      Trước
                    </button>
                    <span className="px-2.5 text-xs font-bold text-slate-700 tabular-nums">
                      Trang {safeCurrentPage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safeCurrentPage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-surface-border bg-surface-bg text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                    >
                      Sau
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* ── MODAL: Tạo / Sửa câu hỏi ──────────────────────────────────────── */}
        <Modal
          isOpen={showModal}
          onClose={() => {
            if (!saving && !forking) {
              setShowModal(false);
              setLockedForkCandidate(null);
            }
          }}
          title={editingQ ? `Sửa câu hỏi #${editingQ.questionId}` : 'Tạo câu hỏi mới'}
          subtitle="Hỗ trợ định dạng Markdown, công thức LaTeX và kéo thả / dán ảnh trực tiếp (Ctrl+V)"
          size={editorLayout === 'split' ? '5xl' : '2xl'}
          headerIcon={<Database size={20} aria-hidden="true" />}
          closeOnBackdrop={!saving && !forking}
          closeOnEsc={!saving && !forking}
        >
          <form onSubmit={handleSave} onPaste={handleModalPaste} noValidate className="space-y-4">
            {lockedForkCandidate && editingQ && (
              <div
                role="alert"
                className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-2.5 text-xs text-amber-950"
              >
                <div className="flex items-start gap-2.5">
                  <Lock size={16} className="text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="font-extrabold text-sm text-amber-950">
                      Câu hỏi đang bị khóa
                    </div>
                    <p className="leading-relaxed text-amber-900">
                      Câu hỏi #{editingQ.questionId} đang thuộc đề thi đã có lượt làm bài nên không thể sửa trực tiếp để bảo toàn kết quả cũ. Bạn có thể tạo một <strong>câu hỏi mới trong ngân hàng</strong> từ bản sửa bên dưới (không tự động thay thế các đề cũ):
                    </p>
                    <ul className="list-disc pl-4 space-y-0.5 text-amber-900">
                      <li>Đáp án đúng mới: <strong>{String.fromCharCode(65 + form.correctOption)}</strong></li>
                      <li>Nội dung, phương án và giải thích lấy theo biểu mẫu bạn đang chỉnh sửa.</li>
                      <li>Câu hỏi gốc #{editingQ.questionId} được giữ nguyên nội dung và đáp án cho đề cũ.</li>
                    </ul>
                  </div>
                </div>

                {lockedForkCandidate.forkError && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700 font-semibold">
                    <AlertCircle size={14} className="shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{lockedForkCandidate.forkError}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {!lockedForkCandidate.requiresRetireConfirm ? (
                    <button
                      type="button"
                      disabled={forking}
                      onClick={() => void handleForkLockedQuestion(false)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs disabled:opacity-50 transition-colors"
                    >
                      {forking ? (
                        <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <Copy size={13} aria-hidden="true" />
                      )}
                      <span>Tạo câu hỏi mới từ bản sửa</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={forking}
                        onClick={() => void handleForkLockedQuestion(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs disabled:opacity-50 transition-colors"
                      >
                        {forking ? (
                          <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                        ) : (
                          <Copy size={13} aria-hidden="true" />
                        )}
                        <span>Xác nhận tạo câu mới &amp; ngừng dùng câu cũ ở ngân hàng</span>
                      </button>
                      <button
                        type="button"
                        disabled={forking}
                        onClick={() => void handleForkLockedQuestion(false)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 font-bold text-xs disabled:opacity-50 transition-colors"
                      >
                        <span>Thử lại sau khi đã sửa nội dung/đáp án</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
            {/* Chuyển chế độ Soạn thảo / Song song / Xem trước */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-surface-border/70">
              <span className="text-[11px] font-semibold text-slate-500">
                Phím tắt: <kbd className="px-1 py-0.5 bg-slate-100 border border-slate-200 rounded text-[10px] font-mono text-slate-700">Ctrl+B</kbd> đậm ·{' '}
                <kbd className="px-1 py-0.5 bg-slate-100 border border-slate-200 rounded text-[10px] font-mono text-slate-700">Ctrl+I</kbd> nghiêng ·{' '}
                <kbd className="px-1 py-0.5 bg-slate-100 border border-slate-200 rounded text-[10px] font-mono text-slate-700">Ctrl+E</kbd> code ·{' '}
                <kbd className="px-1 py-0.5 bg-slate-100 border border-slate-200 rounded text-[10px] font-mono text-slate-700">Ctrl+M</kbd> công thức
              </span>
              <div
                role="tablist"
                aria-label="Chế độ hiển thị trình soạn câu hỏi"
                className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 border border-surface-border"
              >
                {(
                  [
                    { id: 'split', label: 'Song song', icon: Columns2 },
                    { id: 'edit', label: 'Soạn thảo', icon: PenLine },
                    { id: 'preview', label: 'Xem trước', icon: Eye },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const active = editorLayout === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setEditorLayout(id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                        active
                          ? 'bg-white text-primary shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon size={12} aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs font-semibold"
              >
                <AlertCircle
                  size={16}
                  className="shrink-0 mt-0.5 text-red-600"
                  aria-hidden="true"
                />
                <span>{formError}</span>
              </div>
            )}

            <div
              className={
                editorLayout === 'split'
                  ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start'
                  : 'space-y-4'
              }
            >
              {/* Cột soạn thảo */}
              <div
                className={`${editorLayout === 'split' ? 'lg:col-span-7' : ''} ${
                  editorLayout === 'preview' ? 'hidden' : 'space-y-4'
                }`}
              >
                <div className="space-y-1.5">
                  <label
                    htmlFor={contentInputId}
                    className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                  >
                    Nội dung câu hỏi
                  </label>
                  <QuestionFormatToolbar
                    mode="block"
                    disabled={saving}
                    showHelpToggle
                    onAction={applyFormatToContent}
                  />
                  <textarea
                    ref={contentTextareaRef}
                    id={contentInputId}
                    required
                    placeholder="Nhập đề bài hoặc câu hỏi... (Hỗ trợ Markdown, mã nguồn và công thức LaTeX như $x^2 + 1$)"
                    className="w-full px-4 py-3 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 transition-all min-h-[115px] font-sans leading-relaxed"
                    value={form.content}
                    onChange={(e) => setForm({ ...form, content: e.target.value })}
                    onKeyDown={(e) => {
                      const action = resolveFormatShortcut(e);
                      if (action) {
                        e.preventDefault();
                        applyFormatToContent(action);
                      }
                    }}
                  />
                </div>

            {/* Ảnh đính kèm câu hỏi */}
            <div>
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                <ImageIcon size={13} aria-hidden="true" /> Ảnh đính kèm (Tùy chọn)
              </span>

              {form.imageUrl ? (
                <div className="border border-surface-border rounded-2xl overflow-hidden bg-surface-bg">
                  <div className="flex items-center justify-center p-4">
                    <QuestionImagePreview
                      url={form.imageUrl}
                      alt="Ảnh đính kèm câu hỏi"
                      className="max-h-56 object-contain rounded-xl"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
                    <label
                      className={`flex-1 min-w-[140px] flex items-center justify-center gap-1.5 py-2.5 bg-primary-light hover:bg-primary/15 border border-primary/25 text-primary-dark rounded-xl text-xs font-bold transition-colors ${
                        uploadingImage || saving ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
                      }`}
                    >
                      {uploadingImage ? (
                        <>
                          <Loader2 size={14} className="animate-spin" aria-hidden="true" /> Đang tải ảnh...
                        </>
                      ) : (
                        <>
                          <Upload size={14} aria-hidden="true" /> Thay ảnh khác
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingImage || saving}
                        className="sr-only"
                        onChange={handleQuestionImageUpload}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={uploadingImage || saving}
                      onClick={() => {
                        setForm((f) => ({ ...f, imageUrl: '' }));
                        setImageUploadError('');
                      }}
                      className="flex items-center gap-1.5 px-3.5 py-2.5 bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 rounded-xl text-xs font-bold transition-colors disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
                    >
                      <X size={13} aria-hidden="true" /> Xóa ảnh
                    </button>
                  </div>
                </div>
              ) : (
                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (!uploadingImage && !saving) setIsDraggingImage(true);
                  }}
                  onDragLeave={() => setIsDraggingImage(false)}
                  onDrop={handleImageDrop}
                  className={`flex flex-col items-center justify-center gap-2 w-full py-6 border-2 border-dashed rounded-2xl transition-all group ${
                    isDraggingImage
                      ? 'border-primary bg-primary-light/50'
                      : 'border-surface-border bg-surface-bg hover:border-primary/50 hover:bg-primary-light/30'
                  } ${uploadingImage ? 'opacity-60 pointer-events-none' : 'cursor-pointer'}`}
                >
                  <div className="w-10 h-10 rounded-xl bg-slate-100 group-hover:bg-primary-light flex items-center justify-center transition-colors">
                    {uploadingImage ? (
                      <Loader2 size={18} className="text-primary animate-spin" aria-hidden="true" />
                    ) : (
                      <Upload
                        size={18}
                        className="text-slate-500 group-hover:text-primary transition-colors"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <div className="text-center px-4">
                    <p className="text-sm font-semibold text-slate-700 group-hover:text-primary transition-colors">
                      {uploadingImage
                        ? 'Đang tải ảnh lên...'
                        : 'Nhấn để chọn ảnh, kéo thả hoặc dán (Ctrl+V)'}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">PNG, JPG, GIF, WEBP tối đa 5MB</p>
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingImage}
                    className="sr-only"
                    onChange={handleQuestionImageUpload}
                  />
                </label>
              )}

              {imageUploadError && (
                <p
                  role="alert"
                  className="mt-2 text-xs font-semibold text-red-600 flex items-center gap-1.5"
                >
                  <AlertCircle size={14} aria-hidden="true" />
                  <span>{imageUploadError}</span>
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor={categorySelectId}
                    className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                  >
                    Danh mục
                  </label>
                  <button
                    type="button"
                    onClick={() => setUseCustomCategory((v) => !v)}
                    className="text-[11px] font-semibold text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
                  >
                    {useCustomCategory ? 'Chọn từ danh sách' : '+ Nhập danh mục mới'}
                  </button>
                </div>
                {useCustomCategory ? (
                  <input
                    id={categorySelectId}
                    type="text"
                    required
                    maxLength={50}
                    placeholder="Nhập tên danh mục mới..."
                    className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                  />
                ) : (
                  <select
                    id={categorySelectId}
                    required
                    className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    <option value="" disabled hidden>
                      Chọn danh mục...
                    </option>
                    {categories.map((c) => (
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
                  Độ khó
                </span>
                <div role="radiogroup" aria-labelledby={levelFieldId} className="grid grid-cols-3 gap-2">
                  {LEVELS.map((lvl) => {
                    const active = form.level === lvl;
                    const activeClasses =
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
                            ? `${activeClasses} shadow-sm`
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

            <fieldset className="space-y-2.5">
              <legend className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Các đáp án (Tích chọn đáp án đúng)
              </legend>
              <QuestionFormatToolbar
                mode="inline"
                disabled={saving}
                targetLabel={`Đáp án ${String.fromCharCode(65 + activeOptionIdx)}`}
                onAction={(action) => applyFormatToOption(activeOptionIdx, action)}
              />
              {form.options.map((opt, idx) => {
                const letter = String.fromCharCode(65 + idx);
                const isSelected = form.correctOption === idx;
                const isActiveField = activeOptionIdx === idx;
                const showInlineMiniPreview =
                  editorLayout === 'edit' && hasFormattingSyntax(opt);
                return (
                  <div
                    key={idx}
                    className={`rounded-xl border transition-all ${
                      isSelected
                        ? 'bg-primary-light/70 border-primary shadow-sm'
                        : isActiveField
                          ? 'bg-surface-card border-primary/50'
                          : 'bg-surface-bg border-surface-border'
                    }`}
                  >
                    <div className="flex items-center gap-3 p-2">
                      <label className="flex items-center cursor-pointer p-1.5">
                        <input
                          type="radio"
                          name="correctOption"
                          checked={isSelected}
                          onChange={() => setForm({ ...form, correctOption: idx })}
                          aria-label={`Chọn ${letter} làm đáp án đúng`}
                          className="w-4 h-4 accent-primary"
                        />
                      </label>
                      <span className="text-xs font-bold text-slate-700 w-4">{letter}</span>
                      <input
                        ref={(el) => {
                          optionInputRefs.current[idx] = el;
                        }}
                        type="text"
                        required={idx < 2 || isSelected}
                        aria-label={`Nội dung đáp án ${letter}`}
                        placeholder={
                          idx < 2
                            ? `Nhập đáp án ${letter}...`
                            : `Nhập đáp án ${letter} (tùy chọn)...`
                        }
                        className="flex-1 min-w-0 bg-transparent border-none text-sm text-slate-900 focus:outline-none placeholder:text-slate-400"
                        value={opt}
                        onFocus={() => setActiveOptionIdx(idx)}
                        onChange={(e) => {
                          const newOpts = [...form.options];
                          newOpts[idx] = e.target.value;
                          setForm({ ...form, options: newOpts });
                        }}
                        onKeyDown={(e) => {
                          const action = resolveFormatShortcut(e);
                          if (action) {
                            e.preventDefault();
                            applyFormatToOption(idx, action);
                          }
                        }}
                      />
                      {isSelected && (
                        <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary text-white text-[10px] font-bold shrink-0">
                          <Check size={10} aria-hidden="true" />
                          Đáp án đúng
                        </span>
                      )}
                    </div>
                    {showInlineMiniPreview && (
                      <div className="px-3.5 pb-2 pt-1 border-t border-surface-border/60 text-xs text-slate-700 flex items-baseline gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0">
                          Hiển thị:
                        </span>
                        <QuestionContentRenderer content={opt} variant="inline" />
                      </div>
                    )}
                  </div>
                );
              })}
            </fieldset>

            <div className="space-y-1.5">
              <label
                htmlFor={explanationInputId}
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
              >
                Giải thích đáp án (Tùy chọn)
              </label>
              <QuestionFormatToolbar
                mode="block"
                disabled={saving}
                onAction={applyFormatToExplanation}
              />
              <textarea
                ref={explanationTextareaRef}
                id={explanationInputId}
                className="w-full px-4 py-3 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 transition-all min-h-[85px] leading-relaxed"
                placeholder="Giải thích tại sao đáp án này đúng... (Hỗ trợ công thức, mã nguồn, bảng và danh sách)"
                value={form.explanation}
                onChange={(e) => setForm({ ...form, explanation: e.target.value })}
                onKeyDown={(e) => {
                  const action = resolveFormatShortcut(e);
                  if (action) {
                    e.preventDefault();
                    applyFormatToExplanation(action);
                  }
                }}
              />
            </div>
              </div>

              {/* Cột Xem trước trực tiếp (Live Preview) */}
              {editorLayout !== 'edit' && (
                <div
                  className={
                    editorLayout === 'split' ? 'lg:col-span-5 lg:sticky lg:top-0' : ''
                  }
                >
                  <QuestionLivePreview
                    content={form.content}
                    options={form.options}
                    correctOption={form.correctOption}
                    explanation={form.explanation}
                    category={useCustomCategory ? customCategory : form.category}
                    level={form.level}
                    imageUrl={form.imageUrl}
                  />
                </div>
              )}
            </div>

            <div className="pt-3 flex flex-col-reverse sm:flex-row gap-2.5">
              <button
                type="button"
                disabled={saving || forking}
                onClick={() => {
                  setShowModal(false);
                  setLockedForkCandidate(null);
                }}
                className="flex-1 py-2.5 px-4 border border-surface-border text-slate-700 font-bold hover:bg-surface-muted rounded-xl transition-colors disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving || forking || uploadingImage}
                className="flex-[2] bg-primary text-white py-2.5 px-5 rounded-xl font-bold hover:bg-primary-dark transition-colors flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                {saving ? (
                  <>
                    <Loader2 size={17} className="animate-spin" aria-hidden="true" /> Đang lưu...
                  </>
                ) : (
                  <>
                    <Check size={18} aria-hidden="true" /> Lưu câu hỏi
                  </>
                )}
              </button>
            </div>
          </form>
        </Modal>

        {/* ── MODAL: Phóng to ảnh câu hỏi ───────────────────────────────────── */}
        <Modal
          isOpen={zoomedImage !== null}
          onClose={() => setZoomedImage(null)}
          title={zoomedImage?.alt || 'Xem ảnh câu hỏi'}
          size="2xl"
        >
          {zoomedImage && (
            <div className="flex items-center justify-center bg-surface-bg rounded-2xl p-4 border border-surface-border">
              <img
                src={zoomedImage.src}
                alt={zoomedImage.alt}
                className="max-h-[70vh] w-auto object-contain rounded-xl"
              />
            </div>
          )}
        </Modal>

        {/* ── MODAL: Import câu hỏi từ file Excel ───────────────────────────── */}
        <ExcelQuestionImportModal
          isOpen={showExcelImportModal}
          onClose={() => setShowExcelImportModal(false)}
          categories={categories}
          defaultCategory={selectedCat !== 'All' ? selectedCat : ''}
          defaultLevel={selectedLevel !== 'All' ? selectedLevel : 'Sơ cấp'}
          onSuccess={async (res) => {
            await fetchQuestions();
            try {
              const r = await questionsApi.getCategories();
              setCategories(Array.isArray(r.data) ? r.data : []);
            } catch (e) {
              console.error(e);
            }
            showToastMessage(res.message, res.insertedCount > 0 ? 'success' : 'warning');
          }}
        />

        {/* ── MODAL: Xuất dữ liệu Excel ─────────────────────────────────────── */}
        <Modal
          isOpen={showExportModal}
          onClose={() => !exporting && setShowExportModal(false)}
          title="Xuất dữ liệu Excel"
          size="md"
          headerIcon={<Download size={18} aria-hidden="true" />}
          closeOnBackdrop={!exporting}
          closeOnEsc={!exporting}
          footer={
            <div className="flex items-center justify-end gap-3 w-full">
              <button
                type="button"
                disabled={exporting}
                onClick={() => setShowExportModal(false)}
                className="px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-200 rounded-xl transition-colors"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={exporting || exportMatchCount === 0}
                onClick={() => void handleExport()}
                className="flex items-center gap-2 px-5 py-2.5 bg-primary hover:bg-primary-dark text-white text-sm font-bold rounded-xl transition-colors disabled:opacity-50"
              >
                {exporting ? (
                  <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Download size={16} aria-hidden="true" />
                )}
                <span>Tải xuống ({exportMatchCount})</span>
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            <label className="flex items-center gap-3 p-3 rounded-xl border border-surface-border cursor-pointer hover:bg-surface-bg transition-colors">
              <input
                type="checkbox"
                checked={exportAll}
                onChange={(e) => setExportAll(e.target.checked)}
                className="w-4 h-4 accent-primary rounded border-surface-border"
              />
              <span className="text-sm font-semibold text-slate-800">
                Xuất tất cả câu hỏi ({questions.length} câu)
              </span>
            </label>

            {!exportAll && (
              <div className="space-y-4 pt-2 border-t border-surface-border">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                    Danh mục
                  </label>
                  <select
                    className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 outline-none focus:border-primary"
                    value={exportCat}
                    onChange={(e) => setExportCat(e.target.value)}
                  >
                    <option value="All">Tất cả danh mục</option>
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                    Độ khó
                  </label>
                  <select
                    className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 outline-none focus:border-primary"
                    value={exportLevel}
                    onChange={(e) => setExportLevel(e.target.value)}
                  >
                    <option value="All">Tất cả mức độ</option>
                    <option value="Sơ cấp">Sơ cấp</option>
                    <option value="Trung cấp">Trung cấp</option>
                    <option value="Cao cấp">Cao cấp</option>
                  </select>
                </div>
              </div>
            )}

            <div className="rounded-xl bg-surface-bg border border-surface-border px-3.5 py-2.5 text-xs text-slate-600 flex items-center justify-between">
              <span>Số câu hỏi khớp điều kiện:</span>
              <span className="font-extrabold text-primary tabular-nums">
                {exportMatchCount} câu hỏi
              </span>
            </div>
          </div>
        </Modal>

        {/* ── CONFIRM DIALOG: Xóa câu hỏi ──────────────────────────────────── */}
        <ConfirmDialog
          isOpen={deleteTarget !== null}
          onClose={() => !deleting && setDeleteTarget(null)}
          onConfirm={confirmDelete}
          title="Xóa câu hỏi khỏi ngân hàng?"
          description={
            deleteTarget ? (
              <div className="space-y-1.5">
                <p>
                  Bạn có chắc chắn muốn xóa câu hỏi{' '}
                  <strong>ID {deleteTarget.questionId}</strong>
                  {deleteTarget.imageUrl ? ' (kèm ảnh đính kèm)' : ''}? Hành động này không thể hoàn
                  tác.
                </p>
                <p className="text-xs text-slate-500 line-clamp-2 italic">
                  &ldquo;
                  <QuestionContentRenderer content={deleteTarget.content} variant="inline" />
                  &rdquo;
                </p>
              </div>
            ) : (
              'Hành động này không thể hoàn tác. Bạn có chắc chắn muốn xóa câu hỏi này?'
            )
          }
          confirmLabel="Xóa câu hỏi"
          cancelLabel="Hủy"
          variant="danger"
          loading={deleting}
        />
      </div>
    </AdminLayout>
  );
};

export default AdminQuestions;

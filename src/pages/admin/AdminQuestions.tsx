import React, { useEffect, useId, useState, useRef } from 'react';
import AdminLayout from '../../layouts/AdminLayout';
import { questionsApi, examsApi } from '../../api/services';
import { PlusCircle, Search, Edit2, Trash2, Filter, Database, X, Check, Upload, FileText, Image, Loader2, AlertCircle, ChevronDown, ChevronUp, Eye, Download } from 'lucide-react';
import { getImageUrl } from '../../utils/imageUrl';
import { Modal, ConfirmDialog, Toast } from '../../components/ui';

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
}

interface ParsedQuestion {
  text: string;
  options: string[];
  answer: string;
  imageUrl?: string;
}

interface ParseResult {
  message: string;
  totalQuestions: number;
  totalImages: number;
  questions: ParsedQuestion[];
}

const AdminQuestions: React.FC = () => {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingQ, setEditingQ] = useState<Question | null>(null);
  const [form, setForm] = useState({
    content: '', category: '', level: 'Sơ cấp',
    options: ['', '', '', ''], correctOption: 0, explanation: '', imageUrl: ''
  });
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageUploadError, setImageUploadError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState<{ message: string; variant: 'success' | 'error' | 'warning' | 'info' } | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCat, setSelectedCat] = useState('All');
  const [selectedLevel, setSelectedLevel] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 20;

  useEffect(() => {
    setCurrentPage(1);
  }, [search, selectedCat, selectedLevel]);

  const [showExportModal, setShowExportModal] = useState(false);
  const [exportAll, setExportAll] = useState(true);
  const [exportCat, setExportCat] = useState('All');
  const [exportLevel, setExportLevel] = useState('All');
  const [exporting, setExporting] = useState(false);

  const searchInputId = useId();
  const contentInputId = useId();
  const categorySelectId = useId();
  const levelSelectId = useId();
  const explanationInputId = useId();
  const importCatId = useId();
  const importLevelId = useId();

  // Import vision states
  const [showImportModal, setShowImportModal] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ParseResult | null>(null);
  const [importError, setImportError] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [importCategory, setImportCategory] = useState('');
  const [importLevel, setImportLevel] = useState('Sơ cấp');
  const [savingImport, setSavingImport] = useState(false);
  const [expandedQuestions, setExpandedQuestions] = useState<Set<number>>(new Set());
  const [checkedQuestions, setCheckedQuestions] = useState<Set<number>>(new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToastMessage = (message: string, variant: 'success' | 'error' | 'warning' | 'info' = 'info') => {
    setToast({ message, variant });
  };

  const fetchQuestions = React.useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await questionsApi.getAll();
      setQuestions(res.data);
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
        setCategories(r.data);
      } catch (e) {
        console.error(e);
      }
    };
    init();
  }, [fetchQuestions]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { options, ...rest } = form;
      const payload = {
        ...rest,
        optionA: options[0], optionB: options[1],
        optionC: options[2], optionD: options[3],
        isActive: true, scorePerQuestion: 1.0,
        correctOption: String.fromCharCode(65 + form.correctOption),
        imageUrl: form.imageUrl || null
      };
      if (editingQ) {
        await questionsApi.update(editingQ.questionId, { ...payload, questionId: editingQ.questionId });
      } else {
        await questionsApi.create(payload);
      }
      setShowModal(false);
      await fetchQuestions();
      const r = await questionsApi.getCategories();
      setCategories(r.data);
      showToastMessage(editingQ ? 'Cập nhật câu hỏi thành công.' : 'Thêm câu hỏi mới thành công.', 'success');
    } catch (e) {
      console.error(e);
      showToastMessage('Có lỗi xảy ra khi lưu câu hỏi.', 'error');
    } finally { setSaving(false); }
  };

  const confirmDelete = async () => {
    if (deleteTargetId === null) return;
    setDeleting(true);
    try {
      await questionsApi.delete(deleteTargetId);
      setDeleteTargetId(null);
      await fetchQuestions();
      showToastMessage('Đã xóa câu hỏi khỏi ngân hàng.', 'success');
    } catch (e) {
      console.error(e);
      showToastMessage('Không thể xóa câu hỏi. Vui lòng thử lại.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleQuestionImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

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
      setForm(f => ({ ...f, imageUrl }));
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } } };
      setImageUploadError(
        axiosErr.response?.data?.message || 'Tải ảnh lên thất bại. Vui lòng kiểm tra file hoặc kết nối.'
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const openEdit = (q: Question) => {
    setImageUploadError('');
    setEditingQ(q);
    setForm({
      content: q.content, category: q.category, level: q.level,
      options: [q.optionA || '', q.optionB || '', q.optionC || '', q.optionD || ''],
      correctOption: (q.correctOption?.charCodeAt(0) ?? 65) - 65,
      explanation: q.explanation || '',
      imageUrl: q.imageUrl || ''
    });
    setShowModal(true);
  };

  const openCreate = () => {
    setImageUploadError('');
    setEditingQ(null);
    setForm({ content: '', category: categories[0] || '', level: 'Sơ cấp', options: ['', '', '', ''], correctOption: 0, explanation: '', imageUrl: '' });
    setShowModal(true);
  };

  const openImportModal = () => {
    setImportError('');
    setShowImportModal(true);
  };


  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    setSelectedFile(f);
    setImportResult(null);
    setImportError('');
  };

  const handleDropFile = (e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer.files[0];
    if (f && (f.name.endsWith('.pdf') || f.name.endsWith('.docx'))) {
      setSelectedFile(f);
      setImportResult(null);
      setImportError('');
    }
  };

  const handleImportScan = async () => {
    if (!selectedFile) return;
    setImporting(true);
    setImportError('');
    setImportResult(null);
    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      const res = await examsApi.parseVisionSmart(fd);
      setImportResult(res.data);
      // Mặc định chọn tất cả câu hỏi
      setCheckedQuestions(new Set(res.data.questions.map((_: ParsedQuestion, i: number) => i)));
    } catch (e: any) {
      setImportError(e.response?.data?.message ?? 'Lỗi kết nối tới server. Vui lòng thử lại.');
      if (e.response?.data?.error) {
        console.error('[Vision Import Error]', e.response.data.error, e.response.data.inner);
      }

    } finally { setImporting(false); }
  };

  const toggleCheck = (idx: number) => {
    setCheckedQuestions(prev => {
      const next = new Set(prev);
      next.has(idx) ? next.delete(idx) : next.add(idx);
      return next;
    });
  };

  const toggleExpand = (idx: number) => {
    setExpandedQuestions(prev => {
      const next = new Set(prev);
      next.has(idx) ? next.delete(idx) : next.add(idx);
      return next;
    });
  };

  const handleSaveImport = async () => {
    if (!importResult || checkedQuestions.size === 0) return;
    setSavingImport(true);
    let saved = 0;
    let failed = 0;
    for (const idx of checkedQuestions) {
      const q = importResult.questions[idx];
      try {
        await questionsApi.create({
          content: q.text,
          optionA: q.options?.[0] ?? '',
          optionB: q.options?.[1] ?? '',
          optionC: q.options?.[2] ?? null,
          optionD: q.options?.[3] ?? null,
          correctOption: q.answer,
          category: importCategory || 'Chưa phân loại',
          level: importLevel,
          isActive: true,
          scorePerQuestion: 1.0,
          imageUrl: q.imageUrl ?? null,
        });
        saved++;
      } catch { failed++; }
    }
    setSavingImport(false);
    await fetchQuestions();
    try {
      const r = await questionsApi.getCategories();
      setCategories(r.data);
    } catch (e) {
      console.error(e);
    }
    showToastMessage(
      `Đã lưu ${saved} câu hỏi vào ngân hàng.${failed > 0 ? ` (${failed} câu thất bại)` : ''}`,
      failed > 0 && saved === 0 ? 'error' : failed > 0 ? 'warning' : 'success'
    );
    setShowImportModal(false);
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

  const filtered = questions.filter(q => {
    const matchSearch = q.content.toLowerCase().includes(search.toLowerCase()) ||
      q.category.toLowerCase().includes(search.toLowerCase());
    const matchCat = selectedCat === 'All' || q.category === selectedCat;
    const matchLevel = selectedLevel === 'All' || q.level === selectedLevel;
    return matchSearch && matchCat && matchLevel;
  });

  const totalPages = Math.ceil(filtered.length / itemsPerPage);
  const paginatedQuestions = filtered.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <AdminLayout>
      <div className="flex flex-col gap-6">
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
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900">Ngân hàng câu hỏi</h1>
            <p className="text-sm text-slate-600 mt-1">Quản lý kho câu hỏi dùng chung cho toàn bộ hệ thống đề thi.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={openImportModal}
              className="flex items-center gap-2 bg-surface-card text-primary border border-primary/30 px-4 py-2.5 rounded-xl text-sm font-bold hover:bg-primary-light transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <Upload size={17} aria-hidden="true" />
              Import từ file (AI)
            </button>
            <button
              type="button"
              onClick={openExportModal}
              className="flex items-center gap-2 bg-surface-card text-primary border border-primary/30 px-4 py-2.5 rounded-xl text-sm font-bold hover:bg-primary-light transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <Download size={17} aria-hidden="true" />
              Xuất Excel
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl text-sm font-bold hover:bg-primary-dark transition-colors shadow-lg shadow-primary/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <PlusCircle size={17} aria-hidden="true" />
              Thêm câu hỏi
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col gap-3.5">
          <div className="bg-surface-card border border-surface-border rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 shadow-sm">
            <div className="relative flex-1 min-w-0">
              <label htmlFor={searchInputId} className="sr-only">Tìm kiếm nội dung câu hỏi hoặc danh mục</label>
              <Search aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" size={17} />
              <input
                id={searchInputId}
                type="text"
                placeholder="Tìm kiếm nội dung câu hỏi..."
                className="w-full pl-10 pr-4 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 transition-all"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-600 font-medium shrink-0">
              <Filter size={16} aria-hidden="true" />
              <span className="text-primary font-bold">{filtered.length}</span> / {questions.length} câu hỏi
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <span className="text-xs font-bold text-slate-600 uppercase tracking-wider mr-1 shrink-0">Danh mục:</span>
            {['All', ...categories].map(cat => (
              <button
                type="button"
                key={cat}
                onClick={() => setSelectedCat(cat)}
                aria-pressed={selectedCat === cat}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors border focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                  selectedCat === cat
                    ? 'bg-primary text-white border-primary shadow-sm'
                    : 'bg-surface-card text-slate-700 border-surface-border hover:border-primary/40 hover:text-primary'
                }`}
              >
                {cat === 'All' ? 'Tất cả' : cat}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <span className="text-xs font-bold text-slate-600 uppercase tracking-wider mr-1 shrink-0">Độ khó:</span>
            {['All', 'Sơ cấp', 'Trung cấp', 'Cao cấp'].map(lvl => (
              <button
                type="button"
                key={lvl}
                onClick={() => setSelectedLevel(lvl)}
                aria-pressed={selectedLevel === lvl}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors border focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                  selectedLevel === lvl
                    ? 'bg-primary text-white border-primary shadow-sm'
                    : 'bg-surface-card text-slate-700 border-surface-border hover:border-primary/40 hover:text-primary'
                }`}
              >
                {lvl === 'All' ? 'Tất cả' : lvl}
              </button>
            ))}
          </div>
        </div>

        {/* Question List */}
        <div className="grid grid-cols-1 gap-4">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3 bg-surface-card border border-surface-border rounded-2xl text-slate-600">
              <Loader2 size={24} className="animate-spin text-primary" aria-hidden="true" />
              <span className="text-sm font-medium">Đang tải danh sách câu hỏi...</span>
            </div>
          ) : loadError ? (
            <div role="alert" className="flex flex-col items-center justify-center py-14 px-4 gap-3 bg-red-50 border border-red-200 rounded-2xl text-center">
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
          ) : filtered.length === 0 ? (
            <div className="text-center py-16 px-4 text-slate-600 bg-surface-card border border-dashed border-surface-border rounded-2xl">
              <Database size={32} className="mx-auto text-slate-400 mb-3" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-700">Không tìm thấy câu hỏi nào phù hợp.</p>
              <p className="text-xs text-slate-500 mt-1">Thử thay đổi bộ lọc hoặc thêm câu hỏi mới vào ngân hàng.</p>
            </div>
          ) : (
            <>
              {paginatedQuestions.map(q => (
                <div key={q.questionId} className="bg-surface-card border border-surface-border rounded-2xl p-4 sm:p-5 hover:border-primary/40 transition-all shadow-sm group">
                  <div className="flex items-start justify-between gap-3 sm:gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-2.5 flex-wrap">
                        <span className="px-2.5 py-0.5 bg-slate-100 text-slate-700 text-[11px] font-bold rounded-full">ID: {q.questionId}</span>
                        <span className="px-2.5 py-0.5 bg-primary-light text-primary-dark text-[11px] font-bold rounded-full uppercase tracking-wider">{q.category}</span>
                        <span className="px-2.5 py-0.5 bg-blue-50 text-blue-700 text-[11px] font-bold rounded-full uppercase tracking-wider">{q.level}</span>
                        {q.imageUrl && (
                          <span className="px-2.5 py-0.5 bg-teal-50 text-teal-800 border border-teal-200 text-[11px] font-bold rounded-full inline-flex items-center gap-1">
                            <Image size={11} aria-hidden="true" /> Có ảnh
                          </span>
                        )}
                      </div>
                      <h3 className="text-slate-900 font-bold leading-relaxed break-words">{q.content}</h3>
                      {/* Hiển thị ảnh đính kèm câu hỏi (nếu có) */}
                      {q.imageUrl && (
                        <div className="mt-3">
                          <img
                            src={getImageUrl(q.imageUrl)!}
                            alt={`Ảnh đính kèm câu hỏi ${q.questionId}`}
                            className="max-h-48 rounded-xl border border-surface-border object-contain bg-surface-bg"
                            onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                          />
                        </div>
                      )}

                      {/* Đáp án */}
                      {(q.optionA || q.optionB) && (
                        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {[
                            { letter: 'A', text: q.optionA },
                            { letter: 'B', text: q.optionB },
                            { letter: 'C', text: q.optionC },
                            { letter: 'D', text: q.optionD },
                          ].filter(o => o.text).map(({ letter, text }) => {
                            const isCorrect = q.correctOption === letter;
                            return (
                              <div key={letter} className={`flex items-start gap-2 px-3 py-2 rounded-xl text-xs ${
                                isCorrect
                                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold'
                                  : 'bg-surface-bg border border-surface-border text-slate-700'
                              }`}>
                                <span className={`shrink-0 w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center ${
                                  isCorrect ? 'bg-primary text-white' : 'bg-slate-200 text-slate-700'
                                }`}>{letter}</span>
                                <span className="leading-relaxed break-words">{text}</span>
                              </div>
                            );
                          })}
                        </div>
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
                        onClick={() => setDeleteTargetId(q.questionId)}
                        aria-label={`Xóa câu hỏi ${q.questionId}`}
                        title="Xóa câu hỏi"
                        className="w-9 h-9 flex items-center justify-center text-red-600 hover:bg-red-50 rounded-xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}

              {totalPages > 1 && (
                <div className="flex justify-center items-center gap-6 mt-4 pt-4 border-t border-surface-border">
                  <button
                    type="button"
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="text-sm font-medium text-primary hover:text-primary-dark disabled:text-slate-300 transition-colors"
                  >
                    Trang trước
                  </button>
                  <span className="text-sm text-slate-600 font-medium">
                    Hiển thị trang {currentPage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="text-sm font-medium text-primary hover:text-primary-dark disabled:text-slate-300 transition-colors"
                  >
                    Trang sau
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* ── MODAL: Tạo / Sửa câu hỏi ──────────────────────────────────────── */}
        <Modal
          isOpen={showModal}
          onClose={() => !saving && setShowModal(false)}
          title={editingQ ? 'Sửa câu hỏi' : 'Tạo câu hỏi mới'}
          size="2xl"
          headerIcon={<Database size={20} aria-hidden="true" />}
          closeOnBackdrop={!saving}
          closeOnEsc={!saving}
        >
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label htmlFor={contentInputId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Nội dung câu hỏi
              </label>
              <textarea
                id={contentInputId}
                required
                className="w-full px-4 py-3 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 transition-all min-h-[100px]"
                value={form.content}
                onChange={e => setForm({ ...form, content: e.target.value })}
              />
            </div>

            {/* Ảnh đính kèm câu hỏi */}
            <div>
              <span className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Image size={13} aria-hidden="true" /> Ảnh đính kèm (Tùy chọn)
              </span>

              {form.imageUrl ? (
                /* Đang có ảnh — hiển thị preview + nút thay/xóa */
                <div className="border border-surface-border rounded-2xl overflow-hidden bg-surface-bg">
                  <div className="flex items-center justify-center p-4">
                    <img
                      src={getImageUrl(form.imageUrl)!}
                      alt="Ảnh đính kèm câu hỏi"
                      className="max-h-56 object-contain rounded-xl"
                      onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
                    <label
                      className={`flex-1 min-w-[140px] flex items-center justify-center gap-1.5 py-2.5 bg-primary-light hover:bg-primary/15 border border-primary/25 text-primary-dark rounded-xl text-xs font-bold transition-colors ${
                        uploadingImage ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
                      }`}
                    >
                      {uploadingImage ? (
                        <><Loader2 size={14} className="animate-spin" aria-hidden="true" /> Đang tải ảnh...</>
                      ) : (
                        <><Upload size={14} aria-hidden="true" /> Thay ảnh khác</>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingImage}
                        className="sr-only"
                        onChange={handleQuestionImageUpload}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={uploadingImage}
                      onClick={() => { setForm({ ...form, imageUrl: '' }); setImageUploadError(''); }}
                      className="flex items-center gap-1.5 px-3.5 py-2.5 bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 rounded-xl text-xs font-bold transition-colors disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
                    >
                      <X size={13} aria-hidden="true" /> Xóa ảnh
                    </button>
                  </div>
                </div>
              ) : (
                /* Chưa có ảnh — vùng chọn file */
                <label
                  className={`flex flex-col items-center justify-center gap-2 w-full py-7 border-2 border-dashed border-surface-border rounded-2xl bg-surface-bg hover:border-primary/50 hover:bg-primary-light/30 transition-all group ${
                    uploadingImage ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-slate-100 group-hover:bg-primary-light flex items-center justify-center transition-colors">
                    {uploadingImage ? (
                      <Loader2 size={18} className="text-primary animate-spin" aria-hidden="true" />
                    ) : (
                      <Upload size={18} className="text-slate-500 group-hover:text-primary transition-colors" aria-hidden="true" />
                    )}
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-semibold text-slate-700 group-hover:text-primary transition-colors">
                      {uploadingImage ? 'Đang tải ảnh lên...' : 'Nhấn để chọn ảnh'}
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
                <p role="alert" className="mt-2 text-xs font-semibold text-red-600 flex items-center gap-1.5">
                  <AlertCircle size={14} aria-hidden="true" />
                  <span>{imageUploadError}</span>
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor={categorySelectId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Danh mục
                </label>
                <select
                  id={categorySelectId}
                  required
                  className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                  value={form.category}
                  onChange={e => setForm({ ...form, category: e.target.value })}
                >
                  <option value="">-- Chọn danh mục --</option>
                  {categories.map(c => <option key={c} value={c}>{c}</option>)}
                  <option value="New">+ Thêm danh mục mới...</option>
                </select>
                {form.category === 'New' && (
                  <input
                    type="text"
                    aria-label="Nhập tên danh mục mới"
                    placeholder="Nhập tên danh mục mới..."
                    className="w-full mt-2 px-3.5 py-2 bg-surface-card border border-primary rounded-xl text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
                    autoFocus
                    onBlur={e => {
                      if (e.target.value) {
                        setForm({ ...form, category: e.target.value });
                        if (!categories.includes(e.target.value)) setCategories([...categories, e.target.value]);
                      } else setForm({ ...form, category: '' });
                    }}
                  />
                )}
              </div>
              <div>
                <label htmlFor={levelSelectId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Độ khó
                </label>
                <select
                  id={levelSelectId}
                  className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                  value={form.level}
                  onChange={e => setForm({ ...form, level: e.target.value })}
                >
                  <option>Sơ cấp</option><option>Trung cấp</option><option>Cao cấp</option>
                </select>
              </div>
            </div>

            <fieldset className="space-y-2.5">
              <legend className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Các đáp án (Tích chọn đáp án đúng)
              </legend>
              {form.options.map((opt, idx) => {
                const letter = String.fromCharCode(65 + idx);
                return (
                  <div
                    key={idx}
                    className={`flex items-center gap-3 p-2 rounded-xl border transition-all ${
                      form.correctOption === idx
                        ? 'bg-primary-light/70 border-primary shadow-sm'
                        : 'bg-surface-bg border-surface-border'
                    }`}
                  >
                    <label className="flex items-center cursor-pointer p-1.5">
                      <input
                        type="radio"
                        name="correctOption"
                        checked={form.correctOption === idx}
                        onChange={() => setForm({ ...form, correctOption: idx })}
                        aria-label={`Chọn ${letter} làm đáp án đúng`}
                        className="w-4 h-4 accent-primary"
                      />
                    </label>
                    <span className="text-xs font-bold text-slate-600 w-4">{letter}</span>
                    <input
                      type="text"
                      required
                      aria-label={`Nội dung đáp án ${letter}`}
                      placeholder={`Nhập đáp án ${letter}...`}
                      className="flex-1 min-w-0 bg-transparent border-none text-sm text-slate-900 focus:outline-none placeholder:text-slate-400"
                      value={opt}
                      onChange={e => {
                        const newOpts = [...form.options];
                        newOpts[idx] = e.target.value;
                        setForm({ ...form, options: newOpts });
                      }}
                    />
                  </div>
                );
              })}
            </fieldset>

            <div>
              <label htmlFor={explanationInputId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Giải thích đáp án (Tùy chọn)
              </label>
              <textarea
                id={explanationInputId}
                className="w-full px-4 py-3 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 transition-all min-h-[80px]"
                placeholder="Giải thích tại sao đáp án này đúng..."
                value={form.explanation}
                onChange={e => setForm({ ...form, explanation: e.target.value })}
              />
            </div>

            <div className="pt-3 flex flex-col-reverse sm:flex-row gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => setShowModal(false)}
                className="flex-1 py-2.5 px-4 border border-surface-border text-slate-700 font-bold hover:bg-surface-muted rounded-xl transition-colors disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving || uploadingImage}
                className="flex-[2] bg-primary text-white py-2.5 px-5 rounded-xl font-bold hover:bg-primary-dark transition-colors flex items-center justify-center gap-2 shadow-lg shadow-primary/15 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                {saving ? (
                  <><Loader2 size={17} className="animate-spin" aria-hidden="true" /> Đang lưu...</>
                ) : (
                  <><Check size={18} aria-hidden="true" /> Lưu câu hỏi</>
                )}
              </button>
            </div>
          </form>
        </Modal>

        {/* ── MODAL: Import từ file PDF/Word ──────────────────────────────────── */}
        <Modal
          isOpen={showImportModal}
          onClose={() => !importing && !savingImport && setShowImportModal(false)}
          title="Import câu hỏi từ file"
          subtitle="AI sẽ đọc file và trích xuất câu hỏi + hình ảnh tự động"
          size="2xl"
          headerIcon={<Upload size={20} aria-hidden="true" />}
          closeOnBackdrop={!importing && !savingImport}
          closeOnEsc={!importing && !savingImport}
          footer={
            importResult ? (
              <>
                <button
                  type="button"
                  disabled={savingImport}
                  onClick={() => setShowImportModal(false)}
                  className="w-full sm:w-auto px-5 py-2.5 border border-surface-border text-slate-700 font-bold hover:bg-surface-muted rounded-xl transition-colors text-sm disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleSaveImport}
                  disabled={savingImport || checkedQuestions.size === 0}
                  className="w-full sm:w-auto bg-primary text-white py-2.5 px-6 rounded-xl font-bold hover:bg-primary-dark disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 shadow-lg shadow-primary/15 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  {savingImport
                    ? <><Loader2 size={16} className="animate-spin" aria-hidden="true" /> Đang lưu...</>
                    : <><Check size={16} aria-hidden="true" /> Lưu {checkedQuestions.size} câu hỏi vào ngân hàng</>}
                </button>
              </>
            ) : undefined
          }
        >
          <div className="space-y-5">
            {/* Upload zone */}
            {!importResult && (
              <>
                <button
                  type="button"
                  className={`w-full border-2 border-dashed rounded-2xl p-6 sm:p-8 text-center cursor-pointer transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                    selectedFile
                      ? 'border-primary bg-primary-light/40'
                      : 'border-surface-border hover:border-primary/50 hover:bg-primary-light/20'
                  }`}
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={e => e.preventDefault()}
                  onDrop={handleDropFile}
                >
                  <input ref={fileInputRef} type="file" accept=".pdf,.docx" className="hidden" onChange={handleFileSelect} />
                  {selectedFile ? (
                    <div className="flex flex-col items-center gap-2">
                      <div className="w-12 h-12 rounded-2xl bg-primary-light text-primary flex items-center justify-center">
                        <FileText size={24} aria-hidden="true" />
                      </div>
                      <p className="font-bold text-slate-900 break-all">{selectedFile.name}</p>
                      <p className="text-sm text-slate-600">{(selectedFile.size / 1024).toFixed(0)} KB</p>
                      <p className="text-xs font-semibold text-primary">Nhấn để đổi file</p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-14 h-14 rounded-2xl bg-surface-muted text-slate-500 flex items-center justify-center">
                        <Upload size={26} aria-hidden="true" />
                      </div>
                      <div>
                        <p className="font-bold text-slate-800">Kéo thả hoặc nhấn để chọn file</p>
                        <p className="text-sm text-slate-500 mt-1">Hỗ trợ PDF, DOCX — Tối đa 20MB</p>
                      </div>
                    </div>
                  )}
                </button>

                {/* Metadata */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor={importCatId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Danh mục cho câu hỏi
                    </label>
                    <select
                      id={importCatId}
                      className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                      value={importCategory}
                      onChange={e => setImportCategory(e.target.value)}
                    >
                      <option value="">Chưa phân loại</option>
                      {categories.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor={importLevelId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Độ khó
                    </label>
                    <select
                      id={importLevelId}
                      className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                      value={importLevel}
                      onChange={e => setImportLevel(e.target.value)}
                    >
                      <option>Sơ cấp</option><option>Trung cấp</option><option>Cao cấp</option>
                    </select>
                  </div>
                </div>

                {/* Error */}
                {importError && (
                  <div role="alert" className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-2xl text-red-800 text-sm font-medium">
                    <AlertCircle size={18} className="shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
                    <span>{importError}</span>
                  </div>
                )}

                {/* Scan button */}
                <button
                  type="button"
                  onClick={handleImportScan}
                  disabled={!selectedFile || importing}
                  className="w-full py-3.5 bg-primary text-white font-bold rounded-xl hover:bg-primary-dark disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 shadow-lg shadow-primary/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  {importing ? (
                    <><Loader2 size={18} className="animate-spin" aria-hidden="true" /> AI đang đọc file... (có thể mất 1-3 phút)</>
                  ) : (
                    <><Eye size={18} aria-hidden="true" /> Quét file bằng AI Vision</>
                  )}
                </button>
              </>
            )}

            {/* Results */}
            {importResult && (
              <div className="space-y-4">
                {/* Summary bar */}
                <div className="flex items-center gap-3 p-4 bg-emerald-50 border border-emerald-200 rounded-2xl">
                  <Check size={20} className="text-emerald-700 shrink-0" aria-hidden="true" />
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-emerald-900 text-sm">{importResult.message}</p>
                    <p className="text-xs text-emerald-800 mt-0.5">
                      {importResult.totalImages > 0 && `${importResult.totalImages} hình ảnh đã lưu vào server • `}
                      Đã chọn {checkedQuestions.size}/{importResult.totalQuestions} câu để lưu
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setImportResult(null)}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded px-1"
                  >
                    Quét lại
                  </button>
                </div>

                {/* Select all toggle */}
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 cursor-pointer text-sm font-bold text-slate-700">
                    <input
                      type="checkbox"
                      checked={checkedQuestions.size === importResult.questions.length}
                      onChange={() => {
                        if (checkedQuestions.size === importResult.questions.length) {
                          setCheckedQuestions(new Set());
                        } else {
                          setCheckedQuestions(new Set(importResult.questions.map((_, i) => i)));
                        }
                      }}
                      className="w-4 h-4 accent-primary rounded"
                    />
                    Chọn tất cả
                  </label>
                </div>

                {/* Question cards */}
                <div className="space-y-3">
                  {importResult.questions.map((q, idx) => (
                    <div
                      key={idx}
                      className={`border rounded-2xl overflow-hidden transition-all ${
                        checkedQuestions.has(idx)
                          ? 'border-primary/40 bg-primary-light/25'
                          : 'border-surface-border bg-surface-card'
                      }`}
                    >
                      <div className="flex items-start gap-3 p-4">
                        <input
                          type="checkbox"
                          checked={checkedQuestions.has(idx)}
                          onChange={() => toggleCheck(idx)}
                          aria-label={`Chọn câu hỏi ${idx + 1}`}
                          className="mt-1 w-4 h-4 accent-primary rounded shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <span className="text-xs font-bold text-slate-600">Câu {idx + 1}</span>
                            {q.imageUrl && (
                              <span className="px-2 py-0.5 bg-teal-50 text-teal-800 border border-teal-200 text-[11px] font-bold rounded-full inline-flex items-center gap-1">
                                <Image size={10} aria-hidden="true" /> Có ảnh
                              </span>
                            )}
                            <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[11px] font-bold rounded-full">
                              Đáp án: {q.answer}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-slate-900 leading-relaxed break-words">{q.text}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleExpand(idx)}
                          aria-label={expandedQuestions.has(idx) ? `Thu gọn câu ${idx + 1}` : `Xem chi tiết câu ${idx + 1}`}
                          aria-expanded={expandedQuestions.has(idx)}
                          className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-surface-muted shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                        >
                          {expandedQuestions.has(idx) ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                        </button>
                      </div>

                      {/* Expanded: ảnh + đáp án */}
                      {expandedQuestions.has(idx) && (
                        <div className="px-4 pb-4 pt-3 border-t border-surface-border space-y-3">
                          {/* Ảnh đính kèm */}
                          {q.imageUrl && (
                            <div>
                              <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-2 flex items-center gap-1">
                                <Image size={11} aria-hidden="true" /> Hình ảnh đính kèm câu hỏi
                              </p>
                              <img
                                src={getImageUrl(q.imageUrl)!}
                                alt={`Ảnh câu hỏi ${idx + 1}`}
                                className="max-h-64 rounded-xl border border-surface-border object-contain bg-surface-bg"
                                onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                              />
                            </div>
                          )}
                          {/* Danh sách đáp án */}
                          <div className="grid grid-cols-1 gap-1.5">
                            {(q.options ?? []).map((opt, oi) => (
                              <div
                                key={oi}
                                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm ${
                                  String.fromCharCode(65 + oi) === q.answer
                                    ? 'bg-emerald-100 text-emerald-900 font-bold'
                                    : 'bg-surface-bg text-slate-700'
                                }`}
                              >
                                <span className="font-bold w-5 shrink-0">{String.fromCharCode(65 + oi)}.</span>
                                <span className="flex-1 break-words">{opt}</span>
                                {String.fromCharCode(65 + oi) === q.answer && (
                                  <Check size={14} className="ml-auto shrink-0 text-emerald-700" aria-hidden="true" />
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Modal>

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
                disabled={exporting}
                onClick={() => void handleExport()}
                className="flex items-center gap-2 px-5 py-2.5 bg-primary hover:bg-primary-dark text-white text-sm font-bold rounded-xl transition-colors disabled:opacity-50"
              >
                {exporting ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
                <span>Tải xuống</span>
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            <label className="flex items-center gap-3 p-3 rounded-xl border border-surface-border cursor-pointer hover:bg-surface-bg transition-colors">
              <input
                type="checkbox"
                checked={exportAll}
                onChange={e => setExportAll(e.target.checked)}
                className="w-4 h-4 accent-primary rounded border-surface-border"
              />
              <span className="text-sm font-semibold text-slate-800">Xuất tất cả câu hỏi</span>
            </label>

            {!exportAll && (
              <div className="space-y-4 pt-2 border-t border-surface-border">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">Danh mục</label>
                  <select
                    className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 outline-none focus:border-primary"
                    value={exportCat}
                    onChange={e => setExportCat(e.target.value)}
                  >
                    <option value="All">Tất cả danh mục</option>
                    {categories.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">Độ khó</label>
                  <select
                    className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 outline-none focus:border-primary"
                    value={exportLevel}
                    onChange={e => setExportLevel(e.target.value)}
                  >
                    <option value="All">Tất cả mức độ</option>
                    <option value="Sơ cấp">Sơ cấp</option>
                    <option value="Trung cấp">Trung cấp</option>
                    <option value="Cao cấp">Cao cấp</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        </Modal>

        {/* ── CONFIRM DIALOG: Xóa câu hỏi ──────────────────────────────────── */}
        <ConfirmDialog
          isOpen={deleteTargetId !== null}
          onClose={() => !deleting && setDeleteTargetId(null)}
          onConfirm={confirmDelete}
          title="Xóa câu hỏi khỏi ngân hàng?"
          description="Hành động này không thể hoàn tác. Bạn có chắc chắn muốn xóa câu hỏi này?"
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

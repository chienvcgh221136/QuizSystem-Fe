import React, { useEffect, useId, useState } from 'react';
import AdminLayout from '../../layouts/AdminLayout';
import { questionsApi } from '../../api/services';
import { PlusCircle, Search, Edit2, Trash2, Filter, Database, X, Check, Upload, FileSpreadsheet, Image, Loader2, AlertCircle, Download } from 'lucide-react';
import { getImageUrl } from '../../utils/imageUrl';
import { Modal, ConfirmDialog, Toast } from '../../components/ui';
import ExcelQuestionImportModal from '../../components/admin/ExcelQuestionImportModal';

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

const getApiErrorMessage = (err: unknown, fallback: string): string => {
  const axiosErr = err as { response?: { data?: { message?: string } } };
  const msg = axiosErr?.response?.data?.message;
  return typeof msg === 'string' && msg.trim() ? msg : fallback;
};

const QuestionImagePreview: React.FC<{
  url?: string | null;
  alt: string;
  className?: string;
}> = ({ url, alt, className = 'max-h-48 rounded-xl border border-surface-border object-contain bg-surface-bg' }) => {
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
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingQ, setEditingQ] = useState<Question | null>(null);
  const [form, setForm] = useState({
    content: '', category: '', level: 'Sơ cấp',
    options: ['', '', '', ''], correctOption: 0, explanation: '', imageUrl: ''
  });
  const [useCustomCategory, setUseCustomCategory] = useState(false);
  const [customCategory, setCustomCategory] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageUploadError, setImageUploadError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState<{ message: string; variant: 'success' | 'error' | 'warning' | 'info' } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Question | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCat, setSelectedCat] = useState('All');
  const [selectedLevel, setSelectedLevel] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 20;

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

  // Excel import modal state
  const [showExcelImportModal, setShowExcelImportModal] = useState(false);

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
    setFormError('');

    const trimmedContent = form.content.trim();
    const trimmedCategory = (useCustomCategory ? customCategory : form.category).trim();
    const trimmedOptions = form.options.map(o => o.trim());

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
      setFormError(`Đáp án đúng đang chọn là ${letter} nhưng nội dung đáp án ${letter} đang trống.`);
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
        imageUrl: editingQ ? form.imageUrl : (form.imageUrl || null)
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
    } catch (err) {
      console.error(err);
      const msg = getApiErrorMessage(err, 'Có lỗi xảy ra khi lưu câu hỏi.');
      setFormError(msg);
      showToastMessage(msg, 'error');
    } finally { setSaving(false); }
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
      showToastMessage(getApiErrorMessage(err, 'Không thể xóa câu hỏi. Vui lòng thử lại.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleQuestionImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const allowedExts = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
    const lowerName = file.name.toLowerCase();
    if (!allowedExts.some(ext => lowerName.endsWith(ext))) {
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
    setFormError('');
    setEditingQ(q);
    const normalizedCorrect = (q.correctOption || 'A').trim().toUpperCase();
    const correctIdx = Math.max(0, Math.min(3, normalizedCorrect.charCodeAt(0) - 65));
    const hasCategoryInList = Boolean(q.category && categories.includes(q.category));
    setUseCustomCategory(!hasCategoryInList && Boolean(q.category));
    setCustomCategory(!hasCategoryInList ? (q.category || '') : '');
    setForm({
      content: q.content,
      category: hasCategoryInList ? q.category : '',
      level: q.level,
      options: [q.optionA || '', q.optionB || '', q.optionC || '', q.optionD || ''],
      correctOption: correctIdx,
      explanation: q.explanation || '',
      imageUrl: q.imageUrl || ''
    });
    setShowModal(true);
  };

  const openCreate = () => {
    setImageUploadError('');
    setFormError('');
    setEditingQ(null);
    setUseCustomCategory(false);
    setCustomCategory('');
    setForm({ content: '', category: categories[0] || '', level: 'Sơ cấp', options: ['', '', '', ''], correctOption: 0, explanation: '', imageUrl: '' });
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

  const filtered = questions.filter(q => {
    const matchSearch = q.content.toLowerCase().includes(search.toLowerCase()) ||
      q.category.toLowerCase().includes(search.toLowerCase());
    const matchCat = selectedCat === 'All' || q.category === selectedCat;
    const matchLevel = selectedLevel === 'All' || q.level === selectedLevel;
    return matchSearch && matchCat && matchLevel;
  });

  const totalPages = Math.ceil(filtered.length / itemsPerPage);
  const safeCurrentPage = totalPages > 0 ? Math.min(currentPage, totalPages) : 1;
  const paginatedQuestions = filtered.slice((safeCurrentPage - 1) * itemsPerPage, safeCurrentPage * itemsPerPage);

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
              onClick={openExcelImportModal}
              className="flex items-center gap-2 bg-surface-card text-primary border border-primary/30 px-4 py-2.5 rounded-xl text-sm font-bold hover:bg-primary-light transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <FileSpreadsheet size={17} aria-hidden="true" />
              Import Excel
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
                onChange={e => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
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
                onClick={() => {
                  setSelectedCat(cat);
                  setCurrentPage(1);
                }}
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
                onClick={() => {
                  setSelectedLevel(lvl);
                  setCurrentPage(1);
                }}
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
                          <QuestionImagePreview
                            url={q.imageUrl}
                            alt={`Ảnh đính kèm câu hỏi ${q.questionId}`}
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
                        onClick={() => setDeleteTarget(q)}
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
                    onClick={() => setCurrentPage(() => Math.max(1, safeCurrentPage - 1))}
                    disabled={safeCurrentPage === 1}
                    className="text-sm font-medium text-primary hover:text-primary-dark disabled:text-slate-300 transition-colors"
                  >
                    Trang trước
                  </button>
                  <span className="text-sm text-slate-600 font-medium">
                    Hiển thị trang {safeCurrentPage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage(() => Math.min(totalPages, safeCurrentPage + 1))}
                    disabled={safeCurrentPage === totalPages}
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
            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs font-semibold"
              >
                <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}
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
                        <><Loader2 size={14} className="animate-spin" aria-hidden="true" /> Đang tải ảnh...</>
                      ) : (
                        <><Upload size={14} aria-hidden="true" /> Thay ảnh khác</>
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
                      onClick={() => { setForm(f => ({ ...f, imageUrl: '' })); setImageUploadError(''); }}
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
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor={categorySelectId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Danh mục
                  </label>
                  <button
                    type="button"
                    onClick={() => setUseCustomCategory(v => !v)}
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
                    onChange={e => setCustomCategory(e.target.value)}
                  />
                ) : (
                  <select
                    id={categorySelectId}
                    required
                    className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                    value={form.category}
                    onChange={e => setForm({ ...form, category: e.target.value })}
                  >
                    <option value="" disabled hidden>Chọn danh mục...</option>
                    {categories.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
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
                      required={idx < 2 || form.correctOption === idx}
                      aria-label={`Nội dung đáp án ${letter}`}
                      placeholder={idx < 2 ? `Nhập đáp án ${letter}...` : `Nhập đáp án ${letter} (tùy chọn)...`}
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
              setCategories(r.data);
            } catch (e) {
              console.error(e);
            }
            showToastMessage(
              res.message,
              res.insertedCount > 0 ? 'success' : 'warning'
            );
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
          isOpen={deleteTarget !== null}
          onClose={() => !deleting && setDeleteTarget(null)}
          onConfirm={confirmDelete}
          title="Xóa câu hỏi khỏi ngân hàng?"
          description={
            deleteTarget ? (
              <div className="space-y-1.5">
                <p>
                  Bạn có chắc chắn muốn xóa câu hỏi <strong>ID {deleteTarget.questionId}</strong>
                  {deleteTarget.imageUrl ? ' (kèm ảnh đính kèm)' : ''}? Hành động này không thể hoàn tác.
                </p>
                <p className="text-xs text-slate-500 line-clamp-2 italic">"{deleteTarget.content}"</p>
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

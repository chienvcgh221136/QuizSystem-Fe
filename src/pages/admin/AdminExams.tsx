import React, { useEffect, useId, useState, useRef } from 'react';
import AdminLayout from '../../layouts/AdminLayout';
import { examsApi, questionsApi } from '../../api/services';
import { Plus, Pencil, Trash2, Search, Check, ArrowUp, ArrowDown, AlertCircle, Loader2, FileText, Download } from 'lucide-react';
import { stripCreatedByAI } from '../../utils/strings';
import { getImageUrl } from '../../utils/imageUrl';
import { Modal, ConfirmDialog, Toast, Badge } from '../../components/ui';

interface Exam {
  examId: number;
  title: string;
  description?: string;
  category: string;
  level: string;
  timeLimit: number;
  totalScore: number;
  status: string;
  createdBy?: string;
  createdAt: string;
}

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
  imageUrl?: string;
}

const OptionRow = ({ letter, text, isCorrect }: { letter: string; text?: string; isCorrect: boolean }) => {
  if (!text) return null;
  return (
    <div className={`flex items-start gap-2 px-2.5 py-1.5 rounded-lg text-xs ${
      isCorrect
        ? 'bg-green-50 border border-green-200 text-green-800 font-semibold'
        : 'bg-gray-50 border border-gray-100 text-gray-600'
    }`}>
      <span className={`shrink-0 w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center mt-0.5 ${
        isCorrect ? 'bg-green-500 text-white' : 'bg-gray-200 text-gray-500'
      }`}>{letter}</span>
      <span className="leading-relaxed flex-1">{text}</span>
      {isCorrect && <Check size={12} className="ml-auto shrink-0 mt-0.5 text-green-600" />}
    </div>
  );
};

const QuestionImg = ({ url }: { url?: string | null }) => {
  const src = getImageUrl(url);
  if (!src) return null;
  return (
    <div className="rounded-lg overflow-hidden border border-gray-200 bg-gray-50">
      <img src={src} alt="Ảnh câu hỏi" className="w-full max-h-40 object-contain" onError={e => { (e.target as HTMLImageElement).parentElement!.style.display = 'none'; }} />
    </div>
  );
};

const AdminExams: React.FC = () => {
  const [exams, setExams] = useState<Exam[]>([]);
  const [activeTab, setActiveTab] = useState<'admin' | 'ai'>('admin');
  const [search, setSearch] = useState('');
  const [qSearch, setQSearch] = useState('');
  const [bSearch, setBSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editExam, setEditExam] = useState<Exam | null>(null);
  const [form, setForm] = useState({ title: '', description: '', category: '', level: 'Trung cấp', timeLimit: 30, totalScore: 100, status: 'Draft', questionCount: 10 });
  const [managingExam, setManagingExam] = useState<Exam | null>(null);
  const [examQuestions, setExamQuestions] = useState<Question[]>([]);
  const [availableQuestions, setAvailableQuestions] = useState<Question[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const dragSrc = useRef<{ source: 'bank' | 'exam' | null, questionId: number | null }>({ source: null, questionId: null });
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [manageError, setManageError] = useState('');
  const [reordering, setReordering] = useState(false);
  const [deleteExamId, setDeleteExamId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ message: string; variant: 'success' | 'error' | 'warning' | 'info' } | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 20;

  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, search]);

  const searchInputId = useId();
  const titleInputId = useId();
  const descInputId = useId();
  const categorySelectId = useId();
  const levelSelectId = useId();
  const timeInputId = useId();
  const scoreInputId = useId();
  const statusSelectId = useId();
  const qCountInputId = useId();
  const qSearchInputId = useId();
  const bSearchInputId = useId();

  useEffect(() => {
    const fetchData = async () => {
      setLoadError('');
      try {
        const r = await examsApi.getAll();
        const sorted = (r.data as Exam[]).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setExams(sorted);
        const catRes = await questionsApi.getCategories();
        setCategories(catRes.data);
        setForm(prev => {
          if (catRes.data.length > 0 && !prev.category) return { ...prev, category: catRes.data[0] };
          return prev;
        });
      } catch (e) {
        console.error(e);
        setLoadError('Không thể tải danh sách đề thi. Vui lòng thử lại.');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const refresh = () => {
    setLoading(true);
    setLoadError('');
    examsApi.getAll().then(r => {
      const sorted = (r.data as Exam[]).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setExams(sorted);
    }).catch((e) => {
      console.error(e);
      setLoadError('Không thể tải danh sách đề thi. Vui lòng thử lại.');
    }).finally(() => setLoading(false));
  };

  const openCreate = () => {
    setEditExam(null);
    setFormError('');
    setForm({ title: '', description: '', category: categories[0] || '', level: 'Trung cấp', timeLimit: 30, totalScore: 100, status: 'Draft', questionCount: 10 });
    setShowModal(true);
  };

  const openEdit = (exam: Exam) => {
    setEditExam(exam);
    setFormError('');
    setForm({ title: stripCreatedByAI(exam.title), description: exam.description || '', category: exam.category, level: exam.level, timeLimit: exam.timeLimit, totalScore: exam.totalScore, status: exam.status, questionCount: 0 });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setFormError('Vui lòng nhập tên đề thi.');
      return;
    }
    if (!form.category.trim()) {
      setFormError('Vui lòng chọn danh mục.');
      return;
    }
    if (form.timeLimit <= 0 || form.totalScore <= 0) {
      setFormError('Thời gian làm bài và tổng điểm phải lớn hơn 0.');
      return;
    }

    setFormError('');
    setSaving(true);
    try {
      if (editExam) {
        await examsApi.update(editExam.examId, { ...form, examId: editExam.examId });
        setToast({ message: 'Cập nhật đề thi thành công.', variant: 'success' });
      } else {
        await examsApi.create(form);
        setToast({ message: 'Tạo đề thi mới thành công.', variant: 'success' });
      }
      setShowModal(false);
      refresh();
    } catch (err) {
      console.error(err);
      setFormError('Không thể lưu đề thi. Vui lòng kiểm tra dữ liệu và thử lại.');
    } finally { setSaving(false); }
  };

  const openManage = async (exam: Exam) => {
    setManagingExam(exam);
    setManageError('');
    setLoadingQuestions(true);
    try {
      const [full, avail] = await Promise.all([
        examsApi.getFull(exam.examId),
        examsApi.getAvailableQuestions(exam.examId)
      ]);
      setExamQuestions(full.data.questions);
      setAvailableQuestions(avail.data);
    } catch (e) {
      console.error(e);
      setManageError('Không thể tải danh sách câu hỏi của đề thi.');
    } finally { setLoadingQuestions(false); }
  };

  const handleDragStart = (source: 'bank' | 'exam', questionId: number, e: React.DragEvent) => {
    dragSrc.current = { source, questionId };
    try { e.dataTransfer.setData('text/plain', JSON.stringify({ source, questionId })); } catch (err) { console.debug('drag not supported', err); }
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOverItem = (index: number, e: React.DragEvent) => {
    e.preventDefault();
    setDragOverIndex(index);
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDropOnItem = async (index: number, e: React.DragEvent) => {
    e.preventDefault();
    let payload;
    try { payload = JSON.parse(e.dataTransfer.getData('text/plain')); } catch { payload = dragSrc.current; }
    if (!payload || !managingExam) return;
    const qId = payload.questionId as number;
    if (payload.source === 'bank') {
      await examsApi.addQuestion(managingExam.examId, qId);
    } else if (payload.source === 'exam') {
      const ids = examQuestions.map(q => q.questionId);
      const fromIdx = ids.indexOf(qId);
      if (fromIdx === -1) return;
      ids.splice(fromIdx, 1);
      ids.splice(index, 0, qId);
      await examsApi.reorderQuestions(managingExam.examId, ids);
    }
    setDragOverIndex(null);
    openManage(managingExam);
  };

  const handleDropOnListEnd = async (e: React.DragEvent) => {
    e.preventDefault();
    let payload;
    try { payload = JSON.parse(e.dataTransfer.getData('text/plain')); } catch { payload = dragSrc.current; }
    if (!payload || !managingExam) return;
    const qId = payload.questionId as number;
    if (payload.source === 'bank') {
      await examsApi.addQuestion(managingExam.examId, qId);
    } else if (payload.source === 'exam') {
      const ids = examQuestions.map(q => q.questionId).filter(id => id !== qId);
      ids.push(qId);
      await examsApi.reorderQuestions(managingExam.examId, ids);
    }
    setDragOverIndex(null);
    openManage(managingExam);
  };

  const handleAddQuestion = async (qId: number) => {
    if (!managingExam) return;
    try {
      await examsApi.addQuestion(managingExam.examId, qId);
      openManage(managingExam);
    } catch (e) {
      console.error(e);
      setToast({ message: 'Không thể thêm câu hỏi vào đề.', variant: 'error' });
    }
  };

  const handleRemoveQuestion = async (qId: number) => {
    if (!managingExam) return;
    try {
      await examsApi.removeQuestion(managingExam.examId, qId);
      openManage(managingExam);
    } catch (e) {
      console.error(e);
      setToast({ message: 'Không thể xóa câu hỏi khỏi đề.', variant: 'error' });
    }
  };

  const handleMoveQuestion = async (index: number, direction: 'up' | 'down') => {
    if (!managingExam || reordering) return;
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= examQuestions.length) return;

    const ids = examQuestions.map(q => q.questionId);
    const [moved] = ids.splice(index, 1);
    ids.splice(targetIdx, 0, moved);

    setReordering(true);
    try {
      await examsApi.reorderQuestions(managingExam.examId, ids);
      await openManage(managingExam);
    } catch (e) {
      console.error(e);
      setToast({ message: 'Không thể cập nhật thứ tự câu hỏi.', variant: 'error' });
    } finally {
      setReordering(false);
    }
  };

  const confirmDelete = async () => {
    if (deleteExamId === null) return;
    setDeleting(true);
    try {
      await examsApi.delete(deleteExamId);
      setDeleteExamId(null);
      setToast({ message: 'Đã xóa đề thi.', variant: 'success' });
      refresh();
    } catch (e) {
      console.error(e);
      setToast({ message: 'Không thể xóa đề thi. Vui lòng thử lại.', variant: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  const handleExportExam = async (examId: number, title: string) => {
    try {
      const url = `${import.meta.env.VITE_API_URL}/Exams/${examId}/export?t=${new Date().getTime()}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      });
      if (!res.ok) throw new Error('Network response was not ok');
      const blob = await res.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = `DeThi_${title.replace(/[^a-z0-9]/gi, '_')}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(downloadUrl);
    } catch (e) {
      console.error(e);
      setToast({ message: 'Có lỗi xảy ra khi xuất Excel.', variant: 'error' });
    }
  };

  const inputCls = "w-full px-3.5 py-2.5 border border-surface-border rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 bg-surface-bg focus:bg-surface-card transition-all";

  const isAICreated = (exam: Exam) => {
    if (exam.createdBy && exam.createdBy.trim().toLowerCase() === 'ai') return true;
    const t = (exam.title || '').toLowerCase();
    const d = (exam.description || '').toLowerCase();
    return t.includes('tạo bởi ai') || d.includes('tự động') || d.includes('tạo bởi ai') || t.includes('đề thi tự động');
  };

  const filteredExamQuestions = examQuestions.filter(q =>
    q.content.toLowerCase().includes(qSearch.toLowerCase())
  );
  const filteredAvailableQuestions = availableQuestions.filter(q =>
    q.content.toLowerCase().includes(bSearch.toLowerCase())
  );

  const adminExams = exams.filter(e => !isAICreated(e));
  const aiExams = exams.filter(e => isAICreated(e));
  const visibleExams = (activeTab === 'admin' ? adminExams : aiExams).filter(e =>
    e.title?.toLowerCase().includes(search.toLowerCase()) || e.category?.toLowerCase().includes(search.toLowerCase())
  );
  const totalPages = Math.ceil(visibleExams.length / itemsPerPage);
  const paginatedExams = visibleExams.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <AdminLayout>
      <div className="flex flex-col gap-5">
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

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">Quản lý Đề thi</h1>
            <p className="text-sm text-slate-600 mt-1">Tạo, chỉnh sửa và quản lý toàn bộ đề thi.</p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 bg-primary hover:bg-primary-dark text-white text-sm font-semibold rounded-xl transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <Plus size={16} aria-hidden="true" /> Tạo đề mới
          </button>
        </div>

        <div className="relative w-full sm:max-w-xs">
          <label htmlFor={searchInputId} className="sr-only">Tìm kiếm đề thi theo tên hoặc danh mục</label>
          <Search size={15} aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
          <input
            id={searchInputId}
            type="text"
            placeholder="Tìm kiếm đề thi..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 border border-surface-border rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 bg-surface-card transition-colors"
          />
        </div>

        <div className="bg-surface-card border border-surface-border rounded-2xl shadow-sm overflow-hidden">
          <div role="tablist" aria-label="Phân loại nguồn tạo đề thi" className="flex border-b border-surface-border bg-surface-bg">
            {(['admin', 'ai'] as const).map(tab => (
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === tab}
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex-1 px-3 sm:px-5 py-3.5 text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 ${
                  activeTab === tab
                    ? 'text-primary-dark bg-surface-card border-b-2 border-primary'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{tab === 'admin' ? 'Đề do Admin tạo' : 'Đề do AI tạo'}</span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-700">
                  {tab === 'admin' ? adminExams.length : aiExams.length}
                </span>
              </button>
            ))}
          </div>

          <div className="p-4">
            {loading ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-600">
                <Loader2 size={22} className="animate-spin text-primary" aria-hidden="true" />
                <span className="text-sm font-medium">Đang tải danh sách đề thi...</span>
              </div>
            ) : loadError ? (
              <div role="alert" className="flex flex-col items-center justify-center py-12 px-4 gap-3 bg-red-50 border border-red-200 rounded-xl text-center">
                <AlertCircle size={26} className="text-red-600" aria-hidden="true" />
                <p className="text-sm font-semibold text-red-800">{loadError}</p>
                <button
                  type="button"
                  onClick={refresh}
                  className="px-4 py-2 rounded-xl bg-surface-card border border-red-200 text-xs font-bold text-red-700 hover:bg-red-100 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
                >
                  Thử lại
                </button>
              </div>
            ) : visibleExams.length === 0 ? (
              <div className="text-center py-12 px-4 text-slate-600">
                <FileText size={32} className="mx-auto text-slate-400 mb-2.5" aria-hidden="true" />
                <p className="text-sm font-semibold text-slate-700">
                  {activeTab === 'admin' ? 'Không có đề do Admin tạo.' : 'Không có đề do AI tạo.'}
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-3">
                  {paginatedExams.map(exam => (
                    <div
                      key={exam.examId}
                      className="p-3.5 sm:p-4 border border-surface-border rounded-xl bg-surface-card shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 hover:border-primary/30 transition-colors"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-slate-900 truncate">{stripCreatedByAI(exam.title)}</div>
                        {exam.description && (
                          <div className="text-xs text-slate-600 truncate mt-0.5">{exam.description}</div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2.5 sm:gap-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                          <Badge variant="primary">{exam.category || 'Chung'}</Badge>
                          <span className="text-[11px] font-semibold uppercase text-slate-600">{exam.level}</span>
                          <span className="text-[11px] font-medium text-slate-600">{exam.timeLimit} phút</span>
                          <Badge
                            status={
                              exam.status === 'Published'
                                ? 'Published'
                                : exam.status === 'Archived'
                                  ? 'Archived'
                                  : 'Draft'
                            }
                          />
                          {isAICreated(exam) && <Badge variant="ai">AI</Badge>}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openManage(exam)}
                            aria-label={`Quản lý câu hỏi cho đề ${stripCreatedByAI(exam.title)}`}
                            title="Quản lý câu hỏi"
                            className="w-9 h-9 rounded-xl border border-surface-border bg-surface-card flex items-center justify-center text-slate-600 hover:border-primary hover:text-primary transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                          >
                            <Search size={15} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(exam)}
                            aria-label={`Chỉnh sửa đề ${stripCreatedByAI(exam.title)}`}
                            title="Sửa thông tin"
                            className="w-9 h-9 rounded-xl border border-surface-border bg-surface-card flex items-center justify-center text-slate-600 hover:border-blue-500 hover:text-blue-700 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                          >
                            <Pencil size={15} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleExportExam(exam.examId, exam.title)}
                            aria-label={`Xuất Excel đề ${stripCreatedByAI(exam.title)}`}
                            title="Xuất Excel đề thi"
                            className="w-9 h-9 rounded-xl border border-surface-border bg-surface-card flex items-center justify-center text-slate-600 hover:border-primary hover:text-primary transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                          >
                            <Download size={15} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteExamId(exam.examId)}
                            aria-label={`Xóa đề ${stripCreatedByAI(exam.title)}`}
                            title="Xóa đề"
                            className="w-9 h-9 rounded-xl border border-surface-border bg-surface-card flex items-center justify-center text-slate-600 hover:border-red-400 hover:text-red-600 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
                          >
                            <Trash2 size={15} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {totalPages > 1 && (
                  <div className="flex justify-center items-center gap-6 mt-6 pt-4 border-t border-surface-border">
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
        </div>
      </div>

      {/* Modal: Create / Edit Exam */}
      <Modal
        isOpen={showModal}
        onClose={() => !saving && setShowModal(false)}
        title={editExam ? 'Chỉnh sửa đề thi' : 'Tạo đề thi mới'}
        size="md"
        closeOnBackdrop={!saving}
        closeOnEsc={!saving}
      >
        <form onSubmit={handleSave} noValidate className="flex flex-col gap-4">
          {formError && (
            <div role="alert" className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-bold text-red-700">
              <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          <div>
            <label htmlFor={titleInputId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Tên đề thi
            </label>
            <input
              id={titleInputId}
              required
              className={inputCls}
              value={form.title}
              onChange={e => setForm({ ...form, title: e.target.value })}
              placeholder="Nhập tên đề thi..."
            />
          </div>

          <div>
            <label htmlFor={descInputId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Mô tả
            </label>
            <textarea
              id={descInputId}
              className={inputCls}
              value={form.description}
              onChange={e => setForm({ ...form, description: e.target.value })}
              placeholder="Mô tả..."
              rows={2}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor={categorySelectId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Danh mục
              </label>
              <select
                id={categorySelectId}
                className={inputCls}
                value={form.category}
                onChange={e => setForm({ ...form, category: e.target.value })}
              >
                <option value="">Chọn danh mục...</option>
                {categories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor={levelSelectId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Cấp độ
              </label>
              <select
                id={levelSelectId}
                className={inputCls}
                value={form.level}
                onChange={e => setForm({ ...form, level: e.target.value })}
              >
                <option>Sơ cấp</option><option>Trung cấp</option><option>Cao cấp</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor={timeInputId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Thời gian (phút)
              </label>
              <input
                id={timeInputId}
                type="number"
                min={1}
                className={inputCls}
                value={form.timeLimit}
                onChange={e => setForm({ ...form, timeLimit: Number(e.target.value) })}
              />
            </div>
            <div>
              <label htmlFor={scoreInputId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Tổng điểm
              </label>
              <input
                id={scoreInputId}
                type="number"
                min={1}
                className={inputCls}
                value={form.totalScore}
                onChange={e => setForm({ ...form, totalScore: Number(e.target.value) })}
              />
            </div>
          </div>

          <div>
            <label htmlFor={statusSelectId} className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Trạng thái
            </label>
            <select
              id={statusSelectId}
              className={inputCls}
              value={form.status}
              onChange={e => setForm({ ...form, status: e.target.value })}
            >
              <option value="Draft">Bản nháp</option>
              <option value="Published">Đã đăng</option>
            </select>
          </div>

          {!editExam && (
            <div>
              <label htmlFor={qCountInputId} className="block text-xs font-bold text-primary-dark uppercase tracking-wider mb-1.5">
                Số lượng câu hỏi tự động
              </label>
              <input
                id={qCountInputId}
                type="number"
                min={0}
                className={`${inputCls} border-primary/30 bg-primary-light/30`}
                value={form.questionCount}
                onChange={e => setForm({ ...form, questionCount: Number(e.target.value) })}
              />
              <p className="text-xs text-slate-500 mt-1">Hệ thống sẽ tự động bốc ngẫu nhiên dựa trên Danh mục &amp; Cấp độ.</p>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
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
              <span>{saving ? 'Đang lưu...' : (editExam ? 'Cập nhật' : 'Tạo mới')}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Manage Questions */}
      <Modal
        isOpen={Boolean(managingExam)}
        onClose={() => { setManagingExam(null); setQSearch(''); setBSearch(''); setManageError(''); }}
        title={managingExam ? `Quản lý câu hỏi: ${stripCreatedByAI(managingExam.title)}` : ''}
        subtitle="Gán, gỡ hoặc sắp xếp câu hỏi từ Ngân hàng câu hỏi của hệ thống."
        size="5xl"
        bodyClassName="p-0 flex flex-col min-h-0"
      >
        {managingExam && (
          <div className="flex flex-col flex-1 min-h-0">
            {manageError && (
              <div role="alert" className="m-4 flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-red-700">
                <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
                <span>{manageError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 flex-1 min-h-0">
              {/* Left — Câu hỏi trong đề */}
              <div className="border-b lg:border-b-0 lg:border-r border-surface-border flex flex-col min-h-[280px] lg:min-h-0">
                <div className="px-4 py-3 bg-primary-light/50 border-b border-primary/15 shrink-0">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-bold text-primary-dark">Câu hỏi trong đề</span>
                    <span className="text-xs font-bold px-2.5 py-0.5 bg-primary-light text-primary-dark rounded-full">
                      {examQuestions.length} câu
                    </span>
                  </div>
                  <div className="relative">
                    <label htmlFor={qSearchInputId} className="sr-only">Tìm câu hỏi trong đề</label>
                    <Search aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" size={14} />
                    <input
                      id={qSearchInputId}
                      type="text"
                      placeholder="Tìm trong đề..."
                      className="w-full pl-8 pr-3 py-2 bg-surface-card border border-surface-border rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                      value={qSearch}
                      onChange={e => setQSearch(e.target.value)}
                    />
                  </div>
                </div>

                <div className="overflow-y-auto p-4 flex flex-col gap-3 flex-1 max-h-[45vh] lg:max-h-[60vh]">
                  {loadingQuestions ? (
                    <div className="flex items-center justify-center py-10 gap-2 text-slate-600 text-sm">
                      <Loader2 size={18} className="animate-spin text-primary" aria-hidden="true" />
                      <span>Đang tải...</span>
                    </div>
                  ) : filteredExamQuestions.length === 0 ? (
                    <div className="text-center py-10 text-slate-500 text-sm italic">Không tìm thấy câu hỏi nào.</div>
                  ) : filteredExamQuestions.map((q) => {
                    const realIdx = examQuestions.findIndex(item => item.questionId === q.questionId);
                    return (
                      <div
                        key={q.questionId}
                        draggable={!qSearch.trim()}
                        onDragStart={(e) => handleDragStart('exam', q.questionId, e)}
                        onDragOver={(e) => handleDragOverItem(realIdx, e)}
                        onDrop={(e) => handleDropOnItem(realIdx, e)}
                        className={`border rounded-xl bg-surface-card shadow-sm flex flex-col gap-2.5 p-3.5 transition-all ${
                          dragOverIndex === realIdx
                            ? 'ring-2 ring-dashed ring-primary/50 border-primary/40'
                            : 'border-surface-border hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="w-6 h-6 rounded-lg bg-primary-light text-primary-dark text-[11px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                            {realIdx + 1}
                          </span>
                          <p className="flex-1 text-sm font-semibold text-slate-900 leading-snug break-words">{q.content}</p>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={reordering || realIdx <= 0}
                              onClick={() => void handleMoveQuestion(realIdx, 'up')}
                              aria-label={`Di chuyển câu ${realIdx + 1} lên trên`}
                              title="Di chuyển lên"
                              className="w-7 h-7 rounded-lg border border-surface-border flex items-center justify-center text-slate-600 hover:text-primary hover:border-primary disabled:opacity-35 disabled:cursor-not-allowed transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                            >
                              <ArrowUp size={13} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={reordering || realIdx >= examQuestions.length - 1}
                              onClick={() => void handleMoveQuestion(realIdx, 'down')}
                              aria-label={`Di chuyển câu ${realIdx + 1} xuống dưới`}
                              title="Di chuyển xuống"
                              className="w-7 h-7 rounded-lg border border-surface-border flex items-center justify-center text-slate-600 hover:text-primary hover:border-primary disabled:opacity-35 disabled:cursor-not-allowed transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                            >
                              <ArrowDown size={13} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveQuestion(q.questionId)}
                              aria-label={`Gỡ câu ${realIdx + 1} khỏi đề`}
                              title="Gỡ khỏi đề"
                              className="w-7 h-7 rounded-lg flex items-center justify-center text-red-600 hover:bg-red-50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
                            >
                              <Trash2 size={14} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                        {(q.optionA || q.optionB) && (
                          <div className="flex flex-col gap-1 ml-1">
                            {q.imageUrl && <QuestionImg url={q.imageUrl} />}
                            <OptionRow letter="A" text={q.optionA} isCorrect={q.correctOption === 'A'} />
                            <OptionRow letter="B" text={q.optionB} isCorrect={q.correctOption === 'B'} />
                            <OptionRow letter="C" text={q.optionC} isCorrect={q.correctOption === 'C'} />
                            <OptionRow letter="D" text={q.optionD} isCorrect={q.correctOption === 'D'} />
                          </div>
                        )}
                        <div className="flex items-center gap-1.5 ml-1 flex-wrap">
                          {q.level && <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider px-2 py-0.5 bg-blue-50 rounded-full">{q.level}</span>}
                          {q.correctOption && <span className="text-[10px] font-bold text-emerald-800 px-2 py-0.5 bg-emerald-50 rounded-full inline-flex items-center gap-1"><Check size={10} aria-hidden="true" />Đáp án: {q.correctOption}</span>}
                        </div>
                      </div>
                    );
                  })}
                  <div
                    onDragOver={(e) => { e.preventDefault(); setDragOverIndex(examQuestions.length); }}
                    onDrop={handleDropOnListEnd}
                    className="h-10 rounded-xl border-2 border-dashed border-transparent hover:border-primary/30 transition-colors shrink-0"
                  />
                </div>
              </div>

              {/* Right — Ngân hàng câu hỏi */}
              <div className="flex flex-col min-h-[280px] lg:min-h-0 bg-surface-bg/50">
                <div className="px-4 py-3 bg-blue-50/70 border-b border-blue-100 shrink-0">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-bold text-blue-800">Ngân hàng ({managingExam.category})</span>
                    <span className="text-xs font-bold px-2.5 py-0.5 bg-blue-100 text-blue-800 rounded-full">{availableQuestions.length} câu</span>
                  </div>
                  <div className="relative">
                    <label htmlFor={bSearchInputId} className="sr-only">Tìm câu hỏi trong ngân hàng</label>
                    <Search aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" size={14} />
                    <input
                      id={bSearchInputId}
                      type="text"
                      placeholder="Tìm trong ngân hàng..."
                      className="w-full pl-8 pr-3 py-2 bg-surface-card border border-surface-border rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/20"
                      value={bSearch}
                      onChange={e => setBSearch(e.target.value)}
                    />
                  </div>
                </div>

                <div className="overflow-y-auto p-4 flex flex-col gap-3 flex-1 max-h-[45vh] lg:max-h-[60vh]">
                  {loadingQuestions ? (
                    <div className="flex items-center justify-center py-10 gap-2 text-slate-600 text-sm">
                      <Loader2 size={18} className="animate-spin text-blue-600" aria-hidden="true" />
                      <span>Đang tải...</span>
                    </div>
                  ) : filteredAvailableQuestions.length === 0 ? (
                    <div className="text-center py-10 text-slate-500 text-sm italic">Không tìm thấy câu hỏi phù hợp.</div>
                  ) : filteredAvailableQuestions.map(q => (
                    <div
                      key={q.questionId}
                      draggable
                      onDragStart={(e) => handleDragStart('bank', q.questionId, e)}
                      className="border border-surface-border rounded-xl bg-surface-card shadow-sm flex flex-col gap-2.5 p-3.5 hover:border-blue-300 transition-all"
                    >
                      <div className="flex items-start gap-2.5">
                        <p className="flex-1 text-sm font-semibold text-slate-900 leading-snug break-words">{q.content}</p>
                        <button
                          type="button"
                          onClick={() => handleAddQuestion(q.questionId)}
                          aria-label={`Thêm câu hỏi ${q.questionId} vào đề`}
                          className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 bg-blue-50 text-blue-700 rounded-lg text-xs font-bold hover:bg-blue-600 hover:text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                        >
                          <Plus size={13} aria-hidden="true" /> Thêm
                        </button>
                      </div>
                      {(q.optionA || q.optionB) && (
                        <div className="flex flex-col gap-1">
                          {q.imageUrl && <QuestionImg url={q.imageUrl} />}
                          <OptionRow letter="A" text={q.optionA} isCorrect={q.correctOption === 'A'} />
                          <OptionRow letter="B" text={q.optionB} isCorrect={q.correctOption === 'B'} />
                          <OptionRow letter="C" text={q.optionC} isCorrect={q.correctOption === 'C'} />
                          <OptionRow letter="D" text={q.optionD} isCorrect={q.correctOption === 'D'} />
                        </div>
                      )}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {q.level && <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider px-2 py-0.5 bg-blue-50 rounded-full">{q.level}</span>}
                        {q.correctOption && <span className="text-[10px] font-bold text-emerald-800 px-2 py-0.5 bg-emerald-50 rounded-full inline-flex items-center gap-1"><Check size={10} aria-hidden="true" />Đáp án: {q.correctOption}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Confirm Dialog: Xóa đề thi */}
      <ConfirmDialog
        isOpen={deleteExamId !== null}
        onClose={() => !deleting && setDeleteExamId(null)}
        onConfirm={confirmDelete}
        title="Xóa đề thi này?"
        description="Toàn bộ kết quả làm bài và liên kết câu hỏi thuộc đề thi này sẽ bị xóa vĩnh viễn."
        confirmLabel="Xóa đề thi"
        cancelLabel="Hủy"
        variant="danger"
        loading={deleting}
      />
    </AdminLayout>
  );
};

export default AdminExams;

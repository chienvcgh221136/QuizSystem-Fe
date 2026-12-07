import React, { useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  FileSpreadsheet,
  Image as ImageIcon,
  Loader2,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  questionsApi,
  type ExcelImportCommitResponse,
  type ExcelImportPreviewResponse,
  type ExcelImportPreviewRow,
} from '../../api/services';
import { getImageUrl } from '../../utils/imageUrl';
import { Modal } from '../ui';

const LEVELS = ['Sơ cấp', 'Trung cấp', 'Cao cấp'] as const;
const MAX_FILE_BYTES = 20 * 1024 * 1024;

export interface ExcelQuestionImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: string[];
  defaultCategory?: string;
  defaultLevel?: string;
  examId?: number;
  examTitle?: string;
  remainingExamSlots?: number;
  onSuccess: (result: ExcelImportCommitResponse) => void | Promise<void>;
}

const getApiErrorMessage = (err: unknown, fallback: string): string => {
  const axiosErr = err as { response?: { data?: { message?: string } } };
  const msg = axiosErr?.response?.data?.message;
  return typeof msg === 'string' && msg.trim() ? msg : fallback;
};

const PreviewThumbnail: React.FC<{ src: string; alt: string }> = ({ src, alt }) => {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-[11px] font-medium">
        <AlertCircle size={12} aria-hidden="true" />
        Không tải được ảnh xem trước
      </span>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      className="max-h-24 rounded-lg border border-surface-border object-contain bg-surface-bg"
      onError={() => setFailed(true)}
    />
  );
};

const ExcelQuestionImportModalInner: React.FC<ExcelQuestionImportModalProps> = ({
  isOpen,
  onClose,
  categories,
  defaultCategory = '',
  defaultLevel = 'Sơ cấp',
  examId,
  examTitle,
  remainingExamSlots,
  onSuccess,
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [categoryMode, setCategoryMode] = useState<'select' | 'custom'>('select');
  const [selectedCategory, setSelectedCategory] = useState(defaultCategory || '');
  const [customCategory, setCustomCategory] = useState('');
  const [selectedLevel, setSelectedLevel] = useState<string>(
    LEVELS.includes(defaultLevel as (typeof LEVELS)[number]) ? defaultLevel : 'Sơ cấp'
  );

  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [previewResult, setPreviewResult] = useState<ExcelImportPreviewResponse | null>(null);
  const [selectedRows, setSelectedRows] = useState<Set<number>>(new Set());
  const [statusFilter, setStatusFilter] = useState<'all' | 'valid' | 'duplicate' | 'invalid'>('all');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileInputId = useId();
  const categorySelectId = useId();
  const customCategoryInputId = useId();
  const levelSelectId = useId();

  const effectiveDefaultCategory = useMemo(() => {
    return categoryMode === 'custom' ? customCategory.trim() : selectedCategory.trim();
  }, [categoryMode, customCategory, selectedCategory]);

  const effectiveRemainingSlots = useMemo(() => {
    if (examId === undefined) return Infinity;
    if (typeof previewResult?.remainingExamCapacity === 'number') {
      return previewResult.remainingExamCapacity;
    }
    if (typeof remainingExamSlots === 'number') {
      return remainingExamSlots;
    }
    return 100;
  }, [examId, previewResult, remainingExamSlots]);

  const validRows = useMemo(
    () => (previewResult?.rows ?? []).filter((r) => r.status === 'valid'),
    [previewResult]
  );

  const filteredRows = useMemo(() => {
    const rows = previewResult?.rows ?? [];
    if (statusFilter === 'valid') return rows.filter((r) => r.status === 'valid');
    if (statusFilter === 'duplicate') {
      return rows.filter(
        (r) => r.status === 'duplicate_in_db' || r.status === 'duplicate_in_file'
      );
    }
    if (statusFilter === 'invalid') return rows.filter((r) => r.status === 'invalid');
    return rows;
  }, [previewResult, statusFilter]);

  const exceedsExamLimit = examId !== undefined && selectedRows.size > effectiveRemainingSlots;
  const busy = previewing || saving || downloadingTemplate;

  const validatePickedFile = (file: File | null) => {
    if (!file) return;
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.xlsx')) {
      setSelectedFile(null);
      setErrorMsg('Chỉ hỗ trợ file Excel định dạng .xlsx. Vui lòng dùng đúng file mẫu.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setSelectedFile(null);
      setErrorMsg('File Excel vượt quá dung lượng tối đa 20MB.');
      return;
    }
    setSelectedFile(file);
    setPreviewResult(null);
    setSelectedRows(new Set());
    setErrorMsg('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = '';
    validatePickedFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    if (busy) return;
    const file = e.dataTransfer.files?.[0] ?? null;
    validatePickedFile(file);
  };

  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    setErrorMsg('');
    try {
      const res = await questionsApi.downloadImportTemplate();
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'MauNhapCauHoi.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, 'Không thể tải file Excel mẫu.'));
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handlePreview = async () => {
    if (!selectedFile) return;
    setPreviewing(true);
    setErrorMsg('');
    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      if (effectiveDefaultCategory) {
        fd.append('defaultCategory', effectiveDefaultCategory);
      }
      if (selectedLevel) {
        fd.append('defaultLevel', selectedLevel);
      }
      if (examId !== undefined) {
        fd.append('examId', String(examId));
      }

      const res = await questionsApi.previewExcelImport(fd);
      const data = res.data;
      setPreviewResult(data);

      const validRowNumbers = data.rows
        .filter((r) => r.status === 'valid')
        .map((r) => r.rowNumber);

      const cap =
        examId !== undefined && typeof data.remainingExamCapacity === 'number'
          ? data.remainingExamCapacity
          : validRowNumbers.length;

      setSelectedRows(new Set(validRowNumbers.slice(0, Math.max(0, cap))));
      setStatusFilter('all');
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, 'Không thể đọc file Excel. Vui lòng kiểm tra lại định dạng.'));
    } finally {
      setPreviewing(false);
    }
  };

  const toggleRow = (rowNumber: number) => {
    setSelectedRows((prev) => {
      const next = new Set(prev);
      if (next.has(rowNumber)) next.delete(rowNumber);
      else next.add(rowNumber);
      return next;
    });
  };

  const toggleSelectAllValid = () => {
    if (selectedRows.size === validRows.length) {
      setSelectedRows(new Set());
    } else {
      setSelectedRows(new Set(validRows.map((r) => r.rowNumber)));
    }
  };

  const selectUpToExamCap = () => {
    if (!Number.isFinite(effectiveRemainingSlots)) return;
    const capped = validRows
      .slice(0, Math.max(0, effectiveRemainingSlots))
      .map((r) => r.rowNumber);
    setSelectedRows(new Set(capped));
  };

  const handleCommit = async () => {
    if (!previewResult || selectedRows.size === 0 || exceedsExamLimit) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const items = previewResult.rows
        .filter((r) => r.status === 'valid' && selectedRows.has(r.rowNumber))
        .map((r) => ({
          content: r.content,
          optionA: r.optionA,
          optionB: r.optionB,
          optionC: r.optionC ?? null,
          optionD: r.optionD ?? null,
          correctOption: r.correctOption,
          category: r.category,
          level: r.level,
          explanation: r.explanation ?? null,
          imageUrl: r.imageUrl ?? null,
          imageBase64: r.imageBase64 ?? null,
          imageExtension: r.imageExtension ?? null,
        }));

      const res = await questionsApi.commitExcelImport({
        items,
        examId,
      });

      await onSuccess(res.data);
      onClose();
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, 'Không thể lưu câu hỏi từ file Excel.'));
    } finally {
      setSaving(false);
    }
  };

  const renderStatusBadge = (row: ExcelImportPreviewRow) => {
    if (row.status === 'valid') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
          <Check size={11} aria-hidden="true" />
          Hợp lệ
        </span>
      );
    }
    if (row.status === 'duplicate_in_db' || row.status === 'duplicate_in_file') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
          <AlertCircle size={11} aria-hidden="true" />
          {row.status === 'duplicate_in_db' ? 'Trùng ngân hàng' : 'Trùng trong file'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-800">
        <XCircle size={11} aria-hidden="true" />
        Lỗi dữ liệu
      </span>
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !busy && onClose()}
      title={examId !== undefined ? 'Import Excel vào đề thi' : 'Import câu hỏi từ file Excel'}
      subtitle={
        examId !== undefined && examTitle
          ? `Lưu câu hỏi vào Ngân hàng và gắn trực tiếp vào đề "${examTitle}"`
          : 'Tải file Excel (.xlsx) theo mẫu để kiểm tra lỗi, lọc trùng và lưu hàng loạt'
      }
      size={previewResult ? '5xl' : '2xl'}
      headerIcon={<FileSpreadsheet size={20} aria-hidden="true" />}
      closeOnBackdrop={!busy}
      closeOnEsc={!busy}
      footer={
        previewResult ? (
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 w-full">
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setPreviewResult(null);
                setErrorMsg('');
              }}
              className="px-4 py-2.5 text-sm font-bold text-slate-700 border border-surface-border hover:bg-surface-muted rounded-xl transition-colors disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              Chọn file khác
            </button>
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="px-5 py-2.5 border border-surface-border text-slate-700 font-bold hover:bg-surface-muted rounded-xl transition-colors text-sm disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={saving || selectedRows.size === 0 || exceedsExamLimit}
                onClick={() => void handleCommit()}
                className="bg-primary text-white py-2.5 px-6 rounded-xl font-bold hover:bg-primary-dark disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 shadow-lg shadow-primary/15 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                {saving ? (
                  <>
                    <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <>
                    <Check size={16} aria-hidden="true" />
                    <span>
                      {examId !== undefined
                        ? `Lưu & gắn ${selectedRows.size} câu vào đề`
                        : `Lưu ${selectedRows.size} câu vào Ngân hàng`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {!previewResult && (
          <>
            {/* Template bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-blue-50/80 border border-blue-200">
              <div className="text-xs text-blue-900 space-y-0.5">
                <p className="font-bold">Chưa có file đúng cấu trúc?</p>
                <p className="text-blue-800">
                  Tải file Excel mẫu (.xlsx) gồm sẵn cột bắt buộc và hướng dẫn nhập liệu.
                </p>
              </div>
              <button
                type="button"
                disabled={downloadingTemplate}
                onClick={() => void handleDownloadTemplate()}
                className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-blue-300 text-blue-800 text-xs font-bold hover:bg-blue-100 transition-colors disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
              >
                {downloadingTemplate ? (
                  <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Download size={14} aria-hidden="true" />
                )}
                <span>Tải file mẫu</span>
              </button>
            </div>

            {examId !== undefined && Number.isFinite(effectiveRemainingSlots) && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
                <AlertCircle size={15} className="shrink-0 text-amber-600" aria-hidden="true" />
                <span>
                  Đề thi này còn trống <strong>{effectiveRemainingSlots}</strong>/100 vị trí câu hỏi.
                </span>
              </div>
            )}

            {/* Upload dropzone */}
            <label
              htmlFor={fileInputId}
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              className={`block w-full border-2 border-dashed rounded-2xl p-6 sm:p-8 text-center cursor-pointer transition-all focus-within:ring-2 focus-within:ring-primary/40 ${
                selectedFile
                  ? 'border-primary bg-primary-light/40'
                  : 'border-surface-border hover:border-primary/50 hover:bg-primary-light/20'
              }`}
            >
              <input
                ref={fileInputRef}
                id={fileInputId}
                type="file"
                accept=".xlsx"
                className="sr-only"
                onChange={handleFileChange}
              />
              {selectedFile ? (
                <div className="flex flex-col items-center gap-2">
                  <div className="w-12 h-12 rounded-2xl bg-primary-light text-primary flex items-center justify-center">
                    <FileSpreadsheet size={24} aria-hidden="true" />
                  </div>
                  <p className="font-bold text-slate-900 break-all">{selectedFile.name}</p>
                  <p className="text-sm text-slate-600">
                    {(selectedFile.size / 1024).toFixed(0)} KB
                  </p>
                  <p className="text-xs font-semibold text-primary">Nhấn để đổi file Excel khác</p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3">
                  <div className="w-14 h-14 rounded-2xl bg-surface-muted text-slate-500 flex items-center justify-center">
                    <Upload size={26} aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-bold text-slate-800">
                      Kéo thả hoặc nhấn để chọn file Excel
                    </p>
                    <p className="text-sm text-slate-500 mt-1">
                      Chỉ hỗ trợ định dạng .xlsx — Tối đa 20MB (1000 câu/lần)
                    </p>
                  </div>
                </div>
              )}
            </label>

            {/* Default metadata fallbacks */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor={
                      categoryMode === 'custom' ? customCategoryInputId : categorySelectId
                    }
                    className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                  >
                    Danh mục mặc định
                  </label>
                  <div className="flex items-center gap-2.5">
                    {categoryMode === 'select' && selectedCategory !== '' && (
                      <button
                        type="button"
                        onClick={() => setSelectedCategory('')}
                        className="text-[11px] font-semibold text-slate-500 hover:text-red-600 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
                      >
                        Bỏ chọn
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setCategoryMode((m) => (m === 'select' ? 'custom' : 'select'))
                      }
                      className="text-[11px] font-semibold text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
                    >
                      {categoryMode === 'custom' ? 'Chọn từ danh sách' : '+ Nhập danh mục mới'}
                    </button>
                  </div>
                </div>
                {categoryMode === 'custom' ? (
                  <input
                    id={customCategoryInputId}
                    type="text"
                    maxLength={50}
                    placeholder="VD: Toán, Tiếng Anh..."
                    className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                  />
                ) : (
                  <select
                    id={categorySelectId}
                    className={`w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 ${
                      selectedCategory === '' ? 'text-slate-400' : 'text-slate-900'
                    }`}
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                  >
                    <option value="" disabled hidden>
                      Chọn danh mục mặc định...
                    </option>
                    {categories.map((c) => (
                      <option key={c} value={c} className="text-slate-900">
                        {c}
                      </option>
                    ))}
                  </select>
                )}
                <p className="text-[11px] text-slate-500 mt-1">
                  Tùy chọn: chỉ áp dụng khi cột Danh mục trong Excel để trống.
                </p>
              </div>

              <div>
                <label
                  htmlFor={levelSelectId}
                  className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
                >
                  Độ khó mặc định
                </label>
                <select
                  id={levelSelectId}
                  className="w-full px-3.5 py-2.5 bg-surface-bg border border-surface-border rounded-xl text-sm text-slate-900 focus:bg-surface-card focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                  value={selectedLevel}
                  onChange={(e) => setSelectedLevel(e.target.value)}
                >
                  {LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Áp dụng cho các dòng để trống cột Độ khó.
                </p>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs font-semibold"
              >
                <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="button"
              disabled={!selectedFile || previewing}
              onClick={() => void handlePreview()}
              className="w-full py-3 bg-primary text-white font-bold rounded-xl hover:bg-primary-dark disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 shadow-lg shadow-primary/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              {previewing ? (
                <>
                  <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                  <span>Đang đọc và kiểm tra trùng lặp...</span>
                </>
              ) : (
                <>
                  <FileSpreadsheet size={18} aria-hidden="true" />
                  <span>Kiểm tra file Excel</span>
                </>
              )}
            </button>
          </>
        )}

        {previewResult && (
          <div className="space-y-3.5">
            {/* Summary metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl border border-surface-border bg-surface-bg">
                <div className="text-[11px] font-bold text-slate-500 uppercase">Tổng số dòng</div>
                <div className="text-lg font-black text-slate-900">{previewResult.totalRows}</div>
              </div>
              <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50">
                <div className="text-[11px] font-bold text-emerald-700 uppercase">Hợp lệ</div>
                <div className="text-lg font-black text-emerald-900">{previewResult.validCount}</div>
              </div>
              <div className="p-3 rounded-xl border border-amber-200 bg-amber-50">
                <div className="text-[11px] font-bold text-amber-700 uppercase">
                  Trùng (bỏ qua)
                </div>
                <div className="text-lg font-black text-amber-900">
                  {previewResult.duplicateCount}
                </div>
              </div>
              <div className="p-3 rounded-xl border border-red-200 bg-red-50">
                <div className="text-[11px] font-bold text-red-700 uppercase">Lỗi dữ liệu</div>
                <div className="text-lg font-black text-red-900">{previewResult.invalidCount}</div>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs font-semibold"
              >
                <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            {exceedsExamLimit && (
              <div
                role="alert"
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-red-800"
              >
                <div className="flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0 text-red-600" aria-hidden="true" />
                  <span>
                    Bạn đang chọn {selectedRows.size} câu, vượt quá số chỗ trống còn lại của đề
                    thi ({effectiveRemainingSlots} câu).
                  </span>
                </div>
                <button
                  type="button"
                  onClick={selectUpToExamCap}
                  className="shrink-0 px-3 py-1.5 rounded-lg bg-white border border-red-300 text-red-800 font-bold hover:bg-red-100 transition-colors"
                >
                  Chọn tối đa {effectiveRemainingSlots} câu đầu
                </button>
              </div>
            )}

            {/* Filter & select all bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: 'all', label: `Tất cả (${previewResult.totalRows})` },
                    { key: 'valid', label: `Hợp lệ (${previewResult.validCount})` },
                    { key: 'duplicate', label: `Trùng (${previewResult.duplicateCount})` },
                    { key: 'invalid', label: `Lỗi (${previewResult.invalidCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    aria-pressed={statusFilter === tab.key}
                    onClick={() => setStatusFilter(tab.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                      statusFilter === tab.key
                        ? 'bg-primary text-white border-primary'
                        : 'bg-surface-card text-slate-700 border-surface-border hover:border-primary/40'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {validRows.length > 0 && (
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={selectedRows.size === validRows.length}
                    onChange={toggleSelectAllValid}
                    className="w-4 h-4 accent-primary rounded"
                  />
                  <span>
                    Chọn tất cả câu hợp lệ ({selectedRows.size}/{validRows.length})
                  </span>
                </label>
              )}
            </div>

            {/* Preview table */}
            <div
              tabIndex={0}
              role="region"
              aria-label="Bảng xem trước câu hỏi import từ Excel"
              className="max-h-[46vh] overflow-auto border border-surface-border rounded-xl bg-surface-card focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <table className="w-full text-left border-separate border-spacing-0 text-xs">
                <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700">
                  <tr>
                    <th scope="col" className="p-2.5 border-b border-surface-border w-10 text-center">
                      Chọn
                    </th>
                    <th scope="col" className="p-2.5 border-b border-surface-border w-14">
                      Dòng
                    </th>
                    <th scope="col" className="p-2.5 border-b border-surface-border w-44">
                      Trạng thái
                    </th>
                    <th scope="col" className="p-2.5 border-b border-surface-border min-w-[260px]">
                      Nội dung &amp; Đáp án
                    </th>
                    <th scope="col" className="p-2.5 border-b border-surface-border w-36">
                      Phân loại
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-slate-500 italic">
                        Không có dòng nào thuộc bộ lọc này.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => {
                      const isValid = row.status === 'valid';
                      const isChecked = isValid && selectedRows.has(row.rowNumber);
                      return (
                        <tr
                          key={row.rowNumber}
                          className={
                            isChecked
                              ? 'bg-primary-light/20'
                              : row.status === 'invalid'
                                ? 'bg-red-50/40'
                                : row.status !== 'valid'
                                  ? 'bg-amber-50/40'
                                  : ''
                          }
                        >
                          <td className="p-2.5 border-b border-surface-border text-center align-top">
                            <input
                              type="checkbox"
                              disabled={!isValid}
                              checked={isChecked}
                              onChange={() => toggleRow(row.rowNumber)}
                              aria-label={`Chọn câu hỏi dòng ${row.rowNumber}`}
                              className="w-4 h-4 accent-primary rounded disabled:opacity-35"
                            />
                          </td>
                          <td className="p-2.5 border-b border-surface-border font-bold text-slate-600 align-top">
                            #{row.rowNumber}
                          </td>
                          <td className="p-2.5 border-b border-surface-border align-top space-y-1">
                            <div>{renderStatusBadge(row)}</div>
                            {row.status !== 'valid' && (
                              <p className="text-[11px] text-slate-700 leading-snug">
                                {row.message}
                              </p>
                            )}
                          </td>
                          <td className="p-2.5 border-b border-surface-border align-top space-y-1.5">
                            <div className="flex items-start gap-2 flex-wrap">
                              <p className="font-bold text-slate-900 leading-snug break-words flex-1 min-w-0">
                                {row.content || <span className="italic text-slate-400">(Trống)</span>}
                              </p>
                              {(row.imageUrl || row.imageBase64) && (
                                <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-[10px] font-bold">
                                  <ImageIcon size={10} aria-hidden="true" /> Có ảnh
                                </span>
                              )}
                            </div>
                            {(row.imageUrl || row.imageBase64) && (
                              <div>
                                <PreviewThumbnail
                                  key={row.imageUrl || `b64-${row.rowNumber}`}
                                  src={
                                    row.imageUrl
                                      ? (getImageUrl(row.imageUrl) ?? '')
                                      : `data:${row.imageMimeType || 'image/png'};base64,${row.imageBase64}`
                                  }
                                  alt={`Ảnh xem trước dòng ${row.rowNumber}`}
                                />
                              </div>
                            )}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                              {[
                                { letter: 'A', text: row.optionA },
                                { letter: 'B', text: row.optionB },
                                { letter: 'C', text: row.optionC },
                                { letter: 'D', text: row.optionD },
                              ]
                                .filter((o) => o.text)
                                .map((opt) => (
                                  <div
                                    key={opt.letter}
                                    className={`px-2 py-1 rounded-lg border text-[11px] break-words ${
                                      row.correctOption === opt.letter
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900 font-bold'
                                        : 'bg-surface-bg border-surface-border text-slate-700'
                                    }`}
                                  >
                                    {opt.letter}. {opt.text}
                                  </div>
                                ))}
                            </div>
                          </td>
                          <td className="p-2.5 border-b border-surface-border align-top space-y-1">
                            {row.category ? (
                              <span className="inline-block px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold text-[10px]">
                                {row.category}
                              </span>
                            ) : (
                              <span className="text-[11px] text-red-600 font-semibold">
                                Thiếu danh mục
                              </span>
                            )}
                            <div>
                              <span className="inline-block px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[10px]">
                                {row.level || 'Chưa rõ'}
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};

const ExcelQuestionImportModal: React.FC<ExcelQuestionImportModalProps> = (props) => {
  if (!props.isOpen) return null;
  return <ExcelQuestionImportModalInner {...props} />;
};

export default ExcelQuestionImportModal;

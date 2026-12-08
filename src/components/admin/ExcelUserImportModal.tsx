import React, { useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  usersApi,
  type UserExcelImportCommitResponse,
  type UserExcelImportPreviewResponse,
  type UserExcelImportPreviewRow,
} from '../../api/services';
import { ConfirmDialog, Modal } from '../ui';

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_PASSWORD_BYTES = 72;
const MIN_PASSWORD_LENGTH = 6;
const PAGE_SIZE = 20;

export interface ExcelUserImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (result: UserExcelImportCommitResponse) => void | Promise<void>;
}

const getApiErrorMessage = (err: unknown, fallback: string): string => {
  const axiosErr = err as { response?: { data?: { message?: string } } };
  const msg = axiosErr?.response?.data?.message;
  return typeof msg === 'string' && msg.trim() ? msg : fallback;
};

const getUtf8ByteLength = (value: string): number => new TextEncoder().encode(value).length;

const validateDefaultPasswordInput = (pwd: string): string | null => {
  if (!pwd || !pwd.trim()) {
    return 'Mật khẩu mặc định không được để trống.';
  }
  if (pwd.length < MIN_PASSWORD_LENGTH) {
    return `Mật khẩu mặc định phải có ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`;
  }
  if (getUtf8ByteLength(pwd) > MAX_PASSWORD_BYTES) {
    return `Mật khẩu mặc định không được vượt quá ${MAX_PASSWORD_BYTES} byte UTF-8.`;
  }
  return null;
};

const ExcelUserImportModalInner: React.FC<ExcelUserImportModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [defaultPassword, setDefaultPassword] = useState('123456');
  const [showDefaultPassword, setShowDefaultPassword] = useState(false);

  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [previewResult, setPreviewResult] = useState<UserExcelImportPreviewResponse | null>(null);
  const [selectedRows, setSelectedRows] = useState<Set<number>>(new Set());
  const [statusFilter, setStatusFilter] = useState<'all' | 'valid' | 'duplicate' | 'invalid'>('all');
  const [currentPage, setCurrentPage] = useState(1);

  const [commitResult, setCommitResult] = useState<UserExcelImportCommitResponse | null>(null);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileInputId = useId();
  const defaultPasswordId = useId();

  const busy = previewing || saving || downloadingTemplate;
  const hasHeaderError = Boolean(previewResult?.headerError);
  const hasUncommittedPreview = Boolean(previewResult && !previewResult.headerError && !commitResult);

  const validRows = useMemo(
    () => (previewResult && !previewResult.headerError ? previewResult.rows.filter((r) => r.status === 'valid') : []),
    [previewResult]
  );

  const filteredRows = useMemo(() => {
    if (!previewResult || previewResult.headerError) return [];
    const rows = previewResult.rows;
    if (statusFilter === 'valid') return rows.filter((r) => r.status === 'valid');
    if (statusFilter === 'duplicate') {
      return rows.filter(
        (r) => r.status === 'duplicate_in_db' || r.status === 'duplicate_in_file'
      );
    }
    if (statusFilter === 'invalid') return rows.filter((r) => r.status === 'invalid');
    return rows;
  }, [previewResult, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, safePage]);

  const resetPreviewState = () => {
    setPreviewResult(null);
    setSelectedRows(new Set());
    setCommitResult(null);
    setStatusFilter('all');
    setCurrentPage(1);
  };

  const validatePickedFile = (file: File | null) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setSelectedFile(null);
      resetPreviewState();
      setErrorMsg('Chỉ hỗ trợ file Excel định dạng .xlsx. Vui lòng dùng đúng file mẫu.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setSelectedFile(null);
      resetPreviewState();
      setErrorMsg('File Excel vượt quá dung lượng tối đa 5MB.');
      return;
    }
    setSelectedFile(file);
    resetPreviewState();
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

  const handleDefaultPasswordChange = (value: string) => {
    setDefaultPassword(value);
    if (previewResult || commitResult) {
      resetPreviewState();
    }
    if (errorMsg) setErrorMsg('');
  };

  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    setErrorMsg('');
    try {
      const res = await usersApi.downloadImportTemplate();
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'MauNhapHocSinh.xlsx';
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
    if (!selectedFile || busy) return;
    const pwdErr = validateDefaultPasswordInput(defaultPassword);
    if (pwdErr) {
      setErrorMsg(pwdErr);
      return;
    }

    setPreviewing(true);
    setErrorMsg('');
    setCommitResult(null);
    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      fd.append('defaultPassword', defaultPassword);

      const res = await usersApi.previewExcelImport(fd);
      const data = res.data;
      setPreviewResult(data);
      // Không tự động chọn tất cả ngầm — để Admin chủ động xác nhận số lượng tài khoản sẽ tạo
      setSelectedRows(new Set());
      setStatusFilter('all');
      setCurrentPage(1);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, 'Không thể đọc file Excel. Vui lòng kiểm tra lại định dạng.'));
    } finally {
      setPreviewing(false);
    }
  };

  const toggleRow = (rowNumber: number) => {
    if (hasHeaderError || busy) return;
    setSelectedRows((prev) => {
      const next = new Set(prev);
      if (next.has(rowNumber)) next.delete(rowNumber);
      else next.add(rowNumber);
      return next;
    });
  };

  const toggleSelectAllValid = () => {
    if (hasHeaderError || busy || validRows.length === 0) return;
    if (selectedRows.size === validRows.length) {
      setSelectedRows(new Set());
    } else {
      setSelectedRows(new Set(validRows.map((r) => r.rowNumber)));
    }
  };

  const handleCommit = async () => {
    if (!selectedFile || !previewResult || hasHeaderError || selectedRows.size === 0 || busy) return;
    const pwdErr = validateDefaultPasswordInput(defaultPassword);
    if (pwdErr) {
      setErrorMsg(pwdErr);
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      fd.append('defaultPassword', defaultPassword);
      const orderedSelection = Array.from(selectedRows).sort((a, b) => a - b);
      for (const rowNum of orderedSelection) {
        fd.append('selectedRowNumbers', String(rowNum));
      }

      const res = await usersApi.commitExcelImport(fd);
      setCommitResult(res.data);
      await onSuccess(res.data);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, 'Không thể lưu danh sách học sinh từ file Excel.'));
    } finally {
      setSaving(false);
    }
  };

  const requestClose = () => {
    if (busy) return;
    if (hasUncommittedPreview) {
      setConfirmCloseOpen(true);
      return;
    }
    onClose();
  };

  const renderStatusBadge = (row: UserExcelImportPreviewRow) => {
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
          {row.status === 'duplicate_in_db' ? 'Đã có trên hệ thống' : 'Trùng trong file'}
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

  const duplicateTotal =
    (previewResult?.duplicateInDbCount ?? 0) + (previewResult?.duplicateInFileCount ?? 0);

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={requestClose}
        title="Import học sinh từ file Excel"
        subtitle="Tải file Excel (.xlsx) theo mẫu để kiểm tra dữ liệu, lọc trùng và tạo tài khoản học sinh hàng loạt"
        size={previewResult && !hasHeaderError && !commitResult ? '5xl' : '2xl'}
        headerIcon={<FileSpreadsheet size={20} aria-hidden="true" />}
        closeOnBackdrop={!busy}
        closeOnEsc={!busy}
        footer={
          commitResult ? (
            <div className="flex justify-end w-full">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 bg-slate-900 text-white text-sm font-bold rounded-xl hover:bg-slate-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/40"
              >
                Đóng
              </button>
            </div>
          ) : previewResult ? (
            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 w-full">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  resetPreviewState();
                  setErrorMsg('');
                }}
                className="px-4 py-2.5 text-sm font-bold text-slate-700 border border-surface-border hover:bg-surface-muted rounded-xl transition-colors disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                Chọn file khác
              </button>
              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={requestClose}
                  className="px-5 py-2.5 border border-surface-border text-slate-700 font-bold hover:bg-surface-muted rounded-xl transition-colors text-sm disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={busy || hasHeaderError || selectedRows.size === 0}
                  onClick={() => void handleCommit()}
                  className="bg-primary text-white py-2.5 px-6 rounded-xl font-bold hover:bg-primary-dark disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 shadow-lg shadow-primary/15 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  {saving ? (
                    <>
                      <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                      <span>Đang tạo tài khoản...</span>
                    </>
                  ) : (
                    <>
                      <Check size={16} aria-hidden="true" />
                      <span>Tạo {selectedRows.size} tài khoản</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 w-full">
              <button
                type="button"
                disabled={busy}
                onClick={requestClose}
                className="px-5 py-2.5 border border-surface-border text-slate-700 font-bold hover:bg-surface-muted rounded-xl transition-colors text-sm disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busy || !selectedFile}
                onClick={() => void handlePreview()}
                className="bg-primary text-white py-2.5 px-6 rounded-xl font-bold hover:bg-primary-dark disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 shadow-lg shadow-primary/15 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                {previewing ? (
                  <>
                    <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                    <span>Đang kiểm tra file...</span>
                  </>
                ) : (
                  <>
                    <FileSpreadsheet size={16} aria-hidden="true" />
                    <span>Xem trước & Kiểm tra</span>
                  </>
                )}
              </button>
            </div>
          )
        }
      >
        <div className="space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold"
            >
              <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Commit Result Summary */}
          {commitResult ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                <CheckCircle2 size={22} className="text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1 text-sm text-emerald-950">
                  <p className="font-black text-base">
                    Đã tạo thành công {commitResult.createdCount} tài khoản học sinh!
                  </p>
                  <p className="text-xs font-medium text-emerald-800">
                    Số dòng bỏ qua do trùng lặp: <strong>{commitResult.skippedDuplicates}</strong>
                  </p>
                </div>
              </div>

              {commitResult.skippedUsers.length > 0 && (
                <div className="border border-amber-200 bg-amber-50/70 rounded-2xl p-4 space-y-2">
                  <p className="text-xs font-bold text-amber-900 uppercase tracking-wider">
                    Danh sách dòng bị bỏ qua ({commitResult.skippedUsers.length})
                  </p>
                  <div className="max-h-56 overflow-y-auto divide-y divide-amber-200/70">
                    {commitResult.skippedUsers.map((s) => (
                      <div key={`${s.rowNumber}-${s.username}`} className="py-2 text-xs flex items-center justify-between gap-3">
                        <span className="font-bold text-slate-900">
                          Dòng {s.rowNumber} — @{s.username}
                        </span>
                        <span className="text-amber-900 font-medium text-right">{s.reason}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : !previewResult ? (
            <>
              {/* Template bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-blue-50/80 border border-blue-200">
                <div className="text-xs text-blue-900 space-y-0.5">
                  <p className="font-bold">Chưa có file đúng cấu trúc?</p>
                  <p className="text-blue-800">
                    Tải file Excel mẫu (.xlsx) gồm sẵn các cột học sinh và hướng dẫn nhập liệu.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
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

              {/* Default Password input */}
              <div className="p-4 rounded-2xl bg-surface-bg border border-surface-border space-y-2">
                <label
                  htmlFor={defaultPasswordId}
                  className="flex items-center gap-1.5 text-xs font-bold text-slate-700 uppercase tracking-wider"
                >
                  <KeyRound size={14} className="text-primary" aria-hidden="true" />
                  <span>Mật khẩu mặc định (áp dụng khi ô Mật khẩu trong Excel trống)</span>
                </label>
                <div className="relative">
                  <input
                    id={defaultPasswordId}
                    type={showDefaultPassword ? 'text' : 'password'}
                    disabled={busy}
                    value={defaultPassword}
                    onChange={(e) => handleDefaultPasswordChange(e.target.value)}
                    placeholder="Tối thiểu 6 ký tự (mặc định: 123456)"
                    className="w-full pl-3.5 pr-11 py-2.5 bg-surface-card border border-surface-border rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 disabled:opacity-60"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setShowDefaultPassword((prev) => !prev)}
                    aria-label={showDefaultPassword ? 'Ẩn mật khẩu mặc định' : 'Hiện mật khẩu mặc định'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-surface-muted transition-colors"
                  >
                    {showDefaultPassword ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  Mật khẩu bắt buộc tối thiểu 6 ký tự, tối đa 72 byte UTF-8. Tất cả tài khoản import được gán vai trò học sinh (User).
                </p>
              </div>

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
                  disabled={busy}
                  className="sr-only"
                  onChange={handleFileChange}
                />
                {selectedFile ? (
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-12 h-12 rounded-2xl bg-primary-light text-primary flex items-center justify-center">
                      <FileSpreadsheet size={24} aria-hidden="true" />
                    </div>
                    <p className="font-bold text-slate-900 break-all">{selectedFile.name}</p>
                    <p className="text-sm text-slate-600">{(selectedFile.size / 1024).toFixed(0)} KB</p>
                    <p className="text-xs font-semibold text-primary">Nhấn để đổi file Excel khác</p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-3">
                    <div className="w-14 h-14 rounded-2xl bg-surface-muted text-slate-500 flex items-center justify-center">
                      <Upload size={26} aria-hidden="true" />
                    </div>
                    <div>
                      <p className="font-bold text-slate-800">Kéo thả hoặc nhấn để chọn file Excel</p>
                      <p className="text-sm text-slate-500 mt-1">
                        Chỉ hỗ trợ định dạng .xlsx — Tối đa 5MB (1.000 học sinh/lần)
                      </p>
                    </div>
                  </div>
                )}
              </label>
            </>
          ) : hasHeaderError ? (
            /* Structural HeaderError State: Disable selection & commit, require new file/preview */
            <div
              role="alert"
              className="p-5 rounded-2xl bg-red-50 border border-red-200 flex items-start gap-3 text-red-900"
            >
              <XCircle size={22} className="text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1.5 text-sm">
                <p className="font-black">Cấu trúc file Excel chưa hợp lệ</p>
                <p className="font-medium text-red-800">{previewResult.headerError}</p>
                <p className="text-xs text-red-700">
                  Vui lòng chỉnh sửa lại file theo đúng file mẫu và nhấn &ldquo;Chọn file khác&rdquo; để kiểm tra lại.
                </p>
              </div>
            </div>
          ) : (
            /* Valid Preview State with Explicit Selection & Pagination */
            <div className="space-y-4">
              {/* Summary Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-surface-bg border border-surface-border">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => { setStatusFilter('all'); setCurrentPage(1); }}
                    className={`px-3 py-1.5 rounded-xl border transition-colors ${
                      statusFilter === 'all'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-surface-card text-slate-700 border-surface-border hover:bg-surface-muted'
                    }`}
                  >
                    Tất cả ({previewResult.totalRows})
                  </button>
                  <button
                    type="button"
                    onClick={() => { setStatusFilter('valid'); setCurrentPage(1); }}
                    className={`px-3 py-1.5 rounded-xl border transition-colors ${
                      statusFilter === 'valid'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                    }`}
                  >
                    Hợp lệ ({previewResult.validCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => { setStatusFilter('duplicate'); setCurrentPage(1); }}
                    className={`px-3 py-1.5 rounded-xl border transition-colors ${
                      statusFilter === 'duplicate'
                        ? 'bg-amber-700 text-white border-amber-700'
                        : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                    }`}
                  >
                    Trùng lặp ({duplicateTotal})
                  </button>
                  <button
                    type="button"
                    onClick={() => { setStatusFilter('invalid'); setCurrentPage(1); }}
                    className={`px-3 py-1.5 rounded-xl border transition-colors ${
                      statusFilter === 'invalid'
                        ? 'bg-red-700 text-white border-red-700'
                        : 'bg-red-50 text-red-800 border-red-200 hover:bg-red-100'
                    }`}
                  >
                    Lỗi ({previewResult.invalidCount})
                  </button>
                </div>

                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-bold text-slate-700">
                    Sẽ tạo:{' '}
                    <span className="text-primary font-black">
                      {selectedRows.size} / {validRows.length}
                    </span>{' '}
                    tài khoản
                  </span>
                  {validRows.length > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={toggleSelectAllValid}
                      className="px-3 py-1.5 rounded-xl bg-primary-light text-primary-dark text-xs font-bold hover:bg-primary/20 transition-colors disabled:opacity-50"
                    >
                      {selectedRows.size === validRows.length
                        ? 'Bỏ chọn tất cả'
                        : `Chọn tất cả (${validRows.length} dòng hợp lệ)`}
                    </button>
                  )}
                </div>
              </div>

              {/* Paginated Table */}
              <div className="border border-surface-border rounded-2xl overflow-hidden bg-surface-card">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-surface-bg border-b border-surface-border text-slate-600 uppercase tracking-wider">
                        <th className="py-2.5 px-3 w-10 text-center">Chọn</th>
                        <th className="py-2.5 px-3 w-14">Dòng</th>
                        <th className="py-2.5 px-3">Tên đăng nhập</th>
                        <th className="py-2.5 px-3">Họ và tên</th>
                        <th className="py-2.5 px-3">Email</th>
                        <th className="py-2.5 px-3">Mật khẩu</th>
                        <th className="py-2.5 px-3">Trạng thái</th>
                        <th className="py-2.5 px-3">Ghi chú</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-border">
                      {paginatedRows.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-500 font-medium">
                            Không có dòng nào phù hợp bộ lọc hiện tại.
                          </td>
                        </tr>
                      ) : (
                        paginatedRows.map((row) => {
                          const isValid = row.status === 'valid';
                          const isChecked = isValid && selectedRows.has(row.rowNumber);
                          return (
                            <tr
                              key={row.rowNumber}
                              className={isChecked ? 'bg-primary-light/25' : 'hover:bg-surface-bg/60'}
                            >
                              <td className="py-2.5 px-3 text-center">
                                <input
                                  type="checkbox"
                                  disabled={!isValid || busy}
                                  checked={isChecked}
                                  onChange={() => toggleRow(row.rowNumber)}
                                  aria-label={`Chọn dòng ${row.rowNumber} (${row.username || 'không rõ'})`}
                                  className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                                />
                              </td>
                              <td className="py-2.5 px-3 font-mono font-bold text-slate-600">
                                {row.rowNumber}
                              </td>
                              <td className="py-2.5 px-3 font-bold text-slate-900">
                                {row.username || <span className="text-slate-400 italic">(Trống)</span>}
                              </td>
                              <td className="py-2.5 px-3 text-slate-800">
                                {row.fullName || <span className="text-slate-400 italic">(Trống)</span>}
                              </td>
                              <td className="py-2.5 px-3 text-slate-600">
                                {row.email || <span className="text-slate-400">—</span>}
                              </td>
                              <td className="py-2.5 px-3">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                    row.hasCustomPassword
                                      ? 'bg-indigo-50 text-indigo-700'
                                      : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {row.hasCustomPassword ? 'Riêng trong file' : 'Mặc định'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">{renderStatusBadge(row)}</td>
                              <td className="py-2.5 px-3 text-slate-600 max-w-xs break-words">
                                {row.message}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between px-4 py-2.5 bg-surface-bg border-t border-surface-border text-xs">
                    <span className="text-slate-600 font-medium">
                      Trang <strong>{safePage}</strong> / {totalPages} ({filteredRows.length} dòng)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-surface-border bg-surface-card text-slate-700 font-bold hover:bg-surface-muted disabled:opacity-40"
                      >
                        <ChevronLeft size={14} aria-hidden="true" />
                        Trước
                      </button>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-surface-border bg-surface-card text-slate-700 font-bold hover:bg-surface-muted disabled:opacity-40"
                      >
                        Sau
                        <ChevronRight size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={confirmCloseOpen}
        onClose={() => setConfirmCloseOpen(false)}
        onConfirm={() => {
          setConfirmCloseOpen(false);
          onClose();
        }}
        title="Đóng cửa sổ import?"
        description="Bạn có danh sách học sinh đã xem trước nhưng chưa lưu. Nếu đóng bây giờ, kết quả kiểm tra sẽ bị hủy."
        confirmLabel="Đóng và hủy"
        cancelLabel="Tiếp tục kiểm tra"
        variant="warning"
      />
    </>
  );
};

const ExcelUserImportModal: React.FC<ExcelUserImportModalProps> = (props) => {
  if (!props.isOpen) return null;
  return <ExcelUserImportModalInner {...props} />;
};

export default ExcelUserImportModal;

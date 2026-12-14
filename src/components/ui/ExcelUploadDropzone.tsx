import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import './ExcelUploadDropzone.css';

const RING_CIRCUMFERENCE = 289;

const EXT_COLORS: Record<string, string> = {
  xlsx: '#1B8F3D',
  xls: '#16803C',
  csv: '#0F766E',
  pdf: '#E5484D',
  png: '#8E4EC6',
  jpg: '#0090FF',
  jpeg: '#0090FF',
  doc: '#2B63D9',
  docx: '#2B63D9',
  zip: '#C27A12',
};

type AnimPhase = 'idle' | 'uploading' | 'done' | 'error' | 'exiting';

interface VisualFileMeta {
  name: string;
  size: number;
  ext: string;
  tagColor: string;
}

export interface ExcelUploadDropzoneProps {
  selectedFile: File | null;
  maxBytes: number;
  maxSizeLabel: string;
  accept?: string;
  hintText?: string;
  disabled?: boolean;
  ariaLabel?: string;
  onFileAccepted: (file: File) => void;
  onValidationError: (message: string) => void;
}

const formatFileSize = (bytes: number): string =>
  bytes < 1048576
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1048576).toFixed(1)} MB`;

const extractMeta = (file: File): VisualFileMeta => {
  const match = /\.([a-z0-9]+)$/i.exec(file.name);
  const rawExt = (match?.[1] || 'file').toLowerCase();
  return {
    name: file.name,
    size: file.size,
    ext: rawExt.slice(0, 4).toUpperCase(),
    tagColor: EXT_COLORS[rawExt] || '#64748B',
  };
};

export const ExcelUploadDropzone: React.FC<ExcelUploadDropzoneProps> = ({
  selectedFile,
  maxBytes,
  maxSizeLabel,
  accept = '.xlsx',
  hintText,
  disabled = false,
  ariaLabel = 'Tải lên file Excel (.xlsx)',
  onFileAccepted,
  onValidationError,
}) => {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const ringRef = useRef<SVGCircleElement>(null);
  const metaTextRef = useRef<HTMLSpanElement>(null);
  const dragDepthRef = useRef(0);
  const rafRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const mountedRef = useRef(true);
  const disabledRef = useRef(disabled);

  const [isDragging, setIsDragging] = useState(false);
  const [animPhase, setAnimPhase] = useState<AnimPhase>('idle');
  const [animFile, setAnimFile] = useState<VisualFileMeta | null>(null);
  const [animTargetFile, setAnimTargetFile] = useState<File | null>(null);
  const [shouldDropAnim, setShouldDropAnim] = useState(false);
  const [animKey, setAnimKey] = useState(0);
  const [animStatusLabel, setAnimStatusLabel] = useState('');
  const [liveMessage, setLiveMessage] = useState('');

  const clearScheduled = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      if (mountedRef.current) fn();
    }, ms);
    timersRef.current.push(id);
  }, []);

  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearScheduled();
    };
  }, [clearScheduled]);

  // Derive effective visual state so external selectedFile resets/restores stay in sync cleanly
  let effectivePhase: AnimPhase = animPhase;
  let effectiveVisualFile: VisualFileMeta | null = animFile;
  let effectiveStatusLabel = animStatusLabel;

  if (animPhase === 'uploading' && disabled && selectedFile) {
    effectivePhase = 'done';
    effectiveVisualFile = extractMeta(selectedFile);
    effectiveStatusLabel = `· ${formatFileSize(selectedFile.size)}`;
  } else if (animPhase === 'idle' && selectedFile) {
    effectivePhase = 'done';
    effectiveVisualFile = extractMeta(selectedFile);
    effectiveStatusLabel = `· ${formatFileSize(selectedFile.size)}`;
  } else if (animPhase === 'done' && !selectedFile) {
    effectivePhase = 'idle';
    effectiveVisualFile = null;
    effectiveStatusLabel = '';
  } else if (animPhase === 'done' && selectedFile && animTargetFile !== selectedFile) {
    effectiveVisualFile = extractMeta(selectedFile);
    effectiveStatusLabel = `· ${formatFileSize(selectedFile.size)}`;
  }

  // Sync SVG strokeDashoffset with non-animating phases via DOM ref only
  useEffect(() => {
    if (!ringRef.current) return;
    if (effectivePhase === 'done') {
      ringRef.current.style.strokeDashoffset = '0';
    } else if (effectivePhase === 'idle') {
      ringRef.current.style.strokeDashoffset = String(RING_CIRCUMFERENCE);
    }
  }, [effectivePhase]);

  const isTransient =
    effectivePhase === 'uploading' ||
    effectivePhase === 'error' ||
    effectivePhase === 'exiting';

  const processFile = useCallback(
    (file: File | null) => {
      if (!file || disabled || isTransient) return;

      clearScheduled();
      const meta = extractMeta(file);
      const isWrongType = !file.name.toLowerCase().endsWith('.xlsx');
      const isTooBig = file.size > maxBytes;
      const hasError = isWrongType || isTooBig;

      const reducedMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      setIsDragging(false);
      dragDepthRef.current = 0;
      setAnimFile(meta);
      setAnimTargetFile(hasError ? null : file);
      setShouldDropAnim(!reducedMotion);
      setAnimKey((prev) => prev + 1);
      setAnimPhase('uploading');
      setAnimStatusLabel('· 0%');

      if (ringRef.current) {
        ringRef.current.style.strokeDashoffset = String(RING_CIRCUMFERENCE);
      }

      if (!hasError) {
        onFileAccepted(file);
      } else if (isWrongType) {
        onValidationError('Chỉ hỗ trợ file Excel định dạng .xlsx. Vui lòng dùng đúng file mẫu.');
      } else {
        onValidationError(`File Excel vượt quá dung lượng tối đa ${maxSizeLabel}.`);
      }

      const startAt = performance.now() + (reducedMotion ? 0 : 400);
      const duration = reducedMotion ? 180 : 1100;

      const step = (now: number) => {
        if (!mountedRef.current) return;

        if (!hasError && disabledRef.current) {
          const formattedSize = formatFileSize(file.size);
          if (ringRef.current) ringRef.current.style.strokeDashoffset = '0';
          if (metaTextRef.current) metaTextRef.current.textContent = `· ${formattedSize}`;
          setAnimStatusLabel(`· ${formattedSize}`);
          setAnimPhase('done');
          return;
        }

        const k = Math.max(0, Math.min(1, (now - startAt) / duration));
        let eased = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        if (hasError) {
          eased = Math.min(eased, 0.18);
        }

        if (ringRef.current) {
          ringRef.current.style.strokeDashoffset = (RING_CIRCUMFERENCE * (1 - eased)).toFixed(1);
        }
        if (metaTextRef.current) {
          metaTextRef.current.textContent = `· ${Math.round(eased * 100)}%`;
        }

        if (k < 1) {
          rafRef.current = window.requestAnimationFrame(step);
          return;
        }

        if (hasError) {
          const shortErr = isWrongType ? 'Chỉ nhận .xlsx' : `Quá ${maxSizeLabel}`;
          setAnimPhase('error');
          setAnimStatusLabel(`· ${shortErr}`);
          if (metaTextRef.current) {
            metaTextRef.current.textContent = `· ${shortErr}`;
          }
          setLiveMessage(
            isWrongType
              ? 'Định dạng không hợp lệ. Chỉ hỗ trợ file Excel .xlsx.'
              : `File vượt quá giới hạn ${maxSizeLabel}.`
          );

          schedule(() => {
            setAnimPhase('exiting');
            schedule(() => {
              setAnimPhase('idle');
              setAnimFile(null);
              setAnimTargetFile(null);
              setAnimStatusLabel('');
              setShouldDropAnim(false);
            }, 340);
          }, reducedMotion ? 850 : 1550);
        } else {
          const formattedSize = formatFileSize(file.size);
          setAnimPhase('done');
          setAnimStatusLabel(`· ${formattedSize}`);
          if (metaTextRef.current) {
            metaTextRef.current.textContent = `· ${formattedSize}`;
          }
          setLiveMessage(`Đã chọn file ${file.name}, dung lượng ${formattedSize}.`);
        }
      };

      rafRef.current = window.requestAnimationFrame(step);
    },
    [
      clearScheduled,
      disabled,
      isTransient,
      maxBytes,
      maxSizeLabel,
      onFileAccepted,
      onValidationError,
      schedule,
    ]
  );

  const openPicker = () => {
    if (disabled || isTransient) return;
    fileInputRef.current?.click();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled || isTransient) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      openPicker();
    } else if (e.key === ' ') {
      e.preventDefault();
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled || isTransient) return;
    if (e.key === ' ') {
      e.preventDefault();
      openPicker();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = '';
    processFile(file);
  };

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types?.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    if (!disabled && !isTransient) {
      setIsDragging(true);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types?.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = disabled || isTransient ? 'none' : 'copy';
  };

  const handleDragLeave = () => {
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (disabled || isTransient) return;
    const file = e.dataTransfer.files?.[0] ?? null;
    processFile(file);
  };

  const isUp = effectivePhase !== 'idle';
  const rootClassName = [
    'qc-u432',
    isDragging ? 'is-drag' : '',
    isUp ? 'is-up' : '',
    effectivePhase === 'done' ? 'is-done' : '',
    effectivePhase === 'error' ? 'is-err' : '',
    effectivePhase === 'exiting' ? 'is-out' : '',
    disabled ? 'is-disabled' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={rootClassName}>
      <div
        className="qc-u432-dz"
        tabIndex={disabled ? -1 : 0}
        role="button"
        aria-label={
          effectiveVisualFile && effectivePhase === 'done'
            ? `Đã chọn ${effectiveVisualFile.name}. Nhấn hoặc kéo thả để đổi file Excel khác`
            : ariaLabel
        }
        aria-disabled={disabled || isTransient}
        onClick={openPicker}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <div className="qc-u432-idle" aria-hidden={isUp}>
          <span className="qc-u432-ar" aria-hidden="true">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 16V5M7 9.5 12 4.5l5 5" />
              <path d="M5 15v2.5A2.5 2.5 0 0 0 7.5 20h9a2.5 2.5 0 0 0 2.5-2.5V15" />
            </svg>
          </span>
          <b className="qc-u432-title qc-u432-title-idle">Kéo thả file Excel vào đây</b>
          <b className="qc-u432-title qc-u432-title-drag" aria-hidden="true">
            Thả file để tải lên
          </b>
          <p className="qc-u432-sub">
            hoặc <span className="qc-u432-br">chọn tệp</span> · tối đa {maxSizeLabel}
            {hintText ? ` · ${hintText}` : ''}
          </p>
        </div>

        <div className="qc-u432-up" aria-hidden={!isUp}>
          <div className="qc-u432-st">
            <svg className="qc-u432-ring" viewBox="0 0 100 100" aria-hidden="true">
              <circle className="tk" cx="50" cy="50" r="46" />
              <circle ref={ringRef} className="pg" cx="50" cy="50" r="46" />
            </svg>

            <svg
              key={animKey}
              className={`qc-u432-doc ${shouldDropAnim ? 'is-dropping' : ''}`}
              viewBox="0 0 50 62"
              aria-hidden="true"
            >
              <path
                className="pp"
                d="M6 1h26l15 15v39a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6V7a6 6 0 0 1 6-6z"
              />
              <path className="fd" d="M32 1v10a5 5 0 0 0 5 5h10z" />
              <rect className="ln" x="9" y="22" width="24" height="3" rx="1.5" />
              <rect className="ln" x="9" y="29" width="30" height="3" rx="1.5" />
              <rect
                className="tg"
                x="-4"
                y="40"
                width="32"
                height="14"
                rx="3.5"
                style={
                  {
                    '--u432-tag-color': effectiveVisualFile?.tagColor ?? '#1B8F3D',
                  } as React.CSSProperties
                }
              />
              <text x="12" y="49.8" textAnchor="middle">
                {effectiveVisualFile?.ext ?? 'XLSX'}
              </text>
            </svg>

            <span className="qc-u432-badge is-ok" aria-hidden="true">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m5 12.5 4.5 4.5L19 7.5" />
              </svg>
            </span>

            <span className="qc-u432-badge is-fail" aria-hidden="true">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M7 7l10 10M17 7 7 17" />
              </svg>
            </span>
          </div>

          {effectiveVisualFile && (
            <p className="qc-u432-nm" title={effectiveVisualFile.name}>
              <span className="qc-u432-fname">{effectiveVisualFile.name}</span>
              <span ref={metaTextRef} className="qc-u432-meta">
                {effectiveStatusLabel}
              </span>
            </p>
          )}

          <p className="qc-u432-replace">
            {isDragging ? 'Thả để thay thế file Excel này' : 'Nhấn hoặc kéo thả để đổi file Excel khác'}
          </p>
        </div>

        <input
          ref={fileInputRef}
          id={inputId}
          className="qc-u432-file"
          type="file"
          accept={accept}
          disabled={disabled}
          tabIndex={-1}
          aria-hidden="true"
          onClick={(e) => e.stopPropagation()}
          onChange={handleFileChange}
        />
      </div>

      <p className="qc-u432-live" role="status" aria-live="polite">
        {liveMessage}
      </p>
    </div>
  );
};

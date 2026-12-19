import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import { SearchMagnifierIcon } from './SearchMagnifierIcon';

const normalizeSearchText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

export interface SearchableCategoryFilterProps {
  categories: string[];
  selectedCategory: string;
  totalCount: number;
  categoryCounts: Map<string, number>;
  onSelect: (category: string) => void;
  label?: string;
  allLabel?: string;
  placeholder?: string;
}

export const SearchableCategoryFilter: React.FC<SearchableCategoryFilterProps> = ({
  categories,
  selectedCategory,
  totalCount,
  categoryCounts,
  onSelect,
  label = 'Chủ đề:',
  allLabel = 'Tất cả chủ đề',
  placeholder = 'Tìm kiếm chủ đề...',
}) => {
  const listboxId = useId();
  const searchInputId = useId();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);

  const closeDropdown = useCallback(() => {
    setOpen(false);
    setQuery('');
    setActiveIdx(0);
  }, []);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus({ preventScroll: true });
    });
    const handlePointerDown = (event: PointerEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        closeDropdown();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [open, closeDropdown]);

  const filteredOptions = useMemo(() => {
    const q = normalizeSearchText(query);
    const items: Array<{ value: string; label: string; count: number }> = [];
    if (!q || normalizeSearchText(allLabel).includes(q)) {
      items.push({ value: '', label: allLabel, count: totalCount });
    }
    for (const cat of categories) {
      if (!q || normalizeSearchText(cat).includes(q)) {
        items.push({
          value: cat,
          label: cat,
          count: categoryCounts.get(cat) ?? 0,
        });
      }
    }
    return items;
  }, [categories, categoryCounts, totalCount, allLabel, query]);

  const handleSelect = useCallback(
    (value: string) => {
      onSelect(value);
      closeDropdown();
    },
    [onSelect, closeDropdown]
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">{label}</span>
      <div ref={dropdownRef} className="relative inline-flex items-center gap-1.5">
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listboxId : undefined}
          onClick={() => {
            if (open) {
              closeDropdown();
            } else {
              setActiveIdx(0);
              setOpen(true);
            }
          }}
          className={`inline-flex items-center gap-2 h-8 px-3 rounded-xl border text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
            selectedCategory
              ? 'bg-primary text-white border-primary shadow-sm shadow-primary/20'
              : 'bg-surface-bg text-slate-700 border-surface-border hover:border-primary/40 hover:bg-primary-light/40'
          }`}
        >
          <span className="truncate max-w-[180px] sm:max-w-[240px]">
            {selectedCategory
              ? `${selectedCategory} (${categoryCounts.get(selectedCategory) ?? 0})`
              : `${allLabel} (${totalCount})`}
          </span>
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={`shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          />
        </button>

        {selectedCategory && (
          <button
            type="button"
            aria-label="Bỏ lọc chủ đề"
            title="Bỏ lọc chủ đề"
            onClick={() => handleSelect('')}
            className="w-7 h-7 rounded-full inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <X size={13} aria-hidden="true" />
          </button>
        )}

        {open && (
          <div className="absolute left-0 top-full mt-2 z-30 w-72 max-w-[calc(100vw-3rem)] rounded-2xl border border-surface-border bg-surface-card shadow-xl p-2 flex flex-col gap-2">
            <div className="relative">
              <label htmlFor={searchInputId} className="sr-only">
                {placeholder}
              </label>
              <SearchMagnifierIcon
                size={16}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                ref={searchInputRef}
                id={searchInputId}
                type="text"
                value={query}
                placeholder={placeholder}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIdx(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    closeDropdown();
                    triggerRef.current?.focus();
                    return;
                  }
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveIdx((prev) =>
                      filteredOptions.length === 0
                        ? 0
                        : Math.min(filteredOptions.length - 1, prev + 1)
                    );
                    return;
                  }
                  if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveIdx((prev) => Math.max(0, prev - 1));
                    return;
                  }
                  if (e.key === 'Enter' && filteredOptions.length > 0) {
                    e.preventDefault();
                    const target = filteredOptions[activeIdx] ?? filteredOptions[0];
                    if (target) handleSelect(target.value);
                  }
                }}
                className="w-full h-9 pl-9 pr-8 rounded-xl border border-surface-border bg-surface-bg text-xs text-slate-900 placeholder:text-slate-400 focus:bg-surface-card focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Xóa từ khóa tìm chủ đề"
                  onClick={() => {
                    setQuery('');
                    setActiveIdx(0);
                    searchInputRef.current?.focus();
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors"
                >
                  <X size={12} aria-hidden="true" />
                </button>
              )}
            </div>

            <ul
              id={listboxId}
              role="listbox"
              aria-label="Danh sách chủ đề"
              className="max-h-60 overflow-y-auto flex flex-col gap-0.5 pr-0.5"
            >
              {filteredOptions.length === 0 ? (
                <li className="px-3 py-5 text-center text-xs text-slate-500 flex flex-col items-center gap-1.5">
                  <span>Không tìm thấy chủ đề phù hợp.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setActiveIdx(0);
                      searchInputRef.current?.focus();
                    }}
                    className="text-primary font-semibold hover:underline"
                  >
                    Xóa tìm kiếm
                  </button>
                </li>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = selectedCategory === opt.value;
                  const isActive = idx === activeIdx;
                  return (
                    <li
                      key={opt.value || '__all__'}
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => handleSelect(opt.value)}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-primary-light text-primary-dark font-bold'
                          : isActive
                            ? 'bg-surface-muted text-slate-900 font-semibold'
                            : 'text-slate-700 hover:bg-surface-muted font-medium'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      <span className="inline-flex items-center gap-1.5 shrink-0">
                        <span className="text-[11px] tabular-nums text-slate-500">
                          ({opt.count})
                        </span>
                        {isSelected && (
                          <Check size={13} className="text-primary" aria-hidden="true" />
                        )}
                      </span>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};

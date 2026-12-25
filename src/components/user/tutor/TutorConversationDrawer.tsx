import React, { useState } from 'react';
import { AlertCircle, Check, MessageSquare, Pencil, Plus, Trash2, X } from 'lucide-react';
import { parseStudentAiAccessError, type TutorConversationSummary } from '../../../api/services';

export interface TutorConversationDrawerProps {
  open: boolean;
  conversations: TutorConversationSummary[];
  activeConversationId: number | null;
  loading?: boolean;
  onClose: () => void;
  onSelect: (conversationId: number) => void;
  onCreateNew: () => void;
  onRename: (conversationId: number, title: string) => Promise<void>;
  onDelete: (conversationId: number) => Promise<void>;
}

/**
 * Ngăn danh sách đa hội thoại bền vững theo UserId bên trong khung nổi Gia sư AI:
 * tạo mới, chuyển đổi, đổi tên inline (hỗ trợ IME an toàn), và xóa có xác nhận.
 */
export const TutorConversationDrawer: React.FC<TutorConversationDrawerProps> = ({
  open,
  conversations,
  activeConversationId,
  loading = false,
  onClose,
  onSelect,
  onCreateNew,
  onRename,
  onDelete,
}) => {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editValue, setEditValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const startEdit = (conv: TutorConversationSummary) => {
    setActionError(null);
    setConfirmDeleteId(null);
    setEditingId(conv.conversationId);
    setEditValue(conv.title);
  };

  const commitRename = async (conversationId: number) => {
    const trimmed = editValue.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    setActionError(null);
    setBusyId(conversationId);
    try {
      await onRename(conversationId, trimmed);
      setEditingId(null);
    } catch (err) {
      setActionError(parseStudentAiAccessError(err).message);
    } finally {
      setBusyId(null);
    }
  };

  const commitDelete = async (conversationId: number) => {
    setActionError(null);
    setBusyId(conversationId);
    try {
      await onDelete(conversationId);
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(parseStudentAiAccessError(err).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Danh sách cuộc trò chuyện Gia sư AI"
      aria-hidden={!open}
      inert={!open ? true : undefined}
      className={`qc-u450-drawer absolute inset-0 z-20 flex bg-slate-900/25 backdrop-blur-[1px] ${open ? 'is-open' : ''}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="qc-u450-drawer-panel w-[82%] max-w-[310px] h-full bg-surface-card border-r border-surface-border shadow-xl flex flex-col">
        <div className="px-3 py-2.5 border-b border-surface-border flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[13px] font-bold text-slate-800">
            <MessageSquare size={15} className="text-primary" aria-hidden="true" />
            <span>Hội thoại của bạn</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng danh sách hội thoại"
            className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="p-2.5 border-b border-surface-border/70">
          <button
            type="button"
            onClick={() => {
              onCreateNew();
              onClose();
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-[12.5px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          >
            <Plus size={14} aria-hidden="true" />
            <span>Cuộc trò chuyện mới</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {actionError && (
            <div
              role="alert"
              className="mb-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[11.5px] text-red-700 flex items-start gap-1.5"
            >
              <AlertCircle size={13} className="shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
              <span className="break-words">{actionError}</span>
            </div>
          )}
          {loading ? (
            <p className="text-center text-[12px] text-slate-400 py-6">Đang tải danh sách...</p>
          ) : conversations.length === 0 ? (
            <p className="text-center text-[12px] text-slate-400 py-6 px-3">
              Chưa có hội thoại nào được lưu. Đặt câu hỏi đầu tiên để bắt đầu nhé!
            </p>
          ) : (
            conversations.map((conv) => {
              const isActive = conv.conversationId === activeConversationId;
              const isEditing = editingId === conv.conversationId;
              const isConfirming = confirmDeleteId === conv.conversationId;
              const isBusy = busyId === conv.conversationId;

              return (
                <div
                  key={conv.conversationId}
                  className={`group rounded-xl border px-2.5 py-2 transition-colors ${
                    isActive
                      ? 'bg-primary-light/60 border-primary/30 text-slate-900'
                      : 'bg-transparent border-transparent hover:bg-slate-100/80 text-slate-700'
                  }`}
                >
                  {isEditing ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        aria-label="Tên cuộc trò chuyện"
                        maxLength={160}
                        autoFocus
                        value={editValue}
                        disabled={isBusy}
                        onChange={(e) => setEditValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                            void commitRename(conv.conversationId);
                          } else if (e.key === 'Escape') {
                            setEditingId(null);
                          }
                        }}
                        className="flex-1 min-w-0 px-2 py-1 text-[12px] rounded-lg border border-primary/40 bg-white focus:outline-none focus:ring-2 focus:ring-primary/30"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void commitRename(conv.conversationId)}
                        aria-label="Lưu tên hội thoại"
                        className="w-6 h-6 rounded-md inline-flex items-center justify-center text-emerald-600 hover:bg-emerald-50"
                      >
                        <Check size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Hủy đổi tên"
                        className="w-6 h-6 rounded-md inline-flex items-center justify-center text-slate-400 hover:bg-slate-200/70"
                      >
                        <X size={13} aria-hidden="true" />
                      </button>
                    </div>
                  ) : isConfirming ? (
                    <div className="flex items-center justify-between gap-2 text-[11.5px]">
                      <span className="font-semibold text-red-700 truncate">Xóa hội thoại này?</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void commitDelete(conv.conversationId)}
                          className="px-2 py-0.5 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold"
                        >
                          Xóa
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-0.5 rounded-md bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold"
                        >
                          Hủy
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onSelect(conv.conversationId);
                          onClose();
                        }}
                        className="flex-1 min-w-0 text-left focus-visible:outline-none"
                      >
                        <div className="flex items-center gap-1.5">
                          {conv.activeRunId && (
                            <span
                              className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0"
                              title="Đang trả lời trên máy chủ"
                            />
                          )}
                          <span className="text-[12.5px] font-semibold truncate">{conv.title}</span>
                        </div>
                        {conv.lastPreview && (
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {conv.lastPreview}
                          </p>
                        )}
                      </button>

                      <div className="flex items-center gap-0.5 shrink-0 opacity-75 group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={() => startEdit(conv)}
                          aria-label={`Đổi tên hội thoại ${conv.title}`}
                          title="Đổi tên"
                          className="w-6 h-6 rounded-md inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
                        >
                          <Pencil size={12} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setConfirmDeleteId(conv.conversationId);
                          }}
                          aria-label={`Xóa hội thoại ${conv.title}`}
                          title="Xóa hội thoại"
                          className="w-6 h-6 rounded-md inline-flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50"
                        >
                          <Trash2 size={12} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

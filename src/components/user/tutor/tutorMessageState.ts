import type {
  StudentAiAccessErrorInfo,
  TutorConversationMessage,
  TutorLiveRunTerminalEvent,
} from '../../../api/services';
import type { TutorChatItem } from './TutorMessageList';

const getActiveConvStorageKey = (userKey: string | null) =>
  userKey ? `quizchat_tutor_active_conv_${userKey}` : null;

export function readSavedActiveConvId(userKey: string | null): number | null {
  const key = getActiveConvStorageKey(userKey);
  if (!key) return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function saveActiveConvId(userKey: string | null, convId: number | null): void {
  const key = getActiveConvStorageKey(userKey);
  if (!key) return;
  try {
    if (convId === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, String(convId));
    }
  } catch {
    // Bỏ qua nếu localStorage bị giới hạn
  }
}

export function clearLegacyTutorSessionStorage(): void {
  try {
    sessionStorage.removeItem('user_chat_messages');
    const staleKeys: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (key && key.startsWith('user_chat_messages_')) staleKeys.push(key);
    }
    staleKeys.forEach((key) => sessionStorage.removeItem(key));
  } catch {
    // Bỏ qua nếu sessionStorage không khả dụng
  }
}

export function isStudentAccessBlockError(parsed: StudentAiAccessErrorInfo): boolean {
  return (
    parsed.status === 403 ||
    parsed.code === 'EXAM_IN_PROGRESS' ||
    parsed.code === 'ACCOUNT_INACTIVE' ||
    parsed.code === 'EXAM_SESSION_STATE_INVALID'
  );
}

export function mapServerMessagesToChatItems(rows: TutorConversationMessage[]): TutorChatItem[] {
  const items: TutorChatItem[] = [];
  for (const row of rows) {
    if (row.userMessage && row.userMessage.trim()) {
      items.push({
        role: 'user',
        text: row.userMessage,
        sentAt: row.sentAt,
        messageId: row.messageId,
      });
    }
    if ((row.aiResponse && row.aiResponse.trim()) || row.status === 'incomplete') {
      items.push({
        role: 'ai',
        text: row.aiResponse || '',
        sentAt: row.sentAt,
        messageId: row.messageId,
        status: row.status === 'incomplete' ? 'incomplete' : 'complete',
        reason: row.reason ?? null,
        revision: row.revision,
        canContinue: row.canContinue,
        continueCount: row.continueCount,
        maxContinueCount: row.maxContinueCount,
        feedback: row.feedback ?? null,
        fromCache: Boolean(row.fromCache),
      });
    }
  }
  return items;
}

export function formatTutorErrorBanner(
  code?: string,
  message?: string,
  retryAfterSeconds?: number
): string {
  const base =
    message && message.trim()
      ? message.trim()
      : code === 'RATE_LIMITED'
        ? 'Hệ thống AI đang chạm giới hạn tần suất.'
        : code === 'DAILY_QUOTA_EXCEEDED'
          ? 'Bạn đã hết lượt Gia sư AI trong hôm nay.'
          : code === 'CONTEXT_TOO_LONG'
            ? 'Cuộc trò chuyện hiện tại quá dài. Hãy tạo cuộc trò chuyện mới nhé.'
            : code === 'UPSTREAM_TIMEOUT'
              ? 'Gia sư AI phản hồi quá thời gian cho phép. Vui lòng thử lại sau.'
              : 'Dịch vụ Gia sư AI tạm thời gián đoạn. Vui lòng thử lại sau.';

  if (
    typeof retryAfterSeconds === 'number' &&
    retryAfterSeconds > 0 &&
    !base.includes(String(retryAfterSeconds))
  ) {
    return `${base} (Vui lòng thử lại sau khoảng ${retryAfterSeconds} giây).`;
  }
  return base;
}

export function applyContinueTerminalToMessages(
  prev: TutorChatItem[],
  targetId: number,
  terminal: TutorLiveRunTerminalEvent,
  finalReply: string
): TutorChatItem[] {
  if (terminal.outcome === 'done') {
    return prev.map((m) =>
      m.role === 'ai' && m.messageId === targetId
        ? {
            ...m,
            text: finalReply || m.text,
            status: 'complete',
            reason: null,
            revision: terminal.revision ?? m.revision,
            canContinue: false,
            continueCount: terminal.continueCount ?? (m.continueCount ?? 0) + 1,
            imageRestored: terminal.imageRestored ?? m.imageRestored,
            errorBanner: undefined,
            errorCode: undefined,
          }
        : m
    );
  }

  if (terminal.outcome === 'incomplete') {
    return prev.map((m) =>
      m.role === 'ai' && m.messageId === targetId
        ? {
            ...m,
            text: finalReply || m.text,
            status: 'incomplete',
            reason: terminal.reason ?? m.reason,
            revision: terminal.revision ?? m.revision,
            canContinue: Boolean(terminal.canContinue),
            continueCount: terminal.continueCount ?? m.continueCount,
            maxContinueCount: terminal.maxContinueCount ?? m.maxContinueCount,
            imageRestored: terminal.imageRestored ?? m.imageRestored,
            errorBanner: undefined,
            errorCode: undefined,
          }
        : m
    );
  }

  const isExamBlocked = terminal.errorCode === 'EXAM_IN_PROGRESS';
  const banner = formatTutorErrorBanner(
    terminal.errorCode,
    terminal.errorMessage,
    terminal.retryAfterSeconds
  );
  return prev.map((m) =>
    m.role === 'ai' && m.messageId === targetId
      ? {
          ...m,
          text: isExamBlocked ? m.text : finalReply || m.text,
          status: 'incomplete',
          revision: terminal.revision ?? m.revision,
          canContinue: isExamBlocked ? false : Boolean(terminal.canContinue),
          errorBanner: banner,
          errorCode: terminal.errorCode,
          errorResultId: terminal.resultId,
          errorExamId: terminal.examId,
          retryAfterSeconds: terminal.retryAfterSeconds,
        }
      : m
  );
}

export function buildAskTerminalChatItem(
  terminal: TutorLiveRunTerminalEvent,
  finalReply: string
): TutorChatItem {
  if (terminal.outcome === 'done') {
    return {
      role: 'ai',
      text: finalReply || 'Mình chưa có câu trả lời phù hợp lúc này.',
      messageId: terminal.messageId,
      status: 'complete',
      reason: null,
      revision: terminal.revision,
      canContinue: false,
      feedback: null,
      fromCache: Boolean(terminal.fromCache),
    };
  }

  if (terminal.outcome === 'incomplete') {
    return {
      role: 'ai',
      text: finalReply,
      messageId: terminal.messageId,
      status: 'incomplete',
      reason: terminal.reason ?? 'stream_interrupted',
      revision: terminal.revision,
      canContinue: Boolean(terminal.canContinue),
      continueCount: terminal.continueCount ?? 0,
      maxContinueCount: terminal.maxContinueCount ?? 3,
      feedback: null,
      fromCache: Boolean(terminal.fromCache),
    };
  }

  const isExamBlocked = terminal.errorCode === 'EXAM_IN_PROGRESS';
  return {
    role: 'ai',
    text: isExamBlocked ? '' : finalReply,
    messageId: isExamBlocked ? undefined : terminal.messageId,
    status: !isExamBlocked && finalReply ? 'incomplete' : undefined,
    reason: isExamBlocked
      ? undefined
      : terminal.errorCode === 'UPSTREAM_TIMEOUT'
        ? 'timeout'
        : 'error',
    revision: terminal.revision,
    canContinue: isExamBlocked ? false : Boolean(terminal.canContinue),
    errorBanner: formatTutorErrorBanner(
      terminal.errorCode,
      terminal.errorMessage,
      terminal.retryAfterSeconds
    ),
    errorCode: terminal.errorCode,
    errorResultId: terminal.resultId,
    errorExamId: terminal.examId,
    retryAfterSeconds: terminal.retryAfterSeconds,
  };
}

export function applyRunErrorToMessages(
  prev: TutorChatItem[],
  errInfo: StudentAiAccessErrorInfo,
  mode: 'ask' | 'continue',
  targetMessageId: number | null
): TutorChatItem[] {
  if (mode === 'continue' && typeof targetMessageId === 'number') {
    return prev.map((m) =>
      m.role === 'ai' && m.messageId === targetMessageId
        ? {
            ...m,
            canContinue:
              errInfo.code === 'MAX_CONTINUATIONS_REACHED' ||
              errInfo.code === 'CONTINUE_FAILURE_LIMIT_REACHED' ||
              errInfo.code === 'EXAM_IN_PROGRESS'
                ? false
                : m.canContinue,
            errorBanner: errInfo.message,
            errorCode: errInfo.code,
            errorResultId: errInfo.resultId,
            errorExamId: errInfo.examId,
            retryAfterSeconds: errInfo.retryAfterSeconds,
          }
        : m
    );
  }

  return [
    ...prev,
    {
      role: 'ai',
      text: '',
      errorBanner: errInfo.message,
      errorCode: errInfo.code,
      errorResultId: errInfo.resultId,
      errorExamId: errInfo.examId,
      retryAfterSeconds: errInfo.retryAfterSeconds,
    },
  ];
}

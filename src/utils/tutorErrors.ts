import axios from 'axios';

export interface StudentAiAccessErrorInfo {
  status?: number;
  code?: string;
  message: string;
  resultId?: number;
  examId?: number;
  retryAfterSeconds?: number;
}

const toPositiveInt = (value: unknown): number | undefined => {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
    return value;
  }
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const parsed = Number.parseInt(value.trim(), 10);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
  }
  return undefined;
};

export const getActiveExamResumePath = (
  resultId?: number,
  examId?: number
): string | null => {
  const validResultId = toPositiveInt(resultId);
  const validExamId = toPositiveInt(examId);
  if (!validResultId || !validExamId) {
    return null;
  }
  return `/user/exam/${validResultId}/${validExamId}`;
};

export const getStudentAiFallbackMessage = (
  status?: number,
  code?: string
): string => {
  if (code === 'EXAM_IN_PROGRESS') {
    return 'Bạn đang có bài thi chưa hoàn thành nên tạm thời không thể sử dụng Gia sư AI. Vui lòng hoàn tất hoặc nộp bài thi trước.';
  }
  if (code === 'ACCOUNT_INACTIVE') {
    return 'Tài khoản không tồn tại hoặc đã bị vô hiệu hóa.';
  }
  if (code === 'EXAM_SESSION_STATE_INVALID') {
    return 'Không thể xác minh trạng thái phiên thi đang mở. Vui lòng kiểm tra lại bài thi hoặc liên hệ quản trị viên.';
  }
  if (code === 'AI_DAILY_QUOTA_EXCEEDED' || code === 'RATE_LIMITED' || status === 429) {
    return 'Bạn đang yêu cầu Gia sư AI quá nhiều lần hoặc chạm giới hạn tần suất. Vui lòng đợi ít phút rồi thử lại.';
  }
  if (code === 'CONTEXT_TOO_LONG' || status === 400 || status === 413) {
    return 'Yêu cầu không hợp lệ hoặc nội dung quá dài. Vui lòng rút gọn hoặc làm mới cuộc trò chuyện.';
  }
  if (code === 'UPSTREAM_TIMEOUT' || status === 504) {
    return 'Gia sư AI phản hồi quá thời gian cho phép. Vui lòng thử lại sau.';
  }
  if (status === 403) {
    return 'Bạn hiện không có quyền sử dụng Gia sư AI. Vui lòng kiểm tra trạng thái tài khoản hoặc bài thi đang mở.';
  }
  if (status === 503 || (typeof status === 'number' && status >= 500)) {
    return 'Dịch vụ Gia sư AI tạm thời gián đoạn. Vui lòng thử lại sau.';
  }
  return 'Không thể nhận phản hồi từ Gia sư AI. Vui lòng thử lại.';
};

export const isClientCancelError = (err: unknown): boolean => {
  if (!err || typeof err !== 'object') return false;
  if (axios.isCancel(err)) return true;
  const candidate = err as { name?: unknown; code?: unknown };
  return (
    candidate.name === 'AbortError' ||
    candidate.name === 'CanceledError' ||
    candidate.code === 'ERR_CANCELED'
  );
};

const parseRawResponseBody = (
  data: unknown
): {
  message?: string;
  code?: string;
  resultId?: number;
  examId?: number;
  retryAfterSeconds?: number;
} => {
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    return {
      message: typeof obj.message === 'string' && obj.message.trim() ? obj.message.trim() : undefined,
      code: typeof obj.code === 'string' && obj.code.trim() ? obj.code.trim() : undefined,
      resultId: toPositiveInt(obj.resultId),
      examId: toPositiveInt(obj.examId),
      retryAfterSeconds: toPositiveInt(obj.retryAfterSeconds),
    };
  }

  if (typeof data === 'string') {
    const trimmed = data.trim();
    if (!trimmed) return {};
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object') {
        return parseRawResponseBody(parsed);
      }
    } catch {
      // Plain text hoặc JSON hỏng -> bỏ qua và dùng fallback theo HTTP status
    }
  }

  return {};
};

const appendRetrySuffix = (message: string, retryAfterSeconds?: number): string => {
  if (
    typeof retryAfterSeconds === 'number' &&
    Number.isFinite(retryAfterSeconds) &&
    retryAfterSeconds > 0 &&
    !message.includes(String(retryAfterSeconds))
  ) {
    return `${message} (Vui lòng thử lại sau khoảng ${retryAfterSeconds} giây).`;
  }
  return message;
};

interface StreamLikeError {
  name?: string;
  status?: number;
  code?: string;
  message?: string;
  resultId?: number;
  examId?: number;
  retryAfterSeconds?: number;
}

const isStreamLikeError = (err: unknown): err is StreamLikeError => {
  if (!err || typeof err !== 'object') return false;
  const candidate = err as StreamLikeError;
  return candidate.name === 'TutorStreamError';
};

export const parseStudentAiAccessError = (err: unknown): StudentAiAccessErrorInfo => {
  if (isStreamLikeError(err)) {
    const status = typeof err.status === 'number' ? err.status : undefined;
    const code = typeof err.code === 'string' && err.code.trim() ? err.code.trim() : undefined;
    const resultId = toPositiveInt(err.resultId);
    const examId = toPositiveInt(err.examId);
    const retryAfterSeconds = toPositiveInt(err.retryAfterSeconds);
    const rawMessage = typeof err.message === 'string' ? err.message.trim() : '';
    const baseMessage = rawMessage || getStudentAiFallbackMessage(status, code);

    return {
      status,
      code,
      resultId,
      examId,
      retryAfterSeconds,
      message: appendRetrySuffix(baseMessage, retryAfterSeconds),
    };
  }

  if (axios.isAxiosError(err) || (err && typeof err === 'object' && 'response' in err)) {
    const axiosLike = err as {
      response?: {
        status?: number;
        headers?: Record<string, unknown>;
        data?: unknown;
      };
    };

    if (!axiosLike.response) {
      return {
        message: 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng và thử lại.',
      };
    }

    const status =
      typeof axiosLike.response.status === 'number' ? axiosLike.response.status : undefined;
    const parsed = parseRawResponseBody(axiosLike.response.data);
    const headerRetryRaw = axiosLike.response.headers?.['retry-after'];
    const retryAfterSeconds =
      parsed.retryAfterSeconds ?? toPositiveInt(headerRetryRaw);

    const baseMessage = parsed.message || getStudentAiFallbackMessage(status, parsed.code);
    return {
      status,
      code: parsed.code,
      resultId: parsed.resultId,
      examId: parsed.examId,
      retryAfterSeconds,
      message: appendRetrySuffix(baseMessage, retryAfterSeconds),
    };
  }

  if (err instanceof TypeError) {
    return {
      message: 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng và thử lại.',
    };
  }

  return {
    message: getStudentAiFallbackMessage(),
  };
};

import api from './client';

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export const authApi = {
  login: (username: string, password: string) =>
    api.post('/Auth/login', { username, password }),
  logout: () =>
    api.post<{ message: string }>('/Auth/logout', undefined, { timeout: 5000 }),
  changePassword: (data: ChangePasswordPayload) =>
    api.post<{ message: string }>('/Auth/change-password', data),
};

export interface AdminExamsQueryParams {
  page?: number;
  pageSize?: number;
  scope?: 'active' | 'archived' | 'all';
  status?: 'All' | 'Draft' | 'Published' | 'Archived';
  category?: string;
  level?: string;
  search?: string;
  source?: 'admin' | 'ai' | 'all';
  attemptFilter?: 'all' | 'none' | 'has_attempts';
  sort?: 'created_desc' | 'created_asc' | 'attempts_desc';
}

export interface AdminExamItem {
  examId: number;
  title: string;
  description?: string;
  category: string;
  level: string;
  timeLimit: number;
  totalScore: number;
  status: string;
  accessMode?: 'Public' | 'Assigned' | string;
  createdBy?: string;
  createdAt: string;
  approvedBy?: number | null;
  approvedAt?: string | null;
  approvedByName?: string | null;
  questionCount?: number;
  attemptCount?: number;
  activeAssignmentCount?: number;
}

export interface AssignmentScheduleSummary {
  assignmentId: number;
  title?: string | null;
  openAt?: string | null;
  dueAt?: string | null;
}

export interface UserExamItem {
  examId: number;
  title: string;
  description?: string | null;
  category: string;
  level: string;
  timeLimit: number;
  totalScore: number;
  status: string;
  accessMode?: 'Public' | 'Assigned' | string;
  createdAt: string;
  questionCount?: number;
  isAssignedToMe?: boolean;
  attemptStatus?: ExamAttemptStatus | null;
  resultId?: number | null;
  openAt?: string | null;
  dueAt?: string | null;
  availabilityStatus?: 'Open' | 'Upcoming' | 'Overdue' | 'Cancelled' | string;
  serverTime?: string | null;
}

export interface ExamOverviewResponse {
  examId: number;
  title: string;
  description?: string | null;
  category?: string | null;
  level?: string | null;
  timeLimit: number;
  totalScore: number;
  status: string;
  accessMode: 'Public' | 'Assigned' | string;
  questionCount: number;
  isPreviewOnly: boolean;
  canStart: boolean;
  attemptStatus?: ExamAttemptStatus | null;
  resultId?: number | null;
  availabilityStatus: 'Open' | 'Upcoming' | 'Overdue' | 'Cancelled' | string;
  focusedAssignment?: AssignmentScheduleSummary | null;
  effectiveAssignments: AssignmentScheduleSummary[];
  upcomingAssignments: AssignmentScheduleSummary[];
  representativeAssignment?: AssignmentScheduleSummary | null;
  effectiveDeadline?: string | null;
  effectiveMaxDurationSeconds: number;
  effectiveMaxDurationMinutes: number;
  serverTime: string;
}

export interface AdminExamsPagedResponse {
  items: AdminExamItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  counts?: {
    activeAdmin: number;
    activeAi: number;
    archived: number;
  };
  categories?: string[];
}

export const examsApi = {
  getAll: (params?: { assignedOnly?: boolean }) =>
    api.get<UserExamItem[]>('/Exams', { params }),
  getOverview: (id: number, assignmentId?: number) =>
    api.get<ExamOverviewResponse>(`/Exams/${id}/overview`, {
      params: assignmentId ? { assignmentId } : undefined,
    }),
  getAdminList: (params?: AdminExamsQueryParams) =>
    api.get<AdminExamsPagedResponse>('/Exams/admin', { params }),
  getById: (id: number) => api.get(`/Exams/${id}`),
  getFull: (id: number) => api.get(`/Exams/${id}/full`),
  create: (data: object) => api.post('/Exams', data),
  createFull: (data: object) => api.post('/Exams/full', data),
  updateFull: (id: number, data: object) => api.put(`/Exams/${id}/full`, data),
  update: (id: number, data: object) => api.put(`/Exams/${id}`, data),
  approve: (id: number, payload?: { draftId?: string; expectedRevision?: number; accessMode?: 'Public' | 'Assigned' }) =>
    api.post(`/Exams/${id}/approve`, payload ?? undefined),
  updateAccessMode: (id: number, accessMode: 'Public' | 'Assigned') =>
    api.put(`/Exams/${id}/access-mode`, { accessMode }),
  archive: (id: number) => api.post(`/Exams/${id}/archive`),
  restore: (id: number) => api.post(`/Exams/${id}/restore`),
  delete: (id: number) => api.delete(`/Exams/${id}`),
  addQuestion: (examId: number, questionId: number, index?: number) =>
    api.post(`/Exams/${examId}/questions/${questionId}`, null, {
      params: index !== undefined ? { index } : undefined,
    }),
  removeQuestion: (examId: number, questionId: number) => api.delete(`/Exams/${examId}/questions/${questionId}`),
  getAvailableQuestions: (
    examId: number,
    params?: { includeAllLevels?: boolean; level?: string; category?: string }
  ) => api.get(`/Exams/${examId}/available-questions`, { params }),
  reorderQuestions: (examId: number, orderedQuestionIds: number[]) => api.put(`/Exams/${examId}/questions/reorder`, orderedQuestionIds),
  exportExam: (examId: number) => api.get(`/Exams/${examId}/export`, { responseType: 'blob' }),
  parseVisionSmart: (formData: FormData) => api.post('/Exams/parse-vision-smart', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 300000, // 5 phút — Vision AI tốn thời gian
  }),
};


export interface UserExcelImportPreviewRow {
  rowNumber: number;
  status: 'valid' | 'invalid' | 'duplicate_in_file' | 'duplicate_in_db';
  message: string;
  duplicateRowNumber?: number | null;
  username: string;
  fullName: string;
  email?: string | null;
  role: string;
  hasCustomPassword: boolean;
  passwordSource: 'custom' | 'default' | string;
}

export interface UserExcelImportPreviewResponse {
  headerError?: string | null;
  totalRows: number;
  validCount: number;
  invalidCount: number;
  duplicateInFileCount: number;
  duplicateInDbCount: number;
  rows: UserExcelImportPreviewRow[];
}

export interface UserExcelImportCreatedItem {
  userId: number;
  username: string;
  fullName: string;
  email?: string | null;
  role: string;
}

export interface UserExcelImportSkippedItem {
  rowNumber: number;
  username: string;
  reason: string;
}

export interface UserExcelImportCommitResponse {
  createdCount: number;
  skippedDuplicates: number;
  createdUsers: UserExcelImportCreatedItem[];
  skippedUsers: UserExcelImportSkippedItem[];
}

export const usersApi = {
  getAll: () => api.get('/Users'),
  getById: (id: number) => api.get(`/Users/${id}`),
  create: (data: object) => api.post('/Users', data),
  update: (id: number, data: object) => api.put(`/Users/${id}`, data),
  delete: (id: number) => api.delete(`/Users/${id}`),
  getHistory: (id: number) => api.get(`/Users/${id}/history`),
  downloadImportTemplate: () =>
    api.get('/Users/import-template', { responseType: 'blob' }),
  previewExcelImport: (formData: FormData) =>
    api.post<UserExcelImportPreviewResponse>('/Users/import-excel/preview', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  commitExcelImport: (formData: FormData) =>
    api.post<UserExcelImportCommitResponse>('/Users/import-excel/commit', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
};

export interface ExcelImportPreviewRow {
  rowNumber: number;
  status: 'valid' | 'invalid' | 'duplicate_in_file' | 'duplicate_in_db';
  message: string;
  duplicateQuestionId?: number | null;
  duplicateRowNumber?: number | null;
  content: string;
  optionA: string;
  optionB: string;
  optionC?: string | null;
  optionD?: string | null;
  correctOption: string;
  category: string;
  level: string;
  explanation?: string | null;
  imageUrl?: string | null;
  imageBase64?: string | null;
  imageMimeType?: string | null;
  imageExtension?: string | null;
}

export interface ExcelImportPreviewResponse {
  totalRows: number;
  validCount: number;
  duplicateCount: number;
  invalidCount: number;
  examCurrentQuestionCount?: number | null;
  remainingExamCapacity?: number | null;
  maxExamQuestionCount: number;
  rows: ExcelImportPreviewRow[];
}

export interface ExcelImportCommitItem {
  content: string;
  optionA: string;
  optionB: string;
  optionC?: string | null;
  optionD?: string | null;
  correctOption: string;
  category: string;
  level: string;
  explanation?: string | null;
  imageUrl?: string | null;
  imageBase64?: string | null;
  imageExtension?: string | null;
}

export interface CommitExcelImportRequest {
  items: ExcelImportCommitItem[];
  examId?: number;
}

export interface ExcelImportCommitResponse {
  message: string;
  insertedCount: number;
  skippedDuplicateCount: number;
  skippedInvalidCount: number;
  attachedToExamCount: number;
  insertedQuestionIds: number[];
}

export const questionsApi = {
  getAll: () => api.get('/Questions'),
  getCategories: () => api.get('/Questions/categories'),
  create: (data: object) => api.post('/Questions', data),
  update: (id: number, data: object) => api.put(`/Questions/${id}`, data),
  delete: (id: number) => api.delete(`/Questions/${id}`),
  uploadImage: (formData: FormData) => api.post('/Questions/upload-image', formData),
  downloadImportTemplate: () =>
    api.get('/Questions/import-template', { responseType: 'blob' }),
  previewExcelImport: (formData: FormData) =>
    api.post<ExcelImportPreviewResponse>('/Questions/import-excel/preview', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  commitExcelImport: (data: CommitExcelImportRequest) =>
    api.post<ExcelImportCommitResponse>('/Questions/import-excel/commit', data),
};

export interface SaveAnswerPayload {
  questionId: number;
  selectedOption: string | null;
}

export interface WrongQuestionSourceExam {
  resultId: number;
  examId: number;
  examTitle: string;
  missedAt: string;
  missedType: 'Wrong' | 'Blank' | string;
}

export interface WrongQuestionItem {
  questionId: number;
  content: string;
  optionA: string;
  optionB: string;
  optionC?: string | null;
  optionD?: string | null;
  imageUrl?: string | null;
  category: string;
  level?: string | null;
  latestMissedAt: string;
  attemptCount: number;
  sourceExams: WrongQuestionSourceExam[];
  mastered: boolean;
  dismissed: boolean;
  masteredOption?: string | null;
  explanation?: string | null;
}

export interface AvailableExamFilter {
  examId: number;
  title: string;
}

export interface WrongQuestionsListResponse {
  items: WrongQuestionItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalAllWrongCount: number;
  unmasteredCount: number;
  totalPages: number;
  availableExams: AvailableExamFilter[];
  availableCategories: string[];
}

export interface PracticeWrongQuestionResponse {
  questionId: number;
  selectedOption: string;
  isCorrect: boolean;
  explanation?: string | null;
  mastered: boolean;
  dismissed: boolean;
  attemptCount: number;
}

export interface DismissWrongQuestionResponse {
  questionId: number;
  mastered: boolean;
  dismissed: boolean;
}

export interface AskWrongQuestionAiResponse {
  questionId: number;
  mode: 'hint' | 'explain' | string;
  answer: string;
}

export interface WrongQuestionsQueryParams {
  page?: number;
  pageSize?: number;
  search?: string;
  examId?: number;
  category?: string;
}

export interface ActiveExamSession {
  resultId: number;
  examId: number;
  examTitle?: string | null;
  exitCount: number;
  remainingSeconds: number;
}

export interface ActiveExamSessionResponse {
  hasActiveSession: boolean;
  resultId?: number;
  examId?: number;
  examTitle?: string | null;
  exitCount?: number;
  remainingSeconds?: number;
  isReadOnly?: boolean;
  inGracePeriod?: boolean;
  effectiveDeadline?: string | null;
  serverTime?: string | null;
  expiredResultId?: number;
}

export interface ExamExitResponse {
  forcedSubmit: boolean;
  alreadyCompleted?: boolean;
  exitCount: number;
  remainingExits: number;
  resultId: number;
  status: string;
  score?: number;
  maxScore?: number;
  percentage?: number | null;
  passed?: boolean | null;
  message: string;
}

export const examResultsApi = {
  start: (examId: number) => api.post('/ExamResults/start', { examId }),
  getActiveSession: () => api.get<ActiveExamSessionResponse>('/ExamResults/active-session'),
  getSession: (resultId: number) => api.get(`/ExamResults/${resultId}/session`),
  saveAnswers: (resultId: number, answers: SaveAnswerPayload[]) =>
    api.put(`/ExamResults/${resultId}/answers`, { answers }),
  exitExam: (resultId: number, answers?: SaveAnswerPayload[]) =>
    api.post<ExamExitResponse>(`/ExamResults/${resultId}/exit`, { answers: answers ?? [] }),
  submit: (resultId: number, answers: object[]) =>
    api.post(`/ExamResults/${resultId}/submit`, { answers }),
  getResult: (resultId: number) => api.get(`/ExamResults/${resultId}`),
  getHistory: () => api.get('/ExamResults/my-history'),
  getWrongQuestions: (params?: WrongQuestionsQueryParams) =>
    api.get<WrongQuestionsListResponse>('/ExamResults/wrong-questions', { params }),
  practiceWrongQuestion: (questionId: number, selectedOption: string) =>
    api.post<PracticeWrongQuestionResponse>(`/ExamResults/wrong-questions/${questionId}/practice`, {
      selectedOption,
    }),
  dismissWrongQuestion: (questionId: number) =>
    api.post<DismissWrongQuestionResponse>(`/ExamResults/wrong-questions/${questionId}/dismiss`),
  askWrongQuestionAi: (questionId: number) =>
    api.post<AskWrongQuestionAiResponse>(`/ExamResults/wrong-questions/${questionId}/ask-ai`),
};

export interface TutorRequestPayload {
  message: string;
  resultId?: number;
  questionOrder?: number;
  questionId?: number;
}

export interface TutorHistoryItem {
  role: 'user' | 'ai';
  text: string;
  sentAt?: string;
}

export class TutorStreamError extends Error {
  status?: number;
  code?: string;

  constructor(message: string, status?: number, code?: string) {
    super(message);
    this.name = 'TutorStreamError';
    this.status = status;
    this.code = code;
  }
}

export interface CategoryInventoryDto {
  category: string;
  total: number;
  withImages: number;
  byLevel: Record<string, number>;
  byLevelWithImages: Record<string, number>;
}

export interface BankInventoryDto {
  totalValidQuestions: number;
  totalWithImages: number;
  categories: CategoryInventoryDto[];
}

export interface ShortfallReasonDto {
  criterion: string;
  requested: number;
  matched: number;
  autoFilled: number;
  reason: string;
}

export interface FillSummaryDto {
  requestedTotal: number;
  actualTotal: number;
  autoFilledCount: number;
  reusedFromPriorCount: number;
  byLevel: Record<string, number>;
  byCategory: Record<string, number>;
  withImageCount: number;
  withoutImageCount: number;
  keywordMatchedCount: number;
  shortfallReasons: ShortfallReasonDto[];
  selectionSeed: number;
  notes: string[];
}

export interface SuggestedActionDto {
  label: string;
  actionType: 'send_prompt' | 'open_inventory' | 'restore_latest_draft' | 'sync_draft' | 'start_new_draft' | string;
  prompt?: string | null;
  category?: string | null;
  variant?: 'primary' | 'secondary' | string;
}

export interface ClientDraftOverrides {
  title?: string;
  description?: string;
  category?: string;
  level?: string;
  timeLimit?: number;
}

export interface AskChatOptions {
  hasOpenDraft?: boolean;
  expectedDraftId?: string;
  expectedRevision?: number;
  dbExamId?: number | null;
  clientDraftOverrides?: ClientDraftOverrides;
}

export const chatbotApi = {
  chat: (
    message: string,
    fileContent?: string,
    fileName?: string,
    imageUrls?: string[],
    imageMap?: Record<string, string>,
    category?: string,
    level?: string,
    options?: AskChatOptions
  ) =>
    api.post(
      '/Chatbot/ask',
      {
        message,
        fileContent,
        fileName,
        imageUrls,
        imageMap,
        category,
        level,
        ...(options ?? {}),
      },
      { timeout: 120000 }
    ),
  getInventory: (category?: string) =>
    api.get<BankInventoryDto>('/Chatbot/inventory', {
      params: category ? { category } : undefined,
    }),
  getLatestDraft: () => api.get('/Chatbot/draft/latest'),
  tutor: (payload: string | TutorRequestPayload) =>
    api.post(
      '/Chatbot/tutor',
      typeof payload === 'string' ? { message: payload } : payload,
      { timeout: 120000 }
    ),
  getTutorHistory: () =>
    api.get<{ messages: TutorHistoryItem[] }>('/Chatbot/tutor/history'),
  streamTutor: async (
    payload: TutorRequestPayload,
    onDelta: (chunk: string) => void,
    signal?: AbortSignal
  ): Promise<string> => {
    const baseURL = (api.defaults.baseURL || 'http://localhost:5288/api').replace(/\/$/, '');
    const token = localStorage.getItem('token');
    const timeoutController = new AbortController();
    const timeoutId = window.setTimeout(() => timeoutController.abort(), 120000);

    const onExternalAbort = () => timeoutController.abort();
    if (signal) {
      if (signal.aborted) timeoutController.abort();
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      const response = await fetch(`${baseURL}/Chatbot/tutor/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
        signal: timeoutController.signal,
      });

      if (response.status === 401) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
        throw new TutorStreamError('Phiên đăng nhập đã hết hạn.', 401, 'UNAUTHORIZED');
      }

      if (!response.ok) {
        let serverMsg = '';
        let serverCode: string | undefined;
        try {
          const errJson = (await response.json()) as { message?: string; code?: string };
          if (typeof errJson?.message === 'string') serverMsg = errJson.message;
          if (typeof errJson?.code === 'string') serverCode = errJson.code;
        } catch {
          // Bỏ qua nếu response không phải JSON
        }
        throw new TutorStreamError(
          serverMsg || `Lỗi máy chủ (${response.status}).`,
          response.status,
          serverCode
        );
      }

      if (!response.body) {
        throw new TutorStreamError('Trình duyệt không hỗ trợ đọc luồng phản hồi.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let fullText = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() ?? '';

        for (const block of blocks) {
          const lines = block.split(/\r?\n/);
          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr) continue;
            try {
              const evt = JSON.parse(jsonStr) as {
                type?: string;
                content?: string;
                message?: string;
                code?: string;
              };
              if (evt.type === 'delta' && typeof evt.content === 'string') {
                fullText += evt.content;
                onDelta(evt.content);
              } else if (evt.type === 'done' && typeof evt.message === 'string' && evt.message.trim()) {
                fullText = evt.message;
              } else if (evt.type === 'error') {
                throw new TutorStreamError(
                  evt.message || 'Dịch vụ Gia sư AI tạm thời gián đoạn.',
                  503,
                  evt.code
                );
              }
            } catch (parseErr) {
              if (parseErr instanceof TutorStreamError) throw parseErr;
            }
          }
        }
      }

      return fullText;
    } finally {
      window.clearTimeout(timeoutId);
      if (signal) {
        signal.removeEventListener('abort', onExternalAbort);
      }
    }
  },
  uploadFile: (formData: FormData) =>
    api.post('/Chatbot/upload-file', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    }),
  importFileDraft: (payload: {
    fileName?: string;
    title?: string;
    category?: string;
    level?: string;
    timeLimit?: number;
    questions: Array<{
      text: string;
      type?: string;
      level?: string;
      options?: string[];
      answer?: string;
      imageUrl?: string | null;
    }>;
  }) => api.post('/Chatbot/import-file-draft', payload, { timeout: 120000 }),
  clearHistory: (scope?: 'tutor' | 'admin') =>
    api.delete('/Chatbot/history', scope ? { params: { scope } } : undefined),
};

export const adminApi = {
  getStats: () => api.get('/Admin/stats'),
  getRecentActivity: () => api.get('/Admin/recent-activity'),
};

export const notificationsApi = {
  getAll: () => api.get('/Notifications'),
  markAllRead: () => api.post('/Notifications/mark-all-read'),
};

export interface StudentGroupItem {
  groupId: number;
  name: string;
  description?: string | null;
  isActive: boolean;
  createdBy: number;
  createdAt: string;
  updatedAt?: string | null;
  activeMemberCount: number;
  activeAssignmentCount: number;
}

export interface StudentGroupMemberItem {
  memberId: number;
  userId: number;
  username?: string | null;
  fullName?: string | null;
  email?: string | null;
  isAccountActive: boolean;
  addedBy?: number | null;
  addedAt: string;
}

export interface StudentGroupDetail extends StudentGroupItem {
  members: StudentGroupMemberItem[];
}

export const studentGroupsApi = {
  getAll: () => api.get<StudentGroupItem[]>('/StudentGroups'),
  getById: (id: number) => api.get<StudentGroupDetail>(`/StudentGroups/${id}`),
  create: (payload: { name: string; description?: string; userIds?: number[] }) =>
    api.post('/StudentGroups', payload),
  update: (id: number, payload: { name: string; description?: string }) =>
    api.put(`/StudentGroups/${id}`, payload),
  delete: (id: number) => api.delete(`/StudentGroups/${id}`),
  addMembers: (id: number, userIds: number[]) =>
    api.post(`/StudentGroups/${id}/members`, { userIds }),
  removeMember: (id: number, userId: number) =>
    api.delete(`/StudentGroups/${id}/members/${userId}`),
};

export interface ExamAssignmentStats {
  totalRecipients: number;
  activeRecipientCount: number;
  submittedCount: number;
  expiredCount: number;
  inProgressCount: number;
  overdueCount: number;
  overdueNotStartedCount: number;
  overdueInProgressCount: number;
  completedBeforeCount: number;
  attemptedBeforeCount: number;
  revokedCount: number;
  notStartedCount: number;
}

export interface ExamAssignmentItem {
  assignmentId: number;
  examId: number;
  title?: string | null;
  openAt?: string | null;
  dueAt?: string | null;
  isActive: boolean;
  availabilityStatus: 'Open' | 'Upcoming' | 'Overdue' | 'Cancelled' | string;
  createdBy: number;
  createdAt: string;
  updatedAt?: string | null;
  cancelledBy?: number | null;
  cancelledAt?: string | null;
  groupCount: number;
  directUserCount: number;
  groups: Array<{ groupId: number; name: string; isActive: boolean }>;
  users: Array<{ userId: number; username?: string | null; fullName?: string | null; isActive: boolean }>;
  stats: ExamAssignmentStats;
}

export interface ExamAssignmentsListResponse {
  examId: number;
  examTitle: string;
  status: string;
  accessMode: 'Public' | 'Assigned' | string;
  timeLimit: number;
  serverTime: string;
  assignments: ExamAssignmentItem[];
}

export interface ExamAssignmentRecipientItem {
  recipientId: number;
  userId: number;
  username?: string | null;
  fullName?: string | null;
  email?: string | null;
  isAccountActive: boolean;
  sourceType: 'Group' | 'Direct' | 'Both' | string;
  isActive: boolean;
  grantedAt: string;
  revokedAt?: string | null;
  revokedReason?: string | null;
  status:
    | 'Submitted'
    | 'Expired'
    | 'InProgress'
    | 'Overdue'
    | 'CompletedBeforeAssignment'
    | 'AttemptedBefore'
    | 'Revoked'
    | 'NotStarted'
    | string;
  overdueType?: 'NotStarted' | 'InProgress' | null;
  resultId?: number | null;
  score?: number | null;
  percentage?: number | null;
  submitTime?: string | null;
}

export interface ExamAssignmentHistoryItem {
  historyId: number;
  recipientId: number;
  userId?: number | null;
  username?: string | null;
  fullName?: string | null;
  action: 'Granted' | 'Revoked' | 'SourceChanged' | string;
  previousSourceType?: string | null;
  newSourceType?: string | null;
  reason?: string | null;
  changedBy?: number | null;
  changedByName?: string | null;
  changedAt: string;
}

export interface ExamAssignmentDetail {
  assignmentId: number;
  examId: number;
  examTitle?: string | null;
  title?: string | null;
  openAt?: string | null;
  dueAt?: string | null;
  isActive: boolean;
  availabilityStatus: string;
  createdBy: number;
  createdAt: string;
  updatedAt?: string | null;
  cancelledBy?: number | null;
  cancelledAt?: string | null;
  serverTime: string;
  stats: ExamAssignmentStats;
  targets: {
    groups: Array<{ groupId: number; name: string; isActive: boolean }>;
    users: Array<{ userId: number; username?: string | null; fullName?: string | null; email?: string | null; isActive: boolean }>;
  };
  recipients: ExamAssignmentRecipientItem[];
  history: ExamAssignmentHistoryItem[];
}

export interface UpsertExamAssignmentPayload {
  title?: string | null;
  openAt?: string | null;
  dueAt?: string | null;
  groupIds: number[];
  userIds: number[];
}

export const examAssignmentsApi = {
  getByExam: (examId: number) =>
    api.get<ExamAssignmentsListResponse>(`/exams/${examId}/assignments`),
  getDetail: (assignmentId: number) =>
    api.get<ExamAssignmentDetail>(`/assignments/${assignmentId}`),
  create: (examId: number, payload: UpsertExamAssignmentPayload) =>
    api.post(`/exams/${examId}/assignments`, payload),
  update: (assignmentId: number, payload: UpsertExamAssignmentPayload) =>
    api.put(`/assignments/${assignmentId}`, payload),
  cancel: (assignmentId: number) =>
    api.post(`/assignments/${assignmentId}/cancel`),
};

export type ExamAttemptStatus = 'In_Progress' | 'Submitted' | 'Expired';

export const isCompletedAttemptStatus = (status?: string | null): boolean =>
  status === 'Submitted' || status === 'Expired';

export const getAttemptStatusBadge = (
  status?: string | null
): 'Submitted' | 'Expired' | 'In_Progress' | 'NotStarted' => {
  if (status === 'Submitted' || status === 'Expired' || status === 'In_Progress') {
    return status;
  }
  return 'NotStarted';
};

export interface AttemptMetricFields {
  percentage?: number | null;
  passed?: boolean | null;
}

export function resolveAttemptMetrics(item?: AttemptMetricFields | null): {
  percentage: number | null;
  passed: boolean | null;
} {
  const rawPct = item?.percentage;
  const percentage =
    typeof rawPct === 'number' && Number.isFinite(rawPct)
      ? Number(rawPct.toFixed(2))
      : null;

  if (typeof item?.passed === 'boolean') {
    return { percentage, passed: item.passed };
  }

  return {
    percentage,
    passed: percentage !== null ? percentage >= 50 : null,
  };
}

import api from './client';
import {
  getStudentAiFallbackMessage,
  parseStudentAiAccessError,
  isClientCancelError,
  getActiveExamResumePath,
  type StudentAiAccessErrorInfo,
} from '../utils/tutorErrors';

export {
  parseStudentAiAccessError,
  isClientCancelError,
  getActiveExamResumePath,
  getStudentAiFallbackMessage,
  type StudentAiAccessErrorInfo,
};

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
  inProgressAttemptCount?: number;
  activeAssignmentCount?: number;
  totalAssignmentCount?: number;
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

export type AdminExamAttemptStatus = 'In_Progress' | 'Submitted' | 'Expired';
export type AdminExamOverviewSortBy = 'startedAt' | 'score' | 'duration' | 'exitCount';
export type AdminExamOverviewSortDir = 'asc' | 'desc';

export interface AdminExamOverviewParams {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: 'All' | AdminExamAttemptStatus;
  sortBy?: AdminExamOverviewSortBy;
  sortDir?: AdminExamOverviewSortDir;
}

export interface AdminExamOverviewAssignmentSummaryItem {
  assignmentId: number;
  title: string;
  openAt?: string | null;
  dueAt?: string | null;
  scheduleStatus: 'Open' | 'Upcoming' | 'Ended' | 'Cancelled';
}

export interface AdminExamOverviewAttemptAssignment {
  assignmentId: number;
  title: string;
}

export interface AdminExamOverviewAttempt {
  resultId: number;
  userId: number;
  fullName?: string | null;
  username?: string | null;
  email?: string | null;
  status: AdminExamAttemptStatus;
  score?: number | null;
  maxScore?: number | null;
  correctAnswers?: number | null;
  totalQuestions?: number | null;
  percentage?: number | null;
  passed?: boolean | null;
  scoringVersion?: string | null;
  startedAt?: string | null;
  endedAt?: string | null;
  endedReason?: 'Submitted' | 'Expired' | null;
  durationSeconds?: number | null;
  exitCount: number;
  assignments: AdminExamOverviewAttemptAssignment[];
}

export interface AdminExamOverviewResponse {
  serverTime: string;
  exam: {
    examId: number;
    title: string;
    description?: string | null;
    category?: string | null;
    level?: string | null;
    timeLimit?: number | null;
    totalScore: number;
    status?: string | null;
    accessMode: 'Public' | 'Assigned';
    questionCount: number;
    createdBy?: string | null;
    createdAt?: string | null;
    approvedBy?: number | null;
    approvedByName?: string | null;
    approvedAt?: string | null;
  };
  stats: {
    totalAttempts: number;
    uniqueParticipants: number;
    submittedCount: number;
    expiredCount: number;
    inProgressCount: number;
    scoredAttemptCount: number;
    averageScore?: number | null;
    highestScore?: number | null;
    passedCount?: number;
    passRate?: number | null;
    scoreDistribution?: {
      lowCount: number;
      mediumCount: number;
      highCount: number;
    };
  };
  assignmentsSummary: {
    totalActive: number;
    openCount: number;
    upcomingCount: number;
    endedCount: number;
    cancelledCount: number;
    items: AdminExamOverviewAssignmentSummaryItem[];
  };
  attempts: AdminExamOverviewAttempt[];
  pagination: {
    page: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
  };
}

export interface VisionSmartQuestionItem {
  text?: string;
  Text?: string;
  options?: string[];
  Options?: string[];
  answer?: string;
  Answer?: string;
  imageUrl?: string | null;
  ImageUrl?: string | null;
}

export interface VisionSmartResponse {
  message?: string;
  totalQuestions?: number;
  totalImages?: number;
  imageUrls?: Record<string, string>;
  questions?: VisionSmartQuestionItem[];
  isTruncated?: boolean;
  warning?: string | null;
}

export interface CloneExamResponse {
  message: string;
  examId: number;
  sourceExamId: number;
  title: string;
  status: string;
  accessMode: string;
  questionCount: number;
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
  getAdminOverview: (
    id: number,
    params?: AdminExamOverviewParams,
    signal?: AbortSignal
  ) =>
    api.get<AdminExamOverviewResponse>(`/Exams/${id}/admin-overview`, {
      params,
      signal,
    }),
  exportAdminOverviewAttempts: (
    id: number,
    params?: Pick<AdminExamOverviewParams, 'search' | 'status' | 'sortBy' | 'sortDir'>
  ) =>
    api.get(`/Exams/${id}/admin-overview/export`, {
      params,
      responseType: 'blob',
    }),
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
  clone: (id: number) => api.post<CloneExamResponse>(`/Exams/${id}/clone`),
  delete: (id: number, options?: { force?: boolean }) =>
    api.delete(`/Exams/${id}`, options?.force ? { params: { force: true } } : undefined),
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
  parseVisionSmart: (formData: FormData) => api.post<VisionSmartResponse>('/Exams/parse-vision-smart', formData, {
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

export interface AdminCreatedExamHistoryItem {
  examId: number;
  title: string;
  category: string;
  level: string;
  timeLimit?: number | null;
  totalScore?: number | null;
  status: string;
  accessMode: string;
  createdBy?: string | null;
  createdByAI: boolean;
  createdAt?: string | null;
  approvedAt?: string | null;
  questionCount: number;
  attemptCount: number;
}

export const usersApi = {
  getAll: () => api.get('/Users'),
  getById: (id: number) => api.get(`/Users/${id}`),
  create: (data: object) => api.post('/Users', data),
  update: (id: number, data: object) => api.put(`/Users/${id}`, data),
  delete: (id: number) => api.delete(`/Users/${id}`),
  getHistory: (id: number) => api.get(`/Users/${id}/history`),
  getCreatedExams: (id: number) =>
    api.get<AdminCreatedExamHistoryItem[]>(`/Users/${id}/created-exams`),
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

export interface ForkQuestionPayload {
  content: string;
  optionA: string;
  optionB: string;
  optionC?: string | null;
  optionD?: string | null;
  correctOption: string;
  category?: string | null;
  level?: string | null;
  explanation?: string | null;
  imageUrl?: string | null;
  scorePerQuestion?: number;
  targetExamId?: number | null;
  retireOriginal?: boolean;
}

export interface ForkQuestionResponse {
  message: string;
  questionId: number;
  sourceQuestionId: number;
  targetExamId?: number | null;
  retiredOriginal: boolean;
  data: unknown;
}

export const questionsApi = {
  getAll: () => api.get('/Questions'),
  getCategories: () => api.get('/Questions/categories'),
  create: (data: object) => api.post('/Questions', data),
  update: (id: number, data: object) => api.put(`/Questions/${id}`, data),
  fork: (id: number, data: ForkQuestionPayload) =>
    api.post<ForkQuestionResponse>(`/Questions/${id}/fork`, data),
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
  isTruncated?: boolean;
  finishReason?: string | null;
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

export interface TutorContinuePayload {
  messageId: number;
  expectedRevision?: number;
}

export type TutorMessageStatus = 'complete' | 'incomplete';

export interface TutorHistoryItem {
  role: 'user' | 'ai';
  text: string;
  sentAt?: string;
  messageId?: number;
  status?: TutorMessageStatus | string;
  reason?: string | null;
  revision?: number;
  canContinue?: boolean;
  continueCount?: number;
  maxContinueCount?: number;
}

export interface TutorStreamEventData {
  type?: 'delta' | 'done' | 'incomplete' | 'error' | string;
  content?: string;
  message?: string;
  fullMessage?: string;
  status?: TutorMessageStatus | string;
  reason?: string | null;
  code?: string;
  messageId?: number;
  revision?: number;
  canContinue?: boolean;
  continueCount?: number;
  maxContinueCount?: number;
  retryAfterSeconds?: number;
  hasPartial?: boolean;
  streamToken?: string;
  imageRestored?: boolean;
  resultId?: number;
  examId?: number;
}

export interface TutorStreamResult {
  outcome: 'complete' | 'incomplete' | 'error';
  text: string;
  messageId?: number;
  revision?: number;
  status?: TutorMessageStatus | string;
  reason?: string | null;
  canContinue?: boolean;
  continueCount?: number;
  maxContinueCount?: number;
  errorCode?: string;
  errorMessage?: string;
  retryAfterSeconds?: number;
  hasPartial?: boolean;
  streamToken?: string;
  imageRestored?: boolean;
  resultId?: number;
  examId?: number;
}

export interface TutorStreamErrorDetails {
  retryAfterSeconds?: number;
  latestRevision?: number;
  latestStatus?: string;
  messageId?: number;
  revision?: number;
  canContinue?: boolean;
  hasPartial?: boolean;
  fullMessage?: string;
  streamToken?: string;
  imageRestored?: boolean;
  timedOut?: boolean;
  resultId?: number;
  examId?: number;
}

export class TutorStreamError extends Error {
  status?: number;
  code?: string;
  retryAfterSeconds?: number;
  latestRevision?: number;
  latestStatus?: string;
  messageId?: number;
  revision?: number;
  canContinue?: boolean;
  hasPartial?: boolean;
  fullMessage?: string;
  streamToken?: string;
  imageRestored?: boolean;
  timedOut?: boolean;
  resultId?: number;
  examId?: number;

  constructor(
    message: string,
    status?: number,
    code?: string,
    details?: TutorStreamErrorDetails
  ) {
    super(message);
    this.name = 'TutorStreamError';
    this.status = status;
    this.code = code;
    if (details) {
      this.retryAfterSeconds = details.retryAfterSeconds;
      this.latestRevision = details.latestRevision;
      this.latestStatus = details.latestStatus;
      this.messageId = details.messageId;
      this.revision = details.revision;
      this.canContinue = details.canContinue;
      this.hasPartial = details.hasPartial;
      this.fullMessage = details.fullMessage;
      this.streamToken = details.streamToken;
      this.imageRestored = details.imageRestored;
      this.timedOut = details.timedOut;
      this.resultId = details.resultId;
      this.examId = details.examId;
    }
  }
}

export interface CategoryInventoryDto {
  category: string;
  total: number;
  withImages: number;
  byLevel: Record<string, number>;
  byLevelWithImages: Record<string, number>;
  duplicateCount?: number;
}

export interface BankInventoryDto {
  totalValidQuestions: number;
  totalWithImages: number;
  totalDuplicateQuestions?: number;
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

const TUTOR_SSE_CLIENT_TIMEOUT_MS = 135000;

async function executeTutorSseStream(
  endpoint: string,
  payload: object,
  onDelta: (chunk: string, event: TutorStreamEventData) => void,
  signal?: AbortSignal
): Promise<TutorStreamResult> {
  const baseURL = (api.defaults.baseURL || 'http://localhost:5288/api').replace(/\/$/, '');
  const token = localStorage.getItem('token');
  const timeoutController = new AbortController();
  let didClientTimeout = false;
  const timeoutId = window.setTimeout(() => {
    didClientTimeout = true;
    timeoutController.abort();
  }, TUTOR_SSE_CLIENT_TIMEOUT_MS);

  const onExternalAbort = () => timeoutController.abort();
  if (signal) {
    if (signal.aborted) timeoutController.abort();
    signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  let deltaText = '';

  try {
    const response = await fetch(`${baseURL}${endpoint}`, {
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
      let retryAfterSeconds: number | undefined;
      let latestRevision: number | undefined;
      let latestStatus: string | undefined;
      let resultId: number | undefined;
      let examId: number | undefined;

      const retryAfterHeader = response.headers.get('Retry-After');
      if (retryAfterHeader) {
        const parsedHeader = Number.parseInt(retryAfterHeader, 10);
        if (Number.isFinite(parsedHeader) && parsedHeader > 0) {
          retryAfterSeconds = parsedHeader;
        }
      }

      try {
        const rawText = await response.text();
        if (rawText.trim()) {
          const errJson = JSON.parse(rawText) as {
            message?: unknown;
            code?: unknown;
            retryAfterSeconds?: unknown;
            latestRevision?: unknown;
            status?: unknown;
            resultId?: unknown;
            examId?: unknown;
          };
          if (typeof errJson?.message === 'string' && errJson.message.trim()) {
            serverMsg = errJson.message.trim();
          }
          if (typeof errJson?.code === 'string' && errJson.code.trim()) {
            serverCode = errJson.code.trim();
          }
          if (typeof errJson?.retryAfterSeconds === 'number' && Number.isFinite(errJson.retryAfterSeconds)) {
            retryAfterSeconds = errJson.retryAfterSeconds;
          }
          if (typeof errJson?.latestRevision === 'number') {
            latestRevision = errJson.latestRevision;
          }
          if (typeof errJson?.status === 'string') {
            latestStatus = errJson.status;
          }
          if (typeof errJson?.resultId === 'number' && Number.isInteger(errJson.resultId) && errJson.resultId > 0) {
            resultId = errJson.resultId;
          }
          if (typeof errJson?.examId === 'number' && Number.isInteger(errJson.examId) && errJson.examId > 0) {
            examId = errJson.examId;
          }
        }
      } catch {
        // Bỏ qua nếu response rỗng hoặc JSON hỏng — dùng fallback theo HTTP status
      }

      throw new TutorStreamError(
        serverMsg || getStudentAiFallbackMessage(response.status, serverCode),
        response.status,
        serverCode,
        { retryAfterSeconds, latestRevision, latestStatus, resultId, examId }
      );
    }

    if (!response.body) {
      throw new TutorStreamError('Trình duyệt không hỗ trợ đọc luồng phản hồi.');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let terminalResult: TutorStreamResult | null = null;

    const processSseBlock = (block: string) => {
      const lines = block.split(/\r?\n/);
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr) continue;
        try {
          const evt = JSON.parse(jsonStr) as TutorStreamEventData;
          if (evt.type === 'delta' && typeof evt.content === 'string') {
            deltaText += evt.content;
            onDelta(evt.content, evt);
          } else if (evt.type === 'done') {
            const finalText =
              typeof evt.message === 'string' && evt.message.trim() ? evt.message : deltaText;
            terminalResult = {
              outcome: 'complete',
              text: finalText,
              messageId: evt.messageId,
              revision: evt.revision,
              status: evt.status ?? 'complete',
              canContinue: false,
              streamToken: evt.streamToken,
              imageRestored: evt.imageRestored,
            };
          } else if (evt.type === 'incomplete') {
            const finalText =
              typeof evt.message === 'string' && evt.message.trim() ? evt.message : deltaText;
            terminalResult = {
              outcome: 'incomplete',
              text: finalText,
              messageId: evt.messageId,
              revision: evt.revision,
              status: evt.status ?? 'incomplete',
              reason: evt.reason ?? null,
              canContinue: Boolean(evt.canContinue),
              continueCount: evt.continueCount,
              maxContinueCount: evt.maxContinueCount,
              streamToken: evt.streamToken,
              imageRestored: evt.imageRestored,
            };
          } else if (evt.type === 'error') {
            const isExamInProgress = evt.code === 'EXAM_IN_PROGRESS';
            const resolvedText =
              typeof evt.fullMessage === 'string' && evt.fullMessage.trim()
                ? evt.fullMessage
                : isExamInProgress
                  ? ''
                  : deltaText;
            const validResultId =
              typeof evt.resultId === 'number' && Number.isInteger(evt.resultId) && evt.resultId > 0
                ? evt.resultId
                : undefined;
            const validExamId =
              typeof evt.examId === 'number' && Number.isInteger(evt.examId) && evt.examId > 0
                ? evt.examId
                : undefined;
            terminalResult = {
              outcome: 'error',
              text: resolvedText,
              messageId: isExamInProgress ? undefined : evt.messageId,
              revision: evt.revision,
              status: isExamInProgress ? undefined : 'incomplete',
              canContinue: isExamInProgress ? false : evt.canContinue,
              errorCode: evt.code,
              errorMessage:
                evt.message || getStudentAiFallbackMessage(undefined, evt.code),
              retryAfterSeconds: evt.retryAfterSeconds,
              hasPartial: isExamInProgress
                ? false
                : (evt.hasPartial ?? resolvedText.trim().length > 0),
              streamToken: evt.streamToken,
              imageRestored: evt.imageRestored,
              resultId: validResultId,
              examId: validExamId,
            };
          }
        } catch {
          // Bỏ qua chunk JSON không hợp lệ
        }
      }
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        if (buffer.trim()) {
          processSseBlock(buffer);
        }
        break;
      }
      buffer += decoder.decode(value, { stream: true });

      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? '';

      for (const block of blocks) {
        processSseBlock(block);
      }
    }

    if (terminalResult) {
      return terminalResult;
    }

    return {
      outcome: 'error',
      text: deltaText,
      status: 'incomplete',
      errorCode: 'STREAM_EOF_UNEXPECTED',
      errorMessage: 'Kết nối luồng phản hồi bị ngắt trước khi hoàn tất.',
      hasPartial: deltaText.trim().length > 0,
    };
  } catch (err) {
    if (didClientTimeout && !signal?.aborted) {
      throw new TutorStreamError(
        'Gia sư AI phản hồi quá thời gian cho phép. Vui lòng thử lại sau.',
        504,
        'UPSTREAM_TIMEOUT',
        {
          timedOut: true,
          fullMessage: deltaText,
          hasPartial: deltaText.trim().length > 0,
        }
      );
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }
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
  streamTutor: (
    payload: TutorRequestPayload,
    onDelta: (chunk: string, event: TutorStreamEventData) => void,
    signal?: AbortSignal
  ): Promise<TutorStreamResult> =>
    executeTutorSseStream('/Chatbot/tutor/stream', payload, onDelta, signal),
  continueTutorStream: (
    payload: TutorContinuePayload,
    onDelta: (chunk: string, event: TutorStreamEventData) => void,
    signal?: AbortSignal
  ): Promise<TutorStreamResult> =>
    executeTutorSseStream('/Chatbot/tutor/continue/stream', payload, onDelta, signal),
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

export interface TutorConversationSummary {
  conversationId: number;
  title: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  lastPreview?: string | null;
  activeRunId?: string | null;
}

export interface TutorConversationMessage {
  messageId: number;
  userMessage: string;
  aiResponse: string;
  sentAt: string;
  status: 'complete' | 'incomplete';
  reason?: string | null;
  revision: number;
  canContinue: boolean;
  continueCount: number;
  maxContinueCount: number;
  feedback?: 1 | -1 | null;
  fromCache?: boolean;
}

export interface TutorDailyQuotaSnapshot {
  enabled: boolean;
  isUnlimitedBypass: boolean;
  dailyLimit: number;
  usedToday: number;
  remaining: number;
  retryAfterSeconds: number;
  resetsAtVietnam?: string;
}

export interface TutorStepEvent {
  stepId: string;
  kind: 'security' | 'cache' | 'context' | 'llm' | string;
  label: string;
  status: 'running' | 'done' | 'error';
  summary?: string | null;
  elapsedMs: number;
}

export interface TutorStartRunResponse {
  runId: string;
  conversationId: number;
  conversationTitle?: string;
  messageId?: number;
}

export interface TutorActiveRunInfo {
  runId: string;
  conversationId: number;
  mode: 'ask' | 'continue' | string;
  targetMessageId?: number | null;
  startedAtUtc: string;
}

export interface TutorLiveRunTerminalEvent {
  outcome: 'done' | 'incomplete' | 'error';
  message?: string;
  fullMessage?: string | null;
  status?: 'complete' | 'incomplete';
  reason?: string | null;
  messageId?: number;
  revision?: number;
  conversationId?: number;
  conversationTitle?: string | null;
  fromCache?: boolean;
  canContinue?: boolean;
  continueCount?: number;
  maxContinueCount?: number;
  imageRestored?: boolean;
  errorCode?: string;
  errorMessage?: string;
  retryAfterSeconds?: number;
  hasPartial?: boolean;
  resultId?: number;
  examId?: number;
  quota?: TutorDailyQuotaSnapshot | null;
}

export interface SubscribeTutorRunCallbacks {
  afterSeq?: number;
  onSeq?: (seq: number) => void;
  onStep?: (step: TutorStepEvent) => void;
  onDelta?: (chunk: string) => void;
  onReset?: () => void;
  onTerminal?: (terminal: TutorLiveRunTerminalEvent) => void;
  signal?: AbortSignal;
}

export const tutorApi = {
  listConversations: () =>
    api.get<{ conversations: TutorConversationSummary[] }>('/tutor/conversations'),
  createConversation: (title?: string) =>
    api.post<TutorConversationSummary>('/tutor/conversations', title ? { title } : {}),
  renameConversation: (conversationId: number, title: string) =>
    api.patch<{ conversationId: number; title: string; updatedAt: string }>(
      `/tutor/conversations/${conversationId}`,
      { title }
    ),
  deleteConversation: (conversationId: number) =>
    api.delete<{ deleted: boolean; conversationId: number }>(
      `/tutor/conversations/${conversationId}`
    ),
  getMessages: (conversationId: number) =>
    api.get<{
      conversationId: number;
      title: string;
      activeRunId?: string | null;
      messages: TutorConversationMessage[];
    }>(`/tutor/conversations/${conversationId}/messages`),
  setMessageFeedback: (messageId: number, feedback: 1 | -1 | null) =>
    api.put<{ messageId: number; feedback: 1 | -1 | null }>(
      `/tutor/messages/${messageId}/feedback`,
      { feedback }
    ),
  getQuota: () => api.get<TutorDailyQuotaSnapshot>('/tutor/quota'),
  startRun: (payload: TutorRequestPayload & { conversationId?: number }) =>
    api.post<TutorStartRunResponse>('/tutor/runs', payload),
  startContinueRun: (payload: TutorContinuePayload) =>
    api.post<TutorStartRunResponse>('/tutor/runs/continue', payload),
  getActiveRuns: (conversationId?: number) =>
    api.get<{ runs: TutorActiveRunInfo[] }>('/tutor/runs/active', {
      params: conversationId ? { conversationId } : undefined,
    }),
  cancelRun: (runId: string) =>
    api.post<{ cancelled: boolean; runId: string }>(`/tutor/runs/${encodeURIComponent(runId)}/cancel`),
  subscribeRunEvents: async (
    runId: string,
    callbacks: SubscribeTutorRunCallbacks
  ): Promise<TutorLiveRunTerminalEvent | null> => {
    const baseURL = (api.defaults.baseURL || 'http://localhost:5288/api').replace(/\/$/, '');
    const token = localStorage.getItem('token');
    const afterSeq = callbacks.afterSeq && callbacks.afterSeq > 0 ? callbacks.afterSeq : 0;
    const query = afterSeq > 0 ? `?afterSeq=${afterSeq}` : '';

    const response = await fetch(
      `${baseURL}/tutor/runs/${encodeURIComponent(runId)}/events${query}`,
      {
        method: 'GET',
        headers: {
          Accept: 'text/event-stream',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(afterSeq > 0 ? { 'Last-Event-ID': String(afterSeq) } : {}),
        },
        signal: callbacks.signal,
      }
    );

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
      let resultId: number | undefined;
      let examId: number | undefined;
      let retryAfterSeconds: number | undefined;
      try {
        const raw = await response.text();
        if (raw.trim()) {
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          if (typeof parsed.message === 'string' && parsed.message.trim()) serverMsg = parsed.message.trim();
          if (typeof parsed.code === 'string' && parsed.code.trim()) serverCode = parsed.code.trim();
          if (typeof parsed.resultId === 'number' && parsed.resultId > 0) resultId = parsed.resultId;
          if (typeof parsed.examId === 'number' && parsed.examId > 0) examId = parsed.examId;
          if (typeof parsed.retryAfterSeconds === 'number') retryAfterSeconds = parsed.retryAfterSeconds;
        }
      } catch {
        // Fallback by HTTP status
      }
      throw new TutorStreamError(
        serverMsg || getStudentAiFallbackMessage(response.status, serverCode),
        response.status,
        serverCode,
        { resultId, examId, retryAfterSeconds }
      );
    }

    if (!response.body) {
      return null;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let terminal: TutorLiveRunTerminalEvent | null = null;

    const processBlock = (block: string) => {
      const lines = block.split('\n');
      let eventId: number | null = null;
      const dataParts: string[] = [];

      for (const rawLine of lines) {
        const line = rawLine.trimEnd();
        if (line.startsWith('id:')) {
          const parsedId = Number.parseInt(line.slice(3).trim(), 10);
          if (Number.isFinite(parsedId) && parsedId > 0) {
            eventId = parsedId;
          }
        } else if (line.startsWith('data:')) {
          dataParts.push(line.slice(5).trimStart());
        }
      }

      if (eventId !== null) {
        callbacks.onSeq?.(eventId);
      }

      const rawData = dataParts.join('\n').trim();
      if (!rawData) return;

      try {
        const evt = JSON.parse(rawData) as Record<string, unknown>;
        const evtType = typeof evt.type === 'string' ? evt.type : '';

        if (evtType === 'data-buoc') {
          callbacks.onStep?.({
            stepId: String(evt.stepId ?? ''),
            kind: String(evt.kind ?? 'llm'),
            label: String(evt.label ?? ''),
            status: (evt.status === 'done' || evt.status === 'error' ? evt.status : 'running'),
            summary: typeof evt.summary === 'string' ? evt.summary : null,
            elapsedMs: typeof evt.elapsedMs === 'number' ? evt.elapsedMs : 0,
          });
        } else if (evtType === 'delta' && typeof evt.content === 'string') {
          callbacks.onDelta?.(evt.content);
        } else if (evtType === 'reset') {
          callbacks.onReset?.();
        } else if (evtType === 'done' || evtType === 'incomplete' || evtType === 'error') {
          const term: TutorLiveRunTerminalEvent = {
            outcome: evtType,
            message: typeof evt.message === 'string' ? evt.message : undefined,
            fullMessage: typeof evt.fullMessage === 'string' ? evt.fullMessage : null,
            status: evt.status === 'complete' || evt.status === 'incomplete' ? evt.status : undefined,
            reason: typeof evt.reason === 'string' ? evt.reason : null,
            messageId: typeof evt.messageId === 'number' ? evt.messageId : undefined,
            revision: typeof evt.revision === 'number' ? evt.revision : undefined,
            conversationId: typeof evt.conversationId === 'number' ? evt.conversationId : undefined,
            conversationTitle: typeof evt.conversationTitle === 'string' ? evt.conversationTitle : null,
            fromCache: typeof evt.fromCache === 'boolean' ? evt.fromCache : undefined,
            canContinue: typeof evt.canContinue === 'boolean' ? evt.canContinue : undefined,
            continueCount: typeof evt.continueCount === 'number' ? evt.continueCount : undefined,
            maxContinueCount: typeof evt.maxContinueCount === 'number' ? evt.maxContinueCount : undefined,
            imageRestored: typeof evt.imageRestored === 'boolean' ? evt.imageRestored : undefined,
            errorCode: typeof evt.code === 'string' ? evt.code : undefined,
            errorMessage: typeof evt.message === 'string' ? evt.message : undefined,
            retryAfterSeconds: typeof evt.retryAfterSeconds === 'number' ? evt.retryAfterSeconds : undefined,
            hasPartial: typeof evt.hasPartial === 'boolean' ? evt.hasPartial : undefined,
            resultId: typeof evt.resultId === 'number' && evt.resultId > 0 ? evt.resultId : undefined,
            examId: typeof evt.examId === 'number' && evt.examId > 0 ? evt.examId : undefined,
            quota: (evt.quota && typeof evt.quota === 'object' ? (evt.quota as TutorDailyQuotaSnapshot) : null),
          };
          terminal = term;
          callbacks.onTerminal?.(term);
        }
      } catch {
        // Ignore malformed SSE chunk
      }
    };

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

        let sep = buffer.indexOf('\n\n');
        while (sep !== -1) {
          const block = buffer.slice(0, sep);
          buffer = buffer.slice(sep + 2);
          if (block.trim()) processBlock(block);
          sep = buffer.indexOf('\n\n');
        }
      }

      if (buffer.trim()) {
        processBlock(buffer);
      }
    } finally {
      reader.releaseLock();
    }

    return terminal;
  },
};

export type AdminActivityTimeRange = 'all' | 'today' | '7d' | '30d' | 'this_month' | 'custom';

export interface AdminActivityParams {
  range?: AdminActivityTimeRange;
  fromDate?: string;
  toDate?: string;
  limit?: number;
}

export const adminApi = {
  getStats: () => api.get('/Admin/stats'),
  getRecentActivity: (params?: AdminActivityParams) =>
    api.get('/Admin/recent-activity', params ? { params } : undefined),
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

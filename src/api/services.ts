import api from './client';

export const authApi = {
  login: (username: string, password: string) =>
    api.post('/Auth/login', { username, password }),
};

export const examsApi = {
  getAll: () => api.get('/Exams'),
  getById: (id: number) => api.get(`/Exams/${id}`),
  getFull: (id: number) => api.get(`/Exams/${id}/full`),
  create: (data: object) => api.post('/Exams', data),
  createFull: (data: object) => api.post('/Exams/full', data),
  update: (id: number, data: object) => api.put(`/Exams/${id}`, data),
  delete: (id: number) => api.delete(`/Exams/${id}`),
  addQuestion: (examId: number, questionId: number) => api.post(`/Exams/${examId}/questions/${questionId}`),
  removeQuestion: (examId: number, questionId: number) => api.delete(`/Exams/${examId}/questions/${questionId}`),
  getAvailableQuestions: (examId: number) => api.get(`/Exams/${examId}/available-questions`),
  reorderQuestions: (examId: number, orderedQuestionIds: number[]) => api.put(`/Exams/${examId}/questions/reorder`, orderedQuestionIds),
  parseVisionSmart: (formData: FormData) => api.post('/Exams/parse-vision-smart', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 300000, // 5 phút — Vision AI tốn thời gian
  }),
};


export const usersApi = {
  getAll: () => api.get('/Users'),
  getById: (id: number) => api.get(`/Users/${id}`),
  create: (data: object) => api.post('/Users', data),
  update: (id: number, data: object) => api.put(`/Users/${id}`, data),
  delete: (id: number) => api.delete(`/Users/${id}`),
  getHistory: (id: number) => api.get(`/Users/${id}/history`),
};

export const questionsApi = {
  getAll: () => api.get('/Questions'),
  getCategories: () => api.get('/Questions/categories'),
  create: (data: object) => api.post('/Questions', data),
  update: (id: number, data: object) => api.put(`/Questions/${id}`, data),
  delete: (id: number) => api.delete(`/Questions/${id}`),
  uploadImage: (formData: FormData) => api.post('/Questions/upload-image', formData),
};

export interface SaveAnswerPayload {
  questionId: number;
  selectedOption: string | null;
}

export const examResultsApi = {
  start: (examId: number) => api.post('/ExamResults/start', { examId }),
  getSession: (resultId: number) => api.get(`/ExamResults/${resultId}/session`),
  saveAnswers: (resultId: number, answers: SaveAnswerPayload[]) =>
    api.put(`/ExamResults/${resultId}/answers`, { answers }),
  submit: (resultId: number, answers: object[]) =>
    api.post(`/ExamResults/${resultId}/submit`, { answers }),
  getResult: (resultId: number) => api.get(`/ExamResults/${resultId}`),
  getHistory: () => api.get('/ExamResults/my-history'),
};

export const chatbotApi = {
  chat: (message: string, fileContent?: string, fileName?: string, imageUrls?: string[]) =>
    api.post('/Chatbot/ask', { message, fileContent, fileName, imageUrls }),
  tutor: (message: string) =>
    api.post('/Chatbot/tutor', { message }),
  uploadFile: (formData: FormData) =>
    api.post('/Chatbot/upload-file', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  clearHistory: () => api.delete('/Chatbot/history'),
};

export const adminApi = {
  getStats: () => api.get('/Admin/stats'),
  getRecentActivity: () => api.get('/Admin/recent-activity'),
};

export const notificationsApi = {
  getAll: () => api.get('/Notifications'),
  markAllRead: () => api.post('/Notifications/mark-all-read'),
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

const MIN_PANEL_WIDTH = 380;
const MAX_PANEL_WIDTH = 820;
const EDGE_MARGIN = 48;
const WIDTH_STORAGE_KEY = 'quizchat_tutor_width_v1';

export const getMaxTutorPanelWidth = (): number =>
  typeof window === 'undefined'
    ? MAX_PANEL_WIDTH
    : Math.max(MIN_PANEL_WIDTH, Math.min(MAX_PANEL_WIDTH, window.innerWidth - EDGE_MARGIN));

export const clampTutorPanelWidth = (width: number): number =>
  Math.round(Math.min(getMaxTutorPanelWidth(), Math.max(MIN_PANEL_WIDTH, width)));

export const MIN_TUTOR_PANEL_WIDTH = MIN_PANEL_WIDTH;

export function loadSavedTutorPanelWidth(): number | null {
  try {
    const raw = localStorage.getItem(WIDTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed >= MIN_PANEL_WIDTH ? clampTutorPanelWidth(parsed) : null;
  } catch {
    return null;
  }
}

export function saveTutorPanelWidth(width: number | null): void {
  try {
    if (width === null) {
      localStorage.removeItem(WIDTH_STORAGE_KEY);
    } else {
      localStorage.setItem(WIDTH_STORAGE_KEY, String(width));
    }
  } catch {
    // Bỏ qua nếu localStorage bị giới hạn
  }
}

const VN_HOUR_FMT = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  hour12: false,
});

export function buildVietnamGreeting(fullName?: string | null, now = new Date()): string {
  const hour = Number(VN_HOUR_FMT.format(now)) % 24;
  const period =
    hour < 4
      ? 'đêm khuya'
      : hour < 11
        ? 'buổi sáng'
        : hour < 14
          ? 'buổi trưa'
          : hour < 18
            ? 'buổi chiều'
            : 'buổi tối';

  const firstName = fullName?.trim().split(/\s+/).at(-1);
  return `Chào ${period}${firstName ? `, ${firstName}` : ''}!`;
}

export function getPageAwareSuggestions(pathname: string): string[] {
  if (/^\/user\/result\/\d+/i.test(pathname)) {
    return [
      'Phân tích chi tiết các câu mình làm sai trong bài thi này',
      'Giải thích giúp mình câu số 1 thật dễ hiểu',
      'Tóm tắt điểm yếu từ bài thi này và lộ trình ôn lại',
      'Đố lại mình 1 câu từng làm sai để nhớ sâu hơn',
    ];
  }

  if (pathname.startsWith('/user/wrong-questions')) {
    return [
      'Đố lại mình 1 câu sai chưa thuộc',
      'Tổng hợp các chủ đề mình hay sai nhất hiện tại',
      'Cho mình mẹo ghi nhớ để tránh lặp lại lỗi sai',
    ];
  }

  if (pathname.startsWith('/user/exams')) {
    return [
      'Gợi ý đề thi phù hợp với trình độ hiện tại của mình',
      'Mình nên luyện đề môn nào trước để cải thiện điểm yếu?',
      'Ôn nhanh các khái niệm nền tảng trước khi vào làm đề',
    ];
  }

  if (pathname.startsWith('/user/history')) {
    return [
      'Phân tích xu hướng điểm số các bài thi gần đây của mình',
      'Môn nào mình đang yếu nhất cần ôn lại ngay?',
      'Gợi ý kế hoạch ôn tập trong tuần này dựa trên lịch sử thi',
    ];
  }

  return [
    'Phân tích bài thi gần nhất của mình',
    'Gợi ý đề thi phù hợp để luyện tập tiếp',
    'Đố lại mình 1 câu từng làm sai',
    'Phân biệt Stack và Queue trong cấu trúc dữ liệu?',
  ];
}

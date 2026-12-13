/**
 * Tiện ích chuẩn hóa thời gian theo múi giờ nghiệp vụ Asia/Ho_Chi_Minh (+07:00)
 * và đồng bộ đồng hồ đếm ngược theo serverTime từ API.
 */

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

export function computeClockOffsetMs(serverTimeIso?: string | null): number {
  if (!serverTimeIso) return 0;
  const parsed = Date.parse(serverTimeIso);
  if (!Number.isFinite(parsed)) return 0;
  return parsed - Date.now();
}

export function getServerNowMs(clockOffsetMs: number): number {
  return Date.now() + clockOffsetMs;
}

/**
 * Định dạng mốc thời gian ISO (+07:00) hiển thị cố định theo giờ Việt Nam (dd/MM/yyyy HH:mm),
 * bất kể múi giờ thiết bị của người dùng.
 */
export function formatVietnamDateTime(iso?: string | null, includeSeconds = false): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;

  const vnDate = new Date(ms + VN_OFFSET_MS);
  const dd = String(vnDate.getUTCDate()).padStart(2, '0');
  const mm = String(vnDate.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = vnDate.getUTCFullYear();
  const hh = String(vnDate.getUTCHours()).padStart(2, '0');
  const min = String(vnDate.getUTCMinutes()).padStart(2, '0');
  if (!includeSeconds) {
    return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
  }
  const sec = String(vnDate.getUTCSeconds()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}:${sec}`;
}

/**
 * Chuyển ISO string (+07:00) sang giá trị YYYY-MM-DDTHH:mm cho <input type="datetime-local"> theo giờ Việt Nam.
 */
export function isoToVietnamDatetimeLocal(iso?: string | null): string {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const vnDate = new Date(ms + VN_OFFSET_MS);
  const yyyy = vnDate.getUTCFullYear();
  const mm = String(vnDate.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(vnDate.getUTCDate()).padStart(2, '0');
  const hh = String(vnDate.getUTCHours()).padStart(2, '0');
  const min = String(vnDate.getUTCMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

/**
 * Chuyển giá trị từ <input type="datetime-local"> (giờ Việt Nam) sang ISO string gắn tường minh +07:00 để gửi Backend.
 */
export function vietnamDatetimeLocalToIso(localValue?: string | null): string | null {
  if (!localValue || !localValue.trim()) return null;
  const trimmed = localValue.trim();
  if (trimmed.length === 16) {
    return `${trimmed}:00+07:00`;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}+07:00`;
  }
  return trimmed;
}

/**
 * Định dạng thời gian đếm ngược từ số giây (VD: "2 ngày 03:15:09" hoặc "00:45").
 */
export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(safe / 86400);
  const hours = Math.floor((safe % 86400) / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  if (days > 0) {
    return `${days} ngày ${hh}:${mm}:${ss}`;
  }
  if (hours > 0) {
    return `${hh}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

/**
 * Định dạng thời lượng tối đa còn lại theo phút và giây (tránh hiện "0 phút" khi còn dưới 60 giây).
 */
export function formatDurationMinutesSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  if (minutes === 0) {
    return `${seconds} giây`;
  }
  if (seconds === 0) {
    return `${minutes} phút`;
  }
  return `${minutes} phút ${seconds} giây`;
}

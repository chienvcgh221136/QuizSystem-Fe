/**
 * Trích xuất mã định danh phiên đăng nhập (ưu tiên jti, sau đó iat hoặc hash token)
 * từ JWT để cô lập dữ liệu chat trong sessionStorage theo từng lần đăng nhập.
 */
export const getSessionScopeFromToken = (jwt: string | null): string | null => {
  if (!jwt) return null;
  try {
    const parts = jwt.split('.');
    if (parts.length === 3) {
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
      const payload = JSON.parse(atob(padded)) as { jti?: unknown; iat?: unknown };
      if (typeof payload.jti === 'string' && payload.jti.trim()) {
        return payload.jti.trim();
      }
      if (typeof payload.iat === 'number' || typeof payload.iat === 'string') {
        return `iat_${String(payload.iat)}`;
      }
    }
  } catch {
    // Bỏ qua nếu token không phải JWT chuẩn
  }
  let hash = 0;
  for (let i = 0; i < jwt.length; i++) {
    hash = (hash * 31 + jwt.charCodeAt(i)) | 0;
  }
  return `tok_${Math.abs(hash)}`;
};

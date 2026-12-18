import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { authApi, type ActiveExamSession } from '../api/services';
import { AuthContext } from './auth-context';
import type { LoginOptions, LoginResult, User } from './auth-context';

interface AuthState {
  token: string | null;
  user: User | null;
}

const parseStoredUser = (raw: string | null): User | null => {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<User> | null;
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.userId === 'number' &&
      typeof parsed.username === 'string' &&
      typeof parsed.role === 'string'
    ) {
      return parsed as User;
    }
  } catch (e) {
    console.error('Failed to parse stored user', e);
  }
  return null;
};

const isTokenExpired = (token: string | null): boolean => {
  if (!token) return true;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(atob(padded)) as { exp?: unknown };
    if (typeof payload.exp === 'number') {
      return payload.exp * 1000 <= Date.now();
    }
  } catch {
    return false;
  }
  return false;
};

const clearChatSessionStorage = () => {
  try {
    sessionStorage.removeItem('user_chat_messages');
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (
        key &&
        (key.startsWith('user_chat_messages_') ||
          key.startsWith('quiz_chat_messages_') ||
          key.startsWith('quiz_draft_exam_'))
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => sessionStorage.removeItem(key));
  } catch {
    // Bỏ qua nếu sessionStorage không khả dụng
  }
};

const clearPersistedAuth = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  clearChatSessionStorage();
};

const decodeParamValue = (raw: string | null): string | null => {
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
};

const resolveInitialAuthState = (): AuthState => {
  const isEmbedded = window.self !== window.top;
  const searchParams = new URLSearchParams(window.location.search);
  const hashRaw = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
  const hashParams = new URLSearchParams(hashRaw);

  // Ưu tiên hash fragment (#token=...&user=...); chỉ chấp nhận query string (?token=...) khi chạy trong iframe embed
  const rawToken =
    hashParams.get('token') ?? (isEmbedded ? searchParams.get('token') : null);
  const rawUser =
    hashParams.get('user') ?? (isEmbedded ? searchParams.get('user') : null);

  if (searchParams.has('token') || searchParams.has('user') || hashParams.has('token') || hashParams.has('user')) {
    const isEmbedFlag = searchParams.get('embed');
    const cleanSearch = isEmbedFlag ? `?embed=${encodeURIComponent(isEmbedFlag)}` : '';
    window.history.replaceState({}, document.title, `${window.location.pathname}${cleanSearch}`);
  }

  if (rawToken && !isTokenExpired(rawToken)) {
    const parsedUrlUser = parseStoredUser(decodeParamValue(rawUser));
    if (parsedUrlUser) {
      localStorage.setItem('token', rawToken);
      localStorage.setItem('user', JSON.stringify(parsedUrlUser));
      return { token: rawToken, user: parsedUrlUser };
    }
  }

  const storedToken = localStorage.getItem('token');
  const storedUser = parseStoredUser(localStorage.getItem('user'));
  if (!storedToken || !storedUser || isTokenExpired(storedToken)) {
    clearPersistedAuth();
    return { token: null, user: null };
  }

  return { token: storedToken, user: storedUser };
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [authState, setAuthState] = useState<AuthState>(resolveInitialAuthState);
  const logoutPromiseRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== 'token' && event.key !== 'user' && event.key !== null) return;
      const storedToken = localStorage.getItem('token');
      const storedUser = parseStoredUser(localStorage.getItem('user'));
      if (!storedToken || !storedUser || isTokenExpired(storedToken)) {
        setAuthState({ token: null, user: null });
      } else {
        setAuthState({ token: storedToken, user: storedUser });
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  useEffect(() => {
    if (window.self === window.top) return;

    const allowedOrigin = import.meta.env.VITE_EMBED_PARENT_ORIGIN as string | undefined;
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== window.parent) return;
      if (allowedOrigin && event.origin !== allowedOrigin) return;

      const data = event.data as { type?: unknown; token?: unknown; user?: unknown } | null;
      if (!data || data.type !== 'QUIZCHAT_AUTH' || typeof data.token !== 'string') return;
      if (isTokenExpired(data.token)) return;

      const nextUser =
        typeof data.user === 'string'
          ? parseStoredUser(data.user)
          : parseStoredUser(JSON.stringify(data.user));
      if (!nextUser) return;

      clearChatSessionStorage();
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(nextUser));
      setAuthState({ token: data.token, user: nextUser });
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const login = async (
    username: string,
    password: string,
    options?: LoginOptions
  ): Promise<LoginResult> => {
    const res = await authApi.login(username.trim(), password);
    const {
      token: nextToken,
      user: nextUser,
      activeExamSession = null,
    } = res.data as {
      token: string;
      user: User;
      activeExamSession?: ActiveExamSession | null;
    };
    clearChatSessionStorage();
    localStorage.setItem('token', nextToken);
    localStorage.setItem('user', JSON.stringify(nextUser));

    const commit = () => {
      setAuthState({ token: nextToken, user: nextUser });
    };

    if (!options?.deferCommit) {
      commit();
    }

    return { user: nextUser, activeExamSession, commit };
  };

  const logout = () => {
    if (logoutPromiseRef.current) {
      return logoutPromiseRef.current;
    }

    const promise = (async () => {
      const currentToken = localStorage.getItem('token');
      try {
        if (currentToken && !isTokenExpired(currentToken)) {
          await authApi.logout();
        }
      } catch {
        // Vẫn tiếp tục xóa phiên cục bộ nếu server không phản hồi hoặc token đã hết hiệu lực
      } finally {
        clearPersistedAuth();
        setAuthState({ token: null, user: null });
        logoutPromiseRef.current = null;
      }
    })();

    logoutPromiseRef.current = promise;
    return promise;
  };

  const { token, user } = authState;
  const isAuthenticated = Boolean(token && user && !isTokenExpired(token));

  return (
    <AuthContext.Provider value={{
      user,
      token,
      login,
      logout,
      isAdmin: user?.role === 'Admin',
      isAuthenticated,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

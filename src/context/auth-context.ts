import { createContext, useContext } from 'react';
import type { ActiveExamSession } from '../api/services';

export interface User {
  userId: number;
  username: string;
  fullName: string;
  email?: string | null;
  role: string;
}

export interface LoginResult {
  user: User;
  activeExamSession: ActiveExamSession | null;
  commit: () => void;
}

export interface LoginOptions {
  deferCommit?: boolean;
}

export interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (username: string, password: string, options?: LoginOptions) => Promise<LoginResult>;
  logout: () => Promise<void>;
  isAdmin: boolean;
  isAuthenticated: boolean;
}

export const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be inside AuthProvider');
  return ctx;
};

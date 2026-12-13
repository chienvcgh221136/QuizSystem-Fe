import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './context/auth-context';
import { examResultsApi } from './api/services';
import Login from './pages/Login';
import UserDashboard from './pages/user/UserDashboard';
import ExamTaking from './pages/user/ExamTaking';
import ExamResult from './pages/user/ExamResult';
import History from './pages/user/History';
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminExams from './pages/admin/AdminExams';
import AdminUsers from './pages/admin/AdminUsers';
import AdminQuestions from './pages/admin/AdminQuestions.tsx';
import AdminChatbot from './pages/admin/AdminChatbot';
import AllExams from './pages/user/AllExams';
import ExamOverview from './pages/user/ExamOverview';
import WrongQuestions from './pages/user/WrongQuestions';

const getDefaultRouteForRole = (role?: string) =>
  role === 'Admin' ? '/admin/dashboard' : '/user/dashboard';

const FallbackRoute = () => {
  const { user, isAuthenticated } = useAuth();
  if (isAuthenticated && user) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
  }
  return <Navigate to="/login" replace />;
};

const PublicOnlyRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, isAuthenticated } = useAuth();
  if (isAuthenticated && user) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
  }
  return <>{children}</>;
};

const PrivateRoute = ({ children, roles }: { children: React.ReactNode, roles?: string[] }) => {
  const { user, isAuthenticated } = useAuth();

  if (!isAuthenticated || !user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
  }
  return <>{children}</>;
};

const ActiveExamGuard = ({ children }: { children: React.ReactNode }) => {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    let active = true;
    examResultsApi
      .getActiveSession()
      .then((res) => {
        if (!active) return;
        const data = res.data;
        if (data?.hasActiveSession && data.resultId && data.examId) {
          navigate(`/user/exam/${data.resultId}/${data.examId}`, {
            replace: true,
            state: {
              fromActiveGuard: true,
              exitCount: data.exitCount ?? 0,
            },
          });
        }
      })
      .catch(() => {
        // Bỏ qua nếu kiểm tra phiên thi đang mở gặp lỗi mạng tạm thời
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, user, navigate]);

  return <>{children}</>;
};

const App: React.FC = () => {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<FallbackRoute />} />
          <Route path="/login" element={<PublicOnlyRoute><Login /></PublicOnlyRoute>} />

          <Route path="/user/dashboard" element={<PrivateRoute roles={['User', 'Admin']}><ActiveExamGuard><UserDashboard /></ActiveExamGuard></PrivateRoute>} />
          <Route path="/user/exam/:resultId/:examId" element={<PrivateRoute roles={['User', 'Admin']}><ExamTaking /></PrivateRoute>} />
          <Route path="/user/result/:resultId" element={<PrivateRoute roles={['User', 'Admin']}><ActiveExamGuard><ExamResult /></ActiveExamGuard></PrivateRoute>} />
          <Route path="/user/history" element={<PrivateRoute roles={['User', 'Admin']}><ActiveExamGuard><History /></ActiveExamGuard></PrivateRoute>} />

          <Route path="/user/exams" element={<PrivateRoute roles={['User', 'Admin']}><ActiveExamGuard><AllExams /></ActiveExamGuard></PrivateRoute>} />
          <Route path="/user/assigned-exams" element={<Navigate to="/user/exams?tab=assigned" replace />} />
          <Route path="/user/exams/:examId" element={<PrivateRoute roles={['User', 'Admin']}><ActiveExamGuard><ExamOverview /></ActiveExamGuard></PrivateRoute>} />
          <Route path="/user/wrong-questions" element={<PrivateRoute roles={['User', 'Admin']}><ActiveExamGuard><WrongQuestions /></ActiveExamGuard></PrivateRoute>} />

          <Route path="/admin/dashboard" element={<PrivateRoute roles={['Admin']}><AdminDashboard /></PrivateRoute>} />
          <Route path="/admin/exams" element={<PrivateRoute roles={['Admin']}><AdminExams /></PrivateRoute>} />
          <Route path="/admin/users" element={<PrivateRoute roles={['Admin']}><AdminUsers /></PrivateRoute>} />
          <Route path="/admin/questions" element={<PrivateRoute roles={['Admin']}><AdminQuestions /></PrivateRoute>} />
          <Route path="/admin/chatbot" element={<PrivateRoute roles={['Admin']}><AdminChatbot /></PrivateRoute>} />

          <Route path="*" element={<FallbackRoute />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;

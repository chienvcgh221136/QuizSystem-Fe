import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5288/api',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response?.status;
    const requestUrl = err.config?.url?.toLowerCase() ?? '';
    const isLoginRequest = requestUrl.includes('/auth/login');
    const isLogoutRequest = requestUrl.includes('/auth/logout');
    const isChangePasswordRequest = requestUrl.includes('/auth/change-password');

    if (status === 401 && !isLoginRequest && !isLogoutRequest && !isChangePasswordRequest) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(err);
  }
);

export default api;

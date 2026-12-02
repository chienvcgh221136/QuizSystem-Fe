import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminLayout from '../../layouts/AdminLayout';
import {
  adminApi,
  getAttemptStatusBadge,
  resolveAttemptMetrics,
} from '../../api/services';
import { Badge } from '../../components/ui';
import {
  Users,
  FileText,
  Database,
  TrendingUp,
  AlertCircle,
  RefreshCw,
  Sparkles,
  Activity,
  Clock,
} from 'lucide-react';

interface StatsData {
  totalUsers: number;
  totalExams: number;
  totalQuestions: number;
  avgScore: number;
  completedAttempts?: number;
  passRate?: number;
}

interface RecentActivity {
  userName: string;
  initials: string;
  examTitle: string;
  status: string;
  time: string;
  score?: number | null;
  maxScore: number;
  percentage?: number | null;
  passed?: boolean | null;
}

const AdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [statsData, setStatsData] = useState<StatsData | null>(null);
  const [activity, setActivity] = useState<RecentActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const fetchDashboard = useCallback(async (isMounted?: () => boolean) => {
    try {
      const [s, a] = await Promise.all([
        adminApi.getStats(),
        adminApi.getRecentActivity(),
      ]);
      if (isMounted && !isMounted()) return;
      setStatsData(s.data ?? null);
      setActivity(Array.isArray(a.data) ? a.data : []);
      setLoadError('');
    } catch {
      if (isMounted && !isMounted()) return;
      setLoadError('Không thể tải dữ liệu tổng quan hệ thống. Vui lòng thử lại.');
    } finally {
      if (!isMounted || isMounted()) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      await fetchDashboard(() => active);
    };
    void load();
    return () => {
      active = false;
    };
  }, [fetchDashboard]);

  const handleRetry = () => {
    setLoading(true);
    setLoadError('');
    void fetchDashboard();
  };

  const stats = [
    {
      label: 'TỔNG NGƯỜI DÙNG',
      value: loading
        ? '...'
        : statsData?.totalUsers != null
          ? statsData.totalUsers.toLocaleString('vi-VN')
          : '--',
      sub: 'tài khoản trong hệ thống',
      icon: <Users size={20} aria-hidden="true" />,
      iconBg: 'bg-blue-50',
      iconColor: 'text-blue-600',
    },
    {
      label: 'TỔNG SỐ ĐỀ THI',
      value: loading
        ? '...'
        : statsData?.totalExams != null
          ? statsData.totalExams.toLocaleString('vi-VN')
          : '--',
      sub: 'đề thi hiện có',
      icon: <FileText size={20} aria-hidden="true" />,
      iconBg: 'bg-primary-light',
      iconColor: 'text-primary',
    },
    {
      label: 'NGÂN HÀNG CÂU HỎI',
      value: loading
        ? '...'
        : statsData?.totalQuestions != null
          ? statsData.totalQuestions.toLocaleString('vi-VN')
          : '--',
      sub: 'câu hỏi trong kho',
      icon: <Database size={20} aria-hidden="true" />,
      iconBg: 'bg-purple-50',
      iconColor: 'text-purple-600',
    },
    {
      label: 'ĐIỂM TRUNG BÌNH',
      value: loading
        ? '...'
        : statsData?.avgScore != null
          ? `${statsData.avgScore}%`
          : '--',
      sub:
        !loading &&
        statsData?.completedAttempts != null &&
        statsData?.passRate != null
          ? `${statsData.completedAttempts.toLocaleString('vi-VN')} lượt hoàn thành · ${statsData.passRate}% đạt`
          : 'trên các bài thi đã hoàn thành',
      icon: <TrendingUp size={20} aria-hidden="true" />,
      iconBg: 'bg-amber-50',
      iconColor: 'text-amber-600',
    },
  ];

  const formatTime = (timeStr: string) => {
    const d = new Date(timeStr);
    if (Number.isNaN(d.getTime())) return '--';
    const now = new Date();
    const diff = Math.floor((now.getTime() - d.getTime()) / 60000);
    if (diff < 1) return 'Vừa xong';
    if (diff < 60) return `${diff} phút trước`;
    if (diff < 1440) return `${Math.floor(diff / 60)} giờ trước`;
    return d.toLocaleDateString('vi-VN');
  };

  const renderStatusBadge = (status: string) => {
    const mapped = getAttemptStatusBadge(status);
    if (mapped === 'Submitted' || mapped === 'In_Progress' || mapped === 'Expired') {
      return <Badge status={mapped} />;
    }
    return <Badge variant="neutral">{status}</Badge>;
  };

  return (
    <AdminLayout>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">Tổng quan vận hành</h1>
            <p className="mt-0.5 text-sm text-slate-600">
              Theo dõi số liệu thực tế về người dùng, đề thi và hoạt động làm bài gần đây.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRetry}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-surface-border bg-surface-card px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
            Làm mới
          </button>
        </div>

        {loadError && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle size={18} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center justify-center gap-1.5 self-start rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 sm:self-auto"
            >
              <RefreshCw size={13} aria-hidden="true" />
              Thử lại
            </button>
          </div>
        )}

        {/* Stats */}
        <section aria-label="Thống kê hệ thống" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((s) => (
            <div
              key={s.label}
              className="flex items-center gap-3.5 rounded-xl border border-surface-border bg-surface-card p-4 shadow-sm"
            >
              <div
                className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl ${s.iconBg} ${s.iconColor}`}
              >
                {s.icon}
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold tracking-wide text-slate-600 uppercase">
                  {s.label}
                </div>
                <div className="mt-0.5 text-2xl font-extrabold text-slate-900">{s.value}</div>
                <div className="mt-0.5 text-xs text-slate-500">{s.sub}</div>
              </div>
            </div>
          ))}
        </section>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_320px]">
          {/* Activity section */}
          <section className="min-w-0 rounded-xl border border-surface-border bg-surface-card p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-bold text-slate-900">Hoạt động gần đây</h2>
              {!loading && !loadError && activity.length > 0 && (
                <span className="text-xs font-medium text-slate-500">
                  {activity.length} lượt gần nhất
                </span>
              )}
            </div>

            {loading ? (
              <div className="flex flex-col items-center justify-center gap-2 py-12 text-slate-500" role="status">
                <RefreshCw size={20} className="animate-spin text-primary" aria-hidden="true" />
                <span className="text-xs font-medium">Đang tải dữ liệu hoạt động...</span>
              </div>
            ) : loadError ? (
              <div className="py-10 text-center text-xs text-slate-600">
                Không thể hiển thị danh sách hoạt động do lỗi tải dữ liệu.
              </div>
            ) : activity.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-1.5 py-12 text-center">
                <Clock size={22} className="text-slate-400" aria-hidden="true" />
                <p className="text-sm font-semibold text-slate-700">Chưa có hoạt động nào gần đây</p>
                <p className="text-xs text-slate-500">
                  Các lượt làm bài thi mới nhất của học viên sẽ xuất hiện tại đây.
                </p>
              </div>
            ) : (
              <>
                {/* Mobile cards */}
                <div className="flex flex-col gap-3 md:hidden">
                  {activity.map((row, i) => {
                    const { percentage: pct } = resolveAttemptMetrics(row);
                    return (
                      <div
                        key={`${row.userName}-${row.examTitle}-${row.time}-${i}`}
                        className="rounded-xl border border-surface-border bg-slate-50/60 p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">
                              {row.initials}
                            </span>
                            <span className="truncate text-sm font-semibold text-slate-900">
                              {row.userName}
                            </span>
                          </div>
                          {renderStatusBadge(row.status)}
                        </div>
                        <p className="mt-2.5 text-xs font-medium text-slate-700">{row.examTitle}</p>
                        <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                          <span>
                            {row.score != null
                              ? `Điểm: ${row.score}/${row.maxScore}${pct !== null ? ` (${pct}%)` : ''}`
                              : 'Chưa có điểm'}
                          </span>
                          <span>{formatTime(row.time)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop & Tablet table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[540px] text-sm">
                    <thead>
                      <tr className="border-b border-slate-200">
                        {['Người dùng', 'Trạng thái', 'Đề thi', 'Điểm', 'Thời gian'].map((h) => (
                          <th
                            key={h}
                            scope="col"
                            className="px-2.5 py-2.5 text-left text-[11px] font-bold tracking-wide text-slate-600 uppercase"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {activity.map((row, i) => {
                        const { percentage: pct } = resolveAttemptMetrics(row);
                        return (
                          <tr
                            key={`${row.userName}-${row.examTitle}-${row.time}-${i}`}
                            className="border-b border-slate-100 transition-colors last:border-0 hover:bg-slate-50"
                          >
                            <td className="px-2.5 py-3">
                              <div className="flex items-center gap-2.5">
                                <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-white">
                                  {row.initials}
                                </span>
                                <span className="text-[13px] font-medium text-slate-900">
                                  {row.userName}
                                </span>
                              </div>
                            </td>
                            <td className="px-2.5 py-3">{renderStatusBadge(row.status)}</td>
                            <td className="px-2.5 py-3 text-[13px] text-slate-700">{row.examTitle}</td>
                            <td className="px-2.5 py-3 text-[13px] font-medium text-slate-700 whitespace-nowrap">
                              {row.score != null
                                ? `${row.score}/${row.maxScore}${pct !== null ? ` (${pct}%)` : ''}`
                                : '--'}
                            </td>
                            <td className="px-2.5 py-3 text-[13px] text-slate-600 whitespace-nowrap">
                              {formatTime(row.time)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          {/* Right column */}
          <aside className="flex flex-col gap-4" aria-label="Tác vụ nhanh và thông tin hệ thống">
            {/* AI Assistant Quick Action */}
            <div className="rounded-xl bg-gradient-to-br from-primary-dark to-primary p-5 text-white shadow-sm">
              <div className="mb-2 flex items-center gap-2">
                <Sparkles size={16} aria-hidden="true" />
                <h2 className="text-sm font-bold">Trợ lý AI soạn đề</h2>
              </div>
              <p className="mb-4 text-xs leading-relaxed text-white/90">
                Tạo nhanh bản thảo đề thi mới từ mô tả chủ đề hoặc trích xuất câu hỏi từ tệp tải lên bằng AI.
              </p>
              <button
                type="button"
                onClick={() => navigate('/admin/chatbot')}
                className="w-full rounded-lg bg-white py-2.5 text-xs font-bold text-primary transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary-dark"
              >
                Mở Trợ lý AI soạn đề
              </button>
            </div>

            {/* System telemetry status - honest state when API does not expose metrics */}
            <div className="rounded-xl border border-surface-border bg-surface-card p-5 shadow-sm">
              <div className="mb-3 flex items-center gap-2">
                <Activity size={16} className="text-slate-600" aria-hidden="true" />
                <h2 className="text-sm font-bold text-slate-900">Tình trạng hệ thống</h2>
              </div>
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-3.5">
                <p className="text-xs font-semibold text-slate-700">
                  Chưa có dữ liệu giám sát thời gian thực
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  API hiện tại chưa cung cấp chỉ số thời gian hoạt động (uptime), mức tải CPU hoặc cơ sở dữ liệu.
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </AdminLayout>
  );
};

export default AdminDashboard;

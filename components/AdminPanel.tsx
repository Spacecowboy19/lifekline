import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { ShieldCheck, RefreshCw, ArrowLeft, Trash2, Eye, FileDown, Lock, AlertCircle, LogOut, Search, BarChart3, KeyRound, CheckCircle2, XCircle, FlaskConical } from 'lucide-react';
import LifeKLineChart from './LifeKLineChart';
import AnalysisResult from './AnalysisResult';
import { LifeDestinyResult } from '../types';

interface SubmissionRow {
  id: number;
  created_at: string;
  name: string;
  gender: string;
  birth_date: string;
  birth_time: string;
  birth_place: string;
  pillars: string[];
  status: 'ok' | 'demo' | 'error';
  error: string | null;
  ip: string;
}

interface SubmissionDetail extends SubmissionRow {
  dayun: { ganZhi: string; startAge: number; endAge: number; startYear: number; endYear: number }[];
  result: any;
  user_agent: string;
}

interface Stats {
  total: number;
  today: number;
  byStatus: Record<string, number>;
  lastAt: string | null;
  server: {
    modelName: string;
    modelBaseUrl: string;
    apiKeyConfigured: boolean;
    apiKeyMasked: string | null;
  };
}

const STATUS_STYLE: Record<string, string> = {
  ok: 'bg-green-100 text-green-700',
  demo: 'bg-amber-100 text-amber-800',
  error: 'bg-red-100 text-red-700',
};
const STATUS_LABEL: Record<string, string> = { ok: '成功', demo: '演示', error: '失败' };

/** 将存储的原始结果规范化为前端渲染结构 */
const toResult = (data: any): LifeDestinyResult => ({
  chartData: data.chartPoints || [],
  analysis: {
    bazi: data.bazi || [],
    summary: data.summary || '无摘要',
    summaryScore: data.summaryScore ?? 5,
    personality: data.personality || '无',
    personalityScore: data.personalityScore ?? 5,
    industry: data.industry || '无',
    industryScore: data.industryScore ?? 5,
    fengShui: data.fengShui || '无',
    fengShuiScore: data.fengShuiScore ?? 5,
    wealth: data.wealth || '无',
    wealthScore: data.wealthScore ?? 5,
    marriage: data.marriage || '无',
    marriageScore: data.marriageScore ?? 5,
    health: data.health || '无',
    healthScore: data.healthScore ?? 5,
    family: data.family || '无',
    familyScore: data.familyScore ?? 5,
  },
});

const AdminPanel: React.FC = () => {
  const [token, setToken] = useState(() => sessionStorage.getItem('admin_token') || '');
  const [tokenInput, setTokenInput] = useState('');
  const [rows, setRows] = useState<SubmissionRow[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [detail, setDetail] = useState<SubmissionDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ok' | 'demo' | 'error'>('all');

  const authFetch = useCallback(async (url: string, options?: RequestInit) => {
    const resp = await fetch(url, {
      ...options,
      headers: { 'Authorization': `Bearer ${token}`, ...(options?.headers || {}) },
    });
    const data = await resp.json().catch(() => null);
    if (resp.status === 401) {
      sessionStorage.removeItem('admin_token');
      setToken('');
      throw new Error(data?.error || '口令错误');
    }
    if (!resp.ok) throw new Error(data?.error || `请求失败 (${resp.status})`);
    return data;
  }, [token]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, statsData] = await Promise.all([
        authFetch('/api/admin/submissions'),
        authFetch('/api/admin/stats'),
      ]);
      setRows(list);
      setStats(statsData);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    if (token) loadAll();
  }, [token, loadAll]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenInput.trim()) return;
    sessionStorage.setItem('admin_token', tokenInput.trim());
    setToken(tokenInput.trim());
  };

  const handleLogout = () => {
    sessionStorage.removeItem('admin_token');
    setToken('');
    setRows([]);
    setStats(null);
    setDetail(null);
  };

  const handleViewDetail = async (id: number) => {
    setError(null);
    try {
      const data = await authFetch(`/api/admin/submissions/${id}`);
      setDetail(data);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm(`确认删除记录 #${id}？`)) return;
    try {
      await authFetch(`/api/admin/submissions/${id}`, { method: 'DELETE' });
      if (detail?.id === id) setDetail(null);
      loadAll();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleDownload = (record: SubmissionDetail) => {
    const blob = new Blob([JSON.stringify(record.result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `submission_${record.id}_${record.name || 'anonymous'}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // 客户端搜索 + 状态筛选
  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(r => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (r.name || '').toLowerCase().includes(q) ||
        (r.birth_date || '').includes(q) ||
        (r.birth_place || '').toLowerCase().includes(q) ||
        r.pillars.join(' ').includes(q)
      );
    });
  }, [rows, search, statusFilter]);

  // ---- 登录页 ----
  if (!token) {
    return (
      <div className="min-h-screen bg-[#f4efe6] flex items-center justify-center p-4">
        <form onSubmit={handleLogin} className="w-full max-w-sm bg-[#fffdf8] p-8 rounded-2xl shadow-xl border border-stone-200">
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-12 h-12 bg-stone-900 text-[#e8c96a] rounded-md mb-4">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-serif-sc font-bold text-stone-900 tracking-widest">后台管理</h1>
            <p className="text-stone-500 text-sm mt-1">请输入管理口令</p>
          </div>
          <input
            type="password"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            placeholder="ADMIN_TOKEN"
            className="w-full px-3 py-2.5 border border-stone-300 rounded-lg outline-none focus:ring-2 focus:ring-amber-700/40 focus:border-amber-700 mb-4 font-mono text-sm"
            autoFocus
          />
          <button type="submit" className="w-full bg-stone-900 hover:bg-black text-[#e8c96a] font-bold py-3 rounded-xl transition-all tracking-widest">
            进入后台
          </button>
          <a href="/" className="block text-center text-xs text-stone-400 hover:text-stone-600 mt-4">← 返回首页</a>
        </form>
      </div>
    );
  }

  // ---- 详情视图：基本信息 + 完整报告（K线图 + 八维分析） ----
  if (detail) {
    const result = detail.result ? toResult(detail.result) : null;
    return (
      <div className="min-h-screen bg-[#f4efe6] p-4 md:p-8">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center justify-between mb-6">
            <button onClick={() => setDetail(null)} className="flex items-center gap-2 text-stone-600 hover:text-stone-900 text-sm font-medium">
              <ArrowLeft className="w-4 h-4" /> 返回列表
            </button>
            {result && (
              <button onClick={() => handleDownload(detail)} className="flex items-center gap-2 px-4 py-2 bg-stone-900 text-[#e8c96a] rounded-lg text-sm hover:bg-black">
                <FileDown className="w-4 h-4" /> 下载结果 JSON
              </button>
            )}
          </div>

          <div className="bg-[#fffdf8] rounded-xl border border-stone-200 p-6 mb-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-serif-sc font-bold text-stone-900">记录 #{detail.id}</h2>
              <span className={`text-xs px-2 py-1 rounded font-bold ${STATUS_STYLE[detail.status] || 'bg-stone-100'}`}>
                {STATUS_LABEL[detail.status] || detail.status}
              </span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
              <div><span className="text-stone-400 text-xs block">提交时间</span>{detail.created_at}</div>
              <div><span className="text-stone-400 text-xs block">姓名</span>{detail.name || '未填写'}</div>
              <div><span className="text-stone-400 text-xs block">性别</span>{detail.gender === 'Male' ? '乾造 (男)' : '坤造 (女)'}</div>
              <div><span className="text-stone-400 text-xs block">出生</span>{detail.birth_date} {detail.birth_time}</div>
              <div><span className="text-stone-400 text-xs block">所在地</span>{detail.birth_place || '未填写'}</div>
              <div><span className="text-stone-400 text-xs block">IP</span>{detail.ip || '-'}</div>
              <div>
                <span className="text-stone-400 text-xs block">GPS 定位</span>
                {(detail as any).gps
                  ? <span className="font-mono text-xs">{(detail as any).gps.lng}°E, {(detail as any).gps.lat}°N（±{(detail as any).gps.accuracy}m）</span>
                  : '未定位'}
              </div>
              <div>
                <span className="text-stone-400 text-xs block">IP 归属地</span>
                {(detail as any).geo
                  ? `${[(detail as any).geo.country, (detail as any).geo.region, (detail as any).geo.city].filter(Boolean).join(' ')}${(detail as any).geo.isp ? `（${(detail as any).geo.isp}）` : ''}`
                  : '未知'}
              </div>
            </div>
            {Array.isArray((detail as any).past_events) && (detail as any).past_events.length > 0 && (
              <div className="mt-4">
                <span className="text-stone-400 text-xs block mb-1.5">过往大事（用户自述）</span>
                <div className="flex flex-wrap gap-1.5">
                  {(detail as any).past_events.map((ev: any, i: number) => (
                    <span key={i} className={`text-[11px] px-2 py-0.5 rounded border ${ev.fortune === '凶' ? 'bg-red-50 text-red-700 border-red-200' : 'bg-green-50 text-green-700 border-green-200'}`}>
                      {ev.year} {ev.fortune}{ev.text ? ` · ${ev.text}` : ''}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {detail.pillars.length > 0 && (
              <div className="mt-4 flex gap-2">
                {['年柱', '月柱', '日柱', '时柱'].map((label, i) => (
                  <div key={i} className="flex-1 text-center bg-stone-900 text-[#f5efe0] rounded-lg py-2">
                    <div className="text-[10px] text-stone-400">{label}</div>
                    <div className="font-serif-sc font-bold tracking-widest">{detail.pillars[i]}</div>
                  </div>
                ))}
              </div>
            )}
            {detail.dayun.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {detail.dayun.slice(0, 10).map((d, i) => (
                  <span key={i} className="text-[11px] px-2 py-0.5 bg-amber-50 text-amber-900 border border-amber-200 rounded">
                    {d.ganZhi} {d.startAge}-{d.endAge}岁
                  </span>
                ))}
              </div>
            )}
            {detail.error && (
              <div className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">{detail.error}</div>
            )}
          </div>

          {result && (
            <div className="space-y-8">
              <LifeKLineChart data={result.chartData} />
              <AnalysisResult analysis={result.analysis} />
            </div>
          )}
        </div>
      </div>
    );
  }

  // ---- 列表视图：统计概览 + 搜索筛选 + 表格 ----
  return (
    <div className="min-h-screen bg-[#f4efe6] p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="bg-stone-900 text-[#e8c96a] w-10 h-10 rounded-md flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-serif-sc font-bold text-stone-900 tracking-widest">后台管理</h1>
              <p className="text-xs text-stone-500"><a href="/" className="hover:text-stone-700 underline">返回首页</a></p>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={loadAll} disabled={loading} className="flex items-center gap-2 px-4 py-2 bg-[#fffdf8] border border-stone-300 rounded-lg text-sm text-stone-700 hover:bg-stone-100 disabled:opacity-60">
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> 刷新
            </button>
            <button onClick={handleLogout} className="flex items-center gap-2 px-4 py-2 bg-[#fffdf8] border border-stone-300 rounded-lg text-sm text-stone-700 hover:bg-stone-100">
              <LogOut className="w-4 h-4" /> 退出
            </button>
          </div>
        </div>

        {/* 统计概览 */}
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
            <div className="bg-[#fffdf8] border border-stone-200 rounded-xl p-4">
              <div className="flex items-center gap-1.5 text-xs text-stone-400 mb-1"><BarChart3 className="w-3.5 h-3.5" /> 总提交</div>
              <div className="text-2xl font-bold text-stone-900">{stats.total}</div>
              <div className="text-[11px] text-stone-400 mt-0.5">今日 +{stats.today}</div>
            </div>
            <div className="bg-[#fffdf8] border border-stone-200 rounded-xl p-4">
              <div className="flex items-center gap-1.5 text-xs text-stone-400 mb-1"><CheckCircle2 className="w-3.5 h-3.5 text-green-600" /> 成功</div>
              <div className="text-2xl font-bold text-green-700">{stats.byStatus.ok || 0}</div>
              <div className="text-[11px] text-stone-400 mt-0.5">演示 {stats.byStatus.demo || 0} 条</div>
            </div>
            <div className="bg-[#fffdf8] border border-stone-200 rounded-xl p-4">
              <div className="flex items-center gap-1.5 text-xs text-stone-400 mb-1"><XCircle className="w-3.5 h-3.5 text-red-500" /> 失败</div>
              <div className="text-2xl font-bold text-red-600">{stats.byStatus.error || 0}</div>
              <div className="text-[11px] text-stone-400 mt-0.5">最近：{stats.lastAt || '-'}</div>
            </div>
            <div className="bg-[#fffdf8] border border-stone-200 rounded-xl p-4">
              <div className="flex items-center gap-1.5 text-xs text-stone-400 mb-1"><KeyRound className="w-3.5 h-3.5" /> 模型接口</div>
              {stats.server.apiKeyConfigured ? (
                <>
                  <div className="text-sm font-bold text-green-700 font-mono">{stats.server.apiKeyMasked}</div>
                  <div className="text-[11px] text-stone-400 mt-0.5 truncate" title={stats.server.modelBaseUrl}>{stats.server.modelName}</div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-1 text-sm font-bold text-amber-700"><FlaskConical className="w-3.5 h-3.5" /> 演示模式</div>
                  <div className="text-[11px] text-stone-400 mt-0.5">未配置 MODEL_API_KEY</div>
                </>
              )}
            </div>
          </div>
        )}

        {/* 搜索与筛选 */}
        <div className="flex flex-col md:flex-row gap-3 mb-4">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索姓名 / 出生日期 / 出生地 / 四柱…"
              className="w-full pl-9 pr-3 py-2.5 bg-[#fffdf8] border border-stone-300 rounded-lg outline-none focus:ring-2 focus:ring-amber-700/40 focus:border-amber-700 text-sm"
            />
          </div>
          <div className="flex bg-[#fffdf8] border border-stone-300 rounded-lg p-1">
            {(['all', 'ok', 'demo', 'error'] as const).map(s => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${statusFilter === s ? 'bg-stone-900 text-[#e8c96a]' : 'text-stone-500 hover:text-stone-700'}`}
              >
                {{ all: '全部', ok: '成功', demo: '演示', error: '失败' }[s]}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 text-red-700 bg-red-50 border border-red-200 rounded-lg p-3 mb-4 text-sm">
            <AlertCircle className="w-4 h-4" /> {error}
          </div>
        )}

        <div className="bg-[#fffdf8] rounded-xl border border-stone-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-stone-100 text-stone-600 text-xs font-bold">
                  <th className="p-3 text-left">ID</th>
                  <th className="p-3 text-left">提交时间</th>
                  <th className="p-3 text-left">姓名</th>
                  <th className="p-3 text-left">性别</th>
                  <th className="p-3 text-left">生辰</th>
                  <th className="p-3 text-left">四柱</th>
                  <th className="p-3 text-left">状态</th>
                  <th className="p-3 text-center">操作</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.length === 0 && (
                  <tr><td colSpan={8} className="p-8 text-center text-stone-400">{rows.length === 0 ? '暂无提交记录' : '没有匹配的记录'}</td></tr>
                )}
                {filteredRows.map((r) => (
                  <tr key={r.id} className="border-t border-stone-100 hover:bg-amber-50/40 transition-colors">
                    <td className="p-3 font-mono text-stone-500">#{r.id}</td>
                    <td className="p-3 text-stone-600 whitespace-nowrap">{r.created_at}</td>
                    <td className="p-3 font-medium text-stone-800">{r.name || '-'}</td>
                    <td className="p-3 text-stone-600">{r.gender === 'Male' ? '男' : '女'}</td>
                    <td className="p-3 text-stone-600 whitespace-nowrap">{r.birth_date} {r.birth_time}</td>
                    <td className="p-3 font-serif-sc text-stone-800 whitespace-nowrap">{r.pillars.join(' ')}</td>
                    <td className="p-3">
                      <span className={`text-xs px-2 py-0.5 rounded font-bold ${STATUS_STYLE[r.status] || 'bg-stone-100'}`} title={r.error || ''}>
                        {STATUS_LABEL[r.status] || r.status}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="flex justify-center gap-2">
                        <button onClick={() => handleViewDetail(r.id)} className="p-1.5 text-stone-500 hover:text-amber-800 hover:bg-amber-50 rounded" title="查看详情">
                          <Eye className="w-4 h-4" />
                        </button>
                        <button onClick={() => handleDelete(r.id)} className="p-1.5 text-stone-500 hover:text-red-700 hover:bg-red-50 rounded" title="删除">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <p className="text-xs text-stone-400 mt-3 text-center">显示 {filteredRows.length} / {rows.length} 条（服务端最多返回最近 500 条）</p>
      </div>
    </div>
  );
};

export default AdminPanel;

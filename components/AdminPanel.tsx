import React, { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, RefreshCw, ArrowLeft, Trash2, Eye, FileDown, Lock, AlertCircle } from 'lucide-react';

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

const STATUS_STYLE: Record<string, string> = {
  ok: 'bg-green-100 text-green-700',
  demo: 'bg-amber-100 text-amber-800',
  error: 'bg-red-100 text-red-700',
};
const STATUS_LABEL: Record<string, string> = { ok: '成功', demo: '演示', error: '失败' };

const AdminPanel: React.FC = () => {
  const [token, setToken] = useState(() => sessionStorage.getItem('admin_token') || '');
  const [tokenInput, setTokenInput] = useState('');
  const [rows, setRows] = useState<SubmissionRow[]>([]);
  const [detail, setDetail] = useState<SubmissionDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await authFetch('/api/admin/submissions');
      setRows(data);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    if (token) loadList();
  }, [token, loadList]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenInput.trim()) return;
    sessionStorage.setItem('admin_token', tokenInput.trim());
    setToken(tokenInput.trim());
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
      loadList();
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

  const ANALYSIS_FIELDS: [string, string, string][] = [
    ['summary', '命理总评', 'summaryScore'],
    ['personality', '性格分析', 'personalityScore'],
    ['industry', '事业行业', 'industryScore'],
    ['wealth', '财富层级', 'wealthScore'],
    ['marriage', '婚姻情感', 'marriageScore'],
    ['health', '身体健康', 'healthScore'],
    ['family', '六亲关系', 'familyScore'],
    ['fengShui', '发展风水', 'fengShuiScore'],
  ];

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

  // ---- 详情视图 ----
  if (detail) {
    const result = detail.result;
    return (
      <div className="min-h-screen bg-[#f4efe6] p-4 md:p-8">
        <div className="max-w-4xl mx-auto">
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

          <div className="bg-[#fffdf8] rounded-xl border border-stone-200 p-6 mb-6">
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
              <div><span className="text-stone-400 text-xs block">出生地</span>{detail.birth_place || '未填写'}</div>
              <div><span className="text-stone-400 text-xs block">IP</span>{detail.ip || '-'}</div>
            </div>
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
            {detail.error && (
              <div className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">{detail.error}</div>
            )}
          </div>

          {result && (
            <div className="space-y-4">
              <div className="text-xs text-stone-400">K线数据 {result.chartPoints?.length || 0} 条 · 完整数据请下载 JSON 查看</div>
              {ANALYSIS_FIELDS.map(([key, label, scoreKey]) => (
                <div key={key} className="bg-[#fffdf8] rounded-xl border border-stone-200 p-5">
                  <div className="flex justify-between items-center mb-2">
                    <h3 className="font-serif-sc font-bold text-stone-900">{label}</h3>
                    <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-0.5">
                      {result[scoreKey] ?? '-'} 分
                    </span>
                  </div>
                  <p className="text-sm text-stone-600 leading-relaxed whitespace-pre-wrap">{result[key] || '-'}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ---- 列表视图 ----
  return (
    <div className="min-h-screen bg-[#f4efe6] p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="bg-stone-900 text-[#e8c96a] w-10 h-10 rounded-md flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-serif-sc font-bold text-stone-900 tracking-widest">提交记录</h1>
              <p className="text-xs text-stone-500">共 {rows.length} 条 · <a href="/" className="hover:text-stone-700 underline">返回首页</a></p>
            </div>
          </div>
          <button onClick={loadList} disabled={loading} className="flex items-center gap-2 px-4 py-2 bg-[#fffdf8] border border-stone-300 rounded-lg text-sm text-stone-700 hover:bg-stone-100 disabled:opacity-60">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> 刷新
          </button>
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
                {rows.length === 0 && (
                  <tr><td colSpan={8} className="p-8 text-center text-stone-400">暂无提交记录</td></tr>
                )}
                {rows.map((r) => (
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
      </div>
    </div>
  );
};

export default AdminPanel;

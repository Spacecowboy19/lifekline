
import React, { useState, useMemo, useEffect } from 'react';
import LifeKLineChart from './components/LifeKLineChart';
import AnalysisResult from './components/AnalysisResult';
import BaziForm from './components/BaziForm';
import AdminPanel from './components/AdminPanel';
import { generateLifeAnalysis } from './services/geminiService';
import { LifeDestinyResult, UserInput } from './types';
import { AlertCircle, Download, Printer, Trophy, FileDown, FileUp, ScrollText, Compass, LineChart, Loader2, History, Trash2 } from 'lucide-react';

const HISTORY_KEY = 'lifekline_history';
const HISTORY_LIMIT = 10;

interface HistoryEntry {
  id: number;
  name: string;
  gender: string;
  birthDate: string;
  birthTime: string;
  pillars: string[];
  createdAt: string;
  result: LifeDestinyResult;
}

const loadHistory = (): HistoryEntry[] => {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

const App: React.FC = () => {
  // 简易 hash 路由：/#admin 进入后台管理
  if (window.location.hash === '#admin') {
    return <AdminPanel />;
  }

  const [result, setResult] = useState<LifeDestinyResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [userName, setUserName] = useState<string>('');
  const [elapsed, setElapsed] = useState(0); // 生成已等待秒数
  const [history, setHistory] = useState<HistoryEntry[]>(loadHistory);

  // 保存一条历史记录（本地浏览器存储，最多保留 HISTORY_LIMIT 条）
  const pushHistory = (entry: HistoryEntry) => {
    setHistory(prev => {
      const next = [entry, ...prev].slice(0, HISTORY_LIMIT);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {
        // 存储超限等异常时静默失败，不影响主流程
      }
      return next;
    });
  };

  const removeHistory = (id: number) => {
    setHistory(prev => {
      const next = prev.filter(h => h.id !== id);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch { /* ignore */ }
      return next;
    });
  };

  const openHistory = (entry: HistoryEntry) => {
    setResult(entry.result);
    setUserName(entry.name);
    setError(null);
    window.scrollTo({ top: 0 });
  };

  // 生成期间的计时器：向用户展示已等待时间
  useEffect(() => {
    if (!isLoading) {
      setElapsed(0);
      return;
    }
    const timer = setInterval(() => setElapsed(s => s + 1), 1000);
    return () => clearInterval(timer);
  }, [isLoading]);

  const formatElapsed = (s: number) => `${Math.floor(s / 60)}分${String(s % 60).padStart(2, '0')}秒`;

  // 提交表单：服务端排盘并调用内置模型生成
  const handleFormSubmit = async (input: UserInput) => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await generateLifeAnalysis(input);
      setResult(data);
      setUserName(input.name || '');
      // 写入本地历史记录，重新排盘后可随时回看
      pushHistory({
        id: Date.now(),
        name: input.name || '',
        gender: input.gender,
        birthDate: input.birthDate,
        birthTime: input.birthTime,
        pillars: data.analysis.bazi || [],
        createdAt: new Date().toLocaleString('zh-CN', { hour12: false }),
        result: data,
      });
    } catch (err: any) {
      setError(err.message || '生成失败，请稍后重试');
    } finally {
      setIsLoading(false);
    }
  };

  // 导出为 JSON 文件
  const handleExportJson = () => {
    if (!result) return;

    const exportData = {
      bazi: result.analysis.bazi,
      summary: result.analysis.summary,
      summaryScore: result.analysis.summaryScore,
      personality: result.analysis.personality,
      personalityScore: result.analysis.personalityScore,
      industry: result.analysis.industry,
      industryScore: result.analysis.industryScore,
      fengShui: result.analysis.fengShui,
      fengShuiScore: result.analysis.fengShuiScore,
      wealth: result.analysis.wealth,
      wealthScore: result.analysis.wealthScore,
      marriage: result.analysis.marriage,
      marriageScore: result.analysis.marriageScore,
      health: result.analysis.health,
      healthScore: result.analysis.healthScore,
      family: result.analysis.family,
      familyScore: result.analysis.familyScore,
      chartPoints: result.chartData,
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `命理分析_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // 从 JSON 文件导入
  const handleImportJsonFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const data = JSON.parse(content);

        if (!data.chartPoints || !Array.isArray(data.chartPoints)) {
          throw new Error('无效的数据格式：缺少 chartPoints');
        }

        const importedResult: LifeDestinyResult = {
          chartData: data.chartPoints,
          analysis: {
            bazi: data.bazi || [],
            summary: data.summary || "无摘要",
            summaryScore: data.summaryScore || 5,
            personality: data.personality || "无性格分析",
            personalityScore: data.personalityScore || 5,
            industry: data.industry || "无",
            industryScore: data.industryScore || 5,
            fengShui: data.fengShui || "建议多亲近自然，保持心境平和。",
            fengShuiScore: data.fengShuiScore || 5,
            wealth: data.wealth || "无",
            wealthScore: data.wealthScore || 5,
            marriage: data.marriage || "无",
            marriageScore: data.marriageScore || 5,
            health: data.health || "无",
            healthScore: data.healthScore || 5,
            family: data.family || "无",
            familyScore: data.familyScore || 5,
          },
        };

        setResult(importedResult);
        setError(null);
      } catch (err: any) {
        setError(`文件解析失败：${err.message}`);
      }
    };
    reader.readAsText(file);
    // 重置 input 以便可以再次选择同一文件
    event.target.value = '';
  };

  const handlePrint = () => {
    window.print();
  };

  const handleSaveHtml = () => {
    if (!result) return;

    // 获取当前精确时间 (到秒)
    const now = new Date();
    const timeString = now.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });

    // 1. 获取图表 SVG (Recharts 生成的是 SVG)
    const chartContainer = document.querySelector('.recharts-surface');
    // 如果找不到 chart，给一个提示文本
    const chartSvg = chartContainer ? chartContainer.outerHTML : '<div style="padding:20px;text-align:center;">图表导出失败，请截图保存</div>';

    // 2. 获取命理分析部分的 HTML
    const analysisContainer = document.getElementById('analysis-result-container');
    const analysisHtml = analysisContainer ? analysisContainer.innerHTML : '';

    // 3. 生成流年详批表格 (替代交互式的 Tooltip)
    // 根据分数判断颜色
    const tableRows = result.chartData.map(item => {
      const scoreColor = item.close >= item.open ? 'text-green-600' : 'text-red-600';
      const trendIcon = item.close >= item.open ? '▲' : '▼';
      return `
        <tr class="border-b border-gray-100 hover:bg-gray-50 transition-colors">
          <td class="p-3 border-r border-gray-100 text-center font-mono">${item.age}岁</td>
          <td class="p-3 border-r border-gray-100 text-center font-bold">${item.year} ${item.ganZhi}</td>
          <td class="p-3 border-r border-gray-100 text-center text-sm">${item.daYun || '-'}</td>
          <td class="p-3 border-r border-gray-100 text-center font-bold ${scoreColor}">
            ${item.score} <span class="text-xs">${trendIcon}</span>
          </td>
          <td class="p-3 text-sm text-gray-700 text-justify leading-relaxed">${item.reason}</td>
        </tr>
      `;
    }).join('');

    const detailedTableHtml = `
      <div class="mt-12 bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div class="p-6 border-b border-gray-100 bg-gray-50 flex items-center gap-2">
           <div class="w-1 h-5 bg-indigo-600 rounded-full"></div>
           <h3 class="text-xl font-bold text-gray-800 font-serif-sc">流年详批全表</h3>
           <span class="text-xs text-gray-500 ml-2">(由于离线网页无法交互，特此列出所有年份详情)</span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="bg-gray-100 text-gray-600 text-sm font-bold uppercase tracking-wider">
                <th class="p-3 border-r border-gray-200 text-center w-20">年龄</th>
                <th class="p-3 border-r border-gray-200 text-center w-28">流年</th>
                <th class="p-3 border-r border-gray-200 text-center w-28">大运</th>
                <th class="p-3 border-r border-gray-200 text-center w-20">评分</th>
                <th class="p-3">运势批断与建议</th>
              </tr>
            </thead>
            <tbody>
              ${tableRows}
            </tbody>
          </table>
        </div>
      </div>
    `;

    // 4. 组装完整的 HTML 文件
    const fullHtml = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${userName || '用户'} - 人生K线命理报告</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@400;700&family=Inter:wght@400;600&display=swap');
    body { font-family: 'Inter', sans-serif; background-color: #f4efe6; }
    .font-serif-sc { font-family: 'Noto Serif SC', serif; }
    /* Ensure SVG fits */
    svg { width: 100% !important; height: auto !important; }
  </style>
</head>
<body class="min-h-screen p-4 md:p-12">
  <div class="max-w-6xl mx-auto space-y-10">

    <!-- Header -->
    <div class="text-center border-b border-stone-300 pb-8">
      <h1 class="text-4xl font-bold font-serif-sc text-stone-900 mb-2">${userName ? userName + '的' : ''}人生K线命理报告</h1>
      <p class="text-stone-500 text-sm">生成时间：${timeString}</p>
    </div>

    <!-- Chart Section -->
    <div class="bg-white p-6 rounded-xl shadow-sm border border-stone-200">
      <div class="flex items-center gap-2 mb-6">
        <div class="w-1 h-6 bg-amber-700 rounded-full"></div>
        <h3 class="text-xl font-bold text-stone-800 font-serif-sc">流年大运走势图</h3>
      </div>
      <!-- Injected SVG Container -->
      <div class="w-full overflow-hidden flex justify-center py-4">
        ${chartSvg}
      </div>
      <p class="text-center text-xs text-stone-400 mt-2">注：图表K线颜色根据运势涨跌绘制，数值越高代表运势越强。</p>
    </div>

    <!-- Analysis Cards -->
    <div class="space-y-8">
       ${analysisHtml}
    </div>

    <!-- Detailed Table -->
    ${detailedTableHtml}

    <!-- Footer -->
    <div class="text-center text-stone-400 text-sm py-12 border-t border-stone-300 mt-12">
      <p>&copy; ${now.getFullYear()} 人生K线项目 | 仅供娱乐与文化研究，请勿迷信</p>
    </div>

  </div>
</body>
</html>
    `;

    // 5. 触发下载
    const blob = new Blob([fullHtml], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${userName || 'User'}_Life_Kline_Report_${now.getTime()}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // 计算人生巅峰
  const peakYearItem = useMemo(() => {
    if (!result || !result.chartData.length) return null;
    return result.chartData.reduce((prev, current) => (prev.high > current.high) ? prev : current);
  }, [result]);

  return (
    <div className="min-h-screen bg-[#f4efe6] flex flex-col items-center text-stone-800">
      {/* Header */}
      <header className="w-full bg-[#f4efe6]/85 backdrop-blur border-b border-stone-300/70 py-4 sticky top-0 z-50 no-print">
        <div className="max-w-7xl mx-auto px-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-[#9d2235] text-[#f5efe0] w-10 h-10 rounded-md shadow-md flex items-center justify-center font-serif-sc font-bold text-xl select-none">
              命
            </div>
            <div>
              <h1 className="text-2xl font-serif-sc font-bold text-stone-900 tracking-[0.3em]">人生K线</h1>
              <p className="text-[10px] text-stone-500 uppercase tracking-[0.35em]">Life Destiny K-Line</p>
            </div>
          </div>
          <div className="hidden md:flex items-center gap-2 text-xs text-stone-600 font-medium border border-stone-300 bg-[#fffdf8] px-4 py-1.5 rounded-full shadow-sm">
            <ScrollText className="w-3.5 h-3.5 text-[#9d2235]" />
            子平八字 · AI 推演
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="w-full max-w-7xl mx-auto px-4 py-10 md:py-14 flex flex-col gap-12">

        {/* If no result, show intro and form */}
        {!result && (
          <div className="flex flex-col items-center justify-center gap-10 animate-fade-in">

            {/* Hero */}
            <div className="text-center max-w-3xl flex flex-col items-center pt-4">
              <div className="flex items-center gap-3 mb-6">
                <span className="h-px w-12 md:w-20 bg-gradient-to-r from-transparent to-amber-700/60"></span>
                <span className="text-amber-700 text-xs tracking-[0.5em] font-medium">传 统 命 理 · 现 代 演 绎</span>
                <span className="h-px w-12 md:w-20 bg-gradient-to-l from-transparent to-amber-700/60"></span>
              </div>
              <h2 className="text-5xl md:text-6xl font-serif-sc font-bold text-stone-900 leading-tight mb-4 tracking-wide">
                一图观百年<br />
                <span className="text-[#9d2235]">涨跌见乾坤</span>
              </h2>
              <div className="flex items-center gap-2 my-4">
                <span className="h-px w-16 bg-stone-300"></span>
                <span className="w-1.5 h-1.5 rotate-45 bg-amber-700"></span>
                <span className="h-px w-16 bg-stone-300"></span>
              </div>
              <p className="text-stone-600 text-base md:text-lg leading-relaxed max-w-xl">
                以子平八字为骨，以金融 K 线为形。输入生辰，自动排定四柱大运，
                将一生百年运势绘成涨跌有序的图谱，吉凶起伏，一目了然。
              </p>
            </div>

            {/* 流程说明 */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full max-w-3xl">
              {[
                { icon: Compass, title: '排盘', desc: '输入生辰，自动换算四柱、起运与十年大运' },
                { icon: ScrollText, title: '推演', desc: '内置 AI 命理大师深度批断格局喜忌' },
                { icon: LineChart, title: '成图', desc: '生成百年 K 线与八维命书，可存可印' },
              ].map((s, i) => (
                <div key={i} className="bg-[#fffdf8] border border-stone-200 rounded-xl p-5 text-center shadow-sm hover:shadow-md hover:border-amber-700/40 transition-all">
                  <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-stone-900 text-[#e8c96a] mb-3">
                    <s.icon className="w-5 h-5" />
                  </div>
                  <div className="font-serif-sc font-bold text-stone-900 tracking-widest mb-1">
                    <span className="text-amber-700 mr-1.5">{['壹', '贰', '叁'][i]}</span>{s.title}
                  </div>
                  <p className="text-xs text-stone-500 leading-relaxed">{s.desc}</p>
                </div>
              ))}
            </div>

            {/* 排盘表单 */}
            <BaziForm onSubmit={handleFormSubmit} isLoading={isLoading} />

            {/* 生成进度提示：预计耗时 + 已等待时间 */}
            {isLoading && (
              <div className="w-full max-w-lg bg-stone-900 text-[#f5efe0] rounded-2xl p-6 border border-amber-900/40 text-center animate-fade-in shadow-xl">
                <div className="flex items-center justify-center gap-3 mb-3">
                  <Loader2 className="w-5 h-5 animate-spin text-[#e8c96a]" />
                  <span className="font-serif-sc font-bold tracking-[0.3em]">大师推演中</span>
                </div>
                <p className="text-sm text-stone-300">
                  已等待 <span className="text-[#e8c96a] font-mono font-bold">{formatElapsed(elapsed)}</span>
                  <span className="mx-2 text-stone-600">|</span>
                  预计需要 <span className="text-[#e8c96a] font-bold">1-3 分钟</span>
                </p>
                <p className="text-xs text-stone-500 mt-2">AI 正在逐年撰写百年流年详批，内容较多，请不要关闭页面</p>
              </div>
            )}

            {/* 快速导入 JSON 文件 */}
            <label className="flex items-center gap-3 px-6 py-3 bg-[#fffdf8] border border-dashed border-stone-300 rounded-xl cursor-pointer hover:border-amber-700/60 hover:bg-amber-50/50 transition-all group no-print">
              <FileUp className="w-5 h-5 text-stone-400 group-hover:text-amber-700" />
              <span className="text-sm font-medium text-stone-500 group-hover:text-stone-700">已有命理 JSON 文件？点击直接导入</span>
              <input
                type="file"
                accept=".json"
                onChange={handleImportJsonFile}
                className="hidden"
              />
            </label>

            {/* 历史记录（本地浏览器存储） */}
            {history.length > 0 && (
              <div className="w-full max-w-lg bg-[#fffdf8] rounded-2xl border border-stone-200 shadow-sm p-5 no-print">
                <div className="flex items-center gap-2 mb-3 text-stone-700 text-sm font-bold">
                  <History className="w-4 h-4" />
                  <span className="font-serif-sc tracking-widest">历史排盘记录</span>
                  <span className="text-xs font-normal text-stone-400">（存于本机浏览器）</span>
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto custom-scrollbar">
                  {history.map((h) => (
                    <div
                      key={h.id}
                      className="flex items-center gap-3 p-3 rounded-lg border border-stone-200 hover:border-amber-700/50 hover:bg-amber-50/40 transition-all cursor-pointer group"
                      onClick={() => openHistory(h)}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-stone-800 text-sm">{h.name || '未署名'}</span>
                          <span className="text-xs text-stone-400">{h.gender === 'Male' ? '乾造' : '坤造'}</span>
                        </div>
                        <div className="text-xs text-stone-500 font-serif-sc mt-0.5">
                          {h.pillars.join(' ')} · {h.birthDate}
                        </div>
                        <div className="text-[10px] text-stone-400 mt-0.5">{h.createdAt}</div>
                      </div>
                      <button
                        onClick={(e) => { e.stopPropagation(); removeHistory(h.id); }}
                        className="p-1.5 text-stone-300 hover:text-red-600 shrink-0"
                        title="删除此记录"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {error && (
              <div className="flex items-center gap-2 text-red-700 bg-red-50 px-4 py-3 rounded-lg border border-red-200 max-w-md w-full animate-bounce-short">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <p className="text-sm font-bold">{error}</p>
              </div>
            )}
          </div>
        )}

        {/* Results View */}
        {result && (
          <div className="animate-fade-in space-y-12">

            <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-stone-300 pb-4 gap-3">
              <h2 className="text-xl md:text-2xl font-bold font-serif-sc text-stone-900 tracking-widest">
                {userName ? `${userName}的` : ''}命盘分析报告
              </h2>

              <div className="flex flex-wrap gap-2 md:gap-3 no-print">
                <button
                  onClick={handleExportJson}
                  className="flex items-center gap-1.5 md:gap-2 px-3 md:px-4 py-2 bg-stone-900 text-[#e8c96a] border border-stone-900 rounded-lg hover:bg-black transition-all font-medium text-xs md:text-sm shadow-sm"
                >
                  <FileDown className="w-4 h-4" />
                  导出JSON
                </button>
                <button
                  onClick={handlePrint}
                  className="flex items-center gap-1.5 md:gap-2 px-3 md:px-4 py-2 bg-[#9d2235] text-[#f5efe0] border border-[#9d2235] rounded-lg hover:bg-[#7f1d2c] transition-all font-medium text-xs md:text-sm shadow-sm"
                >
                  <Printer className="w-4 h-4" />
                  保存PDF
                </button>
                <button
                  onClick={handleSaveHtml}
                  className="flex items-center gap-1.5 md:gap-2 px-3 md:px-4 py-2 bg-[#9d2235] text-[#f5efe0] border border-[#9d2235] rounded-lg hover:bg-[#7f1d2c] transition-all font-medium text-xs md:text-sm shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  保存网页
                </button>
                <button
                  onClick={() => setResult(null)}
                  className="flex items-center gap-1.5 md:gap-2 px-3 md:px-4 py-2 bg-[#fffdf8] text-stone-700 border border-stone-300 rounded-lg hover:bg-stone-100 transition-all font-medium text-xs md:text-sm"
                >
                  ← 重新排盘
                </button>
              </div>
            </div>

            {/* The Chart */}
            <section className="space-y-4 break-inside-avoid">
              <div className="flex flex-col gap-1">
                <h3 className="text-xl font-bold text-stone-800 font-serif-sc flex items-center gap-2 tracking-wider">
                  <span className="w-1 h-6 bg-amber-700 rounded-full"></span>
                  流年大运走势图 (100年)
                </h3>
                {peakYearItem && (
                  <p className="text-sm font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded px-2 py-1 inline-flex items-center gap-2 self-start mt-1">
                    <Trophy className="w-3 h-3 text-amber-600" />
                    人生巅峰年份：{peakYearItem.year}年 ({peakYearItem.ganZhi}) - {peakYearItem.age}岁，评分 <span className="text-amber-700 text-lg">{peakYearItem.high}</span>
                  </p>
                )}
              </div>

              <p className="text-sm text-stone-500 mb-2 no-print">
                <span className="text-green-700 font-bold">绿色K线</span> 代表运势上涨（吉），
                <span className="text-red-700 font-bold">红色K线</span> 代表运势下跌（凶）。
                <span className="text-red-600 font-bold">★</span> 标记为全盘最高运势点。
              </p>
              <LifeKLineChart data={result.chartData} />
            </section>

            {/* The Text Report */}
            {/* Added ID for HTML extraction */}
            <section id="analysis-result-container">
              <AnalysisResult analysis={result.analysis} />
            </section>

            {/* 流年详批全表：页面正常展示，打印时同样保留 */}
            <section className="break-inside-avoid">
              <div className="bg-[#fffdf8] rounded-xl border border-stone-200 shadow-sm overflow-hidden">
                <div className="p-6 border-b border-stone-100 bg-stone-50 flex items-center gap-2">
                  <div className="w-1 h-5 bg-amber-700 rounded-full"></div>
                  <h3 className="text-xl font-bold text-stone-800 font-serif-sc tracking-wider">流年详批全表</h3>
                  <span className="text-xs text-stone-400 ml-1">共 {result.chartData.length} 年</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs md:text-sm">
                    <thead>
                      <tr className="bg-stone-100 text-stone-600 font-bold uppercase tracking-wider">
                        <th className="p-1.5 md:p-2.5 border-b border-stone-200 text-center w-12 md:w-16">年龄</th>
                        <th className="p-1.5 md:p-2.5 border-b border-stone-200 text-center w-20 md:w-28">流年</th>
                        <th className="p-1.5 md:p-2.5 border-b border-stone-200 text-center w-16 md:w-24">大运</th>
                        <th className="p-1.5 md:p-2.5 border-b border-stone-200 text-center w-12 md:w-16">评分</th>
                        <th className="p-1.5 md:p-2.5 border-b border-stone-200">运势批断</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.chartData.map((item) => (
                        <tr key={item.age} className="border-b border-stone-100 hover:bg-amber-50/40 transition-colors break-inside-avoid">
                          <td className="p-1.5 md:p-2.5 text-center font-mono text-stone-500">{item.age}</td>
                          <td className="p-1.5 md:p-2.5 text-center font-bold text-stone-800 whitespace-nowrap">{item.year} {item.ganZhi}</td>
                          <td className="p-1.5 md:p-2.5 text-center text-stone-600">{item.daYun || '-'}</td>
                          <td className={`p-1.5 md:p-2.5 text-center font-bold ${item.close >= item.open ? 'text-green-700' : 'text-red-700'}`}>
                            {item.score}
                          </td>
                          <td className="p-1.5 md:p-2.5 text-stone-600 text-justify leading-relaxed min-w-[140px]">
                            {item.reason}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="p-4 border-t border-stone-100 flex justify-center items-center text-xs text-stone-400">
                  <span>生成时间：{new Date().toLocaleString()}</span>
                </div>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="w-full bg-stone-900 text-stone-400 py-8 mt-auto no-print">
        <div className="max-w-7xl mx-auto px-4 text-center text-sm">
          <p className="font-serif-sc tracking-[0.3em] text-stone-500 mb-2">人生K线</p>
          <p>&copy; {new Date().getFullYear()} 仅供娱乐与文化研究，请勿迷信</p>
        </div>
      </footer>
    </div>
  );
};

export default App;

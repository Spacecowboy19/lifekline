import { UserInput, LifeDestinyResult } from "../types";

const POLL_INTERVAL_MS = 3000;
const POLL_TIMEOUT_MS = 6 * 60 * 1000; // 最长等待 6 分钟

/**
 * 调用服务端 /api/analyze：
 * 平台网关约 30s 请求超时，模型生成需 1-3 分钟，
 * 因此服务端采用异步任务模式——提交返回 jobId，此处轮询直至完成。
 * 模型 API Key 由服务端环境变量保管，浏览器不接触任何密钥。
 */
export const generateLifeAnalysis = async (input: UserInput): Promise<LifeDestinyResult> => {
  const response = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  const created = await response.json().catch(() => null);
  if (!response.ok || !created?.jobId) {
    throw new Error(created?.error || `服务器错误 (${response.status})`);
  }

  // 轮询任务结果
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  let data: any = null;
  while (Date.now() < deadline) {
    await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));

    const poll = await fetch(`/api/analyze/result/${created.jobId}`);
    data = await poll.json().catch(() => null);

    if (poll.ok && data?.status === 'pending') continue;
    if (!poll.ok) {
      throw new Error(data?.error || `生成失败 (${poll.status})`);
    }
    break; // status === 'done'
  }

  if (!data || data.status !== 'done' || !Array.isArray(data.chartPoints)) {
    throw new Error(data?.error || '生成超时或结果格式不正确，请稍后重试');
  }

  return {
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
};

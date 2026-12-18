import { UserInput, LifeDestinyResult } from "../types";

/**
 * 调用服务端 /api/analyze：
 * 模型 API Key 由服务端环境变量保管，浏览器不接触任何密钥。
 * 服务端完成排盘、提示词构造、模型调用与结果入库。
 */
export const generateLifeAnalysis = async (input: UserInput): Promise<LifeDestinyResult> => {
  const response = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.error || `服务器错误 (${response.status})`);
  }

  if (!data || !Array.isArray(data.chartPoints)) {
    throw new Error('服务器返回的数据格式不正确（缺失 chartPoints）');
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

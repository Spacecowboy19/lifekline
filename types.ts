
export enum Gender {
  MALE = 'Male',
  FEMALE = 'Female',
}

export interface PastEvent {
  year: string;             // 发生年份
  fortune: '吉' | '凶';     // 吉凶
  text?: string;            // 事件描述（可选）
}

export interface GpsInfo {
  lat: number;      // 纬度
  lng: number;      // 经度
  accuracy: number; // 精度半径（米）
}

export interface UserInput {
  name: string;      // 姓名（必填）
  gender: Gender;
  birthDate: string;   // 出生日期（阳历）YYYY-MM-DD
  birthTime: string;   // 出生时间 HH:MM（不详时按午时 12:00 计）
  birthPlace?: string; // 所在地（用于真太阳时参考）
  gps?: GpsInfo | null; // GPS 定位坐标（可选，由定位按钮写入）
  pastEvents?: PastEvent[]; // 过往大事（可选，用作预测校准锚点）
}

export interface KLinePoint {
  age: number;
  year: number;
  ganZhi: string; // 当年的流年干支 (如：甲辰)
  daYun?: string; // 当前所在的大运（如：甲子大运），用于图表标记
  open: number;
  close: number;
  high: number;
  low: number;
  score: number;
  reason: string; // 流年详批
}

export interface AnalysisData {
  bazi: string[]; // [Year, Month, Day, Hour] pillars
  summary: string;
  summaryScore: number; // 0-10

  personality: string;      // 性格分析
  personalityScore: number; // 0-10

  industry: string;
  industryScore: number; // 0-10

  fengShui: string;       // 发展风水
  fengShuiScore: number;  // 0-10

  wealth: string;
  wealthScore: number; // 0-10

  marriage: string;
  marriageScore: number; // 0-10

  health: string;
  healthScore: number; // 0-10

  family: string;
  familyScore: number; // 0-10
}

export interface LifeDestinyResult {
  chartData: KLinePoint[];
  analysis: AnalysisData;
}

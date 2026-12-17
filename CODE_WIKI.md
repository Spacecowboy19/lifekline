# 人生 K 线 (Life Destiny K-Line) — Code Wiki

> 本文档为项目的结构化代码百科，涵盖整体架构、模块职责、关键类与函数、依赖关系与运行方式。

---

## 目录

1. [项目概述](#1-项目概述)
2. [技术栈与依赖](#2-技术栈与依赖)
3. [整体架构](#3-整体架构)
4. [目录结构](#4-目录结构)
5. [模块职责详解](#5-模块职责详解)
   - [5.1 入口层](#51-入口层)
   - [5.2 根组件 App](#52-根组件-app)
   - [5.3 组件层 components/](#53-组件层-components)
   - [5.4 服务层 services/](#54-服务层-services)
   - [5.5 类型与常量](#55-类型与常量)
   - [5.6 数据文件](#56-数据文件)
6. [核心数据模型](#6-核心数据模型)
7. [关键函数说明](#7-关键函数说明)
8. [核心业务流程](#8-核心业务流程)
9. [依赖关系图](#9-依赖关系图)
10. [构建与运行](#10-构建与运行)
11. [部署方式](#11-部署方式)
12. [注意事项与已知特点](#12-注意事项与已知特点)

---

## 1. 项目概述

**人生 K 线** 是一个纯前端单页应用（SPA），将传统八字命理与金融 K 线图可视化结合：用户提供自己的八字四柱与大运信息，应用借助 AI 大模型（GPT/Claude/Gemini 等任意兼容 OpenAI Chat Completions 协议的接口）生成 1–100 岁的人生运势数据，并以股票 K 线图的形式渲染「吉运（涨，绿色）/ 凶运（跌，红色）」，同时输出性格、事业、财富、婚姻、健康、六亲、发展风水、币圈交易等多维度带评分的分析报告。

**核心特点：**

- 无后端：纯静态前端，可部署至 Vercel 等静态托管平台。
- 两种数据获取模式：
  - **手动复制模式（免 API）**：生成提示词 → 用户自行粘贴到任意 AI → 将返回的 JSON 粘贴回应用。
  - **API 直连模式**：填写 OpenAI 兼容接口的 Base URL / Key / 模型名，前端直接请求模型。
- 支持 JSON 文件导入/导出、保存 PDF（打印）、导出离线 HTML 报告。

---

## 2. 技术栈与依赖

| 类别 | 技术 | 版本 | 用途 |
|------|------|------|------|
| 框架 | React | ^19.0.0 | UI 框架（函数组件 + Hooks） |
| 构建 | Vite | ^5.2.0 | 开发服务器与打包 |
| 语言 | TypeScript | ^5.2.2 | 类型系统（strict 模式） |
| 样式 | TailwindCSS | ^3.4.3（运行时亦通过 CDN 加载） | 原子化 CSS |
| 图表 | Recharts | ^2.12.7 | K 线图渲染（ComposedChart + 自定义蜡烛 Shape） |
| 图标 | lucide-react | ^0.561.0 | UI 图标 |
| 部署 | Vercel | — | 静态托管（vercel.json 配置） |

> 注意：`index.html` 中保留了一个通过 esm.sh CDN 加载依赖的 importmap（含 `@google/genai`），但正式构建由 Vite 处理本地依赖，importmap 主要在无构建直接打开页面时兜底。

---

## 3. 整体架构

应用为**单层前端架构**，无路由、无全局状态库，状态集中在根组件 `App` 中，通过 props 向下传递、回调向上传递。

```
┌────────────────────────────────────────────────────────────┐
│                        用户层                               │
│  ① 填表单(ImportDataMode/BaziForm)  ② 粘贴JSON  ③ 导入文件 │
└───────────────────────────┬────────────────────────────────┘
                            ▼
┌────────────────────────────────────────────────────────────┐
│                    App.tsx（状态中心）                       │
│  state: result (LifeDestinyResult | null) / error / name    │
│  能力: 导入 / 导出JSON / 打印PDF / 导出HTML / 重新排盘        │
└──────┬──────────────────────────────┬──────────────────────┘
       ▼                              ▼
┌──────────────────┐        ┌──────────────────────────────┐
│ LifeKLineChart   │        │ AnalysisResult               │
│ (Recharts K线图)  │        │ (多维度带评分报告卡片)          │
└──────────────────┘        └──────────────────────────────┘
                            ▲
┌────────────────────────────────────────────────────────────┐
│ 数据获取（二选一）                                          │
│  A. ImportDataMode: 生成提示词 → 用户外部调用AI → 粘贴JSON   │
│  B. geminiService.generateLifeAnalysis: 直接 fetch          │
│     OpenAI 兼容 /chat/completions 接口（或 'demo' 本地模式） │
└────────────────────────────────────────────────────────────┘
```

**设计要点：**

- **AI 输出即数据契约**：应用不自己算命，所有命理逻辑通过 `constants.ts` 中的系统提示词（`BAZI_SYSTEM_INSTRUCTION`）约束 AI 输出固定 JSON Schema（`chartPoints` + 各维度分析），前端只负责解析、校验与渲染。
- **单一数据源**：`LifeDestinyResult` 是唯一的结果类型，所有展示组件都是它的纯渲染函数。
- **JSON 提取容错**：多处（geminiService / ImportDataMode / App 文件导入）实现了同一套「从 markdown 代码块或任意文本中提取 JSON」的容错解析逻辑。

---

## 4. 目录结构

```
/workspace
├── index.html              # HTML 入口（CDN Tailwind、字体、打印样式、importmap）
├── index.tsx               # React 挂载入口
├── App.tsx                 # 根组件：状态管理、导入导出、结果页编排
├── types.ts                # 核心 TypeScript 类型定义
├── constants.ts            # AI 系统提示词 + API 状态开关
├── vite.config.ts          # Vite 配置（env 注入 API_KEY）
├── tsconfig.json           # TS 配置（strict、ES2020、react-jsx）
├── vercel.json             # Vercel 部署配置
├── package.json
├── mock-data.json          # 演示模式（apiKey='demo'）用的预生成数据
├── test.json               # 测试用示例数据
├── assets/
│   ├── 1.png               # README 预览图
│   └── 2.png
├── components/
│   ├── BaziForm.tsx        # 八字+API 配置表单（API 直连模式入口）
│   ├── ImportDataMode.tsx  # 三步向导：填八字→复制提示词→粘贴JSON
│   ├── LifeKLineChart.tsx  # K 线图（自定义蜡烛形状、大运参考线、峰值标记）
│   └── AnalysisResult.tsx  # 分析报告（八字柱、总评、8 张维度卡片、评分条）
└── services/
    └── geminiService.ts    # AI 请求服务：构造提示词、调用接口、解析结果
```

---

## 5. 模块职责详解

### 5.1 入口层

**[index.tsx](file:///workspace/index.tsx)** — 应用挂载点。获取 `#root` 元素，用 `ReactDOM.createRoot` 在 `StrictMode` 下渲染 `<App />`。根元素缺失时直接抛错。

**[index.html](file:///workspace/index.html)** — HTML 模板，职责包括：

- 通过 CDN 加载 Tailwind（`cdn.tailwindcss.com`）与 Google Fonts（Noto Serif SC / Inter）。
- 内联全局样式：自定义滚动条、`.font-serif-sc` 字体类。
- 内联 **打印样式**（`@media print`）：隐藏 `.no-print` 元素、强制打印颜色（`print-color-adjust: exact`）、卡片防跨页（`break-inside-avoid`），支撑「保存 PDF」功能。

### 5.2 根组件 App

**[App.tsx](file:///workspace/App.tsx)** — 应用状态中心与页面编排者。

**State：**

| 状态 | 类型 | 说明 |
|------|------|------|
| `result` | `LifeDestinyResult \| null` | 命理分析结果；`null` 时显示录入页，非空时显示报告页 |
| `error` | `string \| null` | 解析/请求错误信息 |
| `userName` | `string` | 用户姓名（用于报告标题与导出文件名） |

**关键函数：**

- `handleDataImport(data)` — 接收子组件导入的结果并切换视图。
- `handleExportJson()` — 将当前结果序列化为标准 Schema 的 JSON 文件下载（`命理分析_YYYY-MM-DD.json`）。
- `handleImportJsonFile(event)` — 读取本地 JSON 文件，校验 `chartPoints`，用默认值补全所有分析字段后写入 state。
- `handlePrint()` — 调用 `window.print()`，配合打印样式输出 PDF。
- `handleSaveHtml()` — 抓取 Recharts 生成的 SVG（`.recharts-surface`）与 `#analysis-result-container` 的 innerHTML，再动态生成「流年详批全表」，拼装为自包含的离线 HTML（引用 CDN Tailwind）并触发下载。
- `peakYearItem`（`useMemo`）— 从 `chartData` 中找出 `high` 最大的年份，作为「人生巅峰年份」展示。

**视图逻辑（条件渲染）：**

- `!result`：宣传语 + 使用说明 + JSON 文件导入入口 + `<ImportDataMode>` + 错误提示。
- `result`：操作按钮组（导出JSON/保存PDF/保存网页/重新排盘）+ 巅峰年份标记 + `<LifeKLineChart>` + `<AnalysisResult>`（id=`analysis-result-container`）+ 仅打印可见的流年详批全表。

> 注意：`App.tsx` 中导入了 `BaziForm` 类型所需的 `UserInput` 链路并未直接使用 `BaziForm`；`BaziForm` 为独立的 API 直连表单组件（当前页面以 `ImportDataMode` 为主流程，`BaziForm` + `geminiService` 构成备用/可选的直连模式）。

### 5.3 组件层 components/

#### 5.3.1 [ImportDataMode.tsx](file:///workspace/components/ImportDataMode.tsx) — 三步导入向导（主流程）

免 API 模式的核心组件，内部用 `step: 1|2|3` 管理向导步骤：

- **Step 1 输入八字**：姓名、性别、出生年份、四柱干支、起运年龄、第一步大运。`isStep1Valid` 控制能否进入下一步。
- **Step 2 复制提示词**：`generateUserPrompt()` 根据表单动态生成用户提示词（含大运方向计算、六十甲子序列生成指令）；`copyFullPrompt()` 拼接 `BAZI_SYSTEM_INSTRUCTION` + 用户提示词写入剪贴板。
- **Step 3 导入 JSON**：`handleImport()` 容错提取 JSON（去 markdown 代码块/截取首尾大括号），校验 `chartPoints`（存在且 ≥10 条），用默认值补全字段后回调 `onDataImport`。

关键内部函数：

- `getDaYunDirection()` — 根据年柱天干阴阳 + 性别判断大运顺逆：阳男/阴女顺行，阴男/阳女逆行。

#### 5.3.2 [BaziForm.tsx](file:///workspace/components/BaziForm.tsx) — API 直连表单

收集 `UserInput`（八字 + API 配置：模型名、Base URL、Key），提交前校验 API 三项必填。`daYunDirectionInfo`（`useMemo`）实时显示大运排序方向（顺行/逆行）作为排盘反馈。默认值：`modelName='gemini-3-pro-preview'`、`apiBaseUrl='https://max.openai365.top/v1'`。

#### 5.3.3 [LifeKLineChart.tsx](file:///workspace/components/LifeKLineChart.tsx) — K 线图

基于 Recharts `ComposedChart` 的自定义蜡烛图：

- **`CandleShape`**（自定义 Bar shape）：绘制单根蜡烛——影线（high/low 经 yAxis.scale 换算）+ 实体（open/close 区间，最小高度 2px 保证十字星可见）。`close >= open` 为绿色（吉），否则红色（凶）。
- **`CustomTooltip`**：悬停卡片，展示年份/干支/年龄、大运、吉凶标记、开收高低四值、流年详批 `reason`。
- **`PeakLabel`**（自定义 LabelList content）：只在全局最高分（`maxHigh`）的蜡烛上方绘制红色五角星与分数。
- 数据加工：`transformedData` 为每个点添加 `bodyRange: [min(open,close), max(open,close)]` 供 Bar 使用；`daYunChanges` 找出大运切换的年份，绘制虚线 `ReferenceLine` 并在顶部标注大运干支。
- X 轴为年龄（每 10 岁一个刻度），Y 轴为运势分（domain `[0, 'auto']`）。

#### 5.3.4 [AnalysisResult.tsx](file:///workspace/components/AnalysisResult.tsx) — 分析报告

- **`ScoreBar`**：0–10 分评分条，自动把 >10 的分数归一化（兼容百分制输出）；按分数段着色（红/橙/黄/靛/绿）。
- **`Card`**：通用维度卡片。内置内容清洗逻辑——支持 React 元素直出；字符串去除 `**` markdown 粗体；数组/对象兜底 stringify。支持 `extraBadges`（币圈卡片的「暴富流年」「推荐流派」标签）。
- 主体结构：四柱展示条（黑底金字）→ 命理总评（渐变卡片）→ 3 列网格卡片：币圈交易运势、性格、事业、发展风水、财富、婚姻、健康、六亲 + 静态「评分讲解」卡（0-2 极差 … 9-10 极好）。

### 5.4 服务层 services/

#### [geminiService.ts](file:///workspace/services/geminiService.ts) — AI 请求服务

导出唯一公开函数 `generateLifeAnalysis(input: UserInput): Promise<LifeDestinyResult>`：

1. **清洗配置**：trim API Key / Base URL（去除尾部 `/`），模型名缺省为 `gemini-3-pro-preview`。
2. **演示模式短路**：`apiKey === 'demo'` 时 fetch 本地 `/mock-data.json` 直接返回。
3. **参数校验**：空 Key/Base URL 报错；Key 含非 ASCII 字符（中文/emoji）提前报友好错误。
4. **大运方向计算**：内部 `getStemPolarity()` 判断年干阴阳 → 阳男/阴女顺行，否则逆行，生成顺排/逆排示例写入提示词。
5. **构造 userPrompt**：明确给出大运序列生成算法（童限 → 每 10 年一步 → 100 岁）、`daYun`/`ganZhi` 字段警告。
6. **发起请求**：POST `${baseUrl}/chat/completions`（OpenAI 兼容协议），system 为 `BAZI_SYSTEM_INSTRUCTION`，`temperature: 0.7`、`max_tokens: 30000`。
7. **解析响应**：从 `choices[0].message.content` 中提取 JSON（代码块或首尾大括号），校验 `chartPoints`，默认值补全所有分析字段后返回。

### 5.5 类型与常量

#### [types.ts](file:///workspace/types.ts)

| 类型 | 说明 |
|------|------|
| `Gender` (enum) | `Male` / `Female` |
| `UserInput` | 表单输入：姓名、性别、出生年、四柱、起运年龄、首步大运 + API 三要素（modelName/apiBaseUrl/apiKey） |
| `KLinePoint` | 单年数据：age、year、ganZhi（流年）、daYun（大运）、open/close/high/low/score、reason（流年详批） |
| `AnalysisData` | 报告数据：bazi 四柱数组 + 9 个维度（summary/personality/industry/fengShui/wealth/marriage/health/family/crypto）各自文本+评分，及 cryptoYear（暴富流年）、cryptoStyle（推荐流派） |
| `LifeDestinyResult` | 顶层结果：`{ chartData: KLinePoint[], analysis: AnalysisData }` |

#### [constants.ts](file:///workspace/constants.ts)

- `BAZI_SYSTEM_INSTRUCTION`：核心系统提示词。约束 AI 扮演八字命理大师，定义输出 JSON Schema（含 `chartPoints` 共 100 条）、评分 0-10、reason 限 20-30 字、K 线必须有波动（禁止平滑直线）、大运顺逆规则、币圈流派映射（偏财旺→链上Alpha / 七杀旺→高倍合约 / 正财旺→现货定投）。
- `API_STATUS: number`：服务状态开关（1 正常 / 0 维护）。

### 5.6 数据文件

- **[mock-data.json](file:///workspace/mock-data.json)** — 演示模式的预生成完整结果（bazi、各维度分析、100 条 chartPoints），通过 `apiKey='demo'` 触发。
- **[test.json](file:///workspace/test.json)** — 同结构的测试样本数据，可用于验证 JSON 文件导入流程。

两者结构即应用的标准数据契约：顶层为分析字段平铺 + `chartPoints` 数组（注意与运行时类型 `LifeDestinyResult` 的 `chartData` 命名不同，转换在各解析处完成）。

---

## 6. 核心数据模型

```
LifeDestinyResult
├── chartData: KLinePoint[100]        # 1-100 岁，每年一根 K 线
│   ├── age: number                   # 虚岁 1-100
│   ├── year: number                  # 公历年份
│   ├── ganZhi: string                # 流年干支（每年一变）
│   ├── daYun?: string                # 大运干支（10 年一变，起运前为"童限"）
│   ├── open / close / high / low: number   # 运势开收高低（决定红绿）
│   ├── score: number                 # 当年运势分
│   └── reason: string                # 流年详批（20-30 字）
└── analysis: AnalysisData
    ├── bazi: string[4]               # [年柱, 月柱, 日柱, 时柱]
    ├── summary / personality / industry / fengShui / wealth
    │   / marriage / health / family / crypto   # 9 个维度，各配 *Score (0-10)
    ├── cryptoYear: string            # 暴富流年
    └── cryptoStyle: string           # 链上Alpha / 高倍合约 / 现货定投
```

**吉凶判定规则（贯穿图表与表格）**：`close >= open` → 涨 → 绿色「吉」；否则红色「凶」。

---

## 7. 关键函数说明

| 函数 | 位置 | 职责 |
|------|------|------|
| `generateLifeAnalysis` | services/geminiService.ts:17 | 主服务：校验输入 → 构造提示词 → 调用 OpenAI 兼容接口 → 解析为 `LifeDestinyResult` |
| `getStemPolarity` | services/geminiService.ts:6 | 判断天干阴阳（甲丙戊庚壬为阳，乙丁己辛癸为阴） |
| `handleDataImport` | App.tsx:15 | 接收导入结果，切换至报告视图 |
| `handleExportJson` | App.tsx:22 | 导出标准 Schema JSON 文件 |
| `handleImportJsonFile` | App.tsx:62 | 从本地文件导入 JSON（校验 + 默认值补全） |
| `handleSaveHtml` | App.tsx:118 | 抓取图表 SVG + 分析 HTML + 生成详批表，导出离线报告网页 |
| `peakYearItem` (useMemo) | App.tsx:256 | 计算全局 `high` 最大的「人生巅峰年份」 |
| `getDaYunDirection` | components/ImportDataMode.tsx:29 | 阳男/阴女顺行、阴男/阳女逆行 |
| `generateUserPrompt` | components/ImportDataMode.tsx:44 | 动态生成含大运算法指令的用户提示词 |
| `copyFullPrompt` | components/ImportDataMode.tsx:103 | 系统提示词+用户提示词写入剪贴板 |
| `handleImport` | components/ImportDataMode.tsx:116 | 容错解析粘贴的 JSON 并回调导入 |
| `CandleShape` | components/LifeKLineChart.tsx:73 | 自定义蜡烛图形（影线+实体，最小实体高 2px） |
| `CustomTooltip` | components/LifeKLineChart.tsx:21 | 悬停详情卡（四价+大运+详批） |
| `PeakLabel` | components/LifeKLineChart.tsx:118 | 全局最高点红星标记 |
| `ScoreBar` | components/AnalysisResult.tsx:10 | 评分条（百分制自动归一 + 分段着色） |
| `Card` | components/AnalysisResult.tsx:38 | 维度卡片（内容清洗：去 `**`、对象兜底 stringify） |

---

## 8. 核心业务流程

### 8.1 免 API 模式（主流程，ImportDataMode）

```
用户填八字 ──► 生成提示词(系统+用户) ──► 复制到剪贴板
    ──► 用户粘贴到 ChatGPT/Claude/Gemini ──► AI 返回 JSON
    ──► 粘贴回 Step3 ──► 容错解析+校验+补默认值
    ──► onDataImport ──► App.result ──► K线图+分析报告
```

### 8.2 API 直连模式（BaziForm + geminiService）

```
BaziForm 提交 UserInput ──► generateLifeAnalysis
    ──► (apiKey='demo') ? 返回 mock-data.json
    ──► 否则 POST {baseUrl}/chat/completions
         ├─ system: BAZI_SYSTEM_INSTRUCTION
         └─ user: 动态生成的大运算法提示词
    ──► 提取 JSON → 校验 chartPoints → 返回结果
```

### 8.3 导出链路

- **导出 JSON**：`LifeDestinyResult` → 平铺 Schema → Blob 下载。
- **保存 PDF**：`window.print()` + `@media print` 样式（隐藏交互元素，显示打印专用的流年详批全表）。
- **保存网页**：抓取 Recharts SVG + 分析区 innerHTML + 生成静态详批表 → 自包含 HTML 下载。

---

## 9. 依赖关系图

```
index.tsx
  └── App.tsx
        ├── components/LifeKLineChart.tsx ──► recharts, types.ts (KLinePoint)
        ├── components/AnalysisResult.tsx ──► lucide-react, types.ts (AnalysisData)
        ├── components/ImportDataMode.tsx ──► constants.ts (BAZI_SYSTEM_INSTRUCTION),
        │                                     types.ts (LifeDestinyResult)
        ├── types.ts (LifeDestinyResult)
        └── lucide-react

components/BaziForm.tsx ──► types.ts (UserInput, Gender), lucide-react
services/geminiService.ts ──► types.ts, constants.ts, mock-data.json(fetch)
vite.config.ts ──► env: API_KEY / VITE_API_KEY → process.env.API_KEY (define 注入)
```

- 外部运行时依赖：`react`、`react-dom`、`recharts`、`lucide-react`。
- 外部服务依赖：任意 OpenAI Chat Completions 兼容接口（直连模式）或用户自备 AI（复制模式）。

---

## 10. 构建与运行

```bash
# 安装依赖
npm install

# 开发服务器（Vite，默认 http://localhost:5173）
npm run dev

# 生产构建（输出 dist/）
npm run build

# 本地预览构建产物
npm run preview
```

**环境变量（可选，直连模式用）**：`vite.config.ts` 读取 `API_KEY` 或 `VITE_API_KEY` 并通过 `define` 注入为 `process.env.API_KEY`；不过当前版本主要由用户在表单中直接输入 API Key，或输入 `demo` 使用本地演示数据（`mock-data.json`）。

**快速体验**：在首页选择「直接导入 JSON 文件」，加载仓库根目录的 [test.json](file:///workspace/test.json) 即可立即看到完整效果。

---

## 11. 部署方式

- **Vercel（推荐）**：[vercel.json](file:///workspace/vercel.json) 已配置 `framework: vite`、`buildCommand: npm run build`、`outputDirectory: dist`，导入仓库即可一键部署。
- **任意静态托管**：`npm run build` 后将 `dist/` 上传即可。`vite.config.ts` 中 `base: './'` 保证相对路径资源加载，可部署到子路径。

---

## 12. 注意事项与已知特点

1. **AI 输出的不确定性**：命理数据完全由大模型生成，前端通过「代码块提取 + 首尾大括号截取 + 字段默认值补全」三层容错保证健壮性；`AnalysisResult` 的 `ScoreBar` 还会把 >10 的分数按百分制归一。
2. **两套数据命名**：AI/文件数据使用 `chartPoints`，运行时类型使用 `chartData`，所有解析入口（geminiService / ImportDataMode / App 文件导入）各自完成转换，修改 Schema 时需同步多处。
3. **大运方向逻辑重复**：阴阳干判定与顺逆规则在 `geminiService.ts`、`BaziForm.tsx`、`ImportDataMode.tsx` 三处重复实现，属于有意的轻量复制（无共享工具层）。
4. **打印依赖 DOM 抓取**：「保存网页」功能直接抓取 `.recharts-surface` SVG 与 `#analysis-result-container`，若图表库升级导致 class 名变化需同步调整。
5. **免责声明**：项目仅供娱乐与文化研究，页脚与导出报告均包含提示。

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

**人生 K 线** 是一个纯前端单页应用（SPA），将传统八字命理与金融 K 线图可视化结合：用户只需输入出生年月日时（可选出生地），应用先由内置历法库自动排定四柱、起运年龄与十年大运，再借助 AI 大模型（任意兼容 OpenAI Chat Completions 协议的接口）生成 1–100 岁的人生运势数据，以股票 K 线图的形式渲染「吉运（涨，绿色）/ 凶运（跌，红色）」，同时输出性格、事业、财富、婚姻、健康、六亲、发展风水等多维度带评分的分析报告。

**核心特点：**

- 无后端：纯静态前端，可部署至 Vercel 等静态托管平台。
- **自动排盘**：基于 `lunar-javascript` 精确处理节气换算四柱、起运虚岁与大运顺逆序列，用户无需任何命理知识。
- **内置模型直连**：表单中配置 OpenAI 兼容接口（Base URL / Key / 模型名），提交后前端直接请求模型生成结果；`apiKey` 填 `demo` 可进入本地演示模式。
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
| 历法 | lunar-javascript | ^1.x | 四柱、节气、起运、大运精确排盘 |
| 部署 | Vercel | — | 静态托管（vercel.json 配置） |

> 注意：`index.html` 中保留了一个通过 esm.sh CDN 加载依赖的 importmap（含 `@google/genai`），但正式构建由 Vite 处理本地依赖，importmap 主要在无构建直接打开页面时兜底。

---

## 3. 整体架构

应用为**单层前端架构**，无路由、无全局状态库，状态集中在根组件 `App` 中，通过 props 向下传递、回调向上传递。

```
┌────────────────────────────────────────────────────────────┐
│                        用户层                               │
│      ① 填表单(BaziForm) 提交           ② 导入 JSON 文件      │
└───────────────────────────┬────────────────────────────────┘
                            ▼
┌────────────────────────────────────────────────────────────┐
│                    App.tsx（状态中心）                       │
│  state: result / isLoading / error / userName               │
│  能力: 提交生成 / 导入 / 导出JSON / 打印PDF / 导出HTML        │
└──────┬──────────────────────────────┬──────────────────────┘
       ▼                              ▼
┌──────────────────┐        ┌──────────────────────────────┐
│ LifeKLineChart   │        │ AnalysisResult               │
│ (Recharts K线图)  │        │ (多维度带评分报告卡片)          │
└──────────────────┘        └──────────────────────────────┘
                            ▲
┌────────────────────────────────────────────────────────────┐
│ 数据获取：geminiService.generateLifeAnalysis                │
│  直接 fetch OpenAI 兼容 /chat/completions 接口               │
│  （apiKey='demo' 时返回本地 mock-data.json）                 │
└────────────────────────────────────────────────────────────┘
```

**设计要点：**

- **AI 输出即数据契约**：应用不自己算命，所有命理逻辑通过 `constants.ts` 中的系统提示词（`BAZI_SYSTEM_INSTRUCTION`）约束 AI 输出固定 JSON Schema（`chartPoints` + 各维度分析），前端只负责解析、校验与渲染。
- **单一数据源**：`LifeDestinyResult` 是唯一的结果类型，所有展示组件都是它的纯渲染函数。
- **JSON 提取容错**：geminiService 与 App 文件导入均实现了「从 markdown 代码块或任意文本中提取 JSON」的容错解析逻辑。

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
│   ├── BaziForm.tsx        # 生辰输入表单 + 实时命盘预览（主流程入口）
│   ├── LifeKLineChart.tsx  # K 线图（自定义蜡烛形状、大运参考线、峰值标记）
│   └── AnalysisResult.tsx  # 分析报告（八字柱、总评、8 张维度卡片、评分条）
├── services/
│   └── geminiService.ts    # AI 请求服务：排盘 → 构造提示词 → 调用接口 → 解析
└── utils/
    └── bazi.ts             # 排盘计算：四柱、生肖、起运、大运序列、时辰换算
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
| `isLoading` | `boolean` | 模型请求进行中（驱动表单加载态） |
| `error` | `string \| null` | 解析/请求错误信息 |
| `userName` | `string` | 用户姓名（用于报告标题与导出文件名） |

**关键函数：**

- `handleFormSubmit(input)` — 主流程：调用 `generateLifeAnalysis` 直连模型生成结果，管理 `isLoading` / `error` / `userName`。
- `handleExportJson()` — 将当前结果序列化为标准 Schema 的 JSON 文件下载（`命理分析_YYYY-MM-DD.json`）。
- `handleImportJsonFile(event)` — 读取本地 JSON 文件，校验 `chartPoints`，用默认值补全所有分析字段后写入 state。
- `handlePrint()` — 调用 `window.print()`，配合打印样式输出 PDF。
- `handleSaveHtml()` — 抓取 Recharts 生成的 SVG（`.recharts-surface`）与 `#analysis-result-container` 的 innerHTML，再动态生成「流年详批全表」，拼装为自包含的离线 HTML（引用 CDN Tailwind）并触发下载。
- `peakYearItem`（`useMemo`）— 从 `chartData` 中找出 `high` 最大的年份，作为「人生巅峰年份」展示。

**视图逻辑（条件渲染）：**

- `!result`：宣传语 + 使用说明 + JSON 文件导入入口 + `<BaziForm>`（直连表单）+ 错误提示。
- `result`：操作按钮组（导出JSON/保存PDF/保存网页/重新排盘）+ 巅峰年份标记 + `<LifeKLineChart>` + `<AnalysisResult>`（id=`analysis-result-container`）+ 仅打印可见的流年详批全表。

### 5.3 组件层 components/

#### 5.3.1 [BaziForm.tsx](file:///workspace/components/BaziForm.tsx) — 生辰输入表单（主流程）

收集 `UserInput`（姓名、性别、出生日期（阳历 date input）、出生时间（time input，可勾选「时辰不详」按午时计）、出生地（可选，真太阳时参考）+ 模型接口配置：模型名、Base URL、Key），提交前校验日期与接口必填项。

- **实时命盘预览**（`preview`，`useMemo`）：日期时间填完整即调用 `computeBazi` 自动排盘，展示四柱、农历日期、生肖、起运虚岁、首步大运与排向（顺/逆行），让用户在提交前确认命盘。
- **时辰换算**（`hourBranch`，`useMemo`）：所选时间实时显示对应时辰（如 08:30 → 辰时）。
- 默认值：`modelName='gemini-3-pro-preview'`、`apiBaseUrl='https://max.openai365.top/v1'`；`apiKey` 填 `demo` 可走本地演示模式。加载态显示「大师推演中」。

#### 5.3.2 [LifeKLineChart.tsx](file:///workspace/components/LifeKLineChart.tsx) — K 线图

基于 Recharts `ComposedChart` 的自定义蜡烛图：

- **`CandleShape`**（自定义 Bar shape）：绘制单根蜡烛——影线（high/low 经 yAxis.scale 换算）+ 实体（open/close 区间，最小高度 2px 保证十字星可见）。`close >= open` 为绿色（吉），否则红色（凶）。
- **`CustomTooltip`**：悬停卡片，展示年份/干支/年龄、大运、吉凶标记、开收高低四值、流年详批 `reason`。
- **`PeakLabel`**（自定义 LabelList content）：只在全局最高分（`maxHigh`）的蜡烛上方绘制红色五角星与分数。
- 数据加工：`transformedData` 为每个点添加 `bodyRange: [min(open,close), max(open,close)]` 供 Bar 使用；`daYunChanges` 找出大运切换的年份，绘制虚线 `ReferenceLine` 并在顶部标注大运干支。
- X 轴为年龄（每 10 岁一个刻度），Y 轴为运势分（domain `[0, 'auto']`）。

#### 5.3.3 [AnalysisResult.tsx](file:///workspace/components/AnalysisResult.tsx) — 分析报告

- **`ScoreBar`**：0–10 分评分条，自动把 >10 的分数归一化（兼容百分制输出）；按分数段着色（红/橙/黄/靛/绿）。
- **`Card`**：通用维度卡片。内置内容清洗逻辑——支持 React 元素直出；字符串去除 `**` markdown 粗体；数组/对象兜底 stringify。
- 主体结构：四柱展示条（黑底金字）→ 命理总评（渐变卡片）→ 3 列网格卡片：性格、事业、发展风水、财富、婚姻、健康、六亲 + 静态「评分讲解」卡（0-2 极差 … 9-10 极好）。

### 5.4 服务层 services/

#### [geminiService.ts](file:///workspace/services/geminiService.ts) — AI 请求服务

导出唯一公开函数 `generateLifeAnalysis(input: UserInput): Promise<LifeDestinyResult>`：

1. **清洗配置**：trim API Key / Base URL（去除尾部 `/`），模型名缺省为 `gemini-3-pro-preview`。
2. **自动排盘**：调用 `computeBazi(input.birthDate, input.birthTime, input.gender)` 得到四柱、生肖、农历、起运虚岁与完整大运序列。
3. **演示模式短路**：`apiKey === 'demo'` 时 fetch 本地 `/mock-data.json` 直接返回（bazi 字段使用实际排定的四柱）。
4. **参数校验**：空 Key/Base URL 报错；Key 含非 ASCII 字符（中文/emoji）提前报友好错误。
5. **构造 userPrompt**：把排定的四柱与**完整大运序列表**（童限 + 每步大运的虚岁区间与年份区间）直接写入提示词，模型只需填充 `chartPoints`，不再自行推算序列，杜绝大运排错。
6. **发起请求**：POST `${baseUrl}/chat/completions`（OpenAI 兼容协议），system 为 `BAZI_SYSTEM_INSTRUCTION`，`temperature: 0.7`、`max_tokens: 30000`。
7. **解析响应**：从 `choices[0].message.content` 中提取 JSON（代码块或首尾大括号），校验 `chartPoints`，默认值补全所有分析字段后返回（bazi 缺省时回退到实际排定的四柱）。

### 5.5 排盘计算 utils/

#### [bazi.ts](file:///workspace/utils/bazi.ts) — 历法排盘模块

基于 `lunar-javascript`（精确处理节气）：

- **`computeBazi(birthDate, birthTime, gender): BaziInfo`**：由阳历出生日期时间计算四柱（`EightChar`）、生肖、农历日期、起运虚岁、大运方向（阳男/阴女顺行，阴男/阳女逆行）与完整大运序列；库通常只排 9 步左右，内部用 `nextGanZhi` 按六十甲子顺序自动补足到 100 岁。
- **`getHourBranch(hour)`**：小时 → 时辰地支（23-1 子时 …）。
- 内部常量：天干/地支表、`YANG_STEMS`（甲丙戊庚壬）。

返回的 `BaziInfo`：`{ pillars, zodiac, lunarDate, birthYear, startAge, direction, daYunList }`，其中 `DaYunItem = { ganZhi, startAge, endAge, startYear, endYear }`。

### 5.6 类型与常量

#### [types.ts](file:///workspace/types.ts)

| 类型 | 说明 |
|------|------|
| `Gender` (enum) | `Male` / `Female` |
| `UserInput` | 表单输入：姓名、性别、出生日期（阳历 birthDate）、出生时间（birthTime）、出生地（可选 birthPlace）+ API 三要素（modelName/apiBaseUrl/apiKey） |
| `KLinePoint` | 单年数据：age、year、ganZhi（流年）、daYun（大运）、open/close/high/low/score、reason（流年详批） |
| `AnalysisData` | 报告数据：bazi 四柱数组 + 8 个维度（summary/personality/industry/fengShui/wealth/marriage/health/family）各自文本+评分 |
| `LifeDestinyResult` | 顶层结果：`{ chartData: KLinePoint[], analysis: AnalysisData }` |

#### [constants.ts](file:///workspace/constants.ts)

- `BAZI_SYSTEM_INSTRUCTION`：核心系统提示词。约束 AI 扮演八字命理大师，定义输出 JSON Schema（含 `chartPoints` 共 100 条）、评分 0-10、reason 限 20-30 字、K 线必须有波动（禁止平滑直线）、大运顺逆规则。
- `API_STATUS: number`：服务状态开关（1 正常 / 0 维护）。

### 5.7 数据文件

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
    │   / marriage / health / family        # 8 个维度，各配 *Score (0-10)
```

**吉凶判定规则（贯穿图表与表格）**：`close >= open` → 涨 → 绿色「吉」；否则红色「凶」。

---

## 7. 关键函数说明

| 函数 | 位置 | 职责 |
|------|------|------|
| `generateLifeAnalysis` | services/geminiService.ts:17 | 主服务：校验输入 → 构造提示词 → 调用 OpenAI 兼容接口 → 解析为 `LifeDestinyResult` |
| `getStemPolarity` | services/geminiService.ts:6 | 判断天干阴阳（甲丙戊庚壬为阳，乙丁己辛癸为阴） |
| `handleFormSubmit` | App.tsx:15 | 主流程：直连模型生成结果，管理加载态与错误 |
| `handleExportJson` | App.tsx:33 | 导出标准 Schema JSON 文件 |
| `handleImportJsonFile` | App.tsx:73 | 从本地文件导入 JSON（校验 + 默认值补全） |
| `handleSaveHtml` | App.tsx:129 | 抓取图表 SVG + 分析 HTML + 生成详批表，导出离线报告网页 |
| `peakYearItem` (useMemo) | App.tsx:267 | 计算全局 `high` 最大的「人生巅峰年份」 |
| `computeBazi` | utils/bazi.ts:39 | 阳历生辰 → 四柱/生肖/农历/起运/大运序列（补足至 100 岁） |
| `getHourBranch` | utils/bazi.ts:37 | 小时 → 时辰地支 |
| `preview` (useMemo) | components/BaziForm.tsx:34 | 表单内实时命盘预览 |
| `CandleShape` | components/LifeKLineChart.tsx:73 | 自定义蜡烛图形（影线+实体，最小实体高 2px） |
| `CustomTooltip` | components/LifeKLineChart.tsx:21 | 悬停详情卡（四价+大运+详批） |
| `PeakLabel` | components/LifeKLineChart.tsx:118 | 全局最高点红星标记 |
| `ScoreBar` | components/AnalysisResult.tsx:10 | 评分条（百分制自动归一 + 分段着色） |
| `Card` | components/AnalysisResult.tsx:38 | 维度卡片（内容清洗：去 `**`、对象兜底 stringify） |

---

## 8. 核心业务流程

### 8.1 主流程（内置模型直连，BaziForm + geminiService）

```
用户填生辰(日期/时间/出生地)+接口配置 ──► handleFormSubmit
    ──► generateLifeAnalysis
        ──► computeBazi 自动排盘（四柱/起运/大运序列）
        ──► (apiKey='demo') ? 返回 mock-data.json
        ──► 否则 POST {baseUrl}/chat/completions
             ├─ system: BAZI_SYSTEM_INSTRUCTION
             └─ user: 含已排定四柱与完整大运序列的提示词
    ──► 提取 JSON → 校验 chartPoints → 补默认值
    ──► App.result ──► K线图 + 分析报告
```

### 8.2 JSON 文件导入（免模型备用通道）

```
选择本地 JSON 文件 ──► FileReader 读取 ──► 校验 chartPoints
    ──► 补默认值 ──► App.result ──► K线图 + 分析报告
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
        ├── components/BaziForm.tsx ──► types.ts, utils/bazi.ts, lucide-react
        ├── services/geminiService.ts ──► types.ts, constants.ts, utils/bazi.ts, mock-data.json(fetch)
        ├── types.ts (LifeDestinyResult, UserInput)
        └── lucide-react

utils/bazi.ts ──► lunar-javascript, types.ts (Gender)
vite.config.ts ──► env: API_KEY / VITE_API_KEY → process.env.API_KEY (define 注入)
```

- 外部运行时依赖：`react`、`react-dom`、`recharts`、`lucide-react`、`lunar-javascript`。
- 外部服务依赖：任意 OpenAI Chat Completions 兼容接口（表单中配置；`apiKey='demo'` 时不依赖外部服务）。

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
2. **两套数据命名**：AI/文件数据使用 `chartPoints`，运行时类型使用 `chartData`，解析入口（geminiService / App 文件导入）各自完成转换，修改 Schema 时需同步多处。
3. **排盘精度**：四柱与节气由 `lunar-javascript` 精确计算；「时辰不详」按午时 12:00 排盘，时柱可能不准（报告仅作参考）。大运序列由库计算后按六十甲子自动补足到 100 岁。
4. **打印依赖 DOM 抓取**：「保存网页」功能直接抓取 `.recharts-surface` SVG 与 `#analysis-result-container`，若图表库升级导致 class 名变化需同步调整。
5. **免责声明**：项目仅供娱乐与文化研究，页脚与导出报告均包含提示。

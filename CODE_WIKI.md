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
   - [5.5 后端 server/](#55-后端-server)
   - [5.6 排盘计算 utils/](#56-排盘计算-utils)
   - [5.7 类型定义](#57-类型定义)
   - [5.8 数据文件](#58-数据文件)
6. [核心数据模型](#6-核心数据模型)
7. [关键函数与接口说明](#7-关键函数与接口说明)
8. [核心业务流程](#8-核心业务流程)
9. [依赖关系图](#9-依赖关系图)
10. [构建与运行](#10-构建与运行)
11. [部署方式与密钥管理](#11-部署方式与密钥管理)
12. [注意事项与已知特点](#12-注意事项与已知特点)

---

## 1. 项目概述

**人生 K 线** 是一个「React 前端 + Node 后端」的全栈应用，将传统八字命理与金融 K 线图可视化结合：用户只需输入出生年月日时（可选出生地），服务端自动排定四柱、起运年龄与十年大运，再调用 AI 大模型（任意兼容 OpenAI Chat Completions 协议的接口）生成 1–100 岁的人生运势数据，前端以股票 K 线图的形式渲染「吉运（涨，绿色）/ 凶运（跌，红色）」，同时输出性格、事业、财富、婚姻、健康、六亲、发展风水等多维度带评分的分析报告。每次提交与生成的结果都会入库，站长可在后台管理页查看。

**核心特点：**

- **服务端密钥托管**：模型 API Key 只存在于服务端环境变量（`.env` / 平台配置），浏览器与访客完全不接触密钥；未配置 Key 时接口自动返回演示数据，便于联调。
- **自动排盘**：基于 `lunar-javascript` 精确处理节气换算四柱、起运虚岁与大运顺逆序列，用户无需任何命理知识。
- **后台管理**：`/#admin` + `ADMIN_TOKEN` 口令鉴权，含统计概览、搜索筛选、完整报告预览与删除，数据存于内置 SQLite（`node:sqlite`，零外部数据库依赖）。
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
| 历法 | lunar-javascript | ^1.x | 四柱、节气、起运、大运精确排盘（前后端同逻辑） |
| 后端 | Node.js + Express | ^4.19 | API 服务、密钥托管、静态托管 |
| 存储 | node:sqlite | Node 内置 | 提交记录持久化（submissions.db） |
| 部署 | Node 托管平台 | — | Render / Railway / VPS（需持久磁盘保存 data/） |

> 注意：`index.html` 中保留了一个通过 esm.sh CDN 加载依赖的 importmap，但正式构建由 Vite 处理本地依赖，importmap 主要在无构建直接打开页面时兜底。

---

## 3. 整体架构

应用为**前后端分离的一体结构**：前端是无路由 SPA（`#admin` hash 进入后台），状态集中在根组件 `App`；后端是单进程 Express 服务，负责排盘、密钥保管、模型调用、记录入库与静态托管。

```
┌─────────────────────────── 浏览器 ───────────────────────────┐
│  ① 访客：填生辰(BaziForm) 提交 / 导入 JSON 文件               │
│  ② 站长：/#admin 输入口令 → AdminPanel 查看提交记录与结果      │
└───────────────────────────┬──────────────────────────────────┘
                            ▼ fetch
┌────────────────────────────────────────────────────────────┐
│                 server/index.js（Express）                   │
│  POST /api/analyze        排盘(服务端重算) → 调模型 → 入库     │
│  GET  /api/admin/submissions      (Bearer ADMIN_TOKEN)      │
│  GET  /api/admin/submissions/:id  (含完整结果)               │
│  GET  /api/admin/stats            (统计+服务端配置脱敏状态)   │
│  DELETE /api/admin/submissions/:id                          │
│  静态托管 dist/ + SPA 兜底                                   │
└──────┬───────────────────────────────┬─────────────────────┘
       ▼                               ▼
┌──────────────────┐        ┌──────────────────────────────┐
│ OpenAI 兼容模型接口 │        │ SQLite (node:sqlite)          │
│ (密钥在 env)      │        │ data/submissions.db           │
└──────────────────┘        └──────────────────────────────┘
```

**设计要点：**

- **密钥不出服务端**：`MODEL_API_KEY` 只被 `server/index.js` 读取；前端 `geminiService` 仅调用同源 `/api/analyze`；后台仅通过 `/api/admin/stats` 显示脱敏后的 Key（`sk-••••1234`）用于确认配置生效。
- **服务端重排盘**：四柱与大运不信任前端传入，由 `server/bazi.js` 依据生辰重新计算后写入提示词与数据库。
- **AI 输出即数据契约**：`server/prompt.js` 中的系统提示词约束 AI 输出固定 JSON Schema，前后端只负责解析、校验与渲染。
- **每次提交留痕**：成功（ok）、演示（demo）、失败（error 含错误信息）均入库，便于后台审计。

---

## 4. 目录结构

```
/workspace
├── index.html              # HTML 入口（CDN Tailwind、字体、打印样式、importmap）
├── index.tsx               # React 挂载入口
├── App.tsx                 # 根组件：状态管理、导入导出、结果页编排、#admin hash 路由
├── types.ts                # 核心 TypeScript 类型定义
├── vite.config.ts          # Vite 配置（/api 开发代理 → :8787）
├── tsconfig.json           # TS 配置（strict、ES2020、react-jsx）
├── .env.example            # 服务端环境变量模板（MODEL_API_KEY / ADMIN_TOKEN 等）
├── package.json
├── mock-data.json          # 未配置模型 Key 时的演示兜底数据
├── test.json               # 测试用示例数据（验证 JSON 文件导入）
├── assets/
│   ├── 1.png               # README 预览图
│   └── 2.png
├── components/
│   ├── BaziForm.tsx        # 生辰输入表单 + 实时命盘预览（主流程入口）
│   ├── LifeKLineChart.tsx  # K 线图（自定义蜡烛形状、大运参考线、峰值标记）
│   ├── AnalysisResult.tsx  # 分析报告（八字柱、总评、8 张维度卡片、评分条）
│   └── AdminPanel.tsx      # 后台管理（口令登录、统计、搜索筛选、详情含完整报告、删除、下载）
├── services/
│   └── geminiService.ts    # 前端 API 客户端：POST /api/analyze → 规范化结果
├── utils/
│   └── bazi.ts             # 前端排盘（表单实时预览用）：四柱、起运、大运、时辰
└── server/
    ├── index.js            # Express 服务：/api/analyze、/api/admin/*、静态托管、SQLite
    ├── bazi.js             # 服务端排盘（与前端同逻辑，不信任客户端传入）
    └── prompt.js           # 系统提示词 + 用户提示词构造 + JSON 容错提取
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

**[App.tsx](file:///workspace/App.tsx)** — 应用状态中心与页面编排者。顶部先做 hash 路由判断：`location.hash === '#admin'` 时直接渲染 `<AdminPanel />`（后台管理），否则进入访客流程。

**State：**

| 状态 | 类型 | 说明 |
|------|------|------|
| `result` | `LifeDestinyResult \| null` | 命理分析结果；`null` 时显示录入页，非空时显示报告页 |
| `isLoading` | `boolean` | 模型请求进行中（驱动表单加载态） |
| `error` | `string \| null` | 解析/请求错误信息 |
| `userName` | `string` | 用户姓名（用于报告标题与导出文件名） |

**关键函数：**

- `handleFormSubmit(input)` — 主流程：调用 `generateLifeAnalysis` 生成结果，管理 `isLoading` / `error` / `userName`。
- `handleExportJson()` — 将当前结果序列化为标准 Schema 的 JSON 文件下载（`命理分析_YYYY-MM-DD.json`）。
- `handleImportJsonFile(event)` — 读取本地 JSON 文件，校验 `chartPoints`，用默认值补全所有分析字段后写入 state。
- `handlePrint()` — 调用 `window.print()`，配合打印样式输出 PDF。
- `handleSaveHtml()` — 抓取 Recharts 生成的 SVG（`.recharts-surface`）与 `#analysis-result-container` 的 innerHTML，再动态生成「流年详批全表」，拼装为自包含的离线 HTML 并触发下载。
- `peakYearItem`（`useMemo`）— 从 `chartData` 中找出 `high` 最大的年份，作为「人生巅峰年份」展示。

**视图逻辑（条件渲染）：**

- `!result`：新中式首页（印章 Logo + Hero「一图观百年 / 涨跌见乾坤」+ 排盘/推演/成图三步卡）+ `<BaziForm>` + JSON 文件导入入口 + 错误提示。
- `result`：操作按钮组（导出JSON/保存PDF/保存网页/重新排盘）+ 巅峰年份标记 + `<LifeKLineChart>` + `<AnalysisResult>`（id=`analysis-result-container`）+ 仅打印可见的流年详批全表。

### 5.3 组件层 components/

#### 5.3.1 [BaziForm.tsx](file:///workspace/components/BaziForm.tsx) — 生辰输入表单（主流程）

收集 `UserInput`（姓名、性别、出生日期（阳历 date input）、出生时间（time input，可勾选「时辰不详」按午时计）、出生地（可选，真太阳时参考））。访客无需配置任何接口——模型密钥由服务端托管。

- **实时命盘预览**（`preview`，`useMemo`）：日期时间填完整即调用 `computeBazi` 自动排盘，展示四柱、农历日期、生肖、起运虚岁、首步大运与排向（顺/逆行），让用户在提交前确认命盘。
- **时辰换算**（`hourBranch`，`useMemo`）：所选时间实时显示对应时辰（如 08:30 → 辰时）。
- 提交前校验出生日期与时间必填；加载态显示「大师推演中」。

#### 5.3.2 [LifeKLineChart.tsx](file:///workspace/components/LifeKLineChart.tsx) — K 线图

基于 Recharts `ComposedChart` 的自定义蜡烛图：

- **`CandleShape`**（自定义 Bar shape）：绘制单根蜡烛——影线（high/low 经 yAxis.scale 换算）+ 实体（open/close 区间，最小高度 2px 保证十字星可见）。`close >= open` 为绿色（吉），否则红色（凶）。
- **`CustomTooltip`**：悬停卡片，展示年份/干支/年龄、大运、吉凶标记、开收高低四值、流年详批 `reason`。
- **`PeakLabel`**（自定义 LabelList content）：只在全局最高分（`maxHigh`）的蜡烛上方绘制红色五角星与分数。
- 数据加工：`transformedData` 为每个点添加 `bodyRange: [min(open,close), max(open,close)]` 供 Bar 使用；`daYunChanges` 找出大运切换的年份，绘制虚线 `ReferenceLine` 并在顶部标注大运干支。
- X 轴为年龄（每 10 岁一个刻度），Y 轴为运势分（domain `[0, 'auto']`）。

#### 5.3.3 [AnalysisResult.tsx](file:///workspace/components/AnalysisResult.tsx) — 分析报告

- **`ScoreBar`**：0–10 分评分条，自动把 >10 的分数归一化（兼容百分制输出）；按分数段着色（红/橙/黄/金/绿）。
- **`Card`**：通用维度卡片。内置内容清洗逻辑——支持 React 元素直出；字符串去除 `**` markdown 粗体；数组/对象兜底 stringify。
- 主体结构：四柱展示条（黑底金字）→ 命理总评（渐变卡片）→ 3 列网格卡片：性格、事业、发展风水、财富、婚姻、健康、六亲 + 静态「评分讲解」卡（0-2 极差 … 9-10 极好）。

#### 5.3.4 [AdminPanel.tsx](file:///workspace/components/AdminPanel.tsx) — 后台管理（`/#admin`）

站长专用页面，三种视图由内部状态切换：

- **登录视图**：输入管理口令（`ADMIN_TOKEN`），存入 `sessionStorage`；401 时自动清除并退回登录；支持退出登录。
- **列表视图**：
  - 统计概览卡（`GET /api/admin/stats`）：总提交/今日新增、成功/演示/失败计数、最近提交时间、**模型接口状态（Key 脱敏显示 `sk-••••1234`，未配置时提示演示模式）**。
  - 搜索框（姓名/出生日期/出生地/四柱，客户端过滤）+ 状态筛选（全部/成功/演示/失败）。
  - 表格展示最近 500 条：提交时间/姓名/性别/生辰/四柱/状态/IP，支持查看详情与删除（`DELETE`）。
- **详情视图**：`GET /api/admin/submissions/:id` 展示完整记录——基本信息、四柱、大运序列标签、错误信息（若有），并**直接复用 `<LifeKLineChart>` 与 `<AnalysisResult>` 渲染与访客一致的完整报告**（`toResult` 负责数据规范化），可下载完整结果 JSON。

### 5.4 服务层 services/

#### [geminiService.ts](file:///workspace/services/geminiService.ts) — 前端 API 客户端

导出唯一公开函数 `generateLifeAnalysis(input: UserInput): Promise<LifeDestinyResult>`：POST 同源 `/api/analyze`，非 2xx 时抛出服务端返回的错误信息；成功时校验 `chartPoints` 并按默认值补全 8 个维度字段后返回。前端不接触任何模型密钥与提示词。

### 5.5 后端 server/

#### [index.js](file:///workspace/server/index.js) — Express 服务

- 启动时通过 `process.loadEnvFile` 加载 `.env`（Node 20.6+ 内置，无需 dotenv），读取 `MODEL_API_KEY` / `MODEL_BASE_URL` / `MODEL_NAME` / `ADMIN_TOKEN` / `PORT`。
- 初始化 `node:sqlite`（Node 内置，零外部依赖），自动创建 `data/submissions.db` 与 `submissions` 表。
- **`POST /api/analyze`**：校验入参 → `server/bazi.js` 重新排盘 → 未配置 `MODEL_API_KEY` 时返回 `mock-data.json` 演示兜底（bazi 替换为实际排定四柱）；否则调用 OpenAI 兼容接口（`server/prompt.js` 构造提示词、`extractJson` 容错解析）→ 无论成功/失败均入库（status: ok/demo/error，含 IP 与 User-Agent）→ 返回结果与 `_meta`。
- **`GET /api/admin/submissions`**（Bearer 口令）：最近 500 条列表（不含完整结果）。
- **`GET /api/admin/stats`**：总数/今日/状态分布/最近提交 + 服务端配置状态（模型名、Base URL、Key 是否配置及脱敏片段）。
- **`GET /api/admin/submissions/:id`**：单条完整记录（含 result JSON 与大运序列）。
- **`DELETE /api/admin/submissions/:id`**：删除记录。未配置 `ADMIN_TOKEN` 时管理接口返回 503。
- 生产模式托管 `dist/` 静态文件，GET 非 `/api/` 请求兜底返回 `index.html`。

#### [bazi.js](file:///workspace/server/bazi.js) — 服务端排盘

与前端 `utils/bazi.ts` 同逻辑的 JS 版本（`computeBazi`）：服务端不信任客户端排盘结果，统一在服务端计算后写入提示词与数据库。

#### [prompt.js](file:///workspace/server/prompt.js) — 提示词模块

- `SYSTEM_INSTRUCTION`：系统提示词，约束 AI 输出固定 JSON Schema（`chartPoints` 共 100 条）、0-10 评分、reason 限 20-30 字、K 线必须有波动。
- `buildUserPrompt(input, bazi)`：把排定的四柱与完整大运序列表（童限 + 每步大运的虚岁/年份区间）写入提示词，模型只填充内容，不自行推算序列。
- `extractJson(content)`：从 markdown 代码块或任意文本中提取 JSON。

### 5.6 排盘计算 utils/

#### [bazi.ts](file:///workspace/utils/bazi.ts) — 历法排盘模块（前端预览用）

基于 `lunar-javascript`（精确处理节气）：

- **`computeBazi(birthDate, birthTime, gender): BaziInfo`**：由阳历出生日期时间计算四柱（`EightChar`）、生肖、农历日期、起运虚岁、大运方向（阳男/阴女顺行，阴男/阳女逆行）与完整大运序列；库通常只排 9 步左右，内部用 `nextGanZhi` 按六十甲子顺序自动补足到 100 岁。
- **`getHourBranch(hour)`**：小时 → 时辰地支（23-1 子时 …）。
- 内部常量：天干/地支表、`YANG_STEMS`（甲丙戊庚壬）。

返回的 `BaziInfo`：`{ pillars, zodiac, lunarDate, birthYear, startAge, direction, daYunList }`，其中 `DaYunItem = { ganZhi, startAge, endAge, startYear, endYear }`。

### 5.7 类型定义

#### [types.ts](file:///workspace/types.ts)

| 类型 | 说明 |
|------|------|
| `Gender` (enum) | `Male` / `Female` |
| `UserInput` | 表单输入：姓名、性别、出生日期（阳历 birthDate）、出生时间（birthTime）、出生地（可选 birthPlace） |
| `KLinePoint` | 单年数据：age、year、ganZhi（流年）、daYun（大运）、open/close/high/low/score、reason（流年详批） |
| `AnalysisData` | 报告数据：bazi 四柱数组 + 8 个维度（summary/personality/industry/fengShui/wealth/marriage/health/family）各自文本+评分 |
| `LifeDestinyResult` | 顶层结果：`{ chartData: KLinePoint[], analysis: AnalysisData }` |

### 5.8 数据文件

- **[mock-data.json](file:///workspace/mock-data.json)** — 未配置 `MODEL_API_KEY` 时的演示兜底数据（bazi、各维度分析、100 条 chartPoints），由服务端 `/api/analyze` 返回。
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
    └── summary / personality / industry / fengShui / wealth
        / marriage / health / family  # 8 个维度，各配 *Score (0-10)
```

**吉凶判定规则（贯穿图表与表格）**：`close >= open` → 涨 → 绿色「吉」；否则红色「凶」。

**数据库表 `submissions`**：id、created_at、name、gender、birth_date、birth_time、birth_place、pillars(JSON)、dayun(JSON)、result(JSON)、status(ok/demo/error)、error、ip、user_agent。

---

## 7. 关键函数与接口说明

| 函数/接口 | 位置 | 职责 |
|------|------|------|
| `generateLifeAnalysis` | services/geminiService.ts:7 | 前端 API 客户端：POST /api/analyze → 规范化结果 |
| `handleFormSubmit` | App.tsx:21 | 主流程：提交生辰 → 展示结果，管理加载态与错误 |
| `handleExportJson` | App.tsx:39 | 导出标准 Schema JSON 文件 |
| `handleImportJsonFile` | App.tsx:79 | 从本地文件导入 JSON（校验 + 默认值补全） |
| `handleSaveHtml` | App.tsx:135 | 抓取图表 SVG + 分析 HTML + 生成详批表，导出离线报告网页 |
| `peakYearItem` (useMemo) | App.tsx:273 | 计算全局 `high` 最大的「人生巅峰年份」 |
| `computeBazi` | utils/bazi.ts:39 / server/bazi.js:23 | 阳历生辰 → 四柱/生肖/农历/起运/大运序列（前后端同逻辑） |
| `getHourBranch` | utils/bazi.ts:37 | 小时 → 时辰地支 |
| `buildUserPrompt` | server/prompt.js:56 | 构造含已排定四柱与大运序列的用户提示词 |
| `extractJson` | server/prompt.js:105 | 从模型输出中容错提取 JSON |
| `POST /api/analyze` | server/index.js:57 | 排盘 → 调模型（或演示兜底）→ 入库 → 返回 |
| `GET /api/admin/stats` | server/index.js:152 | 统计概览 + 服务端配置脱敏状态 |
| `requireAdmin` | server/index.js:132 | 管理接口鉴权中间件（Bearer ADMIN_TOKEN） |
| `toResult` | components/AdminPanel.tsx:47 | 后台详情页：存储结果 → 前端渲染结构规范化 |
| `preview` (useMemo) | components/BaziForm.tsx:33 | 表单内实时命盘预览 |
| `CandleShape` | components/LifeKLineChart.tsx:73 | 自定义蜡烛图形（影线+实体，最小实体高 2px） |
| `CustomTooltip` | components/LifeKLineChart.tsx:21 | 悬停详情卡（四价+大运+详批） |
| `PeakLabel` | components/LifeKLineChart.tsx:118 | 全局最高点红星标记 |
| `ScoreBar` | components/AnalysisResult.tsx:10 | 评分条（百分制自动归一 + 分段着色） |
| `Card` | components/AnalysisResult.tsx:38 | 维度卡片（内容清洗：去 `**`、对象兜底 stringify） |

---

## 8. 核心业务流程

### 8.1 主流程（访客排盘生成）

```
用户填生辰(日期/时间/出生地) ──► handleFormSubmit
    ──► geminiService POST /api/analyze
        ──► server/bazi.js 重新排盘（四柱/起运/大运序列）
        ──► 未配置 MODEL_API_KEY ? 返回 mock-data.json（演示兜底）
        ──► 否则 POST {MODEL_BASE_URL}/chat/completions（密钥在服务端 env）
             ├─ system: SYSTEM_INSTRUCTION
             └─ user: buildUserPrompt（含已排定四柱与完整大运序列）
        ──► extractJson → 校验 chartPoints
        ──► 入库 submissions（status: ok/demo/error）
    ──► 前端规范化 → App.result ──► K线图 + 分析报告
```

### 8.2 后台管理流程（站长）

```
访问 /#admin ──► 输入 ADMIN_TOKEN（存 sessionStorage）
    ──► GET /api/admin/stats ──► 统计概览卡（含模型 Key 脱敏状态）
    ──► GET /api/admin/submissions（Bearer 口令）──► 列表（最近500条，可搜索/筛选）
    ──► 查看 ──► GET /api/admin/submissions/:id ──► 详情 + 完整报告渲染，可下载 JSON
    ──► 删除 ──► DELETE /api/admin/submissions/:id
```

### 8.3 JSON 文件导入（访客备用通道）

```
选择本地 JSON 文件 ──► FileReader 读取 ──► 校验 chartPoints
    ──► 补默认值 ──► App.result ──► K线图 + 分析报告（不入库）
```

### 8.4 导出链路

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
        ├── components/AdminPanel.tsx ──► fetch /api/admin/*, LifeKLineChart, AnalysisResult, lucide-react
        ├── services/geminiService.ts ──► types.ts, fetch /api/analyze
        ├── types.ts (LifeDestinyResult, UserInput)
        └── lucide-react

utils/bazi.ts ──► lunar-javascript, types.ts (Gender)
server/index.js ──► express, node:sqlite, lunar-javascript, server/bazi.js, server/prompt.js
vite.config.ts ──► dev 代理 /api → http://localhost:8787
```

- 前端运行时依赖：`react`、`react-dom`、`recharts`、`lucide-react`、`lunar-javascript`。
- 后端运行时依赖：`express`、`lunar-javascript`（`node:sqlite` 为 Node 内置模块，需 Node 22.5+，推荐 24）。
- 外部服务依赖：任意 OpenAI Chat Completions 兼容接口（服务端 env 配置；未配置时演示兜底，不依赖外部服务）。

---

## 10. 构建与运行

```bash
# 安装依赖
npm install

# 本地开发（两个进程）
npm run dev          # 前端 http://localhost:5173（/api 代理到 :8787）
npm run dev:server   # 后端 http://localhost:8787（--watch 热重载）

# 生产
npm run build        # 构建前端到 dist/
npm start            # 启动一体化服务（静态托管 + API + 后台）
```

**环境变量（服务端保管，参考 [.env.example](file:///workspace/.env.example)）**：`MODEL_API_KEY`（未配置时演示兜底）、`MODEL_BASE_URL`、`MODEL_NAME`、`ADMIN_TOKEN`（后台口令）、`PORT`（默认 8787）。`.env` 与 `data/` 已加入 `.gitignore`。

**快速体验**：不配任何环境变量直接 `npm start`，接口自动返回演示数据；或在首页选择「直接导入 JSON 文件」，加载仓库根目录的 [test.json](file:///workspace/test.json)。

---

## 11. 部署方式与密钥管理

- **Node 托管平台（Render / Railway / VPS）**：构建命令 `npm install && npm run build`，启动命令 `npm start`，在平台后台配置环境变量。
- **密钥储存原则**：`MODEL_API_KEY` 只放服务端环境变量——本地用 `.env`（已 gitignore），部署平台用其 Environment Variables 配置面板（加密存储，不进镜像/日志/Git）；前端 bundle 永远不含密钥；后台仅显示脱敏片段用于确认生效。
- **数据持久化**：访客记录存储在 `data/submissions.db`，需为服务挂载持久磁盘，否则实例重启/重建后数据丢失。
- **不再适用纯静态托管**（Vercel Static / GitHub Pages）：`/api` 由 Node 后端提供。

---

## 12. 注意事项与已知特点

1. **AI 输出的不确定性**：命理数据完全由大模型生成，服务端通过「代码块提取 + 首尾大括号截取 + 字段默认值补全」三层容错保证健壮性；`AnalysisResult` 的 `ScoreBar` 还会把 >10 的分数按百分制归一。
2. **两套数据命名**：AI/文件数据使用 `chartPoints`，运行时类型使用 `chartData`，解析入口（geminiService / App 文件导入 / AdminPanel toResult）各自完成转换，修改 Schema 时需同步多处。
3. **排盘精度**：四柱与节气由 `lunar-javascript` 精确计算；「时辰不详」按午时 12:00 排盘，时柱可能不准（报告仅作参考）。大运序列由库计算后按六十甲子自动补足到 100 岁。
4. **打印依赖 DOM 抓取**：「保存网页」功能直接抓取 `.recharts-surface` SVG 与 `#analysis-result-container`，若图表库升级导致 class 名变化需同步调整。
5. **后台安全**：`ADMIN_TOKEN` 以明文 Bearer 比对，仅适合个人站长小规模使用；生产部署务必配置强口令并启用 HTTPS。口令存于 `sessionStorage`，关闭标签页即失效。
6. **演示模式**：未配置 `MODEL_API_KEY` 时返回 mock 数据，其中四柱为访客实际排定结果，但分析文案为预置内容（不对应具体生辰），仅供联调。
7. **免责声明**：项目仅供娱乐与文化研究，页脚与导出报告均包含提示。

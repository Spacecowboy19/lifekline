# 命势 (MingShi · Destiny Trend) — Code Wiki

> 本文档为项目的结构化代码百科，涵盖整体架构、模块职责、关键函数与接口、依赖关系与运行方式。

---

## 目录

1. [项目概述](#1-项目概述)
2. [技术栈与依赖](#2-技术栈与依赖)
3. [整体架构](#3-整体架构)
4. [目录结构](#4-目录结构)
5. [模块职责详解](#5-模块职责详解)
6. [核心数据模型](#6-核心数据模型)
7. [关键函数与接口说明](#7-关键函数与接口说明)
8. [核心业务流程](#8-核心业务流程)
9. [依赖关系图](#9-依赖关系图)
10. [构建与运行](#10-构建与运行)
11. [部署方式与密钥管理](#11-部署方式与密钥管理)
12. [注意事项与已知特点](#12-注意事项与已知特点)

---

## 1. 项目概述

**命势** 是一个「React 前端 + Node 后端」的全栈应用，将传统八字命理与金融 K 线图可视化结合：用户输入出生年月日时与所在地（支持 GPS 定位），服务端自动排定四柱、起运与十年大运，再调用 AI 大模型生成 1–100 岁的人生运势数据，前端以股票 K 线图渲染「吉运（涨，绿色）/ 凶运（跌，红色）」，并输出 8 个维度带评分的分析报告与百年流年详批全表。支持过往大事校准、本地历史记录、后台管理与 Cloudflare D1 持久化存储。

**核心特点：**

- **自动排盘**：`lunar-javascript` 精确处理节气，四柱/起运/大运全部由代码计算，用户无需命理知识；服务端重排盘，不信任前端传入。
- **校准锚点**：用户可提交过往大事（年份+吉凶），提示词要求对应年份走势必须与事实吻合。
- **异步任务**：`POST /api/analyze` 返回 `jobId` 立即响应，模型后台生成，前端轮询结果，绕开平台网关 30s 超时。
- **服务端密钥托管**：模型 Key 只存在于服务端环境变量；未配置时接口返回 503 维护提示。
- **持久化存储**：Cloudflare D1（HTTP API），重新部署不丢数据；未配置时回退 JSON 文件（临时目录）。
- **后台管理**：`/#admin` + `ADMIN_TOKEN` 口令，统计概览（含存储类型与 Key 脱敏状态）、搜索筛选、详情完整报告渲染、IP 归属地与 GPS 展示、删除/下载。

---

## 2. 技术栈与依赖

| 类别 | 技术 | 用途 |
|------|------|------|
| 框架 | React 19 + Vite | 前端 SPA（函数组件 + Hooks） |
| 语言 | TypeScript（strict） | 前端类型系统 |
| 样式 | TailwindCSS | 新中式主题（宣纸底/朱砂/鎏金） |
| 图表 | Recharts | K 线图（自定义蜡烛 Shape） |
| 图标 | lucide-react | UI 图标 |
| 历法 | lunar-javascript | 四柱、节气、起运、大运精确排盘（前后端同逻辑） |
| 后端 | Node.js 20 + Express | API、密钥托管、静态托管 |
| 存储 | Cloudflare D1 | 提交记录持久化（HTTP API 访问） |
| AI | OpenAI 兼容接口 | 命理内容生成（temperature=1、reasoning_effort=low） |

---

## 3. 整体架构

```
┌─────────────────────────── 浏览器 ───────────────────────────┐
│  访客：填生辰(BaziForm) → 轮询等待 → K线报告/详批全表          │
│  站长：/#admin 输入口令 → AdminPanel 管理提交记录              │
└───────────────────────────┬──────────────────────────────────┘
                            ▼ fetch（同源）
┌────────────────────────────────────────────────────────────┐
│                 server/index.js（Express）                   │
│  POST /api/analyze              排盘 → 返回 jobId（异步任务） │
│  GET  /api/analyze/result/:id   轮询结果                     │
│  GET  /api/admin/submissions    列表（Bearer ADMIN_TOKEN）    │
│  GET  /api/admin/submissions/:id 详情（含完整结果）           │
│  GET  /api/admin/stats          统计+存储类型+Key脱敏状态     │
│  DELETE /api/admin/submissions/:id                           │
│  静态托管 dist/ + SPA 兜底                                   │
└──────┬──────────────┬──────────────────┬───────────────────┘
       ▼              ▼                  ▼
┌────────────┐ ┌──────────────┐ ┌──────────────────────────┐
│ OpenAI 兼容 │ │ Cloudflare D1 │ │ ip-api.com / bigdatacloud │
│ 模型接口    │ │ （持久化存储） │ │ （IP归属地/GPS反解析）     │
│ (env 密钥)  │ │              │ │                          │
└────────────┘ └──────────────┘ └──────────────────────────┘
```

**设计要点：**

- **密钥不出服务端**：`MODEL_API_KEY`、`CF_D1_API_TOKEN` 只被服务端读取；后台仅显示脱敏片段。
- **服务端重排盘**：四柱与大运由 `server/bazi.js` 依据生辰重新计算。
- **异步任务队列**：内存 `Map` 存任务（1 小时过期），生成完成后才写库（status: ok/error）。
- **幂等建表**：启动时 `CREATE TABLE IF NOT EXISTS`。

---

## 4. 目录结构

```
/workspace
├── index.html              # HTML 入口（CDN Tailwind、字体、打印样式）
├── index.tsx               # React 挂载入口
├── App.tsx                 # 根组件：状态、导入导出、结果页、历史记录、#admin 路由
├── types.ts                # TypeScript 类型（UserInput/GpsInfo/PastEvent/KLinePoint/...）
├── vite.config.ts          # Vite 配置（/api 开发代理 → :8787）
├── tsconfig.json
├── .env.example            # 环境变量模板（模型/D1/口令/端口）
├── package.json
├── mock-data.json          # 备用样本数据
├── test.json               # 测试样本（验证 JSON 文件导入）
├── assets/                 # README 预览图
├── components/
│   ├── BaziForm.tsx        # 生辰表单：姓名必填、年月日/时分下拉、所在地必填+GPS按钮、过往大事、命盘预览
│   ├── LifeKLineChart.tsx  # K 线图（蜡烛形状、大运参考线、峰值标记、移动端高度自适配）
│   ├── AnalysisResult.tsx  # 分析报告（四柱条、总评、8 张维度卡片、评分条）
│   └── AdminPanel.tsx      # 后台管理（登录、统计、搜索筛选、详情含完整报告、删除、下载）
├── services/
│   └── geminiService.ts    # 前端 API 客户端：提交任务 + 轮询结果（最长 6 分钟）
├── utils/
│   └── bazi.ts             # 前端排盘（表单实时预览）：四柱、起运、大运、时辰
└── server/
    ├── index.js            # Express 服务：/api/*、静态托管、存储路由（D1/JSON）
    ├── bazi.js             # 服务端排盘（与前端同逻辑）
    ├── prompt.js           # 系统提示词 + 用户提示词（含校准锚点块）+ JSON 容错提取
    └── d1.js               # Cloudflare D1 HTTP API 客户端
```

---

## 5. 模块职责详解

### 5.1 入口层

**[index.tsx](file:///workspace/index.tsx)** — 挂载 `<App />`（StrictMode）。

**[index.html](file:///workspace/index.html)** — CDN Tailwind、Noto Serif SC/Inter 字体、打印样式（`@media print` 隐藏 `.no-print`、强制彩色打印、防跨页）。

### 5.2 根组件 App

**[App.tsx](file:///workspace/App.tsx)** — 状态中心与页面编排。顶部 hash 路由：`#admin` → `<AdminPanel />`。

**State：** `result` / `isLoading` / `error` / `userName` / `elapsed`（生成计时）/ `history`（localStorage 历史记录）。

**关键函数：**

- `handleFormSubmit(input)` — 调用生成服务，成功后写入本地历史记录（`pushHistory`，上限 10 条）。
- `openHistory(entry)` / `removeHistory(id)` — 历史回看与删除（`lifekline_history` 键）。
- `handleExportJson()` / `handleImportJsonFile()` / `handlePrint()` / `handleSaveHtml()` — 导出链路。
- `peakYearItem`（`useMemo`）— 「人生巅峰年份」计算。

**视图：**

- 录入页：Hero + 三步卡（排盘/推演/成图）+ `<BaziForm>` + 加载卡片（预计 1-3 分钟 + 实时计时）+ JSON 导入 + 历史记录列表。
- 结果页：操作按钮组 + 巅峰年份 + `<LifeKLineChart>` + `<AnalysisResult>` + **流年详批全表**（页面正常展示，打印同样保留）。

### 5.3 组件层 components/

#### 5.3.1 [BaziForm.tsx](file:///workspace/components/BaziForm.tsx) — 生辰输入表单

- **字段**：姓名（必填）、性别（乾/坤造）、出生年月日（三个下拉，日随月联动）、出生时间（时/分下拉，可勾选「时辰不详」按午时）、所在地（必填 + **GPS 定位按钮**，琥珀色整行大按钮）、过往大事（卡片式动态行，年份+吉凶切换+事件描述，最多 10 条）。
- **GPS 定位**：`navigator.geolocation` → 记录 6 位小数坐标与精度半径到 `gps` state → bigdatacloud 反解析省市填入住址栏 → 绿色徽章显示坐标；手动编辑所在地时清除 GPS 防错位。
- **命盘预览**（`useMemo`）：实时调用 `computeBazi` 展示四柱/农历/生肖/起运/首步大运/排向。
- **时辰换算**（`getHourBranch`）：选时后显示对应时辰。

#### 5.3.2 [LifeKLineChart.tsx](file:///workspace/components/LifeKLineChart.tsx) — K 线图

Recharts `ComposedChart` + 自定义 `CandleShape`（影线 + 实体，最小实体高 2px）、`CustomTooltip`（四价+大运+详批）、`PeakLabel`（全局最高点红星）、大运切换参考线。高度移动端 420px / 桌面 600px。

#### 5.3.3 [AnalysisResult.tsx](file:///workspace/components/AnalysisResult.tsx) — 分析报告

`ScoreBar`（0-10 分，百分制自动归一，分段着色）、`Card`（内容清洗：去 `**`、对象兜底 stringify）。结构：四柱展示条 → 命理总评 → 8 张维度卡 + 评分讲解卡。

#### 5.3.4 [AdminPanel.tsx](file:///workspace/components/AdminPanel.tsx) — 后台管理（`/#admin`）

- **登录**：口令存 sessionStorage，401 自动清除。
- **列表**：统计卡（总量/今日/成功失败分布/最近提交/**存储类型**/**模型 Key 脱敏状态**）+ 搜索（姓名/生辰/所在地/四柱）+ 状态筛选 + 表格（最多 500 条）。
- **详情**：基本信息、四柱、大运标签、过往大事（红绿标签）、**GPS 定位**（坐标+精度）、**IP 归属地**（省市+运营商）、错误信息，复用 `<LifeKLineChart>` + `<AnalysisResult>` 渲染完整报告，支持下载 JSON 与删除。

### 5.4 服务层 services/

**[geminiService.ts](file:///workspace/services/geminiService.ts)** — 前端 API 客户端。`POST /api/analyze` 拿 `jobId` → 每 3s 轮询 `GET /api/analyze/result/:jobId`（最长 6 分钟）→ 校验 `chartPoints` 并按默认值补全 8 维字段返回 `LifeDestinyResult`。

### 5.5 后端 server/

#### [index.js](file:///workspace/server/index.js) — Express 服务

- **配置**：`process.loadEnvFile` 加载 `.env`；`MODEL_*` / `ADMIN_TOKEN` / `CF_*` / `PORT` / `DATA_DIR`。
- **存储路由**：配置 D1 凭证 → `server/d1.js`（持久化）；否则 JSON 文件（`DATA_DIR` 或临时目录）。统一接口：`initStore / addSubmission / listSubmissions / getSubmission / deleteSubmission / statsSubmissions`（JSON 列以 TEXT 存储，读写时序列化/解析）。
- **`POST /api/analyze`**：校验 → 清洗过往大事（年份格式、≤10 条）与 GPS（坐标范围）→ `computeBazi` 服务端重排盘 → 创建 jobId 立即返回 202 → 后台 `runAnalysis`。
- **`GET /api/analyze/result/:jobId`**：`pending` / `done`（含结果）/ `error`。
- **`runAnalysis`**：`lookupGeo`（X-Forwarded-For 真实 IP → ip-api.com 省市运营商）→ 调模型（`temperature=1`、`reasoning_effort=low`、`max_tokens=30000`）→ `extractJson` 容错 → 写库（ok/error）。
- **管理接口**：`requireAdmin`（Bearer `ADMIN_TOKEN`，未配置 503）；列表/详情/删除/统计（统计含 `storage: cloudflare-d1 | json-file`）。
- **静态托管** `dist/` + SPA 兜底（非通配路由，兼容 Express 5）。

#### [bazi.js](file:///workspace/server/bazi.js) — 服务端排盘

`computeBazi(birthDate, birthTime, gender)`：四柱、生肖、农历、起运虚岁、大运方向（阳男/阴女顺行）、大运序列（`nextGanZhi` 按六十甲子补足至 100 岁）。

#### [prompt.js](file:///workspace/server/prompt.js) — 提示词模块

- `SYSTEM_INSTRUCTION`：JSON Schema（100 条 chartPoints）、0-10 评分、reason 20-30 字、K 线必须有波动。
- `buildUserPrompt(input, bazi)`：基本信息（含 GPS 精确坐标用于真太阳时）+ 已排定四柱 + 完整大运序列表 + **过往大事校准块**（凶年须低谷、吉年须高峰，reason 呼应事件）。
- `extractJson(content)`：markdown 代码块 / 首尾大括号容错提取。

#### [d1.js](file:///workspace/server/d1.js) — Cloudflare D1 客户端

`createD1Client({ accountId, databaseId, token })` → `query(sql, params)`：POST `/client/v4/accounts/:id/d1/database/:db/query`，10s 超时，返回 `result[0]`（rows + meta）。

### 5.6 排盘计算 utils/

**[bazi.ts](file:///workspace/utils/bazi.ts)** — 前端预览用同构排盘（与 `server/bazi.js` 逻辑一致）：`computeBazi` / `getHourBranch` / `nextGanZhi`。

### 5.7 类型定义

**[types.ts](file:///workspace/types.ts)**

| 类型 | 说明 |
|------|------|
| `Gender` | `Male` / `Female` |
| `UserInput` | name（必填）、gender、birthDate、birthTime、birthPlace、gps（可选 GpsInfo）、pastEvents（可选） |
| `GpsInfo` | `{ lat, lng, accuracy }`（6 位小数 + 精度半径米） |
| `PastEvent` | `{ year, fortune: '吉'|'凶', text? }` |
| `KLinePoint` | age、year、ganZhi、daYun、open/close/high/low/score、reason |
| `AnalysisData` | bazi + 8 维度（summary/personality/industry/fengShui/wealth/marriage/health/family）各自文本+评分 |
| `LifeDestinyResult` | `{ chartData: KLinePoint[], analysis: AnalysisData }` |

---

## 6. 核心数据模型

```
LifeDestinyResult
├── chartData: KLinePoint[100]        # 1-100 岁，每年一根 K 线
│   ├── age / year / ganZhi / daYun
│   ├── open / close / high / low     # close>=open → 绿（吉），否则红（凶）
│   ├── score
│   └── reason                        # 流年详批（20-30 字）
└── analysis: AnalysisData
    ├── bazi: string[4]
    └── 8 个维度（文本 + 0-10 评分）

submissions 表（D1）/ JSON 记录
├── id, created_at, name, gender, birth_date, birth_time, birth_place
├── pillars, dayun                    # JSON 文本
├── past_events, gps                  # JSON 文本（用户自述锚点 / 定位坐标）
├── result                            # JSON 文本（完整生成结果）
├── status (ok/error), error
├── ip, geo                           # geo: {country, region, city, isp}
└── user_agent
```

---

## 7. 关键函数与接口说明

| 函数/接口 | 位置 | 职责 |
|------|------|------|
| `generateLifeAnalysis` | services/geminiService.ts | 提交任务 + 轮询结果（≤6 分钟） |
| `handleFormSubmit` | App.tsx | 生成成功写本地历史记录 |
| `handleLocate` | components/BaziForm.tsx | GPS 定位 → 反解析 → 填所在地 + 坐标徽章 |
| `computeBazi` | utils/bazi.ts / server/bazi.js | 生辰 → 四柱/起运/大运序列（补至 100 岁） |
| `getHourBranch` | utils/bazi.ts | 小时 → 时辰地支 |
| `buildUserPrompt` | server/prompt.js | 排定信息 + 大运表 + 过往大事校准块 |
| `extractJson` | server/prompt.js | 模型输出容错提取 JSON |
| `POST /api/analyze` | server/index.js | 排盘 → 返回 jobId（202）→ 后台生成 |
| `GET /api/analyze/result/:jobId` | server/index.js | 轮询任务状态/结果 |
| `runAnalysis` | server/index.js | IP 归属地 → 调模型 → 解析 → 写库 |
| `lookupGeo` | server/index.js | ip-api.com 查询省市运营商（5s 超时静默失败） |
| `GET /api/admin/stats` | server/index.js | 统计 + 存储类型 + Key 脱敏状态 |
| `requireAdmin` | server/index.js | Bearer ADMIN_TOKEN 鉴权 |
| `CandleShape` | components/LifeKLineChart.tsx | 自定义蜡烛图形 |
| `ScoreBar` | components/AnalysisResult.tsx | 评分条（百分制归一） |

---

## 8. 核心业务流程

### 8.1 主流程（访客生成）

```
填表单（含GPS定位/过往大事） ──► POST /api/analyze ──► 返回 jobId
    服务端: computeBazi 重排盘 → 后台 runAnalysis
      （IP归属地 → Kimi 生成 → extractJson → 写 D1）
    前端: 每 3s 轮询 /api/analyze/result/:jobId（加载卡显示预计1-3分钟+计时）
      ──► done → 渲染 K线图 + 八维报告 + 流年详批全表 → 写入本地历史记录
```

### 8.2 后台管理流程

```
/#admin → 口令登录 → stats 统计卡（含存储类型）→ 列表（搜索/筛选）
  → 详情（基本信息+GPS+IP归属地+完整报告渲染）→ 删除 / 下载 JSON
```

### 8.3 历史记录（纯前端）

```
生成成功 → localStorage('lifekline_history') 最多10条
  → 首页历史卡片点击 → 直接渲染对应结果（无需重新生成）
```

---

## 9. 依赖关系图

```
index.tsx
  └── App.tsx
        ├── components/LifeKLineChart.tsx ──► recharts, types.ts
        ├── components/AnalysisResult.tsx ──► lucide-react, types.ts
        ├── components/BaziForm.tsx ──► types.ts, utils/bazi.ts, lucide-react, Geolocation API
        ├── components/AdminPanel.tsx ──► fetch /api/admin/*, LifeKLineChart, AnalysisResult
        ├── services/geminiService.ts ──► types.ts, fetch /api/analyze
        └── types.ts

utils/bazi.ts ──► lunar-javascript, types.ts
server/index.js ──► express, server/bazi.js, server/prompt.js, server/d1.js, ip-api.com
server/d1.js ──► Cloudflare D1 HTTP API
vite.config.ts ──► dev 代理 /api → :8787
```

外部服务依赖：OpenAI 兼容模型接口（Kimi）、Cloudflare D1（可选，持久化）、ip-api.com（可选，归属地）、bigdatacloud（可选，GPS 反解析）——除模型外均有降级/失败静默处理。

---

## 10. 构建与运行

```bash
npm install
npm run dev          # 前端 :5173（/api 代理到 :8787）
npm run dev:server   # 后端 :8787（--watch）

npm run build        # 构建前端到 dist/
npm start            # 一体化生产服务
```

**环境变量**（见 [.env.example](file:///workspace/.env.example)）：`MODEL_API_KEY`（未配置 → 503）、`MODEL_BASE_URL`、`MODEL_NAME`、`ADMIN_TOKEN`、`CF_ACCOUNT_ID` / `CF_D1_DATABASE_ID` / `CF_D1_API_TOKEN`（D1 持久化）、`DATA_DIR`（回退存储目录）、`PORT`。

---

## 11. 部署方式与密钥管理

- **当前线上**：Trae FunctionWeb（Node.js 20），https://lifeline.traesite.cn。`build.sh`：npm ci（官方 registry）→ vite build → prune 生产依赖 → 复制 server/dist/node_modules 到 `output/`；`run.sh`：`node server/index.js`（PORT=8000）。
- **密钥管理**：`MODEL_API_KEY`、`CF_D1_API_TOKEN`、`ADMIN_TOKEN` 只存在服务端环境变量（本地 `.env` 已 gitignore；平台 runtime.environment）；前端 bundle 零密钥；后台仅显示脱敏片段。
- **数据持久化**：Cloudflare D1 外部数据库，重新部署不丢数据；未配置时回退临时目录 JSON（实例重建丢失）。
- **模型约束**：temperature=1（Kimi 限制）、reasoning_effort=low（提速）、异步任务绕开网关 30s 超时。

---

## 12. 注意事项与已知特点

1. **AI 输出不确定性**：三层容错（代码块提取 / 大括号截取 / 默认值补全）；`ScoreBar` 兼容百分制归一。
2. **chartPoints vs chartData**：模型/存储用 `chartPoints`，运行时类型用 `chartData`，各解析入口各自转换。
3. **排盘精度**：「时辰不详」按午时计；GPS 精度移动端 5-50m、桌面为 IP 估算。
4. **异步任务存内存**：任务 Map 存于单实例内存，实例重启后 pending 任务丢失（已完成结果在 D1 中不受影响）。
5. **D1 延迟**：HTTP API 单次查询约数十毫秒，统计接口基于列表在 JS 侧聚合（500 条上限）。
6. **后台安全**：`ADMIN_TOKEN` 明文 Bearer 比对，适合个人站长小规模使用；生产务必强口令 + HTTPS。
7. **打印依赖 DOM 抓取**：「保存网页」抓取 `.recharts-surface` SVG，图表库升级需同步检查。
8. **免责声明**：仅供娱乐与文化研究。

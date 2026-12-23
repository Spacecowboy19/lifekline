# 🔮 命势 (MingShi · Destiny Trend)

> **基于 AI 大模型和传统八字命理，将人生运势以 K 线图形式可视化展现。**

线上地址：https://lifeline.traesite.cn ｜ 管理后台：https://lifeline.traesite.cn/#admin

---

## ✨ 功能特点

1. **可视化运势**: 用股票 K 线图展示 1-100 岁的人生运势起伏，直观呈现人生"牛市"与"熊市"。
2. **自动排盘**: 只需输入出生年月日时，服务端基于专业历法库（lunar-javascript）自动换算四柱、起运年龄与十年大运，用户无需任何命理知识。
3. **AI 深度批断**: 生成性格、事业、财富、婚姻、健康、六亲及发展风水等 8 个维度的带评分报告。
4. **过往大事校准**: 可填写过往真实经历（年份 + 吉凶），作为 AI 推演的校准锚点，显著提高走势贴合度。
5. **GPS 定位**: 一键定位当前位置（经纬度精确至 0.1 米级），用于真太阳时校正。
6. **流年详批全表**: 100 年逐年批断表格直接展示，支持导出 JSON / 保存 PDF / 保存离线网页。
7. **历史记录**: 自动生成记录存于本机浏览器，重新排盘后可随时回看。
8. **异步生成**: 采用任务轮询架构，兼容 30s 网关超时，加载页显示预计耗时与实时计时。
9. **服务端密钥托管**: 模型 API Key 由服务端环境变量保管，访客开箱即用，不接触任何密钥；未配置时接口返回 503 维护提示。
10. **后台管理**: `/#admin` 口令鉴权，统计概览、搜索筛选、详情完整报告、IP 归属地 + GPS 展示、删除/下载。
11. **持久化存储**: 提交记录存于 Cloudflare D1（Serverless SQLite），重新部署不丢数据。

---

## 📝 使用方法

1. **填写生辰信息** - 姓名、性别、出生年月日时、所在地（可一键 GPS 定位）
2. **补充过往大事（可选）** - 填写已发生的重要事件，提高预测准确度
3. **一键生成** - 服务端排盘并调用内置模型，约 1-3 分钟出结果
4. **查看报告** - K 线图 + 八维分析 + 百年流年详批全表，可导出保存

---

## 🚀 部署与运行

项目为「React 前端 + Node 后端」一体结构，需部署到支持 Node.js 20 的平台（Trae FunctionWeb / Render / Railway / VPS 等）。

### 环境变量（服务端保管，参考 .env.example）

| 变量 | 必填 | 说明 |
|------|------|------|
| `MODEL_API_KEY` | 是 | 模型 API Key，未配置时接口返回 503 维护提示 |
| `MODEL_BASE_URL` | 否 | OpenAI 兼容接口地址，默认 `https://max.openai365.top/v1` |
| `MODEL_NAME` | 否 | 模型名称，默认 `gemini-3-pro-preview` |
| `ADMIN_TOKEN` | 推荐 | 后台管理口令，访问 `/#admin` 时需要；不配置则后台关闭 |
| `CF_ACCOUNT_ID` | 推荐 | Cloudflare 账户 ID（D1 持久化） |
| `CF_D1_DATABASE_ID` | 推荐 | D1 数据库 ID |
| `CF_D1_API_TOKEN` | 推荐 | D1 API 令牌（需 D1 读写权限） |
| `DATA_DIR` | 否 | 未配置 D1 时的 JSON 存储目录，默认系统临时目录 |
| `PORT` | 否 | 服务端口，默认 `8787` |

> 未配置 D1 凭证时自动回退到 JSON 文件存储（临时目录，实例重建后丢失），仅建议本地调试用。

### 本地开发

```bash
npm install          # 安装依赖
npm run dev          # 前端开发服务器（http://localhost:5173，/api 自动代理到后端）
npm run dev:server   # 另开终端：后端 API（http://localhost:8787，支持热重载）
```

### 生产部署

```bash
npm install && npm run build   # 构建前端到 dist/
cp .env.example .env           # 配置环境变量（或直接在平台后台配置）
npm start                      # 启动服务：托管前端 + API + 后台
```

---

## 🛠️ 技术栈

- **前端框架**: React 19 + Vite
- **UI 样式**: TailwindCSS
- **图表库**: Recharts
- **历法排盘**: lunar-javascript（四柱、节气、起运、大运精确计算）
- **后端**: Node.js 20 + Express
- **存储**: Cloudflare D1（Serverless SQLite，HTTP API），JSON 文件回退
- **AI 支持**: 任意 OpenAI 兼容接口（GPT、Claude、Gemini、Kimi 等）

---

## 📸 项目预览

![人生流年大运K线图](assets/1.png)
*(图1：人生流年大运 K 线走势图)*

![详细分析报告](assets/2.png)
*(图2：命理分析与风水建议)*

---

**免责声明**: 本项目仅供娱乐与文化研究，命运掌握在自己手中。切勿迷信，请理性看待分析结果。

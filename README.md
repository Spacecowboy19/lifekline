# 🔮 人生 K 线 (Life Destiny K-Line)

> **基于 AI 大模型和传统八字命理，将人生运势以 K 线图形式可视化展现。**

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/5lin/lifekline)

---

## ✨ 功能特点

1. **可视化运势**: 用股票 K 线图展示 1-100 岁的人生运势起伏，直观呈现人生"牛市"与"熊市"。
2. **自动排盘**: 只需输入出生年月日时，后台自动换算四柱、起运年龄与十年大运（基于专业历法库精确计算节气）。
3. **AI 深度批断**: 生成性格、事业、财富、婚姻、健康、六亲及发展风水等多维度报告。
4. **发展风水**: 提供方位建议、地理环境选择及开运布局。
5. **内置模型**: 配置一次模型接口即可一键直连 AI 生成，无需复制粘贴。

---

## 📝 使用方法

1. **填写生辰信息** - 输入出生年月日时（可选出生地），自动排定四柱与大运
2. **一键生成** - 内置模型直连 AI，自动完成排盘与分析
3. **查看 K 线** - 生成完整的人生 K 线图和分析报告

---

## 🚀 一键部署

### Vercel 部署（推荐）

点击下方按钮一键部署到 Vercel：

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/YOUR_USERNAME/lifekline)

### 本地运行

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev

# 构建生产版本
npm run build
```

---

## 🛠️ 技术栈

- **前端框架**: React 19 + Vite
- **UI 样式**: TailwindCSS
- **图表库**: Recharts
- **历法排盘**: lunar-javascript（四柱、节气、起运、大运精确计算）
- **AI 支持**: 任意 OpenAI 兼容接口（GPT、Claude、Gemini 等）

---

## 📸 项目预览

![人生流年大运K线图](assets/1.png)
*(图1：人生流年大运 K 线走势图)*

![详细分析报告](assets/2.png)
*(图2：命理分析与风水建议)*

---

**免责声明**: 本项目仅供娱乐与文化研究，命运掌握在自己手中。切勿迷信，请理性看待分析结果。

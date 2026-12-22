import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { computeBazi } from './bazi.js';
import { SYSTEM_INSTRUCTION, buildUserPrompt, extractJson } from './prompt.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

// 加载 .env（Node 20.6+ 内置，无需 dotenv；低版本 Node 自动跳过）
try {
  if (typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(path.join(ROOT, '.env'));
  }
} catch {
  // .env 不存在时忽略，使用系统环境变量
}

const PORT = Number(process.env.PORT) || 8787;
const MODEL_API_KEY = process.env.MODEL_API_KEY || '';
const MODEL_BASE_URL = (process.env.MODEL_BASE_URL || 'https://max.openai365.top/v1').replace(/\/+$/, '');
const MODEL_NAME = process.env.MODEL_NAME || 'gemini-3-pro-preview';
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';

// ---------- 记录存储（JSON 文件，零外部依赖，Node 20 兼容） ----------
// DATA_DIR 可指向平台挂载的持久磁盘（如 Render Disk 的 /var/data）；
// 默认写到系统临时目录（部署平台的应用目录通常是只读的）。
// 数据用于后台审计，实例重建后可能丢失，如需长期保存请配置 DATA_DIR 指向持久磁盘。
const dataDir = process.env.DATA_DIR || path.join(process.env.TMPDIR || '/tmp', 'lifekline-data');
fs.mkdirSync(dataDir, { recursive: true });
const dbFile = path.join(dataDir, 'submissions.json');

const loadRows = () => {
  try {
    const rows = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
};

let nextId = loadRows().reduce((max, r) => Math.max(max, r.id || 0), 0) + 1;

const addSubmission = (rec) => {
  const rows = loadRows();
  const row = {
    id: nextId++,
    created_at: new Date().toLocaleString('sv-SE'), // YYYY-MM-DD HH:mm:ss
    ...rec,
  };
  rows.push(row);
  fs.writeFileSync(dbFile, JSON.stringify(rows), 'utf8');
  return row.id;
};

// ---------- Express ----------
const app = express();
app.use(express.json({ limit: '2mb' }));

// ---------- 异步任务队列（内存） ----------
// 平台网关约 30s 请求超时，而模型生成约 1-3 分钟：
// 提交后立即返回 jobId，前端轮询结果，绕开网关超时限制。
const jobs = new Map(); // jobId -> { status, result?, error?, createdAt }
let nextJobSeq = 1;

// IP 归属地查询（基于公网 IP 的大致省市，常规网站分析能力）
// 使用 ip-api.com 免费接口，失败时静默返回 null，不影响主流程
const lookupGeo = async (ip) => {
  if (!ip || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1|fe80)/.test(ip)) return null;
  try {
    const resp = await fetch(
      `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,regionName,city,isp&lang=zh-CN`,
      { signal: AbortSignal.timeout(5000) }
    );
    const data = await resp.json();
    if (data.status !== 'success') return null;
    return {
      country: data.country || '',
      region: data.regionName || '',
      city: data.city || '',
      isp: data.isp || '',
    };
  } catch {
    return null;
  }
};

const saveSubmission = (input, bazi, meta, status, result, error, geo) => {
  try {
    return addSubmission({
      name: input.name, gender: input.gender,
      birth_date: input.birthDate,
      birth_time: input.birthTime,
      birth_place: input.birthPlace,
      pillars: bazi ? bazi.pillars : [],
      dayun: bazi ? bazi.daYunList : [],
      past_events: Array.isArray(input.pastEvents) ? input.pastEvents : [],
      gps: input.gps || null,
      result: result || null,
      status,
      error: error || null,
      ip: meta.ip,
      geo: geo || null,
      user_agent: meta.ua,
    });
  } catch (e) {
    console.error('入库失败:', e);
    return null;
  }
};

const runAnalysis = async (input, bazi, meta) => {
  // 查询 IP 归属地（与模型生成串行前的快速外部调用，超时 5s，失败不影响主流程）
  const geo = await lookupGeo(meta.ip);

  try {
    const resp = await fetch(`${MODEL_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${MODEL_API_KEY.trim()}`
      },
      body: JSON.stringify({
        model: MODEL_NAME,
        messages: [
          { role: 'system', content: SYSTEM_INSTRUCTION + '\n\n请务必只返回纯JSON格式数据，不要包含任何markdown代码块标记。' },
          { role: 'user', content: buildUserPrompt(input, bazi) }
        ],
        temperature: 1, // kimi 等模型仅允许 temperature=1
        reasoning_effort: 'low', // 降低推理深度以加快生成速度
        max_tokens: 30000
      })
    });

    if (!resp.ok) {
      throw new Error(`模型接口请求失败: ${resp.status} - ${await resp.text()}`);
    }

    const jsonResult = await resp.json();
    const content = jsonResult.choices?.[0]?.message?.content;
    if (!content) throw new Error('模型未返回任何内容');

    const parsed = JSON.parse(extractJson(content));
    if (!Array.isArray(parsed.chartPoints)) {
      throw new Error('模型返回的数据格式不正确（缺失 chartPoints）');
    }
    const result = { ...parsed, bazi: Array.isArray(parsed.bazi) && parsed.bazi.length ? parsed.bazi : bazi.pillars };

    saveSubmission(input, bazi, meta, 'ok', result, null, geo);
    return result;
  } catch (err) {
    console.error('分析失败:', err);
    saveSubmission(input, bazi, meta, 'error', null, err.message, geo);
    throw err;
  }
};

// 提交生成任务：排盘 → 立即返回 jobId → 后台调用模型 → 入库
app.post('/api/analyze', (req, res) => {
  const { name = '', gender, birthDate, birthTime = '12:00', birthPlace = '', pastEvents = [], gps = null } = req.body || {};

  if (!birthDate || !gender) {
    return res.status(400).json({ error: '缺少必填字段：出生日期或性别' });
  }

  // 清洗过往大事：仅保留合法年份，最多 10 条
  const cleanEvents = (Array.isArray(pastEvents) ? pastEvents : [])
    .filter(e => e && /^\d{4}$/.test(String(e.year)))
    .slice(0, 10)
    .map(e => ({
      year: String(e.year),
      fortune: e.fortune === '凶' ? '凶' : '吉',
      text: typeof e.text === 'string' ? e.text.slice(0, 50) : '',
    }));

  // 未配置模型 Key 时直接拒绝，不返回演示数据
  if (!MODEL_API_KEY) {
    return res.status(503).json({ error: '服务维护中：模型接口尚未配置，请稍后再试' });
  }

  // 服务端重新排盘，保证数据可信
  let bazi;
  try {
    bazi = computeBazi(birthDate, birthTime, gender);
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }

  const jobId = `job_${Date.now()}_${nextJobSeq++}`;
  jobs.set(jobId, { status: 'pending', createdAt: Date.now() });
  // 清理 1 小时前的任务
  for (const [id, job] of jobs) {
    if (Date.now() - job.createdAt > 3600_000) jobs.delete(id);
  }

  // 取真实访客 IP：网关在前的环境优先取 X-Forwarded-For 首个地址
  const clientIp = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip || '';
  // 清洗 GPS 坐标：仅接受合法范围内的数值
  const cleanGps = gps && Number.isFinite(Number(gps.lat)) && Number.isFinite(Number(gps.lng))
    && Math.abs(Number(gps.lat)) <= 90 && Math.abs(Number(gps.lng)) <= 180
    ? { lat: Number(gps.lat), lng: Number(gps.lng), accuracy: Math.max(0, Number(gps.accuracy) || 0) }
    : null;

  const meta = { ip: clientIp, ua: req.headers['user-agent'] || '' };
  runAnalysis({ name, gender, birthDate, birthTime, birthPlace, pastEvents: cleanEvents, gps: cleanGps }, bazi, meta)
    .then(result => jobs.set(jobId, { status: 'done', result, createdAt: Date.now() }))
    .catch(err => jobs.set(jobId, { status: 'error', error: err.message || '服务器内部错误', createdAt: Date.now() }));

  res.status(202).json({ jobId });
});

// 轮询任务结果
app.get('/api/analyze/result/:jobId', (req, res) => {
  const job = jobs.get(req.params.jobId);
  if (!job) {
    return res.status(404).json({ error: '任务不存在或已过期，请重新提交' });
  }
  if (job.status === 'pending') {
    return res.json({ status: 'pending' });
  }
  if (job.status === 'error') {
    return res.status(500).json({ error: job.error });
  }
  res.json({ status: 'done', ...job.result });
});

// ---------- 后台管理 ----------
const requireAdmin = (req, res, next) => {
  if (!ADMIN_TOKEN) {
    return res.status(503).json({ error: '后台管理未启用：请在环境变量中配置 ADMIN_TOKEN' });
  }
  if ((req.headers.authorization || '') !== `Bearer ${ADMIN_TOKEN}`) {
    return res.status(401).json({ error: '口令错误或未授权' });
  }
  next();
};

// 列表（不含完整结果，避免响应过大）
app.get('/api/admin/submissions', requireAdmin, (req, res) => {
  const rows = loadRows()
    .sort((a, b) => b.id - a.id)
    .slice(0, 500)
    .map(({ id, created_at, name, gender, birth_date, birth_time, birth_place, pillars, status, error, ip, geo }) =>
      ({ id, created_at, name, gender, birth_date, birth_time, birth_place, pillars: pillars || [], status, error, ip, geo: geo || null }));
  res.json(rows);
});

// 统计概览 + 服务端配置状态（Key 脱敏，仅用于确认是否生效）
app.get('/api/admin/stats', requireAdmin, (req, res) => {
  const rows = loadRows();
  const todayStr = new Date().toLocaleString('sv-SE').slice(0, 10); // YYYY-MM-DD
  const byStatus = {};
  rows.forEach(r => { byStatus[r.status] = (byStatus[r.status] || 0) + 1; });
  const lastId = rows.reduce((m, r) => Math.max(m, r.id || 0), 0);
  const lastRow = rows.find(r => r.id === lastId);

  res.json({
    total: rows.length,
    today: rows.filter(r => (r.created_at || '').startsWith(todayStr)).length,
    byStatus,
    lastAt: lastRow ? lastRow.created_at : null,
    server: {
      modelName: MODEL_NAME,
      modelBaseUrl: MODEL_BASE_URL,
      // 脱敏显示，仅用于确认配置是否生效
      apiKeyConfigured: !!MODEL_API_KEY,
      apiKeyMasked: MODEL_API_KEY ? `${MODEL_API_KEY.slice(0, 3)}••••${MODEL_API_KEY.slice(-4)}` : null,
    },
  });
});

// 详情（含完整结果）
app.get('/api/admin/submissions/:id', requireAdmin, (req, res) => {
  const row = loadRows().find(r => r.id === Number(req.params.id));
  if (!row) return res.status(404).json({ error: '记录不存在' });
  res.json(row);
});

// 删除记录
app.delete('/api/admin/submissions/:id', requireAdmin, (req, res) => {
  const rows = loadRows();
  const id = Number(req.params.id);
  if (!rows.some(r => r.id === id)) return res.status(404).json({ error: '记录不存在' });
  fs.writeFileSync(dbFile, JSON.stringify(rows.filter(r => r.id !== id)), 'utf8');
  res.json({ ok: true });
});

// ---------- 静态资源（生产模式：托管 dist） ----------
const distDir = path.join(ROOT, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  // SPA 兜底（不用通配路由，兼容 Express 5）
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api/')) {
      return res.sendFile(path.join(distDir, 'index.html'));
    }
    next();
  });
}

app.listen(PORT, () => {
  console.log(`✦ 人生K线服务已启动: http://localhost:${PORT}`);
  console.log(`  模型接口: ${MODEL_API_KEY ? '已配置 (' + MODEL_NAME + ')' : '未配置（/api/analyze 将返回 503）'}`);
  console.log(`  后台管理: ${ADMIN_TOKEN ? '已启用，访问 /#admin' : '未启用（缺少 ADMIN_TOKEN）'}`);
});

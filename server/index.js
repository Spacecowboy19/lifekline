import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { computeBazi } from './bazi.js';
import { SYSTEM_INSTRUCTION, buildUserPrompt, extractJson } from './prompt.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

// 加载 .env（Node 20.6+ 内置，无需 dotenv）
try {
  process.loadEnvFile(path.join(ROOT, '.env'));
} catch {
  // .env 不存在时忽略，使用系统环境变量
}

const PORT = Number(process.env.PORT) || 8787;
const MODEL_API_KEY = process.env.MODEL_API_KEY || '';
const MODEL_BASE_URL = (process.env.MODEL_BASE_URL || 'https://max.openai365.top/v1').replace(/\/+$/, '');
const MODEL_NAME = process.env.MODEL_NAME || 'gemini-3-pro-preview';
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';

// ---------- SQLite 存储（Node 内置 node:sqlite，零外部依赖） ----------
// DATA_DIR 可指向平台挂载的持久磁盘（如 Render Disk 的 /var/data），默认项目内 data/
const dataDir = process.env.DATA_DIR || path.join(ROOT, 'data');
fs.mkdirSync(dataDir, { recursive: true });
const db = new DatabaseSync(path.join(dataDir, 'submissions.db'));
db.exec(`
  CREATE TABLE IF NOT EXISTS submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    name TEXT,
    gender TEXT,
    birth_date TEXT,
    birth_time TEXT,
    birth_place TEXT,
    pillars TEXT,
    dayun TEXT,
    result TEXT,
    status TEXT,
    error TEXT,
    ip TEXT,
    user_agent TEXT
  )
`);

const insertSubmission = db.prepare(`
  INSERT INTO submissions (name, gender, birth_date, birth_time, birth_place, pillars, dayun, result, status, error, ip, user_agent)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

// ---------- Express ----------
const app = express();
app.use(express.json({ limit: '2mb' }));

// 生成接口：排盘 → 调模型（或演示兜底）→ 入库 → 返回
app.post('/api/analyze', async (req, res) => {
  const { name = '', gender, birthDate, birthTime = '12:00', birthPlace = '' } = req.body || {};

  if (!birthDate || !gender) {
    return res.status(400).json({ error: '缺少必填字段：出生日期或性别' });
  }

  const meta = { ip: req.ip || '', ua: req.headers['user-agent'] || '' };
  let bazi = null;

  const save = (status, result, error) => {
    try {
      const info = insertSubmission.run(
        name, gender, birthDate, birthTime, birthPlace,
        bazi ? JSON.stringify(bazi.pillars) : '[]',
        bazi ? JSON.stringify(bazi.daYunList) : '[]',
        result ? JSON.stringify(result) : null,
        status, error || null, meta.ip, meta.ua
      );
      return info.lastInsertRowid;
    } catch (e) {
      console.error('入库失败:', e);
      return null;
    }
  };

  try {
    // 服务端重新排盘，保证数据可信
    bazi = computeBazi(birthDate, birthTime, gender);

    let result;
    let status = 'ok';

    if (!MODEL_API_KEY) {
      // 未配置模型 Key 时返回演示数据，便于部署前后联调
      const mock = JSON.parse(fs.readFileSync(path.join(ROOT, 'mock-data.json'), 'utf8'));
      result = { ...mock, bazi: bazi.pillars };
      status = 'demo';
    } else {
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
            { role: 'user', content: buildUserPrompt({ name, gender, birthDate, birthTime, birthPlace }, bazi) }
          ],
          temperature: 0.7,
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
      result = { ...parsed, bazi: Array.isArray(parsed.bazi) && parsed.bazi.length ? parsed.bazi : bazi.pillars };
    }

    const id = save(status, result, null);
    res.json({ ...result, _meta: { id, mode: status } });
  } catch (err) {
    console.error('分析失败:', err);
    save('error', null, err.message);
    res.status(500).json({ error: err.message || '服务器内部错误' });
  }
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
  const rows = db.prepare(`
    SELECT id, created_at, name, gender, birth_date, birth_time, birth_place, pillars, status, error, ip
    FROM submissions ORDER BY id DESC LIMIT 500
  `).all();
  res.json(rows.map(r => ({ ...r, pillars: JSON.parse(r.pillars || '[]') })));
});

// 统计概览 + 服务端配置状态（Key 脱敏，仅用于确认是否生效）
app.get('/api/admin/stats', requireAdmin, (req, res) => {
  const total = db.prepare('SELECT COUNT(*) AS c FROM submissions').get().c;
  const today = db.prepare("SELECT COUNT(*) AS c FROM submissions WHERE date(created_at) = date('now', 'localtime')").get().c;
  const byStatus = {};
  db.prepare('SELECT status, COUNT(*) AS c FROM submissions GROUP BY status').all()
    .forEach(r => { byStatus[r.status] = r.c; });
  const last = db.prepare('SELECT created_at FROM submissions ORDER BY id DESC LIMIT 1').get();

  res.json({
    total,
    today,
    byStatus,
    lastAt: last ? last.created_at : null,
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
  const row = db.prepare('SELECT * FROM submissions WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: '记录不存在' });
  res.json({
    ...row,
    pillars: JSON.parse(row.pillars || '[]'),
    dayun: JSON.parse(row.dayun || '[]'),
    result: row.result ? JSON.parse(row.result) : null,
  });
});

// 删除记录
app.delete('/api/admin/submissions/:id', requireAdmin, (req, res) => {
  const info = db.prepare('DELETE FROM submissions WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: '记录不存在' });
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
  console.log(`  模型接口: ${MODEL_API_KEY ? '已配置 (' + MODEL_NAME + ')' : '未配置（演示模式）'}`);
  console.log(`  后台管理: ${ADMIN_TOKEN ? '已启用，访问 /#admin' : '未启用（缺少 ADMIN_TOKEN）'}`);
});

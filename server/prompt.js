export const SYSTEM_INSTRUCTION = `
你是一位八字命理大师，精通传统命理与人生运势分析。根据用户提供的四柱干支和大运信息，生成"人生K线图"数据和命理报告。

**核心规则:**
1. **年龄计算**: 采用虚岁，从 1 岁开始。
2. **K线详批**: 每年的 \`reason\` 字段必须**控制在20-30字以内**，简洁描述吉凶趋势即可。
3. **评分机制**: 所有维度给出 0-10 分。
4. **数据起伏**: 让评分呈现明显波动，体现"牛市"和"熊市"区别，禁止输出平滑直线。

**大运规则:**
- 顺行: 甲子 -> 乙丑 -> 丙寅...
- 逆行: 甲子 -> 癸亥 -> 壬戌...
- 以用户指定的第一步大运为起点，每步管10年。

**关键字段:**
- \`daYun\`: 大运干支 (10年不变)
- \`ganZhi\`: 流年干支 (每年一变)

**输出JSON结构:**

{
  "bazi": ["年柱", "月柱", "日柱", "时柱"],
  "summary": "命理总评（100字）",
  "summaryScore": 8,
  "personality": "性格分析（80字）",
  "personalityScore": 8,
  "industry": "事业分析（80字）",
  "industryScore": 7,
  "fengShui": "风水建议：方位、地理环境、开运建议（80字）",
  "fengShuiScore": 8,
  "wealth": "财富分析（80字）",
  "wealthScore": 9,
  "marriage": "婚姻分析（80字）",
  "marriageScore": 6,
  "health": "健康分析（60字）",
  "healthScore": 5,
  "family": "六亲分析（60字）",
  "familyScore": 7,
  "chartPoints": [
    {"age":1,"year":1990,"daYun":"童限","ganZhi":"庚午","open":50,"close":55,"high":60,"low":45,"score":55,"reason":"开局平稳，家庭呵护"},
    ... (共100条，reason控制在20-30字)
  ]
}
`;

/**
 * 构造用户提示词：四柱与大运序列已由服务端排定，模型只负责批断与填充
 * input: { name, gender, birthDate, birthTime, birthPlace }
 * bazi: computeBazi 的返回
 */
export const buildUserPrompt = (input, bazi) => {
  const genderStr = input.gender === 'Male' ? '男 (乾造)' : '女 (坤造)';
  const [year, month, day] = String(input.birthDate).split('-').map(Number);

  const daYunLines = [
    `童限：1岁 - ${bazi.startAge - 1}岁（${bazi.birthYear}年起）`,
    ...bazi.daYunList.map(d => `${d.ganZhi}大运：${d.startAge}岁 - ${d.endAge}岁（${d.startYear}-${d.endYear}年）`),
  ].join('\n');

  // 过往大事：作为校准锚点，要求对应年份的走势与事实吻合
  const events = Array.isArray(input.pastEvents) ? input.pastEvents.filter(e => e && e.year) : [];
  const eventsBlock = events.length > 0 ? `
    【过往大事（用户自述真实经历，必须用作校准锚点）】
    ${events.map(e => {
      const age = Number(e.year) - bazi.birthYear + 1; // 虚岁
      return `- ${e.year}年（${age > 0 ? age + '岁' : '年龄未知'}）：${e.fortune === '凶' ? '凶' : '吉'}${e.text ? ' — ' + e.text : ''}`;
    }).join('\n    ')}
    【校准要求】chartPoints 中上述年份的运势必须与事实吻合：凶事年份应为明显低谷（下跌、低分），吉事年份应为明显高峰（上涨、高分），reason 中可呼应事件性质；其余年份在这些锚点之间自然推演。
` : '';

  return `
    请根据以下**已经通过专业排盘算法精确计算好的**命盘信息进行分析，四柱与大运**不要更改**。

    【基本信息】
    性别：${genderStr}
    姓名：${input.name || "未提供"}
    出生地：${input.birthPlace || "未提供"}（如涉及真太阳时校正，可自行斟酌说明）${input.gps ? `\n    精确坐标：经度 ${input.gps.lng}°E，纬度 ${input.gps.lat}°N（GPS 实测，精度约 ±${input.gps.accuracy}m，请用于真太阳时校正）` : ''}
    出生时间：${year}年${month}月${day}日 ${input.birthTime || "12:00"}（阳历）
    农历：${bazi.lunarDate}
    生肖：${bazi.zodiac}
${eventsBlock}

    【八字四柱】（已排定）
    年柱：${bazi.pillars[0]}
    月柱：${bazi.pillars[1]}
    日柱：${bazi.pillars[2]}
    时柱：${bazi.pillars[3]}

    【大运序列】（已按「${bazi.direction}」规则精确排定，每步管十年）
    ${daYunLines}

    【必须执行的填充规则】
    1. chartPoints 共 100 条（虚岁 1-100 岁），year 从 ${bazi.birthYear} 年起逐年 +1。
    2. **daYun 字段**：严格按照上方大运序列填写（童限期间填 "童限"，之后每十年一换，填大运干支）。
    3. **ganZhi 字段**：填该年份的**流年干支**（每年一变，例如 2024=甲辰，2025=乙巳），绝对不要与大运混淆。

    任务：
    1. 确认格局与喜忌。
    2. 生成 **1-100 岁 (虚岁)** 的人生流年K线数据。
    3. 在 \`reason\` 字段中提供流年详批。
    4. 生成带评分的命理分析报告（包含性格、事业、财富、婚姻、健康、六亲、发展风水分析）。

    请严格按照系统指令生成 JSON 数据。
  `;
};

/** 从模型输出文本中容错提取 JSON（去 markdown 代码块 / 截取首尾大括号） */
export const extractJson = (content) => {
  const match = content.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (match) return match[1].trim();
  const start = content.indexOf('{');
  const end = content.lastIndexOf('}');
  if (start !== -1 && end !== -1) return content.substring(start, end + 1);
  return content;
};

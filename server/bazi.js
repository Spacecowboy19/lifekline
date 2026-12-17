import { Solar } from 'lunar-javascript';

const YANG_STEMS = ['甲', '丙', '戊', '庚', '壬'];
const STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];

/** 按六十甲子顺序推算下一（或上一）干支 */
const nextGanZhi = (ganZhi, forward) => {
  const step = forward ? 1 : -1;
  const stem = STEMS[(STEMS.indexOf(ganZhi.charAt(0)) + step + 10) % 10];
  const branch = BRANCHES[(BRANCHES.indexOf(ganZhi.charAt(1)) + step + 12) % 12];
  return stem + branch;
};

/**
 * 由出生阳历日期时间排盘：四柱、生肖、农历、起运虚岁、大运方向与大运序列（补足到100岁）
 * gender: 'Male' | 'Female'
 */
export const computeBazi = (birthDate, birthTime, gender) => {
  const [year, month, day] = String(birthDate).split('-').map(Number);
  const [hour, minute] = String(birthTime || '12:00').split(':').map(Number);

  if (!year || !month || !day) {
    throw new Error('出生日期格式不正确');
  }

  const solar = Solar.fromYmdHms(year, month, day, hour || 0, minute || 0, 0);
  const lunar = solar.getLunar();
  const eightChar = lunar.getEightChar();

  const pillars = [eightChar.getYear(), eightChar.getMonth(), eightChar.getDay(), eightChar.getTime()];

  // 大运方向：阳男 / 阴女顺行，阴男 / 阳女逆行
  const isYangYear = YANG_STEMS.includes(pillars[0].charAt(0));
  const isMale = gender === 'Male';
  const isForward = isMale ? isYangYear : !isYangYear;

  // getYun: 1 = 男, 0 = 女；DaYun 序列已按顺逆规则排好
  const yun = eightChar.getYun(isMale ? 1 : 0);
  const daYuns = yun.getDaYun();

  // daYuns[0] 为童限，之后每步管 10 年；startAge 为虚岁
  const daYunList = daYuns.slice(1).map(d => ({
    ganZhi: d.getGanZhi(),
    startAge: d.getStartAge(),
    endAge: d.getEndAge(),
    startYear: d.getStartYear(),
    endYear: d.getEndYear(),
  }));

  // 库一般只排 9 步左右，按六十甲子顺序补足到 100 岁
  while (daYunList.length > 0 && daYunList[daYunList.length - 1].endAge < 100) {
    const last = daYunList[daYunList.length - 1];
    daYunList.push({
      ganZhi: nextGanZhi(last.ganZhi, isForward),
      startAge: last.endAge + 1,
      endAge: last.endAge + 10,
      startYear: last.endYear + 1,
      endYear: last.endYear + 10,
    });
  }

  return {
    pillars,
    zodiac: lunar.getYearShengXiao(),
    lunarDate: `${lunar.getYearInChinese()}年${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`,
    birthYear: year,
    startAge: daYunList.length > 0 ? daYunList[0].startAge : 1,
    direction: isForward ? '顺行' : '逆行',
    daYunList,
  };
};

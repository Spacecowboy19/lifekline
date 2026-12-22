import React, { useState, useMemo } from 'react';
import { UserInput, Gender, PastEvent } from '../types';
import { computeBazi, getHourBranch } from '../utils/bazi';
import { Loader2, Sparkles, MapPin, Clock, CalendarDays, Plus, Trash2, History, LocateFixed } from 'lucide-react';

interface BaziFormProps {
  onSubmit: (data: UserInput) => void;
  isLoading: boolean;
}

const PILLAR_LABELS = ['年柱', '月柱', '日柱', '时柱'];
const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: CURRENT_YEAR - 1900 + 1 }, (_, i) => CURRENT_YEAR - i);
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

const pad = (n: number | string) => String(n).padStart(2, '0');

const BaziForm: React.FC<BaziFormProps> = ({ onSubmit, isLoading }) => {
  const [formData, setFormData] = useState({
    name: '',
    gender: Gender.MALE,
    birthYear: '',
    birthMonth: '',
    birthDay: '',
    birthHour: '',
    birthMinute: '',
    timeUnknown: false,
    birthPlace: '',
  });
  const [pastEvents, setPastEvents] = useState<PastEvent[]>([]);
  const [formErrors, setFormErrors] = useState<{ name?: string, birthDate?: string, birthTime?: string, birthPlace?: string }>({});
  const [locating, setLocating] = useState(false);
  const [locateMsg, setLocateMsg] = useState<string | null>(null);
  const [gps, setGps] = useState<{ lat: number, lng: number, accuracy: number } | null>(null);

  // GPS 定位：浏览器授权 → 获取经纬度 → 反解析省市 → 填入所在地
  const handleLocate = () => {
    if (!navigator.geolocation) {
      setLocateMsg('当前浏览器不支持定位');
      return;
    }
    setLocating(true);
    setLocateMsg(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        // 记录完整 GPS 数据（6 位小数 ≈ 0.1 米级 + 精度半径）
        setGps({
          lat: Number(latitude.toFixed(6)),
          lng: Number(longitude.toFixed(6)),
          accuracy: Math.round(accuracy || 0),
        });
        let place = '';
        try {
          // 免费客户端反解析接口（bigdatacloud，无需 Key）
          const resp = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=zh`);
          const data = await resp.json();
          const parts = [data.principalSubdivision, data.city, data.locality].filter(Boolean);
          place = [...new Set(parts)].join('');
        } catch { /* 反解析失败则只填坐标 */ }
        const coord = `${longitude.toFixed(6)}°E, ${latitude.toFixed(6)}°N`;
        setFormData(prev => ({ ...prev, birthPlace: place || `(${coord})` }));
        setLocating(false);
        setLocateMsg(place ? '定位成功' : '已记录坐标（城市解析失败）');
      },
      (err) => {
        setLocating(false);
        setLocateMsg(err.code === 1 ? '已拒绝定位授权，请手动输入' : '定位失败，请手动输入');
      },
      { timeout: 10000, maximumAge: 60000 }
    );
  };

  const birthDate = formData.birthYear && formData.birthMonth && formData.birthDay
    ? `${formData.birthYear}-${pad(formData.birthMonth)}-${pad(formData.birthDay)}`
    : '';
  const birthTime = formData.birthHour !== '' && formData.birthMinute !== ''
    ? `${pad(formData.birthHour)}:${pad(formData.birthMinute)}`
    : '';

  // 当月天数（联动年月，自动处理闰月）
  const daysInMonth = useMemo(() => {
    if (!formData.birthYear || !formData.birthMonth) return 31;
    return new Date(Number(formData.birthYear), Number(formData.birthMonth), 0).getDate();
  }, [formData.birthYear, formData.birthMonth]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    // 手动修改所在地时清除已定位的 GPS，避免地址与坐标不一致
    if (name === 'birthPlace') setGps(null);
    setFormData((prev) => {
      const next = { ...prev, [name]: value };
      // 日期超出当月天数时自动收敛（如 2 月 31 日 → 28/29 日）
      if ((name === 'birthYear' || name === 'birthMonth') && next.birthDay) {
        const maxDay = new Date(Number(next.birthYear || CURRENT_YEAR), Number(next.birthMonth || 1), 0).getDate();
        if (Number(next.birthDay) > maxDay) next.birthDay = String(maxDay);
      }
      return next;
    });
    setFormErrors(prev => ({ ...prev, [name]: undefined, birthDate: undefined }));
  };

  // 过往大事
  const addEvent = () => {
    if (pastEvents.length >= 10) return;
    setPastEvents([...pastEvents, { year: '', fortune: '吉', text: '' }]);
  };
  const removeEvent = (index: number) => {
    setPastEvents(pastEvents.filter((_, i) => i !== index));
  };
  const updateEvent = (index: number, patch: Partial<PastEvent>) => {
    setPastEvents(pastEvents.map((ev, i) => i === index ? { ...ev, ...patch } : ev));
  };

  // 实时命盘预览：日期时间填写完整后自动排盘
  const preview = useMemo(() => {
    if (!birthDate) return null;
    const time = formData.timeUnknown ? '12:00' : birthTime;
    if (!time) return null;
    try {
      return computeBazi(birthDate, time, formData.gender);
    } catch {
      return null;
    }
  }, [birthDate, birthTime, formData.timeUnknown, formData.gender]);

  // 当前所选时间对应的时辰
  const hourBranch = useMemo(() => {
    if (formData.timeUnknown) return '午';
    if (formData.birthHour === '') return null;
    return getHourBranch(Number(formData.birthHour));
  }, [formData.birthHour, formData.timeUnknown]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const errors: typeof formErrors = {};
    if (!formData.name.trim()) errors.name = '请输入姓名';
    if (!birthDate) errors.birthDate = '请选择完整的出生年月日';
    if (!formData.timeUnknown && !birthTime) errors.birthTime = '请选择出生时间，或勾选「时辰不详」';
    if (!formData.birthPlace.trim()) errors.birthPlace = '请填写或定位所在地';

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    onSubmit({
      name: formData.name.trim(),
      gender: formData.gender,
      birthDate,
      birthTime: formData.timeUnknown ? '12:00' : birthTime,
      birthPlace: formData.birthPlace,
      gps,
      pastEvents: pastEvents.filter(ev => ev.year),
    });
  };

  const inputClass = (hasError?: string) =>
    `w-full px-3 py-2.5 border rounded-lg outline-none bg-white transition-all text-stone-800 ${hasError
      ? 'border-red-400 bg-red-50'
      : 'border-stone-300 focus:ring-2 focus:ring-amber-700/40 focus:border-amber-700'
    }`;

  return (
    <div className="w-full max-w-lg bg-[#fffdf8] p-8 rounded-2xl shadow-xl shadow-stone-900/10 border border-stone-200">
      <div className="text-center mb-8">
        <div className="inline-flex items-center justify-center w-12 h-12 bg-[#9d2235] text-[#f5efe0] rounded-md shadow-md mb-4 font-serif-sc font-bold text-2xl select-none">
          排
        </div>
        <h2 className="text-3xl font-serif-sc font-bold text-stone-900 tracking-widest mb-2">八字排盘</h2>
        <p className="text-stone-500 text-sm">输入生辰信息，自动换算四柱与大运</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">

        {/* Name & Gender */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1.5">姓名 <span className="text-[#9d2235]">*</span></label>
            <input
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              className={inputClass(formErrors.name)}
              placeholder="姓名（必填）"
            />
            {formErrors.name && <p className="text-red-500 text-xs mt-1">{formErrors.name}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1.5">性别</label>
            <div className="flex bg-stone-100 rounded-lg p-1 border border-stone-200">
              <button
                type="button"
                onClick={() => setFormData({ ...formData, gender: Gender.MALE })}
                className={`flex-1 py-1.5 rounded-md text-xs font-medium transition ${formData.gender === Gender.MALE
                    ? 'bg-stone-900 text-[#e8c96a] shadow-sm'
                    : 'text-stone-500 hover:text-stone-700'
                  }`}
              >
                乾造 (男)
              </button>
              <button
                type="button"
                onClick={() => setFormData({ ...formData, gender: Gender.FEMALE })}
                className={`flex-1 py-1.5 rounded-md text-xs font-medium transition ${formData.gender === Gender.FEMALE
                    ? 'bg-stone-900 text-[#e8c96a] shadow-sm'
                    : 'text-stone-500 hover:text-stone-700'
                  }`}
              >
                坤造 (女)
              </button>
            </div>
          </div>
        </div>

        {/* Birth Info */}
        <div className="bg-amber-50/60 p-4 rounded-xl border border-amber-200/60">
          <div className="flex items-center gap-2 mb-3 text-amber-900 text-sm font-bold">
            <CalendarDays className="w-4 h-4" />
            <span>生辰信息 (必填)</span>
          </div>

          {/* 年月日下拉直选（移动端友好） */}
          <div className="mb-4">
            <label className="block text-xs font-bold text-stone-600 mb-1">出生日期 (阳历)</label>
            <div className="grid grid-cols-3 gap-2">
              <select
                name="birthYear"
                value={formData.birthYear}
                onChange={handleChange}
                className={inputClass(formErrors.birthDate)}
              >
                <option value="">年</option>
                {YEARS.map(y => <option key={y} value={y}>{y}年</option>)}
              </select>
              <select
                name="birthMonth"
                value={formData.birthMonth}
                onChange={handleChange}
                className={inputClass(formErrors.birthDate)}
              >
                <option value="">月</option>
                {MONTHS.map(m => <option key={m} value={m}>{m}月</option>)}
              </select>
              <select
                name="birthDay"
                value={formData.birthDay}
                onChange={handleChange}
                className={inputClass(formErrors.birthDate)}
              >
                <option value="">日</option>
                {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(d => <option key={d} value={d}>{d}日</option>)}
              </select>
            </div>
            {formErrors.birthDate && <p className="text-red-500 text-xs mt-1">{formErrors.birthDate}</p>}
          </div>

          {/* 时分下拉直选 */}
          <div className="mb-4">
            <label className="block text-xs font-bold text-stone-600 mb-1">
              <Clock className="w-3 h-3 inline mr-1" />
              出生时间 {hourBranch && <span className="text-amber-800 font-normal">({hourBranch}时)</span>}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <select
                name="birthHour"
                value={formData.birthHour}
                onChange={handleChange}
                disabled={formData.timeUnknown}
                className={`${inputClass(formErrors.birthTime)} disabled:bg-stone-100 disabled:text-stone-400`}
              >
                <option value="">时</option>
                {HOURS.map(h => <option key={h} value={h}>{pad(h)}时</option>)}
              </select>
              <select
                name="birthMinute"
                value={formData.birthMinute}
                onChange={handleChange}
                disabled={formData.timeUnknown}
                className={`${inputClass(formErrors.birthTime)} disabled:bg-stone-100 disabled:text-stone-400`}
              >
                <option value="">分</option>
                {MINUTES.map(m => <option key={m} value={m}>{pad(m)}分</option>)}
              </select>
            </div>
            {formErrors.birthTime && <p className="text-red-500 text-xs mt-1">{formErrors.birthTime}</p>}
          </div>

          <label className="flex items-center gap-2 text-xs text-stone-500 mb-4 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={formData.timeUnknown}
              onChange={(e) => setFormData({ ...formData, timeUnknown: e.target.checked })}
              className="rounded border-stone-300 text-amber-700 focus:ring-amber-700/40"
            />
            出生时辰不详（按午时 12:00 排盘）
          </label>

          <div>
            <label className="block text-xs font-bold text-stone-600 mb-1">
              <MapPin className="w-3 h-3 inline mr-1" />
              所在地 <span className="text-[#9d2235]">*</span> <span className="font-normal text-stone-400">(地域格局，用于真太阳时)</span>
            </label>
            <input
              type="text"
              name="birthPlace"
              value={formData.birthPlace}
              onChange={handleChange}
              placeholder="如: 上海 / 四川成都，或点击下方按钮定位"
              className={inputClass(formErrors.birthPlace)}
            />
            {formErrors.birthPlace && <p className="text-red-500 text-xs mt-1">{formErrors.birthPlace}</p>}
            {gps && (
              <p className="text-[11px] text-green-700 bg-green-50 border border-green-200 rounded px-2 py-1 mt-1.5 font-mono">
                📍 已定位：{gps.lng}°E, {gps.lat}°N（精度 ±{gps.accuracy}m）
              </p>
            )}
            <button
              type="button"
              onClick={handleLocate}
              disabled={locating}
              className="w-full mt-2 flex items-center justify-center gap-2 py-2.5 rounded-lg bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white text-sm font-bold shadow-md transition-all hover:shadow-lg active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {locating ? <Loader2 className="w-4 h-4 animate-spin" /> : <LocateFixed className="w-4 h-4" />}
              {locating ? '定位中，请稍候…' : '定位当前位置'}
            </button>
            {locateMsg && <p className="text-xs text-stone-400 mt-1.5 text-center">{locateMsg}</p>}
          </div>
        </div>

        {/* 过往大事（选填，校准预测） */}
        <div className="bg-stone-50 p-4 rounded-xl border border-stone-200">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 text-stone-700 text-sm font-bold">
              <History className="w-4 h-4" />
              <span>过往大事 <span className="font-normal text-stone-400 text-xs">(选填，提高准确度)</span></span>
            </div>
            <button
              type="button"
              onClick={addEvent}
              disabled={pastEvents.length >= 10}
              className="flex items-center gap-1 text-xs font-bold text-amber-800 hover:text-amber-900 disabled:text-stone-300"
            >
              <Plus className="w-3.5 h-3.5" /> 添加
            </button>
          </div>
          {pastEvents.length === 0 && (
            <p className="text-xs text-stone-400 leading-relaxed">
              如：某年升学 / 结婚 / 升职 / 伤病 / 破财等。提供的真实经历越多，AI 推演的走势越贴合您的人生。
            </p>
          )}
          <div className="space-y-2">
            {pastEvents.map((ev, i) => (
              <div key={i} className="bg-white border border-stone-200 rounded-lg p-2.5 space-y-2">
                {/* 第一行：年份 + 吉凶 + 删除 */}
                <div className="flex gap-2 items-center">
                  <select
                    value={ev.year}
                    onChange={(e) => updateEvent(i, { year: e.target.value })}
                    className={`${inputClass()} flex-1 min-w-0`}
                  >
                    <option value="">选择年份</option>
                    {YEARS.map(y => <option key={y} value={y}>{y}年</option>)}
                  </select>
                  <div className="flex bg-stone-100 rounded-lg p-0.5 border border-stone-200 shrink-0">
                    {(['吉', '凶'] as const).map(f => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => updateEvent(i, { fortune: f })}
                        className={`px-3 py-1.5 rounded-md text-xs font-bold transition ${ev.fortune === f
                          ? f === '吉' ? 'bg-green-600 text-white shadow-sm' : 'bg-red-600 text-white shadow-sm'
                          : 'text-stone-400 hover:text-stone-600'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeEvent(i)}
                    className="p-1.5 text-stone-300 hover:text-red-600 shrink-0"
                    title="删除"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                {/* 第二行：事件描述 */}
                <input
                  type="text"
                  value={ev.text || ''}
                  onChange={(e) => updateEvent(i, { text: e.target.value })}
                  placeholder="事件描述（可选），如：升学 / 结婚 / 升职 / 伤病"
                  maxLength={30}
                  className={inputClass()}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Live Bazi Preview */}
        {preview && (
          <div className="bg-stone-900 rounded-xl p-5 border border-amber-900/40 shadow-inner">
            <div className="flex justify-between items-center mb-3">
              <span className="text-xs font-bold text-[#e8c96a] tracking-widest">命盘预览 · 自动排定</span>
              <span className="text-[10px] text-stone-400">{preview.lunarDate} · 生肖属{preview.zodiac}</span>
            </div>
            <div className="grid grid-cols-4 gap-2 mb-3">
              {preview.pillars.map((pillar, i) => (
                <div key={i} className="text-center bg-stone-800/60 rounded-lg py-2 border border-stone-700/60">
                  <div className="text-[10px] text-stone-400 mb-0.5">{PILLAR_LABELS[i]}</div>
                  <div className="text-lg font-serif-sc font-bold text-[#f5efe0] tracking-widest">{pillar}</div>
                </div>
              ))}
            </div>
            <div className="flex justify-between text-[11px] text-stone-400">
              <span>起运：<span className="text-amber-200/90 font-bold">{preview.startAge} 岁（虚岁）</span></span>
              <span>首步大运：<span className="text-amber-200/90 font-bold">{preview.daYunList[0]?.ganZhi || '-'}</span></span>
              <span>排向：<span className="text-amber-200/90 font-bold">{preview.direction}</span></span>
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="w-full bg-gradient-to-r from-stone-900 to-stone-800 hover:from-black hover:to-stone-900 text-[#e8c96a] font-bold py-3.5 rounded-xl shadow-lg transform transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2 tracking-widest"
        >
          {isLoading ? (
            <>
              <Loader2 className="animate-spin h-5 w-5" />
              <span>大师推演中，请稍候…</span>
            </>
          ) : (
            <>
              <Sparkles className="h-5 w-5" />
              <span>生成人生排盘</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
};

export default BaziForm;

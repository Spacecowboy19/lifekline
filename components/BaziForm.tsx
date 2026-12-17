import React, { useState, useMemo } from 'react';
import { UserInput, Gender } from '../types';
import { computeBazi, getHourBranch } from '../utils/bazi';
import { Loader2, Sparkles, MapPin, Clock, Settings, CalendarDays } from 'lucide-react';

interface BaziFormProps {
  onSubmit: (data: UserInput) => void;
  isLoading: boolean;
}

const PILLAR_LABELS = ['年柱', '月柱', '日柱', '时柱'];

const BaziForm: React.FC<BaziFormProps> = ({ onSubmit, isLoading }) => {
  const [formData, setFormData] = useState({
    name: '',
    gender: Gender.MALE,
    birthDate: '',
    birthTime: '',
    timeUnknown: false,
    birthPlace: '',
    modelName: 'gemini-3-pro-preview',
    apiBaseUrl: 'https://max.openai365.top/v1',
    apiKey: '',
  });

  const [formErrors, setFormErrors] = useState<{ birthDate?: string, birthTime?: string, modelName?: string, apiBaseUrl?: string, apiKey?: string }>({});

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setFormErrors(prev => ({ ...prev, [name]: undefined }));
  };

  // 实时命盘预览：日期时间填写完整后自动排盘
  const preview = useMemo(() => {
    if (!formData.birthDate) return null;
    const time = formData.timeUnknown ? '12:00' : formData.birthTime;
    if (!time) return null;
    try {
      return computeBazi(formData.birthDate, time, formData.gender);
    } catch {
      return null;
    }
  }, [formData.birthDate, formData.birthTime, formData.timeUnknown, formData.gender]);

  // 当前所选时间对应的时辰
  const hourBranch = useMemo(() => {
    if (formData.timeUnknown) return '午';
    if (!formData.birthTime) return null;
    const hour = parseInt(formData.birthTime.split(':')[0]);
    return Number.isNaN(hour) ? null : getHourBranch(hour);
  }, [formData.birthTime, formData.timeUnknown]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const errors: typeof formErrors = {};
    if (!formData.birthDate) errors.birthDate = '请选择出生日期';
    if (!formData.timeUnknown && !formData.birthTime) errors.birthTime = '请选择出生时间，或勾选「时辰不详」';
    if (!formData.modelName.trim()) errors.modelName = '请输入模型名称';
    if (!formData.apiBaseUrl.trim()) errors.apiBaseUrl = '请输入 API Base URL';
    if (!formData.apiKey.trim()) errors.apiKey = '请输入 API Key';

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    onSubmit({
      name: formData.name,
      gender: formData.gender,
      birthDate: formData.birthDate,
      birthTime: formData.timeUnknown ? '12:00' : formData.birthTime,
      birthPlace: formData.birthPlace,
      modelName: formData.modelName,
      apiBaseUrl: formData.apiBaseUrl,
      apiKey: formData.apiKey,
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
            <label className="block text-sm font-medium text-stone-700 mb-1.5">姓名 <span className="text-stone-400 text-xs">(可选)</span></label>
            <input
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              className={inputClass()}
              placeholder="姓名"
            />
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

          <div className="grid grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">出生日期 (阳历)</label>
              <input
                type="date"
                name="birthDate"
                required
                min="1900-01-01"
                max="2100-12-31"
                value={formData.birthDate}
                onChange={handleChange}
                className={inputClass(formErrors.birthDate)}
              />
              {formErrors.birthDate && <p className="text-red-500 text-xs mt-1">{formErrors.birthDate}</p>}
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">
                <Clock className="w-3 h-3 inline mr-1" />
                出生时间 {hourBranch && <span className="text-amber-800 font-normal">({hourBranch}时)</span>}
              </label>
              <input
                type="time"
                name="birthTime"
                disabled={formData.timeUnknown}
                value={formData.birthTime}
                onChange={handleChange}
                className={`${inputClass(formErrors.birthTime)} disabled:bg-stone-100 disabled:text-stone-400`}
              />
              {formErrors.birthTime && <p className="text-red-500 text-xs mt-1">{formErrors.birthTime}</p>}
            </div>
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
              出生地 <span className="font-normal text-stone-400">(可选，用于真太阳时参考)</span>
            </label>
            <input
              type="text"
              name="birthPlace"
              value={formData.birthPlace}
              onChange={handleChange}
              placeholder="如: 上海 / 四川成都"
              className={inputClass()}
            />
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

        {/* API Configuration Section */}
        <div className="bg-stone-50 p-4 rounded-xl border border-stone-200">
          <div className="flex items-center gap-2 mb-3 text-stone-700 text-sm font-bold">
            <Settings className="w-4 h-4" />
            <span>模型接口设置 (必填)</span>
          </div>
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">使用模型</label>
              <input
                type="text"
                name="modelName"
                value={formData.modelName}
                onChange={handleChange}
                placeholder="gemini-3-pro-preview"
                className={`${inputClass(formErrors.modelName)} text-xs font-mono`}
              />
              {formErrors.modelName && <p className="text-red-500 text-xs mt-1">{formErrors.modelName}</p>}
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">API Base URL</label>
              <input
                type="text"
                name="apiBaseUrl"
                value={formData.apiBaseUrl}
                onChange={handleChange}
                placeholder="https://max.openai365.top/v1"
                className={`${inputClass(formErrors.apiBaseUrl)} text-xs font-mono`}
              />
              {formErrors.apiBaseUrl && <p className="text-red-500 text-xs mt-1">{formErrors.apiBaseUrl}</p>}
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">API Key</label>
              <input
                type="password"
                name="apiKey"
                value={formData.apiKey}
                onChange={handleChange}
                placeholder="sk-... （输入 demo 可离线体验）"
                className={`${inputClass(formErrors.apiKey)} text-xs font-mono`}
              />
              {formErrors.apiKey && <p className="text-red-500 text-xs mt-1">{formErrors.apiKey}</p>}
            </div>
          </div>
        </div>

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
              <span>生成人生K线</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
};

export default BaziForm;

import { isEn } from './i18n.js';

// 以本地时区计算日期键，如 2026-11-02
export function dayKey(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function formatDuration(ms, en = isEn()) {
  const totalMin = Math.max(0, Math.floor(ms / 60000));
  const d = Math.floor(totalMin / 1440), h = Math.floor((totalMin % 1440) / 60), m = totalMin % 60;
  if (en) {
    if (d > 0) return h > 0 ? `${d}d ${h}h` : `${d}d`;
    if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
    return `${m}m`;
  }
  if (d > 0) return h > 0 ? `${d} 天 ${h} 小时` : `${d} 天`;
  if (h > 0) return m > 0 ? `${h} 小时 ${m} 分钟` : `${h} 小时`;
  return `${m} 分钟`;
}

/** 毫秒级实时平稳时长，拆为主体与毫秒尾段便于等宽排版与 60fps 局部更新 */
export function formatLiveStreak(ms, en = isEn()) {
  const safe = Math.max(0, Math.floor(ms));
  const milli = safe % 1000;
  const totalSec = Math.floor(safe / 1000);
  const sec = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const min = totalMin % 60;
  const totalHr = Math.floor(totalMin / 60);
  const hr = totalHr % 24;
  const days = Math.floor(totalHr / 24);
  const p2 = (n) => String(n).padStart(2, '0');
  const p3 = (n) => String(n).padStart(3, '0');
  const hms = `${p2(hr)}:${p2(min)}:${p2(sec)}`;
  const main = days > 0 ? (en ? `${days}d ${hms}` : `${days} 天 ${hms}`) : hms;
  return { main, ms: `.${p3(milli)}`, days };
}

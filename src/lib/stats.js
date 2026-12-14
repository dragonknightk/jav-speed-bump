import { dayKey } from './time.js';
import { REASONS } from './reasons.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;

/** 对数阶梯永久里程碑（前期密、后期稳；90 天后每 +30 天无限延展） */
export const MILESTONES = [
  { key: '1h', ms: 1 * HOUR, label: '1 小时', labelEn: '1h' },
  { key: '6h', ms: 6 * HOUR, label: '6 小时', labelEn: '6h' },
  { key: '1d', ms: 1 * DAY, label: '1 天', labelEn: '1d' },
  { key: '3d', ms: 3 * DAY, label: '3 天', labelEn: '3d' },
  { key: '7d', ms: 7 * DAY, label: '7 天', labelEn: '7d' },
  { key: '14d', ms: 14 * DAY, label: '14 天', labelEn: '14d' },
  { key: '30d', ms: 30 * DAY, label: '30 天', labelEn: '30d' },
  { key: '60d', ms: 60 * DAY, label: '60 天', labelEn: '60d' },
  { key: '90d', ms: 90 * DAY, label: '90 天', labelEn: '90d' },
];

export function byDay(logs, days = 30, now = Date.now()) {
  const out = [];
  const counts = new Map();
  for (const l of logs) counts.set(dayKey(l.ts), (counts.get(dayKey(l.ts)) || 0) + 1);
  const d = new Date(now);
  d.setHours(12, 0, 0, 0);
  for (let i = days - 1; i >= 0; i--) {
    const k = dayKey(d.getTime() - i * DAY);
    out.push({ key: k, label: k.slice(5), count: counts.get(k) || 0 });
  }
  return out;
}

export function byHour(logs) {
  const out = Array.from({ length: 24 }, (_, hr) => ({ key: hr, label: String(hr), count: 0 }));
  for (const l of logs) out[new Date(l.ts).getHours()].count++;
  return out;
}

export function byReason(logs, { reviewedOnly = false } = {}) {
  const src = reviewedOnly ? logs.filter((l) => l.completed || Boolean(l.reason)) : logs;
  const out = REASONS.map((r) => ({ key: r.key, label: r.label, count: 0 }));
  let unknown = 0;
  for (const l of src) {
    const r = out.find((x) => x.key === l.reason);
    if (r) r.count++; else unknown++;
  }
  out.push({ key: null, label: '未选择', count: unknown });
  return out;
}

/**
 * 单条拦截记录的当前状态：completed（已完成解题）/ in_progress（解题中）/ walked_away（中途离开）。
 * 传入 activeIds（当前存活的 gate.html 对应 logId 集合）时实时判定；否则回退到 1 小时阈值。
 */
export function logStatus(log, now = Date.now(), activeIds = null) {
  if (log.completed) return 'completed';
  if (activeIds instanceof Set) {
    return activeIds.has(log.id) ? 'in_progress' : 'walked_away';
  }
  return now - log.ts > 3600000 ? 'walked_away' : 'in_progress';
}

/** 当前连续未触发时长 & 最长纪录（毫秒）。since 为开始统计的时间（如安装时间） */
export function streaks(logs, now = Date.now(), since = null) {
  const ts = logs.map((l) => l.ts).sort((a, b) => a - b);
  const start = since ?? ts[0] ?? now;
  const current = ts.length ? now - ts[ts.length - 1] : now - start;
  let longest = current;
  let prev = start;
  for (const t of ts) { longest = Math.max(longest, t - prev); prev = t; }
  return { current, longest };
}

/** 计算当前平稳时长所处里程碑区间、进度（0..1）以及历史上已永久点亮的阶梯 */
export function milestoneProgress(currentMs, longestMs = currentMs) {
  const cur = Math.max(0, currentMs);
  const best = Math.max(cur, longestMs || 0);
  let achieved = null;
  let next = null;
  let prevMs = 0;

  for (const m of MILESTONES) {
    if (cur >= m.ms) {
      achieved = m;
      prevMs = m.ms;
    } else {
      next = m;
      break;
    }
  }
  if (!next) {
    const step = 30 * DAY;
    const block = Math.floor(cur / step);
    const prevDays = block * 30;
    const nextDays = (block + 1) * 30;
    prevMs = prevDays * DAY;
    achieved = prevDays === 90
      ? MILESTONES[MILESTONES.length - 1]
      : { key: `${prevDays}d`, ms: prevMs, label: `${prevDays} 天`, labelEn: `${prevDays}d` };
    next = { key: `${nextDays}d`, ms: nextDays * DAY, label: `${nextDays} 天`, labelEn: `${nextDays}d` };
  }

  const span = Math.max(1, next.ms - prevMs);
  const pct = Math.max(0, Math.min(1, (cur - prevMs) / span));
  const milestones = MILESTONES.map((m) => ({
    ...m,
    unlocked: best >= m.ms,
    active: cur >= m.ms,
    current: m.key === next.key,
  }));
  const unlockedCount = milestones.filter((m) => m.unlocked).length;
  return {
    achieved,
    next,
    pct,
    remainingMs: Math.max(0, next.ms - cur),
    milestones,
    unlockedCount,
  };
}

/** 追踪窗口内（最多近 30 天，不超过安装以来的真实天数）零触发平稳天数 */
export function cleanDays(logs, days = 30, now = Date.now(), since = null) {
  const series = byDay(logs, days, now);
  const startKey = since ? dayKey(since) : null;
  const tracked = startKey ? series.filter((d) => d.key >= startKey) : series;
  const win = tracked.length ? tracked : series.slice(-1);
  const clean = win.filter((d) => d.count === 0).length;
  return { clean, total: win.length };
}

export function summary(logs, now = Date.now(), activeIds = null) {
  const today = dayKey(now);
  const weekAgo = now - 7 * DAY;
  const doneWithMs = logs.filter((l) => l.completed && l.puzzleMs);
  let completed = 0;
  let inProgress = 0;
  let walkedAway = 0;
  for (const l of logs) {
    const st = logStatus(l, now, activeIds);
    if (st === 'completed') completed++;
    else if (st === 'in_progress') inProgress++;
    else walkedAway++;
  }
  return {
    total: logs.length,
    today: logs.filter((l) => dayKey(l.ts) === today).length,
    week: logs.filter((l) => l.ts >= weekAgo).length,
    completed,
    inProgress,
    walkedAway,
    avgPuzzleMin: doneWithMs.length ? doneWithMs.reduce((s, l) => s + l.puzzleMs, 0) / doneWithMs.length / 60000 : 0,
  };
}

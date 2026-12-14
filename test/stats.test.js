import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byDay, byHour, byReason, streaks, cleanDays, milestoneProgress, MILESTONES, summary, logStatus } from '../src/lib/stats.js';
import { formatDuration, formatLiveStreak } from '../src/lib/time.js';

const HOUR = 3600000, DAY = 24 * HOUR;
const now = new Date(2026, 10, 2, 20, 0, 0).getTime();
const logs = [
  { ts: now - 3 * DAY, reason: 'bored', completed: true, puzzleMs: 9 * 60000 },
  { ts: now - 1 * DAY, reason: 'stress', completed: true, puzzleMs: 7 * 60000 },
  { ts: now - 2 * HOUR, reason: 'bored', completed: false },
];

test('byDay / byHour / byReason', () => {
  const d = byDay(logs, 7, now);
  assert.equal(d.length, 7);
  assert.equal(d.reduce((s, x) => s + x.count, 0), 3);
  assert.equal(d[6].count, 1);
  assert.equal(byHour(logs)[18].count, 1);
  const r = byReason(logs);
  assert.equal(r.find((x) => x.key === 'bored').count, 2);
});

test('streaks', () => {
  const s = streaks(logs, now, now - 10 * DAY);
  assert.equal(s.current, 2 * HOUR);
  assert.equal(s.longest, 7 * DAY);
  assert.equal(streaks([], now, now - DAY).current, DAY);
});

test('summary', () => {
  const s = summary(logs, now);
  assert.equal(s.total, 3);
  assert.equal(s.today, 1);
  assert.equal(s.completed, 2);
  assert.equal(s.inProgress, 0);
  assert.equal(s.walkedAway, 1);
  assert.equal(s.avgPuzzleMin, 8);
});

test('实时活跃标签口径：进行中 vs 中途离开 0 延迟区分，诱因复盘不被稀释', () => {
  const mixed = [
    { id: 'a', ts: now - 3 * DAY, reason: 'bored', completed: true, puzzleMs: 6 * 60000 },
    { id: 'b', ts: now - 60000, reason: null, completed: false }, // 1 分钟前刚开且仍在做题
    { id: 'c', ts: now - 30000, reason: null, completed: false }, // 30 秒前开但已关页离开
  ];
  const active = new Set(['b']);
  assert.equal(logStatus(mixed[0], now, active), 'completed');
  assert.equal(logStatus(mixed[1], now, active), 'in_progress');
  assert.equal(logStatus(mixed[2], now, active), 'walked_away');

  const sm = summary(mixed, now, active);
  assert.equal(sm.total, 3);
  assert.equal(sm.completed, 1);
  assert.equal(sm.inProgress, 1);
  assert.equal(sm.walkedAway, 1);
  assert.equal(sm.completed + sm.inProgress + sm.walkedAway, sm.total);

  // reviewedOnly 只计入已完成或已选诱因记录，不被中途离开稀释
  const reviewed = byReason(mixed, { reviewedOnly: true });
  assert.equal(reviewed.find((x) => x.key === 'bored').count, 1);
  assert.equal(reviewed.find((x) => x.key === null).count, 0);
});

test('formatDuration 整天/整小时省略多余零尾', () => {
  assert.equal(formatDuration(17 * DAY, false), '17 天');
  assert.equal(formatDuration(17 * DAY, true), '17d');
  assert.equal(formatDuration(17 * DAY + 3 * HOUR, false), '17 天 3 小时');
  assert.equal(formatDuration(3 * HOUR, false), '3 小时');
  assert.equal(formatDuration(3 * HOUR, true), '3h');
  assert.equal(formatDuration(3 * HOUR + 15 * 60000, false), '3 小时 15 分钟');
  assert.equal(formatDuration(45 * 60000, false), '45 分钟');
});

test('formatLiveStreak 毫秒级等宽分段格式化（中英双语）', () => {
  assert.deepEqual(formatLiveStreak(0, false), { main: '00:00:00', ms: '.000', days: 0 });
  assert.deepEqual(formatLiveStreak(1 * HOUR + 48 * 60000 + 32482, false), { main: '01:48:32', ms: '.482', days: 0 });
  assert.deepEqual(formatLiveStreak(3 * DAY + 14 * HOUR + 22 * 60000 + 9007, false), { main: '3 天 14:22:09', ms: '.007', days: 3 });
  assert.deepEqual(formatLiveStreak(3 * DAY + 14 * HOUR + 22 * 60000 + 9007, true), { main: '3d 14:22:09', ms: '.007', days: 3 });
});

test('milestoneProgress 对数阶梯进度、永久点亮保留与超 90 天延展', () => {
  // 1. 起步期（30 分钟 -> 1h 阶梯 50%）
  const p0 = milestoneProgress(30 * 60000, 30 * 60000);
  assert.equal(p0.achieved, null);
  assert.equal(p0.next.key, '1h');
  assert.ok(Math.abs(p0.pct - 0.5) < 1e-6);
  assert.equal(p0.unlockedCount, 0);

  // 2. 单次失手后：当前回到 10 分钟，但历史最长 12 天点亮的 5 枚永久里程碑不熄灭
  const pSlip = milestoneProgress(10 * 60000, 12 * DAY);
  assert.equal(pSlip.achieved, null);
  assert.equal(pSlip.next.key, '1h');
  assert.equal(pSlip.unlockedCount, 5); // 1h, 6h, 1d, 3d, 7d
  assert.ok(pSlip.milestones.slice(0, 5).every((m) => m.unlocked));
  assert.ok(pSlip.milestones.slice(5).every((m) => !m.unlocked));

  // 3. 超过 90 天按每 +30 天无限延展（105 天 -> 90d..120d 区间 50%）
  const pBeyond = milestoneProgress(105 * DAY, 105 * DAY);
  assert.equal(pBeyond.achieved.key, '90d');
  assert.equal(pBeyond.next.key, '120d');
  assert.ok(Math.abs(pBeyond.pct - 0.5) < 1e-6);
  assert.equal(pBeyond.unlockedCount, MILESTONES.length);
});

test('cleanDays 按安装后真实天数计算零触发平稳天数（不虚报 30/30）', () => {
  // 刚安装当天且 0 触发 -> 1/1
  assert.deepEqual(cleanDays([], 30, now, now), { clean: 1, total: 1 });
  // 安装 5 天（含今天共 6 个日历日），其中 2 天有触发 -> 4/6
  const cd6 = cleanDays(logs, 30, now, now - 5 * DAY);
  assert.equal(cd6.total, 6);
  assert.equal(cd6.clean, 3); // 3d ago, 1d ago, today(2h ago) = 3 trigger days -> 3 clean days
  // 安装超过 30 天 -> 满 30 天窗口，3 天触发 -> 27/30
  assert.deepEqual(cleanDays(logs, 30, now, now - 60 * DAY), { clean: 27, total: 30 });
});

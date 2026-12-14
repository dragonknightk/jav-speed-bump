import { h } from './ui/h.js';
import { getLogs, getActiveGateLogIds } from '../lib/storage.js';
import { byDay, byHour, byReason, streaks, cleanDays, milestoneProgress, summary, logStatus } from '../lib/stats.js';
import { reasonText } from '../lib/reasons.js';
import { formatDuration, formatLiveStreak, dayKey } from '../lib/time.js';
import { t, isEn, toggleLang, onLangChange } from '../lib/i18n.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, text) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (text !== undefined) el.textContent = text;
  return el;
};

function barChart(data, { width = 720, height = 180, labelEvery = 1, alignRight = false, highlight } = {}) {
  const W = Math.max(260, Math.round(width));
  const H = height;
  const padL = 24;
  const padR = alignRight ? 16 : 8;
  const padB = 22;
  const padT = 16;
  const max = Math.max(1, ...data.map((d) => d.count));
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img' });
  const ticks = Math.min(max, 4);
  for (let i = 0; i <= ticks; i++) {
    const v = Math.round((max * i) / ticks);
    const y = H - padB - ((H - padB - padT) * v) / max;
    svg.append(
      s('line', { x1: padL, x2: W - padR, y1: y, y2: y, class: 'grid' }),
      s('text', { x: padL - 6, y: y + 4, 'text-anchor': 'end' }, String(v)),
    );
  }
  const innerW = W - padL - padR;
  const bw = innerW / data.length;
  data.forEach((d, i) => {
    const isToday = Boolean(highlight && highlight(d));
    const bh = ((H - padB - padT) * d.count) / max;
    const x = padL + i * bw + bw * 0.16;
    const rect = s('rect', {
      x,
      y: H - padB - bh,
      width: Math.max(bw * 0.68, 2),
      height: Math.max(bh, 0),
      rx: 2,
      class: 'bar',
    });
    rect.append(s('title', {}, `${d.label}: ${d.count}`));
    svg.append(rect);
    if (d.count) {
      svg.append(s('text', { x: x + bw * 0.34, y: H - padB - bh - 4, 'text-anchor': 'middle', class: 'val' }, String(d.count)));
    }
    const showLabel = alignRight
      ? (data.length - 1 - i) % labelEvery === 0
      : i % labelEvery === 0;
    if (showLabel) {
      svg.append(s('text', {
        x: x + bw * 0.34,
        y: H - 5,
        'text-anchor': 'middle',
        class: isToday ? 'today-lbl' : '',
      }, d.label));
    }
  });
  return svg;
}

function hBarChart(data) {
  const nonZero = data.filter((d) => d.count > 0).sort((a, b) => b.count - a.count);
  if (!nonZero.length) {
    return h('div', { class: 'muted small' }, t('暂无复盘记录', 'No reviewed records yet'));
  }
  const max = Math.max(1, ...nonZero.map((d) => d.count));
  const total = nonZero.reduce((a, d) => a + d.count, 0) || 1;
  return h('div', { class: 'hbar-list' }, ...nonZero.map((d) => {
    const pct = (d.count / max) * 100;
    const lbl = d.key ? reasonText(d.key) : t('未选择', 'Unlogged');
    const val = t(`${d.count} 次 (${Math.round((d.count / total) * 100)}%)`, `${d.count} (${Math.round((d.count / total) * 100)}%)`);
    return h('div', { class: 'hbar-row' },
      h('span', { class: 'hbar-lbl', title: lbl }, lbl),
      h('div', { class: 'hbar-track' }, h('div', { class: 'hbar-fill', style: `width:${pct.toFixed(1)}%` })),
      h('span', { class: 'hbar-val' }, val));
  }));
}

function kindBadge(l) {
  if (l.kind === 'steam') return h('span', { class: 'tag' }, 'Steam');
  if (l.kind === 'keyword') return h('span', { class: 'tag' }, t('搜索词', 'Search'));
  return h('span', { class: 'tag' }, t('网站', 'Site'));
}

function renderMilestoneWall(container, mp) {
  container.replaceChildren(
    h('div', { class: 'ms-grid' }, ...mp.milestones.map((m) => {
      const cls = 'ms-pill' + (m.unlocked ? ' unlocked' : '') + (m.current ? ' current' : '');
      const mark = m.unlocked ? '✓' : (m.current ? '→' : '·');
      const label = isEn() ? m.labelEn : m.label;
      return h('div', { class: cls },
        h('span', { class: 'ms-mark' }, mark),
        h('span', { class: 'ms-lbl' }, label));
    })),
  );
}

let rafId = 0;
let liveTicker = null;
let redrawCharts = null;

function stopLive() {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

function startLive() {
  stopLive();
  if (!liveTicker || document.hidden) return;
  const step = () => {
    if (document.hidden || !liveTicker) {
      rafId = 0;
      return;
    }
    liveTicker();
    rafId = requestAnimationFrame(step);
  };
  liveTicker();
  rafId = requestAnimationFrame(step);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopLive();
  else startLive();
});

if (typeof ResizeObserver !== 'undefined') {
  let lastW = 0;
  new ResizeObserver(() => {
    const dailyEl = document.getElementById('daily');
    if (!dailyEl || !redrawCharts) return;
    const w = Math.round(dailyEl.clientWidth);
    if (w && Math.abs(w - lastW) >= 4) {
      lastW = w;
      redrawCharts();
    }
  }).observe(document.getElementById('daily'));
}

document.getElementById('langBtn').addEventListener('click', toggleLang);
onLangChange(() => init());

async function init() {
  stopLive();
  liveTicker = null;

  document.title = t('数据统计 · 色情减速带', 'Statistics · JAV Speed Bump');
  document.getElementById('langBtn').textContent = isEn() ? '中文' : 'EN';
  document.getElementById('pageTitle').textContent = t('数据统计与复盘', 'Statistics & Review');
  document.getElementById('optLink').textContent = t('防护设置', 'Settings');
  document.getElementById('msTitle').textContent = t('永久里程碑', 'Permanent Milestones');
  document.getElementById('msSub').textContent = t('达成即永久点亮', 'Unlocked milestones stay lit');
  document.getElementById('dailyTitle').textContent = t('近 30 天触发趋势', 'Last 30 Days Triggers');
  document.getElementById('hourlyTitle').textContent = t('高发时段分布（24 小时）', 'Triggers by Hour (0–23h)');
  document.getElementById('reasonTitle').textContent = t('触发诱因占比', 'Triggers by Reason');
  document.getElementById('recentTitle').textContent = t('近期应对记录', 'Recent Activity');
  document.getElementById('recentSub').textContent = t('最近 20 条 · 不展示具体网址', 'Latest 20 · URLs hidden');

  const [logsAll, activeIds, { installedAt }] = await Promise.all([
    getLogs(),
    getActiveGateLogIds().catch(() => new Set()),
    chrome.storage.local.get('installedAt'),
  ]);
  const logs = logsAll.filter((l) => !l.unlock);
  const initNow = Date.now();
  let since = installedAt;
  if (!since) { since = logs[0]?.ts ?? initNow; await chrome.storage.local.set({ installedAt: since }); }
  const st = streaks(logs, initNow, since);
  const streakOrigin = initNow - st.current;
  const longestBase = st.longest;
  const cd = cleanDays(logs, 30, initNow, since);
  const sm = summary(logs, initNow, activeIds);

  const heroMainEl = h('span', { class: 'live-main', id: 'heroLiveMain' }, '00:00:00');
  const heroMsEl = h('span', { class: 'live-ms', id: 'heroLiveMs' }, '.000');
  const heroFillEl = h('div', { class: 'hero-fill', id: 'heroFill' });
  const heroNextEl = h('span');
  const heroPctEl = h('span');
  const longestValEl = h('div', { class: 'n' }, formatDuration(longestBase));
  const longestSubEl = h('div', { class: 'sub' });
  const msContainer = document.getElementById('milestones');
  const msCountEl = document.getElementById('msCount');

  const managedSub = sm.total === 0
    ? t('暂无触发记录', 'No triggers recorded')
    : t(
      `${sm.completed} 次完成题组 · ${sm.walkedAway} 次主动停下${sm.inProgress ? ` · ${sm.inProgress} 次进行中` : ''}`,
      `${sm.completed} completed · ${sm.walkedAway} stepped away${sm.inProgress ? ` · ${sm.inProgress} active` : ''}`,
    );

  const avgSub = sm.completed > 0
    ? t(`基于 ${sm.completed} 次完成题组`, `Across ${sm.completed} completed sessions`)
    : t('完成解题后统计', 'Tracked after first session');

  const cleanLabel = cd.total >= 30
    ? t('近 30 天平稳天数', 'Clean Days (30d)')
    : t(`近 ${cd.total} 天平稳天数`, `Clean Days (${cd.total}d)`);

  document.getElementById('cards').replaceChildren(
    h('div', { class: 'stat hero' },
      h('div', { class: 'label' }, t('当前已平稳保持', 'Current Clean Streak')),
      h('div', { class: 'hero-live', 'aria-live': 'off' }, heroMainEl, heroMsEl),
      h('div', {},
        h('div', { class: 'hero-track' }, heroFillEl),
        h('div', { class: 'hero-meta' }, heroNextEl, heroPctEl))),
    h('div', { class: 'stat' },
      h('div', { class: 'label' }, t('历史最长平稳', 'Longest Streak')),
      longestValEl,
      longestSubEl),
    h('div', { class: 'stat' },
      h('div', { class: 'label' }, cleanLabel),
      h('div', { class: 'n' }, t(`${cd.clean} / ${cd.total} 天`, `${cd.clean} / ${cd.total}d`)),
      h('div', { class: 'sub' }, t(`零触发占比 ${Math.round((cd.clean / cd.total) * 100)}%`, `${Math.round((cd.clean / cd.total) * 100)}% trigger-free`))),
    h('div', { class: 'stat' },
      h('div', { class: 'label' }, t('累计稳住次数', 'Urges Managed')),
      h('div', { class: 'n' }, t(`${sm.total} 次`, `${sm.total}`)),
      h('div', { class: 'sub' }, managedSub)),
    h('div', { class: 'stat' },
      h('div', { class: 'label' }, t('平均专注用时', 'Avg Focus Time')),
      h('div', { class: 'n' }, sm.avgPuzzleMin > 0 ? t(`${sm.avgPuzzleMin.toFixed(1)} 分钟`, `${sm.avgPuzzleMin.toFixed(1)} min`) : '-'),
      h('div', { class: 'sub' }, avgSub)),
  );

  let lastMilestoneSig = null;
  let lastMinuteKey = -1;
  liveTicker = () => {
    const now = Date.now();
    const curMs = Math.max(0, now - streakOrigin);
    const bestMs = Math.max(longestBase, curMs);
    const live = formatLiveStreak(curMs);
    heroMainEl.textContent = live.main;
    heroMsEl.textContent = live.ms;

    const mp = milestoneProgress(curMs, bestMs);
    heroFillEl.style.width = `${(mp.pct * 100).toFixed(2)}%`;
    heroPctEl.textContent = `${(mp.pct * 100).toFixed(1)}%`;

    const sig = `${mp.achieved?.key || 'start'}:${mp.next.key}:${mp.unlockedCount}`;
    if (sig !== lastMilestoneSig) {
      lastMilestoneSig = sig;
      msCountEl.textContent = `${mp.unlockedCount} / ${mp.milestones.length}`;
      renderMilestoneWall(msContainer, mp);
    }

    const minKey = Math.floor(curMs / 60000);
    if (minKey !== lastMinuteKey) {
      lastMinuteKey = minKey;
      const nextLbl = isEn() ? mp.next.labelEn : mp.next.label;
      heroNextEl.textContent = t(
        `下一阶 ${nextLbl} · 还差 ${formatDuration(mp.remainingMs)}`,
        `Next ${nextLbl} · ${formatDuration(mp.remainingMs)} left`,
      );
      longestValEl.textContent = formatDuration(bestMs);
      if (bestMs < 60000) {
        longestSubEl.textContent = t('正在累积首段平稳记录', 'Building your first streak');
      } else if (curMs >= longestBase) {
        longestSubEl.textContent = t('正在刷新纪录', 'New personal best');
      } else {
        longestSubEl.textContent = t(
          `距刷新纪录还差 ${formatDuration(bestMs - curMs)}`,
          `${formatDuration(bestMs - curMs)} to beat record`,
        );
      }
    }
  };
  startLive();

  const today = dayKey(initNow);
  const dailyData = byDay(logs, 30, initNow);
  const hourlyData = byHour(logs);
  const total30 = dailyData.reduce((acc, d) => acc + d.count, 0);
  document.getElementById('dailySub').textContent = total30 > 0
    ? t(`近 30 天共触发 ${total30} 次`, `${total30} triggers in 30 days`)
    : t('近 30 天零触发', 'Zero triggers in 30 days');

  const maxHourCount = Math.max(0, ...hourlyData.map((d) => d.count));
  if (maxHourCount > 0) {
    const peaks = hourlyData.filter((d) => d.count === maxHourCount).map((d) => `${String(d.key).padStart(2, '0')}:00`);
    document.getElementById('hourlySub').textContent = t(
      `高发时段 ${peaks.slice(0, 3).join('、')}`,
      `Peak ${peaks.slice(0, 3).join(', ')}`,
    );
  } else {
    document.getElementById('hourlySub').textContent = t('暂无时段记录', 'No hourly triggers yet');
  }

  redrawCharts = () => {
    const dailyEl = document.getElementById('daily');
    const hourlyEl = document.getElementById('hourly');
    const padX = parseFloat(getComputedStyle(dailyEl).paddingLeft) * 2 || 44;
    const w = Math.max(260, Math.round((dailyEl.clientWidth || 760) - padX));
    const narrow = w < 480;
    dailyEl.replaceChildren(barChart(dailyData, {
      width: w,
      height: narrow ? 150 : 176,
      labelEvery: narrow ? 7 : 3,
      alignRight: true,
      highlight: (d) => d.key === today,
    }));
    hourlyEl.replaceChildren(barChart(hourlyData, {
      width: w,
      height: narrow ? 140 : 158,
      labelEvery: narrow ? 4 : 1,
    }));
  };
  redrawCharts();

  const reviewedCount = logs.filter((l) => l.completed || Boolean(l.reason)).length;
  document.getElementById('reasons').replaceChildren(hBarChart(byReason(logs, { reviewedOnly: true })));
  const recUnit = reviewedCount === 1 ? 'review' : 'reviews';
  document.getElementById('reasonNote').textContent = sm.walkedAway
    ? t(`基于 ${reviewedCount} 次复盘 · ${sm.walkedAway} 次主动停下`, `${reviewedCount} ${recUnit} · ${sm.walkedAway} stepped away`)
    : t(`基于 ${reviewedCount} 次复盘`, `${reviewedCount} ${recUnit}`);

  const formatRowOutcome = (l) => {
    const status = logStatus(l, initNow, activeIds);
    if (status === 'completed') {
      return l.puzzleMs
        ? t(`专注解题 ${(l.puzzleMs / 60000).toFixed(1)} 分钟`, `Focused ${(l.puzzleMs / 60000).toFixed(1)} min`)
        : t('已完成解题', 'Completed');
    }
    if (status === 'in_progress') return t('正在冷静中', 'Cooling down');
    return t('主动停下', 'Stepped away');
  };

  const recent = [...logs].sort((a, b) => b.ts - a.ts).slice(0, 20);
  document.getElementById('recent').replaceChildren(
    h('tr', {},
      h('th', {}, t('触发时间', 'Time')),
      h('th', {}, t('类型', 'Type')),
      h('th', {}, t('触发诱因', 'Reason')),
      h('th', {}, t('应对方式', 'Outcome'))),
    ...(recent.length ? recent.map((l) => h('tr', {},
      h('td', { class: 'col-nowrap' }, new Date(l.ts).toLocaleString(isEn() ? 'en-US' : 'zh-CN', { hour12: false })),
      h('td', { class: 'col-nowrap' }, kindBadge(l)),
      h('td', { class: 'col-nowrap' }, reasonText(l.reason)),
      h('td', { class: 'col-nowrap' }, formatRowOutcome(l))))
      : [h('tr', {}, h('td', { colspan: 4, class: 'muted' }, t('暂无触发记录，继续保持平稳', 'No triggers yet—keep it up')))]));
}

init();

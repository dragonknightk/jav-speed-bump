import { getLogs } from '../lib/storage.js';
import { streaks, cleanDays, milestoneProgress } from '../lib/stats.js';
import { formatDuration, formatLiveStreak } from '../lib/time.js';
import { t } from '../lib/i18n.js';

const $ = (id) => document.getElementById(id);

const [logsRaw, { installedAt }] = await Promise.all([
  getLogs(),
  chrome.storage.local.get('installedAt'),
]);
const logs = logsRaw.filter((l) => !l.unlock);
const initNow = Date.now();
const since = installedAt ?? logs[0]?.ts ?? initNow;
const stInit = streaks(logs, initNow, since);
const streakOrigin = initNow - stInit.current;
const longestBase = stInit.longest;
const cd = cleanDays(logs, 30, initNow, since);

$('title').textContent = t('已平稳保持', 'Clean Streak');
$('statsBtn').textContent = t('数据统计', 'Stats');
$('optBtn').textContent = t('防护设置', 'Settings');

const mainEl = $('streakMain');
const msEl = $('streakMs');
const fillEl = $('msFill');
const nextEl = $('nextLabel');
const pctEl = $('pctLabel');
const shieldEl = $('shield');

let lastNextKey = null;
let lastMinuteKey = -1;
let rafId = 0;

function renderFrame() {
  const now = Date.now();
  const curMs = Math.max(0, now - streakOrigin);
  const bestMs = Math.max(longestBase, curMs);
  const live = formatLiveStreak(curMs);
  mainEl.textContent = live.main;
  msEl.textContent = live.ms;

  const mp = milestoneProgress(curMs, bestMs);
  fillEl.style.width = `${(mp.pct * 100).toFixed(2)}%`;
  pctEl.textContent = `${(mp.pct * 100).toFixed(1)}%`;

  if (mp.next.key !== lastNextKey) {
    lastNextKey = mp.next.key;
    nextEl.textContent = t(`下一阶 ${mp.next.label}`, `Next ${mp.next.labelEn}`);
  }

  const minuteKey = Math.floor(bestMs / 60000);
  if (minuteKey !== lastMinuteKey) {
    lastMinuteKey = minuteKey;
    shieldEl.textContent = t(
      `最长 ${formatDuration(bestMs)} · 近 ${cd.total} 天平稳 ${cd.clean} 天`,
      `Best ${formatDuration(bestMs)} · Clean ${cd.clean}/${cd.total}d`,
    );
  }
}

function loop() {
  if (document.hidden) {
    rafId = 0;
    return;
  }
  renderFrame();
  rafId = requestAnimationFrame(loop);
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !rafId) loop();
});

renderFrame();
if (!document.hidden) rafId = requestAnimationFrame(loop);

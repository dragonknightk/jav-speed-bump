import { h } from './ui/h.js';
import { isSteamDomain, isSteamDownloadUrl } from '../lib/blocklist.js';
import { getLogs, updateLog } from '../lib/storage.js';
import { REASONS, pickAlternatives } from '../lib/reasons.js';
import { formatDuration } from '../lib/time.js';
import { t, isEn, toggleLang, onLangChange } from '../lib/i18n.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const logId = params.get('log');
const rawTarget = location.hash.slice(1) || '';
let host = params.get('host') || '';
if (!host && rawTarget) {
  try { host = new URL(rawTarget).hostname; } catch { host = rawTarget; }
}

let currentReason = null;
let currentAlts = [];
let logsCache = [];
let entryCache = null;

function renderAlts() {
  if (!currentAlts.length) return;
  $('altPanel').hidden = false;
  $('alts').replaceChildren(...currentAlts.map((a) =>
    h('div', { class: 'alt' },
      h('span', { class: 'ico' }, a.icon),
      h('div', {},
        h('b', {}, isEn() ? a.titleEn : a.title),
        h('span', { class: 'muted small' }, isEn() ? a.detailEn : a.detail)))));
}

function showAlts() {
  currentAlts = pickAlternatives(currentReason, 3);
  renderAlts();
}

function renderPage() {
  document.title = t('冲动正在退潮 · 色情减速带', 'Urge Subsiding · JAV Speed Bump');
  $('langBtn').textContent = isEn() ? '中文' : 'EN';
  $('askTitle').textContent = t('触发诱因', 'What Triggered This?');
  $('askSub').textContent = t('可选，点选后匹配对症建议', 'Optional — tailors ideas below');
  $('altTitle').textContent = t('立刻做一件小事切换状态', 'Switch Your State Right Now');
  $('more').textContent = t('换一批建议', 'More Ideas');
  $('statsLink').textContent = t('查看数据统计', 'View Stats');
  $('close').textContent = t('关闭当前标签页', 'Close This Tab');

  const isSteam = params.get('kind') === 'steam' || entryCache?.kind === 'steam' || isSteamDomain(host) || isSteamDownloadUrl(rawTarget);

  if (isSteam) {
    $('headline').textContent = t('已稳住 Steam 冲动', 'Steam Urge Handled');
    $('what').textContent = t(
      'Steam 目标页面与客户端安装包已保持拦截',
      'Steam pages and installers stay blocked',
    );
  } else {
    $('headline').textContent = t('这一波冲动正在退潮', 'This Urge Wave Is Subsiding');
    $('what').textContent = t(
      '目标页面已保持拦截',
      'The target page remains blocked',
    );
  }

  const mins = entryCache?.puzzleMs ? Math.max(1, Math.round(entryCache.puzzleMs / 60000)) : null;
  const before = logsCache
    .filter((l) => !l.unlock && l.id !== logId && l.ts < (entryCache?.ts ?? Date.now()))
    .sort((a, b) => a.ts - b.ts);
  const last = before[before.length - 1];

  $('praise').replaceChildren(
    h('div', { class: 'praise-main' },
      h('span', {}, mins
        ? t(`已专注解题 ${mins} 分钟`, `Focused on puzzles for ${mins} min`)
        : t('已完成全部解题关卡', 'All puzzle stages completed'))),
    last
      ? h('span', { class: 'tag green' }, t(
        `此前平稳保持 ${formatDuration((entryCache?.ts ?? Date.now()) - last.ts)}`,
        `Steady for ${formatDuration((entryCache?.ts ?? Date.now()) - last.ts)} prior`,
      ))
      : h('span', { class: 'tag green' }, t('已稳住这一刻', 'Moment held steady')),
  );

  $('reasons').replaceChildren(...REASONS.map((r) => h('button', {
    class: currentReason === r.key ? 'sel' : '',
    onclick: async (e) => {
      currentReason = r.key;
      [...$('reasons').children].forEach((b) => b.classList.remove('sel'));
      e.currentTarget.classList.add('sel');
      if (logId) await updateLog(logId, { reason: r.key });
      showAlts();
    },
  }, isEn() ? r.labelEn : r.label)));

  renderAlts();
}

$('langBtn').addEventListener('click', toggleLang);
onLangChange(renderPage);

async function init() {
  logsCache = await getLogs();
  entryCache = logsCache.find((l) => l.id === logId) || null;
  if (entryCache?.reason) {
    currentReason = entryCache.reason;
  }
  currentAlts = pickAlternatives(currentReason, 3);
  renderPage();

  $('more').addEventListener('click', showAlts);
  $('close').addEventListener('click', async () => {
    const tab = await chrome.tabs.getCurrent();
    if (tab?.id !== undefined) chrome.tabs.remove(tab.id); else window.close();
  });
}

init();

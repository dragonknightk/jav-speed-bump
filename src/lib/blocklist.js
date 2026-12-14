// 默认屏蔽名单与匹配逻辑（纯函数，后台脚本和测试共用）
import { COMMUNITY_DOMAINS_RAW } from './community-domains.js';

// 成人专用顶级域（覆盖整个后缀，如 *.xxx）
export const ADULT_TLDS = ['xxx', 'porn', 'sex', 'adult'];
const ADULT_TLD_SET = new Set(ADULT_TLDS);

/** 展示域名标签：成人顶级域显示为 *.xxx，普通域名原样返回 */
export function formatDomainLabel(d) {
  return ADULT_TLD_SET.has(d) ? `*.${d}` : d;
}

// 社区库未覆盖的手工补漏域名（原扩展独有 22 域 + 中文/镜像补漏 5 域）
export const SUPPLEMENTAL_DOMAINS = [
  '91porn.com', 'onlyfans.com', 'fansly.com', 'mgstage.com', 'r18.com', 'r18.dev',
  'fc2ppvdb.com', 'javdb.io', 'javplayer.me', 'javsee.com', 'hentai-foundry.com',
  'hentai20.io', 'erogamescape.dyndns.org',
  'vikacg.com', 'cangku.moe', 'cagame.net', 'rouman5.com', 'roum29.xyz',
  'rou.pub', 'rouvb1.xyz', 'rdz4.xyz', 'static.ckslb.com',
  'hsck.net', 'afrhsck.cc', 'hscangku.com', 'pdpkkyb.fdpbxiem.com', 'tlxreog.ydfyzaqd.com',
];

// 内部内置白名单：过滤上游 category-porn 社区库误收的全年龄站点与大型综合/创作平台（用户不可见，未来同步上游库时自动生效且不影响用户手动添加）
export const BUILTIN_ALLOWLIST = [
  // 纯全年龄图站/漫画站与明显非色情误抓
  'safebooru.org', 'zerochan.net', 'booru.org', 'mangahasu.se', 'mangahome.com',
  'breasthealthinfo.com', 'vintagemedicalpictures.com', 'waterdamagesandiego.org',
  'water-and-power.com', 'ekolojik.org', 'climateone.blogspot.co.id',
  // 含大量全年龄内容的综合数字商城与创作/综合社区
  'dlsite.com', 'dlsite.com.tw', 'dlsite.jp', 'dlsitenews.com', 'dlsitestudio.com',
  'ci-en.jp', 'ci-en.net', 'melonbooks.co.jp', 'newgrounds.com', 'eyny.com',
];
const BUILTIN_ALLOWLIST_SET = new Set(BUILTIN_ALLOWLIST);

let _defaultDomains = null;
let _defaultDomainSet = null;

/** 懒加载全部内置默认屏蔽域名（顶级域 + 补漏 + 经内部白名单过滤的社区库），非查库页面零开销 */
export function getDefaultDomains() {
  if (!_defaultDomains) {
    const community = COMMUNITY_DOMAINS_RAW
      .trim()
      .split('\n')
      .filter((d) => d && !matchDomain(d, BUILTIN_ALLOWLIST_SET));
    _defaultDomains = [...new Set([...ADULT_TLDS, ...SUPPLEMENTAL_DOMAINS, ...community])];
  }
  return _defaultDomains;
}

export function getDefaultDomainSet() {
  if (!_defaultDomainSet) _defaultDomainSet = new Set(getDefaultDomains());
  return _defaultDomainSet;
}

export function hasDefaultDomain(d) {
  return getDefaultDomainSet().has(d);
}

// Steam 独立封锁模块：支持两档粒度（download: 仅客户端下载与安装页; full: 全站域名 + 搜索词）
export const STEAM_DOMAINS = [
  'steampowered.com',
  'steamcommunity.com',
  'steamstatic.com',
  'steamusercontent.com',
  'steamcdn-a.akamaihd.net',
  's.team',
  'valvesoftware.com',
  'steamgames.com',
  'steamdeck.com',
];

const STEAM_DOMAIN_SET = new Set(STEAM_DOMAINS);

export const STEAM_KEYWORDS = [
  'steam',
  'steampowered',
  'steamcommunity',
  'steamdeck',
  'steamgames',
  'valvesoftware',
  'steam下载',
  'steam官网',
  'steam安装',
  'steam客户端',
];

// 搜索关键词（高置信度黄站品牌词 + 低误伤找片词；ASCII 关键词按"整词"匹配，避免 "java" 误伤 "jav"）
export const DEFAULT_KEYWORDS = [
  'pornhub', 'hentai', 'jav', 'xvideos', 'xnxx', 'xhamster', 'nhentai', 'missav', 'jable',
  'hanime', 'rule34', 'fc2ppv', 'av女优', 'av女優', 'av在线',
  '里番', '裏番', '本子 汉化', '黄片', '成人视频', '成人影片',
  '无修正', '無修正', 'av下载', '磁力 番号', '91porn', '草榴', '色花堂',
  // JAV 站点品牌词
  'javlibrary', 'javbus', 'javdb', 'supjav', 'javhd', 'javmost', '7mmtv', 'avgle', 'netflav',
  'javhub', 'javtiful', 'javhdporn', 'javct', 'javfree', 'sukebei', 'onejav', '141jav',
  'javtrailers', 'javmenu', 'avjoy', 'njav', 'njavtv', 'javgg', 'javsee', 'fc2ppvdb', 'avple',
  'javplayer', 'highporn', 'javbangers', 'javynow', 'mgstage', 'caribbeancom', '1pondo', 'heyzo',
  'tokyo-hot', '10musume',
  // 动漫 / 本子站点品牌词
  'e-hentai', 'exhentai', 'hanime1', 'hentaihaven', 'rule34video', 'gelbooru',
  'konachan', 'sankakucomplex', 'hentai2read', 'tsumino', 'simply-hentai', '18comic', 'jmcomic',
  'wnacg', 'iwara', 'coomer', 'f95zone', 'luscious', 'hentaigasm', 'hentaimama',
  '3hentai', 'pururin', 'multporn', 'hentai-foundry', 'hentaifox', 'imhentai', 'asmhentai',
  'hentai20', 'muchohentai', 'ohentai', 'hentaicity', 'danbooru', 'xbooru',
  'nijie', 'erogamescape', 'vikacg', 'cagame',
  // 综合成人站点品牌词
  'pornhubpremium', 'redtube', 'youporn', 'tube8', 'spankbang', 'eporner', 'beeg', 'tnaflix',
  'youjizz', 'motherless', 'txxx', 'hqporner', 'porntrex', 'chaturbate', 'stripchat', 'bongacams',
  'livejasmin', 'cam4', 'myfreecams', 'brazzers', 'thisvid', 'porn300', 'xxxbunker',
  'drtuber', 'sunporno', 'fuq', 'pornone', 'tubegalore', 'ixxx', 'porndig', 'cliphunter', 'heavy-r',
  'xfreehd', 'pornpics', 'imagefap', 'manyvids', 'clips4sale', 'realitykings', 'naughtyamerica',
  'bangbros', 'mofos', 'metart', 'sxyprn', 'perfectgirls', 'noodlemagazine', 't66y', 'sehuatang',
  'xchina', 'hsex', 'rouman5',
];

export function normalizeDomain(input) {
  let s = String(input || '').trim().toLowerCase();
  if (!s) return '';
  s = s.replace(/^[a-z]+:\/\//, '');
  s = s.split(/[/?#:]/)[0];
  s = s.replace(/^\*\./, '');
  s = s.replace(/\.+$/, '');
  if (s.startsWith('www.') && s.slice(4).includes('.')) {
    s = s.slice(4);
  }
  if (!/^[a-z0-9.-]+$/.test(s)) {
    try { s = new URL('http://' + s).hostname; } catch { return ''; }
  }
  return s;
}

const DOMAIN_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const TLD_LABEL_RE = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,58}[a-z0-9])$/;

/** 严格标准多段域名（至少包含一个点号，符合 RFC 1123，拒绝裸顶级域、非法连字符与纯 IP） */
export function isValidDomain(d) {
  if (!d || typeof d !== 'string' || d.length > 253) return false;
  const labels = d.split('.');
  if (labels.length < 2) return false;
  for (const label of labels) {
    if (!DOMAIN_LABEL_RE.test(label)) return false;
  }
  return TLD_LABEL_RE.test(labels[labels.length - 1]);
}

/** 是否可安全写入 Chrome DNR requestDomains（合法标准域名，或内置合法顶级域如 xxx/porn） */
export function isDnrSafeDomain(d) {
  if (isValidDomain(d)) return true;
  return typeof d === 'string' && !d.includes('.') && TLD_LABEL_RE.test(d);
}

/** 校验用户输入的域名，返回细分原因便于精准提示 */
export function validateDomainInput(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { ok: false, reason: 'empty', domain: '' };
  if (/\s/.test(trimmed)) return { ok: false, reason: 'invalid', domain: '' };
  const domain = normalizeDomain(trimmed);
  if (!domain) return { ok: false, reason: 'invalid', domain: '' };
  if (isValidDomain(domain)) return { ok: true, domain };
  if (!domain.includes('.') && DOMAIN_LABEL_RE.test(domain)) {
    return { ok: false, reason: 'no_dot', domain };
  }
  return { ok: false, reason: 'invalid', domain };
}

/** 关键词归一化：去首尾空白、兼容全半角、统一小写、折叠连续空白 */
export function normalizeKeyword(input) {
  return String(input || '').trim().normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');
}

/** host 是否命中 domains（含子域名）。传入 Set 时按域名层级 O(labels) 查找，传入 Array 时兼容小列表 */
export function matchDomain(host, domains) {
  if (!host || !domains) return null;
  const h = host.toLowerCase().replace(/\.$/, '');
  if (domains instanceof Set) {
    if (domains.has(h)) return h;
    let idx = h.indexOf('.');
    while (idx !== -1) {
      const suffix = h.slice(idx + 1);
      if (domains.has(suffix)) return suffix;
      idx = h.indexOf('.', idx + 1);
    }
    return null;
  }
  for (const d of domains) {
    if (h === d || h.endsWith('.' + d)) return d;
  }
  return null;
}

/** 在当前生效的内置域名中搜索匹配项（同时支持片段搜索与粘贴完整网址/子域名命中主规则） */
export function searchDefaultDomains(rawQuery, removedSet = new Set(), limit = 20) {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return { items: [], total: 0, directRemoved: null };
  const norm = normalizeDomain(q);
  const allSet = getDefaultDomainSet();
  const items = [];
  const seen = new Set();
  let total = 0;
  let directRemoved = null;

  // 若输入了完整网址/子域名/主域，先检查它精确命中的内置规则（或是否已被放行）
  if (norm) {
    const matched = matchDomain(norm, allSet);
    if (matched) {
      if (removedSet.has(matched)) {
        directRemoved = matched;
      } else {
        seen.add(matched);
        items.push(matched);
        total++;
      }
    }
  }

  const terms = norm && norm !== q ? [q, norm] : [q];
  for (const d of getDefaultDomains()) {
    if (removedSet.has(d) || seen.has(d)) continue;
    if (terms.some((term) => d.includes(term))) {
      total++;
      if (items.length < limit) {
        seen.add(d);
        items.push(d);
      }
    }
  }
  return { items, total, directRemoved };
}

export function isSteamDomain(host) {
  return Boolean(matchDomain(host, STEAM_DOMAIN_SET));
}

/** 是否为 Steam 客户端安装落地页 (/about) 或安装包下载直链 */
export function isSteamDownloadUrl(url) {
  let u;
  try { u = new URL(url); } catch { return false; }
  if (!/^https?:$/.test(u.protocol)) return false;
  const host = u.hostname.toLowerCase();
  const path = u.pathname.toLowerCase();
  if ((host === 'store.steampowered.com' || host === 'steampowered.com') && /^\/about(\/|$)/.test(path)) {
    return true;
  }
  if (matchDomain(host, STEAM_DOMAINS) && (
    path.includes('/client/installer/') ||
    /\/(steamsetup\.exe|steam\.dmg|steam_latest\.deb|steam\.apk)$/i.test(path)
  )) {
    return true;
  }
  return false;
}

export function normalizeSteamMode(settings = {}) {
  if (settings.steamMode === 'download' || settings.steamMode === 'full' || settings.steamMode === 'off') {
    return settings.steamMode;
  }
  return settings.blockSteam ? 'full' : 'off';
}

const SEARCH_ENGINES = [
  { re: /^(www\.|m\.)?google\.[a-z.]+$/, params: ['q', 'oq'], path: /^\/(?:search(?:\/|$)|webhp(?:\/|$)|$)/ },
  { re: /(^|\.)bing\.com$/, params: ['q'] },
  { re: /(^|\.)baidu\.com$/, params: ['wd', 'word', 'kw', 'query'] },
  { re: /(^|\.)sogou\.com$/, params: ['query', 'keyword'] },
  { re: /(^|\.)so\.com$/, params: ['q'] },
  { re: /(^|\.)duckduckgo\.com$/, params: ['q'] },
  { re: /(^|\.)yandex\.[a-z.]+$/, params: ['text'] },
  { re: /(^|\.)search\.yahoo\.(com|co\.jp)$/, params: ['p'] },
  { re: /(^|\.)yahoo\.co\.jp$/, params: ['p'] },
  { re: /(^|\.)(x|twitter)\.com$/, params: ['q'], path: /^\/search/ },
  { re: /(^|\.)bilibili\.com$/, params: ['keyword'] },
  { re: /(^|\.)youtube\.com$/, params: ['search_query'] },
  { re: /(^|\.)reddit\.com$/, params: ['q'] },
];

/** 返回 URL 中的搜索词（若是搜索引擎），否则 null */
export function searchQueryOf(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.toLowerCase();
  const eng = SEARCH_ENGINES.find((e) => e.re.test(host));
  if (!eng) return null;
  if (eng.path && !eng.path.test(u.pathname)) return null;
  const parts = [];
  for (const p of eng.params) {
    const v = u.searchParams.get(p);
    if (v) parts.push(v);
  }
  // 部分站点把搜索词放在 hash 或路径里（如百度移动版、bing 的 SPA）
  if (u.hash.includes('=')) {
    const hp = new URLSearchParams(u.hash.slice(1).replace(/^[^?]*\?/, ''));
    for (const p of eng.params) { const v = hp.get(p); if (v) parts.push(v); }
  }
  return parts.length ? parts.join(' ') : null;
}

const isAscii = (s) => /^[\x00-\x7f]+$/.test(s);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 文本是否命中关键词。多个词用空格分隔的关键词表示"同时出现" */
export function matchKeyword(text, keywords) {
  if (!text) return null;
  const t = text.toLowerCase().normalize('NFKC');
  for (const kw of keywords) {
    const parts = kw.toLowerCase().normalize('NFKC').split(/\s+/).filter(Boolean);
    if (!parts.length) continue;
    const all = parts.every((p) => {
      if (isAscii(p)) return new RegExp(`(^|[^a-z0-9])${escapeRe(p)}($|[^a-z0-9])`).test(t);
      return t.includes(p);
    });
    if (all) return kw;
  }
  return null;
}

/**
 * 判断一个 URL 是否应当被拦截。
 * 网址访问严格匹配 domains 名单，搜索引擎查询严格匹配 keywords 名单，二者互不越界。
 * @returns {null | {kind:'domain'|'keyword'|'steam', domain:string, match:string}}
 */
export function classifyUrl(url, { domains = [], domainSet = null, keywords = [], steamMode = 'off', blockSteam = false } = {}) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.toLowerCase();
  const mode = steamMode !== 'off' ? steamMode : (blockSteam ? 'full' : 'off');

  if (mode === 'download') {
    if (isSteamDownloadUrl(url)) {
      return { kind: 'steam', domain: host, match: 'Steam Client Download' };
    }
  } else if (mode === 'full') {
    const sd = matchDomain(host, STEAM_DOMAIN_SET);
    if (sd) return { kind: 'steam', domain: host, match: sd };
  }

  const d = matchDomain(host, domainSet || domains);
  if (d) {
    if (mode === 'full' && STEAM_DOMAIN_SET.has(d)) return { kind: 'steam', domain: host, match: d };
    return { kind: 'domain', domain: host, match: d };
  }
  const q = searchQueryOf(url);
  if (q) {
    if (mode === 'full') {
      const skw = matchKeyword(q, STEAM_KEYWORDS);
      if (skw) return { kind: 'steam', domain: host, match: skw };
    }
    const kw = matchKeyword(q, keywords);
    if (kw) return { kind: 'keyword', domain: host, match: kw };
  }
  return null;
}

/** 当前生效的名单 = (默认 + 自定义) − 已移除，以及独立 Steam 封锁状态 */
export function effectiveLists(settings = {}) {
  const removedD = new Set(settings.removedDomains || []);
  const removedK = new Set((settings.removedKeywords || []).map(normalizeKeyword).filter(Boolean));
  const steamMode = normalizeSteamMode(settings);
  const blockSteam = steamMode !== 'off';
  const domainSet = new Set();
  for (const d of getDefaultDomains()) {
    if (!removedD.has(d)) domainSet.add(d);
  }
  for (const d of settings.customDomains || []) {
    if (d && !removedD.has(d)) domainSet.add(d);
  }
  if (steamMode === 'full') {
    for (const d of STEAM_DOMAINS) domainSet.add(d);
  }
  const domains = [...domainSet];
  const customK = (settings.customKeywords || []).map(normalizeKeyword).filter(Boolean);
  const keywords = [...new Set([...DEFAULT_KEYWORDS, ...customK])]
    .filter((k) => !removedK.has(k));
  return { domains, domainSet, keywords, steamMode, blockSteam };
}

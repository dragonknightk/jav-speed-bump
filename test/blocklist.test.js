import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyUrl, matchDomain, matchKeyword, searchQueryOf, normalizeDomain,
  isValidDomain, isDnrSafeDomain, validateDomainInput, normalizeKeyword,
  effectiveLists, getDefaultDomains, getDefaultDomainSet, hasDefaultDomain,
  searchDefaultDomains, ADULT_TLDS, SUPPLEMENTAL_DOMAINS, BUILTIN_ALLOWLIST, DEFAULT_KEYWORDS,
  STEAM_DOMAINS, STEAM_KEYWORDS, isSteamDomain, isSteamDownloadUrl,
} from '../src/lib/blocklist.js';

const SUPPLEMENTAL_CHECK_DOMAINS = [
  'vikacg.com', 'rou.video', 'cangku.moe', 'cagame.net', 'rdz4.xyz',
  'rou.pub', 'rouvb1.xyz', 'rouman5.com', 'roum29.xyz', 'static.ckslb.com',
  'hsck.net', 'afrhsck.cc', 'hscangku.com', 'pdpkkyb.fdpbxiem.com', 'tlxreog.ydfyzaqd.com',
];

const lists = effectiveLists({});

test('默认名单没有重复、格式正确且完整接入社区大库', () => {
  const allDefaults = getDefaultDomains();
  assert.equal(new Set(allDefaults).size, allDefaults.length);
  assert.equal(new Set(DEFAULT_KEYWORDS).size, DEFAULT_KEYWORDS.length);
  assert.ok(allDefaults.length > 6000, `期望内置域名 > 6000，实际 ${allDefaults.length}`);
  assert.ok(DEFAULT_KEYWORDS.length > 150);
  for (const d of allDefaults) {
    assert.equal(normalizeDomain(d), d, `未归一化: ${d}`);
    assert.equal(isDnrSafeDomain(d), true, `非 DNR 安全域名: ${d}`);
  }
  for (const tld of ADULT_TLDS) assert.ok(hasDefaultDomain(tld), tld);
  for (const d of SUPPLEMENTAL_DOMAINS) assert.ok(hasDefaultDomain(d), d);
  // 社区库主流站点与高频镜像均已覆盖
  for (const d of ['pornhub.com', 'missav.ai', 'missav.ws', 'missav.com', 'xvideos.com', 'jable.tv', 'netflav.com', 'supjav.com']) {
    assert.ok(hasDefaultDomain(d), `缺少常见域名: ${d}`);
  }
});

test('内部白名单层自动过滤上游误收站点与子域，且不剥夺用户手动添加权', () => {
  assert.equal(new Set(BUILTIN_ALLOWLIST).size, BUILTIN_ALLOWLIST.length);
  const suppSet = new Set(SUPPLEMENTAL_DOMAINS);
  for (const d of BUILTIN_ALLOWLIST) {
    assert.equal(normalizeDomain(d), d, `白名单未归一化: ${d}`);
    assert.equal(isValidDomain(d), true, `白名单非标准域名: ${d}`);
    assert.equal(suppSet.has(d), false, `白名单与补漏区冲突: ${d}`);
    assert.equal(hasDefaultDomain(d), false, `白名单站点不应出现在内置默认库: ${d}`);
    assert.equal(classifyUrl(`https://${d}/`, lists), null, `不应默认拦截白名单站点: ${d}`);
    assert.equal(classifyUrl(`https://www.${d}/sub/page`, lists), null, `不应默认拦截白名单子域: ${d}`);
  }
  assert.equal(searchDefaultDomains('dlsite', new Set(), 20).total, 0);
  assert.equal(searchDefaultDomains('safebooru', new Set(), 20).total, 0);
  assert.equal(searchDefaultDomains('zerochan', new Set(), 20).total, 0);

  // 用户主动加入个人黑名单时仍可正常生效
  const userBlocked = effectiveLists({ customDomains: ['dlsite.com'] });
  assert.equal(classifyUrl('https://www.dlsite.com/maniax/', userBlocked)?.kind, 'domain');
});

test('域名匹配含子域名，Set 与 Array 行为一致且不误伤相似域名', () => {
  for (const target of [lists.domainSet, lists.domains]) {
    assert.equal(matchDomain('www.pornhub.com', target), 'pornhub.com');
    assert.equal(matchDomain('cn.pornhub.com', target), 'pornhub.com');
    assert.equal(matchDomain('foo.xxx', target), 'xxx');
    assert.equal(matchDomain('sub.missav.ai.', target), 'missav.ai');
    assert.equal(matchDomain('notpornhub.com.cn', target), null);
    assert.equal(matchDomain('github.com', target), null);
    assert.equal(matchDomain('google.com', target), null);
    assert.equal(matchDomain('bilibili.com', target), null);
  }
});

test('searchDefaultDomains 支持片段搜索、完整网址归一化、已放行提示与上限截断', () => {
  // 1. 片段搜索（限制上限）
  const many = searchDefaultDomains('jav', new Set(), 20);
  assert.equal(many.items.length, 20);
  assert.ok(many.total > 20);

  // 2. 粘贴完整网址 / 子域名直接命中主规则并排首位
  const byUrl = searchDefaultDomains('https://www.missav.ai/cn/test', new Set(), 20);
  assert.equal(byUrl.items[0], 'missav.ai');
  assert.equal(byUrl.directRemoved, null);

  // 3. 顶级域命中
  const byTld = searchDefaultDomains('https://demo.xxx/page', new Set(), 20);
  assert.equal(byTld.items[0], 'xxx');

  // 4. 已放行站点不出现在活跃搜索结果中，并返回 directRemoved 提示
  const removed = new Set(['pornhub.com']);
  const hitRemoved = searchDefaultDomains('pornhub.com', removed, 20);
  assert.ok(!hitRemoved.items.includes('pornhub.com'));
  assert.equal(hitRemoved.directRemoved, 'pornhub.com');

  // 5. 空查询返回空集（不平铺全库）
  assert.deepEqual(searchDefaultDomains('   ', new Set(), 20), { items: [], total: 0, directRemoved: null });
});

test('normalizeDomain', () => {
  assert.equal(normalizeDomain('https://www.Example.com/path?q=1'), 'example.com');
  assert.equal(normalizeDomain('*.foo.org'), 'foo.org');
  assert.equal(normalizeDomain('  bar.net:8080 '), 'bar.net');
  assert.equal(normalizeDomain('www.com'), 'www.com');
  assert.equal(normalizeDomain('www.com/a.html'), 'www.com');
});

test('域名校验拒绝裸顶级域、非法连字符、纯 IP 与中文误填，同时放行标准域名', () => {
  assert.equal(isValidDomain('example.com'), true);
  assert.equal(isValidDomain('sub.example.co.jp'), true);
  assert.equal(isValidDomain('www.com'), true);
  assert.equal(isValidDomain('com'), false);
  assert.equal(isValidDomain('pornhub'), false);
  assert.equal(isValidDomain('-bad.com'), false);
  assert.equal(isValidDomain('bad-.com'), false);
  assert.equal(isValidDomain('---'), false);
  assert.equal(isValidDomain('192.168.1.1'), false);
  assert.equal(isValidDomain('a..b.com'), false);

  assert.equal(isDnrSafeDomain('example.com'), true);
  assert.equal(isDnrSafeDomain('xxx'), true);
  assert.equal(isDnrSafeDomain('-bad.com'), false);
  assert.equal(isDnrSafeDomain('192.168.1.1'), false);

  assert.deepEqual(validateDomainInput('https://www.MissAV.ws/cn/1'), { ok: true, domain: 'missav.ws' });
  assert.equal(validateDomainInput('com').reason, 'no_dot');
  assert.equal(validateDomainInput('pornhub').reason, 'no_dot');
  assert.equal(validateDomainInput('色情').reason, 'no_dot');
  assert.equal(validateDomainInput('-bad.com').reason, 'invalid');
  assert.equal(validateDomainInput('192.168.1.1').reason, 'invalid');
  assert.equal(validateDomainInput('foo bar').reason, 'invalid');
  assert.equal(validateDomainInput('   ').reason, 'empty');
});

test('关键词归一化去重与 Google 办公站点不误伤', () => {
  for (const k of DEFAULT_KEYWORDS) assert.equal(normalizeKeyword(k), k);
  assert.equal(normalizeKeyword('  ＪＡＶ  '), 'jav');
  assert.equal(normalizeKeyword('本子   汉化'), '本子 汉化');

  const dedup = effectiveLists({ customKeywords: ['JAV', 'My  Word', 'my word'], removedKeywords: ['HENTAI'] });
  assert.equal(dedup.keywords.filter((k) => k === 'jav').length, 1);
  assert.equal(dedup.keywords.filter((k) => k === 'my word').length, 1);
  assert.ok(!dedup.keywords.includes('hentai'));

  // Google 网页搜索正常命中，非搜索子域与地图路径放行
  assert.equal(searchQueryOf('https://google.co.jp/search?q=jav'), 'jav');
  assert.equal(searchQueryOf('https://m.google.com/search?q=jav'), 'jav');
  assert.equal(searchQueryOf('https://www.google.com/?q=jav'), 'jav');
  assert.equal(searchQueryOf('https://mail.google.com/mail/u/0/?q=jav'), null);
  assert.equal(searchQueryOf('https://drive.google.com/drive/search?q=jav'), null);
  assert.equal(searchQueryOf('https://docs.google.com/document/?q=jav'), null);
  assert.equal(searchQueryOf('https://play.google.com/store/search?q=steam'), null);
  assert.equal(searchQueryOf('https://scholar.google.com/scholar?q=jav'), null);
  assert.equal(searchQueryOf('https://www.google.com/maps?q=steam'), null);
});

test('搜索词提取', () => {
  assert.equal(searchQueryOf('https://www.google.com/search?q=hello+world'), 'hello world');
  assert.equal(searchQueryOf('https://www.baidu.com/s?wd=%E7%95%AA%E5%8F%B7'), '番号');
  assert.equal(searchQueryOf('https://cn.bing.com/search?q=test'), 'test');
  assert.equal(searchQueryOf('https://www.google.com.hk/search?q=a'), 'a');
  assert.equal(searchQueryOf('https://example.com/?q=porn'), null);
});

test('关键词：整词匹配，不误伤日常/泛概念词，精准拦截黄站与找片词', () => {
  assert.equal(matchKeyword('jav 推荐', DEFAULT_KEYWORDS), 'jav');
  assert.equal(matchKeyword('JAV', DEFAULT_KEYWORDS), 'jav');
  assert.equal(matchKeyword('java tutorial', DEFAULT_KEYWORDS), null);
  assert.equal(matchKeyword('javascript closure', DEFAULT_KEYWORDS), null);
  assert.equal(matchKeyword('今天的天气', DEFAULT_KEYWORDS), null);
  assert.equal(matchKeyword('草榴 社区', DEFAULT_KEYWORDS), '草榴');
  assert.equal(matchKeyword('色花堂 最新地址', DEFAULT_KEYWORDS), '色花堂');
  assert.equal(matchKeyword('supjav hd', DEFAULT_KEYWORDS), 'supjav');
  assert.equal(matchKeyword('av在线观看', DEFAULT_KEYWORDS), 'av在线');
  assert.equal(matchKeyword('磁力 番号 下载', DEFAULT_KEYWORDS), '磁力 番号');
  assert.equal(matchKeyword('本子', ['本子 汉化']), null);
  assert.equal(matchKeyword('汉化 本子', ['本子 汉化']), '本子 汉化');
  assert.equal(matchKeyword('ＪＡＶ', DEFAULT_KEYWORDS), 'jav'); // 全角

  // 日常高误伤泛词、正常站点/地名/人名词与网址式搜索词默认放行
  const safeQueries = [
    'category-porn github',
    'how to quit porn',
    'stable diffusion nsfw filter',
    '色情减速带 chrome 扩展',
    '宝马 r18 评测',
    'steam 18禁 游戏 过滤',
    '视频有码率限制',
    '无码支付 教程',
    'tokyo kyoto nozomi shinkansen',
    'kemono friends anime',
    'github cangku',
    'hitomi singer',
    'zerochan wallpaper',
    'dlsite indie game',
    '部队番号 查询',
    'onlyfans business model',
    'fansly news',
    'rou.video',
  ];
  for (const q of safeQueries) {
    assert.equal(matchKeyword(q, DEFAULT_KEYWORDS), null, `不应误伤日常搜索: ${q}`);
  }
});

test('classifyUrl 综合', () => {
  assert.equal(classifyUrl('https://missav.com/dm1/xxx', lists).kind, 'domain');
  assert.equal(classifyUrl('https://www.google.com/search?q=nhentai', lists).kind, 'keyword');
  assert.equal(classifyUrl('https://www.baidu.com/s?wd=av%E5%A5%B3%E4%BC%98', lists).kind, 'keyword');
  assert.equal(classifyUrl('https://some-new-porn-site.net/', lists), null);
  assert.equal(classifyUrl('https://www.google.com/search?q=java+stream', lists), null);
  assert.equal(classifyUrl('https://developer.mozilla.org/javascript', lists), null);
  assert.equal(classifyUrl('chrome://extensions', lists), null);
  assert.equal(classifyUrl('not a url', lists), null);
});

test('effectiveLists 应用自定义与移除', () => {
  const l = effectiveLists({ customDomains: ['foo.com'], removedDomains: ['pornhub.com'], removedKeywords: ['jav'], customKeywords: ['abc'] });
  assert.ok(l.domains.includes('foo.com'));
  assert.ok(!l.domains.includes('pornhub.com'));
  assert.ok(!l.keywords.includes('jav'));
  assert.ok(l.keywords.includes('abc'));
});

test('手写补漏域名与中文站在默认库生效，且子域名命中、相似域名不误伤', () => {
  const defaultSet = getDefaultDomainSet();
  for (const d of SUPPLEMENTAL_CHECK_DOMAINS) {
    assert.ok(defaultSet.has(d), d);
    assert.equal(matchDomain(d, lists.domainSet), d);
    assert.equal(matchDomain(`www.${d}`, lists.domainSet), d);
    assert.equal(matchDomain(`cdn.${d}`, lists.domainSet), d);
    assert.equal(classifyUrl(`https://${d}/watch`, lists).kind, 'domain');
    assert.equal(matchDomain(`not${d}`, lists.domainSet), null);
  }
  assert.equal(matchDomain('ckslb.com', lists.domainSet), null);
  assert.equal(matchDomain('fdpbxiem.com', lists.domainSet), null);
  assert.equal(matchDomain('rou.video.example', lists.domainSet), null);
  assert.equal(classifyUrl('https://www.google.com/search?q=static+site', lists), null);
  assert.equal(classifyUrl('https://www.google.com/search?q=golang+chan', lists), null);
  assert.equal(classifyUrl('https://www.google.com/search?q=dmm+multimeter', lists), null);
  assert.equal(classifyUrl('https://www.google.com/search?q=rou+recipe', lists), null);
  assert.equal(classifyUrl('https://www.google.com/search?q=rou.video', lists), null);
  assert.equal(classifyUrl('https://rou.video/v/123', lists)?.kind, 'domain');
});

test('用户移除过的默认域名不会重新生效', () => {
  const l = effectiveLists({ removedDomains: ['vikacg.com'], customDomains: ['keep.example'] });
  assert.ok(!l.domains.includes('vikacg.com'));
  assert.ok(l.domains.includes('rou.video'));
  assert.ok(l.domains.includes('keep.example'));
});

test('搜索词命中站点品牌词，且屏蔽网站与搜索关键词完全解耦', () => {
  assert.equal(classifyUrl('https://www.google.com/search?q=nhentai+best', lists)?.kind, 'keyword');
  assert.equal(classifyUrl('https://www.bing.com/search?q=missav.com', lists)?.match, 'missav');
  assert.equal(classifyUrl('https://www.google.com/search?q=javdb', lists)?.match, 'javdb');
  assert.equal(classifyUrl('https://www.google.com/search?q=javdb.com', lists)?.match, 'javdb');
  assert.equal(classifyUrl('https://www.google.com/search?q=python+tutorial', lists), null);

  // 移除关键词 missav 后：搜索 missav / missav.com 立即放行，直接访问 missav.com 仍受网站名单保护
  const afterRmKw = effectiveLists({ removedKeywords: ['missav'] });
  assert.equal(classifyUrl('https://www.google.com/search?q=missav', afterRmKw), null);
  assert.equal(classifyUrl('https://www.bing.com/search?q=missav.com', afterRmKw), null);
  assert.equal(classifyUrl('https://missav.com/dm1/xxx', afterRmKw)?.kind, 'domain');

  // 移除网站 missav.com 后：直接访问 missav.com 立即放行，搜索 missav 仍受关键词名单保护
  const afterRmDomain = effectiveLists({ removedDomains: ['missav.com'] });
  assert.equal(classifyUrl('https://missav.com/dm1/xxx', afterRmDomain), null);
  assert.equal(classifyUrl('https://www.google.com/search?q=missav', afterRmDomain)?.match, 'missav');
});

test('Steam 分级防护：默认关闭 / 仅拦截客户端下载 (download) / 全面封锁 (full)', () => {
  // 1. 默认关闭 ('off')
  assert.equal(lists.steamMode, 'off');
  assert.equal(lists.blockSteam, false);
  assert.equal(classifyUrl('https://store.steampowered.com/', lists), null);
  assert.equal(classifyUrl('https://store.steampowered.com/about/', lists), null);
  assert.equal(classifyUrl('https://cdn.fastly.steamstatic.com/client/installer/SteamSetup.exe', lists), null);
  assert.equal(classifyUrl('https://www.google.com/search?q=steam', lists), null);

  // 2. 轻量档 ('download')：仅拦截客户端下载页与安装包直链，不拦搜索、商店与社区
  const dlLists = effectiveLists({ steamMode: 'download' });
  assert.equal(dlLists.steamMode, 'download');
  assert.equal(dlLists.blockSteam, true);

  // 搜索与正常浏览放行
  assert.equal(classifyUrl('https://www.google.com/search?q=steam+download', dlLists), null);
  assert.equal(classifyUrl('https://www.baidu.com/s?wd=steam', dlLists), null);
  assert.equal(classifyUrl('https://store.steampowered.com/', dlLists), null);
  assert.equal(classifyUrl('https://store.steampowered.com/app/1091500/Cyberpunk_2077/', dlLists), null);
  assert.equal(classifyUrl('https://steamcommunity.com/discussions/', dlLists), null);

  // 客户端下载页与安装包直链精准拦截
  assert.ok(isSteamDownloadUrl('https://store.steampowered.com/about'));
  assert.ok(isSteamDownloadUrl('https://store.steampowered.com/about/'));
  assert.ok(isSteamDownloadUrl('https://cdn.fastly.steamstatic.com/client/installer/SteamSetup.exe'));
  assert.ok(!isSteamDownloadUrl('https://store.steampowered.com/app/1091500/'));

  const rAbout = classifyUrl('https://store.steampowered.com/about/', dlLists);
  assert.equal(rAbout?.kind, 'steam');
  assert.equal(rAbout?.match, 'Steam Client Download');

  const rInstaller = classifyUrl('https://cdn.fastly.steamstatic.com/client/installer/SteamSetup.exe', dlLists);
  assert.equal(rInstaller?.kind, 'steam');
  assert.equal(rInstaller?.match, 'Steam Client Download');

  // 3. 严格档 ('full')：全面拦截 Steam 域名、安装包与搜索词（同时兼容旧字段 blockSteam: true）
  const steamLists = effectiveLists({ steamMode: 'full' });
  assert.equal(steamLists.steamMode, 'full');
  assert.equal(steamLists.blockSteam, true);
  assert.equal(effectiveLists({ blockSteam: true }).steamMode, 'full');

  for (const sd of STEAM_DOMAINS) {
    assert.ok(steamLists.domains.includes(sd), sd);
    assert.ok(isSteamDomain(sd));
    assert.ok(isSteamDomain(`sub.${sd}`));
  }
  assert.ok(STEAM_KEYWORDS.includes('steam'));

  const rStore = classifyUrl('https://store.steampowered.com/', steamLists);
  assert.equal(rStore?.kind, 'steam');
  assert.equal(rStore?.match, 'steampowered.com');

  const rCdn = classifyUrl('https://cdn.fastly.steamstatic.com/client/installer/SteamSetup.exe', steamLists);
  assert.equal(rCdn?.kind, 'steam');
  assert.equal(rCdn?.match, 'steamstatic.com');

  const rComm = classifyUrl('https://steamcommunity.com/app/12345', steamLists);
  assert.equal(rComm?.kind, 'steam');

  const rGoogle = classifyUrl('https://www.google.com/search?q=steam+download', steamLists);
  assert.equal(rGoogle?.kind, 'steam');
  assert.equal(rGoogle?.match, 'steam');

  const rBaidu = classifyUrl('https://www.baidu.com/s?wd=' + encodeURIComponent('steam下载'), steamLists);
  assert.equal(rBaidu?.kind, 'steam');

  // 不误伤 stream 等词
  assert.equal(classifyUrl('https://www.google.com/search?q=java+stream', steamLists), null);
});

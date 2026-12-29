// bp_month_test.js ── 鈑金の管理表：「月別の集計」の表とグラフ（v3.188.0・2026-12-28）
//   見ること：⓪ グラフの部品は読むだけ（保存・サーバーを呼ばない）・PC で使わない部品が無い
//             ① 「この月の合計」のとなり（せまい画面では下の段）に、月別の集計の表とグラフが並ぶ・横にはみ出さない
//             ② 表の数字（1〜12月・年計・税抜）が、種データから別に数えた数と同じ・消した分と前の年は入らない
//             ③ 行を押すとその月へ／店のしぼり／月の分け方（入庫した月）／前の年・次の年
//             ④ グラフ：棒12本・数は表と同じ・指標の切り替え・店の色・マイナスは下へ・なぞると数字・押すとその月へ
//             ⑤ どれも読むだけ（保存先が1文字も変わらない）・確認の窓を出さない
//   本物の画面（index_dev.html）を、にせの firebase の上で動かす。お名前・金額はすべて架空。日付は「きょう」から数える。
//   実行: node bp_month_test.js      SHOT=<保存先.png>（表とグラフ）・SHOT2=<保存先.png>（なぞった所）
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const DIR = __dirname, PORT = 8618, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10);
const HTML = process.env.HTML || path.join(DIR, 'index_dev.html');
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 620)); } };
const head = s => console.log(NL + '■ ' + s);
const FAKE_FB = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
const ME = { email: 'kensa@example.com', fbuid: 'uid_kensa', uid: 'k1', name: '検査　太郎', store: 'honten', role: 'admin' };
const signedInInit = ([me, stor]) => {
  window.__hubTestHooks = true;
  localStorage.setItem('__fakeFbUser', JSON.stringify({ email: me.email, uid: me.fbuid }));
  const st = JSON.parse(localStorage.getItem('__fakeFbStore') || '{}');
  st['meta/allowed'] = { [me.email.replace(/\./g, ',')]: { email: me.email, name: me.name, store: me.store, uid: me.uid, role: me.role, active: true, kind: 'staff' } };
  st['devices/dev1'] = { env: stor, e: me.email, n: me.name, names: [me.name], s: me.store, k: 'own', l: '端末', ua: 't', at: 1, last: Date.now() };
  localStorage.setItem('__fakeFbStore', JSON.stringify(st));
  localStorage.setItem(stor + 'auth-devid', 'dev1');
  localStorage.setItem(stor + 'auth-mine', JSON.stringify([{ uid: me.uid, name: me.name, store: me.store, email: me.email, isAdmin: true }]));
  localStorage.setItem(stor + 'auth-kind', 'own');
};
const now = new Date(); now.setHours(0, 0, 0, 0);
const dk = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const T0 = dk(now), TODAY = iso(now), YM = TODAY.slice(0, 7), Y = now.getFullYear(), ymOf = (y, m) => y + '-' + String(m).padStart(2, '0');
const X = (st, ymd, name, car, no, bpn) => ({ st, inD: ymd, name, carType: car, no, work: 'B', at: 1, u: 1, bpn });
// 種データ（すべて架空）。きょうの月がどの月でも数が合うよう、「あるはずの数」は下の ITEMS から別に数える
const ITEMS = [
  { id: 'a1', st: 'honten', inD: ymOf(Y, 1) + '-10', kyo: 100000, parts: 40000 },
  { id: 'a2', st: 'sanda', inD: ymOf(Y, 1) + '-12', kyo: 200000, ren: 30000 },
  { id: 'a3', st: 'honten', inD: ymOf(Y, 1) + '-15', kyo: 999999, off: 1 },                         // 消した分＝数えない
  { id: 'b1', st: 'sanda', inD: ymOf(Y, 6) + '-03', kyo: 300000, parts: 350000, dai: 11000 },       // 粗利がマイナス
  { id: 'b2', st: 'honten', inD: ymOf(Y, 6) + '-20', out: ymOf(Y, 7) + '-05', kyo: 50000, rek: 22000 }, // 入庫 6月・出庫 7月
  { id: 'c1', st: 'honten', inD: ymOf(Y - 1, 12) + '-08', kyo: 70000 },                              // 前の年
  { id: 'd1', st: 'sanda', inD: ymOf(Y - 1, 1) + '-09', kyo: 80000, parts: 10000 },                  // 前の年の1月（12か月より前＝その年を見た時に読む）
  { id: 's1', st: 'honten', inD: TODAY, kyo: 165000, parts: 30000, sched: 1 },                       // スケジュールから来る予約（きょう）
];
const bpnOf = it => { const b = { kyo: it.kyo }; if (it.parts) b.parts = [{ w: 'みほん部品', a: it.parts }]; ['dai', 'ren', 'rek', 'out', 'off'].forEach(k => { if (it[k]) b[k] = it[k]; }); return b; };
const SEED = {
  [STOR + 'insp']: {}, [STOR + 'insp-arch']: {},
  [STOR + 'honten-sched']: { [T0]: { '09:00': { name: '鈑金　一郎', carType: 'ハスラー', no: '1234', work: 'B', qkind: [], content: '鈑金の検査', staff: '検査　太郎', bookingStatus: 'new', store: 'honten', at: 1001, id: 1001, bpn: bpnOf(ITEMS[7]) } } },
  [STOR + 'sanda-sched']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'k1', name: '検査　太郎', myNumber: 1, badge: 'bodywork', store: 'honten' }], [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {}, [STOR + 'honten-dayoff']: {}, [STOR + 'honten-pleave']: {},
  [STOR + 'honten-cars']: [], [STOR + 'sanda-cars']: [], [STOR + 'rentalcars']: [], [STOR + 'honten-lres']: {}, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {}, [STOR + 'cf-index']: [],
};
{ const idx = {}; ITEMS.filter(it => !it.sched).forEach((it, i) => { const ym = it.inD.slice(0, 7); idx[ym] = 1; (SEED[STOR + 'bpx-' + ym] = SEED[STOR + 'bpx-' + ym] || {})['xmon0000' + it.id] = X(it.st, it.inD, '月別　' + it.id, 'みほん車', String(1000 + i), bpnOf(it)); }); SEED[STOR + 'bpx-index'] = idx; }
// あるはずの数：月（mode＝out なら出庫の月・無ければ入庫の月）・店ごと
const want = (year, mode, stores) => { const rows = []; for (let m = 1; m <= 12; m++) rows.push({ n: 0, parts: 0, kyo: 0, ara: 0, etc: 0, sum: 0 });
  ITEMS.forEach(it => { if (it.off || stores.indexOf(it.st) < 0) return; const d = (mode === 'in' ? it.inD : (it.out || it.inD)); if (+d.slice(0, 4) !== year) return;
    const r = rows[+d.slice(5, 7) - 1], p = it.parts || 0, e = (it.dai || 0) + (it.ren || 0) + (it.rek || 0); r.n++; r.parts += p; r.kyo += it.kyo; r.ara += it.kyo - p; r.etc += e; r.sum += it.kyo - p + e; });
  return rows; };
const BOTH = ['honten', 'sanda'], yen = n => Math.round(n).toLocaleString('ja-JP');
const rowTxt = r => r.n ? [r.n + ' 件', yen(r.parts), yen(r.kyo), yen(r.ara), yen(r.etc), yen(r.sum)].join('|') : '—|—|—|—|—|—';
const totOf = rows => rows.reduce((a, r) => ({ n: a.n + r.n, parts: a.parts + r.parts, kyo: a.kyo + r.kyo, ara: a.ara + r.ara, etc: a.etc + r.etc, sum: a.sum + r.sum }), { n: 0, parts: 0, kyo: 0, ara: 0, etc: 0, sum: 0 });

(async () => {
  head('⓪ ファイルの中身');
  const src = fs.readFileSync(HTML, 'utf8');
  { const a = src.indexOf('// ╔══ 月別の集計のグラフ'), b = src.indexOf('// ╚══ 月別の集計のグラフ：ここまで'), blk = a >= 0 && b > a ? src.slice(a, b).split(/\r?\n/).filter(l => !/^\s*\/\//.test(l)).join(NL) : '';
    const c = src.indexOf('<div data-bpnmongroup="1"'), d = src.indexOf('<BpnVenEdit open={venEdit}'), q = c >= 0 && d > c ? src.slice(c, d) : '';
    t('グラフの部品は読むだけ（保存・サーバー・端末の置き場を呼ばない）', blk.length > 1500 && !/\b(fbTxn|fbSet|sSet|sGet|fetch)\(|localStorage/.test(blk), blk.length);
    t('表とグラフに PC で使わない部品が無い（select・type=number/date/tel・inputMode・confirm）', q.length > 800 && !/<select|type="(number|date|tel)"|inputMode|window\.confirm/.test(blk + q), q.length);
    t('色は店に付けている（本店・三田店の2色だけ・月や順番で色を変えない）', /const BPN_ST_COL=\{honten:'#257de0',sanda:'#f47230'\};/.test(src) && (blk.match(/BPN_ST_COL\[/g) || []).length >= 3); }
  const server = http.createServer((req, rs) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p === 'index_dev.html') { rs.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); rs.end(fs.readFileSync(HTML, 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return; }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { rs.writeHead(404); rs.end('nf'); return; } rs.writeHead(200, { 'Content-Type': /\.js$/.test(p) ? 'application/javascript' : 'application/octet-stream' }); rs.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await ctx.addInitScript(signedInInit, [ME, STOR]);
  await ctx.route('https://www.gstatic.com/firebasejs/**', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: route.request().url().indexOf('firebase-app-compat') >= 0 ? FAKE_FB + NL + '(function(){ if (localStorage.getItem("__seeded")) return; localStorage.setItem("__seeded","1"); const s=' + JSON.stringify(SEED) + '; Object.keys(s).forEach(k=>window.__fakeFb.set(k,s[k])); })();' : '' }));
  await ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', body: 'null' }));
  const errs = []; let dialogs = 0;
  const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(String((e.stack || e.message || e)).slice(0, 400))); page.on('dialog', d => { dialogs++; d.accept().catch(() => {}); });
  const W = ms => page.waitForTimeout(ms);
  await page.goto('http://localhost:' + PORT + '/index_dev.html?dash=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.body.innerText.includes('担当者を選択してください') || !!document.querySelector('[data-dashtile="bpn"]'), null, { timeout: 60000 }).catch(() => {});
  if (!(await page.$('[data-dashtile="bpn"]'))) {
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes('検査　太郎')); if (b) b.click(); }); await W(300);
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes('でログイン')); if (b) b.click(); });
    await page.waitForSelector('[data-dashtile="bpn"]', { timeout: 30000 });
  }
  await W(1500);
  await page.click('[data-dashtile="bpn"]'); await page.waitForSelector('[data-bpntable]', { timeout: 20000 });
  await page.waitForFunction(ym => { const r = document.querySelector('[data-bpnmonrow="' + ym + '"]'); return r && r.getAttribute('data-bpnmonn') === '2'; }, ymOf(Y, 1), { timeout: 15000 }).catch(() => {});
  const kvAll = () => page.evaluate(stor => JSON.stringify(window.__fakeFb.docs('kv').filter(d => d.id.indexOf(stor + 'oplog-') !== 0 && !/diag-|locks|gasping|snap/.test(d.id)).map(d => [d.id, d.data.v]).sort((a, b) => a[0] < b[0] ? -1 : 1)), STOR);
  const kv0 = await kvAll();
  const ymNow = () => page.getAttribute('[data-bpnym]', 'data-bpnym');
  const tbl = () => page.evaluate(() => { const o = {}; document.querySelectorAll('[data-bpnmonrow]').forEach(tr => { o[tr.getAttribute('data-bpnmonrow')] = [...tr.children].slice(1).map(td => td.innerText.trim()).join('|'); }); return o; });
  const same = async (year, mode, stores) => { const w = want(year, mode, stores), g = await tbl(), bad = []; w.forEach((r, i) => { const k = ymOf(year, i + 1); if (g[k] !== rowTxt(r)) bad.push([k, g[k], rowTxt(r)]); });
    const T = totOf(w); if (g.all !== [T.n + ' 件', yen(T.parts), yen(T.kyo), yen(T.ara), yen(T.etc), yen(T.sum)].join('|')) bad.push(['all', g.all]);
    if (g.net !== ['—', '—', '—', yen(T.ara / 1.1), yen(T.etc / 1.1), yen(T.sum / 1.1)].join('|')) bad.push(['net', g.net]); return bad; };
  const bars = () => page.evaluate(() => [...document.querySelectorAll('[data-bpnbar]')].map(g => +g.getAttribute('data-bpnbarv')));
  const yrLab = () => page.getAttribute('[data-bpnmonyrlab]', 'data-bpnmonyrlab');

  head('① 置き場所');
  await page.evaluate(() => document.querySelector('[data-bpnbottom]').scrollIntoView({ block: 'start' })); await W(300);
  const pos = await page.evaluate(() => { const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width) }; };
    return { tot: r('[data-bpntotbox]'), mon: r('[data-bpnmon]'), ch: r('[data-bpnmonchartbox]'), svg: r('[data-bpnchartsvg]'), bot: r('[data-bpnbottom]'), box: r('[data-bpnbox]'), vw: innerWidth, sw: document.documentElement.scrollWidth, txt: document.querySelector('[data-bpnmon]').innerText.slice(0, 40), h: [...document.querySelectorAll('[data-bpnmontable] th')].map(e => e.innerText).join('|') }; });
  t('「この月の合計」と同じ所（表の下）に、月別の集計の表とグラフがある', !!pos.tot && !!pos.mon && !!pos.ch && pos.mon.t >= pos.box.b && pos.mon.l >= pos.bot.l && pos.ch.r <= pos.bot.r + 1, pos);
  t('月別の集計は「この月の合計」のとなりか、すぐ下の段（幅1366 では下の段・左をそろえる）', (pos.mon.l >= pos.tot.r && Math.abs(pos.mon.t - pos.tot.t) < 4) || (pos.mon.t >= pos.tot.b && pos.mon.l === pos.tot.l), [pos.tot, pos.mon]);
  t('表とグラフは隣どうし（グラフは表の右・上をそろえる）', pos.ch.l >= pos.mon.r && Math.abs(pos.ch.t - pos.mon.t) < 4 && pos.svg.w >= 320, [pos.mon, pos.ch, pos.svg]);
  t('画面が横にはみ出さない', pos.sw <= pos.vw, [pos.sw, pos.vw]);
  t('見出しは「月別の集計　' + Y + '年　両店」・列は 月／件数／部品・外注費／協定額／作業粗利／代車ほか／合計', new RegExp('月別の集計[\\s\\S]*' + Y + '年[\\s\\S]*両店').test(pos.txt) && pos.h === '月|件数|部品・外注費|協定額|作業粗利|代車ほか|合計', [pos.txt, pos.h]);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  head('② 表の数字');
  let bad = await same(Y, 'out', BOTH);
  t('★1〜12月・年計・税抜が、種データから別に数えた数と同じ（消した分・前の年は入らない）', bad.length === 0 && Object.keys(await tbl()).length === 14, bad);
  { const g = await tbl(), w = want(Y, 'out', BOTH);
    t('  出庫が次の月の車は、出庫した月に数える（月の分け方＝出庫した月）', w[6].n >= 1 && g[ymOf(Y, 7)] === rowTxt(w[6]), [g[ymOf(Y, 7)], rowTxt(w[6])]);
    t('  予約の無い月は「—」', Object.values(g).filter(v => v === '—|—|—|—|—|—').length === w.filter(r => !r.n).length && w.filter(r => !r.n).length >= 7, g);
    const on = await page.evaluate(() => [...document.querySelectorAll('[data-bpnmonrow][data-bpnmonon="1"]')].map(e => e.getAttribute('data-bpnmonrow')));
    t('  見ている月の行に印', on.length === 1 && on[0] === YM, on);
    const red = await page.evaluate(ym => getComputedStyle(document.querySelector('[data-bpnmonrow="' + ym + '"]').children[4]).color, ymOf(Y, 6));
    t('  粗利がマイナスの月は赤い字', w[5].ara < 0 ? red === 'rgb(220, 38, 38)' : true, [red, w[5]]); }

  head('③ 行を押す・店・月の分け方・年');
  await page.click('[data-bpnmonrow="' + ymOf(Y, 6) + '"]'); await W(700);
  t('★行を押す → その月の表に変わる（月別の集計の印も移る）', await ymNow() === ymOf(Y, 6) && await page.getAttribute('[data-bpnmonrow="' + ymOf(Y, 6) + '"]', 'data-bpnmonon') === '1' && !!(await page.$('tr[data-bpnrow="x|' + ymOf(Y, 6) + '|xmon0000b1"]')), await ymNow());
  await page.evaluate(() => document.querySelector('[data-bpnstorebtn="honten"]').click()); await W(600);
  bad = await same(Y, 'out', ['honten']);
  t('★店を「本店」にしぼる → 本店だけの数になる', bad.length === 0 && /本店/.test(await page.innerText('[data-bpnmon]')), bad);
  t('  1店だけの時は、店の見分けの印（凡例）を出さない・棒は本店の色だけ', !(await page.$('[data-bpnchartleg]')) && await page.evaluate(() => { const f = [...new Set([...document.querySelectorAll('[data-bpnseg]')].map(e => e.getAttribute('fill')))]; return f.length === 1 && f[0] === '#257de0'; }));
  await page.evaluate(() => document.querySelector('[data-bpnstorebtn="sanda"]').click()); await W(600);
  t('  三田店にしぼっても、三田店の色のまま（しぼりで色が入れ替わらない）', (await same(Y, 'out', ['sanda'])).length === 0 && await page.evaluate(() => { const f = [...new Set([...document.querySelectorAll('[data-bpnseg]')].map(e => e.getAttribute('fill')))]; return f.length === 1 && f[0] === '#f47230'; }));
  await page.evaluate(() => document.querySelector('[data-bpnstorebtn="all"]').click()); await W(600);
  if (await page.$('[data-bpnmode="in"]')) { await page.evaluate(() => document.querySelector('[data-bpnmode="in"]').click()); await W(600);
    bad = await same(Y, 'in', BOTH);
    t('★月の分け方を「入庫した月」に → 月別の集計も入庫した月で数え直す', bad.length === 0, bad);
    await page.evaluate(() => document.querySelector('[data-bpnmode="out"]').click()); await W(600); }
  await page.click('[data-bpnmonyr="-1"]'); await W(600);
  await page.waitForFunction(ym => { const r = document.querySelector('[data-bpnmonrow="' + ym + '"]'); return r && r.getAttribute('data-bpnmonn') === '1'; }, ymOf(Y - 1, 1), { timeout: 15000 }).catch(() => {});
  bad = await same(Y - 1, 'out', BOTH);
  t('★「‹」＝前の年へ（同じ月）→ その年の数。12か月より前の月も、その年を見た時に読む', await ymNow() === ymOf(Y - 1, 6) && await yrLab() === String(Y - 1) && bad.length === 0, [await ymNow(), bad]);
  await page.click('[data-bpnmonyr="1"]'); await W(700);
  t('  「›」＝次の年へ戻る', await ymNow() === ymOf(Y, 6) && await yrLab() === String(Y) && (await same(Y, 'out', BOTH)).length === 0, await ymNow());

  head('④ グラフ');
  const W0 = want(Y, 'out', BOTH);
  t('棒は12本・初めは「合計」＝表の「合計」の列と同じ数', await page.getAttribute('[data-bpnchart]', 'data-bpnchart') === 'sum' && J(await bars()) === J(W0.map(r => r.sum)), await bars());
  t('  両店の時は、店の見分けの印（本店・三田店）が出る', /本店[\s\S]*三田店/.test(await page.innerText('[data-bpnchartleg]')));
  { const seg = await page.evaluate(ym => [...document.querySelectorAll('[data-bpnseg^="' + ym + ':"]')].map(e => { const b = e.getBBox(); return [e.getAttribute('data-bpnseg').split(':')[1], e.getAttribute('fill'), Math.round(b.y), Math.round(b.y + b.height)]; }), ymOf(Y, 1));
    t('  1月は 本店（青）の上に 三田店（橙）を積む・間を少しあける', seg.length === 2 && seg[0][0] === 'honten' && seg[0][1] === '#257de0' && seg[1][0] === 'sanda' && seg[1][1] === '#f47230' && seg[1][3] <= seg[0][2] && seg[0][2] - seg[1][3] >= 1, seg); }
  { const lab = await page.evaluate(() => { const e = document.querySelector('[data-bpnbarlab]'); return e ? [e.getAttribute('data-bpnbarlab'), e.textContent] : null; });
    t('  見ている月の棒にだけ、数字を出す', !!lab && lab[0] === ymOf(Y, 6) && lab[1] === yen(W0[5].sum) && (await page.$$('[data-bpnbarlab]')).length === 1, lab); }
  await page.click('[data-bpnchartm="kyo"]'); await W(300);
  t('★「協定額」に替える → 棒が協定額になる', J(await bars()) === J(W0.map(r => r.kyo)) && await page.getAttribute('[data-bpnchartm="kyo"]', 'data-on') === '1', await bars());
  await page.click('[data-bpnchartm="n"]'); await W(300);
  t('  「件数」に替える → 棒が件数になる（目盛りは整数）', J(await bars()) === J(W0.map(r => r.n)) && await page.evaluate(() => [...document.querySelectorAll('[data-bpnchartsvg] text[text-anchor="end"]')].every(e => /^\d+$/.test(e.textContent))), await bars());
  await page.click('[data-bpnchartm="ara"]'); await W(300);
  { const z = await page.evaluate(ym => { const zero = [...document.querySelectorAll('[data-bpnchartsvg] line')].find(l => l.getAttribute('stroke') === '#64748b'), s = document.querySelector('[data-bpnseg="' + ym + ':sanda"]'), h = document.querySelector('[data-bpnseg="' + ym + ':honten"]');
      const sb = s && s.getBBox(), hb = h && h.getBBox(), svg = document.querySelector('[data-bpnchartsvg]').viewBox.baseVal; return { zero: zero ? +zero.getAttribute('y1') : null, s: sb ? [sb.y, sb.y + sb.height] : null, h: hb ? [hb.y, hb.y + hb.height] : null, H: svg.height }; }, ymOf(Y, 6));
    t('★「作業粗利」：マイナスの店は 0 の線より下へ・プラスの店は上へ・枠からはみ出さない', J(await bars()) === J(W0.map(r => r.ara)) && z.zero != null && !!z.s && z.s[0] >= z.zero - 0.5 && z.s[1] <= z.H && (W0[5].n < 2 || (!!z.h && z.h[1] <= z.zero + 0.5)), z); }
  await page.click('[data-bpnchartm="sum"]'); await W(300);
  await page.hover('[data-bpnbarhit="' + ymOf(Y, 1) + '"]'); await W(300);
  { const tip = await page.evaluate(() => { const e = document.querySelector('[data-bpncharttip]'); if (!e) return null; const b = e.getBoundingClientRect(), c = document.querySelector('[data-bpnmonchartbox]').getBoundingClientRect(); return { ym: e.getAttribute('data-bpncharttip'), txt: e.innerText.replace(/\s+/g, ' '), inside: b.left >= c.left - 1 && b.right <= c.right + 1 }; });
    const h = want(Y, 'out', ['honten'])[0], s2 = want(Y, 'out', ['sanda'])[0];
    t('★棒をなぞる → その月の 本店・三田店・合計 の数字が出る（グラフの箱からはみ出さない）', !!tip && tip.ym === ymOf(Y, 1) && tip.txt.indexOf(Y + '年 1月') >= 0 && tip.txt.indexOf('本店 ' + yen(h.sum) + ' 円') >= 0 && tip.txt.indexOf('三田店 ' + yen(s2.sum) + ' 円') >= 0 && tip.txt.indexOf('合計 ' + yen(W0[0].sum) + ' 円') >= 0 && tip.inside, tip);
    if (process.env.SHOT2) await page.screenshot({ path: process.env.SHOT2 }); }
  await page.hover('[data-bpnbarhit="' + ymOf(Y, 12) + '"]'); await W(250);
  t('  右の端の月をなぞっても、数字の札がはみ出さない', await page.evaluate(() => { const e = document.querySelector('[data-bpncharttip]'), c = document.querySelector('[data-bpnmonchartbox]'); return !!e && e.getBoundingClientRect().right <= c.getBoundingClientRect().right + 1; }));
  await page.click('[data-bpnbarhit="' + ymOf(Y, 1) + '"]'); await W(700);
  t('★棒を押す → その月の表に変わる', await ymNow() === ymOf(Y, 1) && !!(await page.$('tr[data-bpnrow="x|' + ymOf(Y, 1) + '|xmon0000a1"]')) && !(await page.$('tr[data-bpnrow="x|' + ymOf(Y, 1) + '|xmon0000a3"]')), await ymNow());
  await page.mouse.move(5, 5); await W(250);
  t('  グラフから離れると、数字の札は消える', !(await page.$('[data-bpncharttip]')));

  head('⑤ 読むだけ');
  t('★ここまで、保存先は1文字も変わっていない', (await kvAll()) === kv0);
  t('確認の窓（confirm／alert）を1回も出していない', dialogs === 0, dialogs);
  t('画面のエラーが出ていない', errs.length === 0, errs);

  await browser.close(); server.close();
  console.log(NL + '結果：' + pass + ' 件 OK ／ ' + fail + ' 件 NG');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('検査が止まりました：', e); process.exit(1); });
function J(v) { return JSON.stringify(v); }

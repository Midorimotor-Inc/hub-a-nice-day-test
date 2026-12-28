// bp_dup_test.js ── 鈑金の管理表：「👥 重なり」のボタンと一覧の窓（v3.185.0・2026-12-27・A案）
//   ユーザー「管理表で、重複した名前を検索して、同じであれば統合するとか、一つを消すようにしたい」。
//   見ること：⓪ 決まり（同じ車と見る／別の車かも／「別の車」の印の組は出さない・まとめた時の中身）
//             ① ボタン（未処理分と「写真で見る」の間・上の段は1行のまま・組の数）
//             ② 一覧の窓（2段・左＝スケジュールから来た行・消した分は出さない・開くだけでは1文字も書かない）
//             ③ まとめる（やめる／スケジュールの行へ金額・案件・備考・色が入る → 管理表だけの行は「消した分」・ほかの行は変わらない）
//             ④ 両方に金額がある時はたずねる ⑤ 別の車（このまま）→ もう一度 出す ⑥ 左を消す・右を消す ⑦ 店のしぼり
//             ⑧ 途中で保存できなかった時（金額は入れたが、右の行を消せない）は、そう知らせる
//   本物の画面（index_dev.html）を、にせの firebase の上で動かす。お名前・金額はすべて架空。日付は「きょう」から数える。
//   実行: node bp_dup_test.js      SHOT=<保存先.png>（上の段）・SHOT2=<保存先.png>（一覧の窓）・SHOT3=<保存先.png>（たずねている所）
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const DIR = __dirname, PORT = 8617, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10);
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
const T0 = dk(now), TODAY = iso(now), YM = TODAY.slice(0, 7);
const D2 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2), YMD2 = iso(D2).slice(0, 7);
const D40 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 40), YM40 = iso(D40).slice(0, 7);
const X = (st, d, name, car, no, extra) => Object.assign({ st, inD: iso(d), name, carType: car, no, work: 'B', at: 1, u: 1 }, extra || {});
const S = (name, car, no, id, extra) => Object.assign({ name, carType: car, no, work: 'B', qkind: [], content: '鈑金の検査', staff: '検査　太郎', bookingStatus: 'new', at: id, id }, extra || {});
const putX = (o, ym, id, row) => { (o[ym] = o[ym] || {})[id] = row; };
const BX = {};
// ① スケジュール（金額まだ）↔ 管理表だけの行（金額あり・案件あり・備考・色・工場代車の字）＝たぶん同じ車・まとめられる
putX(BX, YM, 'xdup00001', X('honten', now, '鈑金 一郎様', 'ハスラー', '１２３４', { loaner: 'みほん代車 (1111)', bp: { anken: 'sharyo', menseki: '5', hoken: 'みほん損害保険' },
  bpn: { kyo: 165000, parts: [{ w: 'みほん部品', a: 40000 }], ren: 22000, ln: { 0: { d: TODAY, s: 2 }, 3: { k: '現金' } }, biko: 'Excel の備考', col: 'r', out: TODAY } }));
// ② 両方に金額がある（スケジュール 300,000／管理表だけの行 250,000・2日ちがい・お名前は (株) と 株式会社）
putX(BX, YMD2, 'xdup00002', X('honten', D2, '(株)みほん運輸', 'キャリイ', '8080', { bpn: { kyo: 250000, ln: { 0: { d: iso(D2) } } } }));
// ③ 同じお名前・ナンバーが違う（別の車かも・まとめるボタンは出さない）
putX(BX, YM, 'xdup00003', X('honten', now, '別車　花子', 'ワゴンR', '3333', { bpn: { kyo: 50000 } }));
// ④ 同じお名前・片方のナンバーが空・40日 離れている（別の車かも・まとめることはできる）
putX(BX, YM40, 'xdup00004', X('honten', D40, '離れ　次郎', 'スイフト', '5050', { bpn: { kyo: 88000 } }));
// ⑤ 管理表だけの行どうし（三田店）
putX(BX, YM, 'xdup00005', X('sanda', now, '同名　太郎', 'ジムニー', '6060', { bpn: { kyo: 70000 } }));
putX(BX, YM, 'xdup00006', X('sanda', now, '同名　太郎', 'ジムニー', '6060', {}));
// ⑥ 消した分（①と同じお名前）＝出さない／⑦ 1行だけのお名前＝出さない
putX(BX, YM, 'xdup00007', X('honten', now, '鈑金　一郎', 'ハスラー', '1234', { bpn: { kyo: 165000, off: 1 } }));
putX(BX, YM, 'xdup00008', X('honten', now, 'ひとり　旅男', 'エブリイ', '7070', { bpn: { kyo: 33000 } }));
const SEED = {
  [STOR + 'insp']: {}, [STOR + 'insp-arch']: {},
  [STOR + 'honten-sched']: { [T0]: {
    '09:00': S('鈑金　一郎', 'ハスラー', '1234', 1001, { store: 'honten', deliveryDate: '', loaner: '' }),
    '10:00': S('株式会社みほん運輸', 'キャリイ', '8080', 1002, { store: 'honten', bpn: { kyo: 300000 } }),
    '11:00': S('別車　花子', 'アルト', '2222', 1003, { store: 'honten' }),
    '13:00': S('離れ　次郎', 'スイフト', '', 1004, { store: 'honten' }),
    '14:00': S('整備　五郎', 'ラパン', '9090', 1005, { store: 'honten', work: 'A' }),
  } },
  [STOR + 'sanda-sched']: { [T0]: {
    '09:00': S('三田　重子', 'ソリオ', '4040', 2001, { store: 'sanda', bpn: { kyo: 120000 } }),
    '10:00': S('三田　重子', 'ソリオ', '4040', 2002, { store: 'sanda' }),
  } },
  [STOR + 'honten-staff-v2']: [{ uid: 'k1', name: '検査　太郎', myNumber: 1, badge: 'bodywork', store: 'honten' }], [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {}, [STOR + 'honten-dayoff']: {}, [STOR + 'honten-pleave']: {},
  [STOR + 'honten-cars']: [], [STOR + 'sanda-cars']: [], [STOR + 'rentalcars']: [], [STOR + 'honten-lres']: {}, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {}, [STOR + 'cf-index']: [],
  [STOR + 'bpx-index']: Object.keys(BX).reduce((o, k) => { o[k] = 1; return o; }, {}),
};
Object.keys(BX).forEach(ym => { SEED[STOR + 'bpx-' + ym] = BX[ym]; });
const XR = (ym, id) => 'x|' + ym + '|' + id, SR = (st, slot) => st + '|' + T0 + '|' + slot;

(async () => {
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
  await page.waitForFunction(() => { const b = document.querySelector('[data-bpndup]'); return b && b.getAttribute('data-bpndup') === '4'; }, null, { timeout: 15000 }).catch(() => {});
  const kvAll = () => page.evaluate(stor => JSON.stringify(window.__fakeFb.docs('kv').filter(d => d.id.indexOf(stor + 'oplog-') !== 0 && !/diag-|locks|gasping|snap/.test(d.id)).map(d => [d.id, d.data.v]).sort((a, b) => a[0] < b[0] ? -1 : 1)), STOR);
  const kvGet = key => page.evaluate(k => { const d = window.__fakeFb.docs('kv').find(x => x.id === k); if (!d) return null; const v = d.data.v; try { return typeof v === 'string' ? JSON.parse(v) : v; } catch (e) { return v; } }, STOR + key);
  const sRow = async (st, slot) => { const v = await kvGet(st + '-sched'); return (v && v[T0] && v[T0][slot]) || null; };
  const xRow = async (ym, id) => { const v = await kvGet('bpx-' + ym); return (v && v[id]) || null; };
  const until = async (fn, ms) => { const t0 = Date.now(); for (;;) { let v = null; try { v = await fn(); } catch (e) {} if (v) return v; if (Date.now() - t0 > (ms || 12000)) return null; await W(200); } };
  const at = sel => page.getAttribute(sel, sel.match(/\[([a-z0-9-]+)/)[1]).catch(() => null);
  const ymNow = () => page.getAttribute('[data-bpnym]', 'data-bpnym');
  const hasRow = id => page.evaluate(id => { const tr = [...document.querySelectorAll('tr[data-bpnrow]')].find(e => e.getAttribute('data-bpnrow') === id); if (!tr) return false; const r = tr.getBoundingClientRect(), b = document.querySelector('[data-bpnbox]').getBoundingClientRect(); return r.bottom > b.top && r.top < b.bottom; }, id);
  const pairs = () => page.evaluate(() => [...document.querySelectorAll('[data-bpnduppair]')].map(e => { const c = s => e.querySelector('[data-bpndupcard="' + s + '"]');
    return { id: e.getAttribute('data-bpnduppair'), kind: e.getAttribute('data-bpndupkind'), mix: e.getAttribute('data-bpndupmix'), sec: (e.closest('[data-bpndupsec]') || { getAttribute: () => '' }).getAttribute('data-bpndupsec'),
      a: c('a') && c('a').getAttribute('data-bpndupsrc'), b: c('b') && c('b').getAttribute('data-bpndupsrc'), ar: c('a') && c('a').getAttribute('data-bpnduprow'), br: c('b') && c('b').getAttribute('data-bpnduprow'),
      merge: !!e.querySelector('[data-bpndupmerge]'), why: (e.querySelector('[data-bpndupwhy]') || {}).innerText || '', txt: e.innerText }; }));
  const P = id => '[data-bpnduppair="' + id + '"]';
  const openDup = async () => { if (!(await page.$('[data-bpndupmodal]'))) { await page.click('[data-bpndup]'); await page.waitForSelector('[data-bpndupmodal]', { timeout: 5000 }); await W(200); } };
  const closeDup = async () => { if (await page.$('[data-bpndupmodal]')) { await page.click('[data-bpndupclose]'); await W(250); } };
  const msg = () => page.evaluate(() => { const e = document.querySelector('[data-bpndupmsg]'); return e ? { k: e.getAttribute('data-bpndupmsg'), t: e.innerText } : null; });
  const kv0 = await kvAll();

  head('⓪ ファイルの中身・決まり');
  const src = fs.readFileSync(HTML, 'utf8');
  { const a0 = src.indexOf('// ╔══ 鈑金：入金・粗利の管理表'), b0 = src.indexOf('// ╚══ 鈑金：入金・粗利の管理表：ここまで');
    const blk = a0 >= 0 && b0 > a0 ? src.slice(a0, b0).split(/\r?\n/).filter(l => !/^\s*\/\//.test(l)).join(NL) : '';
    t('管理表の部品の中から、保存の関数（fbTxn／fbSet／sSet／sGet）をじかに呼んでいない', blk.length > 1000 && !/\b(fbTxn|fbSet|sSet|sGet)\(/.test(blk));
    const c = src.indexOf('{dup&&ReactDOM.createPortal('), d = src.indexOf('{/* この月の合計'), q = c >= 0 && d > c ? src.slice(c, d) : '';
    const e = src.indexOf('  const dups=useMemo('), f = src.indexOf('  // 「消した分」を見ている間に1件も無くなったら'), fn = e >= 0 && f > e ? src.slice(e, f) : '';
    t('重なりの窓・まとめる所に PC で使わない部品が無い（select・type=number/date/tel・inputMode・confirm・alert）', q.length > 2000 && fn.length > 1000 && !/<select|type="(number|date|tel)"|inputMode|window\.(confirm|alert)/.test(q + fn), [q.length, fn.length]);
    t('まとめる・消す・別の車は、今までの保存の入口（change／changeBp）だけを通る（onSave をじかに呼ばない）', fn.length > 1000 && !/onSave\(|onEditX\(|onAddX\(/.test(fn) && /change\(p\.a\.it/.test(fn) && /changeBp\(p\.a\.it/.test(fn));
    t('重なりのボタンは、未処理分のボタンと「写真で見る」の間に書いてある（上の段を増やしていない）', src.indexOf('data-bpntodo={todos.length}') < src.indexOf('data-bpndup={dupSame.length}') && src.indexOf('data-bpndup={dupSame.length}') < src.indexOf('data-bpngal={gal?')); }
  const pure = await page.evaluate(() => { try {
    if (typeof bpnDupFind !== 'function' || typeof bpnDupMerge !== 'function') return { missing: 1 };
    const it = (man, id, inD, extra) => Object.assign(man ? { man: true, xid: id, id: 'x|m|' + id, inD, row: {} } : { id: 'honten|d|' + id, inD, row: { id: +id } }, extra || {});
    const X = (i, name, no, nd, kyo) => { const row = Object.assign({}, i.row, { name, no }); i.row = row; return { it: i, r: { b: Object.assign({}, nd ? { nd } : {}, kyo ? { kyo } : {}) } }; };
    const go = list => bpnDupFind(list).map(p => [p.id, p.kind, p.mix ? 1 : 0, p.noDiff ? 1 : 0, p.noMiss ? 1 : 0, p.days].join(','));
    const o = {};
    o.nm = [bpnDupNm('株式会社　みほん運輸 様') === bpnDupNm('(株)みほん運輸'), bpnDupNm('鈑金 一郎様') === bpnDupNm('鈑金　一郎'), bpnDupNm('ＡＢＣ商会') === bpnDupNm('abc商会'), bpnDupNm('鈑金 一郎') !== bpnDupNm('鈑金 二郎'), bpnDupNm('') === ''];
    o.no = [bpnDupNo({ no: '１２３４' }), bpnDupNo({ no: ' 0012 ' }), bpnDupNo({ no: '' }), bpnDupNo({})];
    o.same = go([X(it(true, 'xa000001', '2026-12-10'), '山田 太郎', '1234', null, 100), X(it(false, '11', '2026-12-20'), '山田　太郎様', '1234')]);
    o.far = go([X(it(true, 'xa000001', '2026-11-01'), '山田 太郎', '1234'), X(it(false, '11', '2026-12-20'), '山田 太郎', '1234')]);
    o.d14 = go([X(it(true, 'xa000001', '2026-12-06'), '山田 太郎', '1234'), X(it(false, '11', '2026-12-20'), '山田 太郎', '1234')]);
    o.d15 = go([X(it(true, 'xa000001', '2026-12-05'), '山田 太郎', '1234'), X(it(false, '11', '2026-12-20'), '山田 太郎', '1234')]);
    o.nodiff = go([X(it(true, 'xa000001', '2026-12-20'), '山田 太郎', '1234'), X(it(false, '11', '2026-12-20'), '山田 太郎', '9999')]);
    o.nomiss = go([X(it(true, 'xa000001', '2026-12-20'), '山田 太郎', ''), X(it(false, '11', '2026-12-20'), '山田 太郎', '9999')]);
    o.nd1 = go([X(it(true, 'xa000001', '2026-12-20'), '山田 太郎', '1234', ['s11']), X(it(false, '11', '2026-12-20'), '山田 太郎', '1234')]);
    o.nd2 = go([X(it(true, 'xa000001', '2026-12-20'), '山田 太郎', '1234'), X(it(false, '11', '2026-12-20'), '山田 太郎', '1234', ['xa000001'])]);
    o.three = go([X(it(true, 'xa000001', '2026-12-20'), '山田 太郎', '1234'), X(it(false, '11', '2026-12-20'), '山田 太郎', '1234'), X(it(false, '12', '2026-12-21'), '山田 太郎', '1234'), X(it(true, 'xb000001', '2026-12-20'), '川田 花子', '1')]);
    o.xx = go([X(it(true, 'xa000002', '2026-12-21'), '山田 太郎', '1234'), X(it(true, 'xa000001', '2026-12-20'), '山田 太郎', '1234')]);
    o.none = [bpnDupFind(null).length, bpnDupFind([]).length, bpnDupFind([X(it(true, 'xa000001', '2026-12-20'), '', '1')]).length];
    const sR = { name: 'a', deliveryDate: '2026-12-25', loaner: '', bpn: { kyo: 300000, biko: '予約の備考', ph: ['pabcdefgh1'], nd: ['xzz000001'] }, bp: { anken: 'taibutsu', hoken: 'A損保', vin: 'MK53S-123456' } };
    const xR = { name: 'a', loaner: '代車A (1111)', rentalLabel: 'レンタB (2222)', bpn: { kyo: 250000, parts: [{ w: 'p', a: 1000 }], ren: 5000, ln: { 0: { d: '2026-12-20', s: 2 }, 3: { k: '現金' } }, biko: 'Excel の備考', col: 'r', out: '2026-12-26', ph: ['pabcdefgh2'], off: 0 }, bp: { anken: 'sharyo', menseki: '5', hoken: 'B損保' } };
    o.mx = bpnDupMerge(sR, xR, 'x'); o.ms = bpnDupMerge(sR, xR, 's');
    o.m0 = bpnDupMerge({ name: 'a', deliveryDate: '2026-12-26' }, { name: 'a', bpn: { kyo: 1000, out: '2026-12-26' }, bp: { anken: 'jippi' } }, 'x');
    o.mE = bpnDupMerge({ name: 'a' }, { name: 'a' }, 's');
    o.clean = [JSON.stringify(bpnClean({ nd: ['xa000001', 'xa000001', 's12', '<script>', 5, 'a'] })), JSON.stringify(bpnClean({ nd: [] })), JSON.stringify(bpnClean({ nd: 'x' })), bpnSummary({ nd: ['s12'] })];
    return o; } catch (e) { return { err: String(e && e.stack || e) }; } });
  if (pure.missing || pure.err) t('決まりの関数を画面から呼べる', false, pure);
  else {
    t('  決まり：お名前は、空白・様・(株)／株式会社・全角半角のちがいを見ない。違うお名前は別', pure.nm.every(Boolean), pure.nm);
    t('  決まり：ナンバーは数字だけで比べる（全角・頭の0・空）', J(pure.no) === J(['1234', '12', '', '']), pure.no);
    t('  決まり：お名前＋ナンバーが合う＋10日ちがい → たぶん同じ車。左＝スケジュールから来た行・まとめられる', J(pure.same) === J(['s11~xa000001,same,1,0,0,10']), pure.same);
    t('  決まり：14日まで＝たぶん同じ車／15日から＝別の車かも', /,same,1,0,0,14$/.test(pure.d14[0] || '') && /,weak,1,0,0,15$/.test(pure.d15[0] || '') && /,weak,/.test(pure.far[0] || ''), [pure.d14, pure.d15, pure.far]);
    t('  決まり：ナンバーが違う → 別の車かも（noDiff）／片方のナンバーが空 → 合うと見る（noMiss）', J(pure.nodiff) === J(['s11~xa000001,weak,1,1,0,0']) && J(pure.nomiss) === J(['s11~xa000001,same,1,0,1,0']), [pure.nodiff, pure.nomiss]);
    t('  決まり：「別の車」の印（どちらか片方にあればよい）の組は出さない', pure.nd1.length === 0 && pure.nd2.length === 0, [pure.nd1, pure.nd2]);
    t('  決まり：同じお名前が3行 → 3組（まとめられる組が先）。1行だけのお名前は出さない', pure.three.length === 3 && /^s11~xa000001,same,1/.test(pure.three[0]) && /^s12~xa000001,same,1/.test(pure.three[1]) && /^s11~s12,same,0/.test(pure.three[2]), pure.three);
    t('  決まり：管理表だけの行どうし → 左は入庫日の早い方・まとめるボタンは無い（mix でない）', J(pure.xx) === J(['xa000001~xa000002,same,0,0,0,1']), pure.xx);
    t('  決まり：空・お名前なしは何も出さない', J(pure.none) === J([0, 0, 0]), pure.none);
    { const b = pure.mx.bpn || {}, p = pure.mx.bpPatch || {};
      t('  まとめ（右の金額を残す）：金額・部品外注・入金・伝票の段は右の行のものをまるごと', b.kyo === 250000 && b.ren === 5000 && J(b.parts) === J([{ w: 'p', a: 1000 }]) && J(b.ln) === J({ 0: { d: '2026-12-20', s: 2 }, 3: { k: '現金' } }), b);
      t('  まとめ：納車日（予約と違う時だけ）・色・写真（両方）・「別の車」の印・備考（両方＋工場代車・BPレンタカーの字）', b.out === '2026-12-26' && b.col === 'r' && J(b.ph) === J(['pabcdefgh1', 'pabcdefgh2']) && J(b.nd) === J(['xzz000001']) && b.biko === '予約の備考／Excel の備考／工場代車 代車A (1111)／BPレンタカー レンタB (2222)' && !b.off, b);
      t('  まとめ（右の金額を残す）：案件・免責は右のもの（金額と一緒に動かす）。保険会社は残す行に入っていればそのまま・ほかの項目は消さない', p.anken === 'sharyo' && p.menseki === '5' && p.souhou === '' && p.hoken === undefined && pure.mx.bp.hoken === 'A損保' && pure.mx.bp.vin === 'MK53S-123456' && pure.mx.bp.anken === 'sharyo' && pure.mx.bpSame === false, [p, pure.mx.bp]); }
    { const b = pure.ms.bpn || {};
      t('  まとめ（左の金額を残す）：金額は左のまま（右の金額・入金は入れない）・案件も左のまま', b.kyo === 300000 && !b.ren && !b.parts && !b.ln && b.col === 'r' && J(pure.ms.bpPatch) === J({}) && pure.ms.bpSame === true, [b, pure.ms.bpPatch]); }
    t('  まとめ：予約の納車日と同じ日は持たない／残す行に案件が無ければ右の案件を入れる／どちらも空なら何も書かない', !pure.m0.bpn.out && pure.m0.bpn.kyo === 1000 && pure.m0.bp.anken === 'jippi' && pure.mE.bpn === null && pure.mE.bp === null && pure.mE.bpSame === true, [pure.m0, pure.mE]);
    t('  「別の車」の印の形：重なり・形の合わない物を落とす／空なら持たない／操作履歴の言葉', pure.clean[0] === J({ nd: ['xa000001', 's12'] }) && pure.clean[1] === 'null' && pure.clean[2] === 'null' && /「別の車」の印1件/.test(pure.clean[3]), pure.clean);
  }

  head('① ボタン');
  const top = await page.evaluate(() => { const g = s => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : null; };
    return { d: g('[data-bpndup]'), b: g('[data-bpntodo]'), p: g('[data-bpngal]'), barH: (document.querySelector('[data-bpnpage]').firstElementChild || document.body).getBoundingClientRect().height, tilesH: (g('[data-bpntiles]') || {}).height,
      th: g('[data-bpntable] thead'), ti: g('[data-bpntiles]'), txt: (document.querySelector('[data-bpndup]') || {}).innerText }; });
  t('「👥 重なり 4」のボタンが出る（数＝たぶん同じ車の組。別の車かも＝2組は目印に持つ）', /重なり\s*4/.test(top.txt || '') && await at('[data-bpndup]') === '4' && await at('[data-bpndupw]') === '2', [top.txt, await at('[data-bpndupw]')]);
  t('ボタンは「⚠ 未処理分」のすぐ右・「📷 写真で見る」のすぐ左・同じ段', !!top.d && !!top.b && !!top.p && Math.abs(top.d.top - top.b.top) < 6 && top.b.right <= top.d.left + 1 && top.d.left - top.b.right < 16 && top.d.right <= top.p.left + 1 && top.p.left - top.d.right < 16, [top.b, top.d, top.p]);
  t('金額の枠の段は1行のまま・上の段も1行のまま（幅1366）・表の見出しはすぐ下', top.tilesH > 10 && top.tilesH < 36 && top.barH < 50 && top.th.top - top.ti.bottom < 14, [top.tilesH, top.barH]);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  head('② 一覧の窓');
  await openDup();
  let ps = await pairs();
  const ID = { ichiro: 's1001~xdup00001', mihon: 's1002~xdup00002', hanako: 's1003~xdup00003', jiro: 's1004~xdup00004', shige: 's2001~s2002', taro: 'xdup00005~xdup00006' };
  const by = id => ps.find(p => p.id === id) || {};
  t('窓が出る：たぶん同じ車 4組・同じお名前（別の車かも）2組', await at('[data-bpndupmodal]') === '6' && await at('[data-bpndupcnt]') === '4:2' && ps.length === 6 && ps.filter(p => p.sec === 'same').length === 4 && ps.filter(p => p.sec === 'weak').length === 2, [await at('[data-bpndupcnt]'), ps.map(p => p.id + ':' + p.sec)]);
  t('たぶん同じ車：お名前の書き方（空白・様・全角のナンバー／(株)と株式会社・2日ちがい）が違っても見つける', by(ID.ichiro).kind === 'same' && by(ID.mihon).kind === 'same' && /2 日ちがう/.test(by(ID.mihon).why), [by(ID.ichiro).kind, by(ID.mihon).why]);
  t('左＝スケジュールから来た行・右＝管理表だけの行（行の番号も合っている）', by(ID.ichiro).a === 's' && by(ID.ichiro).b === 'x' && by(ID.ichiro).ar === SR('honten', '09:00') && by(ID.ichiro).br === XR(YM, 'xdup00001') && by(ID.mihon).a === 's' && by(ID.mihon).br === XR(YMD2, 'xdup00002'), by(ID.ichiro));
  t('別の車かも：ナンバーが違う組（まとめるボタンなし）／片方が空で40日 離れている組（まとめるボタンあり）', by(ID.hanako).kind === 'weak' && /ナンバーが違う/.test(by(ID.hanako).why) && !by(ID.hanako).merge && by(ID.jiro).kind === 'weak' && /片方が空/.test(by(ID.jiro).why) && /40 日 離れている/.test(by(ID.jiro).why) && by(ID.jiro).merge, [by(ID.hanako), by(ID.jiro).why]);
  t('スケジュールの行どうし・管理表だけの行どうしも出る（まとめるボタンは無い・消すボタンはある）', by(ID.shige).kind === 'same' && by(ID.shige).a === 's' && by(ID.shige).b === 's' && !by(ID.shige).merge && by(ID.taro).a === 'x' && by(ID.taro).b === 'x' && !by(ID.taro).merge && (await page.$$(P(ID.shige) + ' [data-bpndupdel]')).length === 2);
  t('消した分の行（同じお名前）・1行だけのお名前・鈑金でない予約は出ていない', !ps.some(p => /xdup00007|xdup00008|s1005/.test(p.id)) && !ps.some(p => /ひとり|整備　五郎/.test(p.txt)), ps.map(p => p.id));
  t('まとめるボタンは3組（スケジュールの行 ↔ 管理表だけの行で、ナンバーが食い違わない組）', ps.filter(p => p.merge).length === 3 && by(ID.ichiro).merge && by(ID.mihon).merge, ps.filter(p => p.merge).map(p => p.id));
  { const c = await page.evaluate(sel => { const e = document.querySelector(sel); const k = s => e.querySelector('[data-bpndupcard="' + s + '"]'); return { a: k('a').innerText, b: k('b').innerText, ak: k('a').querySelector('[data-bpndupkyo]').getAttribute('data-bpndupkyo'), bk: k('b').querySelector('[data-bpndupkyo]').getAttribute('data-bpndupkyo') }; }, P(ID.ichiro));
    t('カードの中身：どこから来た行か・店・入庫・車名・ナンバー・協定額・状態・案件・備考', /スケジュールから/.test(c.a) && /本店/.test(c.a) && /ハスラー/.test(c.a) && /1234/.test(c.a) && c.ak === '0' && /金額まだ/.test(c.a) && /管理表だけの行/.test(c.b) && c.bk === '165000' && /165,000円/.test(c.b) && /車両保険/.test(c.b) && /Excel の備考/.test(c.b) && /代車 みほん代車/.test(c.b), c); }
  if (process.env.SHOT2) await page.screenshot({ path: process.env.SHOT2 });
  t('★窓を開いただけでは、保存先は1文字も変わっていない', await kvAll() === kv0);
  await page.keyboard.press('Escape'); await W(250);
  const escOk = !(await page.$('[data-bpndupmodal]'));
  await openDup(); await page.mouse.click(8, 8); await W(250);
  t('閉じ方：Esc・外の暗い所・「✕ 閉じる」', escOk && !(await page.$('[data-bpndupmodal]')));
  await openDup(); await page.click(P(ID.jiro) + ' [data-bpndupgo="' + XR(YM40, 'xdup00004') + '"]'); await W(900);
  t('「この行を見る」→ 窓が閉じて、その月のその行が見えている', !(await page.$('[data-bpndupmodal]')) && await ymNow() === YM40 && await hasRow(XR(YM40, 'xdup00004')), [await ymNow()]);

  head('③ 1つにまとめる（左＝金額まだ・右＝金額あり）');
  await openDup();
  const sBefore = J(await kvGet('honten-sched')), sandaBefore = J(await kvGet('sanda-sched'));
  await page.click(P(ID.ichiro) + ' [data-bpndupmerge]'); await W(250);
  const ask1 = await page.evaluate(sel => { const e = document.querySelector(sel + ' [data-bpndupask]'); return e ? { k: e.getAttribute('data-bpndupask'), t: e.innerText, yes: [...e.querySelectorAll('[data-bpndupyes]')].map(b => b.getAttribute('data-bpndupyes')) } : null; }, P(ID.ichiro));
  t('押すと、その場でたずねる（確認の窓は出さない）：右の行の金額などを入れて、右は「消した分」へ', !!ask1 && ask1.k === 'merge' && J(ask1.yes) === J(['x']) && /消した分/.test(ask1.t) && /金額/.test(ask1.t) && dialogs === 0, ask1);
  if (process.env.SHOT3) await page.screenshot({ path: process.env.SHOT3 });
  await page.click(P(ID.ichiro) + ' [data-bpndupno]'); await W(250);
  t('「やめる」→ 元のボタンに戻る・1文字も書いていない', !(await page.$(P(ID.ichiro) + ' [data-bpndupask]')) && !!(await page.$(P(ID.ichiro) + ' [data-bpndupmerge]')) && await kvAll() === kv0);
  await page.click(P(ID.ichiro) + ' [data-bpndupmerge]'); await W(200);
  await page.click(P(ID.ichiro) + ' [data-bpndupyes="x"]');
  await until(async () => (await msg()) && !(await page.$('[data-bpndupbusy]')));
  let m = await msg();
  t('「まとめる」→「✔ まとめました」の知らせ', !!m && m.k === 'ok' && /まとめました/.test(m.t) && /鈑金/.test(m.t) && /165,000円/.test(m.t), m);
  const s1 = await until(async () => { const r = await sRow('honten', '09:00'); return r && r.bpn && r.bpn.kyo === 165000 && r.bp && r.bp.anken ? r : null; });
  const x1 = await until(async () => { const r = await xRow(YM, 'xdup00001'); return r && r.bpn && r.bpn.off ? r : null; });
  t('★スケジュールの行に、金額・部品外注・入金・伝票の段・色・納車日が入った', !!s1 && s1.bpn.kyo === 165000 && J(s1.bpn.parts) === J([{ w: 'みほん部品', a: 40000 }]) && s1.bpn.ren === 22000 && J(s1.bpn.ln) === J({ 0: { d: TODAY, s: 2 }, 3: { k: '現金' } }) && s1.bpn.col === 'r' && s1.bpn.out === TODAY && !s1.bpn.off, s1 && s1.bpn);
  t('★案件・免責・保険会社も入った（鈑金修理代＝協定額−免責 が右の行と同じになる）／備考に右の備考と「工場代車」の字', !!s1 && s1.bp && s1.bp.anken === 'sharyo' && String(s1.bp.menseki) === '5' && s1.bp.hoken === 'みほん損害保険' && s1.bpn.biko === 'Excel の備考／工場代車 みほん代車 (1111)', s1 && [s1.bp, s1.bpn.biko]);
  t('予約のほかの項目（お名前・車名・ナンバー・担当・内容・id）は1文字も変わっていない', !!s1 && s1.name === '鈑金　一郎' && s1.carType === 'ハスラー' && s1.no === '1234' && s1.staff === '検査　太郎' && s1.content === '鈑金の検査' && s1.id === 1001 && s1.work === 'B', s1);
  t('★管理表だけの行は「消した分」になった（金額はそのまま残っている＝戻せる）', !!x1 && x1.bpn.off === 1 && x1.bpn.kyo === 165000 && x1.name === '鈑金 一郎様', x1 && x1.bpn);
  { const sNow = await kvGet('honten-sched'), b = JSON.parse(sBefore); delete sNow[T0]['09:00']; delete b[T0]['09:00'];
    const bx = await kvGet('bpx-' + YM); const others = ['xdup00003', 'xdup00005', 'xdup00006', 'xdup00007', 'xdup00008'].every(k => J(bx[k]) === J(BX[YM][k]));
    t('★ほかの予約・三田店・ほかの管理表だけの行は1文字も変わっていない', J(sNow) === J(b) && J(await kvGet('sanda-sched')) === sandaBefore && others); }
  ps = await until(async () => { const v = await pairs(); return v.length === 5 ? v : null; }) || await pairs();
  t('まとめた組は一覧から消える（たぶん同じ車 3組）・ボタンの数も 3', ps.length === 5 && !ps.some(p => p.id === ID.ichiro) && await at('[data-bpndupcnt]') === '3:2' && await at('[data-bpndup]') === '3', [ps.map(p => p.id), await at('[data-bpndup]')]);
  await page.click('[data-bpndupmsggo]'); await W(900);
  const rowTxt = await page.evaluate(id => { const trs = [...document.querySelectorAll('tr[data-bpnrow]')].filter(e => e.getAttribute('data-bpnrow') === id); const a0 = document.querySelector('[data-bpnk="' + id + ':a0"]'); return trs.map(e => e.innerText).join(' ') + ' ／修理代の欄 ' + (a0 ? a0.value : ''); }, SR('honten', '09:00'));   // 鈑金修理代は v3.186.0 から打てる欄＝欄の字を読む
  t('「その行を見る」→ 窓が閉じて、まとめた行が表に見えている（粗利 125,000・鈑金修理代 115,000＝協定額−免責・車両保険）', !(await page.$('[data-bpndupmodal]')) && await ymNow() === YM && await hasRow(SR('honten', '09:00')) && /125,000/.test(rowTxt) && /修理代の欄 115,000/.test(rowTxt) && /車両保険/.test(rowTxt), [await ymNow(), rowTxt.slice(0, 300)]);
  t('表に、消した方の行は出ていない（「🗑 消した分」に入っている）', !(await hasRow(XR(YM, 'xdup00001'))) && /消した分\s*2/.test(await page.innerText('[data-bpnfilt="off"]')), await page.innerText('[data-bpnfilt="off"]').catch(() => ''));

  head('④ 両方に金額がある時');
  await openDup();
  await page.click(P(ID.mihon) + ' [data-bpndupmerge]'); await W(250);
  const ask2 = await page.evaluate(sel => { const e = document.querySelector(sel + ' [data-bpndupask]'); return e ? { t: e.innerText, yes: [...e.querySelectorAll('[data-bpndupyes]')].map(b => b.getAttribute('data-bpndupyes') + ':' + b.innerText) } : null; }, P(ID.mihon));
  t('どちらの金額を残すかをたずねる（左 300,000円／右 250,000円）', !!ask2 && /両方に金額/.test(ask2.t) && ask2.yes.length === 2 && /^s:左（300,000円）/.test(ask2.yes[0]) && /^x:右（250,000円）/.test(ask2.yes[1]), ask2);
  await page.click(P(ID.mihon) + ' [data-bpndupyes="s"]');
  await until(async () => (await msg()) && !(await page.$('[data-bpndupbusy]')));
  const x2 = await until(async () => { const r = await xRow(YMD2, 'xdup00002'); return r && r.bpn && r.bpn.off ? r : null; });
  const s2 = await sRow('honten', '10:00');
  t('「左を残す」→ スケジュールの行の金額は 300,000 のまま（右の入金日は入れない）・右は「消した分」', !!x2 && x2.bpn.kyo === 250000 && !!s2 && s2.bpn.kyo === 300000 && !s2.bpn.ln && (await msg()).k === 'ok', [s2 && s2.bpn, x2 && x2.bpn]);

  head('⑤ 別の車（このまま）');
  await page.click(P(ID.hanako) + ' [data-bpndupkeep]');
  await until(async () => (await msg()) && !(await page.$('[data-bpndupbusy]')) && !(await page.$(P(ID.hanako))));
  const s3 = await until(async () => { const r = await sRow('honten', '11:00'); return r && r.bpn && r.bpn.nd ? r : null; }), x3 = await until(async () => { const r = await xRow(YM, 'xdup00003'); return r && r.bpn && r.bpn.nd ? r : null; });
  t('両方の行に相手の印が付く（金額・消した印には触らない）', !!s3 && J(s3.bpn) === J({ nd: ['xdup00003'] }) && !!x3 && J(x3.bpn.nd) === J(['s1003']) && x3.bpn.kyo === 50000 && !x3.bpn.off, [s3 && s3.bpn, x3 && x3.bpn]);
  t('その組は一覧から消える（別の車かも 1組）・知らせ・「別の車にした行：2 行」', !(await page.$(P(ID.hanako))) && await at('[data-bpndupcnt]') === '2:1' && /別の車として/.test((await msg()).t) && await at('[data-bpndupnd]') === '2', [await at('[data-bpndupcnt]'), await at('[data-bpndupnd]')]);
  await closeDup(); await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-dashtile="bpn"]', { timeout: 60000 }).catch(() => {});
  if (!(await page.$('[data-bpntable]'))) { await W(1500); await page.click('[data-dashtile="bpn"]'); await page.waitForSelector('[data-bpntable]', { timeout: 20000 }); }
  await page.waitForFunction(() => { const b = document.querySelector('[data-bpndup]'); return b && b.getAttribute('data-bpndup') === '2'; }, null, { timeout: 15000 }).catch(() => {});
  await openDup(); ps = await pairs();
  t('開き直しても：まとめた組・別の車にした組は出ない（たぶん同じ車 2組・別の車かも 1組）', await at('[data-bpndupcnt]') === '2:1' && !ps.some(p => [ID.ichiro, ID.mihon, ID.hanako].indexOf(p.id) >= 0), [await at('[data-bpndupcnt]'), ps.map(p => p.id)]);
  await page.click('[data-bpndupreset]');
  await until(async () => (await msg()) && !!(await page.$(P(ID.hanako))));
  const s3b = await until(async () => { const r = await sRow('honten', '11:00'); return r && !r.bpn ? r : null; }), x3b = await until(async () => { const r = await xRow(YM, 'xdup00003'); return r && r.bpn && !r.bpn.nd ? r : null; });
  t('「もう一度 出す」→ 印が外れて、その組がまた出る（行は元の中身に戻る）', !!(await page.$(P(ID.hanako))) && !!s3b && !!x3b && J(x3b.bpn) === J({ kyo: 50000 }) && !(await page.$('[data-bpndupnd]')), [s3b && s3b.bpn, x3b && x3b.bpn]);

  head('⑥ 片方を消す');
  await page.click(P(ID.shige) + ' [data-bpndupdel="b"]'); await W(250);
  const ask3 = await page.evaluate(sel => { const e = document.querySelector(sel + ' [data-bpndupask]'); return e ? { k: e.getAttribute('data-bpndupask'), t: e.innerText } : null; }, P(ID.shige));
  t('「右を消す」→ その場でたずねる（消した分から戻せる・金額の無い行なので金額の注意は出ない）', !!ask3 && ask3.k === 'del' && /右の行/.test(ask3.t) && /消した分/.test(ask3.t) && !/金額が入っています/.test(ask3.t), ask3);
  await page.click(P(ID.shige) + ' [data-bpndupno]'); await W(200);
  await page.click(P(ID.shige) + ' [data-bpndupdel="a"]'); await W(250);
  const ask4 = await page.evaluate(sel => (document.querySelector(sel + ' [data-bpndupask]') || {}).innerText || '', P(ID.shige));
  t('金額のある行を消そうとすると「★この行には金額が入っています（金額は移りません）」', /金額が入っています/.test(ask4) && /左の行/.test(ask4), ask4);
  await page.click(P(ID.shige) + ' [data-bpndupno]'); await W(200);
  await page.click(P(ID.shige) + ' [data-bpndupdel="b"]'); await W(200); await page.click(P(ID.shige) + ' [data-bpndupyes="del"]');
  await until(async () => (await msg()) && !(await page.$(P(ID.shige))));
  const g1 = await until(async () => { const r = await sRow('sanda', '10:00'); return r && r.bpn && r.bpn.off ? r : null; }), g0 = await sRow('sanda', '09:00');
  t('「消す」→ 右の行だけ「消した分」に（左の行・予約そのものはそのまま）・組は消える', !!g1 && J(g1.bpn) === J({ off: 1 }) && g1.name === '三田　重子' && !!g0 && J(g0.bpn) === J({ kyo: 120000 }) && !(await page.$(P(ID.shige))) && /消しました/.test((await msg()).t), [g1 && g1.bpn, g0 && g0.bpn]);
  await page.click(P(ID.taro) + ' [data-bpndupdel="b"]'); await W(200); await page.click(P(ID.taro) + ' [data-bpndupyes="del"]');
  await until(async () => (await msg()) && !(await page.$(P(ID.taro))));
  const t6 = await until(async () => { const r = await xRow(YM, 'xdup00006'); return r && r.bpn && r.bpn.off ? r : null; }), t5 = await xRow(YM, 'xdup00005');
  t('管理表だけの行どうしでも、片方だけ「消した分」に', !!t6 && !!t5 && J(t5.bpn) === J({ kyo: 70000 }) && await at('[data-bpndupcnt]') === '0:2', [t5 && t5.bpn, t6 && t6.bpn, await at('[data-bpndupcnt]')]);

  head('⑦ 店のしぼり');
  await closeDup();
  await page.click('[data-bpnstorebtn="sanda"]'); await W(400);
  t('三田店にしぼると、三田店の組は無い＝ボタンを出さない', !(await page.$('[data-bpndup]')));
  await page.click('[data-bpnstorebtn="honten"]'); await W(400);
  t('本店にしぼると、本店の組だけ（別の車かも 2組・たぶん同じ車 0）', await at('[data-bpndup]') === '0' && await at('[data-bpndupw]') === '2', [await at('[data-bpndup]'), await at('[data-bpndupw]')]);
  await page.click('[data-bpnstorebtn="all"]'); await W(400);

  head('⑧ 途中で保存できなかった時');
  await openDup();
  // 右の行（管理表だけの行）を、ほかの人が先に入れ物から外した事にする（画面はまだ知らない）
  await page.evaluate(([k, id]) => { const d = window.__fakeFb.docs('kv').find(x => x.id === k); const v = typeof d.data.v === 'string' ? JSON.parse(d.data.v) : JSON.parse(JSON.stringify(d.data.v)); delete v[id]; window.__fakeFb.set(k, v); }, [STOR + 'bpx-' + YM40, 'xdup00004']);
  await page.click(P(ID.jiro) + ' [data-bpndupmerge]'); await W(200); await page.click(P(ID.jiro) + ' [data-bpndupyes="x"]');
  await until(async () => (await msg()) && !(await page.$('[data-bpndupbusy]')));
  m = await msg();
  const s4 = await until(async () => { const r = await sRow('honten', '13:00'); return r && r.bpn && r.bpn.kyo === 88000 ? r : null; });
  t('金額はスケジュールの行へ入り、右の行を消せなかった事を赤い字で知らせる（黙って終わらない・無くなった行を作り直さない）', !!m && m.k === 'ng' && /金額はスケジュールの行へ入れました/.test(m.t) && /消せませんでした/.test(m.t) && !!s4 && !(await xRow(YM40, 'xdup00004')), [m, s4 && s4.bpn]);

  head('⑨ まとめ');
  await closeDup();
  t('確認の窓（confirm／alert）を1回も出していない', dialogs === 0, dialogs);
  t('画面のエラーが出ていない', errs.length === 0, errs);
  { const keys = await page.evaluate(stor => window.__fakeFb.docs('kv').map(d => d.id).filter(k => k.indexOf(stor) === 0).map(k => k.slice(stor.length)).filter(k => !/^oplog-|diag-|locks|gasping|snap/.test(k)).sort(), STOR), k0 = JSON.parse(kv0).map(x => x[0].slice(STOR.length)).sort();
    t('★新しい入れ物（キー）を1つも作っていない', J(keys.filter(k => k0.indexOf(k) < 0)) === J([]), keys.filter(k => k0.indexOf(k) < 0)); }

  await browser.close(); server.close();
  console.log(NL + '結果：' + pass + ' 件 OK ／ ' + fail + ' 件 NG');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('検査が止まりました：', e); process.exit(1); });
function J(v) { return JSON.stringify(v); }

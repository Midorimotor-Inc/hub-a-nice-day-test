// bp_todo_test.js ── 鈑金の管理表：「⚠ 未処理分」のボタンと一覧の窓／「💴 金額でさがす」（v3.184.0・2026-12-27）
//   見ること：⓪ 決まり（金額からさがす＝1行・まとめた合計・協定額・近い金額／消した分は出さない）
//             ① 表の上の「前の月までの分」の帯が無い・「未処理分」のボタンが「写真で見る」のとなり・上の段が1行
//             ② ボタン → 一覧の窓（古い月が先・月の見出し・行ごとの札）・しぼる・行を押すとその月のその行へ・閉じ方
//             ③ 金額を打つ → 合う車が出る（全角・桁区切りでも）・押すとその月のその行へ・見つからない時
//             ④ どれも読むだけ（保存先が1文字も変わらない）・確認の窓を出さない
//   本物の画面（index_dev.html）を、にせの firebase の上で動かす。お名前・金額はすべて架空。日付は「きょう」から数える。
//   実行: node bp_todo_test.js      SHOT=<保存先.png>（上の段）・SHOT2=<保存先.png>（一覧の窓）・SHOT3=<保存先.png>（金額の結果）
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const DIR = __dirname, PORT = 8616, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10);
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
const P1 = new Date(now.getFullYear(), now.getMonth() - 1, 10), YM1 = iso(P1).slice(0, 7);
const P2 = new Date(now.getFullYear(), now.getMonth() - 2, 12), YM2 = iso(P2).slice(0, 7);
const X = (st, d, name, car, no, extra) => Object.assign({ st, inD: iso(d), name, carType: car, no, work: 'B', at: 1, u: 1 }, extra || {});
const SEED = {
  [STOR + 'insp']: {}, [STOR + 'insp-arch']: {},
  // スケジュールから来る鈑金の予約（きょう・本店・金額あり・入金まだ）
  [STOR + 'honten-sched']: { [T0]: { '09:00': { name: '鈑金　一郎', carType: 'ハスラー', no: '1234', work: 'B', qkind: [], content: '鈑金の検査', staff: '検査　太郎', bookingStatus: 'new', store: 'honten', at: 1001, id: 1001, bpn: { kyo: 165000 } } } },
  [STOR + 'sanda-sched']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'k1', name: '検査　太郎', myNumber: 1, badge: 'bodywork', store: 'honten' }], [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {}, [STOR + 'honten-dayoff']: {}, [STOR + 'honten-pleave']: {},
  [STOR + 'honten-cars']: [], [STOR + 'sanda-cars']: [], [STOR + 'rentalcars']: [], [STOR + 'honten-lres']: {}, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {}, [STOR + 'cf-index']: [],
  [STOR + 'bpx-index']: { [YM2]: 1, [YM1]: 1, [YM]: 1 },
  [STOR + 'bpx-' + YM2]: {
    xtodo00001: X('honten', P2, '山田　未入', 'ワゴンR', '5050', { bpn: { kyo: 233300 } }),                                                         // 入金待ち 233,300
    xtodo00002: X('sanda', P2, '経理　待子', 'アルト', '2222', { bpn: { kyo: 100000, ren: 39600, ln: { 0: { d: iso(P2) }, 3: { d: iso(P2) } } } }),   // 入金済み・経理へまだ
  },
  [STOR + 'bpx-' + YM1]: {
    xtodo00003: X('honten', P1, '株式会社みほん運輸', 'キャリイ', '8080', { bp: { anken: 'sharyo', menseki: '5', hoken: 'みほん損害保険' }, bpn: { kyo: 300000, ren: 22000 } }),   // 修理代 250,000・免責 50,000・レンタ 22,000（どれも入金待ち）
    xtodo00004: X('honten', P1, '完了　済男', 'スイフト', '3030', { bpn: { kyo: 80000, ln: { 0: { d: iso(P1), e: iso(P1), s: 2 } } } }),              // 全部 終わり
    xtodo00005: X('sanda', P1, '消した　人', 'ソリオ', '4040', { bpn: { kyo: 233300, off: 1 } }),                                                    // 管理表から消した分
  },
  [STOR + 'bpx-' + YM]: {
    xtodo00006: X('sanda', now, '今月　待男', 'ジムニー', '6060', { bpn: { kyo: 55000 } }),
  },
};
const XR = (ym, id) => 'x|' + ym + '|' + id;

(async () => {
  head('⓪ ファイルの中身・決まり');
  const src = fs.readFileSync(HTML, 'utf8');
  const a0 = src.indexOf('// ╔══ 鈑金：入金・粗利の管理表'), b0 = src.indexOf('// ╚══ 鈑金：入金・粗利の管理表：ここまで');
  const blk = a0 >= 0 && b0 > a0 ? src.slice(a0, b0).split(/\r?\n/).filter(l => !/^\s*\/\//.test(l)).join(NL) : '';
  t('管理表の部品の中から、保存の関数（fbTxn／fbSet／sSet／sGet）をじかに呼んでいない', blk.length > 1000 && !/\b(fbTxn|fbSet|sSet|sGet)\(/.test(blk));
  t('表の上の帯（「⚠ 前の月までの分：」）を描く所が無い＝帯に戻していない', src.indexOf('⚠ 前の月までの分：{olds.length} 件') < 0 && src.indexOf('data-bpnold={olds.length} style=') < 0);
  { const a = src.indexOf('<div data-bpnamtbox="1"'), b = src.indexOf('{/* ★未処理分（v3.184.0'), p = a >= 0 && b > a ? src.slice(a, b) : '';
    const c = src.indexOf('{todo&&ReactDOM.createPortal('), d = src.indexOf('{/* この月の合計'), q = c >= 0 && d > c ? src.slice(c, d) : '';
    t('金額の欄・一覧の窓に PC で使わない部品が無い（select・type=number/date/tel・inputMode・confirm）', p.length > 500 && q.length > 500 && !/<select|type="(number|date|tel)"|inputMode|window\.confirm/.test(p + q), [p.length, q.length]); }
  { const m = src.match(/const BPN_AMT_NEAR=[\s\S]*?\n  return out\.slice\(0,BPN_AMT_MAX\);\r?\n\};/);
    let f = null; try { f = m ? new Function(m[0] + 'return bpnAmtFind;')() : null; } catch (e) { f = null; }
    const R = (id, ym, amt, ls, kyo) => ({ id, ym, r: { amt, ls, kyo } });
    const list = [
      R('a', '2026-10', [233300, 0, 0, 0, 0], ['wait', 'none', 'none', 'none', 'none'], 233300),
      R('b', '2026-11', [250000, 50000, 0, 22000, 0], ['wait', 'wait', 'none', 'wait', 'none'], 300000),
      R('c', '2026-11', [233300, 0, 0, 0, 0], ['done', 'none', 'none', 'none', 'none'], 233300),
      R('d', '2026-12', [100000, 0, 0, 39600, 0], ['paid', 'none', 'none', 'paid', 'none'], 100000),
    ];
    const go = n => f ? f(list, n).map(h => h.x.id + ':' + h.kind + ':' + h.is.join('') + ':' + h.diff) : null;
    t('  決まり：1行がぴったり → line。まだ入金していない行が先（入金済みの同じ金額は後ろ）', !!f && J(go(233300)) === J(['a:line:0:0', 'c:line:0:0']), go(233300));
    t('  決まり：まとめた合計がぴったり → sum（修理代＋レンタカー／修理代＋免責＋レンタカー）', !!f && J(go(272000)) === J(['b:sum:03:0']) && J(go(322000)) === J(['b:sum:013:0']) && J(go(139600)) === J(['d:sum:03:0']), [go(272000), go(322000), go(139600)]);
    t('  決まり：協定額がその金額（鈑金修理代＋免責代）→ kyo', !!f && J(go(300000)) === J(['b:kyo:01:0']), go(300000));
    t('  決まり：近い金額（手数料を引かれた時）→ near・差が出る。1,000円より離れたら出さない', !!f && J(go(271560)) === J(['b:near:03:440']) && go(270900).length === 0, [go(271560), go(270900)]);
    t('  決まり：5,000円より小さい金額では「近い金額」を出さない／0・空は何も出さない', !!f && f([R('e', '2026-12', [3300, 0, 0, 0, 0], ['wait', 'none', 'none', 'none', 'none'], 3300)], 3000).length === 0 && f(list, 0).length === 0 && f(null, 5).length === 0); }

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
  await page.waitForFunction(() => { const b = document.querySelector('[data-bpntodo]'); return b && b.getAttribute('data-bpntodo') === '5'; }, null, { timeout: 15000 }).catch(() => {});
  const kvAll = () => page.evaluate(stor => JSON.stringify(window.__fakeFb.docs('kv').filter(d => d.id.indexOf(stor + 'oplog-') !== 0 && !/diag-|locks|gasping|snap/.test(d.id)).map(d => [d.id, d.data.v]).sort((a, b) => a[0] < b[0] ? -1 : 1)), STOR);
  const kv0 = await kvAll();
  const at = sel => page.getAttribute(sel, sel.match(/\[([a-z0-9-]+)/)[1]).catch(() => null);
  const ymNow = () => page.getAttribute('[data-bpnym]', 'data-bpnym');
  const hasRow = id => page.evaluate(id => { const tr = [...document.querySelectorAll('tr[data-bpnrow]')].find(e => e.getAttribute('data-bpnrow') === id); if (!tr) return false; const r = tr.getBoundingClientRect(), b = document.querySelector('[data-bpnbox]').getBoundingClientRect(); return r.bottom > b.top && r.top < b.bottom; }, id);

  head('① 上の段：帯が無い・「未処理分」のボタン');
  const top = await page.evaluate(() => { const g = s => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : null; };
    const b = g('[data-bpntodo]'), p = g('[data-bpngal]'), am = g('[data-bpnamtbtn]'), bar = (document.querySelector('[data-bpnpage]').firstElementChild || document.body).getBoundingClientRect(), ti = g('[data-bpntiles]'), th = g('[data-bpntable] thead'), box = g('[data-bpnbox]'), pg = g('[data-bpnpage]');
    return { am, barH: bar.height, txt: (document.querySelector('[data-bpnpage]') || {}).innerText || '', tag: (document.querySelector('[data-bpnold]') || {}).tagName, b, p, ti, th, box, pg, tilesH: ti && ti.height, btnTxt: (document.querySelector('[data-bpntodo]') || {}).innerText }; });
  t('表の上に「前の月までの分」の帯が出ていない', top.txt.indexOf('前の月までの分') < 0 && top.tag === 'BUTTON', [top.tag, top.txt.slice(0, 120)]);
  t('「⚠ 未処理分 5」のボタンが出る（前の月までの分は3件＝目印に持つ）', /未処理分\s*5/.test(top.btnTxt || '') && await at('[data-bpntodo]') === '5' && await at('[data-bpnold]') === '3', [top.btnTxt, await at('[data-bpntodo]'), await at('[data-bpnold]')]);
  t('ボタンは「📷 写真で見る」のすぐ左・同じ段', !!top.b && !!top.p && Math.abs(top.b.top - top.p.top) < 6 && top.b.right <= top.p.left + 1 && top.p.left - top.b.right < 16, [top.b, top.p]);
  t('「💴 金額」のボタンも同じ段（未処理分のすぐ左）・欄は出しっぱなしにしない', !!top.am && Math.abs(top.am.top - top.b.top) < 6 && top.am.right <= top.b.left + 1 && top.b.left - top.am.right < 16 && !(await page.$('[data-bpnamtq]')), [top.am, top.b]);
  t('金額の枠の段は1行のまま・上の段も1行のまま（幅1366）', top.tilesH > 10 && top.tilesH < 36 && top.barH < 50, [top.tilesH, top.barH]);
  t('表の見出しは、金額の枠の段のすぐ下（あいだに何も無い）', !!top.th && !!top.ti && top.th.top - top.ti.bottom < 14, [top.ti && top.ti.bottom, top.th && top.th.top]);
  console.log('  （表の見出しの上の端：ページの上から ' + Math.round(top.th.top - top.pg.top) + 'px／表の高さ ' + Math.round(top.box.height) + 'px）');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  head('② 一覧の窓');
  await page.click('[data-bpntodo]'); await W(300);
  const list = () => page.evaluate(() => [...document.querySelectorAll('[data-bpntodomodal] [data-bpntodorow]')].map(e => ({ id: e.getAttribute('data-bpntodorow'), txt: e.innerText.replace(/\s+/g, ' '), ln: [...e.querySelectorAll('[data-bpntodoln]')].map(c => c.getAttribute('data-bpntodoln')) })));
  let ls = await list();
  t('押すと一覧の窓が出る（5件）', ls.length === 5 && await at('[data-bpntodomodal]') === '5', ls.map(x => x.id));
  t('古い月が先・月ごとの見出し（3つ）・いま見ている月に印', await page.evaluate(([a, b, c]) => { const h = [...document.querySelectorAll('[data-bpntodoym]')]; return h.length === 3 && h[0].getAttribute('data-bpntodoym') === a && h[1].getAttribute('data-bpntodoym') === b && h[2].getAttribute('data-bpntodoym') === c && /いま見ている月/.test(h[2].innerText) && !/いま見ている月/.test(h[0].innerText); }, [YM2, YM1, YM]), ls.map(x => x.id));
  t('終わった予約・消した予約は出ない／スケジュールから来た予約も出る', !ls.find(x => /済男|消した/.test(x.txt)) && !!ls.find(x => /鈑金 一郎/.test(x.txt)) && ls[0].id === XR(YM2, 'xtodo00001'), ls.map(x => x.txt.slice(0, 30)));
  { const m = ls.find(x => x.id === XR(YM1, 'xtodo00003')), k = ls.find(x => x.id === XR(YM2, 'xtodo00002'));
    t('行に、終わっていない項目の札（項目・金額・入金待ち／経理まだ）', !!m && J(m.ln) === J(['0:wait', '1:wait', '3:wait']) && /鈑金修理代 250,000円/.test(m.txt) && /免責代 50,000円/.test(m.txt) && /レンタカー費用 22,000円/.test(m.txt) && !!k && J(k.ln) === J(['0:paid', '3:paid']) && /経理まだ/.test(k.txt), [m, k]);
    t('お名前は短く（株式会社 → (株)）・様つき', !!m && /\(株\)みほん運輸/.test(m.txt) && /様/.test(m.txt), m && m.txt); }
  t('上に合計（入金待ち 775,300円／経理へまだ 139,600円）', await page.evaluate(() => { const e = document.querySelector('[data-bpntodosum]'); return !!e && /入金待ち 775,300円/.test(e.innerText) && /経理へまだ 139,600円/.test(e.innerText); }), await page.evaluate(() => (document.querySelector('[data-bpntodosum]') || {}).innerText));
  // ★v3.184.1：行の右はしに、その車の未処理分の合計
  const tots = await page.evaluate(() => [...document.querySelectorAll('[data-bpntodomodal] [data-bpntodorow]')].map(e => { const num = v => Number(String(v).replace(/[^0-9]/g, '')) || 0, te = e.querySelector('[data-bpntodotot]'), lns = [...e.querySelectorAll('[data-bpntodoln]')];
    const tr = te ? te.getBoundingClientRect() : null, er = e.getBoundingClientRect(), lr = lns.map(c => c.getBoundingClientRect());
    return { has: !!te, attr: te ? Number(te.getAttribute('data-bpntodotot')) : -1, txt: te ? num(te.innerText) : -1, sum: lns.reduce((s, c) => s + num((c.innerText.match(/([\d,]+)円/) || [])[1]), 0), n: lns.length,
      right: tr ? Math.round(tr.right) : -1, rowRight: Math.round(er.right), afterTags: !!tr && lr.every(r => r.right <= tr.left + 1), inRow: !!tr && tr.top >= er.top - 1 && tr.bottom <= er.bottom + 1 }; }));
  t('行の右はしに、その車の未処理分の合計（札の金額の合計と同じ）', tots.length > 0 && tots.every(o => o.has && o.attr === o.sum && o.txt === o.sum && o.sum > 0), tots);
  t('  札が2つある車は、2つを足した金額', tots.some(o => o.n >= 2 && o.attr === o.sum), tots.map(o => [o.n, o.attr]));
  t('  合計はどの行も同じ右の位置・札より右・行の中', tots.every(o => o.right === tots[0].right && o.rowRight - o.right < 16 && o.afterTags && o.inRow), tots.map(o => [o.right, o.rowRight, o.afterTags, o.inRow]));
  if (process.env.SHOT2) await page.screenshot({ path: process.env.SHOT2 });
  await page.click('[data-bpntodof="wait"]'); await W(200); ls = await list();
  t('しぼる「入金待ち」→ 4件', ls.length === 4 && !ls.find(x => /待子/.test(x.txt)), ls.map(x => x.txt.slice(0, 20)));
  await page.click('[data-bpntodof="kei"]'); await W(200); ls = await list();
  t('しぼる「経理へ まだ」→ 1件', ls.length === 1 && /待子/.test(ls[0].txt), ls.map(x => x.txt.slice(0, 20)));
  await page.click('[data-bpntodof="all"]'); await W(200);
  await page.click('[data-bpntodorow="' + XR(YM1, 'xtodo00003') + '"]'); await W(900);
  t('行を押す → 窓が閉じて、その月（前の月）のその行が見えている', !(await page.$('[data-bpntodomodal]')) && await ymNow() === YM1 && await hasRow(XR(YM1, 'xtodo00003')), [await ymNow()]);
  await page.click('[data-bpntodo]'); await W(250); await page.keyboard.press('Escape'); await W(250);
  const c1 = !(await page.$('[data-bpntodomodal]'));
  await page.click('[data-bpntodo]'); await W(250); await page.mouse.click(8, 8); await W(250);
  const c2 = !(await page.$('[data-bpntodomodal]'));
  await page.click('[data-bpntodo]'); await W(250); await page.click('[data-bpntodoclose]'); await W(250);
  t('閉じ方：Esc・外の暗い所・「✕ 閉じる」', c1 && c2 && !(await page.$('[data-bpntodomodal]')), [c1, c2]);
  await page.click('[data-bpnstorebtn="sanda"]'); await W(300);
  t('店を「三田店」にすると、ボタンの数も三田店の分（2件）', await at('[data-bpntodo]') === '2', await at('[data-bpntodo]'));
  await page.click('[data-bpntodo]'); await W(250); ls = await list();
  t('  一覧も三田店の分だけ・見出しに店の名前', ls.length === 2 && ls.every(x => /三田店/.test(x.txt)) && await page.evaluate(() => /未処理分（三田店）/.test(document.querySelector('[data-bpntodomodal]').innerText)), ls.map(x => x.txt.slice(0, 20)));
  await page.click('[data-bpntodoclose]'); await page.click('[data-bpnstorebtn="all"]'); await W(300);

  head('③ 金額でさがす');
  const hits = () => page.evaluate(() => [...document.querySelectorAll('[data-bpnamtpop] [data-bpnamthit]')].map(e => ({ id: e.getAttribute('data-bpnamthit'), kind: e.getAttribute('data-bpnamtkind'), sum: e.getAttribute('data-bpnamtsum'), txt: e.innerText.replace(/\s+/g, ' ') })));
  const type = async s => { if (!(await page.$('[data-bpnamtq]'))) { await page.click('[data-bpnamtbtn]'); await W(200); } await page.fill('[data-bpnamtq]', s); await W(250); return hits(); };
  let hs = await type('233300');
  t('金額を打つ → その金額の車が出る（消した分は出ない）', hs.length === 1 && hs[0].id === XR(YM2, 'xtodo00001') && hs[0].kind === 'line' && /山田/.test(hs[0].txt) && /鈑金修理代/.test(hs[0].txt) && /233,300円/.test(hs[0].txt) && /入金待ち/.test(hs[0].txt), hs);
  t('  結果の窓が画面の中に収まっている', await page.evaluate(() => { const r = document.querySelector('[data-bpnamtpop]').getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth && r.top > 0 && r.bottom <= window.innerHeight; }));
  if (process.env.SHOT3) await page.screenshot({ path: process.env.SHOT3 });
  hs = await type('２７２，０００円');
  t('全角・桁区切り・「円」つきでも読む／まとめた合計（修理代＋レンタカー費用）', hs.length === 1 && hs[0].id === XR(YM1, 'xtodo00003') && hs[0].kind === 'sum' && /鈑金修理代＋レンタカー費用 ＝ 272,000円/.test(hs[0].txt), hs);
  hs = await type('271560');
  t('近い金額（手数料を引かれた時）も出る・差が出る', hs.length === 1 && hs[0].kind === 'near' && hs[0].sum === '272000' && /近い金額/.test(hs[0].txt) && /差 ＋440円/.test(hs[0].txt), hs);
  hs = await type('300000');
  t('協定額でも探せる', hs.length === 1 && hs[0].kind === 'kyo' && /協定額 300,000円/.test(hs[0].txt), hs);
  hs = await type('139600');
  t('入金済みの分も出る（状態の札つき）', hs.length === 1 && hs[0].id === XR(YM2, 'xtodo00002') && /入金済み/.test(hs[0].txt), hs);
  hs = await type('165000');
  t('スケジュールから来た予約も探せる', hs.length === 1 && /鈑金 一郎/.test(hs[0].txt), hs);
  hs = await type('987654');
  t('見つからない時は、その旨だけ出す', hs.length === 0 && !!(await page.$('[data-bpnamtnone]')), hs);
  await page.keyboard.press('Escape'); await W(200);
  t('Esc で窓が閉じる（打った金額はボタンに残る・管理表は閉じない）', !(await page.$('[data-bpnamtpop]')) && !!(await page.$('[data-bpntable]')) && /987,654/.test(await page.innerText('[data-bpnamtbtn]')), await page.innerText('[data-bpnamtbtn]').catch(() => null));
  await page.click('[data-bpnnav="1"]'); await W(500);   // 前の月 → 今月へ戻しておく
  hs = await type('50000');
  t('免責代の金額でも探せる', hs.length === 1 && hs[0].id === XR(YM1, 'xtodo00003') && /免責代/.test(hs[0].txt), hs);
  await page.click('[data-bpnamthit="' + XR(YM1, 'xtodo00003') + '"]'); await W(900);
  t('結果を押す → 窓が閉じて、その月のその行が見えている', !(await page.$('[data-bpnamtpop]')) && await ymNow() === YM1 && await hasRow(XR(YM1, 'xtodo00003')), [await ymNow()]);
  await page.click('[data-bpngal]'); await W(300);
  await type('233300'); await page.click('[data-bpnamthit="' + XR(YM2, 'xtodo00001') + '"]'); await W(900);
  t('「写真で見る」の間に押しても、表に戻ってその行が見えている', await at('[data-bpngal]') === '0' && await ymNow() === YM2 && await hasRow(XR(YM2, 'xtodo00001')), [await at('[data-bpngal]'), await ymNow()]);
  await page.click('[data-bpnamtbtn]'); await W(250);
  const open2 = (await hits()).length === 1 && await page.evaluate(() => document.activeElement === document.querySelector('[data-bpnamtq]'));
  await page.click('[data-bpntiles]', { position: { x: 5, y: 5 } }); await W(200);
  t('ボタンを押すとまた出る（前の金額の結果つき・すぐ打てる）・外を押すと閉じる', open2 && !(await page.$('[data-bpnamtpop]')), open2);
  await page.click('[data-bpnamtbtn]'); await W(200); await page.click('[data-bpnamtclr]'); await W(200);
  t('「✕ 空に」で欄が空になる（窓は開いたまま・結果は消える）', await page.inputValue('[data-bpnamtq]') === '' && !(await page.$('[data-bpnamtclr]')) && (await hits()).length === 0 && !(await page.$('[data-bpnamtnone]')));
  await page.keyboard.press('Escape'); await W(200);
  t('空の時のボタンは「🔍 さがす」', /さがす/.test(await page.innerText('[data-bpnamtbtn]')) && await at('[data-bpnamtbtn]') === '0', await page.innerText('[data-bpnamtbtn]'));

  head('③-2 ことばでさがす（お名前・車名・ナンバー・保険会社・日にち…）（v3.187.0）');
  { const hx = () => page.evaluate(() => [...document.querySelectorAll('[data-bpnamtpop] [data-bpnamthit]')].map(e => ({ id: e.getAttribute('data-bpnamthit'), kind: e.getAttribute('data-bpnamtkind'), in: e.getAttribute('data-bpnfindin'), txt: e.innerText.replace(/\s+/g, ' ') })));
    const ty = async q => { await type(q); return hx(); }, ids = h => h.map(x => x.id).sort().join(' ');
    const src = fs.readFileSync(HTML, 'utf8'), a = src.indexOf('const bpnFindFields='), b = src.indexOf('// ╚══ ことばでさがす：ここまで');
    t('見張り：さがす決まりは読むだけ（保存・サーバーの呼び出しが無い）', a > 0 && b > a && !/sSet|sGet|fbTxn|fbSet|fetch\(|localStorage/.test(src.slice(a, b)));
    let h = await ty('山田');
    t('★お名前でさがす → その車が出る（月・店・車名・ナンバー・入庫日つき）', h.length === 1 && h[0].id === XR(YM2, 'xtodo00001') && h[0].kind === 'word' && h[0].in === 'name' && /ワゴンR/.test(h[0].txt) && /5050/.test(h[0].txt) && /入庫 \d+\/12/.test(h[0].txt) && /入金待ち/.test(h[0].txt), h);
    h = await ty('キャリイ');
    t('★車名でさがす', h.length === 1 && h[0].id === XR(YM1, 'xtodo00003') && h[0].in === 'car', h);
    h = await ty('きゃりい');
    t('  ひらがなで打っても当たる（かな・カナのちがいを見ない）', h.length === 1 && h[0].id === XR(YM1, 'xtodo00003'), h);
    h = await ty('ワゴンＲ');
    t('  全角の英字でも当たる・消した分は出ない', h.length === 1 && h[0].id === XR(YM2, 'xtodo00001'), h);
    h = await ty('8080');
    t('★ナンバーでさがす（数字だけの時は、金額とナンバーの両方を見る）', h.length === 1 && h[0].id === XR(YM1, 'xtodo00003') && h[0].kind === 'word' && h[0].in === 'plate', h);
    h = await ty('1234');
    t('  スケジュールから来た予約もナンバーで出る', h.length === 1 && /鈑金 一郎/.test(h[0].txt) && /ハスラー/.test(h[0].txt), h);
    h = await ty('みほん損害');
    t('★保険会社でさがす → 何で当たったかが出る', h.length === 1 && h[0].id === XR(YM1, 'xtodo00003') && h[0].in === 'hoken' && /保険会社：みほん損害保険/.test(h[0].txt) && /協定額 300,000円/.test(h[0].txt), h);
    h = await ty('株式会社みほん');
    const h2 = await ty('(株)みほん');
    t('  会社のお名前は、元の書き方でも (株) でも当たる', h.length === 1 && h2.length === 1 && h[0].id === h2[0].id, [h, h2]);
    h = await ty('キャリイ　みほん');
    const h3 = await ty('キャリイ 山田');
    t('★言葉を2つ打つ → 両方が当たった車だけ', h.length === 1 && h[0].id === XR(YM1, 'xtodo00003') && h3.length === 0 && !!(await page.$('[data-bpnamtnone]')), [h, h3]);
    h = await ty((P2.getMonth() + 1) + '/' + P2.getDate());
    t('★日にち（12/3 の形）でさがす → 入庫日・入金日がその日の車', h.length >= 2 && !!h.find(x => x.id === XR(YM2, 'xtodo00001')) && !!h.find(x => x.id === XR(YM2, 'xtodo00002')) && h.every(x => x.kind === 'word' && /day/.test(x.in)), h);
    h = await ty('三田店');
    t('  店の名前でさがす（消した分は出ない）', ids(h) === [XR(YM2, 'xtodo00002'), XR(TODAY.slice(0, 7), 'xtodo00006')].sort().join(' '), h);
    h = await ty('165000');
    t('  金額は今までどおり（ぴったりの金額が出る）', h.length === 1 && h[0].kind !== 'word' && /鈑金 一郎/.test(h[0].txt), h);
    h = await ty('どこにもない言葉');
    t('  見つからない時は、その旨だけ出す', h.length === 0 && /見つかりません/.test(await page.innerText('[data-bpnamtnone]')), h);
    await ty('キャリイ'); await page.keyboard.press('Enter'); await W(900);
    t('★1件だけの時は Enter で、その月のその行へ移る・打った言葉はボタンに残る', !(await page.$('[data-bpnamtpop]')) && await ymNow() === YM1 && await hasRow(XR(YM1, 'xtodo00003')) && /キャリイ/.test(await page.innerText('[data-bpnamtbtn]')), [await ymNow(), await page.innerText('[data-bpnamtbtn]')]);
    await ty('山田'); await page.click('[data-bpnamthit="' + XR(YM2, 'xtodo00001') + '"]'); await W(900);
    t('  結果を押す → その月のその行が見えている', !(await page.$('[data-bpnamtpop]')) && await ymNow() === YM2 && await hasRow(XR(YM2, 'xtodo00001')), await ymNow());
    if (process.env.SHOT4) { await ty('ワゴン'); await page.screenshot({ path: process.env.SHOT4 }); await page.keyboard.press('Escape'); await W(200); }
    const tiles = await page.evaluate(() => { const ti = document.querySelector('[data-bpntiles]'), b = document.querySelector('[data-bpnamtbtn]').getBoundingClientRect(); return { h: Math.round(ti.getBoundingClientRect().height), bw: Math.round(b.width) }; });
    t('  言葉が残っていても、枠の段は1行のまま（ボタンは 150px まで）', tiles.h <= 34 && tiles.bw <= 151, tiles);
    await page.click('[data-bpnamtbtn]'); await W(200); await page.click('[data-bpnamtclr]'); await W(150); await page.keyboard.press('Escape'); await W(200); }

  head('④ 読むだけ');
  t('★ここまでの操作で、保存先は1文字も変わっていない', await kvAll() === kv0);
  t('確認の窓（confirm／alert）を1回も出していない', dialogs === 0, dialogs);
  t('画面のエラーが出ていない', errs.length === 0, errs);

  await browser.close(); server.close();
  console.log(NL + '結果：' + pass + ' 件 OK ／ ' + fail + ' 件 NG');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('検査が止まりました：', e); process.exit(1); });
function J(v) { return JSON.stringify(v); }

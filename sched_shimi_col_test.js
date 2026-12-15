// タイムスケジュール（1日表示）の「指・見」の列：その日に1件も無ければ出さない／1件でもあれば出す（v3.160.1・2026-12-15）
//   お名前はすべて架空。 node sched_shimi_col_test.js   （HTML=<ファイル> で差し替え・SHOT／SHOT2=<保存先.png>）
const path = require('path'), fs = require('fs'), http = require('http');
const DIR = __dirname;
let chromium; for (const base of [DIR, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) { try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {} }
const NL = String.fromCharCode(10), PORT = 8605, STOR = 'hub-v8-dev-';
const HTML = process.env.HTML || path.join(DIR, 'index_dev.html');
const FAKE = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ✔ ' + m); } else { fail++; console.log('  ✖ ' + m + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const ME = { email: 'kensa@example.com', fbuid: 'uid_kensa', uid: 'x7', name: '検査　太郎', store: 'honten', role: 'admin' };
const signedInInit = ([me, stor]) => {
  localStorage.setItem('__fakeFbUser', JSON.stringify({ email: me.email, uid: me.fbuid }));
  const st = JSON.parse(localStorage.getItem('__fakeFbStore') || '{}');
  st['meta/allowed'] = { [me.email.replace(/\./g, ',')]: { email: me.email, name: me.name, store: me.store, uid: me.uid, role: me.role, active: true, kind: 'staff' } };
  st['devices/dev1'] = { env: stor, e: me.email, n: me.name, names: [me.name], s: me.store, k: 'own', l: '端末', ua: 't', at: 1, last: Date.now() };
  localStorage.setItem('__fakeFbStore', JSON.stringify(st));
  localStorage.setItem(stor + 'auth-devid', 'dev1');
  localStorage.setItem(stor + 'auth-mine', JSON.stringify([{ uid: me.uid, name: me.name, store: me.store, email: me.email }]));
  localStorage.setItem(stor + 'auth-kind', 'own');
};
const dkOf = d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const now = new Date(), dk = dkOf(now), yd = dkOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)), tm = dkOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
const T0 = Date.now() - 3600000;
const sch = (name, o) => Object.assign({ name, staff: '検査　太郎', carType: 'タント', no: '5678', phone: '', work: 'Q', qkind: [], loaner: '', loanerId: null, rentalLabel: '', rentalCarId: null, shimi: '', content: 'オイル交換', store: 'honten', at: T0, id: T0, rcvAt: T0, rcvBy: '検査　太郎' }, o || {});
const mkSeed = (shimi) => ({
  [STOR + 'insp']: {},
  [STOR + 'honten-sched']: {
    [dk]: { '09:00': sch('加藤　四郎', { shimi: shimi || '' }), '10:00': sch('木村　五郎', {}), '10:00__1': sch('工藤　七海', {}) },
    [yd]: { '11:00': sch('納車　待子', { deliveryDate: dk, deliveryTime: '15:00', shimi: '見' }) },   // きょう納車＝納車の行が出る（きのうの「見」は、きょうの数に入れない）
    [tm]: { '09:00': sch('事前　入太', { entryDate: dk, entryTime: '14:00' }) },                          // きょう事前入庫
  },
  [STOR + 'sanda-sched']: { [dk]: { '09:00': sch('三田　一郎', { store: 'sanda', shimi: '両' }) } },       // ほかの店の分は数えない
  [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'x7', name: '検査　太郎', myNumber: 7, store: 'honten' }], [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-cars']: [], [STOR + 'sanda-cars']: [], [STOR + 'rentalcars']: [],
  [STOR + 'honten-lres']: {}, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {},
  [STOR + 'honten-cdow']: [], [STOR + 'honten-cdate']: [], [STOR + 'sanda-cdow-v2']: [], [STOR + 'sanda-cdate']: [],
});
// 表の形を読む：見出し／行ごとの「マスの数（colSpan を足したもの）」
const shape = () => { const h = [...document.querySelectorAll('h3')].find(e => e.innerText.indexOf('タイムスケジュール') >= 0); const tb = h.parentElement.parentElement.querySelector('table');
  const ths = [...tb.querySelectorAll('thead th')].map(t => t.innerText.trim());
  const rows = [...tb.querySelectorAll('tbody tr')].map(tr => ({ n: [...tr.children].reduce((a, c) => a + (c.colSpan || 1), 0), t: tr.innerText.replace(/\s+/g, ' ').slice(0, 30) }));
  const col = t => { const th = [...tb.querySelectorAll('thead th')].find(x => x.innerText.trim() === t); return th ? Math.round(th.getBoundingClientRect().width) : null; };
  return { ths, rows, cells: tb.querySelectorAll('[data-shimicell]').length, wNote: col('内容'), txt: tb.innerText }; };

(async () => {
  const src = fs.readFileSync(HTML, 'utf8');
  console.log('① 部品 schedDayNoShimi');
  const m = src.match(/const schedDayNoShimi=\(day\)=>[^\n]*\n/);
  ok(!!m, '部品がある');
  if (m) { const f = new Function(m[0] + '; return schedDayNoShimi;')();
    ok(f(undefined) === true && f({}) === true, '予定の無い日は「無い」');
    ok(f({ a: { name: 'あ', shimi: '' }, b: { name: 'い' } }) === true, '指・見が空だけの日は「無い」');
    ok(f({ a: { name: 'あ', shimi: '' }, b: { name: 'い', shimi: '見' } }) === false, '1件でもあれば「ある」');
    ok(f({ a: { name: '', shimi: '指' } }) === true, 'お名前の無い（空の）枠は数えない'); }

  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p === 'index_dev.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(src.replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return; }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200); res.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const errs = [];
  const open = async (seed) => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    await ctx.addInitScript(signedInInit, [ME, STOR]);
    ctx.route('https://www.gstatic.com/firebasejs/**', route => { const u = route.request().url(); const extra = NL + '(function(){ const s=' + JSON.stringify(seed) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();'; return route.fulfill({ status: 200, contentType: 'application/javascript', body: (u.indexOf('firebase-app-compat') >= 0) ? FAKE + extra : '' }); });
    ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', body: 'null' }));
    const page = await ctx.newPage(); page.on('pageerror', e => errs.push(String(e))); page.on('dialog', d => d.accept().catch(() => {}));
    await page.goto('http://localhost:' + PORT + '/index_dev.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(nm => document.body.innerText.includes(nm), ME.name, { timeout: 25000 });
    await page.evaluate(nm => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes(nm) && e.offsetParent !== null); if (b) b.click(); }, ME.name);
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes('でログイン') && e.offsetParent !== null); if (b) b.click(); });
    await page.waitForFunction(() => document.body.innerText.includes('加藤　四郎'), null, { timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1500); return { ctx, page };
  };
  const fold = async (page, word) => { await page.evaluate(w => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.replace(/\s/g, '').indexOf(w) >= 0 && e.offsetParent !== null); if (b) b.click(); }, word); await page.waitForTimeout(500); };

  console.log('② 指示書・見積が1件も無い日（きのうの予定・ほかの店には入っている）');
  let { ctx, page } = await open(mkSeed(''));
  let a = await page.evaluate(shape);
  ok(a.ths.join('|') === '時間|氏名|車種|作業|代車・レンタカー|内容', '見出しに「指・見」が無い（6列）', a.ths);
  ok(a.cells === 0, '指・見のマスが1つも無い', a.cells);
  ok(a.rows.length > 10 && a.rows.every(r => r.n === 6), 'どの行もマスの数が見出しと同じ（6）＝列がずれていない', a.rows.filter(r => r.n !== 6));
  ok(/納車　待子/.test(a.txt), '納車の行も出ている（列がずれていない行に入っている）');
  ok(/事前　入太/.test(a.txt), '事前入庫の行も出ている');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await fold(page, '畳む'); let af = await page.evaluate(shape);
  ok(af.rows.length < a.rows.length && af.rows.every(r => r.n === 6), '畳んだ時も、どの行も6', af.rows.filter(r => r.n !== 6));
  const wNo = a.wNote; await ctx.close();

  console.log('③ 1件でも入っている日');
  ({ ctx, page } = await open(mkSeed('指')));
  let b = await page.evaluate(shape);
  ok(b.ths.join('|') === '時間|氏名|車種|作業|代車・レンタカー|指・見|内容', '見出しに「指・見」がある（7列・今までどおり）', b.ths);
  ok(b.cells >= 3, '指・見のマスが行ごとにある', b.cells);
  ok(b.rows.every(r => r.n === 7), 'どの行もマスの数が7', b.rows.filter(r => r.n !== 7));
  const sh = await page.evaluate(() => [...document.querySelectorAll('[data-shimicell]')].map(e => e.innerText.trim()));
  ok(sh.filter(x => x === '指').length === 1 && sh.filter(x => x === '—').length >= 2, '入っている行は「指」、無い行は「—」', sh);
  if (process.env.SHOT2) await page.screenshot({ path: process.env.SHOT2 });
  await fold(page, '畳む'); let bf = await page.evaluate(shape);
  ok(bf.rows.every(r => r.n === 7), '畳んだ時も、どの行も7', bf.rows.filter(r => r.n !== 7));
  ok(wNo > b.wNote, '列を出さない日は、そのぶん「内容」の列が広い', { 無い日: wNo, ある日: b.wNote });
  await ctx.close();
  ok(errs.length === 0, 'JSエラーなし', errs);
  await browser.close(); server.close();
  console.log(`結果：PASS ${pass} / FAIL ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

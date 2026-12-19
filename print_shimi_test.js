// 印刷（🖨 印刷）のタイムスケジュールに「指・見」の列を出す（v3.171.2・2026-12-19 ユーザー指示）
//   「スケジュールの中に見積もり指示が表示があるのであれば、印字もそうなるようにお願いします」
//   それまで印刷には「指・見」の列そのものが無かった（指示書・見積が入っていても紙には出ていなかった）。
//   決まりは画面（1日表示）と同じ：その日に1件でもあれば列を出す／1件も無ければ列ごと出さない。
//   ★window.open をにせ物にして、印刷に出す HTML をそのまま受け取る。お名前はすべて架空。
//   実行: node print_shimi_test.js     HTML=<ファイル> で差し替え・SHOT／SHOT2=<保存先.png> で紙の右半分を撮る
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) { try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {} }
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const NL = String.fromCharCode(10), DIR = __dirname, PORT = 8610, STOR = 'hub-v8-dev-';
const HTML = process.env.HTML || path.join(DIR, 'index_dev.html');
const FAKE = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ✔ ' + m); } else { fail++; console.log('  ✖ ' + m + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 500) : '')); } };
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
  window.__printed = '';
  window.open = function () { return { document: { write: h => { window.__printed += h; }, close: () => {} }, print: () => {}, focus: () => {}, close: () => {} }; };
};
const dkOf = d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const now = new Date(), dk = dkOf(now), yd = dkOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)), tm = dkOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
const T0 = Date.now() - 3600000;
const sch = (name, o) => Object.assign({ name, staff: '検査　太郎', carType: 'タント', no: '5678', phone: '', work: 'Q', qkind: [], loaner: '', loanerId: null, rentalLabel: '', rentalCarId: null, shimi: '', content: 'オイル交換', store: 'honten', at: T0, id: T0, rcvAt: T0, rcvBy: '検査　太郎' }, o || {});
// has=true：きょうの本店に 指・見・両・なし が1件ずつ／has=false：きょうの本店には1件も無い（きのうの予定・三田店には入っている）
const mkSeed = (has) => ({
  [STOR + 'insp']: {},
  [STOR + 'honten-sched']: {
    [dk]: { '09:00': sch('加藤　四郎', { shimi: has ? '指' : '' }), '10:00': sch('木村　五郎', { shimi: has ? '見' : '' }), '10:00__1': sch('工藤　七海', { shimi: has ? '両' : '' }), '13:00': sch('近藤　八重', {}) },
    [yd]: { '11:00': sch('納車　待子', { deliveryDate: dk, deliveryTime: '15:00', shimi: '見' }) },
    [tm]: { '09:00': sch('事前　入太', { entryDate: dk, entryTime: '14:00', shimi: '指' }) },
  },
  [STOR + 'sanda-sched']: { [dk]: { '09:00': sch('三田　一郎', { store: 'sanda', shimi: '両' }) } },
  [STOR + 'honten-schedRestrictions']: { [dk]: { startTime: '16:00', endTime: '17:00', exemptWorks: [] } }, [STOR + 'sanda-schedRestrictions']: {},
  [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'x7', name: '検査　太郎', myNumber: 7, store: 'honten' }], [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-cars']: [], [STOR + 'sanda-cars']: [], [STOR + 'rentalcars']: [],
  [STOR + 'honten-lres']: {}, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {},
  [STOR + 'honten-cdow']: [], [STOR + 'honten-cdate']: [], [STOR + 'sanda-cdow-v2']: [], [STOR + 'sanda-cdate']: [],
});
// 画面の表：見出しと、お名前のある行の「指・見」
const screenShape = () => { const h = [...document.querySelectorAll('h3')].find(e => e.innerText.indexOf('タイムスケジュール') >= 0); const tb = h.parentElement.parentElement.querySelector('table');
  const ths = [...tb.querySelectorAll('thead th')].map(t => t.innerText.trim()); const rows = {};
  [...tb.querySelectorAll('tbody tr')].forEach(tr => { const c = tr.querySelector('[data-shimicell]'); const m = tr.innerText.match(/(加藤|木村|工藤|近藤)　\S+/); if (m && c) rows[m[0]] = c.innerText.trim(); });
  return { ths, rows }; };
// 紙の表（受け取った HTML を読む）
const paperShape = () => { const d = document.implementation.createHTMLDocument('p'); d.documentElement.innerHTML = String(window.__printed || '').replace(/<!DOCTYPE[^>]*>/i, '');
  const tb = d.querySelector('table.sched-table'); if (!tb) return null; const cell = e => (e.textContent || '').replace(/\s+/g, ' ').trim();
  const ths = [...tb.querySelectorAll('thead th')].map(cell); const si = ths.indexOf('指・見');
  const rows = [...tb.querySelectorAll('tbody tr')].map(tr => ({ n: [...tr.children].reduce((a, c) => a + (c.colSpan || 1), 0), t: cell(tr).slice(0, 40), cls: tr.className,
    sh: (si >= 0 && tr.children.length === ths.length) ? cell(tr.children[si]) : null, note: tr.children.length === ths.length ? cell(tr.children[ths.length - 1]) : null }));
  return { ths, rows, cells: tb.querySelectorAll('[data-pshimi]').length, thN: tb.querySelectorAll('[data-pshimith]').length }; };

(async () => {
  const src = fs.readFileSync(HTML, 'utf8');
  console.log('⓪ ファイルの中身');
  const hp = src.slice(src.indexOf('const handlePrint = useCallback('), src.indexOf('const handlePrint = useCallback(') + 40000);
  ok(/const prShimi = !schedDayNoShimi\(schedData\[dk\]\);/.test(hp), '★印刷も、画面と同じ判定（schedDayNoShimi）で列を出す・出さないを決める');
  ok(/data-pshimith/.test(hp) && /data-pshimi=/.test(hp) && /colspan="\$\{prShimi\?6:5\}"/.test(hp), '見出し・行のマス・列をまたぐ行（入庫制限）の3か所が、同じ判定で動く');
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
  const print = async (page) => { await page.evaluate(() => { window.__printed = ''; const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes('印刷') && e.offsetParent !== null); if (b) b.click(); }); await page.waitForTimeout(700);
    return { html: await page.evaluate(() => String(window.__printed || '')), p: await page.evaluate(paperShape) }; };
  // 紙を実際に組んで測る（A4 横）
  const layout = async (ctx, html, shot) => { const pp = await ctx.newPage(); await pp.setViewportSize({ width: 1123, height: 794 }); await pp.setContent(html, { waitUntil: 'domcontentloaded' }); await pp.emulateMedia({ media: 'print' });
    const r = await pp.evaluate(() => { const tb = document.querySelector('table.sched-table'); const w = t => { const th = [...tb.querySelectorAll('thead th')].find(x => x.textContent.trim() === t); return th ? Math.round(th.getBoundingClientRect().width) : null; };
      const th = tb.querySelector('[data-pshimith]'); const cells = [...tb.querySelectorAll('[data-pshimi]')];
      return { wShimi: w('指・見'), wNote: w('内容'), wName: w('氏名'), wCar: w('車種'), wLoaner: w('代車'), thOver: th ? th.scrollWidth - th.clientWidth : 0, thH: th ? Math.round(th.getBoundingClientRect().height) : 0, thH0: Math.round(tb.querySelector('thead th').getBoundingClientRect().height),
        cellOver: cells.filter(c => c.scrollWidth > c.clientWidth + 1).length, tbOver: tb.scrollWidth - tb.clientWidth, pageH: document.documentElement.scrollHeight, pageW: document.documentElement.scrollWidth }; });
    const pdf = await pp.pdf({ format: 'A4', landscape: true, printBackground: true, preferCSSPageSize: true }); r.pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
    if (shot) { await pp.emulateMedia({ media: 'screen' }); const el = await pp.$('.right'); if (el) await el.screenshot({ path: shot }); }
    await pp.close(); return r; };

  console.log(NL + '① 指示書・見積が入っている日：画面にも紙にも「指・見」の列');
  let { ctx, page } = await open(mkSeed(true));
  const sa = await page.evaluate(screenShape); let { html, p } = await print(page);
  ok(sa.ths.indexOf('指・見') >= 0, '画面に「指・見」の列がある（前提）', sa.ths);
  ok(!!p && p.ths.join('|') === '時間|氏名|車種|作業|代車|指・見|内容', '★★紙の見出しにも「指・見」（代車と内容の間＝画面と同じ並び）', p && p.ths);
  if (!p) { console.log(NL + '結果：PASS ' + pass + ' / FAIL ' + (fail || 1)); await browser.close(); server.close(); process.exit(1); }
  const prow = w => p.rows.find(r => r.t.indexOf(w) >= 0) || {};
  ok(prow('加藤').sh === '指' && prow('木村').sh === '見' && prow('工藤').sh === '両', '★★紙の行に 指／見／両 がそのまま出る', [prow('加藤').sh, prow('木村').sh, prow('工藤').sh]);
  ok(prow('加藤').sh === sa.rows['加藤　四郎'] && prow('木村').sh === sa.rows['木村　五郎'] && prow('工藤').sh === sa.rows['工藤　七海'], '★画面の「指・見」と紙の「指・見」が、行ごとに同じ', sa.rows);
  ok(prow('近藤').sh === '', '指示書・見積の無い行は空（字を出さない）', prow('近藤'));
  ok(prow('加藤').note === 'オイル交換' && prow('近藤').note === 'オイル交換', '内容は、となりの列にずれずに出ている', [prow('加藤').note, prow('近藤').note]);
  ok(p.rows.length > 8 && p.rows.every(r => r.n === 7), '★どの行もマスの数が見出しと同じ（7）＝列がずれていない', p.rows.filter(r => r.n !== 7));
  ok(p.rows.some(r => /入庫制限/.test(r.t) && r.n === 7), '入庫制限の行（列をまたぐ行）も7', p.rows.filter(r => /入庫制限/.test(r.t)));
  ok(/納車　待子|納車 待子/.test(p.rows.map(r => r.t).join('|')) && /事前　入太|事前 入太/.test(p.rows.map(r => r.t).join('|')), '納車の行・事前入庫の行も出ている', p.rows.filter(r => r.cls.indexOf('d-') >= 0).map(r => r.t));
  ok(p.rows.filter(r => /納車 待子|事前 入太/.test(r.t)).every(r => r.sh === ''), 'きのうの予定の納車・あしたの予定の事前入庫の行には出さない（その日の予定ではない）', p.rows.filter(r => /納車 待子|事前 入太/.test(r.t)));
  const la = await layout(ctx, html, process.env.SHOT);
  ok(la.wShimi >= 26 && la.wShimi <= 40 && la.thOver <= 1, '★「指・見」の列は細い（26〜40px）・見出しの字が切れない', la);
  ok(la.cellOver === 0 && la.tbOver <= 1, '指・見のマスも表も、横にはみ出さない', la);
  ok(la.pages === 1, '★紙は1枚のまま', la.pages);
  await ctx.close();

  console.log(NL + '② 1件も無い日：画面にも紙にも列を出さない（内容の幅をそのまま使う）');
  ({ ctx, page } = await open(mkSeed(false)));
  const sb = await page.evaluate(screenShape); ({ html, p } = await print(page));
  ok(sb.ths.indexOf('指・見') < 0, '画面に「指・見」の列が無い（前提）', sb.ths);
  ok(!!p && p.ths.join('|') === '時間|氏名|車種|作業|代車|内容', '★★紙の見出しにも「指・見」が無い（6列＝今までと同じ紙）', p && p.ths);
  ok(p.cells === 0 && p.thN === 0, '指・見のマスが1つも無い', [p.cells, p.thN]);
  ok(p.rows.length > 8 && p.rows.every(r => r.n === 6), '★どの行もマスの数が6（入庫制限の行も）', p.rows.filter(r => r.n !== 6));
  const lb = await layout(ctx, html, process.env.SHOT2);
  ok(lb.pages === 1 && lb.tbOver <= 1, '紙は1枚・はみ出さない', lb);
  ok(la.thH0 === lb.thH0, '★「指・見」の見出しは折り返さない（見出しの段の高さが、列の無い日と同じ）', [la.thH0, lb.thH0]);
  ok(lb.wName === la.wName && lb.wCar === la.wCar && lb.wLoaner === la.wLoaner, '★列を出した日も、氏名・車種・代車の幅は変わらない（細くなるのは内容だけ）', [la, lb]);
  ok(lb.wNote - la.wNote >= 26 && lb.wNote - la.wNote <= 40, '内容が細くなるのは「指・見」の列のぶんだけ', [la.wNote, lb.wNote]);
  await ctx.close();

  ok(errs.length === 0, 'JS エラーなし', errs.slice(0, 3));
  console.log(NL + '結果：PASS ' + pass + ' / FAIL ' + fail);
  await browser.close(); server.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

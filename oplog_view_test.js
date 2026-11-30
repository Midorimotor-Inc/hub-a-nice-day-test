// 操作履歴の【出し方】の検査（v3.142.2・2026-11-30 ユーザー指摘）
//   「顧客管理から仮予約のお客さんを本予約にしましたが、操作履歴を見ると、前の状態が空の状態で、
//    どのような状態からどうしたっていうのが、変化がわからない」「すべての操作において、操作前と操作後、ちゃんと表示されるか確認を」
//   本物の画面・本物の保存の通り道でいろいろな操作をして、履歴の1行ずつに「変わる前／変わった後」が読める形で出るかを見る。
//   ・顧客リストの操作は、本物の予約カードを押して行う。
//   ・スケジュール側の操作は、本物の writeVerified／sSet に、画面がするのと同じ形の書き込みをさせる（記録はその通り道が残す）。
//   ★お名前・車はすべて架空。Firestore にはつながない。日付は今日から数える。
//   実行: node oplog_view_test.js     （DUMP=1 で、履歴の出方をぜんぶ書き出す）
const path = require('path'), fs = require('fs'), http = require('http');
const DIR = __dirname;
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const PORT = 8555, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10);
const WHICH = 'all';
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 500)); } };
const head = s => console.log(NL + '■ ' + s);
const md0 = (new Date().getMonth() + 1) + '/' + new Date().getDate();
const FAKE_FB = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
const ME = { email: 'egawa@midori-m.com', fbuid: 'uid_egawa', uid: 'h7', name: '江川京志', store: 'honten', role: 'admin' };
const signedInInit = ([me, stor]) => {
  if (location.protocol !== 'http:') return;
  localStorage.setItem('__fakeFbUser', JSON.stringify({ email: me.email, uid: me.fbuid }));
  const st = JSON.parse(localStorage.getItem('__fakeFbStore') || '{}');
  st['meta/allowed'] = { [me.email.replace(/\./g, ',')]: { email: me.email, name: me.name, store: me.store, uid: me.uid, role: me.role, active: true, kind: 'staff' } };
  st['devices/dev1'] = { env: stor, e: me.email, n: me.name, names: [me.name], s: me.store, k: 'own', l: '端末', ua: 't', at: 1, last: Date.now() };
  localStorage.setItem('__fakeFbStore', JSON.stringify(st));
  localStorage.setItem(stor + 'auth-devid', 'dev1');
  localStorage.setItem(stor + 'auth-mine', JSON.stringify([{ uid: me.uid, name: me.name, store: me.store, email: me.email, isAdmin: true }]));
  localStorage.setItem(stor + 'auth-kind', 'own');
  try { sessionStorage.setItem('hub_currentUser', JSON.stringify({ uid: me.uid, name: me.name, store: { id: me.store }, role: me.role, email: me.email })); } catch (e) {}
};
const N0 = new Date(); N0.setHours(0, 0, 0, 0);
const D = p => { const x = new Date(N0); x.setDate(x.getDate() + p); return x; };
const dk = x => x.getFullYear() + '-' + (x.getMonth() + 1) + '-' + x.getDate();
const iso = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
const cust = (i, o) => Object.assign({ custId: '202701__' + i + '__リスト' + i + '__' + (1000 + i), rowIdx: i, expiry: '2027-01-2' + i, name: 'リスト' + i, no: 1000 + i, carType: '車種' + i,
  phoneHome: '', phoneMobile: '', address: '', dm1Date: '', dm1Book: '', dm2Date: '', dm2Book: '',
  entryDate: '', tokuten: '-', course: null, store: 'honten', staff: '', note: '', status: 'none', bookingTime: '', linkedInspDate: '' }, o || {});
const CUSTS = [cust(1, { entryDate: iso(D(10)) }), cust(2, { entryDate: iso(D(11)) }), cust(3, { entryDate: iso(D(12)) }), cust(4, {})];
const seed = {
  [STOR + 'insp']: { [dk(D(0))]: [
    { name: '車検 一郎', carType: 'タント', no: '1111', course: 2, time: '09:00', store: 'honten', seq: 1, bookingStatus: 'confirmed', staff: '江川京志', tokuten: '-', note: '', rcvBy: '見本 受付', rcvAt: Date.now() - 86400000 },
    { name: '車検 二郎', carType: 'ミラ', no: '2222', course: 1, time: '10:00', store: 'honten', seq: 2, bookingStatus: 'confirmed', staff: '江川京志', tokuten: '-', note: '' },
  ] },
  [STOR + 'insp-arch']: {},
  [STOR + 'honten-sched']: { [dk(D(0))]: { '13:00': { name: '整備 花子', carType: 'ワゴンR', no: '3333', work: 'B', qkind: [], staff: '江川京志', store: 'honten', bookingStatus: 'new', content: 'オイル交換', at: 1, id: 1 } } },
  [STOR + 'sanda-sched']: {},
  [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, badge: 'bodywork', store: 'honten' }, { uid: 'x1', name: '見本 太郎', myNumber: 3, badge: 'mechanic', store: 'honten' }, { uid: 'x2', name: '名簿 三郎', myNumber: 4, badge: 'inspector', store: 'honten' }],
  [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-cars']: [{ id: 1, name: 'ハスラー', num: '7074' }, { id: 2, name: 'アルト', num: '1234' }], [STOR + 'sanda-cars']: [{ id: 9, name: 'ラパン', num: '999' }],
  [STOR + 'rentalcars']: [{ id: 'r1', name: 'スペカス', num: '8971' }],
  [STOR + 'honten-lres']: { '1': {}, '2': {} }, [STOR + 'sanda-lres']: { '9': {} }, [STOR + 'rres']: {},
  [STOR + 'carban']: {}, [STOR + 'custbk']: {}, [STOR + 'cust-updates']: [],
  [STOR + 'honten-cdow']: [], [STOR + 'honten-cdate']: [], [STOR + 'inspLimits']: {}, [STOR + 'insp-limits']: {},
  [STOR + 'honten-dayoff']: {}, [STOR + 'honten-pleave']: {}, [STOR + 'honten-offnote']: {}, [STOR + 'tiredata']: {}, [STOR + 'rentaloc']: {},
  [STOR + 'cf-index']: [{ name: '202701', count: CUSTS.length }],
  [STOR + 'cf-202701-index']: { name: '202701', chunks: 1, total: CUSTS.length },
  [STOR + 'cf-202701-chunk-0']: CUSTS,
};
const md3 = (() => { const x = D(3); return (x.getMonth() + 1) + '/' + x.getDate(); })();

(async () => {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p.endsWith('.html')) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(fs.readFileSync(path.join(DIR, p), 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;').replace(/const AUTH_REQUIRED=(true|false);/, 'const AUTH_REQUIRED=false;')); return; }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200); res.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1700, height: 1000 } });
  await ctx.addInitScript(signedInInit, [ME, STOR]);
  // ★種データは【最初の1回だけ】まく（開き直すたびにまくと、操作の結果が元に戻ってしまう）
  await ctx.addInitScript(([sd]) => {
    if (location.protocol !== 'http:') return;
    if (localStorage.getItem('__auditSeeded')) return;
    const st = JSON.parse(localStorage.getItem('__fakeFbStore') || '{}');
    for (const k in sd) st['kv/' + k] = { v: JSON.stringify(sd[k]), u: Date.now() };
    localStorage.setItem('__fakeFbStore', JSON.stringify(st));
    localStorage.setItem('__auditSeeded', '1');
  }, [seed]);
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: r.request().url().indexOf('firebase-app-compat') >= 0 ? FAKE_FB : '' }));
  await ctx.route('https://script.google.com/**', r => r.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  page.on('dialog', async d => { await d.accept().catch(() => {}); });
  const see = async (s, ms = 25000) => { try { await page.waitForFunction(x => document.body.innerText.includes(x), s, { timeout: ms }); return true; } catch (e) { return false; } };
  const click = s => page.evaluate(x => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes(x) && e.offsetParent !== null); if (b) { b.click(); return true; } return false; }, s);
  const W = ms => page.waitForTimeout(ms);
  const GAP = () => W(7500);     // 履歴は6秒以内に続いた保存を1つの操作にまとめるので、操作ごとに間を空ける
  const steps = [];
  const step = async (name, fn) => { let r; try { r = await fn(); } catch (e) { r = 'ERR ' + String(e).slice(0, 120); } steps.push(name + ' → ' + (r === undefined ? 'ok' : r)); await GAP(); };

  // ═══ 顧客リスト ═══
  if (WHICH === 'all' || WHICH === 'list') {
    await page.goto('http://localhost:' + PORT + '/customers.html', { waitUntil: 'domcontentloaded' });
    await see('リスト1', 30000); await W(1500);
    const openCard = name => page.evaluate(n => { const tr = [...document.querySelectorAll('tbody tr')].find(x => ((x.children[1] || {}).innerText || '').indexOf(n) >= 0); const b = tr && tr.querySelector('[data-bandstatus]'); if (b) { b.click(); return true; } return false; }, name);
    const pickCourse = i => page.evaluate(k => { const box = document.querySelector('[data-bmfield="course"]'); const els = box ? [...box.children] : []; const e = els[k]; if (e) { e.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); return true; } return false; }, i);
    const pickTime = async v => { await page.evaluate(() => { const e = document.querySelector('[data-bmfield="time"]'); if (e) e.click(); }); await W(400); return page.evaluate(x => { const e = document.querySelector('[data-timeopt="' + x + '"]'); if (e) { e.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); e.click(); return true; } return false; }, v); };
    const foot = txt => page.evaluate(x => { const bs = [...document.querySelectorAll('button')].filter(b => b.offsetParent !== null && b.innerText.replace(/\s/g, '').indexOf(x) >= 0); const b = bs[bs.length - 1]; if (b) { b.click(); return b.innerText; } return ''; }, txt);
    await step('【リスト】未予約 → 仮予約（リスト1）', async () => { const a = await openCard('リスト1'); await W(1200); const c = await pickCourse(1); const tm = await pickTime('10:00'); await W(300); const f = await foot('仮予約'); await W(4000); return [a, c, tm, f].join('/'); });
    await step('【リスト】仮予約 → 本予約（リスト1）', async () => { const a = await openCard('リスト1'); await W(1200); const f = await foot('本予約'); await W(5000); return [a, f].join('/'); });
    await step('【リスト】未予約 → いきなり本予約（リスト2）', async () => { const a = await openCard('リスト2'); await W(1200); const c = await pickCourse(0); const tm = await pickTime('11:00'); await W(300); const f = await foot('本予約'); await W(5000); return [a, c, tm, f].join('/'); });
    await step('【リスト】未予約 → 仮予約（リスト3）', async () => { const a = await openCard('リスト3'); await W(1200); const c = await pickCourse(1); const tm = await pickTime('14:00'); await W(300); const f = await foot('仮予約'); await W(4000); return [a, c, tm, f].join('/'); });
    const st = await page.evaluate(() => [...document.querySelectorAll('tbody tr')].map(tr => (tr.children[1] || {}).innerText + '=' + ((tr.querySelector('[data-bandstatus]') || {}).innerText || '')).join(' ｜ '));
    steps.push('　（リストの状態：' + st.replace(/\s+/g, ' ') + '）');
    await page.goto('about:blank');
  }

  // ═══ PC（スケジュール側）：本物の保存の通り道（writeVerified／sSet）で、画面がするのと同じ形の書き込みをする ═══
  await page.goto('http://localhost:' + PORT + '/index_dev.html?dash=1', { waitUntil: 'domcontentloaded' });
  await see(ME.name); await click(ME.name); await click('でログイン'); await W(3000);
  if (WHICH === 'all' || WHICH === 'pc') {
    const T0 = dk(D(0)), T3 = dk(D(3));
    await page.evaluate(([stor]) => {
      window.__w = (k, fn) => writeVerified(stor + k, b => fn(JSON.parse(JSON.stringify(b || {}))), () => true, 1);
      window.__wa = (k, fn) => writeVerified(stor + k, b => fn(JSON.parse(JSON.stringify(Array.isArray(b) ? b : []))), () => true, 1);
    }, [STOR]);
    const ev = (name, fn, arg, gap) => step(name, async () => { await page.evaluate(fn, arg); await W(gap ? 0 : 0); });
    const quick = async (name, fn, arg) => { let r; try { r = await page.evaluate(fn, arg); } catch (e) { r = 'ERR ' + String(e).slice(0, 160); } steps.push(name + ' → ' + (r === undefined ? 'ok' : r)); await W(900); };
    // ── 車検 ──
    await quick('【車検】手打ちで新しく入れる（新規 太郎）', ([d]) => __w('insp', b => { (b[d] = b[d] || []).push({ name: '新規 太郎', carType: 'アルト', no: '5555', course: 2, time: '11:00', store: 'honten', seq: Date.now(), bookingStatus: 'confirmed', staff: '江川京志', tokuten: '-', note: '', rcvAt: Date.now(), rcvBy: '江川京志' }); return b; }), [T0]);
    await quick('【車検】中身を直す（車検 一郎：時間・備考）', ([d]) => __w('insp', b => { const r = b[d].find(x => x && x.name === '車検 一郎'); r.time = '09:30'; r.note = 'タイヤ交換も'; return b; }), [T0]);
    await quick('【車検】入庫チェック（車検 二郎）', ([d]) => __w('insp', b => { const r = b[d].find(x => x && x.name === '車検 二郎'); r.arrived = true; r.arrivedAt = Date.now(); r.arrivedBy = '江川京志'; return b; }), [T0]);
    await GAP();
    await quick('【車検】日にち変更（車検 二郎：今日 → 3日後）', ([d, d3]) => __w('insp', b => { const i = b[d].findIndex(x => x && x.name === '車検 二郎'); const old = b[d][i];
      (b[d3] = b[d3] || []).push(Object.assign({}, old, { seq: Date.now(), arrived: false, moved: [{ from: d, to: d3, at: Date.now(), by: '江川京志' }] }));
      b[d][i] = Object.assign({}, old, { bookingStatus: 'cancelled', approved: false, pendingApproval: false, cxAt: d, cxBy: '江川京志', cxFrom: d, cxTo: d3 }); return b; }), [T0, T3]);
    await quick('【車検】キャンセル（車検 一郎）', ([d]) => __w('insp', b => { const i = b[d].findIndex(x => x && x.name === '車検 一郎'); b[d][i] = Object.assign({}, b[d][i], { bookingStatus: 'cancelled', approved: false, pendingApproval: false, cxAt: d, cxBy: '江川京志', cxFrom: d, cxTo: '' }); return b; }), [T0]);
    await GAP();
    await quick('【車検】キャンセルの帯の記録を消す（車検 一郎）', ([d]) => __w('insp', b => { const i = b[d].findIndex(x => x && x.name === '車検 一郎'); b[d][i] = { name: '', staff: '', carType: '', course: 0 }; return b; }), [T0]);
    await quick('【車検】7台目の承認（新規 太郎）', ([d]) => __w('insp', b => { const r = b[d].find(x => x && x.name === '新規 太郎'); r.pendingApproval = false; r.approved = true; return b; }), [T0]);
    await GAP();
    // ── 整備 ──
    await quick('【整備】新しく入れる（整備 次郎 14:00）', ([d]) => __w('honten-sched', b => { (b[d] = b[d] || {})['14:00'] = { name: '整備 次郎', carType: 'ミラ', no: '6666', work: 'Q', qkind: ['lift'], staff: '江川京志', store: 'honten', bookingStatus: 'new', content: 'ブレーキ点検', at: Date.now(), id: Date.now(), rcvAt: Date.now(), rcvBy: '江川京志' }; return b; }), [T0]);
    await quick('【整備】中身を直す（整備 花子：内容・担当）', ([d]) => __w('honten-sched', b => { const r = b[d]['13:00']; r.content = 'オイル交換・エレメント交換'; r.staff = '見本 太郎'; return b; }), [T0]);
    await GAP();
    await quick('【整備】時間を変える（整備 花子 13:00 → 15:00）', ([d]) => __w('honten-sched', b => { const r = b[d]['13:00']; delete b[d]['13:00']; b[d]['15:00'] = Object.assign({}, r, { id: Date.now() }); return b; }), [T0]);
    await quick('【整備】日にちを変える（整備 次郎 今日 → 3日後 10:00）', ([d, d3]) => __w('honten-sched', b => { const r = b[d]['14:00']; delete b[d]['14:00']; (b[d3] = b[d3] || {})['10:00'] = Object.assign({}, r, { id: Date.now(), moved: [{ from: d, to: d3 }] }); return b; }), [T0, T3]);
    await GAP();
    await quick('【整備】削除（整備 花子）', ([d]) => __w('honten-sched', b => { delete b[d]['15:00']; return b; }), [T0]);
    // ── 代車・レンタカー ──
    const Y = D(0).getFullYear(), M = D(0).getMonth(), Dd = D(0).getDate(), E = D(2);
    await quick('【代車】予約に代車を付ける（新規 太郎にハスラー）', async ([d, y, m, dd, ey, em, ed]) => {
      await __w('honten-lres', b => { (b['1'] = b['1'] || {})['k1'] = { id: 9001, user: '新規 太郎', fy: y, fm: m, fd: dd, ty: ey, tm: em, td: ed, color: '#2563eb', bookingKey: 'insp-' + d + '-2', carName: 'ハスラー', carNum: '7074' }; return b; });
      await __w('insp', b => { const r = b[d].find(x => x && x.name === '新規 太郎'); r.loaner = 'ハスラー (7074)'; r.loanerId = 1; return b; }); }, [T0, Y, M, Dd, E.getFullYear(), E.getMonth(), E.getDate()]);
    await GAP();
    await quick('【代車】帯を伸ばす（返却日を1日のばす）', () => __w('honten-lres', b => { const r = b['1']['k1']; const x = new Date(r.ty, r.tm, r.td + 1); r.ty = x.getFullYear(); r.tm = x.getMonth(); r.td = x.getDate(); r.savedAt = Date.now(); return b; }));
    await GAP();
    await quick('【代車】車を入れ替える（ハスラー → アルト）', async ([d]) => {
      await __w('honten-lres', b => { const r = b['1']['k1']; delete b['1']['k1']; (b['2'] = b['2'] || {})['k1'] = Object.assign({}, r, { carName: 'アルト', carNum: '1234' }); return b; });
      await __w('insp', b => { const r = b[d].find(x => x && x.name === '新規 太郎'); r.loaner = 'アルト (1234)'; r.loanerId = 2; return b; }); }, [T0]);
    await GAP();
    await quick('【代車】貸出を消す', async ([d]) => {
      await __w('honten-lres', b => { delete b['2']['k1']; return b; });
      await __w('insp', b => { const r = b[d].find(x => x && x.name === '新規 太郎'); r.loaner = ''; r.loanerId = null; return b; }); }, [T0]);
    await quick('【レンタカー】手で貸出を入れる（見本 次郎）', ([y, m, dd, ey, em, ed]) => __w('rres', b => { (b['r1'] = b['r1'] || {})['rr1'] = { id: 'rr1', carId: 'r1', user: '見本 次郎', fy: y, fm: m, fd: dd, ty: ey, tm: em, td: ed, color: '#059669' }; return b; }), [Y, M, Dd, E.getFullYear(), E.getMonth(), E.getDate()]);
    // ── 備考・休日・制限・設定 ──
    await quick('【備考メモ】足す', ([d]) => __w('honten-memo', b => { (b[d] = b[d] || []).push({ content: '部品入荷の連絡待ち', by: '江川京志', at: Date.now() }); return b; }), [T0]);
    await GAP();
    await quick('【備考メモ】完了にする', ([d]) => __w('honten-memo', b => { b[d][0].done = true; b[d][0].doneBy = '江川京志'; b[d][0].doneAt = Date.now(); return b; }), [T0]);
    await GAP();
    await quick('【備考メモ】文を直す', ([d]) => __w('honten-memo', b => { b[d][0].content = '部品入荷の連絡待ち（12/5 入荷予定）'; return b; }), [T0]);
    await GAP();
    await quick('【備考メモ】消す', ([d]) => __w('honten-memo', b => { b[d] = []; return b; }), [T0]);
    await quick('【休日】スタッフ休日を入れる', ([d]) => __w('honten-dayoff', b => { b[d] = ['見本 太郎']; return b; }), [T3]);
    await quick('【休日】有給を入れる', ([d]) => __w('honten-pleave', b => { b[d] = ['江川京志']; return b; }), [T3]);
    await quick('【休日】休日メモ', ([d]) => __w('honten-offnote', b => { b[d + '::見本 太郎'] = '午後から出勤'; return b; }), [T3]);
    await GAP();
    await quick('【休日】スタッフ休日を1人足す', ([d]) => __w('honten-dayoff', b => { b[d] = ['見本 太郎', '江川京志']; return b; }), [T3]);
    await quick('【入庫制限】時間帯を掛ける', ([d]) => __w('honten-schedRestrictions', b => { b[d] = { ranges: [{ startTime: '10:00', endTime: '11:00' }], exemptWorks: ['B', 'S'] }; return b; }), [T3]);
    await GAP();
    await quick('【入庫制限】時間帯を変える', ([d]) => __w('honten-schedRestrictions', b => { b[d].ranges = [{ startTime: '10:00', endTime: '12:00' }, { startTime: '14:00', endTime: '15:00' }]; return b; }), [T3]);
    await quick('【車検の台数制限】掛ける（4台）', ([d]) => __w('inspLimits', b => { b[d] = 4; return b; }), [T3]);
    await GAP();
    await quick('【車検の台数制限】変える（4→3）', ([d]) => __w('inspLimits', b => { b[d] = 3; return b; }), [T3]);
    await quick('【車検済みチェック】確認の印', ([d]) => __w('usrchk', b => { (b[d] = b[d] || {})['1'] = { by: '江川京志', at: Date.now() }; return b; }), [T0]);
    await quick('【共有スケジュール】予定を足す', ([d]) => __w('mysched', b => { b['m1'] = { dk: d, time: '15:00', end: '16:00', title: '銀行', memo: '振込', owner: '江川京志', uid: 'h7', at: Date.now() }; return b; }), [T3]);
    await GAP();
    await quick('【共有スケジュール】予定を直す', () => __w('mysched', b => { b['m1'].title = '銀行・郵便局'; b['m1'].time = '15:30'; return b; }));
    await quick('【タイヤ】種類を変える', () => __w('tiredata', b => { b['1'] = 'winter'; return b; }));
    await quick('【所在地】レンタカーの所在地', () => __w('rentaloc', b => { b['r1'] = 'sanda'; return b; }));
    await quick('【月間休日数】入れる', () => __w('mholidays', b => { b['2026-12'] = 9; return b; }));
    // ── 配列の設定（丸ごと保存） ──
    // ★スタッフ名簿は【本物のスタッフ管理の画面】で名前を直す＝useShared の保存の通り道（「変わる前」を履歴へ渡す1行）をそのまま通る
    { let r = ''; try {
      await page.evaluate(() => document.dispatchEvent(new CustomEvent('openStaffSettings'))); await W(900);
      const a = await page.evaluate(() => { const el = [...document.querySelectorAll('div,button,li')].find(e => e.innerText.trim() === '名簿 三郎' && e.offsetParent !== null && e.children.length === 0); if (!el) return false; (el.closest('button') || el.closest('div') || el).click(); return true; }); await W(600);
      const b = await page.evaluate(() => { const inp = [...document.querySelectorAll('input')].find(e => e.offsetParent !== null && e.value === '名簿 三郎'); if (!inp) return false; const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; setter.call(inp, '名簿 四郎'); inp.dispatchEvent(new Event('input', { bubbles: true })); return true; }); await W(400);
      const c = await page.evaluate(() => { const bt = [...document.querySelectorAll('button')].find(e => /保存|更新/.test(e.innerText) && e.offsetParent !== null); if (bt) { bt.click(); return true; } return false; }); await W(3000);
      r = [a, b, c].join('/'); } catch (e) { r = 'ERR ' + String(e).slice(0, 120); }
      steps.push('【スタッフ名簿】名前を直す（本物のスタッフ管理の画面） → ' + r); }
    // ほかの並びの設定は、useShared がするのと同じ形（変わる前を渡してから丸ごと保存）で書く
    const viaSet = (k, fn) => sGet(k).then(a => { const b = Array.isArray(a) ? a : []; hubOpSeed(k, b); return sSet(k, fn(JSON.parse(JSON.stringify(b)))); });
    await page.evaluate(src => { window.__vs = eval(src); }, '(' + viaSet.toString() + ')');
    await quick('【定休日】水曜を足す', ([stor]) => __vs(stor + 'honten-cdow', a => a.concat([3])), [STOR]);
    await quick('【臨時の休業日】2日足す', ([stor]) => __vs(stor + 'honten-cdate', a => a.concat(['2026-12-30', '2026-12-31'])), [STOR]);
    await quick('【代車の一覧】1台足す', ([stor]) => __vs(stor + 'honten-cars', a => a.concat([{ id: 3, name: 'ワゴンR', num: '5521' }])), [STOR]);
    await quick('【クイックメニュー】項目を足す', ([stor]) => __vs(stor + 'setItems', a => a.concat([{ id: 'q1', label: 'オイル交換', text: 'オイル交換' }, { id: 'q2', label: 'タイヤ', text: 'タイヤ交換' }])), [STOR]);
    await GAP();
    await quick('【臨時の休業日】1日消す', ([stor]) => __vs(stor + 'honten-cdate', a => a.filter(x => x !== '2026-12-30')), [STOR]);
    await quick('【代車の一覧】ナンバーを直す', ([stor]) => __vs(stor + 'honten-cars', a => { a.find(x => x.id === 3).num = '5522'; return a; }), [STOR]);
    await quick('【クイックメニュー】1つ消す', ([stor]) => __vs(stor + 'setItems', a => a.filter(x => x.id !== 'q2')), [STOR]);
    await GAP();
    await quick('【クイックメニュー】並び順だけ変える', ([stor]) => __vs(stor + 'setItems', a => a.concat([{ id: 'q3', label: 'ワイパー', text: 'ワイパー交換' }])).then(() => new Promise(r => setTimeout(r, 7000))).then(() => __vs(stor + 'setItems', a => a.slice().reverse())), [STOR]);
    await quick('【車両管理】1台足す', () => __wa('vehicles-v2', a => { a.push({ id: 'v1', name: 'ハスラー', plate: '神戸580あ7074', maker: 'スズキ', purpose: 'loaner', store: 'honten', expiry: '2027-05-20' }); return a; }));
    await GAP();
    await quick('【車両管理】所在地を変える', () => __wa('vehicles-v2', a => { a[0].store = 'sanda'; return a; }));
    await W(2500);
    await page.goto('about:blank');
    await page.goto('http://localhost:' + PORT + '/index_dev.html?dash=1', { waitUntil: 'domcontentloaded' });
    await see(ME.name); await click(ME.name); await click('でログイン'); await W(3000);
  }
  // ═══ 履歴を読む ═══
  const ops = await page.evaluate(async () => {
    await opLoadCars();
    const es = await opLoadDay(opDayOf(Date.now()));
    return { raw: es.map(e => ({ t: opHM(e.t), s: e.s, k: e.k, x: e.x || '', n: e.n || 0, c: (e.c || []).map(c => ({ p: c.p, o: c.o, a: c.a, b: c.b, r: c.r ? Object.keys(c.r).length + '項目' : undefined })) })),
      ops: opBuildOps(es).map(o => ({ t: opHM(o.t), who: o.who, scr: o.scr, kind: o.kindLabel || (OP_KIND[o.kind] || [])[0], cu: o.cu, car: o.car, sum: o.sum, rows: o.rows, also: o.also, note: o.note, warn: o.warn })) };
  });
  if (process.env.DUMP) ops.ops.forEach(o => { console.log(NL + '● ' + o.t + ' ' + o.who + ' [' + o.scr + '] 【' + o.kind + '】 ' + o.cu + ' ' + o.car + (o.warn ? ' ⚠' + o.warn : '')); console.log('   一覧の行： ' + o.sum.filter(Boolean).join(' → ')); (o.rows || []).forEach(r => console.log('   ' + (r[3] ? '★' : '　') + ' ' + r[0] + '：' + r[1] + ' → ' + r[2])); (o.also || []).forEach(a => console.log('   ＋あわせて： ' + a.join(' '))); if (o.note) console.log('   注： ' + o.note); });
  // ═══ 見張り ═══
  const O = ops.ops;
  const find = (pred) => O.find(pred) || null;
  const txt = o => !o ? '' : [o.kind, o.cu, o.car, o.sum.join(' → '), (o.rows || []).map(r => r[0] + '：' + r[1] + ' → ' + r[2]).join(' ｜ '), (o.also || []).map(a => a.join(' ')).join(' ｜ '), o.note || ''].join(' ／ ');
  const row = (o, label) => !o ? null : (o.rows || []).find(r => String(r[0]).indexOf(label) >= 0) || null;
  const ALL = O.map(txt).join('\n');

  head('① 顧客リスト：仮予約 → 本予約（2026-11-30 ユーザー指摘「前の状態が空の状態で、変化がわからない」）');
  const t2c = find(o => o.cu === 'リスト1' && /仮予約→本予約/.test(o.kind));
  t('★★「仮予約→本予約」という行になる（「予約を入れた」で前が全部 — にならない）', !!t2c, O.filter(o => o.cu === 'リスト1').map(txt));
  t('★一覧の行に 仮予約（日にち・時間）→ 本予約 が出る', !!t2c && /仮予約（/.test(t2c.sum[1]) && /10:00/.test(t2c.sum[1]) && /本予約（/.test(t2c.sum[2]), t2c && t2c.sum);
  const rs = row(t2c, '状態');
  t('★右の中身：状態 仮予約 → 本予約', !!rs && rs[1] === '仮予約' && rs[2] === '本予約' && rs[3] === true, rs);
  t('★右の中身の「前」に、仮予約の時の中身が出る（車検日・時間・コース・担当）', !!t2c && ['車検日', '入庫時間', 'コース', '担当'].every(l => { const r = row(t2c, l); return !!r && r[1] !== '—' && r[1] !== '（空）'; }), t2c && t2c.rows);
  t('★なぜそう出るかの説明が付く', !!t2c && /仮予約の間はスケジュールに載せていない/.test(t2c.note), t2c && t2c.note);
  const n2c = find(o => o.cu === 'リスト2' && o.scr === 'list');
  t('★いきなり本予約にした時も、リストの前の状態（未予約）が出る', !!n2c && /未予約/.test(n2c.sum.join(' ')) && !!row(n2c, 'リストの状態') && row(n2c, 'リストの状態')[1] === '未予約', n2c && txt(n2c));
  t('★入庫時間の行が2回出ない', !!n2c && n2c.rows.filter(r => r[0] === '入庫時間').length === 1, n2c && n2c.rows.map(r => r[0]));
  t('★控えの呼び名は「カレンダー用の控え」（本予約なのに「仮予約の控え」と出さない）', !/仮予約の控え/.test(ALL) && /カレンダー用の控え/.test(ALL));
  const tmp = find(o => o.cu === 'リスト3');
  t('未予約 → 仮予約 は「リストの状態」で前後が出る', !!tmp && /未予約/.test(tmp.sum[1]) && /仮予約/.test(tmp.sum[2]), tmp && tmp.sum);

  head('② 数や名前の並びを変えた時の「前」（もとは（空）と出ていた）');
  const lim = find(o => o.cu === '車検の台数制限' && /最大3台/.test(o.sum.join(' ')));
  t('★★台数制限 4台 → 3台：前に「最大4台」が出る', !!lim && /最大4台/.test(lim.sum[1]), O.filter(o => o.cu === '車検の台数制限').map(o => o.sum));
  const lim0 = find(o => o.cu === '車検の台数制限' && /制限なし/.test(o.sum.join(' ')));
  t('★台数制限を掛けた時：制限なし → 最大4台', !!lim0 && /最大4台/.test(lim0.sum.join(' ')), lim0 && lim0.sum);
  const off = find(o => /スタッフ休日/.test(o.cu) && /江川京志/.test(o.sum.join(' ')));
  t('★★スタッフ休日を1人足した時：前に、もと居た人が出る', !!off && /見本 太郎/.test(off.sum[1]) && /見本 太郎、江川京志/.test(off.sum[2]), off && off.sum);

  head('③ 予約の行を消した・空きの行に入れた時');
  const del = find(o => o.cu === '車検 一郎' && o.kind === '削除');
  t('★★キャンセルの帯の記録を消すと「削除」と出る（お名前が空・車が null にならない）', !!del && /キャンセルの帯/.test(del.sum.join(' ')), O.filter(o => /車検 一郎|^$/.test(o.cu)).map(txt));
  t('★消える前の中身が全部読める（お名前・車種・時間・備考）', !!del && ['お名前', '車種', '入庫時間', '備考'].every(l => { const r = row(del, l); return !!r && r[1] !== '—' && r[1] !== '（空）'; }), del && del.rows);
  t('★お名前が空の行・車が null の行が1つも無い', !O.some(o => (o.cu === '' && o.kind !== '自動の整理') || /null|undefined/.test(o.car || '')), O.filter(o => o.cu === '' || /null/.test(o.car || '')).map(txt));

  head('④ 記録の字がそのまま出ていない');
  t('★★{"…"} の形・英字の印がどこにも出ていない', !/\{"|"ranges"|startTime|exemptWorks|carban|：new|→ new|m1：/.test(ALL), (ALL.match(/.{0,40}(\{"|startTime|：new|→ new|m1：).{0,60}/g) || []).slice(0, 4));
  const rst = find(o => /入庫制限/.test(o.cu) && /14:00〜15:00/.test(o.sum.join(' ')));
  t('★入庫制限は 時間帯と通せる作業 で出る（前 → 後）', !!rst && /10:00〜11:00/.test(rst.sum[1]) && /10:00〜12:00／14:00〜15:00/.test(rst.sum[2]) && /通せる作業：鈑金塗装/.test(rst.sum[2]), rst && rst.sum);
  const ms = find(o => o.cu === '共有スケジュール' && /15:30/.test(txt(o)));
  t('★共有スケジュールは 件名 で出て、時間 15:00 → 15:30／件名 の前後が出る', !!ms && /銀行/.test(ms.rows[0][0]) && ms.rows.some(r => /時間/.test(r[0]) && r[1] === '15:00' && r[2] === '15:30') && ms.rows.some(r => /件名/.test(r[0]) && r[1] === '銀行' && r[2] === '銀行・郵便局'), ms && ms.rows);
  t('★共有スケジュールの時間を「入庫時間」と呼ばない', !!ms && !/入庫時間/.test(txt(ms)), ms && txt(ms));
  const veh = find(o => o.cu === '車両管理' && /三田店/.test(txt(o)));
  t('★車両管理は 車名・ナンバー で出て、所在地 本店 → 三田店（「入庫店舗」と呼ばない）', !!veh && /ハスラー/.test(veh.rows[0][0]) && /所在地/.test(veh.rows[0][0]) && veh.rows[0][1] === '本店' && veh.rows[0][2] === '三田店' && !/入庫店舗/.test(txt(veh)), veh && veh.rows);
  const mh = find(o => o.cu === '月間休日数');
  t('★月間休日数は「2026年12月 の休日数：9日」', !!mh && /2026年12月/.test(mh.rows[0][0]) && /9日/.test(mh.rows[0][2]), mh && mh.rows);
  const memoDone = find(o => /備考・メモ/.test(o.cu) && /完了/.test(txt(o)));
  t('★備考メモの完了：なし → ✓ あり（「（空）」と出さない）', !!memoDone && memoDone.rows.some(r => /完了/.test(r[0]) && r[1] === 'なし' && r[2] === '✓ あり'), memoDone && memoDone.rows);
  const memoEdit = find(o => /備考・メモ/.test(o.cu) && /内容/.test((o.rows[0] || [])[0] || ''));
  t('★備考メモの文を直した時：前の文 → 後の文', !!memoEdit && memoEdit.rows[0][1] === '部品入荷の連絡待ち' && /入荷予定/.test(memoEdit.rows[0][2]), memoEdit && memoEdit.rows);
  const arr = find(o => o.cu === '車検 二郎' && o.kind === '入庫チェック');
  t('★入庫チェック：なし → ✓ あり', !!arr && arr.sum[1] === 'なし' && arr.sum[2] === '✓ あり', arr && arr.sum);
  const sc = find(o => o.cu === '整備 花子' && o.kind === '削除');
  t('★整備の行に「状態」（中だけの印）を出さない', !!sc && !sc.rows.some(r => r[0] === '状態'), sc && sc.rows.map(r => r[0]));

  head('⑥ 並びの設定（スタッフ名簿・定休日・車の一覧・クイックメニュー）にも「変わる前」が出る（v3.143.1・データ層に足した分）');
  t('★★「変わる前の中身は記録なし」が1つも出ていない', !/変わる前の中身は記録なし/.test(ALL), (ALL.match(/.{0,60}変わる前の中身は記録なし/g) || []).slice(0, 3));
  const stf = find(o => /スタッフ名簿/.test(o.cu));
  t('★★スタッフ管理の画面で名前を直す → 名前：名簿 三郎 → 名簿 四郎（本物の保存の通り道）', !!stf && stf.rows.some(r => /名前/.test(r[0]) && r[1] === '名簿 三郎' && r[2] === '名簿 四郎'), stf && stf.rows);
  t('★スタッフの行に、記録の字（{"…"}・capabilities）がそのまま出ていない', !!stf && !/\{"|capabilities/.test(txt(stf)), stf && txt(stf));
  const cdw = find(o => /定休日/.test(o.cu));
  t('★定休日：足した 水曜／0件 → 1件', !!cdw && cdw.rows.some(r => r[0] === '足した' && /水曜/.test(r[2])) && cdw.rows.some(r => r[0] === '全部の数' && r[1] === '0件' && r[2] === '1件'), cdw && cdw.rows);
  const cdt = O.filter(o => /臨時の休業日/.test(o.cu));
  t('★臨時の休業日：足した日・消した日が日にちで出る', cdt.some(o => o.rows.some(r => r[0] === '足した' && /12\/30/.test(r[2]) && /12\/31/.test(r[2]))) && cdt.some(o => o.rows.some(r => r[0] === '消した' && /12\/30/.test(r[1]))), cdt.map(o => o.rows));
  const crs = O.filter(o => /代車の一覧/.test(o.cu));
  t('★代車の一覧：足した車が 車名・ナンバー で出る', crs.some(o => o.rows.some(r => /ワゴンR/.test(r[0]) && r[1] === '—' && /車名：ワゴンR/.test(r[2]) && /ナンバー：5521/.test(r[2]))), crs.map(o => o.rows));
  t('★代車の一覧：ナンバーを直した → 5521 → 5522', crs.some(o => o.rows.some(r => /ナンバー/.test(r[0]) && r[1] === '5521' && r[2] === '5522')), crs.map(o => o.rows));
  const qk = O.filter(o => /クイックメニュー/.test(o.cu));
  t('★クイックメニュー：足した／消した項目が名前で出る', qk.some(o => o.rows.some(r => /オイル交換/.test(r[0]) && r[1] === '—')) && qk.some(o => o.rows.some(r => /タイヤ/.test(r[0]) && r[2] === '（削除）' && /タイヤ交換/.test(r[1]))), qk.map(o => o.rows));
  t('★並び順だけ変えた時は「並び順を変えた」と出る', qk.some(o => o.rows.some(r => r[0] === '並び順' && /並び順を変えた/.test(r[2]))), qk.map(o => o.rows));
  const SRC = fs.readFileSync(path.join(DIR, 'index_dev.html'), 'utf8');
  t('★保存の通り道（useShared）が、丸ごと保存の前に「変わる前」を履歴へ渡している', /try \{ hubOpSeed\(key, before\); \} catch \(e\) \{\}\s*\n\s*sSet\(key, next\)\.then/.test(SRC.replace(/\r/g, '')));
  t('★渡す行は1か所だけ（保存の通り道にそれ以上足していない）', SRC.split('hubOpSeed(key, before)').length === 2);
  t('★記録の部品の「並びの見比べ」（hubOpList）が3つのファイルにある', ['index_dev.html', 'customers.html', 'mobile.html'].every(f => { const s = fs.readFileSync(path.join(DIR, f), 'utf8'); return s.indexOf('const hubOpList = (B, A, out) =>') > 0 && s.indexOf('hubOpList(B, A, out);') > 0; }));

  head('⑤ 今までどおり読めること（こわしていない）');
  const mv = find(o => o.cu === '車検 二郎' && o.kind === '日にち変更');
  t('車検の日にち変更：元の日 → 移った日', !!mv && mv.sum[1].indexOf(md0) >= 0 && mv.sum[2].indexOf(md3) >= 0, mv && mv.sum);
  const cx = find(o => o.cu === '車検 一郎' && o.kind === 'キャンセル');
  t('車検のキャンセル：本予約 → キャンセル／受け付けた人の印', !!cx && /本予約/.test(cx.sum[1]) && /受け付けは/.test(cx.warn), cx && txt(cx));
  const ed = find(o => o.cu === '車検 一郎' && o.kind === '中身を直した');
  t('車検の中身を直した：入庫時間 09:00 → 09:30／備考', !!ed && !!row(ed, '入庫時間') && row(ed, '入庫時間')[1] === '09:00' && row(ed, '入庫時間')[2] === '09:30' && !!row(ed, '備考'), ed && ed.rows);
  const stm = find(o => o.cu === '整備 花子' && o.kind === '時間変更');
  t('整備の時間変更：13:00 → 15:00', !!stm && /13:00/.test(stm.sum[1]) && /15:00/.test(stm.sum[2]), stm && stm.sum);
  const car = find(o => o.cu === '新規 太郎' && /ハスラー/.test(o.sum[1] || '') && /アルト/.test(o.sum[2] || ''));
  t('代車の入れ替え：ハスラー → アルト／帯が外れた・入った', !!car && (car.also || []).length === 2, car && txt(car));
  const ext = find(o => /代車の期間/.test(o.kind));
  t('代車の期間を伸ばした：前の期間 → 後の期間', !!ext && !!row(ext, '貸出期間') && row(ext, '貸出期間')[1] !== row(ext, '貸出期間')[2], ext && ext.rows);
  t('画面のエラーなし', errs.length === 0, errs.slice(0, 3));

  await browser.close(); server.close();
  console.log(NL + (fail === 0 ? '✅ PASS' : '❌ FAIL') + '  成功 ' + pass + ' / 失敗 ' + fail);
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error('検査が止まりました:', e); process.exit(1); });

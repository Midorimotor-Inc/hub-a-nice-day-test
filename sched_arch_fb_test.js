// sched_arch_fb_test.js ── 整備の保管箱：Firestore とのやりとり（移す・戻す・読む）の検査（2026-12-02）
//   本物の画面（index_dev.html）の中の fbSchedArchRun／fbSchedArchPull／fbSchedArchLoadMonth を、にせの firebase の上で動かす。
//   ★本物の Firestore にはつながない。データは全部 架空。
//   見ること：14日より前だけが月ごとの箱へ移る／まだ終わっていない日は残る／何度動かしても同じ／戻す→また移す／
//             こわれた箱があれば1つも書かない／索引が無くても箱を上書きしない／ほかの店・ほかのキーに触らない／毎朝の自動はまだ止めてある。
//   実行: node sched_arch_fb_test.js
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const C = require('./sched_arch_core.js');
const DIR = __dirname, PORT = 8560, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10);
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 420)); } };
const head = s => console.log(NL + '■ ' + s);
const same = (a, b) => C.schedArchCanon(a) === C.schedArchCanon(b);
const FAKE_FB = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
const ME = { email: 'egawa@midori-m.com', fbuid: 'uid_egawa', uid: 'h7', name: '江川京志', store: 'honten', role: 'admin' };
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
// きょう＝2026-12-20 として動かす（区切り＝12/6）。検査は「きょう」を渡すので、本当の日付には左右されない。
const TODAY = new Date(2026, 11, 20).getTime();
const row = (name, extra) => Object.assign({ name, work: 'Q', content: name + ' の作業', staff: '担当 一郎', id: 1 }, extra || {});
const SANDA = {
  '2026-10-28': { '09:00': row('古井 一'), '13:00': row('古井 二') },
  '2026-11-3': { '09:00': row('預かり 長', { deliveryDate: '2026-12-25' }), '10:00': row('霜月 三') },
  '2026-11-10': { '09:00': row('貸出 中'), '09:00__1': row('霜月 四') },
  '2026-11-20': { '11:00': row('霜月 五'), '午前': row('霜月 六') },
  '2026-12-1': { '09:00': row('師走 一') },
  '2026-12-5': { '14:00': row('師走 二') },
  '2026-12-6': { '09:00': row('境目 当日') },
  '2026-12-19': { '09:00': row('最近 一') },
  '2026-12-25': { '09:00': row('これから 一') },
};
const HONTEN = { '2026-11-2': { '09:00': row('本店 古い') }, '2026-12-19': { '10:00': row('本店 最近') } };
const SEED = {
  [STOR + 'insp']: {}, [STOR + 'sanda-sched']: SANDA, [STOR + 'honten-sched']: HONTEN,
  [STOR + 'honten-lres']: { 3: { a: { bookingKey: 'sched-2026-11-10-09:00', user: '貸出 中', fy: 2026, fm: 10, fd: 10, ty: 2026, tm: 11, td: 22 } } },   // 本店の代車を三田店の予定に貸している（12/22 まで）
  [STOR + 'sanda-lres']: {}, [STOR + 'rres']: [],
  [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, badge: 'bodywork', store: 'honten' }], [STOR + 'sanda-staff-v2']: [], [STOR + 'cf-index']: [],
};

(async () => {
  head('⓪ ファイルの中身');
  const src = fs.readFileSync(path.join(DIR, 'index_dev.html'), 'utf8');
  t('★毎朝の自動の仕分けは、いまはテスト版だけで動く（本番＝hub-v8- では動かない）', src.indexOf("const SCHED_ARCH_ON = (STOR !== 'hub-v8-');") > 0 && src.indexOf("if (d && SCHED_ARCH_ON) { for (const st of ['honten', 'sanda']) await fbSchedArchRun(st); }") > 0);
  t('★保存の通り道（useShared・writeVerified・fbTxn）を呼んでいない＝素のトランザクションだけ', (() => { const a = src.indexOf('// ── 整備の保管箱：Firestore とのやりとり（'), b = src.indexOf('// ══ 整備の保管箱：Firestore とのやりとり：ここまで'); const blk = src.slice(a, b); return a > 0 && b > a && !/fbTxn\(|writeVerified\(|sSet\(|fbSet\(|hubOpNote\(/.test(blk) && /runTransaction/.test(blk); })());

  const server = http.createServer((req, r2) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p.endsWith('.html')) { r2.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r2.end(fs.readFileSync(path.join(DIR, p), 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return; }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { r2.writeHead(404); r2.end('nf'); return; } r2.writeHead(200, { 'Content-Type': /\.js$/.test(p) ? 'application/javascript' : 'application/octet-stream' }); r2.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } });
  await ctx.addInitScript(signedInInit, [ME, STOR]);
  await ctx.route('https://www.gstatic.com/firebasejs/**', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: route.request().url().indexOf('firebase-app-compat') >= 0 ? FAKE_FB + NL + '(function(){ if (localStorage.getItem("__seeded")) return; localStorage.setItem("__seeded","1"); const s=' + JSON.stringify(SEED) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();' : '' }));
  await ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', body: 'null' }));
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(String(e.message || e).slice(0, 160))); page.on('dialog', d => d.accept().catch(() => {}));
  await page.goto('http://localhost:' + PORT + '/index_dev.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__hubSchedArch, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const get = k => page.evaluate(k => window.__fakeFb.get(k), STOR + k);
  const keys = () => page.evaluate(() => window.__fakeFb.docs('kv').map(d => d.id));
  const writes = () => page.evaluate(() => window.__fakeFb.stats().writes);
  const run = (store, today) => page.evaluate(([s, d]) => window.__hubSchedArch.run(s, d), [store, today || TODAY]);
  const pull = (store, dks) => page.evaluate(([s, d]) => window.__hubSchedArch.pull(s, d), [store, dks]);

  head('① 移す（三田店）');
  t('検査の入口は、検査が印を立てた時だけ出る／テスト版では自動が動く設定', await page.evaluate(() => window.__hubSchedArch.on === true));
  const r1 = await run('sanda');
  t('★14日より前の4日・6枠が移る／まだ終わっていない2日は残る', r1.ok && r1.days === 4 && r1.slots === 6 && r1.held === 2, r1);
  const hot1 = await get('sanda-sched'), idx1 = await get('sanda-sched-arch-index');
  t('ふだんの入れ物：残っているのは 11/3・11/10（まだ終わっていない）と 12/6 から後', same(Object.keys(hot1).sort(), ['2026-11-10', '2026-11-3', '2026-12-19', '2026-12-25', '2026-12-6'].sort()), Object.keys(hot1));
  const p10 = await get('sanda-sched-arch-2026-10'), p11 = await get('sanda-sched-arch-2026-11'), p12 = await get('sanda-sched-arch-2026-12');
  t('★月ごとの箱：10月（10/28）・11月（11/20）・12月（12/1・12/5）', same(Object.keys(p10 || {}), ['2026-10-28']) && same(Object.keys(p11 || {}), ['2026-11-20']) && same(Object.keys(p12 || {}).sort(), ['2026-12-1', '2026-12-5']), [p10, p11, p12].map(p => Object.keys(p || {})));
  t('★索引：月ごとの箱の数・日ごとの箱の番号', same(idx1, { months: { '2026-10': 1, '2026-11': 1, '2026-12': 1 }, days: { '2026-10-28': 1, '2026-11-20': 1, '2026-12-1': 1, '2026-12-5': 1 } }), idx1);
  t('★★重ね直すと、移す前とまったく同じ（1件も失わない）', same(C.schedArchView(hot1, Object.assign({}, p10, p11, p12)), SANDA));
  t('★本店の整備・代車・ほかのキーには触っていない', same(await get('honten-sched'), HONTEN) && same(await get('honten-lres'), SEED[STOR + 'honten-lres']) && !(await keys()).some(k => /honten-sched-arch/.test(k)));
  t('操作履歴（oplog）には残していない', !(await keys()).some(k => k.indexOf(STOR + 'oplog-') === 0), (await keys()).filter(k => /oplog/.test(k)));
  const w1 = await writes(); const r2 = await run('sanda');
  t('★続けてもう一度動かしても、何も動かない・1つも書かない', r2.ok && r2.days === 0 && (await writes()) === w1, { r2, w: (await writes()) - w1 });

  head('② 戻す → また移す');
  const pl = await pull('sanda', ['2026-11-20']);
  const hot2 = await get('sanda-sched'), idx2 = await get('sanda-sched-arch-index'), p11b = await get('sanda-sched-arch-2026-11');
  t('★1日戻す：その日の2枠がふだんの入れ物に入り、箱と索引からは無くなる', pl.ok && pl.days === 1 && pl.moved === 2 && same(hot2['2026-11-20'], SANDA['2026-11-20']) && !('2026-11-20' in p11b) && !('2026-11-20' in idx2.days), { pl, p11b, d: idx2.days });
  const w2 = await writes(); const pl0 = await pull('sanda', ['2026-11-20', '2026-12-19', '2026-9-1']);
  t('箱に無い日を頼まれても、何も書かない', pl0.ok && pl0.moved === 0 && (await writes()) === w2, { pl0, w: (await writes()) - w2 });
  // 戻した日で、1件消して・1件直す（ふつうの保存の代わりに、にせの firebase をじかに書く）
  await page.evaluate(([k]) => { const v = window.__fakeFb.get(k); delete v['2026-11-20']['午前']; v['2026-11-20']['11:00'].content = '戻してから直した'; window.__fakeFb.set(k, v); }, [STOR + 'sanda-sched']);
  const r3 = await run('sanda'); const p11c = await get('sanda-sched-arch-2026-11');
  t('★★また移す：直した中身が箱に入り、消した予約は消えたまま（生き返らない）', r3.ok && r3.days === 1 && same(Object.keys(p11c['2026-11-20']), ['11:00']) && p11c['2026-11-20']['11:00'].content === '戻してから直した', { r3, d: p11c['2026-11-20'] });
  const plw = await pull('sanda', ['2026-12-1', '2026-12-5', '2026-10-28']);
  t('まとめて戻す（3日・4枠・箱2つ）', plw.ok && plw.days === 3 && plw.moved === 4 && same(Object.keys(await get('sanda-sched-arch-2026-12') || {}), []), plw);
  const r4 = await run('sanda');
  t('  また移すと、箱に3日が戻る', r4.ok && r4.days === 3 && same(Object.keys(await get('sanda-sched-arch-2026-12')).sort(), ['2026-12-1', '2026-12-5']));

  head('③ 読むだけ');
  const lm = await page.evaluate(() => window.__hubSchedArch.loadMonth('sanda', '2026-12', 1));
  t('その月の箱を読んで、日ごとに返す', same(Object.keys(lm || {}).sort(), ['2026-12-1', '2026-12-5']) && lm['2026-12-5']['14:00'].name === '師走 二', lm && Object.keys(lm));

  head('④ こわれている時は、1つも書かない');
  {
    // 11月の箱をこわす（字として読めない値にする）→ 11月へ移す日を作って動かす
    await pull('sanda', ['2026-10-28']);                                         // 10月ぶんは、こわれていない箱へ移せるはず…だが、1回の移動は全部か無しか
    await page.evaluate(([k]) => { const v = window.__fakeFb.get(k); v['2026-11-21'] = { '09:00': { name: '追加 古い', id: 1 } }; window.__fakeFb.set(k, v); }, [STOR + 'sanda-sched']);
    const good = await get('sanda-sched-arch-2026-11');
    await page.evaluate(([k]) => { const st = JSON.parse(localStorage.getItem('__fakeFbStore')); st['kv/' + k] = { v: '{こわれた', u: 1 }; localStorage.setItem('__fakeFbStore', JSON.stringify(st)); }, [STOR + 'sanda-sched-arch-2026-11']);
    await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => !!window.__hubSchedArch, null, { timeout: 60000 }); await page.waitForTimeout(1200);
    const hotB = await get('sanda-sched'), idxB = await get('sanda-sched-arch-index'), w = await writes();
    const rb = await run('sanda');
    t('★箱が読めない時は、移さずに止まる（理由つき）', rb.ok === false && /読めない入れ物/.test(rb.why || ''), rb);
    t('★★ふだんの入れ物・索引・ほかの月の箱は、1文字も変わっていない', same(await get('sanda-sched'), hotB) && same(await get('sanda-sched-arch-index'), idxB) && (await writes()) === w, { w: (await writes()) - w });
    t('  失敗が端末に残る（握りつぶさない）', await page.evaluate(k => { try { const v = JSON.parse(localStorage.getItem(k)); return v && v.ok === false && v.what === '移す'; } catch (e) { return false; } }, STOR + 'schedarch-last-sanda'));
    // 箱を元に戻す
    await page.evaluate(([k, v]) => window.__fakeFb.set(k, v), [STOR + 'sanda-sched-arch-2026-11', good]);
    const rc = await run('sanda');
    t('  箱が直れば、また移せる（10/28 と 11/21 の2日）', rc.ok && rc.days === 2, rc);
  }

  head('⑤ 索引が無くなっていても、すでにある箱を上書きしない');
  {
    const before11 = await get('sanda-sched-arch-2026-11');
    await page.evaluate(k => window.__fakeFb.del(k), STOR + 'sanda-sched-arch-index');
    await page.evaluate(([k]) => { const v = window.__fakeFb.get(k); v['2026-11-22'] = { '10:00': { name: '索引なし 追加', id: 1 } }; window.__fakeFb.set(k, v); }, [STOR + 'sanda-sched']);
    const rd = await run('sanda'); const after11 = await get('sanda-sched-arch-2026-11');
    t('★前から箱にあった日（11/20・11/21）は残り、新しい日（11/22）が足される', rd.ok && rd.days === 1 && Object.keys(before11).every(dk => same(after11[dk], before11[dk])) && !!after11['2026-11-22'], { rd, keys: Object.keys(after11) });
  }

  head('⑥ 本店も同じように動く／店をまちがえない');
  {
    const rh = await run('honten'); const hh = await get('honten-sched'), ph = await get('honten-sched-arch-2026-11');
    t('本店：11/2 が本店の箱へ移る', rh.ok && rh.days === 1 && same(Object.keys(hh), ['2026-12-19']) && same(Object.keys(ph || {}), ['2026-11-2']), { rh, hh: Object.keys(hh) });
    const bad = await run('osaka');
    t('知らない店の名前では、何もしない', bad.ok === false);
  }
  t('JSエラーなし', errs.length === 0, errs.slice(0, 3));

  head('⑦ 時点保存と復旧（PC・スマホ）');
  for (const file of ['index_dev.html', 'mobile.html']) {
    const c2 = await browser.newContext({ viewport: file === 'mobile.html' ? { width: 400, height: 850 } : { width: 1500, height: 950 } });
    await c2.addInitScript(signedInInit, [ME, STOR]);
    await c2.route('https://www.gstatic.com/firebasejs/**', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: route.request().url().indexOf('firebase-app-compat') >= 0 ? FAKE_FB + NL + '(function(){ if (localStorage.getItem("__seeded")) return; localStorage.setItem("__seeded","1"); const s=' + JSON.stringify(SEED) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();' : '' }));
    await c2.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
    const pg = await c2.newPage(); const e2 = []; pg.on('pageerror', e => e2.push(String(e.message || e).slice(0, 160))); pg.on('dialog', d => d.accept().catch(() => {}));
    await pg.goto('http://localhost:' + PORT + '/' + file, { waitUntil: 'domcontentloaded' });
    await pg.waitForFunction(() => !!window.__hubSchedArch && !!window.__hubSchedArch.snap, null, { timeout: 90000 });
    await pg.waitForTimeout(1500);
    const L = file === 'mobile.html' ? 'スマホ' : 'PC';
    const g = k => pg.evaluate(k => window.__fakeFb.get(k), STOR + k);
    const runS = () => pg.evaluate(d => window.__hubSchedArch.run('sanda', d), TODAY);
    let snapN = 0;   // 時点保存の名前は「時刻＋種類」。同じ分のうちに続けて作ると同じ名前になって上書きされるので、検査では種類を1つずつ変える
    const snap = label => pg.evaluate(([l, k]) => window.__hubSchedArch.snap.create(k, l, {}), [label, 'manual' + (++snapN)]);
    const boxOf = async () => Object.assign({}, await g('sanda-sched-arch-2026-10'), await g('sanda-sched-arch-2026-11'), await g('sanda-sched-arch-2026-12'));
    // 箱ができる前の時点保存 P0 → 箱へ移す → その後の時点保存 S1
    const P0 = await snap('箱ができる前');
    const r1 = await runS();
    const hotS = await g('sanda-sched'), idxS = await g('sanda-sched-arch-index'), boxS = await boxOf();
    const S1 = await snap('箱ができた後');
    const s1 = await pg.evaluate(id => window.__hubSchedArch.snap.read(id), S1);
    t(L + '：★時点保存に、索引と月ごとの箱が入っている', r1.ok && r1.days === 4 && !!P0 && !!S1 && ['sanda-sched-arch-index', 'sanda-sched-arch-2026-10', 'sanda-sched-arch-2026-11', 'sanda-sched-arch-2026-12'].every(k => (STOR + k) in ((s1 && s1.keys) || {})), s1 && Object.keys(s1.keys).filter(k => /arch/.test(k)));
    // S1 の後で変える：1日戻して1件消す／新しい月（9月）の古い日を足して移す＝S1 には無い箱ができる
    await pg.evaluate(() => window.__hubSchedArch.pull('sanda', ['2026-11-20']));
    await pg.evaluate(([k]) => { const v = window.__fakeFb.get(k); delete v['2026-11-20']['午前']; v['2026-9-15'] = { '09:00': { name: '後から 九月', id: 1 } }; window.__fakeFb.set(k, v); }, [STOR + 'sanda-sched']);
    const r2 = await runS();
    t(L + '：（用意）時点保存の後に、箱の中身が変わり、新しい月の箱（9月）ができた', r2.ok && r2.days === 2 && !!(await g('sanda-sched-arch-2026-09')) && !('午前' in (await g('sanda-sched-arch-2026-11'))['2026-11-20']), r2);
    // 全復旧（S1 へ）
    const rr = await pg.evaluate(id => window.__hubSchedArch.snap.restore(id), S1);
    t(L + '：★★全復旧：ふだんの入れ物・箱・索引が、時点保存の時とまったく同じに戻る', /^ok/.test(String(rr)) && same(await g('sanda-sched'), hotS) && same(await boxOf(), boxS) && same(await g('sanda-sched-arch-index'), idxS), { rr, idx: await g('sanda-sched-arch-index') });
    t(L + '：★時点保存の後にできた箱（9月）は、空に戻る（二重に残らない）', same(await g('sanda-sched-arch-2026-09'), {}), await g('sanda-sched-arch-2026-09'));
    t(L + '：  重ね直すと、最初の予定とまったく同じ', same(C.schedArchView(await g('sanda-sched'), await boxOf()), SANDA));
    // 箱ができる前の時点保存（P0）へ全復旧：ふだんの入れ物に全部戻り、箱と索引は空
    const rp = await pg.evaluate(id => window.__hubSchedArch.snap.restore(id), P0);
    const idxP = await g('sanda-sched-arch-index');
    t(L + '：★箱ができる前の時点保存へ戻すと、全部がふだんの入れ物に戻り、箱と索引は空になる', /^ok/.test(String(rp)) && same(await g('sanda-sched'), SANDA) && same(await boxOf(), {}) && same(idxP, {}), { rp, idxP, box: Object.keys(await boxOf()) });
    const r3 = await runS();
    t(L + '：  そのあと、また箱へ移せる（4日）', r3.ok && r3.days === 4 && same(C.schedArchView(await g('sanda-sched'), await boxOf()), SANDA), r3);
    // 店別復旧（三田店だけ）：S2 を取る → 変える → 店別復旧
    const S2 = await snap('店別復旧のもと');
    const hot2 = await g('sanda-sched'), idx2 = await g('sanda-sched-arch-index'), box2 = await boxOf(), hontenBefore = await g('honten-sched');
    await pg.evaluate(() => window.__hubSchedArch.pull('sanda', ['2026-12-1']));
    await pg.evaluate(([k]) => { const v = window.__fakeFb.get(k); v['2026-12-1'] = { '09:00': { name: '書きかえ 後', id: 2 } }; v['2026-8-3'] = { '09:00': { name: '後から 八月', id: 3 } }; window.__fakeFb.set(k, v); }, [STOR + 'sanda-sched']);
    await runS();
    await pg.evaluate(([k]) => { const v = window.__fakeFb.get(k); v['2026-12-19']['12:00'] = { name: '本店 後から', id: 4 }; window.__fakeFb.set(k, v); }, [STOR + 'honten-sched']);
    const rs = await pg.evaluate(id => window.__hubSchedArch.snap.restoreStore(id, 'sanda'), S2);
    t(L + '：★★店別復旧：その店のふだんの入れ物・箱・索引がひとまとめで戻る／後からできた箱（8月）は空', /^ok/.test(String(rs)) && same(await g('sanda-sched'), hot2) && same(await boxOf(), box2) && same(await g('sanda-sched-arch-index'), idx2) && same(await g('sanda-sched-arch-2026-08'), {}), { rs });
    t(L + '：★ほかの店（本店）の整備には触らない', (await g('honten-sched'))['2026-12-19']['12:00'].name === '本店 後から' && same(Object.keys(await g('honten-sched')).sort(), Object.keys(hontenBefore).sort()));
    const ks = await pg.evaluate(() => window.__hubSchedArch.snap.keys());
    t(L + '：  キーの集め方に、索引と月の箱が入っている（本店の索引の名前も）', ['sanda-sched-arch-index', 'honten-sched-arch-index', 'sanda-sched-arch-2026-11'].every(k => ks.indexOf(STOR + k) >= 0), ks.filter(k => /arch/.test(k)));
    t(L + '：JSエラーなし', e2.length === 0, e2.slice(0, 3));
    await c2.close();
  }

  await browser.close(); server.close();
  console.log(NL + (fail ? '❌ FAIL' : '✅ PASS') + '  成功 ' + pass + ' / 失敗 ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

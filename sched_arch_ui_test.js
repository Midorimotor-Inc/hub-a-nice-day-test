// sched_arch_ui_test.js ── 整備の保管箱：PC の画面への組み込みの検査（v3.148.0・2026-12-02）
//   本物の画面（index_dev.html）を、にせの firebase の上で動かす。データは全部 架空。日付は「きょう」から数えて作る。
//   見ること：
//     ① 箱がある状態で開いても、きょうを見ているだけなら何も動かさない
//     ② 古い日を1日表示で開くと、箱から自動で出て、予定が見える（見たら戻す）
//     ③ 週間カレンダーで古い週を開くと、その週の箱にある日がまとめて出る
//     ④ 箱にある日へ書こうとした保存は通らない（最後の守り）→ 出し終わった後は、今までどおり保存できる
//     ⑤ 箱が1つも無い時は、今までとまったく同じ（保存が通る・よけいな読み書きをしない）
//     ⑥ 読むだけの画面（全体検索・代車管理）は、箱にある古い日も見える。見ただけでは箱から出さない
//   実行: node sched_arch_ui_test.js
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const C = require('./sched_arch_core.js');
const DIR = __dirname, PORT = 8561, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10);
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
const now = new Date(); now.setHours(0, 0, 0, 0);
const dAt = n => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
const dk = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const row = (name, extra) => Object.assign({ name, carType: 'ワゴンR', work: 'Q', content: name + ' の作業', staff: '江川京志', id: 1 }, extra || {});   // 車種も入れる（予約カードは車種が無いと保存できない）
// きょうから数えて：30日前・25日前・20日前（どれも箱へ行く）と、きょう
const D30 = dAt(-30), D25 = dAt(-25), D20 = dAt(-20), D0 = dAt(0);
const HOT0 = {
  [dk(D30)]: { '09:00': row('三十 前男'), '13:00': row('三十 後男') },
  [dk(D25)]: { '10:00': row('二五 太郎') },
  [dk(D20)]: { '09:00': row('二十 一郎'), '11:00': row('二十 二郎') },
  [dk(D0)]: { '09:00': row('本日 花子') },
};
const sp = C.schedArchSplit(HOT0, C.schedArchCutoff(now), {}), PL = C.schedArchApplyMove(sp, null, {});
const BASE = { [STOR + 'insp']: {}, [STOR + 'sanda-sched']: {}, [STOR + 'honten-lres']: {}, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, badge: 'bodywork', store: 'honten' }], [STOR + 'sanda-staff-v2']: [], [STOR + 'cf-index']: [] };
const seedBoxed = () => { const s = Object.assign({}, BASE, { [STOR + 'honten-sched']: PL.keep, [STOR + 'honten-sched-arch-index']: PL.idx }); PL.write.forEach(w => { s[STOR + C.schedArchName('honten', w[0], w[1])] = w[2]; }); return s; };
const seedPlain = () => Object.assign({}, BASE, { [STOR + 'honten-sched']: HOT0 });

(async () => {
  head('⓪ ファイルの中身');
  const src = fs.readFileSync(path.join(DIR, 'index_dev.html'), 'utf8');
  t('部品の用意：3日が箱へ行き、きょうは残る', PL.ok && sp.days === 3 && same(Object.keys(PL.keep), [dk(D0)]), { ok: PL.ok, days: sp.days });
  t('★整備の保存は2つとも守りつき（Raw をじかに使っているのは包む所だけ）', (src.match(/setSchedDataHRaw/g) || []).length === 3 && (src.match(/setSchedDataSRaw/g) || []).length === 3 && /const setSchedDataH=useMemo\(\(\)=>schedArchGuardSet\(setSchedDataHRaw,/.test(src), [(src.match(/setSchedDataHRaw/g) || []).length, (src.match(/setSchedDataSRaw/g) || []).length]);
  t('★予約カードを開く手前で、箱にある日は止めて先に戻す', /if\(type!=='insp'&&isNew!=='delete'\)\{ const _ab=schedArchInBox\(\[\[vsId,dk\]\]\); if\(_ab\.length\)\{ schedArchBring\(_ab,'open'\); return; \} \}/.test(src));
  t('★保存する手前（1文字も書く前）で、元の日・移り先の日が箱にあれば止める', (() => { const a = src.indexOf("if(_ab.length){ schedArchBring(_ab,'save'); return; }"), b = src.indexOf('// ★整備：入庫制限は【1文字も書く前に】見る'), c = src.indexOf('const _hadLoanerForBk='); return a > 0 && a < b && b < c; })());

  const server = http.createServer((req, r2) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    // HTML_PC=<ファイル> で、見る画面を差し替えられる（直す前の版では落ちることを確かめる時に使う）
    if (p.endsWith('.html')) { r2.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r2.end(fs.readFileSync((p === 'index_dev.html' && process.env.HTML_PC) ? process.env.HTML_PC : path.join(DIR, p), 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return; }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { r2.writeHead(404); r2.end('nf'); return; } r2.writeHead(200, { 'Content-Type': /\.js$/.test(p) ? 'application/javascript' : 'application/octet-stream' }); r2.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const open = async seed => {
    const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } });
    await ctx.addInitScript(signedInInit, [ME, STOR]);
    await ctx.route('https://www.gstatic.com/firebasejs/**', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: route.request().url().indexOf('firebase-app-compat') >= 0 ? FAKE_FB + NL + '(function(){ if (localStorage.getItem("__seeded")) return; localStorage.setItem("__seeded","1"); const s=' + JSON.stringify(seed) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();' : '' }));
    await ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', body: 'null' }));
    const page = await ctx.newPage(); const errs = [], dialogs = [];
    page.on('pageerror', e => errs.push(String(e.message || e).slice(0, 160)));
    page.on('dialog', d => { dialogs.push(d.message()); d.accept().catch(() => {}); });
    await page.goto('http://localhost:' + PORT + '/index_dev.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.body.innerText.includes('担当者を選択してください'), null, { timeout: 60000 }).catch(() => {});
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes('江川京志')); if (b) b.click(); });
    await page.waitForTimeout(300);
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes('でログイン')); if (b) b.click(); });
    await page.waitForFunction(() => !!window.__hubSchedSet, null, { timeout: 30000 });
    await page.waitForTimeout(1500);
    const get = k => page.evaluate(k => window.__fakeFb.get(k), STOR + k);
    const see = (s, ms) => page.waitForFunction(x => document.body.innerText.includes(x), s, { timeout: ms || 8000 }).then(() => true).catch(() => false);
    const goDay = async v => {
      const want = v.slice(0, 7);
      await page.evaluate(() => { const b = [...document.querySelectorAll('[data-datepick]')].find(e => e.offsetParent !== null); if (b) b.click(); });
      await page.waitForTimeout(200);
      for (let i = 0; i < 40; i++) { const cur = await page.evaluate(() => { const e = document.querySelector('[data-mon]'); return e ? e.getAttribute('data-mon') : null; }); if (!cur || cur === want) break; await page.click(cur < want ? '[data-mnav="next"]' : '[data-mnav="prev"]'); await page.waitForTimeout(80); }
      const day = await page.$('[data-day="' + v + '"]'); if (!day) return false; await day.click(); await page.waitForTimeout(250); return true;
    };
    return { ctx, page, errs, dialogs, get, see, goDay };
  };

  {
    const A = await open(seedBoxed());
    head('① 箱がある状態で開く（きょうを見ているだけ）');
    t('きょうの予定が出る', await A.see('本日 花子'));
    await A.page.waitForTimeout(1500);
    const idx0 = await A.get('honten-sched-arch-index');
    t('★何も動かしていない：箱の3日はそのまま・ふだんの入れ物はきょうだけ', same(Object.keys(idx0.days).sort(), [dk(D20), dk(D25), dk(D30)].sort()) && same(Object.keys(await A.get('honten-sched')), [dk(D0)]), idx0.days);
    t('  知らせの窓は出ていない', A.dialogs.length === 0, A.dialogs);

    head('② 古い日を1日表示で開く（見たら戻す）');
    // ★直前にきょうの予定を保存しておく。useShared は保存から70秒のあいだ、そのキーに届く値を後回しにする
    //   ＝戻した日を「届くのを待って」出す作りだと、ここで最大70秒 見えない（その間に予約を入れると、戻した中身を上書きする）。
    await A.page.evaluate(([d]) => window.__hubSchedSet.honten(prev => Object.assign({}, prev, { [d]: Object.assign({}, prev[d], { '17:00': { name: '直前 保存', work: 'Q', id: 5 } }) })), [dk(D0)]);
    await A.page.waitForTimeout(600);
    t('30日前へ移る（直前にきょうの予定を保存した＝書き込み中の印が立っている）', await A.goDay(iso(D30)));
    t('★★箱から自動で出て、その日の予定がすぐ見える（保存の直後でも、5秒以内）', (await A.see('三十 前男', 5000)) && (await A.see('三十 後男', 1500)));
    const hot2 = await A.get('honten-sched'), idx2 = await A.get('honten-sched-arch-index');
    t('★ふだんの入れ物にその日がまるごと入り、箱と索引からは無くなる', same(hot2[dk(D30)], HOT0[dk(D30)]) && !(dk(D30) in idx2.days) && !(dk(D30) in ((await A.get(C.schedArchName('honten', C.schedArchYm(dk(D30)), 1))) || {})), { d: idx2.days });
    t('  ほかの箱の日（25日前・20日前）は、まだ箱のまま', !!idx2.days[dk(D25)] && !!idx2.days[dk(D20)] && !(dk(D25) in hot2) && !(dk(D20) in hot2));
    t('  開いただけなので、知らせの窓は出さない', A.dialogs.length === 0, A.dialogs);

    head('③ 週間カレンダーで古い週を開く');
    await A.page.click('[data-weekbtn]'); await A.page.waitForTimeout(400);
    t('★その週（30日前〜24日前）に入っている 25日前が、箱から出て見える', await A.see('二五 太郎', 8000));
    const hot3 = await A.get('honten-sched'), idx3 = await A.get('honten-sched-arch-index');
    t('  ふだんの入れ物に 25日前が入り、索引から無くなる。20日前はまだ箱', same(hot3[dk(D25)], HOT0[dk(D25)]) && !(dk(D25) in idx3.days) && !!idx3.days[dk(D20)], idx3.days);

    head('④ 箱にある日へ書こうとした保存は通らない（最後の守り）');
    const d20 = dk(D20), before = A.dialogs.length;
    await A.page.evaluate(([d]) => window.__hubSchedSet.honten(prev => Object.assign({}, prev, { [d]: { '09:00': { name: '上書き 危険', work: 'Q', id: 9 } } })), [d20]);
    await A.page.waitForTimeout(2500);
    const hot4 = await A.get('honten-sched');
    t('★★保存は通っていない：その日は箱の中身のまま出てきて、「上書き 危険」は入っていない', same(hot4[d20], HOT0[d20]), hot4[d20]);
    t('★「もう一度 操作してください」と知らせる', A.dialogs.length === before + 1 && /もう一度 操作してください/.test(A.dialogs[A.dialogs.length - 1]) && /まだ保存されていません/.test(A.dialogs[A.dialogs.length - 1]), A.dialogs.slice(before));
    t('  索引から 20日前が無くなる（＝もう箱には無い）', !(d20 in ((await A.get('honten-sched-arch-index')).days)));
    // 出し終わった後は、今までどおり保存できる
    await A.page.evaluate(([d]) => window.__hubSchedSet.honten(prev => Object.assign({}, prev, { [d]: Object.assign({}, prev[d], { '15:00': { name: '後から 足す', work: 'Q', id: 10 } }) })), [d20]);
    await A.page.waitForTimeout(2000);
    const hot5 = await A.get('honten-sched');
    t('★出し終わった後は、今までどおり保存できる（前からの2件は残り、1件足される）', Object.keys(hot5[d20]).length === 3 && hot5[d20]['15:00'].name === '後から 足す' && hot5[d20]['09:00'].name === '二十 一郎', hot5[d20]);
    t('  ふつうの日（きょう）の保存は、止めない', await (async () => { const n = A.dialogs.length; await A.page.evaluate(([d]) => window.__hubSchedSet.honten(prev => Object.assign({}, prev, { [d]: Object.assign({}, prev[d], { '16:00': { name: '本日 追加', work: 'Q', id: 11 } }) })), [dk(D0)]); await A.page.waitForTimeout(1500); const h = await A.get('honten-sched'); return A.dialogs.length === n && h[dk(D0)]['16:00'].name === '本日 追加' && h[dk(D0)]['09:00'].name === '本日 花子'; })());
    t('JSエラーなし', A.errs.length === 0, A.errs.slice(0, 3));
    await A.ctx.close();
  }

  {
    head('⑤ 箱が1つも無い時は、今までとまったく同じ');
    const B = await open(seedPlain());
    t('きょうの予定が出る', await B.see('本日 花子'));
    t('古い日（20日前）へ移ると、その日の予定がそのまま見える', (await B.goDay(iso(D20))) && (await B.see('二十 一郎', 6000)));
    await B.page.evaluate(([d]) => window.__hubSchedSet.honten(prev => Object.assign({}, prev, { [d]: Object.assign({}, prev[d], { '15:00': { name: '古い日 追加', work: 'Q', id: 12 } }) })), [dk(D20)]);
    await B.page.waitForTimeout(1800);
    const h = await B.get('honten-sched'), keys = await B.page.evaluate(() => window.__fakeFb.docs('kv').map(d => d.id));
    t('★古い日への保存も、今までどおり通る', h[dk(D20)]['15:00'].name === '古い日 追加' && Object.keys(h[dk(D20)]).length === 3, h[dk(D20)]);
    t('★箱も索引も作っていない（毎朝の自動は止めてある）', !keys.some(k => /sched-arch/.test(k)), keys.filter(k => /sched-arch/.test(k)));
    t('  知らせの窓・「出しています」の知らせは出ない', B.dialogs.length === 0 && !(await B.page.$('[data-scharchbusy]')), B.dialogs);
    t('JSエラーなし', B.errs.length === 0, B.errs.slice(0, 3));
    await B.ctx.close();
  }

  {
    head('⑥ 読むだけの画面（全体検索・代車管理）は、箱にある古い日も見える');
    t('★代車管理と全体検索へ渡すのは「見せるだけ」の重ねたもの（保存に使う schedData はそのまま）', src.indexOf("schedData={vsId==='honten'?schedSeeH:schedSeeS}") > 0 && src.indexOf("schedOther={vsId==='honten'?schedSeeS:schedSeeH}") > 0 && src.indexOf('schedDataH={schedSeeH} schedDataS={schedSeeS}') > 0 && src.indexOf('(schedSeeH') < 0 && src.indexOf('(schedSeeS') < 0);
    // 20日前の予定につながる、もう返ってきた代車の貸出（20日前〜19日前）を1本入れておく
    const b0 = D20, b1 = dAt(-19);
    const seed = Object.assign(seedBoxed(), {
      [STOR + 'honten-cars']: [{ id: 1, name: 'ハスラー', num: '7074' }],
      [STOR + 'honten-lres']: { '1': { a: { id: 701, user: '二十 一郎', bookingKey: 'sched-' + dk(D20) + '-09:00', carName: 'ハスラー', carNum: '7074', fy: b0.getFullYear(), fm: b0.getMonth(), fd: b0.getDate(), ty: b1.getFullYear(), tm: b1.getMonth(), td: b1.getDate() } } },
    });
    // 予約カードの側にも、本物と同じように代車の名前を入れておく（入れないと「車名ちがい」の本物のズレになる）
    const pk20 = STOR + C.schedArchName('honten', C.schedArchYm(dk(D20)), 1);
    seed[pk20] = JSON.parse(JSON.stringify(seed[pk20])); Object.assign(seed[pk20][dk(D20)]['09:00'], { loaner: 'ハスラー (7074)', loanerId: 1 });
    const want20 = seed[pk20][dk(D20)];
    const Cx = await open(seed);
    const openFind = async () => { await Cx.page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.replace(/\s/g, '') === '検索' && e.offsetParent !== null); if (b) b.click(); }); await Cx.page.waitForTimeout(700); return Cx.page.evaluate(() => !!document.querySelector('[data-findmodal]')); };
    const typeIn = async q => { await Cx.page.evaluate(x => { const i = [...document.querySelectorAll('input[data-searchq]')].find(e => e.offsetParent !== null); if (!i) return; const st = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; st.call(i, x); i.dispatchEvent(new Event('input', { bubbles: true })); }, q); await Cx.page.waitForTimeout(500); };
    const rows = () => Cx.page.evaluate(() => [...document.querySelectorAll('[data-findmodal] [data-findrow]')].map(r => r.innerText.replace(/\s+/g, ' ').trim()));
    t('検索を開く', await openFind());
    await Cx.page.waitForTimeout(1500);   // 箱の月を読むのを待つ
    await typeIn('二十 一郎');
    let rw = await rows();
    for (let i = 0; i < 10 && !rw.some(x => x.indexOf('二十 一郎') >= 0); i++) { await Cx.page.waitForTimeout(400); await typeIn('二十 一郎'); rw = await rows(); }
    t('★★箱にある日（20日前）の整備が、全体検索に出る', rw.some(x => x.indexOf('二十 一郎') >= 0), rw.slice(0, 4));
    await typeIn('三十 後男'); rw = await rows();
    t('  ほかの月の箱（30日前）の整備も出る', rw.some(x => x.indexOf('三十 後男') >= 0), rw.slice(0, 4));
    const idxF = await Cx.get('honten-sched-arch-index');
    t('★見ただけでは箱から出さない（索引の3日はそのまま・ふだんの入れ物はきょうだけ）', same(Object.keys(idxF.days).sort(), [dk(D20), dk(D25), dk(D30)].sort()) && same(Object.keys(await Cx.get('honten-sched')), [dk(D0)]), idxF.days);
    // 検索の行を押す → その日へ移って、箱から出る
    await typeIn('二十 一郎');
    await Cx.page.evaluate(() => { const r = [...document.querySelectorAll('[data-findmodal] [data-findrow]')].find(e => e.innerText.indexOf('二十 一郎') >= 0); if (r) r.click(); });
    t('★検索の行を押すと、その日へ移り、箱から出て予定が見える', (await Cx.see('二十 二郎', 8000)) && same((await Cx.get('honten-sched'))[dk(D20)], want20) && !(dk(D20) in (await Cx.get('honten-sched-arch-index')).days));
    t('JSエラーなし', Cx.errs.length === 0, Cx.errs.slice(0, 3));
    await Cx.ctx.close();

    // 代車管理：箱にある予定につながる、返却の済んだ貸出が「予約が無い」と数えられない
    const Dx = await open(seed);
    await Dx.page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.replace(/\s/g, '') === '代車管理' && e.offsetParent !== null); if (b) b.click(); });
    await Dx.page.waitForTimeout(2500);
    const syncTxt = async () => { await Dx.page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => /スケジュールと一致|スケジュールとズレ/.test(e.innerText) && e.offsetParent !== null); if (b) b.click(); }); await Dx.page.waitForTimeout(600); return Dx.page.evaluate(() => document.body.innerText); };
    const tx = await syncTxt();
    t('代車管理：ズレのチェックを開ける', /スケジュールと一致してい|スケジュールとのズレ/.test(tx), tx.slice(0, 80));
    t('★★代車管理：箱にある予定につながる過去の貸出を、「予約が無い過去の分」に数えない', !/返却が済んだ過去の分/.test(tx), (tx.match(/返却が済んだ過去の分[^。]*/) || [''])[0]);
    t('  代車管理を開いただけでは、箱から出さない', !!(await Dx.get('honten-sched-arch-index')).days[dk(D20)]);
    t('JSエラーなし', Dx.errs.length === 0, Dx.errs.slice(0, 3));
    await Dx.ctx.close();
  }

  {
    head('⑦ 本物の予約カードで、日にちを「箱にある日」へ変えて保存する');
    // 移り先は、箱にある3日のうち休業日（第2火曜）でない日。その日の 09:00 には、もう別の予約が入っている（30日前・20日前）
    const isClosedD = d => d.getDay() === 2 && d.getDate() >= 8 && d.getDate() <= 14;
    const T = [D20, D30].find(d => !isClosedD(d)) || D20, tk = dk(T), tName = (T === D20) ? '二十 一郎' : '三十 前男';
    const G = await open(seedBoxed());
    t('きょうの予定が出る', await G.see('本日 花子'));
    await G.page.evaluate(n => { const r = [...document.querySelectorAll('tr')].find(x => x.innerText.includes(n)); if (r) r.click(); }, '本日 花子');
    t('予約カードが開く', await G.see('予約カード', 8000));
    const picked = await G.page.evaluate(() => { const box = document.querySelector('.booking-modal-inner'); if (!box) return false; const card = [...box.querySelectorAll('div')].find(e => e.title === 'クリックで日付変更' && e.style && e.style.borderRadius === '12px'); if (!card) return false; card.click(); return true; });
    await G.page.waitForTimeout(500);
    const back = (now.getFullYear() * 12 + now.getMonth()) - (T.getFullYear() * 12 + T.getMonth());
    for (let i = 0; i < back; i++) { await G.page.evaluate(() => { const b = [...document.querySelectorAll('.booking-modal-inner button')].find(e => e.innerText.trim() === '‹'); if (b) b.click(); }); await G.page.waitForTimeout(150); }
    const dayOk = await G.page.evaluate(d => { const pick = [...document.querySelectorAll('.booking-modal-inner div')].find(e => e.style && e.style.zIndex === '9999'); if (!pick) return false; const c = [...pick.querySelectorAll('div')].find(e => e.innerText.trim() === String(d) && e.style && e.style.cursor === 'pointer' && e.children.length === 0); if (!c) return false; c.click(); return true; }, T.getDate());
    t('カードの日付を、箱にある日（' + tk + '）へ変えた', picked && dayOk, { picked, dayOk, back });
    await G.page.waitForTimeout(500);
    const save = () => G.page.evaluate(() => { const box = document.querySelector('.booking-modal-inner'); if (!box) return false; const b = [...box.querySelectorAll('button')].find(x => /確定|保存/.test(x.innerText)); if (b) { b.click(); return true; } return false; });
    // ★カードで日にちを選ぶと、後ろの画面もその日へ移る＝「見たら戻す」で、移り先の日が箱から出てくる
    await G.page.waitForTimeout(2000);
    const h1 = await G.get('honten-sched');
    t('★★日にちを選んだ時点で、移り先の日が箱の中身のまま出てくる（まだ何も保存していない・きょうの予定もそのまま）', !!h1[dk(D0)] && h1[dk(D0)]['09:00'] && h1[dk(D0)]['09:00'].name === '本日 花子' && same(h1[tk], HOT0[tk]) && !(tk in (await G.get('honten-sched-arch-index')).days), { d0: h1[dk(D0)], t: h1[tk] });
    const n0 = G.dialogs.length;
    t('保存を押す', await save());
    await G.page.waitForTimeout(3500);
    // 出し終わる前に押した時は「もう一度」と出る決まり。その時は、もう一度押す（どちらの道でも、結果は同じになること）
    if (G.dialogs.slice(n0).some(m => m.indexOf('もう一度') >= 0)) { await save(); await G.page.waitForTimeout(3500); }
    t('  入力の不足などで止まっていない', !G.dialogs.slice(n0).some(m => m.indexOf('入力してください') >= 0), G.dialogs.slice(n0));
    const h2 = await G.get('honten-sched'), day = h2[tk] || {};
    const names = Object.keys(day).map(k => day[k] && day[k].name).filter(Boolean).sort();
    t('★★保存される：移り先の日は「前からの予約」＋「移した予約」。前からの予約は1件も消えていない', names.length === Object.keys(HOT0[tk]).length + 1 && names.indexOf('本日 花子') >= 0 && Object.keys(HOT0[tk]).every(k => day[k] && day[k].name === HOT0[tk][k].name), { names, keys: Object.keys(day) });
    t('★移した予約は、空いている続きの枠へ入る（先に入っていた ' + tName + ' の枠を取らない）', !!day['09:00'] && day['09:00'].name === tName && Object.keys(day).some(k => k !== '09:00' && day[k] && day[k].name === '本日 花子'), Object.keys(day));
    t('  きょうの元の枠は空く', !(h2[dk(D0)] && h2[dk(D0)]['09:00'] && h2[dk(D0)]['09:00'].name));
    t('JSエラーなし', G.errs.length === 0, G.errs.slice(0, 3));
    await G.ctx.close();
  }

  {
    head('⑧ 7割で予備の自動／帯は「自動でも減らなかった」時だけ');
    t('★整備の入れ物は、7割でまず自動・帯は7.2割から（ほかの入れ物は今までどおり7割）', src.indexOf('const HUB_BOX_WARN_ARCH=72;') > 0 && src.indexOf("['本店の整備',schedDataH,'honten'],['三田店の整備',schedDataS,'sanda'],") > 0 && src.indexOf('fbSchedArchRun(x.st).then(()=>setTimeout(run,3000))') > 0);
    // 大きい1日ぶん（約27KB）を作る。古い日に30日ぶん＝約 78%／先の日に30日ぶん＝約 78%
    const bigDay = tag => { const o = {}; for (let i = 0; i < 60; i++) o['09:00' + (i ? '__' + i : '')] = row('大量 ' + tag + '-' + i, { content: 'あ'.repeat(120) }); return o; };
    const mk = from => { const o = { [dk(D0)]: { '09:00': row('本日 花子') } }; for (let i = 0; i < 30; i++) o[dk(dAt(from + i))] = bigDay(from + i); return o; };
    const pctOf = v => C.schedArchBytes(v) / C.SCHED_ARCH_MAX * 100;
    // ア）古い日でいっぱい → 自動で箱へ移って、帯は出ない
    const oldBig = mk(-60);
    const H = await open(Object.assign({}, BASE, { [STOR + 'honten-sched']: oldBig }));
    t('（用意）本店の整備が 7.2割より上・ほとんどが古い日', pctOf(oldBig) > 72, pctOf(oldBig).toFixed(1));
    await H.page.waitForTimeout(24000);   // 見はりは開いて15秒後。そのあと自動で移し、3秒後に数え直す
    const hotH = await H.get('honten-sched'), keysH = await H.page.evaluate(() => window.__fakeFb.docs('kv').map(d => d.id));
    t('★★7割を超えていたら、その場で自動で箱へ移す（ふだんの入れ物が小さくなり、月の箱ができる）', pctOf(hotH) < 10 && keysH.some(k => /honten-sched-arch-\d/.test(k)) && same(Object.keys(hotH), [dk(D0)]), { pct: pctOf(hotH).toFixed(1), n: keysH.filter(k => /sched-arch/.test(k)).length });
    t('★自動で減ったので、帯は出ない', !(await H.page.$('[data-boxwarn]')));
    t('JSエラーなし', H.errs.length === 0, H.errs.slice(0, 3));
    await H.ctx.close();
    // イ）先の日でいっぱい（箱へは移せない）→ 帯が出る
    const futBig = mk(3);
    const I = await open(Object.assign({}, BASE, { [STOR + 'honten-sched']: futBig }));
    await I.page.waitForTimeout(24000);
    const hotI = await I.get('honten-sched');
    t('★先の日ばかりで自動では減らせない時は、中身はそのまま', pctOf(hotI) > 72 && Object.keys(hotI).length === 31, pctOf(hotI).toFixed(1));
    t('★★自動でも減らなかったので、帯が出る（本店の整備）', await I.page.evaluate(() => { const b = document.querySelector('[data-boxwarn]'); return !!b && b.innerText.indexOf('本店の整備') >= 0; }));
    t('JSエラーなし', I.errs.length === 0, I.errs.slice(0, 3));
    await I.ctx.close();
  }

  await browser.close(); server.close();
  console.log(NL + (fail ? '❌ FAIL' : '✅ PASS') + '  成功 ' + pass + ' / 失敗 ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

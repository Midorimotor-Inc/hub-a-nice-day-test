// オフライン予定表の控え：「この PC に毎日 自動で保存する」（2026-12-23）の検査。
//   なぜ作ったか：江川さんのPCで作る紙の控えは、ルーターが別で共有PCへ届かなかった（約7週間）。
//   → Hub の画面そのものが、開いている PC のダウンロードフォルダへ毎日1回 控えを保存する。
//   見ること：
//   ・初めは「切」＝何も保存しない／入れた時はその場で1回保存する
//   ・同じ日は2回保存しない／日付が変わったら、押さなくても保存する
//   ・★サーバーに届かない時は保存しない（古い中身を「きょうの控え」にしない）→ 5分後にやり直す
//   ・設定はこの端末だけ（共有のデータには書かない）
//   実行: node offline_auto_test.js
//   ★名前・電話はすべて架空（本物のお客様・社員の名前を入れないこと）
const path = require('path'), fs = require('fs'), http = require('http'), os = require('os');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }

const NL = String.fromCharCode(10);
const DIR = __dirname, PORT = 8612, STOR = 'hub-v8-dev-';
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 300)); } };
const head = s => console.log(NL + '■ ' + s);
const seeText = async (page, s, ms = 12000) => { try { await page.waitForFunction(x => document.body.innerText.includes(x), s, { timeout: ms }); return true; } catch (e) { return false; } };
const clickText = (page, s) => page.evaluate(x => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes(x) && e.offsetParent !== null); if (b) { b.click(); return true; } return false; }, s);
const FAKE_FB = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
const ME = { email: 'tester@example.com', fbuid: 'uid_tester', uid: 'h7', name: '試験太郎', store: 'honten', role: 'admin' };
const signedInInit = ([me, stor]) => {
  window.__hubTestHooks = true;
  localStorage.setItem('__fakeFbUser', JSON.stringify({ email: me.email, uid: me.fbuid }));
  const st = JSON.parse(localStorage.getItem('__fakeFbStore') || '{}');
  st['meta/allowed'] = { [me.email.replace(/\./g, ',')]: { email: me.email, name: me.name, store: me.store, uid: me.uid, role: me.role, active: true, kind: 'staff' } };
  st['devices/dev1'] = { env: stor, e: me.email, n: me.name, names: [me.name], s: me.store, k: 'own', l: '端末', ua: 't', at: 1, last: Date.now() };
  localStorage.setItem('__fakeFbStore', JSON.stringify(st));
  localStorage.setItem(stor + 'auth-devid', 'dev1');
  localStorage.setItem(stor + 'auth-mine', JSON.stringify([{ uid: me.uid, name: me.name, store: me.store, email: me.email }]));
  localStorage.setItem(stor + 'auth-kind', 'own');
};
const now = new Date();
const d = (p) => { const x = new Date(now); x.setDate(x.getDate() + p); return { y: x.getFullYear(), m: x.getMonth(), d: x.getDate() }; };
const dk = (o) => `${o.y}-${o.m + 1}-${o.d}`;
const TD = d(0);
const p2 = x => String(x).padStart(2, '0');
const dayStr = o => o.y + '-' + p2(o.m + 1) + '-' + p2(o.d);
const TODAY = dayStr(TD), YEST = dayStr(d(-1));

(async () => {
  const seed = {
    [STOR + 'insp']: { [dk(TD)]: [
      { name: '架空　一郎', carType: 'ワゴンR', no: '1001', time: '09:00', course: 2, store: 'honten', phone: '000-0000-0001', loaner: '', staff: '', note: '', seq: 1, id: 1 },
      { name: '架空　三子', carType: 'アルト', no: '1003', time: '10:30', course: 3, store: 'sanda', phone: '000-0000-0003', loaner: '', staff: '', note: '', seq: 2, id: 2 },
    ] },
    [STOR + 'honten-sched']: { [dk(TD)]: { '09:00': { name: '架空　二郎', carType: 'N-BOX', no: '1002', phone: '000-0000-0002', work: '6ヶ月点検', content: '', staff: '' } } },
    [STOR + 'sanda-sched']: { [dk(TD)]: { '11:00': { name: '架空　四郎', carType: 'タント', no: '1004', phone: '000-0000-0004', work: '車検整備', content: '', staff: '' } } },
    [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {}, [STOR + 'honten-dayoff']: {}, [STOR + 'sanda-dayoff']: {},
    [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: ME.name, myNumber: 7, store: 'honten' }],
    [STOR + 'sanda-staff-v2']: [],
    [STOR + 'honten-cars']: [{ id: 1, name: 'ハスラー', num: '9001' }],
    [STOR + 'sanda-cars']: [], [STOR + 'rentalcars']: [], [STOR + 'honten-lres']: {}, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {},
    [STOR + 'cf-search-index']: { built: Date.now(), total: 1, chunks: 1, files: ['202610'] },
    [STOR + 'cf-search-chunk-0']: [{ n: '架空　五郎', c: 'プリウス', no: '1005', p: '000-0000-0005', e: '2027/03', f: '202610', a: '' }],
  };
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p.endsWith('.html')) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(fs.readFileSync(path.join(DIR, p), 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return; }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200); res.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
  await ctx.addInitScript(signedInInit, [ME, STOR]);
  // 控え用のフォルダ（v3.178.0）：フォルダを選ぶ窓は検査から押せないので、ブラウザの中の置き場（OPFS）のフォルダを返す。
  //   許可は localStorage の __dirPerm（granted／prompt）で差し替える。たずねた回数は window.__dirAsk。
  await ctx.addInitScript(() => {
    window.__dirAsk = 0;
    try {
      FileSystemHandle.prototype.queryPermission = async function () { return localStorage.getItem('__dirPerm') || 'granted'; };
      FileSystemHandle.prototype.requestPermission = async function () { window.__dirAsk++; const a = localStorage.getItem('__dirAskTo'); if (a) localStorage.setItem('__dirPerm', a); return localStorage.getItem('__dirPerm') || 'granted'; };
    } catch (e) {}
    window.showDirectoryPicker = async () => { const root = await navigator.storage.getDirectory(); return root.getDirectoryHandle('Hub控え', { create: true }); };
  });
  ctx.route('https://www.gstatic.com/firebasejs/**', route => {
    const u = route.request().url();
    const extra = NL + '(function(){ const s=' + JSON.stringify(seed) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();';
    return route.fulfill({ status: 200, contentType: 'application/javascript', body: (u.indexOf('firebase-app-compat') >= 0) ? FAKE_FB + extra : '' });
  });
  ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-offauto-'));
  const dls = [];
  page.on('download', async dl => { const rec = { name: dl.suggestedFilename(), html: '' }; dls.push(rec); try { const f = path.join(outDir, dls.length + '_' + rec.name); await dl.saveAs(f); rec.html = fs.readFileSync(f, 'utf8'); } catch (e) { rec.err = String(e); } });
  const waitDl = async (n, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (dls.length >= n && dls.slice(0, n).every(x => x.html || x.err)) return true; await page.waitForTimeout(200); } return false; };
  const cfg = () => page.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}'), STOR + 'offauto');
  const setCfg = patch => page.evaluate(([k, p]) => { const c = JSON.parse(localStorage.getItem(k) || '{}'); localStorage.setItem(k, JSON.stringify(Object.assign(c, p))); }, [STOR + 'offauto', patch]);
  const openDash = async () => {
    await page.goto('http://localhost:' + PORT + '/index_dev.html?dash=1', { waitUntil: 'domcontentloaded' });
    await seeText(page, ME.name, 25000); await clickText(page, ME.name); await clickText(page, 'でログイン');
    await seeText(page, 'スケジュール', 25000); await clickText(page, 'このまま使う');
    await page.waitForFunction(() => !!document.querySelector('[data-dashtool="offline"]'), null, { timeout: 20000 }).catch(() => {});
  };
  const openDlg = async () => { await page.evaluate(() => document.querySelector('[data-dashtool="offline"]').click()); await page.waitForFunction(() => !!document.querySelector('[data-offauto-box]'), null, { timeout: 8000 }).catch(() => {}); };
  const stat = () => page.evaluate(() => { const e = document.querySelector('[data-offauto-stat]'); return e ? { tone: e.getAttribute('data-offauto-stat'), text: e.innerText } : null; });
  const onBtn = () => page.evaluate(() => { const e = document.querySelector('[data-offauto][data-on="1"]'); return e ? e.getAttribute('data-offauto') : ''; });

  head('① 初めは「切」＝何も保存しない');
  await openDash();
  await page.waitForTimeout(4500);
  t('開いただけでは何も保存されない', dls.length === 0, dls.map(x => x.name));
  t('設定はまだ無い', Object.keys(await cfg()).length === 0, await cfg());
  await openDlg();
  t('窓に「この PC に毎日 自動で保存する」がある', await seeText(page, 'この PC に毎日 自動で保存する', 5000));
  t('「切」が選ばれている', (await onBtn()) === 'off', await onBtn());
  t('状態は「切」', ((await stat()) || {}).tone === 'off', await stat());
  const nowTxt = () => page.evaluate(() => { const e = document.querySelector('[data-offauto-now]'); return e ? e.getAttribute('data-offauto-now') + '|' + e.innerText : ''; });
  t('★「いまの設定：切」と字で出る', /^off\|/.test(await nowTxt()) && (await nowTxt()).indexOf('切') >= 0, await nowTxt());
  t('★「切」のボタンは緑にしない（灰色）・選んでいる方に ✓', await page.evaluate(() => { const b = document.querySelector('[data-offauto="off"]'); const c = getComputedStyle(b); return c.backgroundColor === 'rgb(100, 116, 139)' && c.borderTopColor === 'rgb(100, 116, 139)' && b.innerText.indexOf('✓') === 0 && document.querySelector('[data-offauto="both"]').innerText.indexOf('✓') < 0; }));
  t('この PC だけの設定だと書いてある', (await page.evaluate(() => document.body.innerText)).indexOf('この PC だけ') >= 0);
  t('窓の中に選ぶ箱（セレクト）を使っていない', await page.evaluate(() => !document.querySelector('[data-offline-dlg] select')));

  head('② 入れた時は、その場で1回保存する');
  await page.evaluate(() => document.querySelector('[data-offauto="honten"]').click());
  t('本店の控えが保存される', await waitDl(1), dls.map(x => x.name));
  t('ファイル名に店と日付が入る', /^予定表_本店_\d+-\d+-\d+\.html$/.test((dls[0] || {}).name || ''), (dls[0] || {}).name);
  t('中身に車検・整備・顧客が入っている', ['架空　一郎', '架空　二郎', '架空　五郎'].every(x => ((dls[0] || {}).html || '').indexOf(x) > 0));
  t('本店の控えに三田店の整備は入らない', ((dls[0] || {}).html || '').indexOf('架空　四郎') < 0);
  await page.waitForFunction(() => { const e = document.querySelector('[data-offauto-stat]'); return e && e.getAttribute('data-offauto-stat') === 'ok'; }, null, { timeout: 8000 }).catch(() => {});
  let c = await cfg();
  t('設定が入る（入・本店・きょう）', c.on === true && c.which === 'honten' && c.day === TODAY, c);
  t('「本店の分」が選ばれている', (await onBtn()) === 'honten', await onBtn());
  t('★「いまの設定：入（本店の分…）」と字で出る', /^on\|/.test(await nowTxt()) && (await nowTxt()).indexOf('入（本店の分') >= 0, await nowTxt());
  t('★入れた後は「切」のボタンは白に戻り、✓ は本店の分に付く', await page.evaluate(() => { const b = document.querySelector('[data-offauto="off"]'); return getComputedStyle(b).backgroundColor === 'rgb(255, 255, 255)' && b.innerText.indexOf('✓') < 0 && document.querySelector('[data-offauto="honten"]').innerText.indexOf('✓') === 0; }));
  let s = await stat();
  t('状態に「最後に保存」と店が出る', !!s && s.tone === 'ok' && s.text.indexOf('最後に保存') >= 0 && s.text.indexOf('本店') >= 0, s);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });   // SHOT=<保存先.png> で設定の窓を撮れる

  head('③ 同じ日は2回保存しない');
  await openDash();
  await page.waitForTimeout(5500);
  t('開き直しても、きょうはもう保存しない', dls.length === 1, dls.map(x => x.name));
  t('ダッシュボードのタイルに「自動で保存：入」と出る', await page.evaluate(() => (document.querySelector('[data-dashtool="offline"]') || {}).innerText.indexOf('自動で保存：入') >= 0));
  t('手を入れる前の番ではない（notdue）', (await page.evaluate(() => window.__hubOffAuto.run(false))) === 'notdue');

  head('④ 日付が変わったら、押さなくても保存する');
  await setCfg({ day: YEST });
  await openDash();
  t('★何も押さずに保存される', await waitDl(2, 25000), dls.map(x => x.name));
  t('中身にきょうの予定が入っている', ((dls[1] || {}).html || '').indexOf('架空　一郎') > 0);
  await page.waitForTimeout(600);
  c = await cfg();
  t('きょうの日付で済みになる', c.day === TODAY && !c.err, c);
  await page.waitForTimeout(3000);
  t('1回だけ（続けて2つ目は出ない）', dls.length === 2, dls.map(x => x.name));

  head('⑤ ★サーバーに届かない時は保存しない → あとでやり直す');
  await setCfg({ day: YEST });
  await page.evaluate(() => { window.__fakeFbFailGet = [{ re: 'cf-search-index' }]; });
  const r1 = await page.evaluate(() => window.__hubOffAuto.run(false));
  await page.waitForTimeout(800);
  t('結果は「失敗」', r1 === 'fail', r1);
  t('★保存されていない', dls.length === 2, dls.map(x => x.name));
  c = await cfg();
  t('★きょうの分は「済み」にならない', c.day === YEST, c.day);
  t('理由が残る（サーバーに届きません）', String(c.err || '').indexOf('サーバーに届きません') >= 0, c.err);
  t('次は約5分後', c.nextTry > Date.now() + 4 * 60000 && c.nextTry < Date.now() + 6 * 60000, c.nextTry - Date.now());
  t('その時刻までは試さない（サーバーを読み続けない）', (await page.evaluate(() => window.__hubOffAuto.run(false))) === 'notdue');
  await openDlg();
  s = await stat();
  t('画面に「保存できていません」と最後に保存できた時刻が出る', !!s && s.tone === 'warn' && s.text.indexOf('保存できていません') >= 0 && s.text.indexOf('最後に保存できたのは') >= 0, s);
  await page.evaluate(() => { window.__fakeFbFailGet = null; });
  await setCfg({ nextTry: 0 });
  const r2 = await page.evaluate(() => window.__hubOffAuto.run(false));
  t('届くようになれば保存される', r2 === 'saved' && await waitDl(3), [r2, dls.map(x => x.name)]);
  c = await cfg();
  t('済みになり、理由は消える', c.day === TODAY && !c.err && !c.failN, c);

  head('⑥ ネットにつながっていない時は試さない');
  await setCfg({ day: YEST });
  await ctx.setOffline(true);
  const r3 = await page.evaluate(() => window.__hubOffAuto.run(false));
  await ctx.setOffline(false);
  t('つながっていない時は何もしない', r3 === 'offline' && dls.length === 3, [r3, dls.length]);
  t('済みにもならない', (await cfg()).day === YEST);

  head('⑦ 両店・切');
  await openDlg();
  await page.evaluate(() => document.querySelector('[data-offauto="both"]').click());
  t('両店を選ぶと2つ保存される', await waitDl(5), dls.map(x => x.name));
  const names = dls.slice(3, 5).map(x => x.name).join(' ');
  t('本店と三田店のファイル', /予定表_本店_/.test(names) && /予定表_三田店_/.test(names), names);
  const san = dls.slice(3, 5).find(x => /三田店/.test(x.name)) || {};
  t('三田店の控えに三田店の整備が入っている', (san.html || '').indexOf('架空　四郎') > 0);
  await page.waitForFunction(() => { const e = document.querySelector('[data-offauto-stat]'); return e && /本店・三田店/.test(e.innerText); }, null, { timeout: 8000 }).catch(() => {});
  t('★両店を入れると「いまの設定：入（両店の分…）」・✓ は両店の分', (await onBtn()) === 'both' && (await nowTxt()).indexOf('入（両店の分') >= 0, [await onBtn(), await nowTxt()]);
  t('状態に両店が出る', (((await stat()) || {}).text || '').indexOf('本店・三田店') >= 0, await stat());
  await page.evaluate(() => document.querySelector('[data-offauto="off"]').click());
  await page.waitForTimeout(300);
  c = await cfg();
  t('「切」にできる', c.on === false && (await onBtn()) === 'off', c);
  t('切にすると「いまの設定：切」に戻る', /^off\|/.test(await nowTxt()), await nowTxt());
  // ブラウザが設定を覚えられない PC：入に見せない
  await page.evaluate(k => { const o = Storage.prototype.setItem; window.__lsOrig = o; Storage.prototype.setItem = function (key, v) { if (key === k) throw new Error('quota'); return o.call(this, key, v); }; }, STOR + 'offauto');
  const nDl = dls.length;
  await page.evaluate(() => document.querySelector('[data-offauto="honten"]').click());
  await page.waitForTimeout(1200);
  t('★設定を覚えられない PC では「入」に見せない・保存もしない', (await onBtn()) === 'off' && /^off\|/.test(await nowTxt()) && dls.length === nDl && await page.evaluate(() => !!document.querySelector('[data-offauto-keepng]')), [await onBtn(), await nowTxt(), dls.length - nDl]);
  await page.evaluate(() => { Storage.prototype.setItem = window.__lsOrig; });
  await setCfg({ day: YEST });
  t('切の時は保存しない', (await page.evaluate(() => window.__hubOffAuto.run(false))) === 'off' && dls.length === 5, dls.length);

  head('⑨ 控え用のフォルダを決める（v3.178.0）');
  // フォルダを選ぶ窓は検査から押せないので、ブラウザの中の置き場（OPFS）のフォルダを「選んだ」ことにする（最初の addInitScript）
  const dirFiles = () => page.evaluate(async () => {
    const root = await navigator.storage.getDirectory(); let dd; try { dd = await root.getDirectoryHandle('Hub控え'); } catch (e) { return null; }
    const out = {}; const it = dd.entries();
    for (;;) { const r = await it.next(); if (r.done) break; if (r.value[1].kind === 'file') { const f = await r.value[1].getFile(); out[r.value[0]] = await f.text(); } }
    return out;
  });
  const putOld = names => page.evaluate(async ns => {
    const root = await navigator.storage.getDirectory(); const dd = await root.getDirectoryHandle('Hub控え', { create: true });
    for (const n of ns) { const fh = await dd.getFileHandle(n, { create: true }); const w = await fh.createWritable(); await w.write('old'); await w.close(); }
  }, names);
  const dirBox = () => page.evaluate(() => { const e = document.querySelector('[data-offdir-box]'); return e ? e.getAttribute('data-offdir-box') + '|' + (document.querySelector('[data-offdir-now]') || {}).innerText : ''; });
  const OLD10 = '予定表_本店_' + dk(d(-10)) + '.html', OLD8 = '予定表_三田店_' + dk(d(-8)) + '.html', OLD3 = '予定表_本店_' + dk(d(-3)) + '.html';
  const F_H = '予定表_本店_' + dk(TD) + '.html', F_S = '予定表_三田店_' + dk(TD) + '.html';
  await putOld([OLD10, OLD8, OLD3, 'メモ.txt', '予定表_本店_メモ.html']);
  await openDlg();
  t('窓に「保存する場所」があり、初めはダウンロードフォルダ', /^dl\|/.test(await dirBox()) && (await dirBox()).indexOf('ダウンロードフォルダ') >= 0, await dirBox());
  await page.evaluate(() => document.querySelector('[data-offdir-pick]').click());
  await page.waitForFunction(() => { const e = document.querySelector('[data-offdir-box]'); return e && e.getAttribute('data-offdir-box') === 'dir'; }, null, { timeout: 8000 }).catch(() => {});
  t('★フォルダを決めると「Hub控え」フォルダと出る', /^dir\|/.test(await dirBox()) && (await dirBox()).indexOf('Hub控え') >= 0, await dirBox());
  c = await cfg();
  t('設定に入る（この端末だけ）', c.dir === true && c.dirName === 'Hub控え' && !c.dirNg, c);
  t('「切」のままなら、決めただけでは保存しない', dls.length === 5 && !((await dirFiles()) || {})[F_H], dls.length);
  await page.evaluate(() => document.querySelector('[data-offauto="both"]').click());
  await page.waitForFunction(() => { const e = document.querySelector('[data-offauto-stat]'); return e && e.getAttribute('data-offauto-stat') === 'ok' && /Hub控え/.test(e.innerText); }, null, { timeout: 15000 }).catch(() => {});
  let df = (await dirFiles()) || {};
  t('★入れると、控えはフォルダの中にできる（本店・三田店）', !!df[F_H] && !!df[F_S], Object.keys(df));
  t('★ダウンロードフォルダには出ない', dls.length === 5, dls.map(x => x.name));
  t('フォルダの控えに中身が入っている', (df[F_H] || '').indexOf('架空　一郎') > 0 && (df[F_S] || '').indexOf('架空　四郎') > 0);
  t('★7日より前の控えは消える・新しい控えは残る', !(OLD10 in df) && !(OLD8 in df) && (OLD3 in df), Object.keys(df));
  t('★Hub が作った名前でないファイルには触らない', df['メモ.txt'] === 'old' && df['予定表_本店_メモ.html'] === 'old', Object.keys(df));
  c = await cfg();
  t('状態にフォルダの名前が出る', c.where === 'dir' && (((await stat()) || {}).text || '').indexOf('📁 Hub控え') >= 0, [c.where, await stat()]);
  // 許可が切れた時（次の日）：控えは欠かさずダウンロードへ出して、知らせる
  await page.evaluate(() => localStorage.setItem('__dirPerm', 'prompt'));
  await setCfg({ day: YEST });
  const r9 = await page.evaluate(() => window.__hubOffAuto.run(false));
  t('★許可が切れていても控えは欠かさない（ダウンロードへ出す）', r9 === 'saved' && await waitDl(7), [r9, dls.map(x => x.name)]);
  t('押していない時は、ブラウザに許可をたずねない', (await page.evaluate(() => window.__dirAsk)) === 0);
  c = await cfg();
  t('理由が残る', c.where === 'dl' && String(c.dirNg || '').indexOf('許可') >= 0, c);
  s = await stat();
  t('窓の状態に「入れられなかった」と出る', !!s && s.tone === 'warn' && s.text.indexOf('入れられなかった') >= 0, s);
  await openDash();
  await page.waitForFunction(() => !!document.querySelector('[data-offdir-ask]'), null, { timeout: 8000 }).catch(() => {});
  t('★画面の左下に知らせが出る', await page.evaluate(() => { const e = document.querySelector('[data-offdir-ask]'); return !!e && e.innerText.indexOf('Hub控え') >= 0 && e.innerText.indexOf('ダウンロードフォルダ') >= 0; }));
  if (process.env.SHOT3) await page.screenshot({ path: process.env.SHOT3 });
  await page.evaluate(([a, b]) => navigator.storage.getDirectory().then(r => r.getDirectoryHandle('Hub控え')).then(dd => Promise.all([dd.removeEntry(a), dd.removeEntry(b)])), [F_H, F_S]);
  await page.evaluate(() => { localStorage.setItem('__dirAskTo', 'granted'); document.querySelector('[data-offdir-askgo]').click(); });
  await page.waitForFunction(() => !document.querySelector('[data-offdir-ask]'), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1500);
  df = (await dirFiles()) || {};
  t('★「許可して、フォルダへ保存する」で許可をたずね、フォルダへ入れ直す', (await page.evaluate(() => window.__dirAsk)) >= 1 && !!df[F_H] && !!df[F_S] && dls.length === 7, [Object.keys(df), dls.length]);
  c = await cfg();
  t('知らせは消え、理由も消える', !c.dirNg && c.where === 'dir' && await page.evaluate(() => !document.querySelector('[data-offdir-ask]')), c);
  // 手で押す控えも、決めたフォルダへ
  await openDlg();
  if (process.env.SHOT2) await page.screenshot({ path: process.env.SHOT2 });
  await page.evaluate(([a]) => navigator.storage.getDirectory().then(r => r.getDirectoryHandle('Hub控え')).then(dd => dd.removeEntry(a)), [F_H]);
  await clickText(page, '🏠 本店の分');
  await seeText(page, '保存しました', 10000);
  df = (await dirFiles()) || {};
  t('手で押す控えも、決めたフォルダへ入る', !!df[F_H] && dls.length === 7 && (await page.evaluate(() => document.querySelector('[data-offline-dlg]').innerText)).indexOf('📁「Hub控え」へ') >= 0, [Object.keys(df), dls.length]);
  // フォルダへ書けないブラウザでは、欄そのものを出さない
  await page.evaluate(() => { window.__sdp = window.showDirectoryPicker; window.showDirectoryPicker = undefined; document.querySelector('[data-offauto="both"]').click(); });
  await page.waitForTimeout(1500);
  t('フォルダへ書けないブラウザでは「保存する場所」を出さない・ダウンロードへ出す', await page.evaluate(() => !document.querySelector('[data-offdir-box]')) && await waitDl(9), dls.length);
  await page.evaluate(() => { window.showDirectoryPicker = window.__sdp; document.querySelector('[data-offauto="both"]').click(); });
  await page.waitForFunction(() => { const e = document.querySelector('[data-offauto-stat]'); return e && /Hub控え/.test(e.innerText); }, null, { timeout: 15000 }).catch(() => {});
  // ダウンロードフォルダに戻す
  await page.evaluate(() => document.querySelector('[data-offdir-clear]').click());
  await page.waitForFunction(() => { const e = document.querySelector('[data-offdir-box]'); return e && e.getAttribute('data-offdir-box') === 'dl'; }, null, { timeout: 8000 }).catch(() => {});
  c = await cfg();
  t('「ダウンロードフォルダに戻す」で元の形に戻る', c.dir === false && /^dl\|/.test(await dirBox()), [c.dir, await dirBox()]);
  await setCfg({ day: YEST });
  const r10 = await page.evaluate(() => window.__hubOffAuto.run(false));
  t('戻した後はダウンロードへ出る', r10 === 'saved' && await waitDl(11), [r10, dls.length]);
  t('戻してもフォルダの中のファイルは消さない', !!((await dirFiles()) || {})[OLD3]);
  const dpure = await page.evaluate(() => {
    const H = window.__hubOffAuto, base = new Date(2027, 0, 10, 9, 0).getTime();   // 2027-1-10
    return {
      db: H.dirDb, keep: H.dirKeep,
      old: H.dirOld(['予定表_本店_2027-1-10.html', '予定表_本店_2027-1-4.html', '予定表_三田店_2027-1-3.html', '予定表_本店_2026-12-31.html', 'Hub控え-2026-12-01.html', '予定表_本店_2027-1-3.html.bak', '予定表_ほか_2020-1-1.html', '写真.jpg'], base, 7),
      one: H.dirOld(['予定表_本店_2027-1-10.html', '予定表_本店_2027-1-9.html'], base, 1),
      shared: Object.keys(JSON.parse(localStorage.getItem('__fakeFbStore') || '{}')).filter(k => /offdir|offauto/.test(k)),
    };
  });
  t('★消すのは 7日より前の「予定表_店_日付.html」だけ（年をまたいでも）', JSON.stringify(dpure.old) === JSON.stringify(['予定表_三田店_2027-1-3.html', '予定表_本店_2026-12-31.html']), dpure.old);
  t('きょうの分は消さない', JSON.stringify(dpure.one) === JSON.stringify(['予定表_本店_2027-1-9.html']), dpure.one);
  t('★フォルダの記憶はこの端末だけ（テスト版の名前つき）・残すのは7日', dpure.db === STOR + 'offdir' && dpure.keep === 7, [dpure.db, dpure.keep]);
  t('★共有のデータには何も書いていない（フォルダの分も）', dpure.shared.length === 0, dpure.shared);
  await page.evaluate(() => document.querySelector('[data-offauto="off"]').click());
  await page.waitForTimeout(300);

  head('⑧ 決まり（純関数）と置き場');
  const pure = await page.evaluate(([today, yest]) => {
    const H = window.__hubOffAuto, now = Date.now();
    return {
      key: H.key,
      dueOff: H.due({ on: false, which: 'honten', day: yest }, now),
      dueYes: H.due({ on: true, which: 'honten', day: yest }, now),
      dueToday: H.due({ on: true, which: 'honten', day: today }, now),
      dueBadWhich: H.due({ on: true, which: 'x', day: yest }, now),
      dueWait: H.due({ on: true, which: 'both', day: yest, nextTry: now + 60000 }, now),
      dueBusy: H.due({ on: true, which: 'both', day: yest, busy: now - 10000 }, now),
      dueBusyOld: H.due({ on: true, which: 'both', day: yest, busy: now - 10 * 60000 }, now),
      back: [1, 2, 3, 4, 5, 9].map(H.backoff),
      statNever: H.stat({ on: true, which: 'honten' }, now).tone,
      statOld: H.stat({ on: true, which: 'honten', day: yest, at: now - 86400000, stores: ['本店'] }, now),
      loaded: H.allLoaded(),
      shared: Object.keys(JSON.parse(localStorage.getItem('__fakeFbStore') || '{}')).filter(k => /offauto/.test(k)),
    };
  }, [TODAY, YEST]);
  t('切なら番ではない', pure.dueOff === false);
  t('きのうのままなら番', pure.dueYes === true);
  t('きょう済みなら番ではない', pure.dueToday === false);
  t('店が決まっていなければ番ではない', pure.dueBadWhich === false);
  t('やり直しの時刻の前は番ではない', pure.dueWait === false);
  t('ほかのタブが保存している最中は番ではない（3分たてば番）', pure.dueBusy === false && pure.dueBusyOld === true, [pure.dueBusy, pure.dueBusyOld]);
  t('やり直しは 5→10→20→40→60 分（60分が上限）', JSON.stringify(pure.back) === '[5,10,20,40,60,60]', pure.back);
  t('まだ1回も保存していない時は気づける色', pure.statNever === 'warn', pure.statNever);
  t('きのうの控えのままなら「きょうの分はまだ」と出る', pure.statOld.tone === 'warn' && pure.statOld.text.indexOf('きょうの分はまだ') >= 0, pure.statOld);
  t('読み込みが済んだかを見られる', pure.loaded === true);
  t('★設定の置き場はこの端末だけ（テスト版の名前つき）', pure.key === STOR + 'offauto', pure.key);
  t('★共有のデータには何も書いていない', pure.shared.length === 0, pure.shared);
  const src = fs.readFileSync(path.join(DIR, 'index_dev.html'), 'utf8');
  t('ふだんは開いて25秒後に最初の1回・5分おきに日付を見る', src.indexOf('const OFFAUTO_FIRST_MS = 25000;') > 0 && src.indexOf('const OFFAUTO_TICK_MS = 5 * 60000;') > 0);
  t('予定が1件も無い時は保存しない', src.indexOf('if(!rows)return fail("予定が1件も読めていません");') > 0);

  t('画面のエラーは出ていない', errs.length === 0, errs.slice(0, 3));
  await browser.close(); server.close();
  try { fs.rmSync(outDir, { recursive: true, force: true }); } catch (e) {}
  console.log(NL + '━━━━━━━━━━━━━━━━━━━━');
  console.log('  PASS ' + pass + ' / FAIL ' + fail);
  process.exit(fail ? 1 : 0);
})();

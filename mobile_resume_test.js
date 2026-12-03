// スマホ：しばらく後に開き直すと、予定の画面が空のまま戻らない件の検査（2026-12-03 ユーザー報告）
//   「スワイプで閉じずに開いたままにして、数十分後にもう一度開くと、真っ白のカレンダーと
//    真っ白の予定の画面になることが結構多い。一旦閉じて開き直すと出る。私に限らず他の人も」
//
//   iPhone は、裏に回したアプリの画面を、メモリが足りなくなると捨てる。次に表へ出した時に
//   その場で読み込み直す。その時は電波がまだ寝ていることがあり、最初の読み取りと購読がこける。
//   ① 最初の読み取りが「オフライン」で落ち、購読もエラーで終わる → 回線が戻っても、ひとりでに出てくるか
//   ② 購読が何も届けないまま止まる（回線が止まったまま）→ 出てくるか
//   ③ 空の間は「読み込んでいます」と出る（何も出さずに白いままにしない）
//   ④ ふつうに開いた時は今までどおり（帯も出ない・やり直しもしない）
//   ⑤ 裏から表へ戻った時（visibilitychange）に、まだ空ならその場でやり直す
//   実行: node mobile_resume_test.js     （HTML_SP=<ファイル> で対象を差し替えられる）
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }

const DIR = __dirname, PORT = 8563, STOR = 'hub-v8-dev-';
const HTML_SP = process.env.HTML_SP || path.join(DIR, 'mobile.html');
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); } };
const FAKE_FB = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
const ME = { email: 'egawa@midori-m.com', fbuid: 'uid_egawa', uid: 'h7', name: '江川京志', store: 'honten', role: 'admin' };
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
const now = new Date();
const DK = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
const seed = {
  [STOR + 'insp']: { [DK]: [
    { name: '原村', carType: 'シエンタ', no: '3310', course: 2, store: 'honten', seq: 1, time: '09:00', bookingStatus: 'confirmed', note: '' },
    { name: '川上', carType: 'ジムニー', no: '1609', course: 2, store: 'honten', seq: 2, time: '10:00', bookingStatus: 'confirmed', note: '' },
  ] },
  [STOR + 'honten-sched']: { [DK]: { '10:00': { id: 11, name: '相原', carType: 'ワゴンR', work: 'オイル', content: '', shimi: '', store: 'honten' } } },
  [STOR + 'sanda-sched']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, badge: 'bodywork', store: 'honten' }],
  [STOR + 'sanda-staff-v2']: [{ uid: 's10', name: '藤原昭人', myNumber: 10, badge: 'inspector', store: 'sanda' }],
};

// スケジュールのタブに、きょうの予約（車検2件＋整備1件）のお名前が何件出ているか
const inspToday = page => page.evaluate(() => ['原村', '川上', '相原'].filter(n => document.body.innerText.includes(n)).length);
const goSched = page => page.evaluate(() => {
  const d = [...document.querySelectorAll('div')].filter(e => e.innerText.trim() === 'スケジュール' && e.offsetParent !== null);
  const tgt = d.length ? d[d.length - 1].parentElement : null; if (tgt) { tgt.click(); return true; } return false; });
const bodyHas = (page, s) => page.evaluate(x => document.body.innerText.includes(x), s);
const loadBand = page => page.evaluate(() => { const e = document.querySelector('[data-loadwait]'); return e ? e.getAttribute('data-loadwait') : ''; });

(async () => {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p === 'mobile.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(fs.readFileSync(HTML_SP, 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return; }
    fs.readFile(path.join(DIR, p), (e, d) => { if (e) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200); res.end(d); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });

  // 1回ぶんの開き方。before＝ページの最初に入れる仕掛け（回線が寝ている様子）
  const open = async (before) => {
    const ctx = await browser.newContext({ viewport: { width: 400, height: 850 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript(signedInInit, [ME, STOR]);
    await ctx.addInitScript(() => { window.__hubTestHooks = true; });
    if (before) await ctx.addInitScript(before);
    await ctx.route('https://www.gstatic.com/firebasejs/**', route => {
      const u = route.request().url();
      const body = (u.indexOf('firebase-app-compat') >= 0) ? FAKE_FB + '\n(function(){ const s=' + JSON.stringify(seed) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();' : '';
      return route.fulfill({ status: 200, contentType: 'application/javascript', body });
    });
    await ctx.route('**/vendor/firebase-*.js', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
    await ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(String(e)));
    page.on('dialog', d => d.accept().catch(() => {}));
    await page.goto('http://localhost:' + PORT + '/mobile.html', { waitUntil: 'domcontentloaded' });
    try { await page.waitForFunction(() => document.body.innerText.includes('カレンダー'), null, { timeout: 30000 }); } catch (e) {}
    await goSched(page);
    return { ctx, page, errs };
  };
  const waitInsp = async (page, n, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await inspToday(page) >= n) return true; await page.waitForTimeout(500); } return false; };

  console.log('④ ふつうに開いた時');
  {
    const { ctx, page, errs } = await open(null);
    t('きょうの予約 3件が出る', await waitInsp(page, 3, 15000), await inspToday(page));
    await page.waitForTimeout(1500);
    t('「読み込んでいます」の帯は出ていない', (await loadBand(page)) === '', await loadBand(page));
    await page.waitForTimeout(9000);   // 最初のやり直し（8秒）の時刻を過ぎても
    const diag = await page.evaluate(s => JSON.parse(localStorage.getItem(s + 'load-diag') || '[]'), STOR);
    t('ふつうに開いた時は、やり直し（読み直し）を1回もしない', !diag.some(x => x.ev === 'revive'), diag);
    t('JSエラーなし', errs.length === 0, errs);
    await ctx.close();
  }

  console.log('① 最初の読み取りがオフラインで落ち、購読もエラーで終わる（電波が寝ている間に読み込み直した）');
  {
    const { ctx, page, errs } = await open(() => {
      window.__fakeFbFailGet = [{ re: '^hub-v8-dev-' }];                       // 読み取りは、止めるまで全部オフライン
      window.__fakeFbSnapFail = [{ re: '^hub-v8-dev-', mode: 'error', times: 100000 }];   // 最初の購読は全部エラーで終わる
      setTimeout(() => { window.__fakeFbFailGet = []; }, 6000);                // 6秒後に電波が戻る
    });
    await page.waitForTimeout(3000);
    t('空の間は「読み込んでいます」の帯が出る', (await loadBand(page)) !== '', await loadBand(page));
    t('回線が戻ったら、閉じなくても きょうの予約 3件が出る（45秒以内）', await waitInsp(page, 3, 45000), await inspToday(page));
    await page.waitForTimeout(1000);
    t('出たあとは帯が消える', (await loadBand(page)) === '', await loadBand(page));
    await page.waitForTimeout(1500);
    const rec = await page.evaluate(s => window.__fakeFb.get(s + 'diag-mobile'), STOR);
    t('直った時に diag-mobile へ1行残る（やり直した回数・かかった時間）', Array.isArray(rec) && rec.length === 1 && rec[0].tries >= 1 && rec[0].ms > 0, rec);
    const ld = await page.evaluate(s => JSON.parse(localStorage.getItem(s + 'load-diag') || '[]').map(x => x.ev), STOR);
    t('端末にも記録が残る（revive → recovered）', ld.indexOf('revive') >= 0 && ld.indexOf('recovered') >= 0, ld);
    t('JSエラーなし', errs.length === 0, errs);
    await ctx.close();
  }

  console.log('② 購読が何も届けないまま止まる');
  {
    const { ctx, page, errs } = await open(() => {
      window.__fakeFbFailGet = [{ re: '^hub-v8-dev-' }];
      window.__fakeFbSnapFail = [{ re: '^hub-v8-dev-', mode: 'silent', times: 100000 }];
      setTimeout(() => { window.__fakeFbFailGet = []; }, 6000);
    });
    t('回線が戻ったら、閉じなくても きょうの予約 3件が出る（45秒以内）', await waitInsp(page, 3, 45000), await inspToday(page));
    t('JSエラーなし', errs.length === 0, errs);
    await ctx.close();
  }

  console.log('③ どうしても読めない時は、読み込み直すボタンが出る');
  {
    const { ctx, page } = await open(() => {
      window.__fakeFbFailGet = [{ re: '^hub-v8-dev-' }];
      window.__fakeFbSnapFail = [{ re: '^hub-v8-dev-', mode: 'error' }];
    });
    let shown = false; const end = Date.now() + 40000;
    while (Date.now() < end) { if ((await loadBand(page)) === 'stuck') { shown = true; break; } await page.waitForTimeout(500); }
    t('しばらくしても読めなければ「読み込めていません」に変わる', shown, await loadBand(page));
    t('「画面を読み込み直す」ボタンがある', await page.evaluate(() => !!document.querySelector('[data-loadreload]')));
    await ctx.close();
  }

  console.log('⑤ 裏から表へ戻った時、まだ空ならその場でやり直す');
  {
    const { ctx, page } = await open(() => {
      window.__fakeFbFailGet = [{ re: '^hub-v8-dev-' }];
      window.__fakeFbSnapFail = [{ re: '^hub-v8-dev-', mode: 'error', times: 100000 }];
      // 表にいる間は電波が戻らない（自動のやり直しは間隔が空いていく）
    });
    await page.waitForTimeout(20000);
    const before = await inspToday(page);
    t('（前提）まだ空のまま', before === 0, before);
    // 裏に回して、電波が戻ってから表へ
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange'));
      window.__fakeFbFailGet = [];
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange'));
    });
    t('表へ戻ってすぐ（5秒以内）に出る', await waitInsp(page, 3, 5000), await inspToday(page));
    await ctx.close();
  }

  await browser.close(); server.close();
  console.log('\n' + (fail ? '✖ ' : '✔ ') + 'mobile_resume_test: ' + pass + ' 件 OK / ' + fail + ' 件 NG');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

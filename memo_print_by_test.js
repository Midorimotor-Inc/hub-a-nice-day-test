// 印刷（🖨 印刷）の「備考・メモ」に担当者を出す（v3.160.3・2026-12-15 現場の声）
//   「備考・メモ欄のところをプリントアウトすると担当者が載ってない…プリントアウトしたときに担当者が誰なのかわかるように」
//   ここで見ること：
//     ① 担当者のある備考には「担当：◯◯」が出る（画面の「👤 ◯◯」と同じ人）
//     ② 共有PCの長い形（氏名（共PC 端末名））は、1日表示と同じ短い形で出る
//     ③ 担当者の無い備考には何も足さない（「担当：」だけを出さない）
//     ④ 前の日から繰り越した備考にも、書いた人が出る
//     ⑤ 保存されている備考（by）は1文字も変わらない
//   ★window.open をにせ物にして、印刷に出す HTML をそのまま受け取る（印刷ダイアログは出さない）。
//   実行: node memo_print_by_test.js     見た目も撮る: SHOT=<保存先.png> node memo_print_by_test.js
//   対象の差し替え: HTML=<ファイル> node memo_print_by_test.js
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }

const DIR = __dirname, PORT = 8606, STOR = 'hub-v8-dev-';
const HTML = process.env.HTML || path.join(DIR, 'index_dev.html');
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); } };
const head = s => console.log(String.fromCharCode(10) + '■ ' + s);
const seeText = async (page, s, ms = 12000) => { try { await page.waitForFunction(x => document.body.innerText.includes(x), s, { timeout: ms }); return true; } catch (e) { return false; } };
const clickText = (page, s) => page.evaluate(x => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes(x) && e.offsetParent !== null); if (b) { b.click(); return true; } return false; }, s);
const FAKE_FB = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
const ME = { email: 'kensa@example.com', fbuid: 'uid_kensa', uid: 'k1', name: '検査　太郎', store: 'honten', role: 'admin' };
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
const now = new Date();
const dkOf = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
const DK = dkOf(now);
const yd = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1), DKY = dkOf(yd);
const KYO = '山本　次郎（共PC 本店PC（受付））';   // 共有PCで書いた時の形

const seed = {
  [STOR + 'insp']: {}, [STOR + 'honten-sched']: {}, [STOR + 'sanda-sched']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'k1', name: '検査　太郎', myNumber: 1, badge: 'mechanic', store: 'honten' }],
  [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-memo']: {
    [DKY]: [{ content: 'きのうからの宿題・部品の入荷を確かめる', by: '佐々木　六美', at: yd.getTime(), carry: true }],
    [DK]: [
      { content: '午後に部品商が来店', by: '検査　太郎', at: Date.now() - 3000 },
      { content: '洗車機の点検は15時から', by: KYO, at: Date.now() - 2000 },
      { content: '担当者を入れていない備考', at: Date.now() - 1000 },
    ],
  },
  [STOR + 'sanda-memo']: {}, [STOR + 'honten-dayoff']: {}, [STOR + 'honten-pleave']: {},
  [STOR + 'honten-cars']: [], [STOR + 'sanda-cars']: [], [STOR + 'rentalcars']: [],
  [STOR + 'honten-lres']: {}, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {},
};

(async () => {
  const src = fs.readFileSync(HTML, 'utf8');
  head('⓪ ファイルの中身');
  t('★印刷の備考に担当者を足す所がある', /memo-by-p/.test(src) && /data-memoby/.test(src));
  t('★担当者の字は逃がして（< > &）から入れる', /担当：\$\{_mEsc\(_mBy\(m\)\)\}/.test(src));

  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p === 'index_dev.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(src.replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return; }
    fs.readFile(path.join(DIR, p), (e, d) => { if (e) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200); res.end(d); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } });
  await ctx.addInitScript(signedInInit, [ME, STOR]);
  await ctx.route('https://www.gstatic.com/firebasejs/**', route => {
    const u = route.request().url();
    const extra = String.fromCharCode(10) + '(function(){ const s=' + JSON.stringify(seed) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();';
    return route.fulfill({ status: 200, contentType: 'application/javascript', body: (u.indexOf('firebase-app-compat') >= 0) ? FAKE_FB + extra : '' });
  });
  await ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  page.on('dialog', async d => { await d.accept().catch(() => {}); });
  await page.goto('http://localhost:' + PORT + '/index_dev.html', { waitUntil: 'domcontentloaded' });
  await seeText(page, '検査　太郎', 20000); await clickText(page, '検査　太郎'); await clickText(page, 'でログイン');
  await seeText(page, 'スケジュール', 20000); await clickText(page, 'このまま使う');
  await page.waitForTimeout(600);
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(el => el.textContent.includes('スケジュール') && el.offsetParent !== null && el.textContent.replace(/\s/g, '').length < 12); if (b) b.click(); });
  await page.waitForTimeout(1800);
  t('スケジュール画面が出ている', await seeText(page, 'タイムスケジュール', 10000));
  t('画面の備考の一覧に4件（繰り越し1＋きょう3）', (await page.evaluate(() => document.querySelectorAll('[data-memorow]').length)) === 4);

  head('① 印刷の備考に担当者が出る');
  await page.evaluate(() => { window.__printed = ''; });
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes('印刷') && e.offsetParent !== null); if (b) b.click(); });
  await page.waitForTimeout(600);
  const printed = await page.evaluate(() => String(window.__printed || ''));
  const r = await page.evaluate(() => {
    const d = document.implementation.createHTMLDocument('p');
    d.documentElement.innerHTML = String(window.__printed || '').replace(/<!DOCTYPE[^>]*>/i, '');
    const body = d.querySelector('.memo-body'); if (!body) return null;
    const cell = e => (e.textContent || '').replace(/\s+/g, ' ').trim();
    return [...body.children].map(el => ({ txt: cell(el), by: el.querySelector('[data-memoby]') ? cell(el.querySelector('[data-memoby]')) : null }));
  });
  t('印刷の HTML を受け取れた（備考4行）', !!r && r.length === 4, r);
  if (!r || r.length !== 4) { console.log(String.fromCharCode(10) + '結果：PASS ' + pass + ' / FAIL ' + (fail || 1)); await browser.close(); server.close(); process.exit(1); }
  const row = w => r.find(x => x.txt.indexOf(w) >= 0) || {};
  t('★担当者のある備考に「担当：検査　太郎」', row('部品商').by === '担当：検査 太郎', row('部品商'));
  t('★備考の中身もそのまま出ている', /^午後に部品商が来店/.test(row('部品商').txt || ''), row('部品商'));

  head('② 共有PCの長い形は短く');
  t('★「担当：本共PC 山本　次郎」', row('洗車機').by === '担当：本共PC 山本 次郎', row('洗車機'));
  t('端末の名前（受付）までは出さない', !/受付/.test(row('洗車機').txt || ''), row('洗車機'));

  head('③ 担当者の無い備考には何も足さない');
  t('★担当の字が無い', row('入れていない').by === null && !/担当：/.test(row('入れていない').txt || ''), row('入れていない'));

  head('④ 繰り越した備考にも書いた人が出る');
  t('★「担当：佐々木　六美」', row('きのうから').by === '担当：佐々木 六美', row('きのうから'));
  t('書いた日の【◯/◯】もそのまま', /^【\d+\/\d+/.test(row('きのうから').txt || ''), row('きのうから'));
  t('繰り越しが先頭', r[0].txt.indexOf('きのうから') >= 0, r.map(x => x.txt.slice(0, 12)));

  head('⑤ 保存されている備考は変わらない／紙は1枚のまま');
  const kept = await page.evaluate(([k, dk]) => (window.__fakeFb.get(k)[dk] || []).map(m => m.by || ''), [STOR + 'honten-memo', DK]);
  t('★保存先の by は元の字のまま', kept[0] === '検査　太郎' && kept[1] === KYO && kept[2] === '', kept);
  const pp = await ctx.newPage();
  await pp.setViewportSize({ width: 1123, height: 794 });   // A4 横（96dpi）
  await pp.setContent(printed, { waitUntil: 'domcontentloaded' });
  const fit = await pp.evaluate(() => { const b = document.querySelector('.memo-body'), by = document.querySelector('.memo-by-p'); const cs = by ? getComputedStyle(by) : null;
    return { over: b ? b.scrollWidth - b.clientWidth : -1, byH: by ? by.getBoundingClientRect().height : 0, nowrap: cs ? cs.whiteSpace : '', pageH: document.documentElement.scrollHeight }; });
  t('★備考の枠から横にはみ出さない', fit.over <= 1, fit);
  t('担当者は名前の途中で折り返さない', fit.nowrap === 'nowrap' && fit.byH > 0 && fit.byH < 24, fit);
  if (process.env.SHOT) { const el = await pp.$('.memo-section'); if (el) await el.screenshot({ path: process.env.SHOT }); }
  t('JS エラーなし', errs.length === 0, errs.slice(0, 3));

  console.log(String.fromCharCode(10) + '結果：PASS ' + pass + ' / FAIL ' + fail);
  await browser.close(); server.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

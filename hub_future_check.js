// hub_future_check.js ── 「日付が進んだら止まる所」が無いかを先に見つける（2026-12-02 ユーザー依頼）
//
//   「このまま使い続けると止まってしまうような懸念がないか、今のうちに探しておいてください」
//   紙の控えが「1月＝月の数字 0」を読み違えていた（2026-12-02）ように、日付の落とし穴は、その日が来るまで見えない。
//   → 時計を先へ進めた状態で、本番の実データ（毎朝の控え）を入れた画面を一通り開いて、エラーが出ないかを見る。
//
//   使い方：
//     node hub_future_check.js               … 今日／来月の1日／年明け（1月5日）／1年後 の4通りで見る
//     node hub_future_check.js --days 35,400 … 何日先を見るかを指定する
//     node hub_future_check.js --line        … 1行だけ出す（毎週の点検が読む用）
//
//   ★Firestore にはつながらない（にせの firebase に、毎朝の控えのファイルを入れるだけ）。本番には読みも書きもしない。
//   ★お名前・中身は出さない。出すのは「どの画面で、エラーが何件か」だけ。
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { console.log('未来の日付:測れない（playwright が見つかりません）'); process.exit(0); }
const arg = (name, def) => { const i = process.argv.indexOf(name); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : def; };
const LINE = process.argv.indexOf('--line') >= 0;
const DIR = __dirname, PORT = 8599, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10);
const BK = arg('--src', 'C:/Users/A/Documents/Hub重要書類/hub-backup');
const say = s => { if (!LINE) console.log(s); };
const files = fs.existsSync(BK) ? fs.readdirSync(BK).filter(x => /^hub-backup-prod-.*\.json$/.test(x)).sort() : [];
if (!files.length) { console.log('未来の日付:測れない（控えが見つかりません）'); process.exit(0); }
const j = JSON.parse(fs.readFileSync(path.join(BK, files[files.length - 1]), 'utf8')); const kv = j.data || j.kv || {};
const seed = {};
Object.keys(kv).forEach(k => { let v = kv[k]; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } if (/^hub-v8-(?!dev-)/.test(k)) seed[STOR + k.slice('hub-v8-'.length)] = v; });
const FAKE_FB = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
const ME = { email: 'check@example.com', fbuid: 'uid_check', uid: 'chk1', name: '点検 太郎', store: 'honten', role: 'admin' };
// 時計を ms だけ先へ進める（new Date() と Date.now() だけを動かす。日付を指定して作る分はそのまま）
const shiftClock = (ms) => { const D0 = Date; if (!ms) return; class D2 extends D0 { constructor(...a) { if (a.length === 0) super(D0.now() + ms); else super(...a); } static now() { return D0.now() + ms; } } window.Date = D2; };
const signedInInit = ([me, stor]) => {
  localStorage.setItem('__fakeFbUser', JSON.stringify({ email: me.email, uid: me.fbuid }));
  const st = JSON.parse(localStorage.getItem('__fakeFbStore') || '{}');
  st['meta/allowed'] = { [me.email.replace(/\./g, ',')]: { email: me.email, name: me.name, store: me.store, uid: me.uid, role: me.role, active: true, kind: 'staff' } };
  st['devices/dev1'] = { env: stor, e: me.email, n: me.name, names: [me.name], s: me.store, k: 'own', l: '端末', ua: 't', at: 1, last: Date.now() };
  localStorage.setItem('__fakeFbStore', JSON.stringify(st));
  localStorage.setItem(stor + 'auth-devid', 'dev1');
  localStorage.setItem(stor + 'auth-mine', JSON.stringify([{ uid: me.uid, name: me.name, store: me.store, email: me.email, isAdmin: true }]));
  localStorage.setItem(stor + 'auth-kind', 'own');
};
const today = new Date(); today.setHours(9, 0, 0, 0);
const daysTo = (y, m, d) => Math.round((new Date(y, m, d, 9).getTime() - today.getTime()) / 86400000);
const WHEN = arg('--days', '') ? arg('--days', '').split(',').map(Number).map(n => [n, n + '日後']) :
  [[0, '今日'], [daysTo(today.getFullYear(), today.getMonth() + 1, 1), '来月の1日'], [daysTo(today.getFullYear() + 1, 0, 5), '年明け（1月5日）'], [daysTo(today.getFullYear() + 1, 1, 1), '2月1日'], [400, '1年あまり後']];

(async () => {
  const server = http.createServer((req, r2) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p.endsWith('.html')) { r2.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r2.end(fs.readFileSync(path.join(DIR, p), 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;').replace(/const AUTH_REQUIRED=(true|false);/, 'const AUTH_REQUIRED=false;')); return; }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { r2.writeHead(404); r2.end('nf'); return; } r2.writeHead(200); r2.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const bad = [];
  say('■ 日付を先へ進めて、画面を一通り開く（本番の控え：' + files[files.length - 1] + '）');
  for (const [days, label] of WHEN) {
    const ms = days * 86400000;
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
    await ctx.addInitScript(shiftClock, ms);
    await ctx.addInitScript(signedInInit, [ME, STOR]);
    ctx.route('https://www.gstatic.com/firebasejs/**', route => {
      const u = route.request().url();
      const extra = NL + '(function(){ const s=' + JSON.stringify(seed) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();';
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: (u.indexOf('firebase-app-compat') >= 0) ? FAKE_FB + extra : '' });
    });
    ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', body: 'null' }));
    const errs = []; const seen = [];
    const visit = async (file, steps) => {
      const page = await ctx.newPage();
      page.on('pageerror', e => errs.push(file + '：' + String(e.message || e).slice(0, 160)));
      page.on('dialog', d => d.accept().catch(() => {}));
      try {
        await page.goto('http://localhost:' + PORT + '/' + file, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(3500);
        await page.evaluate(nm => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes(nm) && e.offsetParent !== null); if (b) b.click(); }, ME.name);
        await page.waitForTimeout(600);
        await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => /でログイン|このまま使う/.test(e.innerText) && e.offsetParent !== null); if (b) b.click(); });
        await page.waitForTimeout(2500);
        for (const [name, fn] of steps) { try { await fn(page); await page.waitForTimeout(1300); const ok = await page.evaluate(() => (document.getElementById('root') || document.body).innerText.length > 200 && !/エラーが発生しました|Something went wrong/.test(document.body.innerText)); seen.push(name + (ok ? '' : '✖')); if (!ok) errs.push(file + '：' + name + ' が描けていない'); } catch (e) { errs.push(file + '：' + name + ' で止まった ' + String(e.message || e).slice(0, 100)); } }
      } catch (e) { errs.push(file + '：開けない ' + String(e.message || e).slice(0, 100)); }
      await page.close();
    };
    const clickNav = t => async page => { await page.evaluate(x => { const b = [...document.querySelectorAll('button,a')].find(e => e.innerText.replace(/\s/g, '').indexOf(x) >= 0 && e.offsetParent !== null); if (b) b.click(); }, t); };
    await visit('index_dev.html', [
      ['スケジュール', async () => {}],
      ['カレンダー', clickNav('カレンダー')],
      ['代車管理', clickNav('代車管理')],
      ['代車管理の翌月', async page => { await page.evaluate(() => { const b = document.querySelector('[data-monnavbtn="loaner:next"]'); if (b) b.click(); }); }],
      ['代車管理の今月', async page => { await page.evaluate(() => { const b = document.querySelector('[data-monnavbtn="loaner:today"]'); if (b) b.click(); }); }],
      ['スケジュールへ戻る', clickNav('スケジュール')],
      ['週間カレンダー', clickNav('週間カレンダー')],
      ['週間カレンダーの次の週', async page => { await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => /次の週/.test(e.innerText) && e.offsetParent !== null); if (b) b.click(); }); }],
      ['週間カレンダーを閉じる', async page => { await page.evaluate(() => { const b = document.querySelector('[data-wclose]'); if (b) b.click(); }); }],
      ['検索', async page => { await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.replace(/\s/g, '') === '検索' && e.offsetParent !== null); if (b) b.click(); }); await page.waitForTimeout(800); await page.evaluate(() => { const i = document.querySelector('input[data-searchq]'); if (!i) return; const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; s.call(i, 'タイヤ'); i.dispatchEvent(new Event('input', { bubbles: true })); }); }],
    ]);
    await visit('index_dev.html?dash=1', [['ダッシュボード', async () => {}], ['操作履歴', async page => { await page.evaluate(() => { const b = document.querySelector('[data-dashtile="oplog"]'); if (b) b.click(); }); }]]);
    await visit('customers.html', [['顧客リスト', async () => {}]]);
    await visit('mobile.html', [['スマホ', async () => {}], ['スマホの代車', async page => { await page.evaluate(() => { const b = [...document.querySelectorAll('div,button')].find(e => e.innerText.trim() === '代車' && e.offsetParent !== null); if (b) b.click(); }); }]]);
    const when = new Date(today.getTime() + ms);
    say('   ' + (errs.length ? '✖' : '✔') + ' ' + label.padEnd(12) + '（' + when.getFullYear() + '/' + (when.getMonth() + 1) + '/' + when.getDate() + '）画面 ' + seen.length + ' か所・エラー ' + errs.length + ' 件');
    errs.slice(0, 6).forEach(e => say('        ' + e));
    if (errs.length) bad.push(label + ' ' + errs.length + '件');
    await ctx.close();
  }
  await browser.close(); server.close();
  console.log('未来の日付:' + (bad.length ? '注意（' + bad.join('／') + '）' : 'OK'));
  process.exit(0);
})().catch(e => { console.log('未来の日付:測れない（' + String(e.message || e).slice(0, 120) + '）'); process.exit(0); });

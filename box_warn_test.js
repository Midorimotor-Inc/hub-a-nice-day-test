// 入れ物（kv の1キー）がいっぱいに近づいた時の帯の検査（v3.146.0・2026-12-02 ユーザー決定）
//   「現実的にはハブの画面に出すのが一番安全。7割を超えると出すにしたら、誰かが気づいてくれますし、全員一度は見ることになる」
//   Firestore は1つの入れ物 1MiB まで（プランを上げても変わらない）。超えると、その入れ物への保存が全部失敗する。
//   ここで見ること：
//     ① 数え方（hubBoxBytes）が、Firestore に入る大きさ（UTF-8 のバイト数）と合っている
//     ② ふつうの大きさの時は帯を出さない
//     ③ 7割を超えると黄色の帯（どの入れ物が何％か）／下の中身に重ならない／「どうすればいい？」／「今日は閉じる」
//     ④ 8割5分を超えると赤い帯（隠せない）
//     ⑤ 読むだけ（保存の道具を呼んでいない）
//   ★お名前はすべて架空。Firestore にはつながない。
//   実行: node box_warn_test.js     （SHOT=<保存先.png> で黄色の帯、SHOT2=<保存先.png> で案内の窓を撮れる）
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const DIR = __dirname, PORT = 8558, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10), MAX = 1048576;
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 420)); } };
const head = s => console.log(NL + '■ ' + s);
const FAKE_FB = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
const ME = { email: 'egawa@midori-m.com', fbuid: 'uid_egawa', uid: 'h7', name: '江川京志', store: 'honten', role: 'admin' };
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
// 整備の入れ物を、ねらった ％ まで架空の予定で埋める（ずっと【先】の日付に入れる＝今日の画面には出ない）
//   ★v3.153.0 から：整備の入れ物は、7割でまず自動で箱へ移し、それでも減らなければ 7.2割から帯。
//     古い日付で埋めると自動で箱へ移って帯が出ない（それが正しい動き）。帯そのものを見るこの検査は、箱へ移せない「先の日」で埋める。
const FILL_Y = new Date().getFullYear() + 1;
const fillSched = (pct) => {
  const o = {}; let i = 0;
  const size = () => Buffer.byteLength(JSON.stringify(o), 'utf8');
  while (size() < MAX * pct / 100) {
    for (let k = 0; k < 150; k++, i++) {
      const dk = FILL_Y + '-' + (1 + (i % 12)) + '-' + (1 + (Math.floor(i / 12) % 28));
      (o[dk] = o[dk] || {})['09:00__' + i] = { name: '容量 ' + i + '郎', staff: '', carType: 'ミラ', work: 'Q', content: 'エンジンオイル交換とタイヤの点検をお願いします。' + i, store: 'sanda', id: i, at: 1 };
    }
  }
  return o;
};
const seedOf = (sandaPct) => ({
  [STOR + 'insp']: {}, [STOR + 'insp-arch']: {},
  [STOR + 'honten-sched']: { '2025-1-5': { '10:00': { name: '本店 一郎', carType: 'アルト', work: 'Q', content: 'オイル', store: 'honten', id: 1, at: 1 } } },
  [STOR + 'sanda-sched']: sandaPct ? fillSched(sandaPct) : {},
  [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, badge: 'bodywork', store: 'honten' }], [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-cars']: [{ id: 1, name: 'ハスラー', num: '7074' }], [STOR + 'sanda-cars']: [], [STOR + 'rentalcars']: [],
  [STOR + 'honten-lres']: {}, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {}, [STOR + 'carban']: {},
  [STOR + 'custbk']: {}, [STOR + 'cust-updates']: [], [STOR + 'honten-cdow']: [], [STOR + 'honten-cdate']: [], [STOR + 'cf-index']: [],
});

(async () => {
  // ── ① 数え方 ─────────────────────────────────────────────────
  head('① 数え方と決まり');
  const SRC = fs.readFileSync(path.join(DIR, 'index_dev.html'), 'utf8').replace(/\r/g, '');
  const a = SRC.indexOf('const HUB_BOX_MAX='), b = SRC.indexOf('const hubBoxPct');
  const code = SRC.slice(a, SRC.indexOf(NL, b) + 1);
  const m = {}; new Function('m', code + NL + 'm.bytes=hubBoxBytes;m.pct=hubBoxPct;m.max=HUB_BOX_MAX;m.warn=HUB_BOX_WARN;m.red=HUB_BOX_RED;')(m);
  const sample = { '2026-12-2': { '10:00': { name: '日本語 太郎', content: '冬タイヤへ交換' } } };
  t('★上限は 1MiB（1,048,576バイト）／黄色は7割／赤は8割5分', m.max === 1048576 && m.warn === 70 && m.red === 85, [m.max, m.warn, m.red]);
  t('★★大きさは UTF-8 のバイト数（日本語は1文字3バイト）＝Firestore に入る大きさと同じ数え方', m.bytes(sample) === Buffer.byteLength(JSON.stringify(sample), 'utf8') && m.bytes('あ') === 5, [m.bytes(sample), m.bytes('あ')]);
  t('★文字の数（length）で数えていない（日本語を少なく見積もらない）', m.bytes(sample) > JSON.stringify(sample).length);
  t('空・undefined でも落ちない', m.bytes(undefined) === 4 && m.bytes({}) === 2 && m.pct({}) === 0);
  const big = fillSched(72);
  t('7割ちょっとに埋めた入れ物を 70〜75% と数える', m.pct(big) >= 70 && m.pct(big) < 75, m.pct(big));
  // 読むだけ：見はりの部分に保存の道具が無い
  const w0 = SRC.indexOf('// ★★入れ物（kv の1キー）の大きさの見はり'), w1 = SRC.indexOf('const [showLoanerSettings', w0);
  const watch = SRC.slice(w0, w1);
  t('★★見はりは読むだけ（sGet・sSet・writeVerified・fbTxn・fbSet を呼んでいない）', w0 > 0 && watch.length > 500 && !/\b(sGet|sSet|writeVerified|fbTxn|fbSet|fbGet)\(/.test(watch));
  t('★60秒ごとのような細かい見はりにしていない（10分ごと）', /setInterval\(run,10\*60\*1000\)/.test(watch));

  // ── ブラウザの支度 ──────────────────────────────────────────────
  const server = http.createServer((req, r2) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p.endsWith('.html')) { r2.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r2.end(fs.readFileSync(path.join(DIR, p), 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return; }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { r2.writeHead(404); r2.end('nf'); return; } r2.writeHead(200); r2.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const open = async (seed) => {
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
    await ctx.addInitScript(signedInInit, [ME, STOR]);
    ctx.route('https://www.gstatic.com/firebasejs/**', route => {
      const u = route.request().url();
      const extra = NL + '(function(){ const s=' + JSON.stringify(seed) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();';
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: (u.indexOf('firebase-app-compat') >= 0) ? FAKE_FB + extra : '' });
    });
    ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('dialog', d => d.accept().catch(() => {}));
    const go = async () => {
      await page.goto('http://localhost:' + PORT + '/index_dev.html', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(x => document.body.innerText.includes(x), ME.name, { timeout: 25000 }).catch(() => {});
      await page.evaluate(nm => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes(nm) && e.offsetParent !== null); if (b) b.click(); }, ME.name);
      await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes('でログイン') && e.offsetParent !== null); if (b) b.click(); });
      await page.waitForFunction(() => !!document.querySelector('header'), null, { timeout: 25000 }).catch(() => {});
    };
    await go();
    return { ctx, page, errs, go };
  };
  const band = (page) => page.evaluate(() => { const e = document.querySelector('[data-boxwarn]'); if (!e) return null; const h = document.querySelector('header').getBoundingClientRect(), r = e.getBoundingClientRect();
    // ヘッダーのすぐ下にある中身（ヘッダーの外・画面に見えている最初の箱）が、ヘッダーに隠れていないか
    const below = [...document.querySelectorAll('body *')].filter(x => !x.closest('header') && x.offsetParent !== null && getComputedStyle(x).position !== 'fixed' && x.getBoundingClientRect().height > 20 && x.getBoundingClientRect().height < 200 && x.innerText && x.innerText.trim()).map(x => x.getBoundingClientRect().top).filter(v => v > 0);
    return { kind: e.getAttribute('data-boxwarn'), txt: e.innerText.replace(/\s+/g, ' ').trim(), bg: getComputedStyle(e).backgroundColor, inHeader: !!e.closest('header'), w: Math.round(r.width), hw: Math.round(h.width), bottom: Math.round(r.bottom), hBottom: Math.round(h.bottom),
      firstBelow: below.length ? Math.round(Math.min.apply(null, below)) : -1, hide: !!e.querySelector('[data-boxhide]'), help: !!e.querySelector('[data-boxhelp]') }; });

  // ── ② ふつうの大きさ ───────────────────────────────────────────
  head('② ふつうの大きさの時は出さない');
  const A = await open(seedOf(0));
  const hA = await A.page.evaluate(() => Math.round(document.querySelector('header').getBoundingClientRect().height));
  // ヘッダーの下の中身の位置（表の見出し「氏名」）。帯が出た時に、帯の高さぶん下がるかを見る
  const thTop = (page) => page.evaluate(() => { const e = [...document.querySelectorAll('th')].find(x => x.innerText.trim() === '氏名' && x.offsetParent !== null); return e ? Math.round(e.getBoundingClientRect().top) : -1; });
  await A.page.waitForTimeout(1500); const thA = await thTop(A.page);
  await A.page.waitForTimeout(21000);
  t('★入れ物が小さい時は、帯を出さない（15秒たっても）', (await band(A.page)) === null);
  t('JSエラーなし', A.errs.length === 0, A.errs.slice(0, 2));
  await A.ctx.close();

  // ── ③ 7割 ────────────────────────────────────────────────────
  head('③ 7割を超えると、黄色の帯が出る');
  const B = await open(seedOf(72));
  t('開いた直後は、まだ出さない（15秒後に数える）', (await band(B.page)) === null);
  await B.page.waitForTimeout(21000);
  let bd = await band(B.page);
  t('★★三田店の整備が7割を超えると、帯が出る（どの入れ物が何％か）', !!bd && bd.kind === 'yellow' && /三田店の整備 7[0-4]%/.test(bd.txt) && /いっぱいに近づいています/.test(bd.txt), bd);
  t('★「管理者に知らせてください。保存は今までどおりできます」と出る', !!bd && /管理者に知らせてください/.test(bd.txt) && /保存は今までどおりできます/.test(bd.txt), bd && bd.txt);
  t('★黄色い帯・ヘッダーの中のいちばん下・画面の幅いっぱい', !!bd && bd.bg === 'rgb(253, 224, 71)' && bd.inHeader && Math.abs(bd.w - bd.hw) <= 2 && Math.abs(bd.bottom - bd.hBottom) <= 4, bd);
  const hB = await B.page.evaluate(() => Math.round(document.querySelector('header').getBoundingClientRect().height));
  const thB = await thTop(B.page);
  t('★★帯のぶんヘッダーが高くなり、下の中身も同じだけ下がる（帯に隠れない）', hB > hA + 20 && thA > 0 && thB > bd.hBottom && Math.abs((thB - thA) - (hB - hA)) <= 3, { hA, hB, thA, thB, hBottom: bd && bd.hBottom });
  t('★ほかの入れ物（本店の整備など）は出さない', !!bd && !/本店の整備/.test(bd.txt) && !/車検/.test(bd.txt), bd && bd.txt);
  if (process.env.SHOT) { await B.page.screenshot({ path: process.env.SHOT }); }
  // どうすればいい？
  await B.page.evaluate(() => document.querySelector('[data-boxhelp]').click()); await B.page.waitForTimeout(400);
  const help = await B.page.evaluate(() => { const e = document.querySelector('[data-boxhelpmodal]'); return e ? { txt: e.innerText.replace(/\s+/g, ' '), rows: [...e.querySelectorAll('[data-boxrow]')].map(r => r.innerText.replace(/\s+/g, ' ').trim()) } : null; });
  t('★★「どうすればいい？」を押すと、やること3つが出る', !!help && /① 管理者に知らせる/.test(help.txt) && /② Hub は今までどおり使う/.test(help.txt) && /③ 管理者が直す手配をする/.test(help.txt), help);
  t('★いっぱいになった時のこと（データは消えない・紙の控えで受け付ける）も出る', !!help && /データは消えません/.test(help.txt) && /紙の控え/.test(help.txt), help && help.txt);
  t('★どの入れ物が何％かの一覧が出る', !!help && help.rows.length === 1 && /三田店の整備 7[0-4]%/.test(help.rows[0]), help && help.rows);
  if (process.env.SHOT2) { await B.page.screenshot({ path: process.env.SHOT2 }); }
  await B.page.evaluate(() => document.querySelector('[data-boxhelpclose]').click()); await B.page.waitForTimeout(300);
  t('窓を閉じられる', await B.page.evaluate(() => !document.querySelector('[data-boxhelpmodal]')));
  // 今日は閉じる
  const sizeBefore = await B.page.evaluate(stor => JSON.stringify(window.__fakeFb.get(stor + 'sanda-sched')).length, STOR);
  await B.page.evaluate(() => document.querySelector('[data-boxhide]').click()); await B.page.waitForTimeout(500);
  t('★「今日は閉じる」で帯が消える', (await band(B.page)) === null);
  t('★帯が消えると、ヘッダーの高さが元に戻る', Math.abs((await B.page.evaluate(() => Math.round(document.querySelector('header').getBoundingClientRect().height))) - hA) <= 2);
  await B.go(); await B.page.waitForTimeout(21000);
  t('★同じ日は、開き直しても出ない（その端末だけ）', (await band(B.page)) === null);
  await B.page.evaluate(stor => localStorage.setItem(stor + 'boxwarn-hide', '2020-1-1'), STOR);
  await B.go(); await B.page.waitForTimeout(21000);
  t('★★日が変わると、また出る（閉じたままにならない）', !!(await band(B.page)));
  t('★★なぞっても押しても、入れ物の中身は変わらない（読むだけ）', (await B.page.evaluate(stor => JSON.stringify(window.__fakeFb.get(stor + 'sanda-sched')).length, STOR)) === sizeBefore);
  t('JSエラーなし', B.errs.length === 0, B.errs.slice(0, 2));
  await B.ctx.close();

  // ── ④ 8割5分 ──────────────────────────────────────────────────
  head('④ 8割5分を超えると、赤い帯（隠せない）');
  const C = await open(seedOf(88));
  await C.page.waitForTimeout(21000);
  bd = await band(C.page);
  t('★★赤い帯になる（三田店の整備 85%以上）', !!bd && bd.kind === 'red' && bd.bg === 'rgb(185, 28, 28)' && /三田店の整備 (8[5-9]|9[0-9])%/.test(bd.txt), bd);
  t('★「至急、管理者に知らせてください」「100% になると…保存できなくなります」と出る', !!bd && /至急、管理者に知らせてください/.test(bd.txt) && /保存できなくなります/.test(bd.txt) && /データは消えません/.test(bd.txt), bd && bd.txt);
  t('★★赤い帯には「今日は閉じる」が無い（隠せない）', !!bd && bd.hide === false && bd.help === true, bd);
  await C.page.evaluate(stor => { const n = new Date(); localStorage.setItem(stor + 'boxwarn-hide', n.getFullYear() + '-' + (n.getMonth() + 1) + '-' + n.getDate()); }, STOR);
  await C.go(); await C.page.waitForTimeout(21000);
  t('★きょう黄色を閉じていた端末でも、赤は出る', !!(await band(C.page)) && (await band(C.page)).kind === 'red');
  t('JSエラーなし', C.errs.length === 0, C.errs.slice(0, 2));
  await C.ctx.close();

  await browser.close(); server.close();
  console.log(NL + (fail ? '❌ FAIL' : '✅ PASS') + '  成功 ' + pass + ' / 失敗 ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

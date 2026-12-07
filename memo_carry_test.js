// 備考・メモの「🔁 終わるまで繰り越す」（v3.158.0・2026-12-07 ユーザー指示）
//   ・書く時に選んだ備考だけ、チェックを入れるまで翌日以降にも出る。選ばなければ今までどおり
//   ・データは書いた日に置いたまま（後ろの日では見せるだけ）。チェック・直しは【書いた日】へ書く
//    実行: node memo_carry_test.js   （SHOT／SHOT2／SHOT3=<保存先.png> で画面を撮れる）
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }

const DIR = __dirname, PORT = 8566, STOR = 'hub-v8-dev-';
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 500)); } };
const head = s => console.log(String.fromCharCode(10) + '■ ' + s);
const seeText = async (page, s, ms = 10000) => { try { await page.waitForFunction(x => document.body.innerText.includes(x), s, { timeout: ms }); return true; } catch (e) { return false; } };
const clickText = (page, s) => page.evaluate(x => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes(x) && e.offsetParent !== null); if (b) { b.click(); return true; } return false; }, s);
const goTab = (page, label) => page.evaluate(x => {
  const d = [...document.querySelectorAll('div')].filter(e => e.innerText.trim() === x && e.offsetParent !== null);
  const target = d.length ? d[d.length - 1].parentElement : null;
  if (target) { target.click(); return true; }
  return false;
}, label);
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
// 日付は今日から数える（決め打ちにしない）
const now = new Date();
const dkOf = n => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const isoOf = n => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const D0 = dkOf(0), D1 = dkOf(-1), D3 = dkOf(-3);
const mkSeed = () => ({
  [STOR + 'insp']: {}, [STOR + 'honten-sched']: {}, [STOR + 'sanda-sched']: {},
  [STOR + 'honten-memo']: {
    [D3]: [{ content: '三日前の連絡', by: '江川京志', at: 100 }, { content: '部品の発注をする', by: '江川京志', at: 111, carry: true }],
    [D1]: [{ content: 'お客様へ電話する', by: '江川京志', at: 222, carry: true }, { content: '昨日だけの連絡', by: '江川京志', at: 333 }],
    [D0]: [{ content: '今日の連絡', by: '江川京志', at: 444 }],
  },
  [STOR + 'sanda-memo']: {},
  [STOR + 'memoItems']: [],
  [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, badge: 'bodywork', store: 'honten' }],
  [STOR + 'sanda-staff-v2']: [],
});

(async () => {
  // ════════ ⓪ 部品（画面なし）════════
  head('⓪ 部品：2つのファイルに同じ字／出す日の決まり');
  const cut = f => { const s = fs.readFileSync(path.join(DIR, f), 'utf8').replace(/\r\n/g, '\n'); const a = s.indexOf('// ★備考・メモの繰り越し（v3.158.0'); const e = '// ══ 備考・メモの繰り越し：ここまで'; const b = s.indexOf(e, a); return (a >= 0 && b > a) ? s.slice(a, b + e.length) : ''; };
  const bPc = cut('index_dev.html'), bSp = cut('mobile.html');
  t('index_dev.html と mobile.html で1文字も違わない', !!bPc && bPc === bSp, { pc: bPc.length, sp: bSp.length });
  const fn = new Function(bPc + '\nreturn {memoCarried,memoDkLabel,memoDkNum};')();
  const dayMs = 86400000, tsOf = n => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 10, 0).getTime();
  const data = { [dkOf(-3)]: [{ content: 'ふつう', at: 1 }, { content: 'A', carry: true, at: 2 }],
    [dkOf(-2)]: [{ content: 'B', carry: true, done: true, doneAt: tsOf(-1), at: 3 }, { content: 'C', carry: true, done: true, doneAt: tsOf(-2), at: 4 }, { content: '', carry: true, at: 5 }],
    [dkOf(2)]: [{ content: 'F', carry: true, at: 6 }] };
  const names = n => fn.memoCarried(data, dkOf(n), D0).map(x => x.memo.content + ':' + x.days).join(',');
  t('繰り越す設定でない備考は、後ろの日に出ない', !/ふつう/.test(names(0) + names(-1) + names(-2)));
  t('終わっていない繰り越しは、次の日からきょうまで出る（何日目も合う）', names(-2) === 'A:1' && /A:2/.test(names(-1)) && names(0) === 'A:3', [names(-2), names(-1), names(0)]);
  t('書いた日そのものには「繰り越し」として出ない', names(-3) === '', names(-3));
  t('★先の日には出ない（その日が来たら出る）', names(1) === '' && names(3) === '', [names(1), names(3)]);
  t('チェックを入れた備考は、入れた日にだけ出る（次の日からは出ない）', /B:1/.test(names(-1)) && !/B/.test(names(0)), [names(-1), names(0)]);
  t('書いた日のうちに終わった備考は、後ろの日に出ない', !/C/.test(names(-1) + names(0)));
  t('空の備考は出ない', fn.memoCarried(data, D0, D0).every(x => x.memo.content));
  t('古い順に並ぶ', fn.memoCarried({ [dkOf(-1)]: [{ content: 'Y', carry: true }], [dkOf(-5)]: [{ content: 'X', carry: true }] }, D0, D0).map(x => x.memo.content).join('') === 'XY');

  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p.endsWith('.html')) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(fs.readFileSync(path.join(DIR, p), 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return; }
    fs.readFile(path.join(DIR, p), (e, d) => { if (e) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200); res.end(d); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const routeFake = ctx => {
    ctx.route('https://www.gstatic.com/firebasejs/**', route => {
      const u = route.request().url();
      const extra = String.fromCharCode(10) + '(function(){ const s=' + JSON.stringify(mkSeed()) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();';
      const body = (u.indexOf('firebase-app-compat') >= 0) ? FAKE_FB + extra : '';
      return route.fulfill({ status: 200, contentType: 'application/javascript', body });
    });
    ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
  };
  const srv = (pg) => pg.evaluate(k => JSON.parse(JSON.stringify(window.__fakeFb.get(k) || null)), STOR + 'honten-memo');
  const rows = (pg) => pg.evaluate(() => [...document.querySelectorAll('[data-memorow]')].filter(e => e.offsetParent !== null).map(e => ({
    kind: e.getAttribute('data-memorow'), dk: e.getAttribute('data-memodk'),
    txt: (e.innerText || '').replace(/\s+/g, ' ').trim(), tag: [...e.querySelectorAll('[data-memocarrytag]')].map(x => x.getAttribute('data-memocarrytag') + ':' + x.innerText.trim()).join('|'),
    done: !!e.querySelector('[role=checkbox][aria-checked=true]') })));
  const setTa = (pg, v) => pg.evaluate(x => { const ta = document.querySelector('textarea'); const set = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set; set.call(ta, x); ta.dispatchEvent(new Event('input', { bubbles: true })); }, v);

  // ════════ ① PC ════════
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 900 } });
  await ctx.addInitScript(signedInInit, [ME, STOR]);
  routeFake(ctx);
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  page.on('dialog', d => d.accept().catch(() => {}));
  await page.goto('http://localhost:' + PORT + '/index_dev.html', { waitUntil: 'domcontentloaded' });
  await seeText(page, '江川京志', 20000); await clickText(page, '江川京志'); await clickText(page, 'でログイン');
  await seeText(page, 'スケジュール', 20000);
  await clickText(page, 'このまま使う');
  await page.waitForTimeout(600);
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(el => el.textContent.includes('スケジュール') && el.offsetParent !== null && el.textContent.replace(/\s/g, '').length < 12); if (b) b.click(); });
  await page.waitForTimeout(1500);
  const goDay = async (n) => {
    const iso = isoOf(n);
    await page.evaluate(() => { const b = [...document.querySelectorAll('[data-datepick]')].find(e => e.offsetParent !== null); if (b) b.click(); });
    await page.waitForTimeout(300);
    for (let i = 0; i < 3; i++) {
      const ok = await page.evaluate(x => { const d = document.querySelector('[data-day="' + x + '"]'); if (d) { d.click(); return true; } return false; }, iso);
      if (ok) break;
      await page.evaluate(x => { const m = document.querySelector('[data-mon]'); const cur = m ? m.getAttribute('data-mon') : ''; const b = document.querySelector('[data-mnav="' + (x.slice(0, 7) > cur ? 'next' : 'prev') + '"]'); if (b) b.click(); }, iso);
      await page.waitForTimeout(250);
    }
    await page.waitForTimeout(900);
  };

  head('① PC：きょうの備考に、前の日の「繰り越す」備考が出る');
  await page.waitForFunction(() => document.querySelectorAll('[data-memorow]').length >= 1, null, { timeout: 12000 }).catch(() => {});
  let r = await rows(page);
  t('3件出る（繰り越し2件が先・きょうの1件が後）', r.length === 3 && r[0].kind === 'carried' && r[1].kind === 'carried' && r[2].kind === 'own', r);
  t('古い順（3日前 → 昨日）', r.length === 3 && r[0].dk === D3 && /部品の発注をする/.test(r[0].txt) && r[1].dk === D1 && /お客様へ電話する/.test(r[1].txt), r);
  t('★繰り越す設定でない前の日の備考は出ない', !r.some(x => /三日前の連絡|昨日だけの連絡/.test(x.txt)), r);
  t('★札は書いた日だけ（「繰り越し」「◯日目」の字を出さない）', r.length === 3 && r[0].tag === 'from:' + fn.memoDkLabel(D3) && r[1].tag === 'from:' + fn.memoDkLabel(D1) && !r.some(x => /繰り越|日目/.test(x.txt)), r.map(x => x.tag));
  t('上のバッジは「備考 3件」＋ 🔁2', await page.evaluate(() => /📝 備考 3件/.test(document.body.innerText) && ((document.querySelector('[data-memocarrycnt]') || {}).innerText || '').includes('2')), await page.evaluate(() => (document.body.innerText.match(/📝 備考[^\n]*/) || [])[0]));
  if (process.env.SHOT) { await page.evaluate(() => { const e = document.getElementById('sec-notes'); if (e) e.scrollIntoView(); }); await page.waitForTimeout(300); await page.screenshot({ path: process.env.SHOT }); }

  head('① PC：先の日・前の日での出方');
  await goDay(1);
  r = await rows(page);
  t('★あしたには出ない（その日が来たら出る）', r.length === 0, r);
  await goDay(-1);
  r = await rows(page);
  t('昨日：3日前の分が繰り越しで出る＋昨日の2件（うち1件に「終わるまで繰り越す」）', r.length === 3 && r[0].kind === 'carried' && r[0].dk === D3 && r[0].tag === 'from:' + fn.memoDkLabel(D3) && r[1].kind === 'own' && r[1].tag === 'set:🔁' && r[2].tag === '', r);
  await goDay(0);

  head('① PC：チェックは【書いた日】へ書く');
  await page.evaluate(() => { const row = [...document.querySelectorAll('[data-memorow="carried"]')][0]; row.querySelector('[role=checkbox]').click(); });
  await page.waitForTimeout(2500);
  let sv = await srv(page);
  t('★3日前の備考に完了が付く（だれが・いつ も）', !!sv && sv[D3][1].done === true && sv[D3][1].doneBy === '江川京志' && sv[D3][1].doneAt > 0, sv && sv[D3]);
  t('★きょうの備考は増えない（写していない）', !!sv && sv[D0].length === 1 && sv[D0][0].content === '今日の連絡', sv && sv[D0]);
  t('ほかの備考は変わらない', !!sv && !sv[D3][0].done && !sv[D1][0].done && sv[D1].length === 2, sv);
  r = await rows(page);
  t('きょうは完了として残る（取り消し線の側）・🔁 は1に', r.length === 3 && r[0].done && await page.evaluate(() => ((document.querySelector('[data-memocarrycnt]') || {}).innerText || '').includes('1')), r);
  await goDay(-1);
  r = await rows(page);
  t('終わった備考は、チェックした日より前の日には出ない', r.length === 2 && r.every(x => x.kind === 'own'), r);
  await goDay(0);
  // もう一度押すと外れる
  await page.evaluate(() => { const row = [...document.querySelectorAll('[data-memorow="carried"]')][0]; row.querySelector('[role=checkbox]').click(); });
  await page.waitForTimeout(2500);
  sv = await srv(page);
  t('もう一度押すと完了が外れる（また繰り越しに戻る）', !!sv && !sv[D3][1].done && (await rows(page)).filter(x => x.kind === 'carried' && !x.done).length === 2, sv && sv[D3]);

  head('① PC：繰り越しの備考を開いて直す → 書いた日の備考が変わる');
  await page.evaluate(() => { const row = [...document.querySelectorAll('[data-memorow="carried"]')][1]; row.click(); });
  await page.waitForTimeout(700);
  t('窓に、どの日の備考かが出る（「繰り越し中」の字は出さない）', await page.evaluate(lb => document.body.innerText.includes(lb + ' の備考') && !/繰り越し中/.test(document.body.innerText) && ((document.querySelector('[data-memocarrynote]') || {}).innerText || '').includes(lb + ' に書いたものです'), fn.memoDkLabel(D1)), await page.evaluate(() => (document.querySelector('[data-memocarrynote]') || {}).innerText));
  t('「終わるまで繰り越す」が入になっている', await page.evaluate(() => (document.querySelector('[data-memocarry]') || { getAttribute() {} }).getAttribute('data-memocarry') === 'on'));
  if (process.env.SHOT2) await page.screenshot({ path: process.env.SHOT2 });
  await setTa(page, 'お客様へ電話する（午後）');
  await page.click('[data-memosave]'); await page.waitForTimeout(2500);
  sv = await srv(page);
  t('★昨日の備考が書き換わる（繰り越す設定はそのまま）', !!sv && sv[D1][0].content === 'お客様へ電話する（午後）' && sv[D1][0].carry === true && sv[D1].length === 2, sv && sv[D1]);
  t('★きょうの備考には書かない', !!sv && sv[D0].length === 1, sv && sv[D0]);

  head('① PC：新しく書く時に選ぶ（選ばなければ今までどおり）');
  await page.evaluate(() => { const b = document.querySelector('button[title="備考を追加"]'); if (b) b.click(); });
  await page.waitForTimeout(600);
  t('はじめは切（今までどおり）', await page.evaluate(() => document.querySelector('[data-memocarry]').getAttribute('data-memocarry') === 'off'));
  await setTa(page, 'ふつうの備考');
  await page.click('[data-memosave]'); await page.waitForTimeout(2500);
  sv = await srv(page);
  t('★選ばなかった備考は、今までと同じ形（carry の項目が無い）', !!sv && sv[D0].length === 2 && sv[D0][1].content === 'ふつうの備考' && !('carry' in sv[D0][1]), sv && sv[D0]);
  await page.evaluate(() => { const b = document.querySelector('button[title="備考を追加"]'); if (b) b.click(); });
  await page.waitForTimeout(600);
  await setTa(page, 'タイヤの見積もりを出す');
  await page.click('[data-memocarry]'); await page.waitForTimeout(150);
  t('押すと入になる', await page.evaluate(() => document.querySelector('[data-memocarry]').getAttribute('data-memocarry') === 'on'));
  if (process.env.SHOT3) await page.screenshot({ path: process.env.SHOT3 });
  await page.click('[data-memosave]'); await page.waitForTimeout(2500);
  sv = await srv(page);
  t('★選んだ備考に carry が付く', !!sv && sv[D0].length === 3 && sv[D0][2].content === 'タイヤの見積もりを出す' && sv[D0][2].carry === true, sv && sv[D0]);
  r = await rows(page);
  t('きょうの一覧に 🔁 の印が付く（字は出さない）', r.some(x => /タイヤの見積もりを出す/.test(x.txt) && x.tag === 'set:🔁') && !r.some(x => /ふつうの備考/.test(x.txt) && x.tag), r.map(x => x.txt.slice(0, 20) + '|' + x.tag));

  head('① PC：繰り越しをやめる（切にして保存）→ 後ろの日から消える');
  await page.evaluate(() => { const row = [...document.querySelectorAll('[data-memorow="carried"]')][1]; row.click(); });
  await page.waitForTimeout(700);
  await page.click('[data-memocarry]'); await page.waitForTimeout(150);
  await page.click('[data-memosave]'); await page.waitForTimeout(2500);
  sv = await srv(page);
  t('昨日の備考から carry が外れる（備考そのものは残る）', !!sv && sv[D1].length === 2 && sv[D1][0].content === 'お客様へ電話する（午後）' && !('carry' in sv[D1][0]), sv && sv[D1]);
  r = await rows(page);
  t('きょうの繰り越しは1件に減る', r.filter(x => x.kind === 'carried').length === 1, r.map(x => x.kind + ':' + x.txt.slice(0, 14)));
  t('JSエラーなし（PC）', errs.length === 0, errs.slice(0, 3));
  await ctx.close();

  // ════════ ② スマホ ════════
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await mctx.addInitScript(signedInInit, [ME, STOR]);
  routeFake(mctx);
  const mp = await mctx.newPage();
  const merrs = []; mp.on('pageerror', e => merrs.push(String(e)));
  mp.on('dialog', async d => { await d.accept().catch(() => {}); });
  await mp.goto('http://localhost:' + PORT + '/mobile.html', { waitUntil: 'domcontentloaded' });
  await seeText(mp, '江川京志', 20000); await clickText(mp, '江川京志'); await clickText(mp, 'でログイン');
  await seeText(mp, '予定', 20000);
  await mp.waitForTimeout(1200);
  await goTab(mp, 'スケジュール');
  await mp.waitForTimeout(1800);

  head('② スマホ：きょうの備考に繰り越しが出る');
  await mp.waitForFunction(() => document.querySelectorAll('[data-memorow]').length >= 1, null, { timeout: 12000 }).catch(() => {});
  let m = await rows(mp);
  t('3件出る（繰り越し2件が先）', m.length === 3 && m[0].kind === 'carried' && m[0].dk === D3 && m[1].kind === 'carried' && m[1].dk === D1 && m[2].kind === 'own', m);
  t('★札は書いた日だけ（「繰り越し」「◯日目」の字を出さない）', m.length === 3 && m[0].tag === 'from:' + fn.memoDkLabel(D3) && m[1].tag === 'from:' + fn.memoDkLabel(D1) && !m.some(x => /繰り越|日目/.test(x.txt)), m.map(x => x.tag));
  t('繰り越す設定でない前の日の備考は出ない', !m.some(x => /三日前の連絡|昨日だけの連絡/.test(x.txt)));
  if (process.env.SHOT4) { await mp.evaluate(() => { const e = document.querySelector('[data-memorow]'); if (e) e.scrollIntoView({ block: 'center' }); }); await mp.waitForTimeout(300); await mp.screenshot({ path: process.env.SHOT4 }); }

  head('② スマホ：チェック・直しは書いた日へ');
  await mp.evaluate(() => { const row = [...document.querySelectorAll('[data-memorow="carried"]')][0]; row.querySelector('[role=checkbox]').click(); });
  await mp.waitForTimeout(2500);
  let ms = await srv(mp);
  t('★3日前の備考に完了が付く・きょうは増えない', !!ms && ms[D3][1].done === true && ms[D3][1].doneBy === '江川京志' && ms[D0].length === 1, ms);
  await mp.evaluate(() => { const row = [...document.querySelectorAll('[data-memorow="carried"]')][1]; row.click(); });
  await mp.waitForTimeout(600);
  t('窓に、どの日の備考かが出て（「繰り越し中」の字は出さない）、切り替えが入になっている', await mp.evaluate(lb => !/繰り越し中/.test(document.body.innerText) && ((document.querySelector('[data-memocarrynote]') || {}).innerText || '').includes(lb + ' に書いたものです') && document.querySelector('[data-memocarry]').getAttribute('data-memocarry') === 'on', fn.memoDkLabel(D1)));
  if (process.env.SHOT5) await mp.screenshot({ path: process.env.SHOT5 });
  await setTa(mp, 'お客様へ電話する（夕方）');
  await clickText(mp, '保存'); await mp.waitForTimeout(2500);
  ms = await srv(mp);
  t('★昨日の備考が書き換わる（繰り越す設定はそのまま）・きょうは増えない', !!ms && ms[D1][0].content === 'お客様へ電話する（夕方）' && ms[D1][0].carry === true && ms[D0].length === 1, ms);

  head('② スマホ：新しく書く時に選ぶ');
  await mp.evaluate(() => { const b = [...document.querySelectorAll('div')].find(e => e.innerText.trim() === '＋ 備考・メモを追加' && e.offsetParent !== null); if (b) b.click(); });
  await mp.waitForTimeout(500);
  t('はじめは切', await mp.evaluate(() => document.querySelector('[data-memocarry]').getAttribute('data-memocarry') === 'off'));
  await setTa(mp, 'スマホのふつうの備考');
  await clickText(mp, '保存'); await mp.waitForTimeout(2500);
  ms = await srv(mp);
  t('選ばなかった備考は今までと同じ形', !!ms && ms[D0].length === 2 && ms[D0][1].content === 'スマホのふつうの備考' && !('carry' in ms[D0][1]), ms && ms[D0]);
  await mp.evaluate(() => { const b = [...document.querySelectorAll('div')].find(e => e.innerText.trim() === '＋ 備考・メモを追加' && e.offsetParent !== null); if (b) b.click(); });
  await mp.waitForTimeout(500);
  await setTa(mp, 'スマホから繰り越す備考');
  await mp.evaluate(() => document.querySelector('[data-memocarry]').click()); await mp.waitForTimeout(150);
  await clickText(mp, '保存'); await mp.waitForTimeout(2500);
  ms = await srv(mp);
  t('★選んだ備考に carry が付く', !!ms && ms[D0].length === 3 && ms[D0][2].content === 'スマホから繰り越す備考' && ms[D0][2].carry === true, ms && ms[D0]);
  m = await rows(mp);
  t('一覧に「🔁 終わるまで繰り越す」の札', m.some(x => /スマホから繰り越す備考/.test(x.txt) && /set:/.test(x.tag)), m.map(x => x.txt.slice(0, 16) + '|' + x.tag));
  t('JSエラーなし（スマホ）', merrs.length === 0, merrs.slice(0, 3));
  await mctx.close();

  await browser.close(); server.close();
  console.log(String.fromCharCode(10) + `結果: ${pass} PASS / ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})();

// 備考・メモの ⚡ クイックメニュー（v3.157.0・2026-12-07 ユーザー指示）
//   ・クイックの項目は「内容」の上に並べない。⚡ クイックメニューを開いて、その中から選ぶ
//   ・開いた中の ⚙（歯車）で、項目を足す・直す・消す・並べ替える（保存するまで書かない）
//    実行: node memo_quick_test.js   （SHOT0／SHOT／SHOT2=<保存先.png> で画面を撮れる）
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }

const DIR = __dirname, PORT = 8565, STOR = 'hub-v8-dev-';
const HTML_PC = process.env.HTML_PC || 'index_dev.html';
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); } };
const head = s => console.log(String.fromCharCode(10) + '■ ' + s);
const seeText = async (page, s, ms = 10000) => { try { await page.waitForFunction(x => document.body.innerText.includes(x), s, { timeout: ms }); return true; } catch (e) { return false; } };
const clickText = (page, s) => page.evaluate(x => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes(x) && e.offsetParent !== null); if (b) { b.click(); return true; } return false; }, s);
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

(async () => {
  const seed = {
    [STOR + 'insp']: {}, [STOR + 'honten-sched']: {}, [STOR + 'sanda-sched']: {},
    [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {},
    // 1件目は古い形（label が無く text だけ）、2件目はボタンの字と入れる文が違う形
    [STOR + 'memoItems']: [{ id: 'q1', text: '代車は午後返却' }, { id: 'q2', label: '部品待ち', text: '部品の入荷待ちです' }],
    [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, badge: 'bodywork', store: 'honten' }],
    [STOR + 'sanda-staff-v2']: [],
  };
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p.endsWith('.html')) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(fs.readFileSync(path.isAbsolute(p) ? p : path.join(DIR, p), 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return; }
    fs.readFile(path.join(DIR, p), (e, d) => { if (e) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200); res.end(d); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 900 } });
  await ctx.addInitScript(signedInInit, [ME, STOR]);
  ctx.route('https://www.gstatic.com/firebasejs/**', route => {
    const u = route.request().url();
    const extra = String.fromCharCode(10) + '(function(){ const s=' + JSON.stringify(seed) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();';
    const body = (u.indexOf('firebase-app-compat') >= 0) ? FAKE_FB + extra : '';
    return route.fulfill({ status: 200, contentType: 'application/javascript', body });
  });
  ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  let dlgMode = 'accept'; const dlgs = [];
  page.on('dialog', d => { dlgs.push(d.message()); (dlgMode === 'accept' ? d.accept() : d.dismiss()).catch(() => {}); });
  await page.goto('http://localhost:' + PORT + '/' + HTML_PC, { waitUntil: 'domcontentloaded' });
  await seeText(page, '江川京志', 20000); await clickText(page, '江川京志'); await clickText(page, 'でログイン');
  await seeText(page, 'スケジュール', 20000);
  await clickText(page, 'このまま使う');
  await page.waitForTimeout(600);
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(el => el.textContent.includes('スケジュール') && el.offsetParent !== null && el.textContent.replace(/\s/g, '').length < 12); if (b) b.click(); });
  await page.waitForTimeout(1500);

  const srvItems = () => page.evaluate(k => JSON.parse(JSON.stringify(window.__fakeFb.get(k) || null)), STOR + 'memoItems');
  const ta = () => page.evaluate(() => { const x = document.querySelector('textarea'); return x ? x.value : null; });
  const qm = () => page.evaluate(() => {
    const m = document.querySelector('[data-memoqmodal]'); if (!m) return null;
    const box = m.firstElementChild.getBoundingClientRect();
    return { mode: m.getAttribute('data-memoqmodal'),
      items: [...m.querySelectorAll('[data-memoqitem]')].map(e => ({ t: e.childNodes.length ? [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim() : '', on: e.getAttribute('data-memoqon') })),
      sel: m.querySelectorAll('select').length, num: m.querySelectorAll('input[type=number],input[type=date],input[type=time],input[inputmode]').length,
      box: { l: Math.round(box.left), t: Math.round(box.top), r: Math.round(box.right), b: Math.round(box.bottom), w: Math.round(box.width) }, vw: innerWidth, vh: innerHeight };
  });

  head('① 備考の窓：クイックの項目は並べず、ボタン1つ');
  await page.evaluate(() => { const b = document.querySelector('button[title="備考を追加"]'); if (b) b.click(); });
  await page.waitForTimeout(700);
  t('備考の窓が開く（内容の欄がある）', (await ta()) !== null);
  t('★クイックの項目が窓に並んでいない', await page.evaluate(() => !/代車は午後返却/.test(document.body.innerText) && !/部品待ち/.test(document.body.innerText)));
  const btn = await page.evaluate(() => { const b = document.querySelector('[data-memoquick]'); return b ? b.innerText.replace(/\s+/g, ' ').trim() : null; });
  t('「⚡ クイックメニュー」のボタンがある（項目の数つき）', !!btn && /クイックメニュー/.test(btn) && /2/.test(btn), btn);
  t('前の「⚙ クイック編集」ボタンは無い', await page.evaluate(() => !/クイック編集/.test(document.body.innerText)));
  if (process.env.SHOT0) await page.screenshot({ path: process.env.SHOT0 });

  head('② 開いて、中から選ぶ');
  await page.click('[data-memoquick]'); await page.waitForTimeout(400);
  let s = await qm();
  t('クイックメニューの窓が開く（選ぶ形）', !!s && s.mode === 'pick', s);
  t('項目が2つ出る（古い形は text をボタンの字に）', !!s && s.items.length === 2 && s.items[0].t === '代車は午後返却' && s.items[1].t === '部品待ち', s && s.items);
  t('★窓が画面のまん中に、切れずに出る', !!s && s.box.l >= 0 && s.box.t >= 0 && s.box.r <= s.vw && s.box.b <= s.vh && s.box.w >= 500 && Math.abs((s.box.l + s.box.r) / 2 - s.vw / 2) < 8, s && s.box);
  t('★<select>・数字の欄を使っていない', !!s && s.sel === 0 && s.num === 0, s);
  t('歯車（⚙）のボタンがある', await page.evaluate(() => { const g = document.querySelector('[data-memoqgear]'); return !!g && /⚙/.test(g.innerText); }));
  await page.click('[data-memoqitem="1"]'); await page.waitForTimeout(250);
  t('押すと内容に入る（入れる文のほう）', (await ta()) === '部品の入荷待ちです', await ta());
  s = await qm();
  t('窓は開いたまま・押した項目に ✓', !!s && s.mode === 'pick' && s.items[1].on === '1' && s.items[0].on === '0', s && s.items);
  await page.click('[data-memoqitem="0"]'); await page.waitForTimeout(250);
  t('続けて選ぶと行として足される', (await ta()) === '部品の入荷待ちです\n代車は午後返却', await ta());
  await page.click('[data-memoqitem="1"]'); await page.waitForTimeout(250);
  t('もう一度押すと外れる', (await ta()) === '代車は午後返却', await ta());
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  head('③ ⚙（歯車）：足す・直す・並べ替える・消す → やめると元どおり');
  await page.click('[data-memoqgear]'); await page.waitForTimeout(300);
  s = await qm();
  t('歯車を押すと設定の形になる', !!s && s.mode === 'edit', s && s.mode);
  t('「新しい項目を足す」の欄が出る', await page.evaluate(() => !!document.querySelector('[data-memoqnewl]') && !!document.querySelector('[data-memoqadd]')));
  await page.click('[data-memoqitem="0"]'); await page.waitForTimeout(200);
  t('設定中は、項目を押しても内容に入らない', (await ta()) === '代車は午後返却', await ta());
  await page.fill('[data-memoqnewl]', 'オイル交換');
  await page.fill('[data-memoqnewt]', 'オイル交換 済み');
  await page.click('[data-memoqadd]'); await page.waitForTimeout(250);
  s = await qm();
  t('足すと3つになる', !!s && s.items.length === 3 && s.items[2].t === 'オイル交換', s && s.items);
  t('★まだ保存していない（サーバーは2つのまま）', ((await srvItems()) || []).length === 2, await srvItems());
  await page.evaluate(() => document.querySelectorAll('[data-memoqitem="2"] [data-memoqup]')[0].click()); await page.waitForTimeout(200);
  s = await qm();
  t('◀ で前へ動く', !!s && s.items.map(x => x.t).join('|') === '代車は午後返却|オイル交換|部品待ち', s && s.items);
  await page.evaluate(() => document.querySelector('[data-memoqitem="0"] [data-memoqedit]').click()); await page.waitForTimeout(200);
  await page.fill('[data-memoqeditl]', '代車 午後返却');
  await page.click('[data-memoqeditok]'); await page.waitForTimeout(200);
  s = await qm();
  t('✎ でボタンの字を直せる', !!s && s.items[0].t === '代車 午後返却', s && s.items);
  await page.evaluate(() => document.querySelector('[data-memoqitem="2"] [data-memoqdel]').click()); await page.waitForTimeout(200);
  s = await qm();
  t('✕ で消える', !!s && s.items.length === 2 && s.items.map(x => x.t).join('|') === '代車 午後返却|オイル交換', s && s.items);
  if (process.env.SHOT2) await page.screenshot({ path: process.env.SHOT2 });
  // 設定中は外（暗い所）を押しても閉じない
  await page.mouse.click(8, 450); await page.waitForTimeout(250);
  t('設定中は外を押しても閉じない', ((await qm()) || {}).mode === 'edit');
  // ✕ はたずねる。やめたら閉じない
  dlgMode = 'dismiss'; dlgs.length = 0;
  await page.click('[data-memoqclose]'); await page.waitForTimeout(250);
  t('★編集中に ✕ を押すとたずねる・やめたら開いたまま', dlgs.length === 1 && /保存せずに閉じますか/.test(dlgs[0]) && ((await qm()) || {}).mode === 'edit', dlgs);
  dlgMode = 'accept';
  await page.click('[data-memoqcancel]'); await page.waitForTimeout(250);
  s = await qm();
  t('「やめる」で元の2つに戻る（選ぶ形）', !!s && s.mode === 'pick' && s.items.map(x => x.t).join('|') === '代車は午後返却|部品待ち', s);
  t('★サーバーは1文字も変わっていない', JSON.stringify(await srvItems()) === JSON.stringify(seed[STOR + 'memoItems']), await srvItems());

  head('④ ⚙ で足して保存 → ほかの項目と同じように選べる');
  await page.click('[data-memoqgear]'); await page.waitForTimeout(250);
  await page.fill('[data-memoqnewl]', 'お客様へ連絡済み');   // ★「追加する」を押さずに保存（押し忘れ）
  await page.click('[data-memoqsave]');
  await page.waitForTimeout(2500);
  const sv = await srvItems();
  t('★保存される（3つ・打ちかけも足される）', Array.isArray(sv) && sv.length === 3 && sv[2].label === 'お客様へ連絡済み' && sv[2].text === 'お客様へ連絡済み', sv);
  t('前からの項目は消えない・古い形にもボタンの字が付く', Array.isArray(sv) && sv[0].id === 'q1' && sv[0].text === '代車は午後返却' && sv[0].label === '代車は午後返却' && sv[1].id === 'q2' && sv[1].text === '部品の入荷待ちです', sv);
  s = await qm();
  t('保存の後は選ぶ形に戻り、3つ出る', !!s && s.mode === 'pick' && s.items.length === 3 && s.items[2].t === 'お客様へ連絡済み', s);
  t('打ちかけの備考は残っている', (await ta()) === '代車は午後返却', await ta());
  await page.click('[data-memoqitem="2"]'); await page.waitForTimeout(250);
  t('足した項目を押すと内容に入る', (await ta()) === '代車は午後返却\nお客様へ連絡済み', await ta());
  await page.click('[data-memoqdone]'); await page.waitForTimeout(300);
  t('「閉じる」で備考の窓に戻る', (await qm()) === null && (await ta()) === '代車は午後返却\nお客様へ連絡済み');
  t('ボタンの数が3になる', await page.evaluate(() => /3/.test((document.querySelector('[data-memoquick]') || {}).innerText || '')));
  // 選ぶ形の時は、外を押すと閉じる
  await page.click('[data-memoquick]'); await page.waitForTimeout(300);
  await page.mouse.click(8, 450); await page.waitForTimeout(300);
  t('選ぶ形の時は外を押すと閉じる（備考の窓は開いたまま）', (await qm()) === null && (await ta()) === '代車は午後返却\nお客様へ連絡済み');

  head('⑤ 備考を保存 → 開き直すと、入っている行に ✓');
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.trim() === '✓ 保存' && e.offsetParent !== null); if (b) b.click(); });
  await page.waitForTimeout(2500);
  const memo = await page.evaluate(k => JSON.parse(JSON.stringify(window.__fakeFb.get(k) || null)), STOR + 'honten-memo');
  t('備考が保存される（2行・担当者つき）', !!memo && Array.isArray(memo[DK]) && memo[DK].length === 1 && memo[DK][0].content === '代車は午後返却\nお客様へ連絡済み' && memo[DK][0].by === '江川京志', memo);
  await page.evaluate(() => { const d = [...document.querySelectorAll('div')].filter(e => /代車は午後返却/.test(e.innerText) && e.offsetParent !== null && getComputedStyle(e).cursor === 'pointer'); if (d.length) d[d.length - 1].click(); });
  await page.waitForTimeout(700);
  t('保存した備考を開き直せる', (await ta()) === '代車は午後返却\nお客様へ連絡済み', await ta());
  await page.click('[data-memoquick]'); await page.waitForTimeout(300);
  s = await qm();
  t('入っている行の項目に ✓ が付いている', !!s && s.items.map(x => x.on).join('') === '101', s && s.items);
  await page.click('[data-memoqdone]'); await page.waitForTimeout(200);

  t('JSエラーなし', errs.length === 0, errs.slice(0, 3));
  await ctx.close(); await browser.close(); server.close();
  console.log(String.fromCharCode(10) + `結果: ${pass} PASS / ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})();

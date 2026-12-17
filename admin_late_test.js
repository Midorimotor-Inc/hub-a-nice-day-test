// 管理者の名簿が後から届いた時も、ダッシュボードに管理者の道具が出る（v3.168.1・2026-12-17）
//   きっかけ：三田店の管理者が、ダッシュボードから「休業日の設定」を開けなかった。
//   名簿（HUB_ADMIN_NAMES）はただの変数で、届いても画面は描き直されない。ダッシュボードを別タブで開いた時は
//   描き直すきっかけが無く、管理者なのに「設定・道具」が出ないままになっていた。
//   ① はじめから管理者 → 道具が5つ出る
//   ② 名簿が後から届く（はじめは管理者でない）→ 何も押さなくても、数秒で道具が出る
//   ③ 三田店の管理者が「休業日の設定」を開いて日を入れる → 三田店の分だけ保存される
//   ④ 管理者から外れた → 道具が消える
//   ③-2 「設定する店」を本店に切り替えて日を入れる → 本店の分だけ保存される（v3.169.0。別タブのダッシュボードは
//        いつも自分の所属の店で開くので、それまでは三田店の管理者が本店の休業日を入れる道が無かった）
//   ⑤ 管理者でない人には出ない／ファイルの中身
//   ★名前は架空。保存先はにせ物（本物には触れない）。  実行: node admin_late_test.js
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const DIR = __dirname, PORT = 8609, STOR = 'hub-v8-dev-';
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); } };
const head = s => console.log('\n■ ' + s);
const SRC = fs.readFileSync(path.join(DIR, 'index_dev.html'), 'utf8');
const FAKE_FB = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
const ME = { email: 'sanda-admin@example.com', fbuid: 'uid_sa', uid: 's77', name: '試験三田', store: 'sanda' };
const ALL = ['staff', 'holiday', 'restore', 'works', 'offline'];
// ★登録の印（isAdmin）は付けない＝「登録の後で管理者になった人」と同じ。名簿だけが頼りの形で試す
const init = ([me, stor, role]) => {
  localStorage.setItem('__fakeFbUser', JSON.stringify({ email: me.email, uid: me.fbuid }));
  const st = JSON.parse(localStorage.getItem('__fakeFbStore') || '{}');
  if (!sessionStorage.getItem('__seeded')) {
    st['meta/allowed'] = { [me.email.replace(/\./g, ',')]: { email: me.email, name: me.name, store: me.store, uid: me.uid, role, active: true, kind: 'staff' } };
    st['devices/dev1'] = { env: stor, e: me.email, n: me.name, names: [me.name], s: me.store, k: 'own', l: '', ua: 't', at: 1, last: Date.now(), dev: 0 };
    localStorage.setItem('__fakeFbStore', JSON.stringify(st));
    localStorage.setItem(stor + 'auth-devid', 'dev1');
    localStorage.setItem(stor + 'auth-mine', JSON.stringify([{ uid: me.uid, name: me.name, store: me.store, email: me.email, isDevice: false, isAdmin: false }]));
    localStorage.setItem(stor + 'auth-kind', 'own');
    sessionStorage.setItem('__seeded', '1');
  }
};
const seed = { [STOR + 'insp']: {}, [STOR + 'honten-sched']: {}, [STOR + 'sanda-sched']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'h1', name: '試験本店', myNumber: 1, badge: 'sales', store: 'honten' }],
  [STOR + 'sanda-staff-v2']: [{ uid: 's77', name: '試験三田', myNumber: 77, badge: 'sales', store: 'sanda', sysUse: true }],
  [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {},
  [STOR + 'sanda-cdow-v2']: [3], [STOR + 'sanda-cdate']: ['2026-08-13'], [STOR + 'honten-cdow']: [], [STOR + 'honten-cdate']: ['2026-08-12'], [STOR + 'override-open']: [] };

(async () => {
  head('⓪ ファイルの中身');
  t('名簿が変わったら描き直す作りがある（AppInner）', /const hubAdminSig=\(\)=>/.test(SRC) && /if\(hubAdminSig\(\)!==adminSigRef\.current\) setAdminTick\(x=>x\+1\);/.test(SRC));
  t('★通信はしない（見比べる所に fetch・Firestore の読み出しが無い）', (() => { const a = SRC.indexOf('const hubAdminSig=()=>'), b = SRC.indexOf('const [showAuthAdd,setShowAuthAdd]'); const m = SRC.slice(a, b); return a > 0 && b > a && !/fetch\(|sGet\(|fbDoc\(|onSnapshot|\.get\(\)/.test(m); })());
  t('ダッシュボードの管理者の判定は今までどおり canRestore', /canAdmin=\{canRestore\(currentUser\)\}/.test(SRC));
  t('休業日の設定に「設定する店」がある（選んだ店の分を渡す・閉じたら元に戻す）', /data-holstore=\{s\.id\}/.test(SRC) && /stores=\{STORES\} storeId=\{holStore\|\|vsId\} onStore=\{setHolStore\}/.test(SRC) && /onClose=\{\(\)=>\{setShowHoliday\(false\);setHolStore\(null\);\}\}/.test(SRC));
  t('★休業日の設定を開く所は、管理者の道具の1か所だけ', (SRC.match(/setShowHoliday\(true\)/g) || []).length === 1);

  const server = http.createServer((req, res) => { const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    fs.readFile(path.join(DIR, p), (e, d) => { if (e) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, p.endsWith('.html') ? { 'Content-Type': 'text/html; charset=utf-8' } : {}); res.end(d); }); });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const errs = [];
  const open = async role => {
    const ctx = await browser.newContext({ viewport: { width: 1500, height: 980 } });
    await ctx.addInitScript(init, [ME, STOR, role]);
    await ctx.route('https://www.gstatic.com/firebasejs/**', route => { const u = route.request().url();
      const extra = '\n(function(){ const s=' + JSON.stringify(seed) + '; for (const k in s) if (window.__fakeFb.get(k) == null) window.__fakeFb.set(k, s[k]); })();';
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: (u.indexOf('firebase-app-compat') >= 0) ? FAKE_FB + extra : '' }); });
    await ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
    const page = await ctx.newPage(); page.on('pageerror', e => errs.push(String(e))); page.on('dialog', d => d.accept('').catch(() => {}));
    const clickText = s => page.evaluate(x => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes(x) && e.offsetParent !== null); if (b) { b.click(); return true; } return false; }, s);
    await page.goto('http://localhost:' + PORT + '/index_dev.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.body.innerText.includes('試験三田'), null, { timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(2500);
    await clickText('試験三田'); await clickText('でログイン'); await page.waitForTimeout(1500); await clickText('このまま使う'); await page.waitForTimeout(1000);
    // スケジュールの「ダッシュボード」を押す → 別タブで開く（本物と同じ流れ）
    const [pop] = await Promise.all([ctx.waitForEvent('page', { timeout: 15000 }).catch(() => null), page.click('[data-dashnav]')]);
    const dp = pop || page; if (pop) { pop.on('pageerror', e => errs.push('dash:' + e)); pop.on('dialog', d => d.accept('').catch(() => {})); await pop.waitForLoadState('domcontentloaded'); }
    await dp.waitForFunction(() => !!document.querySelector('[data-dashtool]'), null, { timeout: 25000 }).catch(() => {});
    return { ctx, page, dp, popup: !!pop };
  };
  const tools = dp => dp.evaluate(() => [...document.querySelectorAll('[data-dashtool]')].map(e => e.getAttribute('data-dashtool')));
  const setRole = (dp, role) => dp.evaluate(([me, role]) => { const k = me.email.replace(/\./g, ','); window.__fakeFb.set('allowed', { [k]: { email: me.email, name: me.name, store: me.store, uid: me.uid, role, active: true, kind: 'staff' } }, 'meta'); }, [ME, role]);

  head('① はじめから管理者（登録の印は無い＝名簿だけが頼り）');
  let o = await open('admin');
  t('ダッシュボードは別タブで開く', o.popup);
  await o.dp.waitForTimeout(4000);
  t('★道具が5つ出る（スタッフ管理・休業日の設定・データ復旧・主作業の設定・控え）', (await tools(o.dp)).join(',') === ALL.join(','), await tools(o.dp));
  await o.ctx.close();

  head('② 名簿が後から届く（ダッシュボードが落ち着いた後で、管理者になった）');
  o = await open('staff');
  await o.dp.waitForTimeout(5000);
  t('管理者でない間は、控えだけ', (await tools(o.dp)).join(',') === 'offline', await tools(o.dp));
  await setRole(o.dp, 'admin');
  await o.dp.waitForTimeout(600);
  t('（名簿は届いた＝判定は「管理者」になっている）', await o.dp.evaluate(() => { try { return canRestore(JSON.parse(sessionStorage.getItem('hub_currentUser'))) === true; } catch (e) { return String(e); } }));
  await o.dp.waitForTimeout(4500);
  t('★何も押さなくても、数秒で道具が5つ出る（前は出ないままだった）', (await tools(o.dp)).join(',') === ALL.join(','), await tools(o.dp));

  head('③ 三田店の管理者が「休業日の設定」を開いて日を入れる');
  await o.dp.evaluate(() => { const d = document.querySelector('[data-dashtool="holiday"]'); if (d) d.click(); });
  await o.dp.waitForTimeout(800);
  t('★「休業日の設定」が開く', await o.dp.evaluate(() => { const b = document.querySelector('.modal-box'); return !!b && b.innerText.indexOf('休業日設定') >= 0 && b.innerText.indexOf('毎週の定休曜日') >= 0; }));
  const st = k => o.dp.evaluate(k => window.__fakeFb.get(k), k);
  // 次の月で、火曜・水曜（第2火曜と三田店の定休）でない最初の日を押す
  await (await o.dp.evaluateHandle(() => { const box = document.querySelector('.modal-box'); const m = [...box.querySelectorAll('span')].find(e => /^\d{4}年\d+月$/.test(e.innerText.trim())); return m.nextElementSibling; })).asElement().click();
  await o.dp.waitForTimeout(400);
  const ym = await o.dp.evaluate(() => { const box = document.querySelector('.modal-box'); const m = [...box.querySelectorAll('span')].find(e => /^\d{4}年\d+月$/.test(e.innerText.trim())); const r = m.innerText.match(/(\d{4})年(\d+)月/); return [+r[1], +r[2]]; });
  let day = 1; while ([2, 3].indexOf(new Date(ym[0], ym[1] - 1, day).getDay()) >= 0) day++;
  const ds = ym[0] + '-' + String(ym[1]).padStart(2, '0') + '-' + String(day).padStart(2, '0');
  const cell = await (await o.dp.evaluateHandle(d => { const box = document.querySelector('.modal-box'); const sp = [...box.querySelectorAll('span')].find(e => e.innerText.trim() === String(d) && e.parentElement && e.parentElement.style.minHeight === '36px'); return sp ? sp.parentElement : null; }, day)).asElement();
  await cell.click(); await o.dp.waitForTimeout(1800);
  const sAfter = await st(STOR + 'sanda-cdate'), hAfter = await st(STOR + 'honten-cdate');
  t('★押した日が、三田店の休業日に保存される', Array.isArray(sAfter) && sAfter.indexOf(ds) >= 0 && sAfter.indexOf('2026-08-13') >= 0, [ds, sAfter]);
  t('★本店の休業日は変わらない', JSON.stringify(hAfter) === JSON.stringify(['2026-08-12']), hAfter);
  t('マスに「休」と出る', (await cell.innerText()).indexOf('休') >= 0, await cell.innerText());
  head('③-2 「設定する店」を本店に切り替える（三田店の管理者が、本店の休業日を入れる）');
  const hs = () => o.dp.evaluate(() => [...document.querySelectorAll('[data-holstore]')].map(e => e.getAttribute('data-holstore') + ':' + e.getAttribute('data-holstoreon')).join(','));
  const cellOf = async d => (await o.dp.evaluateHandle(d => { const box = document.querySelector('.modal-box'); const sp = [...box.querySelectorAll('span')].find(e => e.innerText.trim() === String(d) && e.parentElement && e.parentElement.style.minHeight === '36px'); return sp ? sp.parentElement : null; }, d)).asElement();
  t('★店のボタンが2つ出て、はじめは自分の所属の店（三田店）', (await hs()) === 'honten:0,sanda:1', await hs());
  await o.dp.click('[data-holstore="honten"]'); await o.dp.waitForTimeout(500);
  t('★本店を押すと、本店に切り替わる', (await hs()) === 'honten:1,sanda:0' && (await o.dp.evaluate(() => document.querySelector('[data-holstorenote]').innerText)).indexOf('本店') >= 0, await hs());
  t('さっき三田店に入れた日は、本店の表では「休」になっていない', (await (await cellOf(day)).innerText()).indexOf('休') < 0, await (await cellOf(day)).innerText());
  t('三田店の定休（水曜）は、本店の表では選ばれていない', await o.dp.evaluate(() => { const box = document.querySelector('.modal-box'); const b = [...box.querySelectorAll('button')].find(e => e.innerText.trim() === '水'); return !!b && b.style.background === 'white'; }));
  let day2 = day + 1; while ([2, 3].indexOf(new Date(ym[0], ym[1] - 1, day2).getDay()) >= 0) day2++;
  const ds2 = ym[0] + '-' + String(ym[1]).padStart(2, '0') + '-' + String(day2).padStart(2, '0');
  await (await cellOf(day2)).click(); await o.dp.waitForTimeout(1800);
  const sAfter2 = await st(STOR + 'sanda-cdate'), hAfter2 = await st(STOR + 'honten-cdate');
  t('★押した日が、本店の休業日に保存される（前からの日も残る）', Array.isArray(hAfter2) && hAfter2.indexOf(ds2) >= 0 && hAfter2.indexOf('2026-08-12') >= 0 && hAfter2.length === 2, [ds2, hAfter2]);
  t('★三田店の休業日は変わらない', JSON.stringify(sAfter2) === JSON.stringify(sAfter), sAfter2);
  await o.dp.evaluate(() => { const box = document.querySelector('.modal-box'); const b = [...box.querySelectorAll('button')].find(e => e.innerText.trim() === '木'); if (b) b.click(); }); await o.dp.waitForTimeout(1800);
  t('★定休の曜日も本店の分だけ変わる（三田店は水曜のまま）', JSON.stringify(await st(STOR + 'honten-cdow')) === '[4]' && JSON.stringify(await st(STOR + 'sanda-cdow-v2')) === '[3]', [await st(STOR + 'honten-cdow'), await st(STOR + 'sanda-cdow-v2')]);
  await o.dp.click('[data-holstore="sanda"]'); await o.dp.waitForTimeout(500);
  t('三田店に戻すと、三田店に入れた日が「休」で出る・本店に入れた日は出ない', (await (await cellOf(day)).innerText()).indexOf('休') >= 0 && (await (await cellOf(day2)).innerText()).indexOf('休') < 0);
  await o.dp.click('[data-holstore="honten"]'); await o.dp.waitForTimeout(300);
  if (process.env.SHOT) await o.dp.screenshot({ path: process.env.SHOT });
  await o.dp.evaluate(() => { const b = [...document.querySelectorAll('.modal-box button')].pop(); if (b) b.click(); }); await o.dp.waitForTimeout(500);
  await o.dp.evaluate(() => { const d = document.querySelector('[data-dashtool="holiday"]'); if (d) d.click(); }); await o.dp.waitForTimeout(700);
  t('閉じて開き直すと、また自分の所属の店（三田店）から', (await hs()) === 'honten:0,sanda:1', await hs());
  await o.dp.evaluate(() => { const b = [...document.querySelectorAll('.modal-box button')].pop(); if (b) b.click(); }); await o.dp.waitForTimeout(500);
  t('ダッシュボードの見出しの店は変わっていない（見ている店は動かさない）', await o.dp.evaluate(() => !document.querySelector('.modal-box')));

  head('④ 管理者から外れた');
  await setRole(o.dp, 'staff');
  await o.dp.waitForTimeout(5000);
  t('★数秒で、管理者の道具が消える（控えだけになる）', (await tools(o.dp)).join(',') === 'offline', await tools(o.dp));
  await o.ctx.close();

  head('⑤ 管理者でない人');
  o = await open('staff');
  await o.dp.waitForTimeout(7000);
  t('ずっと控えだけ（管理者の道具は出ない）', (await tools(o.dp)).join(',') === 'offline', await tools(o.dp));
  await o.ctx.close();
  t('JSエラーなし', errs.length === 0, errs.slice(0, 3));

  await browser.close(); server.close();
  console.log('\n' + (fail ? '❌ FAIL' : '✅ PASS') + '  成功 ' + pass + ' / 失敗 ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });

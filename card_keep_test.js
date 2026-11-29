// 新しい予約カード（まだ保存していない）の打ちかけを守る検査（v3.140.2・2026-11-29 ユーザー要望）
//   「予約カードから違うところでクリックすると予約カードが消えてしまいます。さっきまで編集していた
//    予約カードが消えてしまう」「✕やキャンセルを押す時に、編集中ですが閉じますか、という問いを」
//   「一度保存したものに関しては今まで通りで」
//   ここで見ること：
//     ① 新しいカード：カードの外を押しても閉じない（何も入れていなくても／入れていても）
//     ② 新しいカード：欄の字をなぞって外で離しても閉じない（これも「外のクリック」になる）
//     ③ 新しいカード：何か入れてある時の ✕・キャンセルは たずねる／やめれば残る／OK なら閉じる
//     ④ 新しいカード：何も入れていない時の ✕ は たずねずに閉じる
//     ⑤ 保存済みの予約：今までどおり（外を押せば閉じる・✕ でたずねない）
//     ⑥ 整備（一般予約）の新しいカードも同じ
//   ★お名前はすべて架空。Firestore にはつながない。
//   実行: node card_keep_test.js   （HTML=<別のファイル> で対象を差し替えられる）
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const DIR = __dirname, PORT = 8553, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10);
const F_PC = process.env.HTML ? path.resolve(process.env.HTML) : path.join(DIR, 'index_dev.html');
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); } };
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
  localStorage.setItem(stor + 'auth-mine', JSON.stringify([{ uid: me.uid, name: me.name, store: me.store, email: me.email }]));
  localStorage.setItem(stor + 'auth-kind', 'own');
  try { sessionStorage.setItem('hub_currentUser', JSON.stringify({ uid: me.uid, name: me.name, store: { id: me.store }, role: me.role, email: me.email })); } catch (e) {}
};
const N = new Date();
const DK0 = N.getFullYear() + '-' + (N.getMonth() + 1) + '-' + N.getDate();
const seed = {
  [STOR + 'insp']: { [DK0]: [{ name: '保存済み 一郎', carType: 'タント', no: '1111', course: 2, time: '09:00', store: 'honten', seq: 1, bookingStatus: 'confirmed' }] },
  [STOR + 'insp-arch']: {},
  [STOR + 'honten-sched']: { [DK0]: { '09:00': { name: '整備済み 二郎', carType: 'ワゴンR', no: '', work: 'B', qkind: [], staff: '江川京志', store: 'honten', bookingStatus: 'new', at: 1, id: 1 } } },
  [STOR + 'sanda-sched']: {},
  [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, badge: 'bodywork', store: 'honten' }],
  [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-cars']: [], [STOR + 'sanda-cars']: [], [STOR + 'rentalcars']: [],
  [STOR + 'honten-lres']: {}, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {},
  [STOR + 'custbk']: {}, [STOR + 'cust-updates']: [],
  [STOR + 'honten-cdow']: [], [STOR + 'honten-cdate']: [],
};

(async () => {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p.endsWith('.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fs.readFileSync(p === 'index_dev.html' ? F_PC : path.join(DIR, p), 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return;
    }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200); res.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
  await ctx.addInitScript(signedInInit, [ME, STOR]);
  ctx.route('https://www.gstatic.com/firebasejs/**', route => {
    const u = route.request().url();
    const extra = NL + '(function(){ const s=' + JSON.stringify(seed) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();';
    return route.fulfill({ status: 200, contentType: 'application/javascript', body: (u.indexOf('firebase-app-compat') >= 0) ? FAKE_FB + extra : '' });
  });
  ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  const dialogs = []; let dlgMode = 'accept';
  page.on('dialog', async d => { dialogs.push(d.message()); if (dlgMode === 'dismiss') await d.dismiss().catch(() => {}); else await d.accept().catch(() => {}); });
  const see = async (s, ms = 25000) => { try { await page.waitForFunction(x => document.body.innerText.includes(x), s, { timeout: ms }); return true; } catch (e) { return false; } };
  const click = s => page.evaluate(x => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes(x) && e.offsetParent !== null); if (b) { b.click(); return true; } return false; }, s);

  await page.goto('http://localhost:' + PORT + '/index_dev.html', { waitUntil: 'domcontentloaded' });
  await see(ME.name); await click(ME.name); await click('でログイン');
  await see('スケジュール');
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.textContent.includes('スケジュール') && e.offsetParent !== null && e.textContent.replace(/\s/g, '').length < 12); if (b) b.click(); });
  await page.waitForTimeout(1600);
  t('1日表示に今日の予約が出る', await see('保存済み', 10000));

  const cardOpen = () => page.evaluate(() => !!document.querySelector('.booking-modal-inner'));
  const overlayKind = () => page.evaluate(() => { const e = document.querySelector('[data-bmoverlay]'); return e ? e.getAttribute('data-bmoverlay') : null; });
  const nameInput = () => page.locator('.booking-modal-inner input[placeholder="お客様名"]').first();
  const nameVal = async () => { try { return await nameInput().inputValue({ timeout: 3000 }); } catch (e) { return null; } };
  const outside = async () => { await page.mouse.click(1350, 520); await page.waitForTimeout(700); };
  const pressX = async () => { await page.evaluate(() => { const b = document.querySelector('.booking-modal-inner [data-bmx]'); if (b) b.click(); }); await page.waitForTimeout(700); };
  const pressCancel = async () => { await page.evaluate(() => { const b = document.querySelector('.booking-modal-inner [data-bmcancel]'); if (b) b.click(); }); await page.waitForTimeout(700); };
  const openNewInsp = async () => {
    await page.evaluate(() => { const td = [...document.querySelectorAll('td')].find(e => /クリックして追加/.test(e.innerText) && e.offsetParent !== null); if (td) td.click(); });
    await page.waitForTimeout(1100);
    return cardOpen();
  };
  const inspSrv = () => page.evaluate(s => JSON.stringify(window.__fakeFb.get(s + 'insp') || {}), STOR);
  const insp0 = await inspSrv();

  // ── ① 新しい車検のカード：外を押しても閉じない ────────────────────
  head('① 新しい予約カード：カードの外を押しても閉じない');
  t('新しい車検の予約カードが開く', await openNewInsp());
  t('★新しいカードの印が付いている（data-bmoverlay="new"）', (await overlayKind()) === 'new', await overlayKind());
  dialogs.length = 0;
  await outside();
  t('★★何も入れていなくても、外を押しただけでは閉じない', await cardOpen());
  await nameInput().click(); await page.keyboard.type('山田 太郎'); await page.waitForTimeout(300);
  t('お名前を打てた', (await nameVal()) === '山田 太郎', await nameVal());
  await outside();
  t('★★入れた後に外を押しても閉じない', await cardOpen());
  t('★打ったお名前がそのまま残っている', (await nameVal()) === '山田 太郎', await nameVal());
  await outside(); await outside();
  t('★何度押しても閉じない', await cardOpen());
  t('★外を押した時は何もたずねない（黙って残る）', dialogs.length === 0, dialogs);

  head('② 欄の字をなぞって、カードの外で離しても閉じない');
  const bb = await nameInput().boundingBox();
  if (bb) {
    await page.mouse.move(bb.x + bb.width - 12, bb.y + bb.height / 2);
    await page.mouse.down(); await page.mouse.move(900, 400, { steps: 6 }); await page.mouse.move(1350, 420, { steps: 6 }); await page.mouse.up();
    await page.waitForTimeout(700);
  }
  t('★★なぞって外で離しても閉じない', !!bb && await cardOpen());
  t('★お名前もそのまま', (await nameVal()) === '山田 太郎', await nameVal());

  head('③ 何か入れてある時の ✕・キャンセルは たずねる');
  dlgMode = 'dismiss'; dialogs.length = 0;
  await pressX();
  t('★★✕ を押すと確認が出る', dialogs.length === 1, dialogs);
  t('★確認に「編集中」「保存せずに閉じますか」と書いてある', /編集中/.test(dialogs[0] || '') && /保存せずに閉じますか/.test(dialogs[0] || ''), dialogs[0]);
  t('★やめたらカードは残る', await cardOpen());
  t('★打ったお名前もそのまま', (await nameVal()) === '山田 太郎', await nameVal());
  dialogs.length = 0;
  await pressCancel();
  t('★★キャンセルを押しても確認が出る', dialogs.length === 1, dialogs);
  t('★やめたらカードは残る', await cardOpen());
  dlgMode = 'accept'; dialogs.length = 0;
  await pressX();
  t('★確認で OK なら閉じる', dialogs.length === 1 && !(await cardOpen()), dialogs);
  t('★閉じただけ＝スケジュールには何も書いていない', (await inspSrv()) === insp0);

  head('④ 何も入れていない新しいカードは、たずねずに閉じる');
  t('もう一度、新しいカードを開ける', await openNewInsp());
  t('★開き直したカードは空（前の打ちかけが残っていない）', (await nameVal()) === '', await nameVal());
  dialogs.length = 0;
  await pressX();
  t('★★何も入れていなければ ✕ でそのまま閉じる（たずねない）', dialogs.length === 0 && !(await cardOpen()), dialogs);
  t('もう一度開ける', await openNewInsp());
  dialogs.length = 0;
  await pressCancel();
  t('★キャンセルも同じ（たずねずに閉じる）', dialogs.length === 0 && !(await cardOpen()), dialogs);

  head('⑤ 保存済みの予約は今までどおり');
  const openSaved = async () => {
    await page.evaluate(() => {
      const r = [...document.querySelectorAll('tr')].find(x => !x.hasAttribute('data-cxband') && x.innerText.indexOf('タント') >= 0);
      if (!r) return; const tds = [...r.querySelectorAll('td')];
      const td = tds.find(e => getComputedStyle(e).cursor === 'pointer' && e.innerText.indexOf('保存済み') >= 0) || tds.find(e => e.innerText.indexOf('保存済み') >= 0);
      if (td) td.click();
    });
    await page.waitForTimeout(1100);
    return cardOpen();
  };
  t('保存済みの予約のカードが開く', await openSaved());
  t('★保存済みの印（data-bmoverlay="saved"）', (await overlayKind()) === 'saved', await overlayKind());
  dialogs.length = 0;
  await outside();
  t('★★外を押すと閉じる（今までどおり）', !(await cardOpen()));
  t('★たずねない', dialogs.length === 0, dialogs);
  t('もう一度開ける', await openSaved());
  await nameInput().click(); await page.keyboard.press('End'); await page.keyboard.type('様子見'); await page.waitForTimeout(300);
  dialogs.length = 0;
  await pressX();
  t('★直しかけでも ✕ はたずねずに閉じる（今までどおり）', dialogs.length === 0 && !(await cardOpen()), dialogs);
  t('★保存していないのでスケジュールは変わっていない', (await inspSrv()) === insp0);
  t('★開き直すと保存されている中身に戻っている（打ちかけを残さない）', (await openSaved()) && (await nameVal()) === '保存済み 一郎', await nameVal());
  await pressX();

  head('⑥ 整備（一般予約）の新しいカードも同じ');
  const openNewSched = async () => {
    const ok = await page.evaluate(() => {
      const tr = [...document.querySelectorAll('tr')].find(r => /15:00/.test(r.innerText) && !/整備済み/.test(r.innerText) && r.offsetParent !== null);
      if (tr) { tr.click(); return 'row'; }
      const b = [...document.querySelectorAll('button')].find(e => /予定を追加/.test(e.innerText) && e.offsetParent !== null);
      if (b) { b.click(); return 'btn'; } return '';
    });
    await page.waitForTimeout(1100);
    return ok && await cardOpen();
  };
  t('新しい整備の予約カードが開く', !!(await openNewSched()));
  t('一般予約カードである', await page.evaluate(() => /一般予約カード/.test((document.querySelector('.booking-modal-inner') || {}).innerText || '')));
  t('★新しいカードの印', (await overlayKind()) === 'new', await overlayKind());
  await nameInput().click(); await page.keyboard.type('整備 花子'); await page.waitForTimeout(300);
  await outside();
  t('★★外を押しても閉じない', await cardOpen());
  t('★お名前が残っている', (await nameVal()) === '整備 花子', await nameVal());
  dlgMode = 'dismiss'; dialogs.length = 0;
  await pressCancel();
  t('★キャンセルで確認が出て、やめれば残る', dialogs.length === 1 && await cardOpen(), dialogs);
  dlgMode = 'accept'; dialogs.length = 0;
  await pressCancel();
  t('★OK なら閉じる', dialogs.length === 1 && !(await cardOpen()), dialogs);

  head('⑦ 中身の見張り');
  const SRC = fs.readFileSync(F_PC, 'utf8');
  const iBm = SRC.indexOf('const BookingModal=memo((');
  const BM = SRC.slice(iBm, SRC.indexOf('const DashRow', iBm) > 0 ? SRC.indexOf('const DashRow', iBm) : iBm + 140000);
  t('★カードの外の onClick は bmOutside（onClose をじかに付けていない）', /data-bmoverlay=\{isNew\?'new':'saved'\}[^>]*onClick=\{bmOutside\}/.test(BM));
  t('★新しいカードは bmOutside で何もしない', BM.indexOf("const bmOutside=()=>{ if(isNew)return; onClose(); };") >= 0);
  t('★✕ とキャンセルは bmAskClose', (BM.match(/onClick=\{bmAskClose\}/g) || []).length === 2);
  t('★最初の姿を控えるのは人が開いた時だけ（ピッカーの往復で控え直さない）', BM.indexOf('if(!sameOpen){ cleanFormRef.current=bmFormKey(formData);') >= 0);

  t('JSエラーなし', errs.length === 0, errs.slice(0, 3));
  await browser.close(); server.close();
  console.log(NL + (fail === 0 ? '✅ PASS' : '❌ FAIL') + '  成功 ' + pass + ' / 失敗 ' + fail);
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error('検査が止まりました:', e); process.exit(1); });

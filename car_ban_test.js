// 代車・レンタカーの「貸出禁止」の検査（v3.141.0・2026-11-30 ユーザー決定：イ案＝日にちを決める／B案＝行ごと灰色）
//   「代車の入れ替えが近づいてきたときに、その代車を出さないようにするために、
//    代車管理から代車を出さないように設定できたら」
//   ここで見ること：
//     ① 部品（hubBan*）が PC・顧客リスト・スマホで同じ字／決まりどおりに動く
//     ② PC の代車管理：車名を押して設定する → 行が灰色・札が出る／禁止の日からあとに残っている貸出を知らせる
//     ③ PC：禁止の車へは入れ替えられない（禁止より前に返る貸出は入れ替えられる）
//     ④ PC：予約カードから代車を選ぶ時、禁止の日は選べない・禁止の日へは伸ばせない
//     ⑤ PC：解除できる／レンタカーにも設定できる
//     ⑥ 顧客リストの予約カード：禁止の日は選べない
//     ⑦ スマホ：代車タブに灰色と札／予約カードで禁止にかかる車は押せない
//   ★お名前・車はすべて架空。Firestore にはつながない。日付は今日から数える（決め打ちにしない）。
//   実行: node car_ban_test.js     （SHOT=<保存先.png> で代車管理の画面も撮れる）
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const DIR = __dirname, PORT = 8554, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10);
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
  try { sessionStorage.setItem('hub_currentUser', JSON.stringify({ uid: me.uid, name: me.name, store: { id: me.store }, role: me.role, email: me.email })); } catch (e) {}
};

// ── 日付（今日から数える） ─────────────────────────────────────────
const N0 = new Date(); N0.setHours(0, 0, 0, 0);
const D = plus => { const x = new Date(N0); x.setDate(x.getDate() + plus); return x; };
const dk = x => x.getFullYear() + '-' + (x.getMonth() + 1) + '-' + x.getDate();                       // 2026-12-5
const iso = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
const num = x => x.getFullYear() * 10000 + (x.getMonth() + 1) * 100 + x.getDate();
const md = x => (x.getMonth() + 1) + '/' + x.getDate();
const FROM = D(6);                                 // この日から貸さない
const res = (id, user, a, b) => ({ id, user, fy: D(a).getFullYear(), fm: D(a).getMonth(), fd: D(a).getDate(), ty: D(b).getFullYear(), tm: D(b).getMonth(), td: D(b).getDate(), color: '#2563eb' });
const CARS = [{ id: 1, name: 'ハスラー', num: '7074' }, { id: 2, name: 'アルト', num: '1234' }, { id: 3, name: 'ワゴンR', num: '5521' }];
const RENTALS = [{ id: 'r1', name: 'スペカス', num: '8971' }, { id: 'r2', name: 'ルーミー', num: '3300' }];
const mkSeed = (ban) => ({
  [STOR + 'insp']: { [dk(D(0))]: [{ name: '予約 四郎', carType: 'ミラ', no: '4444', course: 2, time: '09:00', store: 'honten', seq: 1, bookingStatus: 'confirmed' }] },
  [STOR + 'insp-arch']: {},
  [STOR + 'honten-sched']: {}, [STOR + 'sanda-sched']: {},
  [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, badge: 'bodywork', store: 'honten' }],
  [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-cars']: CARS, [STOR + 'sanda-cars']: [{ id: 9, name: 'ラパン', num: '999' }], [STOR + 'rentalcars']: RENTALS,
  // 移動 一郎＝禁止の日より後（入れ替え不可）／早期 二郎＝禁止より前に返る（入れ替え可）／残り 三郎＝もう入っている貸出（知らせる）
  [STOR + 'honten-lres']: { '1': { a: res(101, '移動 一郎', 8, 9), b: res(102, '早期 二郎', 2, 3) }, '2': { c: res(103, '残り 三郎', 7, 8) }, '3': {} },
  [STOR + 'sanda-lres']: { '9': {} }, [STOR + 'rres']: {},
  [STOR + 'carban']: ban || {},
  [STOR + 'custbk']: {}, [STOR + 'cust-updates']: [],
  [STOR + 'honten-cdow']: [], [STOR + 'honten-cdate']: [],
  [STOR + 'cf-index']: [{ name: '202701', count: 1 }],
  [STOR + 'cf-202701-index']: { name: '202701', chunks: 1, total: 1 },
  [STOR + 'cf-202701-chunk-0']: [{ custId: '202701__1__リスト太郎__1001', rowIdx: 1, expiry: '2027-01-20', name: 'リスト太郎', no: 1001, carType: 'ヴィッツ',
    phoneHome: '', phoneMobile: '', address: '', dm1Date: '', dm1Book: '', dm2Date: '', dm2Book: '',
    entryDate: iso(D(3)), tokuten: '-', course: null, store: 'honten', staff: '', note: '', status: 'none', bookingTime: '', linkedInspDate: '' }],
});

(async () => {
  // ── ① 部品 ─────────────────────────────────────────────────────
  head('① 部品（hubBan*）');
  const SRC = { pc: fs.readFileSync(path.join(DIR, 'index_dev.html'), 'utf8'), cu: fs.readFileSync(path.join(DIR, 'customers.html'), 'utf8'), sp: fs.readFileSync(path.join(DIR, 'mobile.html'), 'utf8') };
  const cut = s => { const a = s.indexOf('const hubBanId='); const b = s.indexOf('const hubBanMsg=', a); const e = s.indexOf(NL, b); return (a < 0 || b < 0) ? '' : s.slice(a, e).replace(/\r/g, ''); };
  const P = { pc: cut(SRC.pc), cu: cut(SRC.cu), sp: cut(SRC.sp) };
  t('★3つのファイルに部品がある', P.pc.length > 300 && P.cu.length > 300 && P.sp.length > 300, [P.pc.length, P.cu.length, P.sp.length]);
  t('★★3つは1文字も違わない', P.pc.length > 300 && P.pc === P.cu && P.pc === P.sp);
  let H = null;
  try { H = new Function(P.pc + NL + 'return {hubBanId,hubBanNum,hubBanEnd,hubBanGet,hubBanDay,hubBanBlocks,hubBanAdds,hubBanLabel,hubBanSpan,hubBanHint,hubBanMsg,HUB_BAN_EVER};')(); } catch (e) {}
  if (H) {
    // h:2＝いつまでが空（ずっと）／h:3＝期間つき（12/10〜12/20）／h:4＝おわりがはじまりより前（こわれた設定）
    const B = { 'h:2': { from: '2026-12-08', note: '12/15 入れ替え' }, 'r:r1': { from: '2026-12-20' }, 's:2': { from: 'こわれた' },
      'h:3': { from: '2026-12-10', to: '2026-12-20', note: '修理' }, 'h:4': { from: '2026-12-10', to: '2026-12-01' }, 'h:5': { from: '2026-12-10', to: '' } };
    t('印の作り方（本店 h:／三田店 s:／レンタカー r:）', H.hubBanId('loaner', 'honten', 2) === 'h:2' && H.hubBanId('loaner', 'sanda', 2) === 's:2' && H.hubBanId('rental', 'honten', 'r1') === 'r:r1');
    t('日にちを数に直す（2026-12-08 → 20261208）', H.hubBanNum(B['h:2']) === 20261208 && H.hubBanNum({ from: '2026-12-8' }) === 20261208);
    t('こわれた日にちは「設定なし」と同じ', H.hubBanGet(B, 'loaner', 'sanda', 2) === null && H.hubBanNum({}) === 0);
    t('★禁止の日より前に返る貸出は入れられる', H.hubBanBlocks(B, 'loaner', 'honten', 2, 20261205, 20261207) === false);
    t('★禁止の日ちょうどに返る貸出は入れられない', H.hubBanBlocks(B, 'loaner', 'honten', 2, 20261205, 20261208) === true);
    t('★禁止の日をまたぐ貸出は入れられない', H.hubBanBlocks(B, 'loaner', 'honten', 2, 20261205, 20261215) === true);
    t('★ほかの車・ほかの店の同じ番号には効かない', H.hubBanBlocks(B, 'loaner', 'honten', 9, 20261205, 20261215) === false && H.hubBanBlocks(B, 'rental', 'honten', 2, 20261205, 20261215) === false);
    // ── 期間つき（v3.142.0・2026-11-30 ユーザー指示「何日から何日まで」「何日からだけなら、そこからずっと」）
    t('★★「いつまで」が空なら、その日からずっと（何か月先でも禁止）', H.hubBanEnd(B['h:2']) === H.HUB_BAN_EVER && H.hubBanEnd(B['h:5']) === H.HUB_BAN_EVER
      && H.hubBanDay(B['h:2'], 20270630) === true && H.hubBanBlocks(B, 'loaner', 'honten', 2, 20280101, 20280105) === true);
    t('★★期間つき：期間の中の日は禁止（はじめの日・おわりの日も入る）', H.hubBanDay(B['h:3'], 20261210) && H.hubBanDay(B['h:3'], 20261215) && H.hubBanDay(B['h:3'], 20261220));
    t('★★期間つき：期間の前の日・後の日は禁止でない', !H.hubBanDay(B['h:3'], 20261209) && !H.hubBanDay(B['h:3'], 20261221));
    t('★期間の前に返る貸出は入れられる', H.hubBanBlocks(B, 'loaner', 'honten', 3, 20261205, 20261209) === false);
    t('★期間の後から始まる貸出は入れられる', H.hubBanBlocks(B, 'loaner', 'honten', 3, 20261221, 20261225) === false);
    t('★期間に1日でもかかる貸出は入れられない（前から／後ろから／中／またぐ）',
      H.hubBanBlocks(B, 'loaner', 'honten', 3, 20261208, 20261210) && H.hubBanBlocks(B, 'loaner', 'honten', 3, 20261220, 20261222)
      && H.hubBanBlocks(B, 'loaner', 'honten', 3, 20261212, 20261214) && H.hubBanBlocks(B, 'loaner', 'honten', 3, 20261201, 20261231));
    t('★期間の後ろの貸出を、後ろへ伸ばす → 止めない', H.hubBanAdds(B, 'loaner', 'honten', 3, 20261222, 20261223, 20261222, 20261226) === false);
    t('★期間の後ろの貸出を、前へ伸ばして期間に入る → 止める', H.hubBanAdds(B, 'loaner', 'honten', 3, 20261222, 20261223, 20261220, 20261223) === true);
    t('★期間の前の貸出を、後ろへ伸ばして期間に入る → 止める', H.hubBanAdds(B, 'loaner', 'honten', 3, 20261205, 20261207, 20261205, 20261210) === true);
    t('★おわりがはじまりより前の（こわれた）設定は「ずっと」とみなす（黙って禁止が消えない）', H.hubBanEnd(B['h:4']) === H.HUB_BAN_EVER && H.hubBanDay(B['h:4'], 20270101));
    t('★札の言葉：ずっと＝「12/8〜」／期間つき＝「12/10〜12/20」', H.hubBanSpan(B['h:2']) === '12/8〜' && H.hubBanSpan(B['h:3']) === '12/10〜12/20');
    t('★知らせの言葉：期間つきは「12/10〜12/20 の間、貸出禁止」', /12\/10〜12\/20 の間、貸出禁止/.test(H.hubBanMsg(B['h:3'], 'ワゴンR')) && /修理/.test(H.hubBanMsg(B['h:3'], 'ワゴンR')));
    t('★案内の言葉が「ずっと」と「期間つき」で違う', /もっと早い期間/.test(H.hubBanHint(B['h:2'])) && /別の期間/.test(H.hubBanHint(B['h:3'])) && !/もっと早い/.test(H.hubBanHint(B['h:3'])));
    t('★伸ばして禁止の日を足す → 止める', H.hubBanAdds(B, 'loaner', 'honten', 2, 20261205, 20261206, 20261205, 20261208) === true);
    t('★禁止の中の貸出を縮める → 止めない', H.hubBanAdds(B, 'loaner', 'honten', 2, 20261209, 20261212, 20261209, 20261210) === false);
    t('★禁止の中の貸出を前へ伸ばす（禁止の日を足す）→ 止める', H.hubBanAdds(B, 'loaner', 'honten', 2, 20261210, 20261212, 20261209, 20261212) === true);
    t('★禁止より前の所だけ伸ばす → 止めない', H.hubBanAdds(B, 'loaner', 'honten', 2, 20261204, 20261205, 20261203, 20261206) === false);
    t('★そのまま（お名前だけ直す）→ 止めない', H.hubBanAdds(B, 'loaner', 'honten', 2, 20261209, 20261212, 20261209, 20261212) === false);
    t('知らせの言葉に 日にち・メモ が入る', /12\/8 から貸出禁止/.test(H.hubBanMsg(B['h:2'], 'アルト')) && /12\/15 入れ替え/.test(H.hubBanMsg(B['h:2'], 'アルト')));
  } else t('部品を取り出して動かせる', false, P.pc.slice(0, 100));
  t('★時点保存のキーの表に carban がある（PC・スマホ・点検の道具）', ["index_dev.html", "mobile.html", "fb_snap_keycheck.js"].every(f => /SNAP_KEYS_COMMON = \[[^\]]*'carban'/.test(fs.readFileSync(path.join(DIR, f), 'utf8'))));
  // v3.149.0：carban の後ろに、整備の保管箱の索引2つを足した（並びの最後ではなくなった）。受け取りの並び（cban）も合っているかを見る
  t('★スマホの読むキーに carban がある', /STOR\+'carban'(\];|,)/.test(SRC.sp) && /,wgroups,cban[,\]]/.test(SRC.sp));
  t('★PC の表に <select>・type=date を足していない（設定の窓）', (() => { const a = SRC.pc.indexOf('data-banmodal'); const m = SRC.pc.slice(a, a + 4200); return a > 0 && m.indexOf('<select') < 0 && m.indexOf('type="date"') < 0 && m.indexOf('inputMode') < 0; })());

  // ── ブラウザの支度 ──────────────────────────────────────────────
  const server = http.createServer((req, r2) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p.endsWith('.html')) { r2.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r2.end(fs.readFileSync(path.join(DIR, p), 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;').replace(/const AUTH_REQUIRED=(true|false);/, 'const AUTH_REQUIRED=false;')); return; }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { r2.writeHead(404); r2.end('nf'); return; } r2.writeHead(200); r2.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const mkCtx = async (opt, seed) => {
    const ctx = await browser.newContext(opt);
    await ctx.addInitScript(signedInInit, [ME, STOR]);
    ctx.route('https://www.gstatic.com/firebasejs/**', route => {
      const u = route.request().url();
      const extra = NL + '(function(){ const s=' + JSON.stringify(seed) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();';
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: (u.indexOf('firebase-app-compat') >= 0) ? FAKE_FB + extra : '' });
    });
    ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
    return ctx;
  };
  const see = async (page, s, ms = 25000) => { try { await page.waitForFunction(x => document.body.innerText.includes(x), s, { timeout: ms }); return true; } catch (e) { return false; } };
  const click = (page, s) => page.evaluate(x => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes(x) && e.offsetParent !== null); if (b) { b.click(); return true; } return false; }, s);
  const fb = (page, k) => page.evaluate(x => { let v = null; try { v = window.__fakeFb.get(x); } catch (e) {} return JSON.parse(JSON.stringify(v == null ? null : v)); }, STOR + k);

  // ── ② PC：設定する ──────────────────────────────────────────────
  head('② PC の代車管理：車名を押して貸出禁止にする');
  const ctx = await mkCtx({ viewport: { width: 1700, height: 1000 } }, mkSeed());
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  const dialogs = []; page.on('dialog', async d => { dialogs.push(d.message()); await d.accept().catch(() => {}); });
  await page.goto('http://localhost:' + PORT + '/index_dev.html', { waitUntil: 'domcontentloaded' });
  await see(page, ME.name); await click(page, ME.name); await click(page, 'でログイン');
  await see(page, 'スケジュール'); await page.waitForTimeout(1500);
  const toLoaner = async () => {
    await page.evaluate(() => { const b = [...document.querySelectorAll('button,a')].find(e => e.innerText.indexOf('代車管理') >= 0 && e.offsetParent !== null); if (b) b.click(); });
    await page.waitForTimeout(1800);
  };
  await toLoaner();
  t('代車管理が開く', await see(page, 'ハスラー', 10000));
  t('★設定する前は、禁止の行も知らせも無い', await page.evaluate(() => !document.querySelector('[data-bancar]') && !document.querySelector('[data-banwarn]') && !document.querySelector('[data-banday]')));
  const pickDate = async (isoStr) => {
    await page.evaluate(() => { const b = document.querySelector('[data-banfrom] [data-datepick]'); if (b) b.click(); });
    await page.waitForTimeout(400);
    for (let i = 0; i < 14; i++) {
      const mon = await page.evaluate(() => { const e = document.querySelector('[data-mon]'); return e ? e.getAttribute('data-mon') : ''; });
      if (!mon || mon === isoStr.slice(0, 7)) break;
      await page.evaluate(dir => { const b = document.querySelector('[data-mnav="' + dir + '"]'); if (b) b.click(); }, mon < isoStr.slice(0, 7) ? 'next' : 'prev');
      await page.waitForTimeout(150);
    }
    const ok = await page.evaluate(v => { const b = document.querySelector('[data-day="' + v + '"]'); if (b) { b.click(); return true; } return false; }, isoStr);
    await page.waitForTimeout(350);
    return ok;
  };
  const openBan = async (key) => { await page.evaluate(k => { const e = document.querySelector('[data-carname="' + k + '"]'); if (e) e.click(); }, key); await page.waitForTimeout(500); return page.evaluate(() => !!document.querySelector('[data-banmodal]')); };
  t('アルトの車名を押すと設定の窓が出る', await openBan('loaner:2'));
  t('★窓にその車の名前（アルト・1234）が出る', await page.evaluate(() => { const e = document.querySelector('[data-bancarname]'); return !!e && /アルト/.test(e.innerText) && /1234/.test(e.innerText); }));
  t('★まだ設定が無い時は「解除する」を出さない', await page.evaluate(() => !document.querySelector('[data-banclear]')));
  dialogs.length = 0;
  await page.evaluate(() => { const b = document.querySelector('[data-bansave]'); if (b) b.click(); }); await page.waitForTimeout(500);
  t('★日にちを選ばずに押すと止まる（知らせが出る・保存しない）', dialogs.length === 1 && /日にちを選んで/.test(dialogs[0]) && Object.keys((await fb(page, 'carban')) || {}).length === 0, dialogs);
  t('日にち（今日から6日後）を選べる', await pickDate(iso(FROM)));
  await page.locator('[data-bannote]').fill('入れ替えの予定');
  await page.evaluate(() => { const b = document.querySelector('[data-bansave]'); if (b) b.click(); }); await page.waitForTimeout(1800);
  let ban = await fb(page, 'carban');
  t('★★保存される（h:2 に 日にち・メモ・設定した人）', !!ban && !!ban['h:2'] && ban['h:2'].from === iso(FROM) && ban['h:2'].note === '入れ替えの予定' && ban['h:2'].by === '江川京志', ban);
  t('窓が閉じる', await page.evaluate(() => !document.querySelector('[data-banmodal]')));
  const row = await page.evaluate(([fromN]) => {
    const td = document.querySelector('[data-bancar="h:2"]'); if (!td) return null;
    const tr = td.closest('tr'); const cells = [...tr.querySelectorAll('td')].slice(1);
    const ths = [...tr.closest('table').querySelectorAll('thead th[data-ldaynum]')].map(h => Number(h.getAttribute('data-ldaynum')));
    const banIdx = cells.map((c, i) => c.hasAttribute('data-banday') ? ths[i] : 0).filter(Boolean);
    const tag = td.querySelector('[data-bantag]');
    const firstBan = cells.find(c => c.hasAttribute('data-banday'));
    return { bg: getComputedStyle(td).backgroundColor, tag: tag ? tag.innerText.replace(/\s/g, '') : '', tagBg: tag ? getComputedStyle(tag).backgroundColor : '',
      nameW: Math.round(td.getBoundingClientRect().width), h: Math.round(tr.getBoundingClientRect().height),
      minBan: banIdx.length ? Math.min.apply(null, banIdx) : 0, nBan: banIdx.length, before: banIdx.filter(n => n < fromN).length,
      cellBg: firstBan ? getComputedStyle(firstBan).backgroundColor : '', others: document.querySelectorAll('[data-bancar]').length };
  }, [num(FROM)]);
  t('★★アルトの行が灰色になる（B案）', !!row && row.bg === 'rgb(211, 219, 230)', row);
  t('★赤い札に「◯/◯〜貸出禁止」と出る', !!row && row.tag.indexOf(md(FROM) + '〜貸出禁止') >= 0 && row.tagBg === 'rgb(220, 38, 38)', row);
  t('★禁止の日からあとの空きマスが灰色', !!row && row.nBan > 5 && row.cellBg === 'rgb(211, 219, 230)', row);
  t('★灰色は禁止の日ちょうどから（それより前は白いまま）', !!row && row.minBan === num(FROM) && row.before === 0, row);
  t('★車名の列の幅・行の高さは変えていない（100px・40px）', !!row && row.nameW === 100 && row.h <= 42, row);
  t('★ほかの車は灰色にならない', !!row && row.others === 1, row);
  const warn = await page.evaluate(() => { const e = document.querySelector('[data-banwarn]'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; });
  t('★★禁止の日からあとに残っている貸出を知らせる（消さない）', /残り/.test(warn) && /アルト/.test(warn) && warn.indexOf(md(FROM)) >= 0, warn);
  t('★札にも ⚠1 が付く', !!row && /⚠1/.test(row.tag), row);
  const l0 = await fb(page, 'honten-lres');
  t('★もう入っている貸出はそのまま残っている', !!(l0 && l0['2'] && l0['2'].c && l0['2'].c.user === '残り 三郎'), l0 && l0['2']);
  if (process.env.SHOT) { await page.screenshot({ path: process.env.SHOT }); }

  // ── ②-2 帯の中の文字・赤い縦線／「何月」の段／なぞると出る吹き出し（v3.143.0・2026-11-30 ユーザー決定） ──
  head('②-2 帯の中の文字（B案＋はじめに赤い線）／「何月」の段（ア案）／なぞると吹き出し');
  const band = await page.evaluate(() => {
    const td = document.querySelector('[data-bancar="h:2"]'); const tr = td.closest('tr');
    const cells = [...tr.querySelectorAll('td')].slice(1);
    const tx = [...tr.querySelectorAll('[data-bantext]')].map(e => ({ kind: e.getAttribute('data-bantext'), txt: e.innerText.replace(/\s+/g, ' ').trim(), col: getComputedStyle(e).color, at: cells.indexOf(e.closest('td')) }));
    const ln = [...tr.querySelectorAll('[data-banline]')].map(e => ({ at: cells.indexOf(e.closest('td')), bg: getComputedStyle(e).backgroundColor, w: Math.round(e.getBoundingClientRect().width) }));
    const firstBan = cells.findIndex(c => c.hasAttribute('data-banday'));
    const cell = cells[firstBan]; const rect = cell.getBoundingClientRect(); const el = document.elementFromPoint(rect.x + 20, rect.y + rect.height / 2);
    return { tx, ln, firstBan, hitTd: !!el && (el === cell || el.closest('td') === cell) && el.tagName !== 'SPAN', others: document.querySelectorAll('tr:not(:has([data-bancar])) [data-bantext]').length };
  });
  // ★種データでは、禁止の最初の日（+6）のすぐ後ろ（+7〜+8）に貸出が入っている。
  //   ＝最初の空きは1マスだけなので「🚫」、貸出の後ろから「🚫 ◯/◯ から 貸出禁止（メモ）」が出る。
  const firstTx = band.tx.find(x => x.kind === 'first' && x.txt.indexOf(md(FROM)) >= 0);
  t('★★帯の中に「◯/◯ から 貸出禁止（メモ）」と出る', !!firstTx && /から 貸出禁止/.test(firstTx.txt) && /入れ替えの予定/.test(firstTx.txt), band);
  t('★幅が1マスしか無い所は「🚫」だけに短くなる', band.tx.some(x => x.kind === 'first' && x.at === band.firstBan && x.txt === '🚫'), band.tx);
  t('★文字は灰色（B案）', !!firstTx && firstTx.col === 'rgb(71, 85, 105)', firstTx);
  t('★★長い帯は14日ごとに「貸出禁止（◯/◯〜）」をくり返す', band.tx.filter(x => x.kind === 'rep').length >= 2 && band.tx.filter(x => x.kind === 'rep').every(x => x.txt.indexOf('貸出禁止（' + md(FROM) + '〜') >= 0), band.tx);
  t('★★赤い縦線は、禁止のいちばん最初のマスに1本だけ', band.ln.length === 1 && band.ln[0].at === band.firstBan && band.ln[0].bg === 'rgb(220, 38, 38)' && band.ln[0].w === 4, band.ln);
  t('★禁止でない車には文字も線も出ない', band.others === 0, band.others);
  t('★文字の上からでもマスを押せる（文字がマウスを横取りしない）', band.hitTd, band);
  const monRow = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('[data-monthrow]')].map(tr => {
      const cells = [...tr.querySelectorAll('[data-monthcell]')];
      const tbl = tr.closest('table'); const dayThs = [...tbl.querySelectorAll('thead th[data-ldaynum],thead th[data-rdaynum]')];
      return { kind: tr.getAttribute('data-monthrow'), months: cells.map(c => c.getAttribute('data-monthcell')), txt: cells.map(c => c.innerText.replace(/\s+/g, '')),
        span: cells.reduce((s, c) => s + Number(c.getAttribute('colspan') || 1), 0), days: dayThs.length,
        fs: cells[0] ? parseFloat(getComputedStyle(cells[0]).fontSize) : 0, h: Math.round(tr.getBoundingClientRect().height),
        above: dayThs[0] ? tr.getBoundingClientRect().bottom <= dayThs[0].getBoundingClientRect().top + 1 : false,
        colW: dayThs[5] ? Math.round(dayThs[5].getBoundingClientRect().width) : 0, sticky: cells[0] && cells[0].querySelector('[data-monthlabel]') ? getComputedStyle(cells[0].querySelector('[data-monthlabel]')).position : '' };
    });
    return rows;
  });
  const mL = monRow.find(r => r.kind === 'loaner') || {}, mR = monRow.find(r => r.kind === 'rental') || {};
  t('★★代車の表の日付の上に「何月」の段がある', !!mL.months && mL.months.length >= 3 && mL.above === true, monRow);
  t('★月の名前が大きい（15px）・「2026年12月」の形', mL.fs === 15 && (mL.txt || []).every(x => /^\d{4}年\d{1,2}月$/.test(x)), mL);
  t('★月の段は日付の列とぴったり同じ幅（列の数が合う・1日44pxのまま）', mL.span === mL.days && mL.colW === 44, mL);
  t('★月の名前は横にスクロールしても左に付いてくる（sticky）', mL.sticky === 'sticky', mL.sticky);
  t('★レンタカーの表にも同じ段がある', !!mR.months && mR.months.length >= 3 && mR.span === mR.days && mR.colW === 44, mR);
  // なぞると吹き出し
  const hv = await page.evaluate(() => { for (const tr of [...document.querySelectorAll('tr')]) { const hit = [...tr.querySelectorAll('td')].find(td => (td.innerText || '').indexOf('残り') >= 0 && td.getBoundingClientRect().width > 0 && td.getBoundingClientRect().width < 60); if (hit) { const r = hit.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; } } return null; });
  if (hv) { await page.mouse.move(hv.x, hv.y); await page.waitForTimeout(500); }
  const tip = await page.evaluate(() => { const e = document.querySelector('[data-lhovertip]'); if (!e) return null; const r = e.getBoundingClientRect(); return { txt: e.innerText.replace(/\s+/g, ' '), pos: getComputedStyle(e).position, pe: getComputedStyle(e).pointerEvents, top: Math.round(r.top), left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom), vw: innerWidth, vh: innerHeight }; });
  t('★★帯をなぞると、帯のそばに吹き出しが出る（車・期間・日数・お名前）', !!tip && /アルト（1234）/.test(tip.txt) && /残り 三郎 様/.test(tip.txt) && /日間/.test(tip.txt) && tip.txt.indexOf(md(D(7))) >= 0, tip);
  t('★吹き出しは画面に対して出る・マウスの邪魔をしない・画面からはみ出さない', !!tip && tip.pos === 'fixed' && tip.pe === 'none' && tip.left >= 0 && tip.right <= tip.vw && tip.top >= 0 && tip.bottom <= tip.vh, tip);
  t('★吹き出しは帯のすぐそば（マウスの位置から150px以内）', !!tip && !!hv && Math.min(Math.abs(tip.top - hv.y), Math.abs(tip.bottom - hv.y)) < 150, { tip, hv });
  t('★★表のあいだの枠（「ここに詳細が大きく表示されます」）は無くなった', await page.evaluate(() => document.body.innerText.indexOf('ここに詳細が大きく表示') < 0));
  if (process.env.SHOT4) { await page.screenshot({ path: process.env.SHOT4 }); }
  await page.mouse.move(700, 20); await page.waitForTimeout(400);
  t('★帯から離れると吹き出しは消える', await page.evaluate(() => !document.querySelector('[data-lhovertip]')));

  // ── ②-3 貸出禁止の帯（灰色のマス）をなぞると、メモの吹き出し（v3.143.2・2026-12-01 ユーザー指示） ──
  //   「貸し出し禁止の車両について、帯の中に、コメントが入っていたら、上をなぞるとポップで出てくるように」
  head('②-3 貸出禁止の帯をなぞると、メモが吹き出しで出る');
  const banCellAt = (key, nth) => page.evaluate(([k, n]) => {
    const td = document.querySelector('[data-bancar="' + k + '"]'); if (!td) return null;
    td.scrollIntoView({ block: 'center', inline: 'nearest' });
    const nameR = td.getBoundingClientRect().right;
    const seen = () => [...td.closest('tr').querySelectorAll('td[data-banday]')].filter(c => { const r = c.getBoundingClientRect(); return r.width > 0 && r.left >= nameR && r.right < innerWidth - 20 && r.top > 0 && r.bottom < innerHeight; });
    let cs = seen();
    // ★禁止のマスが1つも画面に入っていない時は、表を横へ送って入れる（2026-12-15）。
    //   表は開いた時「本日」を決まった列に置くので、禁止のはじまり（本日＋6日）が画面の右の外になる日がある
    //   （月の中の何日かで変わる。12/11 は入っていて、12/15 は入らなかった＝検査だけが落ちた）。
    if (!cs.length) {
      const w = td.closest('[data-lhwrap]'), first = td.closest('tr').querySelector('td[data-banday]');
      if (w && first) { w.scrollLeft += Math.round(first.getBoundingClientRect().left - (nameR + 44)); cs = seen(); }
    }
    const c = cs[Math.min(n, cs.length - 1)]; if (!c) return null; const r = c.getBoundingClientRect();
    const x = Math.round(r.x + r.width / 2), y = Math.round(r.y + r.height / 2); const el = document.elementFromPoint(x, y);
    return { x, y, n: cs.length, hitTd: !!el && (el === c || el.closest('td') === c) };
  }, [key, nth]);
  const readBanTip = () => page.evaluate(() => {
    const e = document.querySelector('[data-banhovertip]'); if (!e) return null; const r = e.getBoundingClientRect();
    const n = e.querySelector('[data-banhovernote]'), s = e.querySelector('[data-banhoverspan]');
    return { kind: e.getAttribute('data-banhovertip'), txt: e.innerText.replace(/\s+/g, ' '), note: n ? n.innerText.replace(/\s+/g, ' ') : '', span: s ? s.innerText.replace(/\s+/g, ' ') : '',
      pos: getComputedStyle(e).position, pe: getComputedStyle(e).pointerEvents, top: Math.round(r.top), left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom), vw: innerWidth, vh: innerHeight };
  });
  const tblH = () => page.evaluate(() => { const td = document.querySelector('[data-bancar]'); return td ? Math.round(td.closest('table').getBoundingClientRect().height) : 0; });
  const h0 = await tblH();
  let bc = await banCellAt('h:2', 3);
  if (bc) { await page.mouse.move(bc.x, bc.y); await page.waitForTimeout(500); }
  let bt = await readBanTip();
  t('★★灰色のマスをなぞると吹き出しが出る（車・いつから・メモ）', !!bt && bt.kind === 'loaner' && /アルト（1234）/.test(bt.txt) && bt.span.indexOf(md(FROM)) >= 0 && /ずっと/.test(bt.span) && /貸出禁止/.test(bt.span) && /入れ替えの予定/.test(bt.note), bt);
  t('★設定した人も出る', !!bt && /設定した人：江川京志/.test(bt.txt), bt && bt.txt);
  t('★吹き出しは画面に対して出る・マウスの邪魔をしない・画面からはみ出さない', !!bt && bt.pos === 'fixed' && bt.pe === 'none' && bt.left >= 0 && bt.right <= bt.vw && bt.top >= 0 && bt.bottom <= bt.vh, bt);
  t('★吹き出しはなぞったマスのすぐそば（150px以内）', !!bt && !!bc && Math.min(Math.abs(bt.top - bc.y), Math.abs(bt.bottom - bc.y)) < 150, { bt, bc });
  t('★表の高さは変わらない（吹き出しが表を押し広げない）', (await tblH()) === h0, [h0, await tblH()]);
  t('★吹き出しが出ていても、マスは押せるまま', !!bc && bc.hitTd && (await banCellAt('h:2', 3)).hitTd);
  t('★貸出の帯の吹き出しは一緒に出ない', await page.evaluate(() => !document.querySelector('[data-lhovertip]')));
  if (process.env.SHOT5) { await page.screenshot({ path: process.env.SHOT5 }); }
  if (hv) { await page.mouse.move(hv.x, hv.y); await page.waitForTimeout(500); }
  t('★貸出の帯へ移ると、メモの吹き出しは消えて、貸出の吹き出しに替わる', await page.evaluate(() => !document.querySelector('[data-banhovertip]') && !!document.querySelector('[data-lhovertip]')));
  if (bc) { await page.mouse.move(bc.x, bc.y); await page.waitForTimeout(400); }
  await page.mouse.move(700, 20); await page.waitForTimeout(400);
  t('★灰色のマスから離れると吹き出しは消える', await page.evaluate(() => !document.querySelector('[data-banhovertip]') && !document.querySelector('[data-lhovertip]')));

  // ── ③ PC：入れ替え ──────────────────────────────────────────────
  head('③ 禁止の車へは入れ替えられない');
  const cellOf = (user) => page.evaluate(u => {
    for (const tr of [...document.querySelectorAll('tr')]) {
      const hit = [...tr.querySelectorAll('td')].find(td => (td.innerText || '').indexOf(u) >= 0 && td.getBoundingClientRect().width > 0 && td.getBoundingClientRect().width < 60);
      if (hit) { const r = hit.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; }
    }
    return null;
  }, user);
  const rowY = key => page.evaluate(k => { const e = document.querySelector('[data-carname="' + k + '"]'); if (!e) return null; const r = e.getBoundingClientRect(); return Math.round(r.y + r.height / 2); }, key);
  const drag = async (from, toY) => { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(from.x, from.y + 12, { steps: 3 }); await page.mouse.move(from.x, toY, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(2200); };
  let c = await cellOf('移動'), y2 = await rowY('loaner:2');
  t('帯とアルトの行が見つかる', !!c && !!y2, { c, y2 });
  dialogs.length = 0;
  if (c && y2) await drag(c, y2);
  let L = await fb(page, 'honten-lres');
  t('★★禁止の日にかかる貸出は、アルトへ入れ替えられない', !!(L && L['1'] && L['1'].a) && !Object.values((L && L['2']) || {}).some(r => r && r.user === '移動 一郎'), L);
  t('★理由が出る（◯/◯ から貸出禁止・メモ）', dialogs.some(m => /貸出禁止/.test(m) && m.indexOf(md(FROM)) >= 0 && /入れ替えの予定/.test(m)), dialogs);
  c = await cellOf('早期'); y2 = await rowY('loaner:2');
  dialogs.length = 0;
  if (c && y2) await drag(c, y2);
  L = await fb(page, 'honten-lres');
  t('★禁止より前に返ってくる貸出は、アルトへ入れ替えられる', Object.values((L && L['2']) || {}).some(r => r && r.user === '早期 二郎'), L);
  t('★その時は何も止めない（知らせなし）', !dialogs.some(m => /貸出禁止/.test(m)), dialogs);

  // ── ④ PC：予約カードから選ぶ ────────────────────────────────────
  head('④ 予約カードから代車を選ぶ時、禁止の日は選べない');
  await click(page, 'スケジュールに戻る'); await page.waitForTimeout(900);
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(el => el.textContent.includes('スケジュール') && el.offsetParent !== null && el.textContent.replace(/\s/g, '').length < 12); if (b) b.click(); });
  await page.waitForTimeout(1600);
  await page.getByText('予約 四郎', { exact: false }).last().click({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(1300);
  const went = await click(page, '選択'); await page.waitForTimeout(1800);
  t('代車を選ぶ画面が開く', !!went && await see(page, '予約カードに戻る', 8000));
  const cellXY = (key, n) => page.evaluate(([k, nn]) => {
    const td = document.querySelector('[data-carname="' + k + '"]'); if (!td) return null;
    const tr = td.closest('tr'); const ths = [...tr.closest('table').querySelectorAll('thead th[data-ldaynum]')];
    const i = ths.findIndex(h => Number(h.getAttribute('data-ldaynum')) === nn); if (i < 0) return null;
    const cell = [...tr.querySelectorAll('td')].slice(1)[i]; cell.scrollIntoView({ block: 'center', inline: 'center' });
    const r = cell.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), ban: cell.hasAttribute('data-banday'), cur: getComputedStyle(cell).cursor };
  }, [key, n]);
  const banCell = await cellXY('loaner:2', num(D(6)));
  t('★禁止の日のマスは「選べない」印（not-allowed）', !!banCell && banCell.ban && banCell.cur === 'not-allowed', banCell);
  dialogs.length = 0;
  if (banCell) { await page.mouse.move(banCell.x, banCell.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(700); }
  t('★★禁止の日を押すと、理由が出て選べない', dialogs.some(m => /貸出禁止/.test(m)) && !(await page.evaluate(() => [...document.querySelectorAll('button')].some(b => /✓ 確定/.test(b.innerText) && b.offsetParent !== null))), dialogs);
  const a4 = await cellXY('loaner:2', num(D(4)));
  const a5 = await cellXY('loaner:2', num(D(5)));
  const a7 = await cellXY('loaner:2', num(D(6)));
  dialogs.length = 0;
  if (a4 && a5 && a7) {
    const p4 = await cellXY('loaner:2', num(D(4)));
    await page.mouse.move(p4.x, p4.y); await page.mouse.down();
    await page.mouse.move(p4.x + 44, p4.y, { steps: 4 }); await page.mouse.move(p4.x + 88, p4.y, { steps: 4 }); await page.mouse.move(p4.x + 132, p4.y, { steps: 4 });
    await page.mouse.up(); await page.waitForTimeout(900);
  }
  const conf = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /✓ 確定/.test(x.innerText) && x.offsetParent !== null); return b ? b.closest('div').parentElement.innerText.replace(/\s+/g, ' ') : ''; });
  t('★禁止より前の日は選べる（確定の箱が出る）', conf.length > 0, conf);
  t('★★禁止の日へは伸びない（' + md(D(4)) + '〜' + md(D(5)) + ' で止まる）', conf.indexOf(md(D(4)) + '〜' + md(D(5))) >= 0, conf);
  await click(page, '取消'); await page.waitForTimeout(400);
  await click(page, '予約カードに戻る'); await page.waitForTimeout(900);
  await page.evaluate(() => { const b = document.querySelector('.booking-modal-inner [data-bmx]'); if (b) b.click(); }); await page.waitForTimeout(700);

  // ── ⑤ PC：解除・レンタカー ──────────────────────────────────────
  head('⑤ 解除できる／レンタカーにも設定できる');
  await toLoaner();
  t('もう一度アルトの車名を押すと窓が出る', await openBan('loaner:2'));
  t('★いまの設定（日にち・設定した人）が出ている', await page.evaluate(() => { const e = document.querySelector('[data-banwho]'); return !!e && /江川京志/.test(e.innerText); }));
  await page.evaluate(() => { const b = document.querySelector('[data-banclear]'); if (b) b.click(); }); await page.waitForTimeout(1800);
  ban = await fb(page, 'carban');
  t('★★「解除する」で設定が消える', !!ban && !ban['h:2'], ban);
  t('★行が元に戻る（灰色・札・知らせが消える）', await page.evaluate(() => !document.querySelector('[data-bancar]') && !document.querySelector('[data-banwarn]') && !document.querySelector('[data-banday]')));
  t('レンタカーの車名を押すと窓が出る', await openBan('rental:r1'));
  await pickDate(iso(FROM));
  await page.evaluate(() => { const b = document.querySelector('[data-bansave]'); if (b) b.click(); }); await page.waitForTimeout(1800);
  ban = await fb(page, 'carban');
  t('★★レンタカーにも設定できる（r:r1）', !!ban && !!ban['r:r1'] && ban['r:r1'].from === iso(FROM), ban);
  t('★レンタカーの行が灰色になる', await page.evaluate(() => { const e = document.querySelector('[data-bancar="r:r1"]'); return !!e && getComputedStyle(e).backgroundColor === 'rgb(211, 219, 230)' && !!e.querySelector('[data-bantag]'); }));
  // ★メモを入れていない禁止は、なぞっても吹き出しを出さない（v3.143.2）
  bc = await banCellAt('r:r1', 3);
  if (bc) { await page.mouse.move(bc.x, bc.y); await page.waitForTimeout(500); }
  t('★メモが無い貸出禁止は、なぞっても吹き出しを出さない', !!bc && (await readBanTip()) === null, bc);
  await page.mouse.move(700, 20); await page.waitForTimeout(300);
  // メモを足すと、レンタカーの表でも出る
  t('レンタカーの窓をもう一度開ける', await openBan('rental:r1'));
  await page.locator('[data-bannote]').fill('冬タイヤへ履き替えるまで貸さない。戻ったら解除する');
  await page.evaluate(() => { const b = document.querySelector('[data-bansave]'); if (b) b.click(); }); await page.waitForTimeout(1800);
  bc = await banCellAt('r:r1', 3);
  if (bc) { await page.mouse.move(bc.x, bc.y); await page.waitForTimeout(500); }
  bt = await readBanTip();
  t('★★レンタカーの表でも、メモを入れると吹き出しが出る（長いメモも全文）', !!bt && bt.kind === 'rental' && /冬タイヤへ履き替えるまで貸さない。戻ったら解除する/.test(bt.note) && bt.span.indexOf(md(FROM)) >= 0, bt);
  t('★長いメモでも画面からはみ出さない', !!bt && bt.left >= 0 && bt.right <= bt.vw && bt.top >= 0 && bt.bottom <= bt.vh, bt);
  await page.mouse.move(700, 20); await page.waitForTimeout(300);

  // ── ⑤-2 期間つき（いつから〜いつまで）──────────────────────────────
  //   2026-11-30 ユーザー指示「貸し出しの禁止の期間を選択できるように。何日から何日まで。
  //   何日からだけの場合は、そこからずっと永久に貸し出し禁止」
  head('⑤-2 期間を選べる（いつから〜いつまで）');
  const pickTo = async (isoStr) => {
    await page.evaluate(() => { const b = document.querySelector('[data-banto] [data-datepick]'); if (b) b.click(); });
    await page.waitForTimeout(400);
    for (let i = 0; i < 14; i++) {
      const mon = await page.evaluate(() => { const e = document.querySelector('[data-mon]'); return e ? e.getAttribute('data-mon') : ''; });
      if (!mon || mon === isoStr.slice(0, 7)) break;
      await page.evaluate(dir => { const b = document.querySelector('[data-mnav="' + dir + '"]'); if (b) b.click(); }, mon < isoStr.slice(0, 7) ? 'next' : 'prev');
      await page.waitForTimeout(150);
    }
    const ok = await page.evaluate(v => { const b = document.querySelector('[data-day="' + v + '"]'); if (b) { b.click(); return true; } return false; }, isoStr);
    await page.waitForTimeout(350);
    return ok;
  };
  t('ワゴンRの車名を押すと窓が出る', await openBan('loaner:3'));
  t('★「いつから」と「いつまで」の2つの欄がある', await page.evaluate(() => !!document.querySelector('[data-banfrom] [data-datepick]') && !!document.querySelector('[data-banto] [data-datepick]')));
  await pickDate(iso(D(4)));
  t('★「いつまで」が空の間は「この日からずっと」と説明が出る', await page.evaluate(() => /ずっと貸出禁止/.test((document.querySelector('[data-banexplain]') || {}).innerText || '')));
  await pickTo(iso(D(2)));
  dialogs.length = 0;
  await page.evaluate(() => { const b = document.querySelector('[data-bansave]'); if (b) b.click(); }); await page.waitForTimeout(600);
  t('★「いつまで」が「いつから」より前だと止まる（保存しない）', dialogs.length === 1 && /いつまで/.test(dialogs[0]) && !((await fb(page, 'carban')) || {})['h:3'], dialogs);
  await pickTo(iso(D(6)));
  t('★「いつまで」を入れると説明が「この期間にかかる貸出は…」に変わる', await page.evaluate(() => /この期間にかかる貸出/.test((document.querySelector('[data-banexplain]') || {}).innerText || '')));
  await page.locator('[data-bannote]').fill('車検で出す');
  await page.evaluate(() => { const b = document.querySelector('[data-bansave]'); if (b) b.click(); }); await page.waitForTimeout(1800);
  ban = await fb(page, 'carban');
  t('★★期間つきで保存される（h:3 に from と to）', !!ban && !!ban['h:3'] && ban['h:3'].from === iso(D(4)) && ban['h:3'].to === iso(D(6)), ban);
  const row3 = await page.evaluate(() => {
    const td = document.querySelector('[data-bancar="h:3"]'); if (!td) return null;
    const tr = td.closest('tr'); const cells = [...tr.querySelectorAll('td')].slice(1);
    const ths = [...tr.closest('table').querySelectorAll('thead th[data-ldaynum]')].map(h => Number(h.getAttribute('data-ldaynum')));
    const banDays = cells.map((c, i) => c.hasAttribute('data-banday') ? ths[i] : 0).filter(Boolean);
    const tag = td.querySelector('[data-bantag]');
    return { banDays, tag: tag ? tag.innerText.replace(/\s/g, '') : '', tagW: tag ? tag.scrollWidth : 0, tdW: Math.round(td.getBoundingClientRect().width) };
  });
  if (process.env.SHOT2) { await page.screenshot({ path: process.env.SHOT2 }); }
  t('★★灰色になるのは期間の中の日だけ（3日ぶん・その後ろは白いまま）', !!row3 && row3.banDays.length === 3 && row3.banDays[0] === num(D(4)) && row3.banDays[2] === num(D(6)), row3);
  t('★札に「◯/◯〜◯/◯禁止」と出る', !!row3 && row3.tag.indexOf(md(D(4)) + '〜' + md(D(6)) + '禁止') >= 0, row3);
  t('★札が車名のマスからはみ出していない', !!row3 && row3.tagW <= row3.tdW + 1, row3);
  // ★期間つきの禁止の吹き出し（v3.143.2）。帯が3マスしか無くメモが帯の中に入らない＝吹き出しで読む。
  bc = await banCellAt('h:3', 1);
  if (bc) { await page.mouse.move(bc.x, bc.y); await page.waitForTimeout(500); }
  bt = await readBanTip();
  t('★★期間つきの禁止も、なぞると「◯/◯〜◯/◯」とメモが出る', !!bt && bt.span.indexOf(md(D(4)) + '〜' + md(D(6))) >= 0 && !/ずっと/.test(bt.span) && /車検で出す/.test(bt.note), bt);
  await page.mouse.move(700, 20); await page.waitForTimeout(300);
  // 期間の【後ろ】の貸出（移動 一郎＝+8〜+9）は、ワゴンRへ入れ替えられる
  c = await cellOf('移動'); let y3 = await rowY('loaner:3');
  dialogs.length = 0;
  if (c && y3) await drag(c, y3);
  L = await fb(page, 'honten-lres');
  t('★★期間の後ろの貸出は、その車へ入れ替えられる', Object.values((L && L['3']) || {}).some(r => r && r.user === '移動 一郎') && !dialogs.some(m => /貸出禁止/.test(m)), { l3: L && L['3'], dialogs });
  // 「いつまで」を消すと、ずっとに戻る
  // ★操作履歴は「同じ画面で6秒以内に続いた保存」を1つの操作にまとめる。別の操作として残るように間を空ける。
  await page.waitForTimeout(7000);
  t('もう一度ワゴンRの窓を開ける', await openBan('loaner:3'));
  t('★いまの設定に期間が出ている', await page.evaluate(([a, b]) => { const e = document.querySelector('[data-banwho]'); return !!e && e.innerText.indexOf(a + '〜' + b) >= 0; }, [md(D(4)), md(D(6))]));
  await page.evaluate(() => { const x = document.querySelector('[data-banto] [title="消す"]'); if (x) x.click(); }); await page.waitForTimeout(400);
  await page.evaluate(() => { const b = document.querySelector('[data-bansave]'); if (b) b.click(); }); await page.waitForTimeout(1800);
  ban = await fb(page, 'carban');
  t('★★「いつまで」を消して保存すると、その日からずっとになる', !!ban && !!ban['h:3'] && ban['h:3'].from === iso(D(4)) && !ban['h:3'].to, ban);
  const row3b = await page.evaluate(() => { const td = document.querySelector('[data-bancar="h:3"]'); if (!td) return null; const tr = td.closest('tr'); return { n: tr.querySelectorAll('[data-banday]').length, tag: (td.querySelector('[data-bantag]') || {}).innerText || '', warn: (document.querySelector('[data-banwarn]') || {}).innerText || '' }; });
  t('★ずっと先まで灰色になる／札は「◯/◯〜貸出禁止」に戻る', !!row3b && row3b.n > 10 && row3b.tag.replace(/\s/g, '').indexOf(md(D(4)) + '〜貸出禁止') >= 0, row3b);
  t('★ずっとに変えたので、さっき入れ替えた貸出が「残っています」に出る', !!row3b && /移動/.test(row3b.warn) && /ワゴンR/.test(row3b.warn), row3b);

  // ── ⑤-2b レンタカーの表の上にも、月を送るボタン（v3.143.2・2026-12-01 ユーザー指示） ──
  //   「レンタカーの欄にスクロールすると、月のスキップボタンが見えなくなるので、レンタカーの画面の上の方にも」
  head('⑤-2b レンタカーの表の上にも、月を送るボタン');
  const navs = () => page.evaluate(() => {
    const rc = e => { if (!e) return null; const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), cx: Math.round(r.left + r.width / 2), w: Math.round(r.width) }; };
    const L = document.querySelector('[data-monnav="loaner"]'), R = document.querySelector('[data-monnav="rental"]');
    const lt = document.querySelector('[data-monthrow="loaner"]'), rt = document.querySelector('[data-monthrow="rental"]');
    const lab = k => ((document.querySelector('[data-monnavlabel="' + k + '"]') || {}).innerText || '').replace(/\s+/g, '');
    const mons = k => [...document.querySelectorAll('[data-monthrow="' + k + '"] [data-monthcell]')].map(c => c.getAttribute('data-monthcell'));
    const btn = R ? [...R.querySelectorAll('[data-monnavbtn]')].map(b => b.innerText.replace(/\s+/g, '')) : [];
    return { L: rc(L), R: rc(R), lt: rc(lt && lt.closest('table')), rt: rc(rt && rt.closest('table')), labL: lab('loaner'), labR: lab('rental'), monsL: mons('loaner'), monsR: mons('rental'), btn,
      col: R && R.querySelector('[data-monnavbtn="rental:next"]') ? getComputedStyle(R.querySelector('[data-monnavbtn="rental:next"]')).backgroundColor : '' };
  });
  const nv0 = await navs();
  const ymOf = s => { const m = String(s).match(/(\d{4})年(\d{1,2})月/); return m ? [Number(m[1]), Number(m[2])] : [0, 0]; };
  const nextYm = ([y, m]) => m === 12 ? [y + 1, 1] : [y, m + 1];
  t('★★レンタカーの表の上にも、月を送るボタンがある（◀前月・翌月▶・今月）', !!nv0.R && nv0.btn.join('|') === '◀前月|翌月▶|今月', nv0);
  t('★置き場所は、代車の表より下・レンタカーの表より上', !!nv0.R && !!nv0.lt && !!nv0.rt && nv0.R.top >= nv0.lt.bottom && nv0.R.bottom <= nv0.rt.top, nv0);
  t('★上のボタンと同じ「まん中」に並ぶ（左右のずれ6px以内）', !!nv0.R && !!nv0.L && Math.abs(nv0.R.cx - nv0.L.cx) <= 6, [nv0.L, nv0.R]);
  t('★レンタカーの表の色（緑）／上のボタンはそのまま', nv0.col === 'rgb(5, 150, 105)', nv0.col);
  t('★2か所とも同じ月を出している', !!nv0.labR && nv0.labR === nv0.labL, [nv0.labL, nv0.labR]);
  await page.evaluate(() => { const b = document.querySelector('[data-monnavbtn="rental:next"]'); if (b) b.click(); }); await page.waitForTimeout(700);
  const nv1 = await navs(); const want = nextYm(ymOf(nv0.labR));
  t('★★レンタカーの方の「翌月 ▶」を押すと、月が1つ進む（上のボタンの月も同じに変わる）', ymOf(nv1.labR).join('-') === want.join('-') && nv1.labL === nv1.labR, [nv0.labR, nv1.labL, nv1.labR]);
  t('★★代車の表もレンタカーの表も、その月に切り替わる', nv1.monsL.indexOf(want.join('-')) >= 0 && nv1.monsR.indexOf(want.join('-')) >= 0 && nv1.monsL.join() === nv1.monsR.join() && nv1.monsL.join() !== nv0.monsL.join(), [nv0.monsL, nv1.monsL, nv1.monsR]);
  t('★押してもボタンは逃げない（同じ高さのまま＝続けて押せる）', !!nv1.R && Math.abs(nv1.R.top - nv0.R.top) <= 2, [nv0.R, nv1.R]);
  await page.evaluate(() => { const b = document.querySelector('[data-monnavbtn="rental:prev"]'); if (b) b.click(); }); await page.waitForTimeout(500);
  await page.evaluate(() => { const b = document.querySelector('[data-monnavbtn="rental:prev"]'); if (b) b.click(); }); await page.waitForTimeout(700);
  const nv2 = await navs();
  t('★「◀ 前月」で戻れる（2回押すと元の1つ前の月）', nextYm(ymOf(nv2.labR)).join('-') === ymOf(nv0.labR).join('-') && nv2.labL === nv2.labR, [nv0.labR, nv2.labR]);
  await page.evaluate(() => { const b = document.querySelector('[data-monnavbtn="rental:today"]'); if (b) b.click(); }); await page.waitForTimeout(700);
  const nv3 = await navs();
  t('★「今月」で元の月に戻る', nv3.labR === nv0.labR && nv3.labL === nv0.labL && nv3.monsL.join() === nv0.monsL.join(), [nv0.labR, nv3.labR]);
  // ★上（代車の表の上）の「今月」も効く。v3.143.1 までは押してもエラーで止まり、何も起きなかった。
  await page.evaluate(() => { const b = document.querySelector('[data-monnavbtn="loaner:next"]'); if (b) b.click(); }); await page.waitForTimeout(600);
  const nv4 = await navs();
  await page.evaluate(() => { const b = document.querySelector('[data-monnavbtn="loaner:today"]'); if (b) b.click(); }); await page.waitForTimeout(700);
  const nv5 = await navs();
  t('★★上の「今月」ボタンも効く（進めた月から元の月へ戻る・エラーにならない）', nv4.labL !== nv0.labL && nv5.labL === nv0.labL && nv5.labR === nv0.labR && !errs.some(e => /nowDate/.test(e)), [nv4.labL, nv5.labL, errs]);
  if (process.env.SHOT6) { await page.screenshot({ path: process.env.SHOT6 }); }

  // ── ⑤-3 操作履歴 ────────────────────────────────────────────────
  //   2026-11-30 ユーザー指摘「操作履歴を見ると何かわからない文字がいっぱい並んでいて、
  //   何を操作したか、後に見るとわからなくなる」＝記録の場所（h:2）や中身（{"from":…}）がそのまま出ていた。
  head('⑤-3 操作履歴に、読める言葉で出る');
  await page.waitForTimeout(1500);   // 記録が書かれるのを待つ（保存の少し後に書く作り）
  await page.goto('http://localhost:' + PORT + '/index_dev.html?dash=1', { waitUntil: 'domcontentloaded' });
  await see(page, ME.name); await click(page, ME.name); await click(page, 'でログイン');
  await page.waitForTimeout(2500);
  await page.evaluate(() => { const e = document.querySelector('[data-dashtile="oplog"]'); if (e) e.click(); });
  await page.waitForTimeout(2500);
  const opRows = await page.evaluate(() => [...document.querySelectorAll('[data-oprow]')].map(r => r.innerText.replace(/\s+/g, ' ')));
  const banRows = opRows.filter(x => /貸出禁止/.test(x));
  t('操作履歴が開いて、貸出禁止の行が出ている', banRows.length >= 5, opRows);
  const all = banRows.join(' ｜ ');
  t('★★記録の中の字（carban・h:2・r:r1・from・"to"）がそのまま出ていない', !/carban|h:2|h:3|r:r1|"from"|"to"|"note"|\{"/.test(opRows.join(' ')), opRows);
  t('★どの車かが名前で出る（アルト（1234）・ワゴンR（5521）・スペカス（8971））', /アルト（1234）/.test(all) && /ワゴンR（5521）/.test(all) && /スペカス（8971）/.test(all), banRows);
  t('★代車かレンタカーか・どの店かが出る', /代車（本店）/.test(all) && /レンタカー/.test(all), banRows);
  t('★何をしたかが言葉で出る（貸出禁止にした／解除／変更）', /貸出禁止にした/.test(all) && /貸出禁止を解除/.test(all) && /貸出禁止を変更/.test(all), banRows);
  t('★「◯/◯ からずっと」と期間（◯/◯ 〜 ◯/◯）が出る', all.indexOf(md(FROM)) >= 0 && /からずっと/.test(all) && /\d+\/\d+（.）\s*〜\s*\d+\/\d+（.）/.test(all), banRows);
  t('★メモも出る（入れ替えの予定）', /入れ替えの予定/.test(all), banRows);
  t('★だれがしたかが出る', banRows.every(x => /江川京志/.test(x)), banRows);
  // 行を押すと、右に 変わる前／変わった後 が出る
  await page.evaluate(() => { const r = [...document.querySelectorAll('[data-oprow]')].find(x => /貸出禁止を変更/.test(x.innerText)); if (r) r.click(); });
  await page.waitForTimeout(600);
  const side = await page.evaluate(() => { const e = document.querySelector('[data-opside]'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; });
  t('★右の中身に「いつから」「いつまで」「メモ」の行がある', /いつから/.test(side) && /いつまで/.test(side) && /メモ/.test(side), side);
  t('★「いつまで」を消した時は「（空＝ずっと）」と出る', /空＝ずっと/.test(side), side);
  t('★右の中身にも記録の字がそのまま出ていない', !/carban|h:3|"from"|\{"/.test(side), side);
  if (process.env.SHOT3) { await page.screenshot({ path: process.env.SHOT3 }); }

  t('PC：JSエラーなし', errs.length === 0, errs.slice(0, 3));
  await ctx.close();

  // ── ⑥ 顧客リスト ────────────────────────────────────────────────
  head('⑥ 顧客リストの予約カード：禁止の日は選べない');
  const BAN = { 'h:2': { from: iso(FROM), note: '入れ替えの予定', by: '江川京志', at: 1 } };
  const cctx = await mkCtx({ viewport: { width: 1500, height: 1000 } }, mkSeed(BAN));
  const cp = await cctx.newPage();
  const cerrs = []; cp.on('pageerror', e => cerrs.push(String(e)));
  const cdl = []; cp.on('dialog', async d => { cdl.push(d.message()); await d.accept().catch(() => {}); });
  await cp.goto('http://localhost:' + PORT + '/customers.html', { waitUntil: 'domcontentloaded' });
  t('顧客リストが開く', await see(cp, 'リスト太郎', 30000));
  await cp.waitForTimeout(1200);
  await cp.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => /＋予約/.test(e.innerText)); if (b) b.click(); });
  await cp.waitForTimeout(1800);
  const cg = await cp.evaluate(([okKey, ngKey]) => {
    const rowEl = document.querySelector('[data-bancar="h:2"]');
    const ok = document.querySelector('[data-lgcell="2|' + okKey + '"]'), ng = document.querySelector('[data-lgcell="2|' + ngKey + '"]');
    return { row: !!rowEl, tag: rowEl && rowEl.querySelector('[data-bantag]') ? rowEl.querySelector('[data-bantag]').innerText : '',
      okBan: ok ? ok.hasAttribute('data-banday') : null, ngBan: ng ? ng.hasAttribute('data-banday') : null,
      ngBg: ng ? getComputedStyle(ng).backgroundColor : '', ngCur: ng ? getComputedStyle(ng).cursor : '' };
  }, [iso(D(4)), iso(FROM)]);
  t('★代車の表にアルトが「貸出禁止」と出る（札つき）', cg.row && cg.tag.indexOf(md(FROM)) >= 0, cg);
  t('★禁止の日のマスは灰色・選べない印', cg.ngBan === true && cg.ngBg === 'rgb(211, 219, 230)' && cg.ngCur === 'not-allowed', cg);
  t('★禁止より前の日は今までどおり', cg.okBan === false, cg);
  const pressCell = async key => { const b = await cp.evaluate(k => { const e = document.querySelector('[data-lgcell="2|' + k + '"]'); if (!e) return null; e.scrollIntoView({ block: 'center', inline: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, key); if (b) { await cp.mouse.move(b.x, b.y); await cp.mouse.down(); await cp.mouse.up(); await cp.waitForTimeout(500); } };
  cdl.length = 0;
  await pressCell(iso(FROM));
  t('★★禁止の日を押すと、理由が出て選ばれない', cdl.some(m => /貸出禁止/.test(m)) && await cp.evaluate(k => { const e = document.querySelector('[data-lgcell="2|' + k + '"]'); return !!e && e.innerText.indexOf('✓') < 0; }, iso(FROM)), cdl);
  cdl.length = 0;
  await pressCell(iso(D(4)));
  t('★禁止より前の日は選べる（✓ が付く）', cdl.length === 0 && await cp.evaluate(k => { const e = document.querySelector('[data-lgcell="2|' + k + '"]'); return !!e && e.innerText.indexOf('✓') >= 0; }, iso(D(4))), cdl);
  t('顧客リスト：JSエラーなし', cerrs.length === 0, cerrs.slice(0, 3));
  await cctx.close();

  // ── ⑦ スマホ ───────────────────────────────────────────────────
  head('⑦ スマホ：代車タブと予約カード');
  const mctx = await mkCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, mkSeed(BAN));
  const mp = await mctx.newPage();
  const merrs = []; mp.on('pageerror', e => merrs.push(String(e)));
  mp.on('dialog', async d => { await d.accept().catch(() => {}); });
  await mp.goto('http://localhost:' + PORT + '/mobile.html', { waitUntil: 'domcontentloaded' });
  await see(mp, ME.name); await click(mp, ME.name);
  await see(mp, 'カレンダー');
  const tab = async name => { await mp.evaluate(n => { const d = [...document.querySelectorAll('div')].filter(e => e.innerText.trim() === n && e.offsetParent !== null); if (d.length) (d[d.length - 1].parentElement || d[0]).click(); }, name); await mp.waitForTimeout(1800); };
  await tab('代車');
  const mrow = await mp.evaluate(() => { const e = document.querySelector('[data-bancar="h:2"]'); if (!e) return null; const tag = e.querySelector('[data-bantag]'); return { tag: tag ? tag.innerText.replace(/\s/g, '') : '', nBan: e.querySelectorAll('[data-banday]').length, bg: getComputedStyle(e.firstElementChild).backgroundColor, n: document.querySelectorAll('[data-bancar]').length }; });
  t('★★スマホの代車タブでもアルトが灰色・札つき', !!mrow && mrow.bg === 'rgb(211, 219, 230)' && mrow.tag.indexOf(md(FROM)) >= 0, mrow);
  t('★禁止の日からあとの空きマスが灰色／ほかの車はそのまま', !!mrow && mrow.nBan > 5 && mrow.n === 1, mrow);
  await tab('スケジュール');
  await mp.getByText('ミラ', { exact: false }).last().click({ timeout: 8000 }).catch(() => {});
  await mp.waitForTimeout(1300);
  await click(mp, '代車あり'); await mp.waitForTimeout(700);
  const before = await mp.evaluate(() => ({ list: [...document.querySelectorAll('button')].some(b => /アルト/.test(b.innerText)), ban: !!document.querySelector('[data-carban="2"]') }));
  t('予約カードで「代車あり」を押すと車の一覧が出る', before.list, before);
  t('★返却日が禁止より前なら、アルトも今までどおり選べる', before.list && !before.ban, before);
  const dateInputs = mp.locator('input[type="date"]');
  const nDate = await dateInputs.count();
  // ★返却日を【禁止の日ちょうど】にする。それより後ろにすると、種データの「残り 三郎」（+7〜+8）と重なって
  //   「使用中」が先に出る（使用中の車は、禁止かどうかに関係なく もともと押せない）。
  if (nDate >= 2) { await dateInputs.nth(nDate - 1).fill(iso(FROM)); await mp.waitForTimeout(700); }
  const after = await mp.evaluate(() => { const e = document.querySelector('[data-carban="2"]'); return e ? { dis: e.disabled, txt: e.innerText.replace(/\s+/g, ' ') } : null; });
  t('★★返却日を禁止の日にかけると、アルトは押せなくなる', !!after && after.dis === true, after);
  t('★「◯/◯〜貸出禁止」と出る', !!after && after.txt.indexOf(md(FROM) + '〜貸出禁止') >= 0, after);
  t('★ほかの車は今までどおり選べる', await mp.evaluate(() => [...document.querySelectorAll('button')].some(b => /ワゴンR/.test(b.innerText) && !b.disabled && !b.hasAttribute('data-carban'))));
  t('スマホ：JSエラーなし', merrs.length === 0, merrs.slice(0, 3));
  await mctx.close();

  await browser.close(); server.close();
  console.log(NL + (fail === 0 ? '✅ PASS' : '❌ FAIL') + '  成功 ' + pass + ' / 失敗 ' + fail);
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error('検査が止まりました:', e); process.exit(1); });

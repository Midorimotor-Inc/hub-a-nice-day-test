// キャンセルの知らせの守り（v3.140.1・2026-11-29・本番の現場報告）
//   custId の無い【手打ちの予約】を取り消した時、同じお名前の生きている予約が他に残っていれば、
//   顧客リストへ「キャンセル」を知らせない。知らせると、残っている本物の予約のリストまで赤になる。
//   本番で起きた形：日にち変更を「移す」のでなく新しい日に手打ちで入れ直し → 後でその手打ちの方を取り消し
//   → 車検を終えた方（リストから取った予約）の顧客リストがキャンセルになった。
//   守りは前からあったが、お名前を【生の字の完全一致】で比べていたので、空白1つ違うと効かなかった。
//   スマホには守りそのものが無かった。
//   ここで見ること：
//     ① 守りの部品（hubCxNm / hubCxDupLeft）が PC とスマホで同じ字・決まりどおりに動く
//     ② PC：本物の画面で「予約を取り消す」→ 知らせが出ない／出るべき時は出る
//     ③ スマホ：本物の画面で「削除」→ 同じ
//   ★お名前はすべて架空。Firestore にはつながない。
//   実行: node cx_dup_guard_test.js   （HTML_PC=<別のファイル> HTML_SP=<別のファイル> で対象を差し替えられる）
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const DIR = __dirname, PORT = 8552, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10);
const F_PC = process.env.HTML_PC ? path.resolve(process.env.HTML_PC) : path.join(DIR, 'index_dev.html');
const F_SP = process.env.HTML_SP ? path.resolve(process.env.HTML_SP) : path.join(DIR, 'mobile.html');
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); } };
const head = s => console.log(NL + '■ ' + s);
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
  try { sessionStorage.setItem('hub_currentUser', JSON.stringify({ uid: me.uid, name: me.name, store: { id: me.store }, role: me.role, email: me.email })); } catch (e) {}
};

// ── 種データ（日付は今日から数える＝決め打ちにしない） ─────────────────────
const N = new Date();
const dOf = plus => { const x = new Date(N); x.setDate(x.getDate() + plus); return x.getFullYear() + '-' + (x.getMonth() + 1) + '-' + x.getDate(); };
const DK0 = dOf(0), DK5 = dOf(5);
const FW = '　';   // 全角の空白
// 今日：取り消す側（上の4件は custId の無い手打ち）
const TODAY_ROWS = [
  { name: '同名 太郎', carType: '手打ちアルト', no: '', course: 2, time: '09:00', store: 'honten', seq: 1, bookingStatus: 'confirmed' },
  { name: '別人 花子', carType: '手打ちミラ', no: '', course: 2, time: '09:30', store: 'honten', seq: 2, bookingStatus: 'confirmed' },
  { name: '帯だけ 次郎', carType: '手打ちラパン', no: '', course: 2, time: '10:00', store: 'honten', seq: 3, bookingStatus: 'confirmed' },
  { name: '敬称 三郎様', carType: '手打ちワゴン', no: '', course: 2, time: '10:30', store: 'honten', seq: 4, bookingStatus: 'confirmed' },
  { name: '客1', carType: 'リストタント', no: '1111', course: 2, time: '11:00', store: 'honten', seq: 5, bookingStatus: 'confirmed', custId: 'C1' },
];
// 5日後：残っている側
const LATER_ROWS = [
  { name: '同名' + FW + '太郎', carType: 'アルト', no: '9999', course: 2, time: '09:00', store: 'honten', seq: 11, bookingStatus: 'confirmed', custId: 'C9' },   // ★空白だけ違う・生きている
  { name: '帯だけ' + FW + '次郎', carType: 'ラパン', no: '8888', course: 2, time: '09:30', store: 'honten', seq: 12, bookingStatus: 'cancelled', custId: 'C8', cxAt: DK0, cxBy: '江川京志', cxFrom: DK5, cxTo: '' },   // ★同じお名前だが【帯】＝生きていない
  { name: '敬称' + FW + '三郎', carType: 'ワゴンR', no: '7777', course: 2, time: '10:00', store: 'honten', seq: 13, bookingStatus: 'confirmed', custId: 'C7' },   // ★「様」が無いだけ・生きている
  { name: '客1', carType: 'タント', no: '1111', course: 2, time: '10:30', store: 'honten', seq: 14, bookingStatus: 'confirmed', custId: 'C1b' },   // 同じお名前の生きている予約（custId は別）
];
const mkSeed = () => ({
  [STOR + 'insp']: { [DK0]: TODAY_ROWS, [DK5]: LATER_ROWS }, [STOR + 'insp-arch']: {},
  [STOR + 'honten-sched']: {}, [STOR + 'sanda-sched']: {},
  [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, badge: 'bodywork', store: 'honten' }],
  [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-cars']: [], [STOR + 'sanda-cars']: [], [STOR + 'rentalcars']: [],
  [STOR + 'honten-lres']: {}, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {},
  [STOR + 'custbk']: {}, [STOR + 'cust-updates']: [],
  [STOR + 'honten-cdow']: [], [STOR + 'honten-cdate']: [],
});

(async () => {
  // ── ① 守りの部品 ────────────────────────────────────────────────
  head('① 守りの部品（hubCxNm / hubCxDupLeft）');
  const SRC_PC = fs.readFileSync(F_PC, 'utf8'), SRC_SP = fs.readFileSync(F_SP, 'utf8');
  const cut = src => {
    const a = src.indexOf('const hubCxNm=');
    if (a < 0) return '';
    const b = src.indexOf('const hubCxDupLeft=', a);
    const e = src.indexOf(NL + '};', b);
    return (b < 0 || e < 0) ? '' : src.slice(a, e + 3).replace(/\r/g, '');
  };
  const P_PC = cut(SRC_PC), P_SP = cut(SRC_SP);
  t('★PC（index_dev.html）に部品がある', P_PC.length > 100, P_PC.length);
  t('★スマホ（mobile.html）にも部品がある', P_SP.length > 100, P_SP.length);
  t('★★2つは1文字も違わない', P_PC.length > 100 && P_PC === P_SP);
  let nm = null, dup = null;
  try { const m = new Function(P_PC + NL + 'return {hubCxNm,hubCxDupLeft};')(); nm = m.hubCxNm; dup = m.hubCxDupLeft; } catch (e) {}
  if (nm && dup) {
    t('半角の空白を外す', nm('山田 太郎') === '山田太郎', nm('山田 太郎'));
    t('全角の空白を外す', nm('山田' + FW + '太郎') === '山田太郎');
    t('前後の空白も外す', nm(' 山田 太郎 ') === '山田太郎');
    t('敬称（様・さま・御中・殿）を外す', nm('山田 太郎 様') === '山田太郎' && nm('山田太郎さま') === '山田太郎' && nm('架空商事 御中') === '架空商事' && nm('山田太郎殿') === '山田太郎');
    t('お名前の途中の「様」は外さない', nm('様田 太郎') === '様田太郎');
    const I = { 'a': [{ name: '山田 太郎', bookingStatus: 'confirmed' }], 'b': [{ name: '山田' + FW + '太郎', bookingStatus: 'confirmed', custId: 'X' }, null, { name: '鈴木 一郎', bookingStatus: 'cancelled' }] };
    t('★★空白だけ違う生きている予約が他にある → 守る（true）', dup(I, '山田 太郎', 'a', 0) === true);
    t('★自分自身は数えない（1件だけなら false）', dup({ 'a': I.a }, '山田 太郎', 'a', 0) === false);
    t('★帯（キャンセル済み）は生きている予約に数えない', dup(I, '鈴木一郎', 'x', 0) === false);
    t('★別のお名前は数えない（部分一致で守らない）', dup(I, '山田', 'x', 0) === false && dup(I, '山田 太郎次', 'x', 0) === false);
    t('お名前が空なら false', dup(I, '', 'a', 0) === false && dup(I, null, 'a', 0) === false);
    t('中身が空・配列でない日があっても落ちない', dup({ 'a': null, 'b': {}, 'c': [null] }, '山田', 'a', 0) === false && dup(null, '山田', 'a', 0) === false);
    t('同じ日の別の行なら数える', dup({ 'a': [{ name: '山田太郎' }, { name: '山田 太郎 様' }] }, '山田太郎', 'a', 0) === true);
  } else t('部品を取り出して動かせる', false, P_PC.slice(0, 120));
  t('★PC：取り消しの所が部品を通している', SRC_PC.indexOf('const _dupLeft=!cancelCustId&&hubCxDupLeft(inspData,cancelName,modalDk,modalIdx);') >= 0);
  t('★PC：生の字の完全一致（r.name===cancelName）で守りを作っていない', !/_dupLeft=[^;]{0,200}r\.name===cancelName/.test(SRC_PC));
  t('★スマホ：削除の所が部品を通している', SRC_SP.indexOf('hubCxDupLeft(inspData,_dnm,req.dk,req.idx)') >= 0 && /if\(!_dupLeft\)\{\s*try\{\s*const _upd=\{custId:/.test(SRC_SP));

  // ── ブラウザの支度 ──────────────────────────────────────────────
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p.endsWith('.html')) {
      const f = p === 'index_dev.html' ? F_PC : p === 'mobile.html' ? F_SP : path.join(DIR, p);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fs.readFileSync(f, 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;').replace(/const AUTH_REQUIRED=(true|false);/, 'const AUTH_REQUIRED=false;')); return;
    }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200); res.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const mkCtx = async (opt) => {
    const ctx = await browser.newContext(opt);
    await ctx.addInitScript(signedInInit, [ME, STOR]);
    const seed = mkSeed();
    ctx.route('https://www.gstatic.com/firebasejs/**', route => {
      const u = route.request().url();
      const extra = NL + '(function(){ const s=' + JSON.stringify(seed) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();';
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: (u.indexOf('firebase-app-compat') >= 0) ? FAKE_FB + extra : '' });
    });
    ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
    return ctx;
  };
  const queue = page => page.evaluate(s => { let q = null; try { q = window.__fakeFb.get(s + 'cust-updates'); } catch (e) {} return JSON.parse(JSON.stringify(Array.isArray(q) ? q : [])); }, STOR);
  const inspRow = (page, dk, car) => page.evaluate(([s, d, c]) => { let v = null; try { v = window.__fakeFb.get(s + 'insp'); } catch (e) {} const r = ((v && v[d]) || []).find(x => x && x.carType === c); return r ? JSON.parse(JSON.stringify(r)) : null; }, [STOR, dk, car]);
  const hasCx = (q, f) => q.some(u => u && u.status === 'cancel' && f(u));
  const nmOf = u => String(u.name || '').replace(/[\s　]/g, '');

  // ── ② PC ───────────────────────────────────────────────────────
  head('② PC：予約カードの「予約を取り消す」');
  const ctx = await mkCtx({ viewport: { width: 1600, height: 950 } });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  page.on('dialog', dd => dd.accept());
  await page.goto('http://localhost:' + PORT + '/index_dev.html', { waitUntil: 'domcontentloaded' });
  await seeText(page, '江川京志', 25000); await clickText(page, '江川京志'); await clickText(page, 'でログイン');
  await seeText(page, 'スケジュール', 25000);
  await page.waitForTimeout(900);
  const toDay = async () => {
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.textContent.indexOf('スケジュール') >= 0 && e.offsetParent !== null && e.textContent.replace(/\s/g, '').length < 12); if (b) b.click(); });
    await page.waitForTimeout(1600);
  };
  await toDay();
  t('1日表示に今日の予約が出る', await seeText(page, '手打ちアルト', 10000));
  const cancelPc = async (car, name) => {
    await toDay();
    const opened = await page.evaluate(([c, n]) => {
      const r = [...document.querySelectorAll('tr')].find(x => !x.hasAttribute('data-cxband') && x.innerText.indexOf(c) >= 0);
      if (!r) return false;
      const tds = [...r.querySelectorAll('td')];
      const td = tds.find(e => getComputedStyle(e).cursor === 'pointer' && e.innerText.indexOf(n) >= 0) || tds.find(e => e.innerText.indexOf(n) >= 0);
      if (td) { td.click(); return true; } return false;
    }, [car, name]);
    if (!opened) return false;
    await page.waitForTimeout(1200);
    if (!await seeText(page, '予約を取り消す', 8000)) return false;
    await clickText(page, '予約を取り消す');
    await page.waitForTimeout(3200);
    const r = await inspRow(page, DK0, car);
    return !!r && r.bookingStatus === 'cancelled';
  };
  // (a) 本番で起きた形：空白だけ違う生きている予約が5日後に残っている
  t('手打ちの「同名 太郎」を取り消せた（帯になった）', await cancelPc('手打ちアルト', '同名'));
  let q = await queue(page);
  t('★★同じお名前の生きている予約が残っている → キャンセルを知らせない', !hasCx(q, u => nmOf(u) === '同名太郎' || u.custId === 'C9'), q);
  const keep = await inspRow(page, DK5, 'アルト');
  t('★残っている方の予約は本予約のまま', !!keep && keep.bookingStatus === 'confirmed' && keep.custId === 'C9', keep);
  // (b) 敬称だけ違う
  t('手打ちの「敬称 三郎様」を取り消せた', await cancelPc('手打ちワゴン', '敬称'));
  q = await queue(page);
  t('★「様」が付いているだけの違いでも守りが効く', !hasCx(q, u => nmOf(u).indexOf('敬称') >= 0 || u.custId === 'C7'), q);
  // (c) ほかに予約が無い → 今までどおり知らせる
  t('手打ちの「別人 花子」を取り消せた', await cancelPc('手打ちミラ', '別人'));
  q = await queue(page);
  t('★ほかに同じお名前の予約が無ければ、今までどおり知らせる', hasCx(q, u => nmOf(u) === '別人花子'), q);
  // (d) 同じお名前でも、残っているのが【帯】だけなら知らせる
  t('手打ちの「帯だけ 次郎」を取り消せた', await cancelPc('手打ちラパン', '帯だけ'));
  q = await queue(page);
  t('★同じお名前でも残りがキャンセル済みの帯だけなら、知らせる', hasCx(q, u => nmOf(u) === '帯だけ次郎'), q);
  // (e) custId のある予約（顧客リストから取った分）は守りの外＝いつも知らせる
  t('リストから取った「客1」を取り消せた', await cancelPc('リストタント', '客1'));
  q = await queue(page);
  t('★custId のある予約は、同じお名前の予約が他にあっても知らせる（今までどおり）', hasCx(q, u => u.custId === 'C1'), q);
  t('PC：JSエラーなし', errs.length === 0, errs.slice(0, 3));
  await ctx.close();

  // ── ③ スマホ ───────────────────────────────────────────────────
  head('③ スマホ：予約カードの「削除」');
  const mctx = await mkCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const mp = await mctx.newPage();
  const merrs = []; mp.on('pageerror', e => merrs.push(String(e)));
  mp.on('dialog', async d => { await d.accept().catch(() => {}); });
  await mp.goto('http://localhost:' + PORT + '/mobile.html', { waitUntil: 'domcontentloaded' });
  await seeText(mp, '江川京志', 25000); await clickText(mp, '江川京志');
  await seeText(mp, 'カレンダー', 25000);
  await mp.evaluate(() => { const d = [...document.querySelectorAll('div')].filter(e => e.innerText.trim() === 'スケジュール' && e.offsetParent !== null); if (d.length) (d[d.length - 1].parentElement || d[0]).click(); });
  await mp.waitForTimeout(1800);
  t('スマホのスケジュールに今日の車検が出る', await seeText(mp, '手打ちアルト', 8000));
  const delSp = async (car) => {
    await mp.getByText(car, { exact: false }).last().click({ timeout: 8000 }).catch(() => {});
    await mp.waitForTimeout(1200);
    const opened = await mp.evaluate(() => [...document.querySelectorAll('button')].some(e => /削除/.test(e.innerText) && e.offsetParent !== null));
    const ok = opened && await clickText(mp, '削除');
    await mp.waitForTimeout(6000);
    const r = await inspRow(mp, DK0, car);
    return !!ok && (!r || r.bookingStatus === 'cancelled');
  };
  t('手打ちの「同名 太郎」を削除できた', await delSp('手打ちアルト'));
  let mq = await queue(mp);
  t('★★スマホでも：同じお名前の生きている予約が残っている → 知らせない', !hasCx(mq, u => nmOf(u) === '同名太郎' || u.custId === 'C9'), mq);
  t('手打ちの「別人 花子」を削除できた', await delSp('手打ちミラ'));
  mq = await queue(mp);
  t('★スマホでも：ほかに予約が無ければ今までどおり知らせる', hasCx(mq, u => nmOf(u) === '別人花子'), mq);
  t('リストから取った「客1」を削除できた', await delSp('リストタント'));
  mq = await queue(mp);
  t('★スマホでも：custId のある予約はいつも知らせる', hasCx(mq, u => u.custId === 'C1'), mq);
  t('スマホ：JSエラーなし', merrs.length === 0, merrs.slice(0, 3));
  await mctx.close();

  await browser.close(); server.close();
  console.log(NL + (fail === 0 ? '✅ PASS' : '❌ FAIL') + '  成功 ' + pass + ' / 失敗 ' + fail);
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error('検査が止まりました:', e); process.exit(1); });

// 顧客リスト：「無地（未予約に戻す）」と「検索で選んだ1台だけを出す」の検査（v3.139.0・2026-11-29）
//
//   きっかけ（本番 2026-11-29）：ナンバー4桁で探して1台を選んだのに、顧客リストには同じお名前の
//   車が2行とも出た。別の車の行に予約を入れてしまい、気づいても白（未予約）に戻す道が無かった。
//
//   ここで見ること：
//     ① 検索から開いた時（?find=…&row=…&no=…）は【選んだ1台だけ】が出る。チップで解ける。
//        行番号が無い／合わない時は今までどおり氏名だけで絞る（黙って0件にしない）
//     ② 「全月から探す」で選んだ時も1台だけ
//     ③ 「✎ 編集」の窓に「無地（未予約に戻す）」。押すと必ず確認が出て、消えるものが文で出る
//     ④ 本予約 → 無地：お客様の行は取り込んだ直後の姿（予約①②・入庫日・時間・コース・特典・担当が空）
//        スケジュールの予約・キャンセル／日にち変更の帯・代車の貸出・6枠の控えが外れる
//        ★別の方の予約・帯・貸出・控え、同じ車の【別の回】の帯は巻き添えにしない
//     ⑤ 仮予約 → 無地／キャンセル → 無地（赤い帯も消える）／無地で日付だけ残った行
//   ★お名前はすべて架空。
//   実行: node band_none_test.js
//        SHOT=<保存先.png> node band_none_test.js  … 窓と確認の見た目を撮る（_ask を付けた名前でもう1枚）
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }

const DIR = __dirname, PORT = 8549, STOR = 'hub-v8-dev-';
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); } };
const head = s => console.log(String.fromCharCode(10) + '■ ' + s);
const ME = { email: 'egawa@midori-m.com', fbuid: 'uid_egawa', uid: 'h7', name: '江川京志', store: 'honten', role: 'admin' };

// 本日＝実際の今日。予約の日は「今日から数えて」作る（日付を決め打ちにしない）
const NOW = new Date();
const dAdd = n => { const d = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() + n); return d; };
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const dk = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
const lk = d => d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
const D0 = dAdd(15), D1 = dAdd(20), D2 = dAdd(22), D3 = dAdd(23);
const FILE = '202701';
const SAME = '同名　太郎', OTHER = '別人　花子';
const cid = (i, name, no) => FILE + '__' + i + '__' + name.replace(/[\s　]/g, '') + '__' + no;
const mk = (i, name, no, car, o) => Object.assign({
  custId: cid(i, name, no), rowIdx: i, expiry: '2027-01-1' + (i % 9), name, no, carType: car,
  phoneHome: '', phoneMobile: '', address: '',
  dm1Date: iso(dAdd(-5)), dm1Book: '', dm2Date: iso(dAdd(2)), dm2Book: '', dm1Sent: true, dm2Sent: false,
  entryDate: '', tokuten: '-', course: null, store: '', staff: '', note: '', status: 'none',
  bookingTime: '', linkedInspDate: '',
}, o || {});
const CUSTS = [
  mk(1, SAME, 1111, 'タント', { status: 'confirm', entryDate: iso(D1), linkedInspDate: iso(D1), bookingTime: '09:00', course: 3, tokuten: '②', store: 'honten', staff: '江川京志', dm1Book: iso(dAdd(-1)), note: 'タイヤ付替' }),
  mk(2, SAME, 2222, 'ＣＸ－５'),
  mk(3, '仮予約　次郎', 3333, 'アルト', { status: 'temp', entryDate: iso(D2), linkedInspDate: iso(D2), bookingTime: '10:00', course: 2, tokuten: '①', store: 'honten', staff: '江川京志', dm1Book: iso(dAdd(-2)) }),
  mk(4, '取消　三郎', 4444, 'ワゴンＲ', { status: 'cancel', note: '他店で受けた', dm2Book: iso(dAdd(-3)) }),
  mk(5, '残り　四郎', 5555, 'ミラ', { dm2Book: iso(dAdd(-4)) }),
  mk(6, '白紙　五郎', 6666, 'ムーヴ'),
  mk(7, OTHER, 7777, 'ライフ', { status: 'confirm', entryDate: iso(D1), linkedInspDate: iso(D1), bookingTime: '11:00', course: 2, tokuten: '-', store: 'honten', staff: '江川京志', dm1Book: iso(dAdd(-1)) }),
];
const C = n => CUSTS[n - 1];
const row = (c, o) => Object.assign({ name: c.name, carType: c.carType, no: c.no, course: c.course || 2, store: 'honten', staff: '江川京志',
  tokuten: c.tokuten, note: '', time: c.bookingTime || '09:00', bookingTime: c.bookingTime || '09:00', bookingStatus: 'confirmed',
  custId: c.custId, entryDate: '', deliveryDate: '', deliveryTime: '' }, o || {});
const trace = (c, from, to, o) => row(c, Object.assign({ bookingStatus: 'cancelled', approved: false, pendingApproval: false,
  cxAt: dk(NOW), cxBy: '江川京志', cxFrom: dk(from), cxTo: to ? dk(to) : '' }, o || {}));
const band = (id, c, bk, d, car, num) => ({ id, bookingKey: bk, user: c.name, custId: c.custId,
  fy: d.getFullYear(), fm: d.getMonth(), fd: d.getDate(), ty: dAdd(0).getFullYear(), tm: d.getMonth(), td: d.getDate(),
  color: '#8b5cf6', carName: car, carNum: num });
const fixBand = (b, d) => { const e = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); b.ty = e.getFullYear(); b.tm = e.getMonth(); b.td = e.getDate(); return b; };

const seed = {
  [STOR + 'insp']: {
    // D0：①同名太郎（タント）の【日にち変更の帯】 ②別人の【キャンセルの帯】 ③同じ車の【別の回】の帯（custId が違う）
    [dk(D0)]: [
      trace(C(1), D0, D1, { seq: 11 }),
      trace(C(7), D0, null, { seq: 12 }),
      trace(C(1), D0, null, { seq: 13, custId: '202501__9__' + SAME.replace(/[\s　]/g, '') + '__1111' }),
    ],
    // D1：①別人の本予約（代車つき） ②同名太郎（タント）の本予約（代車つき）
    [dk(D1)]: [
      row(C(7), { seq: 21, bookingKey: 'insp-' + dk(D1) + '-0', loaner: 'ワゴンR (0003)', loanerId: 2 }),
      row(C(1), { seq: 22, bookingKey: 'insp-' + dk(D1) + '-1', loaner: 'ハスラー (7074)', loanerId: 1, note: 'タイヤ付替' }),
    ],
    // D3：取消三郎の【キャンセルの帯】
    [dk(D3)]: [trace(C(4), D3, null, { seq: 31 })],
  },
  [STOR + 'insp-arch']: {},
  [STOR + 'inspLimits']: {},
  [STOR + 'honten-cdow']: [], [STOR + 'honten-cdate']: [],
  [STOR + 'sanda-cdow-v2']: [], [STOR + 'sanda-cdate']: [],
  [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, badge: 'bodywork', store: 'honten' }],
  [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-cars']: [{ id: 1, name: 'ハスラー', num: '7074' }, { id: 2, name: 'ワゴンR', num: '0003' }],
  [STOR + 'sanda-cars']: [], [STOR + 'rentalcars']: [],
  [STOR + 'honten-lres']: {
    1: { [lk(D1)]: fixBand(band(901, C(1), 'insp-' + dk(D1) + '-1', D1, 'ハスラー', '7074'), D1) },
    2: { [lk(D1)]: fixBand(band(902, C(7), 'insp-' + dk(D1) + '-0', D1, 'ワゴンR', '0003'), D1) },
  },
  [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {},
  [STOR + 'custbk']: {
    [SAME + '::' + dk(D1)]: { status: 'confirmed', formData: { name: SAME, carType: 'タント', custId: C(1).custId, store: 'honten' }, dk: dk(D1), idx: 1, savedAt: 1 },
    [OTHER + '::' + dk(D1)]: { status: 'confirmed', formData: { name: OTHER, carType: 'ライフ', custId: C(7).custId, store: 'honten' }, dk: dk(D1), idx: 0, savedAt: 2 },
  },
  [STOR + 'cf-index']: [{ name: FILE, count: CUSTS.length }],
  [STOR + 'cf-' + FILE + '-index']: { name: FILE, chunks: 1, total: CUSTS.length },
  [STOR + 'cf-' + FILE + '-chunk-0']: CUSTS,
  [STOR + 'cf-search-index']: { built: Date.now(), total: CUSTS.length, chunks: 1, files: [FILE] },
  [STOR + 'cf-search-chunk-0']: CUSTS.map(c => ({ n: c.name, c: c.carType, no: c.no, p: '', a: '', e: c.expiry, f: FILE, i: c.custId })),
  [STOR + 'cust-updates']: [],
};

(async () => {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    const f = path.join(DIR, p);
    if (p.endsWith('.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fs.readFileSync(f, 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return;
    }
    fs.readFile(f, (e, dd) => { if (e) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200); res.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 980 } });
  // ★種データは【最初の1回だけ】入れる（開き直しても、前の操作の結果が残るように）
  await ctx.addInitScript(([me, stor, sd]) => {
    if (localStorage.getItem('__seeded')) return;
    localStorage.setItem('__seeded', '1');
    localStorage.setItem('__fakeFbUser', JSON.stringify({ email: me.email, uid: me.fbuid }));
    const st = {};
    st['meta/allowed'] = { [me.email.replace(/\./g, ',')]: { email: me.email, name: me.name, store: me.store, uid: me.uid, role: me.role, active: true, kind: 'staff' } };
    st['devices/dev1'] = { env: stor, e: me.email, n: me.name, names: [me.name], s: me.store, k: 'own', l: 't', at: 1, last: Date.now() };
    for (const k in sd) st['kv/' + k] = { v: JSON.stringify(sd[k]), u: Date.now() };
    localStorage.setItem('__fakeFbStore', JSON.stringify(st));
    localStorage.setItem(stor + 'auth-devid', 'dev1');
    localStorage.setItem(stor + 'auth-mine', JSON.stringify([{ uid: me.uid, name: me.name, store: me.store, email: me.email, isAdmin: true }]));
    localStorage.setItem(stor + 'auth-kind', 'own');
  }, [ME, STOR, seed]);
  const FAKE = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
  await ctx.route('https://www.gstatic.com/firebasejs/**', r =>
    r.fulfill({ status: 200, contentType: 'application/javascript', body: r.request().url().indexOf('firebase-app-compat') >= 0 ? FAKE : '' }));
  await ctx.route('https://script.google.com/**', r => r.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));

  const page = await ctx.newPage();
  const errs = [], dialogs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('dialog', async d => { dialogs.push(d.message()); await d.accept().catch(() => {}); });
  const see = async (s, ms = 25000) => { try { await page.waitForFunction(x => document.body.innerText.includes(x), s, { timeout: ms }); return true; } catch (e) { return false; } };
  const open = async (q) => { await page.goto('http://localhost:' + PORT + '/customers.html' + (q || ''), { waitUntil: 'domcontentloaded' }); const ok = await see('太郎'); await page.waitForTimeout(900); return ok; };   // ★「タント」で待たない（1台に絞ると出ない）
  const rows = () => page.evaluate(() => [...document.querySelectorAll('tbody tr')].map(r => ((r.children[1] || {}).innerText || '').trim() + '/' + ((r.children[3] || {}).innerText || '').trim()).filter(x => x.length > 1));
  const names = () => page.evaluate(() => [...document.querySelectorAll('tbody tr')].map(r => r.innerText.replace(/\s+/g, ' ')));
  const chip = () => page.evaluate(() => !!document.querySelector('[data-onlychip]'));
  const kv = k => page.evaluate(key => window.__fakeFb.get(key), STOR + k);
  const cf = async no => ((await kv('cf-' + FILE + '-chunk-0')) || []).find(c => c && c.no === no);
  const rowCls = no => page.evaluate(n => { const tr = [...document.querySelectorAll('tbody tr')].find(r => r.innerText.indexOf(String(n)) >= 0); return tr ? tr.className : '(無い)'; }, no);
  const clickEdit = async no => {
    const ok = await page.evaluate(n => { const tr = [...document.querySelectorAll('tbody tr')].find(r => r.innerText.indexOf(String(n)) >= 0); const b = tr && tr.querySelector('[data-bandedit]'); if (!b) return false; b.click(); return true; }, no);
    await page.waitForTimeout(500); return ok;
  };
  const click = async sel => { const ok = await page.evaluate(s => { const b = document.querySelector(s); if (!b || b.disabled) return false; b.click(); return true; }, sel); await page.waitForTimeout(500); return ok; };
  const st = () => page.evaluate(() => ({
    win: !!document.querySelector('[data-bandwin]'), ask: !!document.querySelector('[data-bandask]'),
    askTxt: (document.querySelector('[data-bandasktxt]') || {}).innerText || '',
    wipe: (document.querySelector('[data-bandwipe]') || {}).innerText || '',
    yes: (document.querySelector('[data-bandyes]') || {}).innerText || '',
    card: !!document.getElementById('booking-modal-scroll'),
  }));

  // ─────────────────────────────────────────────
  head('① 検索から開いた時は、選んだ1台だけが出る');
  t('顧客リストが開く（行番号つき）', await open('?find=' + encodeURIComponent(SAME) + '&file=' + FILE + '&row=2&no=2222'));
  let nm = await names();
  t('★出るのは1行だけ', nm.length === 1, nm);
  t('★それは選んだ車（ＣＸ－５・2222）', nm.length === 1 && nm[0].indexOf('2222') >= 0 && nm[0].indexOf('ＣＸ－５') >= 0, nm);
  t('★同じお名前の別の車（タント）は出ていない', !nm.some(x => x.indexOf('タント') >= 0), nm);
  t('★「検索で選んだ1台だけを表示中」のチップが出る', await chip());
  t('検索の欄にはお名前が入っている', (await page.evaluate(() => (document.querySelector('input[placeholder*="氏名・ナンバー"]') || {}).value)) === SAME);
  t('チップの「同じお名前をすべて表示」を押せた', await click('[data-onlyclear]'));
  nm = await names();
  t('★同じお名前の2行が出る', nm.length === 2 && nm.some(x => x.indexOf('タント') >= 0) && nm.some(x => x.indexOf('ＣＸ－５') >= 0), nm);
  t('★チップは消える', !(await chip()));

  await open('?find=' + encodeURIComponent(SAME) + '&file=' + FILE);
  nm = await names();
  t('行番号が無い時は今までどおり氏名で絞る（2行）', nm.length === 2, nm);
  t('その時はチップを出さない', !(await chip()));
  await open('?find=' + encodeURIComponent(SAME) + '&file=' + FILE + '&row=99&no=2222');
  nm = await names();
  t('★行番号が合わない時は絞らない（黙って0件にしない）', nm.length === 2 && !(await chip()), nm);
  await open('?find=' + encodeURIComponent(SAME) + '&file=' + FILE + '&row=2&no=9999');
  t('★ナンバーが合わない時も絞らない', (await names()).length === 2 && !(await chip()));

  await open('?find=' + encodeURIComponent(SAME) + '&file=' + FILE + '&row=1&no=1111');
  nm = await names();
  t('1台め（タント）を選んだ時はタントだけ', nm.length === 1 && nm[0].indexOf('タント') >= 0, nm);
  await page.fill('input[placeholder*="氏名・ナンバー"]', '太郎');
  await page.waitForTimeout(500);
  t('★検索の字を打ち直すと絞り込みは解ける', (await names()).length === 2 && !(await chip()));

  // ★v3.139.1（2026-11-29 ユーザー指摘）：ナンバーで探して選んだ時（&by=no）は、検索の枠にもナンバーを入れる
  const boxVal = () => page.evaluate(() => (document.querySelector('input[placeholder*="氏名・ナンバー"]') || {}).value);
  await open('?find=' + encodeURIComponent(SAME) + '&file=' + FILE + '&row=2&no=2222&by=no');
  t('★ナンバーで探した時は、検索の枠にナンバーが入る', (await boxVal()) === '2222', await boxVal());
  nm = await names();
  t('★出るのは選んだ1台だけ（ＣＸ－５）', nm.length === 1 && nm[0].indexOf('ＣＸ－５') >= 0, nm);
  await open('?find=' + encodeURIComponent(SAME) + '&file=' + FILE + '&row=99&no=2222&by=no');
  t('★その1台を引き当てられない時は、お名前のまま（黙って0件にしない）', (await boxVal()) === SAME && (await names()).length === 2, await boxVal());

  head('② 「全月から探す」で選んだ時も1台だけ');
  await open('');
  const cfxOk = await page.evaluate(() => !!document.querySelector('input[placeholder*="電話は下4桁"]'));
  t('「全月から探す」の欄がある', cfxOk);
  await page.fill('input[placeholder*="電話は下4桁"]', '2222');
  await page.waitForTimeout(900);
  const hit = await page.evaluate(() => {
    const all = [...document.querySelectorAll('div')].filter(e => e.offsetParent !== null && /ＣＸ－５/.test(e.innerText || '') && /No\.2222/.test(e.innerText || '') && e.style.cursor === 'pointer');
    if (!all.length) return false; all[all.length - 1].click(); return true;
  });
  await page.waitForTimeout(700);
  t('候補を押せた', hit);
  nm = await names();
  t('★出るのは選んだ1台だけ', nm.length === 1 && nm[0].indexOf('ＣＸ－５') >= 0, nm);
  t('★チップが出る', await chip());

  // ─────────────────────────────────────────────
  head('③ 窓に「無地（未予約に戻す）」がある');
  await open('');
  t('白紙の行の「✎ 編集」を開けた', await clickEdit(6666));
  let b6 = await page.evaluate(() => { const b = document.querySelector('[data-bandpick="none"]'); return b ? { dis: b.disabled, txt: b.innerText } : null; });
  t('★無地のボタンがある', !!b6 && b6.txt.indexOf('無地') >= 0, b6);
  t('★「予約をする前の状態に戻します」と書いてある', !!b6 && b6.txt.indexOf('予約をする前の状態') >= 0, b6);
  t('★もう無地で日付も無い行では押せない', !!b6 && b6.dis === true, b6);
  await click('[data-bandclose]');

  t('本予約の行（タント）の「✎ 編集」を開けた', await clickEdit(1111));
  if (process.env.SHOT) { await page.screenshot({ path: process.env.SHOT }); console.log('   [shot] ' + process.env.SHOT); }
  t('無地を押せた', await click('[data-bandpick="none"]'));
  let o = await st();
  t('★必ず確認が出る', o.ask, o);
  t('★「本予約 を取り消して…未予約に戻しますか？」', o.askTxt.indexOf('本予約') >= 0 && o.askTxt.indexOf('取り消して') >= 0 && o.askTxt.indexOf('未予約') >= 0, o.askTxt);
  t('★消えるもの（予約の日付・入庫日）を文で伝える', o.wipe.indexOf('予約①②') >= 0 && o.wipe.indexOf('入庫日') >= 0, o.wipe);
  t('★スケジュールの予約・赤い帯・代車も消えると伝える', o.wipe.indexOf('スケジュール') >= 0 && o.wipe.indexOf('帯') >= 0 && o.wipe.indexOf('代車') >= 0, o.wipe);
  t('★「間違えた時だけ。取りやめはキャンセル」と伝える', o.wipe.indexOf('間違えて入れた時だけ') >= 0 && o.wipe.indexOf('キャンセル') >= 0, o.wipe);
  t('★「はい、元に戻す」のボタン', o.yes.indexOf('元に戻す') >= 0, o.yes);
  if (process.env.SHOT) { const p2 = process.env.SHOT.replace(/\.png$/i, '_ask.png'); await page.screenshot({ path: p2 }); console.log('   [shot] ' + p2); }
  await click('[data-bandno]');
  let c1 = await cf(1111);
  t('★「キャンセル」を押せば何も変わらない', !!c1 && c1.status === 'confirm' && c1.entryDate === iso(D1), c1);
  t('スケジュールの予約もそのまま', !!((await kv('insp'))[dk(D1)] || [])[1]);

  head('④ 本予約 → 無地（「はい」）');
  await click('[data-bandpick="none"]');
  t('「はい、元に戻す」を押せた', await click('[data-bandyes]'));
  await page.waitForTimeout(2500);
  o = await st();
  t('窓が閉じた', !o.win, o);
  t('★予約カードは開かない', !o.card, o);
  c1 = await cf(1111);
  t('★帯が無地（未予約）になった', !!c1 && c1.status === 'none', c1);
  t('★入庫日が空', !!c1 && c1.entryDate === '' && c1.linkedInspDate === '', c1);
  t('★予約①②の日付が空（予約日も消える）', !!c1 && c1.dm1Book === '' && c1.dm2Book === '', c1);
  t('★時間・コース・特典・担当・店も取り込んだ直後の姿', !!c1 && c1.bookingTime === '' && c1.course === null && c1.tokuten === '-' && c1.staff === '' && c1.store === '', c1);
  t('備考は残す', !!c1 && c1.note === 'タイヤ付替', c1);
  t('★投函の記録・満了日・お名前・ナンバーは触らない', !!c1 && c1.dm1Date === C(1).dm1Date && c1.dm2Date === C(1).dm2Date && c1.dm1Sent === true && c1.expiry === C(1).expiry && c1.name === SAME && c1.no === 1111, c1);
  t('一覧の行も白に戻った', (await rowCls(1111)).indexOf('row-none') >= 0, await rowCls(1111));
  let insp = await kv('insp');
  t('★スケジュールの予約が外れた（帯にもならない）', ((insp[dk(D1)] || [])[1] || null) === null, (insp[dk(D1)] || [])[1]);
  t('★行は詰めない（後ろの行の紐付けを壊さない）', (insp[dk(D1)] || []).length === 2, (insp[dk(D1)] || []).length);
  t('★別の方の予約はそのまま', !!(insp[dk(D1)] || [])[0] && insp[dk(D1)][0].name === OTHER && insp[dk(D1)][0].bookingStatus === 'confirmed', (insp[dk(D1)] || [])[0]);
  t('★この方の日にち変更の帯も消えた', ((insp[dk(D0)] || [])[0] || null) === null, (insp[dk(D0)] || [])[0]);
  t('★別の方のキャンセルの帯は残る', !!(insp[dk(D0)] || [])[1] && insp[dk(D0)][1].name === OTHER && insp[dk(D0)][1].bookingStatus === 'cancelled', (insp[dk(D0)] || [])[1]);
  t('★同じ車の【別の回】の帯は残る（custId が違う）', !!(insp[dk(D0)] || [])[2] && insp[dk(D0)][2].seq === 13, (insp[dk(D0)] || [])[2]);
  let lres = await kv('honten-lres');
  t('★この方の代車の貸出が外れた', Object.keys(lres['1'] || {}).length === 0, lres['1']);
  t('★別の方の代車の貸出はそのまま', Object.keys(lres['2'] || {}).length === 1, lres['2']);
  let cb = await kv('custbk');
  t('★この方の6枠の控えが外れた', !cb[SAME + '::' + dk(D1)], Object.keys(cb));
  t('★別の方の控えはそのまま', !!cb[OTHER + '::' + dk(D1)], Object.keys(cb));
  const c2 = await cf(2222), c7 = await cf(7777);
  t('★同じお名前の別の車の行は触らない', JSON.stringify(c2) === JSON.stringify(C(2)), c2);
  t('★別の方の行は触らない', JSON.stringify(c7) === JSON.stringify(C(7)), c7);

  head('⑤ 仮予約 → 無地');
  t('仮予約の行の「✎ 編集」を開けた', await clickEdit(3333));
  await click('[data-bandpick="none"]');
  o = await st();
  t('★「仮予約 を取り消して…」と出る', o.askTxt.indexOf('仮予約') >= 0 && o.askTxt.indexOf('取り消して') >= 0, o.askTxt);
  await click('[data-bandyes]');
  await page.waitForTimeout(1800);
  const c3 = await cf(3333);
  t('★無地・入庫日なし・予約日なし', !!c3 && c3.status === 'none' && c3.entryDate === '' && c3.dm1Book === '' && c3.bookingTime === '', c3);
  t('一覧の行も白', (await rowCls(3333)).indexOf('row-none') >= 0);

  head('⑥ キャンセル → 無地（スケジュールの赤い帯も消える）');
  t('スケジュールに赤い帯がある（前提）', !!((await kv('insp'))[dk(D3)] || [])[0]);
  t('キャンセルの行の「✎ 編集」を開けた', await clickEdit(4444));
  await click('[data-bandpick="none"]');
  o = await st();
  t('★「キャンセル を取り消して…」と出る', o.askTxt.indexOf('キャンセル') >= 0 && o.askTxt.indexOf('取り消して') >= 0, o.askTxt);
  await click('[data-bandyes]');
  await page.waitForTimeout(2200);
  const c4 = await cf(4444);
  t('★無地になった', !!c4 && c4.status === 'none' && c4.dm2Book === '', c4);
  t('備考（理由）は残す', !!c4 && c4.note === '他店で受けた', c4);
  insp = await kv('insp');
  t('★スケジュールの赤い帯も消えた', ((insp[dk(D3)] || [])[0] || null) === null, (insp[dk(D3)] || [])[0]);

  head('⑦ 無地なのに予約日だけ残っている行');
  t('その行の「✎ 編集」を開けた', await clickEdit(5555));
  b6 = await page.evaluate(() => { const b = document.querySelector('[data-bandpick="none"]'); return b ? { dis: b.disabled } : null; });
  t('★日付が残っているので無地を押せる', !!b6 && b6.dis === false, b6);
  await click('[data-bandpick="none"]');
  o = await st();
  t('★「残っている予約日・入庫日を消して…」と出る', o.askTxt.indexOf('残っている予約日') >= 0, o.askTxt);
  await click('[data-bandyes]');
  await page.waitForTimeout(1500);
  const c5 = await cf(5555);
  t('★予約日が消えた', !!c5 && c5.status === 'none' && c5.dm2Book === '', c5);

  head('⑧ 開き直しても戻らない');
  await open('');
  t('タントの行は白のまま', (await rowCls(1111)).indexOf('row-none') >= 0, await rowCls(1111));
  t('スケジュールの予約は外れたまま', (((await kv('insp'))[dk(D1)] || [])[1] || null) === null);

  head('通し');
  t('警告のダイアログは1つも出ていない', dialogs.length === 0, dialogs);
  t('JSエラーが出ていない', errs.length === 0, errs.slice(0, 3));

  console.log(String.fromCharCode(10) + (fail === 0 ? '✅ PASS' : '❌ FAIL') + '  成功 ' + pass + ' / 失敗 ' + fail);
  await browser.close(); server.close();
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });

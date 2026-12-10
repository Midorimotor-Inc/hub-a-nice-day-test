// 同じ氏名・同じナンバーの車が、同じ月ファイルに何台もある時の検査（v3.158.2・2026-12-10）
//   2026-12-10 本番の現場報告：
//     「同じダイナで2台あって、ナンバーも同じ。1台が 12/15、もう1台を 12/16 に入れたいが、予約ができない」
//   操作履歴で分かったこと（同じ会社・同じ希望ナンバーで ダイナ2台＋タイタン1台）：
//     ア）2台目を入れると確認の窓が出て、OK を押すと1台目が「日にち変更」で取り消された
//     イ）予約の知らせを別のリスト画面が受けると、サーバーへは【氏名＋ナンバーが同じ3行ぜんぶ】に書いた
//        （キャンセルだったタイタンまで本予約・同じ入庫日・同じ担当になった）
//     ウ）同じ日に入れると、もう1台の予約が黙って入れ替わった
//   直し（customers.html）：
//     ・相手の予約の custId が、いまの顧客ファイルの【別の行】を指していれば別の車（cfOtherListRow）
//     ・知らせをサーバーへ書く相手は、画面の中で決めた行と同じ行だけ（updSameRow）
//     ・行の印の無い知らせが同じ月の中で2行以上に当たったら、車種で1行に絞れた時だけ当てる（updResolve）
//   実行: node same_plate_test.js   （HTML_LIST=<ファイル> で顧客リストを差し替えられる＝直す前の版で落ちることの確かめ）
const path = require('path');
const fs = require('fs');
const http = require('http');

let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }

const DIR = __dirname, PORT = 8601, STOR = 'hub-v8-dev-';
const LIST = process.env.HTML_LIST ? path.resolve(process.env.HTML_LIST) : path.join(DIR, 'customers.html');
const NL = String.fromCharCode(10);
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); } };
const head = s => console.log(NL + '■ ' + s);
const SRC = fs.readFileSync(LIST, 'utf8');

// ── 架空のお客様（リポジトリに本物の氏名を書かない）──
const NAME = '同名建設', NO = 1155;
const ID = n => '202701__' + n + '__' + NAME + '__' + NO;
const mk = (i, o) => Object.assign({
  custId: '202701__' + i + '__客' + i + '__' + (1000 + i), rowIdx: i, expiry: '2027-01-28',
  name: '客' + i, no: 1000 + i, carType: '車' + i,
  phoneHome: '', phoneMobile: '', address: '',
  dm1Date: '2026-10-18', dm1Book: '', dm2Date: '2026-10-25', dm2Book: '',
  dm1Sent: true, dm2Sent: true,
  entryDate: '', tokuten: '-', course: null, store: 'honten', staff: '', note: '', status: 'none',
  bookingTime: '', linkedInspDate: '',
}, o || {});
const ROW9 = mk(9, { custId: ID(9), name: NAME, no: NO, carType: 'ダイナ', expiry: '2027-01-02' });
const ROW60 = mk(60, { custId: ID(60), name: NAME, no: NO, carType: 'ダイナ', expiry: '2027-01-10', status: 'temp', course: 2, tokuten: '②', staff: '見本太郎' });
const ROW97 = mk(97, { custId: ID(97), name: NAME, no: NO, carType: 'タイタン', expiry: '2027-01-15', status: 'cancel', course: 2, tokuten: '②', staff: '見本太郎' });
const CUSTS = [ROW9, mk(20), ROW60, ROW97, mk(99)];

// ═══ ① 部品の決まり（ブラウザを開かない・customers.html の中の関数をそのまま取り出す）═══
const grab = (name) => {
  const m = SRC.replace(/\r\n/g, NL).indexOf(NL + 'const ' + name);
  const S = SRC.replace(/\r\n/g, NL);
  if (m < 0) throw new Error(name + ' が見つかりません');
  let i = m + 1, depth = 0, started = false;
  for (; i < S.length; i++) {
    const c = S[i];
    if (c === '{' || c === '(' || c === '[') { depth++; started = true; }
    else if (c === '}' || c === ')' || c === ']') depth--;
    else if (c === ';' && depth === 0 && started) return S.slice(m + 1, i + 1);
  }
  throw new Error(name + ' の終わりが分かりません');
};
head('① 部品の決まり');
let P = null;
try {
  const names = ['bkNorm', 'cfLive', 'cfLiveIds', 'cfOtherListRow', 'isSameVehicleRow', 'findOtherDayRows',
    'cxToday', 'cxIsTrace', 'cxPatch', 'cxMark', 'markBookingRows', 'dropBookingRows', 'applyBookingToInsp',
    'recomputeInspApproval', 'applyMahPendingRule', 'updNm', 'updNo', 'updCar', 'updRank', 'updResolve', 'updSameRow'];
  const code = names.map(grab).join(NL);
  P = {};
  new Function('exports', code + NL + names.map(n => 'exports.' + n + '=' + n + ';').join(''))(P);
} catch (e) { t('部品を取り出せる（cfOtherListRow・updSameRow がある）', false, String(e.message)); P = null; }
if (P) {
  t('部品を取り出せる（cfOtherListRow・updSameRow がある）', true);
  const FILES = [{ name: '202701', customers: CUSTS }];
  const bk = (c, dk, extra) => Object.assign({ name: c.name, carType: c.carType, no: c.no, course: 2, store: 'honten', staff: 'あ', tokuten: '-',
    bookingStatus: 'confirmed', custId: c.custId, time: '09:00', bookingTime: '09:00', seq: 1 }, extra || {});
  const act = r => r && r.name && r.bookingStatus !== 'cancelled';

  // 顧客ファイルを読んでいる時
  P.cfLive.get = () => FILES;
  const b60 = bk(ROW60, '2027-1-20');
  t('★別の行（行60）の予約は、行9 から見て「同じ車」ではない', !P.isSameVehicleRow(b60, ROW9));
  t('同じ行の予約は、もちろん同じ車', P.isSameVehicleRow(bk(ROW9), ROW9));
  t('行の印が古い予約（取り込み直しで行番号がずれた）は、今までどおり同じ車', P.isSameVehicleRow(bk(ROW9, '', { custId: '202701__8__' + NAME + '__' + NO }), ROW9));
  t('スケジュールで手打ちした予約（行の印なし）も、今までどおり同じ車', P.isSameVehicleRow(bk(ROW9, '', { custId: '' }), ROW9));
  t('車種が違えば、もともと別の車', !P.isSameVehicleRow(bk(ROW97), ROW9));

  const insp1 = { '2027-1-20': [b60] };
  t('★行60 の予約が別の日にあっても、行9 を入れる時に「移しますか」の相手にしない', P.findOtherDayRows(insp1, ROW9, '2027-1-21').length === 0);
  t('行の印が古い予約は、今までどおり「移しますか」の相手になる',
    P.findOtherDayRows({ '2027-1-20': [bk(ROW9, '', { custId: '202701__8__' + NAME + '__' + NO })] }, ROW9, '2027-1-21').length === 1);

  let r = P.applyBookingToInsp(insp1, { customer: ROW9, dkFormatted: '2027-1-21', row: bk(ROW9, '', { seq: 2 }), inspLimits: {}, movePerson: true, cxBy: 'あ' });
  t('★行9 を別の日に入れても、行60 の予約は本予約のまま（帯にならない）',
    (r.data['2027-1-20'] || []).filter(x => act(x) && x.custId === ID(60)).length === 1 && !(r.data['2027-1-20'] || []).some(x => x && x.cxTo), r.data['2027-1-20']);
  t('★行9 の予約も入る', (r.data['2027-1-21'] || []).filter(x => act(x) && x.custId === ID(9)).length === 1);

  r = P.applyBookingToInsp(insp1, { customer: ROW9, dkFormatted: '2027-1-20', row: bk(ROW9, '', { seq: 2 }), inspLimits: {}, movePerson: true, cxBy: 'あ' });
  t('★同じ日に入れても、2台とも残る（黙って入れ替えない）',
    (r.data['2027-1-20'] || []).filter(act).length === 2
    && (r.data['2027-1-20'] || []).some(x => x.custId === ID(9)) && (r.data['2027-1-20'] || []).some(x => x.custId === ID(60)), r.data['2027-1-20']);

  const insp2 = { '2027-1-20': [b60], '2027-1-21': [bk(ROW9, '', { seq: 2 })] };
  const m = P.markBookingRows(insp2, ROW9, {}, 'あ');
  t('★リストで 行9 をキャンセルにしても、行60 の予約は帯にならない',
    m && m['2027-1-20'][0].bookingStatus === 'confirmed' && m['2027-1-21'][0].bookingStatus === 'cancelled', m);
  const d = P.dropBookingRows(insp2, ROW9, {}, true);
  t('★リストで 行9 を無地に戻しても、行60 の予約は消えない',
    d && d.data['2027-1-20'][0] && d.data['2027-1-20'][0].custId === ID(60) && d.data['2027-1-21'][0] === null, d && d.data);

  // 顧客ファイルをまだ読んでいない時＝見分けられないので今までどおり
  P.cfLive.get = () => [];
  t('顧客ファイルを読んでいない時は、今までどおり同じ車とみなす（確認の窓でたずねる）', P.isSameVehicleRow(b60, ROW9));
  P.cfLive.get = () => FILES;

  // 知らせの宛先
  const U9 = { custId: ID(9), name: NAME, no: NO, status: 'confirm', entryDate: '2027-01-21', staff: 'い', ts: 5 };
  let rs = P.updResolve(U9, FILES);
  t('★行の印つきの知らせは、その1行だけに当たる', rs.rank === 3 && rs.hits.length === 1 && rs.hits[0] === ROW9, { rank: rs.rank, n: rs.hits.length });
  t('★サーバーの行と見比べる時、別の行（行60・行97）は「同じ行」ではない',
    P.updSameRow(ROW9, U9, ROW9) && !P.updSameRow(ROW9, U9, ROW60) && !P.updSameRow(ROW9, U9, ROW97));
  t('行の印が無い行どうしは、今までどおり 氏名＋ナンバー で見る',
    P.updSameRow(Object.assign({}, ROW9, { custId: '' }), { name: NAME, no: NO }, Object.assign({}, ROW9, { custId: '' })));
  rs = P.updResolve({ name: NAME, no: NO, carType: 'タイタン', status: 'confirm', ts: 6 }, FILES);
  t('★行の印が無い知らせ：車種で1行に絞れたら、その1行だけ（タイタン）', rs.rank === 2 && !rs.amb && rs.hits.length === 1 && rs.hits[0] === ROW97, { n: rs.hits.length, amb: rs.amb });
  rs = P.updResolve({ name: NAME, no: NO, carType: 'ダイナ', status: 'cancel', ts: 7 }, FILES);
  t('★行の印が無い知らせ：ダイナが2台＝決められない → 誰にも当てない', rs.amb === true && rs.hits.length === 0, { n: rs.hits.length, amb: rs.amb });
  rs = P.updResolve({ name: NAME, no: NO, status: 'cancel', ts: 8 }, FILES);
  t('★行の印も車種も無い知らせ：3台＝決められない → 誰にも当てない', rs.amb === true && rs.hits.length === 0, { n: rs.hits.length, amb: rs.amb });
  const OLD = Object.assign({}, ROW97, { custId: '202501__5__' + NAME + '__' + NO, rowIdx: 5, expiry: '2025-01-15' });
  rs = P.updResolve({ name: '客20', no: 1020, status: 'confirm', ts: 9 }, [{ name: '202701', customers: CUSTS }, { name: '202501', customers: [mk(20, { custId: '202501__3__客20__1020' })] }]);
  t('月が違うだけの同じ車（去年と今年）は、今までどおり両方に当たる', rs.rank === 2 && !rs.amb && rs.hits.length === 2, { n: rs.hits.length, amb: rs.amb });
  rs = P.updResolve({ name: NAME, no: NO, carType: 'タイタン', status: 'confirm', ts: 10 }, [{ name: '202701', customers: CUSTS }, { name: '202501', customers: [OLD] }]);
  t('今年は車種で1行に絞り、去年の1行はそのまま当たる（2行）', rs.rank === 2 && !rs.amb && rs.hits.length === 2 && rs.hits.indexOf(ROW97) >= 0 && rs.hits.indexOf(OLD) >= 0, { n: rs.hits.length, amb: rs.amb });
}

// ═══ ②〜 本物の画面（にせの firebase）═══
const seed = {
  [STOR + 'insp']: {}, [STOR + 'insp-arch']: {}, [STOR + 'inspLimits']: {}, [STOR + 'insp-limits']: {},
  [STOR + 'honten-cdow']: [], [STOR + 'honten-cdate']: [],
  [STOR + 'sanda-cdow-v2']: [3], [STOR + 'sanda-cdate']: [],
  [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, badge: 'bodywork', store: 'honten' }],
  [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-cars']: [], [STOR + 'sanda-cars']: [], [STOR + 'rentalcars']: [],
  [STOR + 'honten-lres']: {}, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {},
  [STOR + 'custbk']: {},
  [STOR + 'cf-index']: [{ name: '202701', count: CUSTS.length }],
  [STOR + 'cf-202701-index']: { name: '202701', chunks: 1, total: CUSTS.length },
  [STOR + 'cf-202701-chunk-0']: CUSTS,
  [STOR + 'cust-updates']: [],
};
const ME = { email: 'egawa@midori-m.com', fbuid: 'uid_egawa', uid: 'h7', name: '江川京志', store: 'honten', role: 'admin' };
const FIX = [2026, 11, 16];
const DK_A = '2027-01-20', DK_B = '2027-01-21';   // どちらも本店が開いている日（2027年1月の第2火曜は 1/12）

(async () => {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    const f = (p === 'customers.html') ? LIST : path.join(DIR, p);
    if (p.endsWith('.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fs.readFileSync(f, 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return;
    }
    fs.readFile(f, (e, dd) => { if (e) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200); res.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
  await ctx.addInitScript(([me, stor, sd]) => {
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
  await ctx.addInitScript(([y, m, d]) => {
    const DT = Date; const fixed = new DT(y, m - 1, d, 10, 0, 0);
    window.Date = class extends DT { constructor(...a) { if (a.length) super(...a); else super(fixed.getTime()); } static now() { return fixed.getTime(); } };
  }, FIX);
  const FAKE = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
  await ctx.route('https://www.gstatic.com/firebasejs/**', r =>
    r.fulfill({ status: 200, contentType: 'application/javascript', body: r.request().url().indexOf('firebase-app-compat') >= 0 ? FAKE : '' }));
  await ctx.route('https://script.google.com/**', r => r.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));

  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  if (process.env.LOG) page.on('console', m => { const x = m.text(); if (/SYNC|RECONCILE|CF/.test(x)) console.log('    [画面] ' + x.slice(0, 200)); });
  const dialogs = [];
  page.on('dialog', async d => { dialogs.push(d.message()); await d.accept().catch(() => {}); });   // ★確認が出たら OK を押す＝本番で起きたこと
  await page.goto('http://localhost:' + PORT + '/customers.html', { waitUntil: 'domcontentloaded' });
  const see = async (s, ms = 25000) => { try { await page.waitForFunction(x => document.body.innerText.includes(x), s, { timeout: ms }); return true; } catch (e) { return false; } };

  head('② 画面：同じお名前・同じナンバーの3行が並ぶ');
  t('顧客リストが開く', await see(NAME));
  await page.waitForTimeout(900);
  const rowsOnScreen = await page.evaluate((n) => [...document.querySelectorAll('tbody tr')].filter(x => ((x.children[1] || {}).innerText || '').indexOf(n) >= 0).map(x => (x.innerText || '').replace(/\s+/g, ' ').slice(0, 80)), NAME);
  t('3行とも出ている', rowsOnScreen.length === 3, rowsOnScreen);
  const order = rowsOnScreen.map(x => /タイタン/.test(x) ? 'T' : 'D').join('');
  t('並びは ダイナ・ダイナ・タイタン（満了日の順）', order === 'DDT', order);

  // サーバー（にせ firebase）の姿
  const srv = () => page.evaluate(([stor, name]) => {
    const c = window.__fakeFb.get(stor + 'cf-202701-chunk-0') || [];
    const rows = {};
    c.forEach(x => { if (x && x.name === name) rows[String(x.custId).split('__')[1]] = { status: x.status, entryDate: x.entryDate, staff: x.staff, tokuten: x.tokuten, note: x.note }; });
    const o = window.__fakeFb.get(stor + 'insp') || {};
    const insp = [];
    Object.keys(o).forEach(dk => (o[dk] || []).forEach(r => { if (r && r.name === name) insp.push({ dk, row: String(r.custId || '').split('__')[1] || '', st: r.bookingStatus, to: r.cxTo || '' }); }));
    const bk = Object.keys(window.__fakeFb.get(stor + 'custbk') || {}).filter(k => k.indexOf(name) === 0);
    return { rows, insp, bk };
  }, [STOR, NAME]);
  // n 番目（0はじまり）の行の帯ボタンを押して予約カードを開く
  const openCardNth = async (n) => page.evaluate(([nm, i]) => {
    const trs = [...document.querySelectorAll('tbody tr')].filter(x => ((x.children[1] || {}).innerText || '').indexOf(nm) >= 0);
    const b = trs[i] && trs[i].querySelector('[data-bandstatus]');
    if (!b) return false; b.click(); return true;
  }, [NAME, n]);
  const fillAndConfirm = async (dk, time, course) => {
    if (!(await page.$('[data-custmon]'))) {
      await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /カレンダーを開く/.test(x.innerText || '')); if (b) b.click(); });
      await page.waitForTimeout(300);
    }
    for (let i = 0; i < 24; i++) {
      if (await page.$('[data-custday="' + dk + '"]')) break;
      const cur = await page.evaluate(() => { const e = document.querySelector('[data-custmon]'); return e ? e.getAttribute('data-custmon') : null; });
      if (!cur) break;
      await page.evaluate((fwd) => {
        const box = document.querySelector('[data-custmon]').closest('div').parentElement;
        const bs = [...box.querySelectorAll('button')];
        (fwd ? bs[bs.length - 1] : bs[0]).click();
      }, dk.slice(0, 7) > cur);
      await page.waitForTimeout(200);
    }
    await page.waitForSelector('[data-custday="' + dk + '"]', { timeout: 8000 });
    await page.click('[data-custday="' + dk + '"]');
    await page.waitForTimeout(250);
    await page.click('[data-bmfield="time"]');
    await page.waitForTimeout(200);
    await page.click('[data-timeopt="' + time + '"]');
    await page.waitForTimeout(200);
    if (course) await page.evaluate((c) => { const g = document.querySelector('[data-bmfield="course"]'); const b = [...g.querySelectorAll('button')].find(x => x.innerText.indexOf(c) >= 0); if (b) b.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); }, course);
    await page.waitForTimeout(200);
    const r = await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find(x => /^(保存中|✓ 本予約)/.test((x.innerText || '').trim()) && x.offsetParent !== null);
      if (b) { b.click(); return true; } return false;
    });
    await page.waitForTimeout(400);
    const err = await page.evaluate(() => { const e = [...document.querySelectorAll('div')].find(x => /本予約には/.test(x.innerText || '') && x.children.length === 0); return e ? e.innerText : null; });
    if (err) console.log('    （カードの赤字）' + err);
    return r;
  };

  head('③ 2台目のダイナ（行60）を 1/20 に、1台目のダイナ（行9）を 1/21 に入れる');
  t('行60 のカードが開く', await openCardNth(1));
  t('1/20 10:00 で「✓ 本予約」を押せた', await fillAndConfirm(DK_A, '10:00', null));
  await page.waitForTimeout(5000);
  let s = await srv();
  t('スケジュールの 1/20 に 行60 の予約が入る', s.insp.length === 1 && s.insp[0].row === '60' && s.insp[0].st === 'confirmed' && s.insp[0].dk === '2027-1-20', s.insp);
  dialogs.length = 0;
  t('行9 のカードが開く', await openCardNth(0));
  t('1/21 11:00 で「✓ 本予約」を押せた', await fillAndConfirm(DK_B, '11:00', 'クイック'));
  await page.waitForTimeout(6000);
  t('★★「すでに 1/20 に入っています。移しますか」の窓が出ない（別の行の車なので）', !dialogs.some(m => /すでに/.test(m)), dialogs);
  s = await srv();
  const a60 = s.insp.filter(x => x.row === '60'), a9 = s.insp.filter(x => x.row === '9');
  t('★★行60 の 1/20 の予約は本予約のまま（日にち変更の帯にならない）', a60.length === 1 && a60[0].st === 'confirmed' && !a60[0].to, s.insp);
  t('★★行9 の 1/21 の予約も入る', a9.length === 1 && a9[0].st === 'confirmed' && a9[0].dk === '2027-1-21', s.insp);
  t('★リスト（サーバー）：行9＝本予約 1/21', s.rows['9'] && s.rows['9'].status === 'confirm' && s.rows['9'].entryDate === DK_B, s.rows['9']);
  t('★リスト（サーバー）：行60＝本予約 1/20', s.rows['60'] && s.rows['60'].status === 'confirm' && s.rows['60'].entryDate === DK_A, s.rows['60']);
  t('★リスト（サーバー）：タイタン（行97）はキャンセルのまま', s.rows['97'] && s.rows['97'].status === 'cancel' && !s.rows['97'].entryDate, s.rows['97']);
  t('カレンダー用の控えは2日ぶん', s.bk.length === 2, s.bk);

  head('④ 行9 あての知らせが届いても、行60・タイタンには書かない（本番で3行そろって書き換わった所）');
  // ほかの画面が積んだ知らせの形（リストからの予約・スケジュールの保存が出すもの）
  await page.evaluate(([stor, id, name, no, dk]) => {
    window.__fakeFb.set(stor + 'cust-updates', [{ custId: id, name, no, status: 'confirm', entryDate: dk, linkedInspDate: dk,
      store: 'honten', bookingTime: '11:00', course: 2, tokuten: '①', staff: '知らせの人', note: '知らせメモ', ts: Date.now() + 1000 }]);
  }, [STOR, ID(9), NAME, NO, DK_B]);
  await page.waitForTimeout(32000);
  s = await srv();
  t('★知らせのとおり 行9 の担当・特典・備考が変わる', s.rows['9'].staff === '知らせの人' && s.rows['9'].tokuten === '①' && s.rows['9'].note === '知らせメモ', s.rows['9']);
  t('★★行60 は1文字も変わらない（入庫日 1/20・担当・特典）', s.rows['60'].entryDate === DK_A && s.rows['60'].staff === '見本太郎' && s.rows['60'].tokuten === '②' && s.rows['60'].note === '', s.rows['60']);
  t('★★タイタン（行97）はキャンセルのまま・入庫日なし', s.rows['97'].status === 'cancel' && !s.rows['97'].entryDate && s.rows['97'].staff === '見本太郎', s.rows['97']);
  t('待ち行列から、その知らせは片づいている', await page.evaluate((stor) => (window.__fakeFb.get(stor + 'cust-updates') || []).length === 0, STOR));

  head('⑤ 行の印が無い知らせ（スケジュールで手打ちした予約）');
  await page.evaluate(([stor, name, no]) => {
    window.__fakeFb.set(stor + 'cust-updates', [{ custId: '', name, no, carType: 'ダイナ', status: 'cancel', entryDate: '', linkedInspDate: '', ts: Date.now() + 2000 }]);
  }, [STOR, NAME, NO]);
  await page.waitForTimeout(20000);
  s = await srv();
  t('★★ダイナが2台＝どちらか決められない → 3行とも変えない',
    s.rows['9'].status === 'confirm' && s.rows['9'].entryDate === DK_B && s.rows['60'].status === 'confirm' && s.rows['60'].entryDate === DK_A && s.rows['97'].status === 'cancel', s.rows);
  t('★「自動で反映できない方がいます」の帯が出る', !!(await page.$('[data-ambupd]')));
  await page.evaluate(([stor, name, no]) => {
    window.__fakeFb.set(stor + 'cust-updates', [{ custId: '', name, no, carType: 'タイタン', status: 'confirm', entryDate: '2027-01-25', linkedInspDate: '2027-01-25', ts: Date.now() + 3000 }]);
  }, [STOR, NAME, NO]);
  await page.waitForTimeout(32000);
  s = await srv();
  t('★車種で1行に絞れる知らせ（タイタン）は、タイタンの行だけに当たる', s.rows['97'].status === 'confirm' && s.rows['97'].entryDate === '2027-01-25', s.rows['97']);
  t('★★その時もダイナ2台は変わらない', s.rows['9'].entryDate === DK_B && s.rows['9'].status === 'confirm' && s.rows['60'].entryDate === DK_A && s.rows['60'].staff === '見本太郎', s.rows);
  s = await srv();
  t('スケジュールの2件はそのまま', s.insp.filter(x => x.st === 'confirmed').length === 2, s.insp);

  head('⑥ 中身の見張り');
  t('★サーバーへ書く相手は updSameRow（氏名＋ナンバーが同じ行ぜんぶ、に戻していない）',
    /const _hitOf=bc=>_ups\.find\(x=>updSameRow\(x\.c,x\.u,bc\)\);/.test(SRC) && !/updRank\(x\.u,bc\)>=2\);/.test(SRC));
  t('★読み返しも当てた行そのもので見る', /chk\.customers\.find\(bc=>bc&&updSameRow\(x\.c,x\.u,bc\)\)/.test(SRC));
  t('★同じ車かどうかは「リストの別の行か」を先に見る', /const isSameVehicleRow=\(r,c\)=>!!r&&!!c&&!cfOtherListRow\(r\.custId,c\.custId\)&&/.test(SRC));
  t('★いまの顧客ファイルを渡している（cfLive.get）', /cfLive\.get=\(\)=>filesRef\.current;/.test(SRC));
  t('★待ち行列の差し替えは、行の印が両方あれば行の印だけで見る', /const _sameCust=u=>\(u\.custId&&customer\.custId\)\?\(u\.custId===customer\.custId\):/.test(SRC));

  head('通し');
  t('JSエラーが出ていない', errs.length === 0, errs.slice(0, 3));
  await browser.close(); server.close();
  console.log(NL + (fail === 0 ? '✅ PASS' : '❌ FAIL') + '  成功 ' + pass + ' / 失敗 ' + fail);
  process.exit(fail === 0 ? 0 : 1);
})();

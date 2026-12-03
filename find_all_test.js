// 全体検索の検査（v3.144.0・2026-12-01 ユーザー指示）
//   「スケジュール画面にある検索ボタン…このシステムすべての検索ができるように。備考欄、メモ欄のコメントの中に入っている文字も
//     拾えるように、曖昧検索できるように。で、そのヒットしたものがどこのものなのか、わかるように」
//   ここで見ること：
//     ① あいまい検索の部品（cfxFz*）が PC・顧客リスト・スマホで同じ字／決まりどおりに動く
//     ② 備考・メモ・予定・代車・車両・顧客リストの備考まで探せる
//     ③ ひらがな／カタカナ・半角カナ・旧字体でも当たる／言葉を区切ると「どれも入っているもの」
//     ④ どこのものか（📍 場所）と、当たった欄・その前後の文が出る／まとまりごとの見出しと数
//     ⑤ 押すと、その場所（その日のスケジュール・代車管理・車両管理・予定の窓）へ移る
//     ⑥ 担当の名前では予約がずらっと出ない／顧客ファイルの数え方は今までどおり／何も保存しない
//   ★お名前・車はすべて架空。Firestore にはつながない。日付は今日から数える（決め打ちにしない）。
//   実行: node find_all_test.js     （SHOT=<保存先.png> で検索の画面も撮れる）
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const DIR = __dirname, PORT = 8556, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10);
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 520)); } };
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
const dk = x => x.getFullYear() + '-' + (x.getMonth() + 1) + '-' + x.getDate();
const iso = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
const md = x => (x.getMonth() + 1) + '/' + x.getDate();
const res = (id, user, a, b, more) => Object.assign({ id, user, fy: D(a).getFullYear(), fm: D(a).getMonth(), fd: D(a).getDate(), ty: D(b).getFullYear(), tm: D(b).getMonth(), td: D(b).getDate(), color: '#2563eb' }, more || {});
const M1 = '202701';
const cust = (i, name, car, over) => Object.assign({ custId: M1 + '__' + i + '__' + name + '__' + (1000 + i), rowIdx: i, expiry: '2027-01-20', name, no: 1000 + i, carType: car,
  phoneHome: '', phoneMobile: '090-5555-' + (1000 + i), address: '', dm1Date: '', dm1Book: '', dm2Date: '', dm2Book: '', entryDate: '', tokuten: '-', course: null,
  store: 'honten', staff: '', note: '', status: 'none', bookingTime: '', linkedInspDate: '' }, over || {});
const ROWS = [cust(1, '顧客 六郎', 'ワゴンR', { note: 'リコール案内済み・次回はスタッドレスの相談' }), cust(2, '名簿 七郎', 'ミラ', { address: '三田市けやき台1-2-3', noChi: '神戸', noBun: '580', noKana: 'さ' })];   // 七郎だけフルナンバー（v3.155.1）
const cfxRow = (c, f) => Object.assign({ n: c.name, c: c.carType, no: c.no, p: [c.phoneMobile, c.phoneHome].filter(Boolean).join('/'), a: c.address || '', e: c.expiry, f, i: c.custId },
  (c.noChi && c.noBun && c.noKana) ? { h: c.noChi + c.noBun + c.noKana } : {});
const DA = D(3), DB = D(4), DC = D(5), DD = D(6);
const SEED = {
  [STOR + 'insp']: {
    [dk(DA)]: [
      { name: '検索 一郎', user: '検索 花子', staff: '江川京志', carType: 'スペーシア ギア', no: '4321', course: 2, time: '10:00', store: 'honten', seq: 1, bookingStatus: 'confirmed',
        phone: '090-2222-3333', address: '三田市弥生が丘5-1', note: '入庫時にドラレコ取付の相談あり。前回は左のミラーにキズ' },
      { name: '髙橋 次郎', staff: '江川京志', carType: 'ハスラー', no: '7788', course: 2, time: '13:00', store: 'sanda', seq: 2, bookingStatus: 'confirmed',
        deliveryDate: iso(DB), deliveryNote: '洗車してから納車。夕方に電話' },
    ],
  },
  [STOR + 'insp-arch']: {},
  [STOR + 'honten-sched']: { [dk(DB)]: { '10:00': { name: '整備 三郎', staff: '江川京志', carType: 'アルト', no: '2468', work: '', content: '冬タイヤへ交換・エンジンオイルも', store: 'honten', id: 11, at: 1 } } },
  [STOR + 'sanda-sched']: {},
  [STOR + 'honten-memo']: { [dk(DC)]: [{ content: '部品商の営業さんが14時に来店（バッテリーの件）', by: '江川京志', at: 1 }] },
  [STOR + 'sanda-memo']: { [dk(DC)]: [{ content: '代車の洗車をお願いします' }] },
  [STOR + 'honten-offnote']: { [dk(DC) + '::江川京志']: '歯医者のため午後から' }, [STOR + 'sanda-offnote']: {},
  [STOR + 'mysched']: { m1: { dk: dk(DD), time: '13:00', end: '14:00', title: '保険の更新面談', memo: '必要書類：印鑑と免許証', owner: '江川京志', uid: 'h7', at: 1 } },
  [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, badge: 'bodywork', store: 'honten' }],
  [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-cars']: [{ id: 1, name: 'ハスラー', num: '7074' }, { id: 2, name: 'アルト', num: '1234' }],
  [STOR + 'sanda-cars']: [{ id: 9, name: 'ラパン', num: '999' }],
  [STOR + 'rentalcars']: [{ id: 'r1', name: 'スペカス', num: '8971' }],
  [STOR + 'honten-lres']: { '1': {}, '2': { a: res(201, '代車 四郎', 8, 10, { carName: 'アルト', carNum: '1234' }) } },
  [STOR + 'sanda-lres']: { '9': {} },
  [STOR + 'rres']: { 'r1': { x: res(301, '借用 五郎', 9, 12, { carId: 'r1' }) } },
  [STOR + 'carban']: { 'h:1': { from: iso(D(20)), to: '', note: '車両の入れ替え予定のため', by: '江川京志', at: 1 } },
  [STOR + 'vehicles-v2']: [{ id: 'v1', group: 'loaner', name: 'エブリイ', num: '神戸480あ5566', plate4: '5566', purpose: '社用車', store: 'honten', tire: 'summer', maker: 'スズキ',
    firstReg: '2024-04', expiry: '2027-04-10', inspections: {}, docs: [], note: 'ルーフキャリア付き・配達用', archived: false, createdAt: 1 }],
  [STOR + 'custbk']: {}, [STOR + 'cust-updates']: [],
  [STOR + 'honten-cdow']: [], [STOR + 'honten-cdate']: [],
  [STOR + 'cf-index']: [{ name: M1, count: ROWS.length }],
  [STOR + 'cf-' + M1 + '-index']: { name: M1, chunks: 1, total: ROWS.length },
  [STOR + 'cf-' + M1 + '-chunk-0']: ROWS,
  [STOR + 'cf-search-index']: { built: Date.now(), total: ROWS.length, chunks: 1, files: [M1] },
  [STOR + 'cf-search-chunk-0']: ROWS.map(c => cfxRow(c, M1)),
};

(async () => {
  // ── ① 部品 ─────────────────────────────────────────────────────
  head('① あいまい検索の部品（cfxFz*）');
  const SRC = { pc: fs.readFileSync(path.join(DIR, 'index_dev.html'), 'utf8').replace(/\r/g, ''), list: fs.readFileSync(path.join(DIR, 'customers.html'), 'utf8').replace(/\r/g, ''), sp: fs.readFileSync(path.join(DIR, 'mobile.html'), 'utf8').replace(/\r/g, '') };
  const cut = s => { const a = s.indexOf('// ★あいまい検索（v3.144.0'), b = s.indexOf('const cfxFzHit'); return (a < 0 || b < 0) ? '' : s.slice(a, s.indexOf(NL, b) + 1); };
  const P = cut(SRC.pc);
  t('★3つのファイルに同じ字で入っている（1文字も違わない）', P.length > 800 && P === cut(SRC.list) && P === cut(SRC.sp), [P.length, cut(SRC.list).length, cut(SRC.sp).length]);
  const hitOf = s => { const a = s.indexOf('const cfxSearch = '), b = s.indexOf('const groups = new Map();', a); return (a < 0 || b < 0) ? '' : s.slice(a, b); };
  t('★顧客ファイルの探し方（cfxSearch）も3つで同じ・あいまい検索を通している', hitOf(SRC.pc).length > 100 && hitOf(SRC.pc) === hitOf(SRC.list) && hitOf(SRC.pc) === hitOf(SRC.sp) && hitOf(SRC.pc).indexOf('cfxFzHit(terms') > 0);
  t('★人をまとめる鍵（cfxPersonKey）は cfxNorm のまま（まとめ方は変えていない）', /const cfxPersonKey = r => 'v:' \+ cfxNorm\(r\.n\)/.test(SRC.pc) && SRC.pc.indexOf("const cfxNorm = s => String(s == null ? '' : s).normalize('NFKC').toLowerCase()") > 0);
  const m = {}; new Function('m', P + NL + 'm.fz=cfxFz;m.terms=cfxFzTerms;m.hit=cfxFzHit;m.map=cfxFzMap;')(m);
  t('ひらがな＝カタカナ＝半角カナ', m.fz('スペーシア') === m.fz('すぺーしあ') && m.fz('ｽﾍﾟｰｼｱ') === m.fz('スペーシア') && m.fz('ﾄﾞﾗﾚｺ') === m.fz('ドラレコ'), [m.fz('ｽﾍﾟｰｼｱ'), m.fz('スペーシア')]);
  t('全角＝半角・大文字＝小文字・空白やハイフンは外す', m.fz('ＡＢＣ　１２３') === 'abc123' && m.fz('090-1234-5678') === '09012345678');
  t('旧字体・異体字をそろえる（髙＝高・﨑＝崎・齋＝斎＝斉・邊＝邉＝辺・澤＝沢・濱＝浜）', m.fz('髙橋') === m.fz('高橋') && m.fz('山﨑') === m.fz('山崎') && m.fz('齋藤') === m.fz('斉藤') && m.fz('斎藤') === m.fz('齊藤') && m.fz('渡邊') === m.fz('渡辺') && m.fz('渡邉') === m.fz('渡辺') && m.fz('澤田') === m.fz('沢田') && m.fz('濱田') === m.fz('浜田'));
  t('小さい字（っゃゅょ）は大きい字と同じ', m.fz('ちょっと') === m.fz('ちよつと'));
  t('★漢字を読みには直さない（「こうかん」で「交換」は当てない＝当たりすぎない）', m.hit(m.terms('こうかん'), ['冬タイヤへ交換']) === false);
  t('★言葉を区切ると、どの言葉も入っているものだけ（順番・欄は問わない）', m.hit(m.terms('タイヤ　交換'), ['交換する', 'ふゆたいや']) === true && m.hit(m.terms('タイヤ 車検'), ['冬タイヤへ交換']) === false);
  t('記号や空白だけの時は探さない', m.terms('　ー　・').length === 0);
  const mp = m.map('ｽﾍﾟｰｼｱ ギア'); t('当たった所の位置を元の文へ戻せる（字の数と位置の数が合う）', mp.f === 'すぺしあぎあ' && mp.at.length === mp.f.length, mp);
  const fm = SRC.pc.slice(SRC.pc.indexOf('const FindModal=memo(('), SRC.pc.indexOf('//  空き枠検索'));
  t('★検索の画面は保存しない（sSet・writeVerified・fbTxn・fbSet を呼んでいない）', fm.length > 3000 && !/\b(sSet|writeVerified|fbTxn|fbSet|persist[A-Z]\w*)\(/.test(fm));
  t('★<select>・type=date・inputMode を足していない', fm.indexOf('<select') < 0 && fm.indexOf('type="date"') < 0 && fm.indexOf('inputMode') < 0);

  // ── ブラウザの支度 ──────────────────────────────────────────────
  const server = http.createServer((req, r2) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p.endsWith('.html')) { r2.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r2.end(fs.readFileSync(path.join(DIR, p), 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;').replace(/const AUTH_REQUIRED=(true|false);/, 'const AUTH_REQUIRED=false;')); return; }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { r2.writeHead(404); r2.end('nf'); return; } r2.writeHead(200); r2.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  await ctx.addInitScript(signedInInit, [ME, STOR]);
  ctx.route('https://www.gstatic.com/firebasejs/**', route => {
    const u = route.request().url();
    const extra = NL + '(function(){ const s=' + JSON.stringify(SEED) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();';
    return route.fulfill({ status: 200, contentType: 'application/javascript', body: (u.indexOf('firebase-app-compat') >= 0) ? FAKE_FB + extra : '' });
  });
  ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
  const see = async (page, s, ms = 25000) => { try { await page.waitForFunction(x => document.body.innerText.includes(x), s, { timeout: ms }); return true; } catch (e) { return false; } };
  const click = (page, s) => page.evaluate(x => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes(x) && e.offsetParent !== null); if (b) { b.click(); return true; } return false; }, s);
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  page.on('dialog', async d => { await d.accept().catch(() => {}); });
  await page.goto('http://localhost:' + PORT + '/index_dev.html', { waitUntil: 'domcontentloaded' });
  await see(page, ME.name); await click(page, ME.name); await click(page, 'でログイン');
  await see(page, 'スケジュール'); await page.waitForTimeout(1500);
  const snap = () => page.evaluate(stor => { const o = {}; ['insp', 'honten-sched', 'honten-memo', 'sanda-memo', 'mysched', 'honten-lres', 'rres', 'carban', 'vehicles-v2', 'cf-' + '202701' + '-chunk-0', 'honten-offnote'].forEach(k => { let v = null; try { v = window.__fakeFb.get(stor + k); } catch (e) {} o[k] = JSON.stringify(v == null ? null : v); }); return o; }, STOR);
  const before = await snap();

  const openFind = async () => {
    const ok = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.replace(/\s/g, '') === '検索' && e.offsetParent !== null); if (b) { b.click(); return true; } return false; });
    await page.waitForTimeout(700); return ok && await page.evaluate(() => !!document.querySelector('[data-findmodal]'));
  };
  const typeIn = async (q) => { const ok = await page.evaluate(x => {
    const i = [...document.querySelectorAll('input[data-searchq]')].find(e => e.offsetParent !== null); if (!i) return false;
    const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; s.call(i, x); i.dispatchEvent(new Event('input', { bubbles: true })); return true; }, q);
    await page.waitForTimeout(450); return ok; };
  const rows = () => page.evaluate(() => [...document.querySelectorAll('[data-findmodal] [data-findrow]')].map(r => { const f = r.querySelector('[data-findfld]');
    return { kind: r.getAttribute('data-findrow'), txt: r.innerText.replace(/\s+/g, ' ').trim(), where: ((r.querySelector('[data-findwhere]') || {}).innerText || '').replace(/\s+/g, ' ').trim(),
      fld: f ? f.getAttribute('data-findfld') : '', fldTxt: f ? f.innerText.replace(/\s+/g, ' ') : '', marks: [...r.querySelectorAll('mark')].map(x => x.innerText), w: Math.round(r.getBoundingClientRect().width), sw: r.scrollWidth }; }));
  const heads = () => page.evaluate(() => [...document.querySelectorAll('[data-findmodal] [data-findhead]')].map(h => h.getAttribute('data-findhead') + ':' + h.innerText.replace(/\s+/g, ' ').trim()));
  const tabN = id => page.evaluate(k => { const b = document.querySelector('[data-findtab="' + k + '"]'); return b ? b.innerText.replace(/\s+/g, ' ').trim() : ''; }, id);
  const total = () => page.evaluate(() => ((document.querySelector('[data-findtotal]') || {}).innerText || '').trim());
  const search = async q => { await typeIn(q); return rows(); };

  // ── ② 備考・メモまで探せる／どこのものか ─────────────────────────
  head('② 備考・メモ・予定・代車・車両まで探せる／どこのものかが出る');
  t('検索を開ける', await openFind());
  await page.waitForTimeout(2500);   // 顧客ファイル・顧客リストの備考の読み込み待ち
  t('★開いた時に、あいまい検索の説明が出ている', await page.evaluate(() => { const e = document.querySelector('[data-findhelp]'); return !!e && /ひらがな／カタカナ/.test(e.innerText) && /空白で区切る/.test(e.innerText); }));
  let r = await search('ドラレコ');
  t('★★車検の【備考】の中の言葉で当たる（1件）', r.length === 1 && r[0].kind === 'i' && /検索 一郎 様/.test(r[0].txt), r);
  t('★★どこのものか：「📍 本店のスケジュール・車検の予約」', r.length === 1 && /📍 本店のスケジュール・車検の予約/.test(r[0].where), r[0] && r[0].where);
  t('★★当たった欄（備考）と、その前後の文が出る・当たった字に色', r.length === 1 && r[0].fld === '備考' && /ドラレコ取付の相談/.test(r[0].fldTxt) && r[0].marks.indexOf('ドラレコ') >= 0, r[0]);
  t('★日にち・種類・お名前・車種・店が1行目に出る', r.length === 1 && r[0].txt.indexOf(md(DA)) >= 0 && /車検/.test(r[0].txt) && /スペーシア ギア/.test(r[0].txt) && /本店/.test(r[0].txt), r[0] && r[0].txt);
  t('★行が横にはみ出さない', r.length === 1 && r[0].sw <= r[0].w + 1, r[0]);
  t('★「すべて」ではまとまりの見出しと件数が出る', (await heads()).join('|') === 'insp:🚗 車検の予約 1件', await heads());
  t('★全部の数と、札ごとの数', (await total()) === '1件' && (await tabN('all')) === 'すべて 1' && (await tabN('insp')) === '車検 1' && (await tabN('memo')) === '備考・メモ 0', [await total(), await tabN('insp'), await tabN('memo')]);
  r = await search('バッテリー');
  t('★★スケジュールの【備考・メモ】の中の言葉で当たる', r.length === 1 && r[0].kind === 'm' && /部品商の営業さん/.test(r[0].txt) && r[0].txt.indexOf(md(DC)) >= 0 && r[0].marks.indexOf('バッテリー') >= 0, r);
  t('★どこのものか：「本店のスケジュール・備考メモ（担当者：…）」', r.length === 1 && /📍 本店のスケジュール・備考メモ（担当者：江川京志）/.test(r[0].where), r[0] && r[0].where);
  r = await search('洗車');
  t('★★同じ言葉が別の場所にあれば、両方出る（三田店の備考メモ＋車検の納車日の備考）', r.length === 2 && r.some(x => x.kind === 'm' && /三田店のスケジュール・備考メモ/.test(x.where)) && r.some(x => x.kind === 'i' && x.fld === '納車日の備考' && /三田店のスケジュール・車検の予約/.test(x.where)), r);
  t('★見出しが2つに分かれる（車検／備考・メモ）', (await heads()).length === 2 && /^insp:/.test((await heads())[0]) && /^memo:/.test((await heads())[1]), await heads());
  r = await search('歯医者');
  t('★休日メモも当たる（だれの休日メモかが出る）', r.length === 1 && r[0].kind === 'o' && /本店のスタッフ休日・江川京志 さんの休日メモ/.test(r[0].where), r);
  r = await search('免許証');
  t('★★共有スケジュールの【メモ】で当たる（件名・時間・だれの予定か）', r.length === 1 && r[0].kind === 'p' && /保険の更新面談/.test(r[0].txt) && /13:00〜14:00/.test(r[0].txt) && /共有スケジュール（江川京志 さんの予定）/.test(r[0].where) && r[0].fld === 'メモ', r);
  r = await search('スタッドレス');
  t('★★顧客リストの【備考】で当たる（どの月のリストかが出る）', r.length === 1 && r[0].kind === 'n' && /顧客 六郎 様/.test(r[0].txt) && /📍 顧客リスト 202701 の備考/.test(r[0].where) && r[0].fld === '備考' && /スタッドレスの相談/.test(r[0].fldTxt), r);
  t('★備考で当たった分は「備考・メモ」に数える（顧客ファイルの数は増やさない）', (await tabN('memo')) === '備考・メモ 1' && /^顧客ファイル 0$/.test(await tabN('cust')), [await tabN('memo'), await tabN('cust')]);
  r = await search('代車 四郎');
  t('★代車の貸出が当たる（車・期間・どの店の代車管理か）', r.length === 1 && r[0].kind === 'l' && /アルト（1234）/.test(r[0].txt) && r[0].txt.indexOf(md(D(8)) + '〜' + md(D(10))) >= 0 && /本店の代車管理・代車の貸出/.test(r[0].where), r);
  r = await search('借用');
  t('★レンタカーの貸出が当たる', r.length === 1 && r[0].kind === 'r' && /スペカス（8971）/.test(r[0].txt) && /代車管理・レンタカーの貸出/.test(r[0].where), r);
  r = await search('入れ替え予定');
  t('★貸出禁止のメモが当たる（どの車か）', r.length === 1 && r[0].kind === 'b' && /車両の入れ替え予定のため/.test(r[0].txt) && /ハスラー（7074）/.test(r[0].txt) && /本店の代車管理の貸出禁止/.test(r[0].where), r);
  r = await search('ルーフキャリア');
  t('★車両管理のメモが当たる', r.length === 1 && r[0].kind === 'v' && /エブリイ/.test(r[0].txt) && /ダッシュボード → 車両管理/.test(r[0].where) && r[0].fld === 'メモ', r);
  r = await search('弥生が丘');
  t('★車検の住所・電話でも当たる', r.length === 1 && r[0].fld === '住所' && (await search('09022223333')).length === 1, r);
  r = await search('検索 花子');
  t('★車検証の使用者でも当たる', r.length === 1 && r[0].fld === '車検証の使用者', r);

  // ── ③ あいまい ──────────────────────────────────────────────────
  head('③ あいまい検索（かな・半角・旧字体・言葉を区切る）');
  r = await search('どられこ');
  t('★★ひらがなで打ってもカタカナの言葉に当たる・色も付く', r.length === 1 && r[0].kind === 'i' && r[0].marks.indexOf('ドラレコ') >= 0, r);
  r = await search('ﾄﾞﾗﾚｺ');
  t('★半角カナでも当たる', r.length === 1 && r[0].kind === 'i', r);
  r = await search('すぺーしあぎあ');
  t('★車種も、ひらがな・空白なしで当たる（スペーシア ギア）', r.length === 1 && r[0].kind === 'i' && r[0].marks.join('').replace(/\s/g, '') === 'スペーシアギア', r);
  r = await search('高橋');
  t('★★「高橋」で「髙橋」さんが出る（旧字体）', r.length === 1 && /髙橋 次郎 様/.test(r[0].txt) && r[0].marks.indexOf('髙橋') >= 0, r);
  r = await search('タイヤ　オイル');
  t('★★言葉を2つ打つと、両方入っているものが出る（整備の【内容】）', r.length === 1 && r[0].kind === 's' && r[0].fld === '内容' && r[0].marks.indexOf('タイヤ') >= 0 && r[0].marks.indexOf('オイル') >= 0 && /本店のタイムスケジュール・整備の予約/.test(r[0].where), r);
  r = await search('タイヤ 車検');
  t('★片方しか入っていなければ出ない', r.length === 0 && (await total()) === '0件' && await page.evaluate(() => /見つかりませんでした/.test(document.querySelector('[data-findmodal]').innerText)), r);
  r = await search('たいや 整備');
  t('★お名前と中身を組み合わせて絞れる（「整備 三郎」さんの「タイヤ」）', r.length === 1 && r[0].kind === 's', r);
  r = await search('前回 ミラー');
  t('★長い備考は、当たった所の前後を切り出して出す', r.length === 1 && /ミラーにキズ/.test(r[0].fldTxt) && r[0].marks.indexOf('前回') >= 0, r);

  // ── ④ 当たりすぎない・今までどおり ────────────────────────────
  head('④ 担当の名前では出ない／顧客ファイルの数え方は今までどおり');
  r = await search('江川');
  t('★★担当・書いた人・予定の持ち主の名前では、予約やメモがずらっと出ない', r.length === 0 && (await total()) === '0件', r);
  r = await search('けやき台');
  t('★顧客ファイルは今までどおり（住所でも当たる・1人）', r.length === 1 && r[0].kind === 'c' && /名簿 七郎/.test(r[0].txt) && /^顧客ファイル 1$/.test(await tabN('cust')) && /📍 顧客リスト 202701/.test(r[0].where), [r, await tabN('cust')]);
  r = await search('1001');
  t('★数字だけの時は今までどおり（ナンバー・電話の数字で探す）', r.some(x => x.kind === 'c' && /顧客 六郎/.test(x.txt)), r);
  t('★フルナンバーの無い人は4桁のまま（No.1001）', r.some(x => x.kind === 'c' && /No\.1001/.test(x.txt) && !/No\.[^0-9]+1001/.test(x.txt)), r);
  r = await search('神戸580さ');
  t('★フルナンバーで探せて、フルで出る（No.神戸580さ1002）', r.length === 1 && r[0].kind === 'c' && /名簿 七郎/.test(r[0].txt) && /No\.神戸580さ1002/.test(r[0].txt), r);
  r = await search('4321');
  t('★ナンバー4桁で車検の予約が出る', r.length === 1 && r[0].kind === 'i' && r[0].marks.indexOf('4321') >= 0, r);
  // 札で絞る
  await search('洗車');
  await page.evaluate(() => document.querySelector('[data-findtab="memo"]').click()); await page.waitForTimeout(300);
  r = await rows();
  t('★「備考・メモ」の札を押すと、その分だけになる', r.length === 1 && r[0].kind === 'm', r);
  await page.evaluate(() => document.querySelector('[data-findtab="all"]').click()); await page.waitForTimeout(300);
  if (process.env.SHOT) { await page.screenshot({ path: process.env.SHOT }); }

  // ── ⑤ 押すと、その場所へ移る ─────────────────────────────────
  head('⑤ 押すと、その場所へ移る');
  const clickRow = async kind => { const ok = await page.evaluate(k => { const e = document.querySelector('[data-findmodal] [data-findrow="' + k + '"]'); if (e) { e.click(); return true; } return false; }, kind); await page.waitForTimeout(1500); return ok; };
  const closed = () => page.evaluate(() => !document.querySelector('[data-findmodal]'));
  await search('バッテリー'); await clickRow('m');
  t('★★備考メモを押すと、検索が閉じて、その日のスケジュールが開く', (await closed()) && await page.evaluate(([c, d]) => { const b = document.body.innerText; return b.indexOf(c) >= 0 || b.indexOf(d) >= 0; }, ['部品商の営業さん', (DC.getMonth() + 1) + '月' + DC.getDate() + '日']), await page.evaluate(() => document.body.innerText.slice(0, 300)));
  await openFind(); await search('代車 四郎'); await clickRow('l');
  t('★★代車の貸出を押すと、代車管理のその月が開く', (await closed()) && await page.evaluate(([y, mm]) => { const e = document.querySelector('[data-monnavlabel="loaner"]'); return !!e && e.innerText.replace(/\s/g, '') === y + '年' + mm + '月'; }, [D(8).getFullYear(), D(8).getMonth() + 1]) && await see(page, '代車 四郎', 5000));
  await openFind(); await search('入れ替え予定'); await clickRow('b');
  t('★貸出禁止を押すと、代車管理の禁止がはじまる月が開く', (await closed()) && await page.evaluate(([y, mm]) => { const e = document.querySelector('[data-monnavlabel="loaner"]'); return !!e && e.innerText.replace(/\s/g, '') === y + '年' + mm + '月'; }, [D(20).getFullYear(), D(20).getMonth() + 1]) && await page.evaluate(() => !!document.querySelector('[data-bancar="h:1"]')));
  await openFind(); await search('ルーフキャリア'); await clickRow('v');
  t('★車両を押すと、車両管理が開く', (await closed()) && await see(page, 'エブリイ', 6000));
  await openFind(); await search('免許証'); await clickRow('p');
  t('★予定を押すと、その日の予定の窓が開く', (await closed()) && await see(page, '保険の更新面談', 6000));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.evaluate(() => { const o = [...document.querySelectorAll('div')].find(e => e.style && e.style.position === 'fixed' && e.style.zIndex === '2000'); if (o) o.click(); }); await page.waitForTimeout(500);
  await openFind(); await search('ドラレコ'); await clickRow('i');
  t('★車検の予約を押すと、その日のスケジュールが開く（今までどおり）', (await closed()) && await see(page, '検索 一郎', 6000));

  // ── ⑥ 何も保存しない ─────────────────────────────────────────
  head('⑥ 探しても・押しても、何も保存しない');
  const after = await snap();
  t('★★予約・メモ・予定・代車・車両・顧客ファイルの中身は1文字も変わっていない', JSON.stringify(before) === JSON.stringify(after), Object.keys(before).filter(k => before[k] !== after[k]));
  t('PC：JSエラーなし', errs.length === 0, errs.slice(0, 3));

  await browser.close(); server.close();
  console.log(NL + (fail ? '❌ FAIL' : '✅ PASS') + '  成功 ' + pass + ' / 失敗 ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

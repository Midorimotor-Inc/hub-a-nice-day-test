// 鈑金塗装の予約カード「🔧 鈑金の詳細」と「鈑金塗装指示書」（v3.161.0・2026-12-16 ユーザー決定・B案）
//   v3.162.0（同じ日）：「丸をやめて、パネルをクリックすると、そのパネルがグレーになるように。ヘッドライト、グリルは、境界線をつけて。ガラスも、色が変わるように」
//   「保険会社は、クイックボタン式で、編集で、保険会社を増やせれるように」「車体番号も…入っていれば一緒に」
//   ここで見ること：
//     ① 部品の決まり（パネルの表・空の項目は持たない・月末でも日付が合う）
//     ② 鈑金塗装でない予約カードには出ない／鈑金塗装のカードには出る
//     ③ 図のパネルを押すとグレーになる・もう一度押すと戻る・ヘッドライト／グリル／ガラスも1枚ずつ
//     ④ 保険会社のクイックボタンと、⚙ 編集（保存するまで書かない・全員ぶんの並びに足される）
//     ⑤ 車台番号：顧客ファイルの索引に1通りだけあれば入る／2通りなら入れない／消したら入れ直さない
//     ⑥ 指示書：カードの中身・グレーのパネル・〇が入る・A4 1枚に収まる・外から何も読み込まない
//     ⑦ 保存すると予約に bp が入り、ほかの予約は1文字も変わらない／スマホで保存しても bp は消えない
//   v3.163.0（同じ日）：指示書の字体をゴシックに／図の「左」「右」をやめて「前」／コーティングで施工書も自動／図の下の札に ✕ を付けない（鈑金で ✕ は交換の意味）／
//     保険会社のセンター名（クイックボタン＋編集）・担当者・連絡先／鑑定会社・アジャスター・連絡先
//   v3.164.0（同じ日）：車台番号をいちばん上へ＋年式・カラー番号／保険会社・センター名・鑑定会社は「⚡ クイック」の窓（窓の中に ⚙ 編集）／
//     対物免責と対物超過特約を離す・超過特約の金額（50万・100万・手打ち）／過失の割合（19→1対9）と確定・未確定／レンタカー特約（5,000円・7,000円・手打ち）・他社レンタカー
//   v3.164.1：車台番号の欄を小さく・となりに走行距離（km は枠の外）／v3.164.2：指示書の枠の角を丸く・右の2つの枠を図の枠の上と下にそろえる
//   実行: node bp_sheet_test.js   撮る: SHOT=<カード.png> SHOT2=<指示書.png> SHOT3=<保険会社の欄.png> SHOT4=<対物の欄.png> SHOT5=<クイックの窓.png> SHOT6=<車台番号と走行距離.png> node bp_sheet_test.js
//   対象の差し替え: HTML=<PCのファイル> HTML_SP=<スマホのファイル>
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }

const DIR = __dirname, PORT = 8607, STOR = 'hub-v8-dev-';
const HTML = process.env.HTML || path.join(DIR, 'index_dev.html');
const HTML_SP = process.env.HTML_SP || path.join(DIR, 'mobile.html');
const NL = String.fromCharCode(10);
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 500)); } };
const head = s => console.log(NL + '■ ' + s);
const seeText = async (page, s, ms = 12000) => { try { await page.waitForFunction(x => document.body.innerText.includes(x), s, { timeout: ms }); return true; } catch (e) { return false; } };
const clickText = (page, s) => page.evaluate(x => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes(x) && e.offsetParent !== null); if (b) { b.click(); return true; } return false; }, s);
const FAKE_FB = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
const ME = { email: 'kensa@example.com', fbuid: 'uid_kensa', uid: 'k1', name: '検査　太郎', store: 'honten', role: 'admin' };
const signedInInit = ([me, stor]) => {
  localStorage.setItem('__fakeFbUser', JSON.stringify({ email: me.email, uid: me.fbuid }));
  const st = JSON.parse(localStorage.getItem('__fakeFbStore') || '{}');
  st['meta/allowed'] = { [me.email.replace(/\./g, ',')]: { email: me.email, name: me.name, store: me.store, uid: me.uid, role: me.role, active: true, kind: 'staff' } };
  st['devices/dev1'] = { env: stor, e: me.email, n: me.name, names: [me.name], s: me.store, k: 'own', l: '端末', ua: 't', at: 1, last: Date.now() };
  localStorage.setItem('__fakeFbStore', JSON.stringify(st));
  localStorage.setItem(stor + 'auth-devid', 'dev1');
  localStorage.setItem(stor + 'auth-mine', JSON.stringify([{ uid: me.uid, name: me.name, store: me.store, email: me.email }]));
  localStorage.setItem(stor + 'auth-kind', 'own');
  window.__printed = '';
  window.open = function () { return { document: { write: h => { window.__printed += h; }, close: () => {} }, print: () => {}, focus: () => {}, close: () => {} }; };
};
// 日付はきょうから数える（決め打ちにしない）。貸出の月は 0 はじまり（本物と同じ形）
const now = new Date();
const dkOf = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
const DK = dkOf(now);
const D3 = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 3), DK3 = dkOf(D3);
const DOW = ['日', '月', '火', '水', '木', '金', '土'];
const slashOf = d => d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate() + '（' + DOW[d.getDay()] + '）';
const BP_ROW = { name: '鈑金　太郎', staff: '検査　太郎', carType: 'ハスラー', no: '1234', noChi: '神戸', noBun: '580', noKana: 'あ', phone: '078-000-1234',
  work: 'B', content: '左フロントドア 板金・塗装' + NL + 'ミラー交換', deliveryDate: DK3, loaner: 'アルト (1111)', loanerId: 1, store: 'honten', at: 2, id: 2 };
const Q_ROW = { name: '整備　花子', carType: 'ワゴンR', no: '5555', work: 'Q', content: 'オイル交換', store: 'honten', at: 1, id: 1 };
const AMB_ROW = { name: '同名　二郎', carType: 'ソリオ', no: '7777', work: 'B', content: 'バンパー交換', store: 'honten', at: 3, id: 3 };
const seed = {
  [STOR + 'insp']: {}, [STOR + 'sanda-sched']: {},
  [STOR + 'honten-sched']: { [DK]: { '09:00': Q_ROW, '10:00': BP_ROW, '13:00': AMB_ROW } },
  [STOR + 'honten-staff-v2']: [{ uid: 'k1', name: '検査　太郎', myNumber: 1, badge: 'mechanic', store: 'honten' }],
  [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {}, [STOR + 'honten-dayoff']: {}, [STOR + 'honten-pleave']: {},
  [STOR + 'honten-cars']: [{ id: 1, name: 'アルト', num: '1111' }, { id: 2, name: 'ハスラー', num: '2222' }], [STOR + 'sanda-cars']: [], [STOR + 'rentalcars']: [],
  [STOR + 'honten-lres']: { '1': { r1: { id: 5001, user: '鈑金　太郎', fy: now.getFullYear(), fm: now.getMonth(), fd: now.getDate(), ty: D3.getFullYear(), tm: D3.getMonth(), td: D3.getDate(), carName: 'アルト', carNum: '1111', bookingKey: 'sched-' + DK + '-10:00' } }, '2': {} },
  [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {},
  // 顧客ファイルの索引（車台番号つき＝これから取り込むファイルの形）
  [STOR + 'cf-search-index']: { built: 1, total: 4, chunks: 1, files: ['209912'] },
  [STOR + 'cf-search-chunk-0']: [
    { n: '鈑金 太郎', c: 'ハスラー', no: 1234, p: '', a: '', e: '', f: '209912', i: 'x1', v: 'MK53S-123456' },
    { n: '鈑金 太郎', c: 'アルト', no: 9999, p: '', a: '', e: '', f: '209912', i: 'x2', v: 'ZZ99Z-999999' },   // 同じ人の別の車
    { n: '同名 二郎', c: 'ソリオ', no: 7777, p: '', a: '', e: '', f: '209912', i: 'x3', v: 'AAA11-000001' },
    { n: '同名　二郎', c: 'ソリオ', no: 7777, p: '', a: '', e: '', f: '209912', i: 'x4', v: 'BBB22-000002' },    // 同じ氏名・同じ番号で2通り
  ],
};
const mkServer = () => new Promise(res => {
  const server = http.createServer((req, rs) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    const f = p === 'index_dev.html' ? HTML : p === 'mobile.html' ? HTML_SP : null;
    if (f) { rs.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); rs.end(fs.readFileSync(f, 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return; }
    fs.readFile(path.join(DIR, p), (e, d) => { if (e) { rs.writeHead(404); rs.end('nf'); return; } rs.writeHead(200); rs.end(d); });
  });
  server.listen(PORT, () => res(server));
});
const routes = async (ctx, sd) => {
  await ctx.route('https://www.gstatic.com/firebasejs/**', route => {
    const u = route.request().url();
    const extra = NL + '(function(){ const s=' + JSON.stringify(sd) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();';
    return route.fulfill({ status: 200, contentType: 'application/javascript', body: (u.indexOf('firebase-app-compat') >= 0) ? FAKE_FB + extra : '' });
  });
  await ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
};

(async () => {
  const src = fs.readFileSync(HTML, 'utf8'), srcSp = fs.readFileSync(HTML_SP, 'utf8');
  const srcCu = fs.readFileSync(path.join(DIR, 'customers.html'), 'utf8'), srcIx = fs.readFileSync(path.join(DIR, 'fb_build_search_index.js'), 'utf8');
  head('⓪ ファイルの中身');
  const i0 = src.indexOf('// ╔══ 鈑金塗装の詳細と「鈑金塗装指示書」'), i1 = src.indexOf('// ╚══ 鈑金塗装の詳細と指示書：ここまで');
  const MOD = i0 >= 0 && i1 > i0 ? src.slice(i0, i1) : '';
  const s0 = src.indexOf('{/* ★鈑金の詳細（v3.161.0'), s1 = src.indexOf('{/* ★この予約の受け付け（2026-10-29', s0);
  const SEC = s0 >= 0 && s1 > s0 ? src.slice(s0, s1) : '';
  t('部品のかたまりと、カードの中のかたまりがある', MOD.length > 5000 && SEC.length > 3000, [MOD.length, SEC.length]);
  t('★<select>・type=number/date/time・inputMode を使っていない（となりが日本語を打つ欄）', !/<select|type="(number|date|time|tel)"|inputMode=/i.test((MOD + SEC).split(NL).filter(l => !/^\s*(\/\/|\{\/\*)/.test(l)).join(NL)));
  t('★車の図は中に持っている（外から読み込まない）', /const BP_CAR_GIF='data:image\/gif;base64,[A-Za-z0-9+\/=]{5000,}'/.test(MOD));
  t('★出すのは鈑金塗装の時だけ', SEC.indexOf('{!isInsp&&form.work===BP_WORK&&(()=>{') >= 0);
  t('★保険会社の編集の窓は、カードの白い箱の外に置く', /onSaveList=\{[^\n]+\}\/>\s*\n[^\n]*鈑金の保険会社のボタンの編集[^\n]*\n\s*<BpQuickModal /.test(src) && src.indexOf('BpInsEditModal') < 0);
  const CFX = "  ...(c.vin ? { v: String(c.vin) } : {}),";
  t('★索引の行（cfxRow）に車台番号：4か所とも同じ字', [src, srcCu, srcSp, srcIx].every(x => x.split(CFX).length === 2));
  const cfxOf = x => { const a = x.indexOf('const cfxRow = (c, fileName) => ({'); return x.slice(a, x.indexOf('});', a)).split(/\r?\n/).map(l => l.replace(/\s*\/\/.*$/, '').trim()).filter(Boolean).join(NL); };   // 注釈の字は見ない
  t('★cfxRow の中身は4か所で同じ（注釈は除く）', new Set([src, srcCu, srcSp, srcIx].map(cfxOf)).size === 1);
  const keychk = fs.readFileSync(path.join(DIR, 'fb_snap_keycheck.js'), 'utf8');
  t('★時点保存のキーの表に bpins（PC・スマホ・確かめの道具）', [src, srcSp, keychk].every(x => { const a = x.indexOf('const SNAP_KEYS_COMMON = ['); return x.slice(a, x.indexOf('];', a)).indexOf("'bpins'") >= 0; }));
  t('★時点保存のキーの表に bpcen（センター名のボタン）も', [src, srcSp, keychk].every(x => { const a = x.indexOf('const SNAP_KEYS_COMMON = ['); return x.slice(a, x.indexOf('];', a)).indexOf("'bpcen'") >= 0; }) && src.indexOf("bpcen:'鈑金のセンター名のボタン'") >= 0);
  t('★時点保存のキーの表に bpkan（鑑定会社の一覧）も', [src, srcSp, keychk].every(x => { const a = x.indexOf('const SNAP_KEYS_COMMON = ['); return x.slice(a, x.indexOf('];', a)).indexOf("'bpkan'") >= 0; }) && src.indexOf("bpkan:'鈑金の鑑定会社のボタン'") >= 0);
  t('★指示書の字体に明朝を使っていない（ゴシック体）', !/Mincho|明朝|serif;/.test(MOD.replace(/sans-serif/g, '')) && /body\{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI"/.test(MOD));
  t('操作履歴の呼び名（bpins・bp）', src.indexOf("bpins:'鈑金の保険会社のボタン'") >= 0 && src.indexOf("bp:'鈑金の詳細'") >= 0);
  const ver = x => (x.match(/(?:APP_VERSION|MOBILE_VERSION)\s*=\s*'([0-9.]+)'/) || [])[1];
  t('3ファイルの版がそろっている', ver(src) === ver(srcCu) && ver(src) === ver(srcSp), [ver(src), ver(srcCu), ver(srcSp)]);

  const server = await mkServer();
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } });
  await ctx.addInitScript(signedInInit, [ME, STOR]);
  await routes(ctx, seed);
  const outside = []; ctx.on('request', r => { const u = r.url(); if (!/^http:\/\/localhost|^data:|gstatic\.com|script\.google\.com|jsdelivr|unpkg|cdnjs|sheetjs|googleapis|about:blank/.test(u)) outside.push(u); });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  const dialogs = []; page.on('dialog', async d => { dialogs.push(d.message()); await d.accept().catch(() => {}); });
  await page.goto('http://localhost:' + PORT + '/index_dev.html', { waitUntil: 'domcontentloaded' });
  await seeText(page, '検査　太郎', 20000); await clickText(page, '検査　太郎'); await clickText(page, 'でログイン');
  await seeText(page, 'スケジュール', 20000); await clickText(page, 'このまま使う');
  await page.waitForTimeout(600);
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(el => el.textContent.includes('スケジュール') && el.offsetParent !== null && el.textContent.replace(/\s/g, '').length < 12); if (b) b.click(); });
  await page.waitForTimeout(1800);
  t('スケジュール画面が出ている', await seeText(page, 'タイムスケジュール', 10000));

  head('① 部品の決まり');
  const P = await page.evaluate(() => ({
    pn: BP_PNL.length, ids: new Set(BP_PNL.map(p => p.id)).size, names: new Set(BP_PNL.map(p => p.name)).size,
    has: ['hlL', 'hlR', 'gr', 'fg', 'rg', 'fdgL', 'rdgL', 'fdgR', 'rdgR'].map(bpPnlName).join('|'),
    tog: bpPnlToggle(['fdL'], 'bn'), tog2: bpPnlToggle(['bn', 'fdL'], 'bn'), togBad: bpPnlToggle(['bn'], 'zzz'),
    of: bpPnlOf({ pnl: ['fdR', 'zzz', 'bn', 'bn'] }), ofNone: bpPnlOf({ dmg: [[1, 2, 3, 4]] }),
    mir: bpMir('M51,170H64L69,308Z'),
    cleanEmpty: bpClean({ anken: '', souhou: false, pnl: [], vin: null }),
    clean: bpClean({ anken: 'sharyo', hoken: '', dmg: [[1, 2, 3, 4]], pnl: ['bn'] }),
    patchAdd: bpPatch({ name: 'a' }, { tow: '自社' }),
    patchDrop: bpPatch({ name: 'a', bp: { tow: '自社' } }, { tow: '' }),
    vin: bpVinNorm(' mk53s－123456 '),
    long: bpDkLong('2027-1-31'), short: bpDkShort('2027-01-05'), bad: bpDkLong('x'),
    sum: bpSummary({ anken: 'taibutsu', hoken: 'みほん損保', pnl: ['fdL', 'bn'], vin: 'AB1-1' }),
    sum2: bpSummary({ anken: 'sharyo', hoken: 'みほん損保', hokenCen: 'みほん第一センター', hokenTan: '保険 花子', hokenTel: '078-000-1111', kantei: 'みほん鑑定', adj: '鑑定 次郎', kanteiTel: '078-000-2222' }),
    ks: ['19', '82', '73', '５５', '100', '010', '2080', '1:9', '１－９', '3対7', '', 'ふめい'].map(bpKashitsu), yen: [bpYen('5000'), bpYen('12000'), bpYen('')], code: [bpCodeNorm(' ｚｖｒ '), bpCodeNorm('Ｒ３')],
    sum3: bpSummary({ anken: 'taibutsu', choka: '有', chokaMan: '50', souhou: true, kashitsu: '19', kashitsuKaku: '未確定', rentToku: '7000', rentTasha: true, rentTashaName: 'みほんレンタ', nenshiki: 'R3', colorNo: 'ZVR', km: '45000' }),
    tel: [bpTelNorm('０７８－０００－１１１１'), bpTelNorm(' 078 000　1111 '), bpTelNorm('内線12')],
    op: opVal('bp', { anken: 'sharyo', menseki: '5' }), opE: opVal('bp', null),
    esc: bpSheetHtml({ name: '<b>x</b>&', bp: { hoken: '"><script>' } }),
    ins: BP_INS_DEFAULT.length,
  }));
  t('★パネルは33枚・id も名前も重ならない', P.pn === 33 && P.ids === 33 && P.names === 33, [P.pn, P.ids, P.names]);
  t('★ヘッドライト・グリル・ガラスが1枚ずつある', P.has === '左ヘッドライト|右ヘッドライト|フロントグリル|フロントガラス|リアガラス|左フロントドアガラス|左リアドアガラス|右フロントドアガラス|右リアドアガラス', P.has);
  t('押すと入る・もう一度で外れる・知らない id は入れない', P.tog.join() === 'bn,fdL' && P.tog2.join() === 'fdL' && P.togBad.join() === 'bn', [P.tog, P.tog2, P.togBad]);
  t('知らない id・重なりは落とし、決まった順に並べる', P.of.join() === 'bn,fdR' && P.ofNone.length === 0, [P.of, P.ofNone]);
  t('左の形を鏡に映して右を作る', P.mir === 'M301,170H288L283,308Z', P.mir);
  t('★操作履歴の言葉に センター名・担当者・鑑定会社・アジャスター・連絡先が入る', ['みほん第一センター', '保険担当 保険 花子', '保険連絡先 078-000-1111', '鑑定 みほん鑑定', 'アジャスター 鑑定 次郎', '鑑定連絡先 078-000-2222'].every(x => P.sum2.indexOf(x) >= 0), P.sum2);
  t('★★過失の割合：19→1対9・82→8対2・73→7対3（続けて打った数字を 何対何 に読む）', P.ks.slice(0, 4).join('|') === '1対9|8対2|7対3|5対5', P.ks);
  t('過失の割合：100→10対0・010→0対10・2080→20対80・「1:9」「1-9」「3対7」も同じ形に・読めない字はそのまま', P.ks.slice(4).join('|') === '10対0|0対10|20対80|1対9|1対9|3対7||ふめい', P.ks);
  t('金額の桁区切り・年式とカラー番号は半角の大文字に', P.yen.join('|') === '5,000|12,000|' && P.code.join('|') === 'ZVR|R3', [P.yen, P.code]);
  t('★操作履歴の言葉に 超過特約の金額・過失の割合・レンタカー特約・他社レンタカー・年式・カラーが入る', ['超過特約有50万円', '双方過失 1対9（未確定）', 'レンタカー特約7,000円', '他社レンタカー（みほんレンタ）', '年式R3', 'カラーZVR', '走行距離45,000km'].every(x => P.sum3.indexOf(x) >= 0), P.sum3);
  t('連絡先：全角の数字・ハイフンは半角にそろえる（字は消さない）', P.tel[0] === '078-000-1111' && P.tel[1] === '078 000 1111' && P.tel[2] === '内線12', P.tel);
  t('★空の項目だけなら bp そのものを持たない', P.cleanEmpty === null && !('bp' in P.patchDrop), [P.cleanEmpty, P.patchDrop]);
  t('★中身のある項目だけ持つ（前の版の丸 dmg は落とす）', JSON.stringify(P.clean) === '{"anken":"sharyo","pnl":["bn"]}', P.clean);
  t('ほかの項目は変えずに bp を足す', JSON.stringify(P.patchAdd) === '{"name":"a","bp":{"tow":"自社"}}', P.patchAdd);
  t('車台番号：全角・小文字・空白をそろえる', P.vin === 'MK53S-123456', P.vin);
  t('日付：曜日つき（2027/1/31＝日曜）・読めない字は空', P.long === '2027年1月31日（日）' && P.short === '1/5（火）' && P.bad === '', [P.long, P.short, P.bad]);
  t('操作履歴の言葉（読める字で出る）', /対物保険/.test(P.sum) && /みほん損保/.test(P.sum) && /損傷箇所2か所（ボンネット、左フロントドア）/.test(P.sum) && /車両保険/.test(P.op) && /免責5万円/.test(P.op) && !/[{}]/.test(P.op + P.sum), [P.sum, P.op, P.opE]);
  t('★指示書に入れる字は逃がす（< > & "）', P.esc.indexOf('<b>x</b>') < 0 && P.esc.indexOf('<script>') < 0 && P.esc.indexOf('&lt;b&gt;x&lt;/b&gt;&amp;') >= 0);
  t('保険会社のボタンの最初の並びがある', P.ins >= 3, P.ins);

  // ── 画面 ──
  const cardOpen = () => page.evaluate(() => !!document.querySelector('.booking-modal-inner'));
  const openRow = async (car) => {
    await page.evaluate(c => {
      const r = [...document.querySelectorAll('tr')].find(x => !x.hasAttribute('data-cxband') && x.innerText.indexOf(c) >= 0 && x.offsetParent !== null);
      if (!r) return; const tds = [...r.querySelectorAll('td')];
      const td = tds.find(e => getComputedStyle(e).cursor === 'pointer' && e.innerText.indexOf('様') >= 0) || tds.find(e => e.innerText.indexOf('様') >= 0) || tds[1];
      if (td) td.click();
    }, car);
    await page.waitForTimeout(1200);
    return cardOpen();
  };
  const closeCard = async () => { await page.evaluate(() => { const b = document.querySelector('.booking-modal-inner [data-bmx]'); if (b) b.click(); }); await page.waitForTimeout(700); };
  const sec = () => page.evaluate(() => !!document.querySelector('.booking-modal-inner [data-bpsec]'));
  const q = (sel, attr) => page.evaluate(([s, a]) => { const e = document.querySelector('.booking-modal-inner ' + s) || document.querySelector(s); return e ? (a ? e.getAttribute(a) : (e.value !== undefined && e.tagName === 'INPUT' ? e.value : e.innerText)) : null; }, [sel, attr || '']);
  const click = async sel => { const ok = await page.evaluate(s => { const e = document.querySelector(s); if (e) { e.scrollIntoView({ block: 'center' }); e.click(); return true; } return false; }, sel); await page.waitForTimeout(250); return ok; };
  const schedSrv = () => page.evaluate(([s, dk]) => (window.__fakeFb.get(s + 'honten-sched') || {})[dk] || {}, [STOR, DK]);

  head('② 鈑金塗装のカードにだけ出る');
  t('クイック整備の予約カードが開く', await openRow('ワゴンR'));
  t('★鈑金塗装でないカードには「鈑金の詳細」が無い', !(await sec()));
  await closeCard();
  t('鈑金塗装の予約カードが開く', await openRow('ハスラー'));
  t('★「🔧 鈑金の詳細」が出る', await sec());
  t('★車の展開図が入っている（中に持っている図）', await page.evaluate(() => { const im = document.querySelector('[data-bppadsvg] image'); return !!im && String(im.getAttribute('href') || '').indexOf('data:image/gif;base64,') === 0; }));
  t('「🖨 鈑金塗装指示書を出す」のボタンがある', await page.evaluate(() => !!document.querySelector('.booking-modal-inner [data-bpprint]')));
  t('まだ1つも選んでいない', (await q('[data-bpdmgcount]', 'data-bpdmgcount')) === '0');

  head('③ 図のパネルを押すとグレーになる');
  const svg = page.locator('.booking-modal-inner [data-bppadsvg]');
  await svg.scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
  // そのパネルの中で「押すとそのパネルに当たる点」（画面の座標）をさがす
  const ptOf = id => page.evaluate(id => { const e = document.querySelector('.booking-modal-inner [data-bppadsvg] [data-bppnl="' + id + '"]'); if (!e) return null;
    const r = e.getBoundingClientRect(); for (const j of [6, 5, 7, 4, 8, 3, 9, 2, 10, 1, 11]) for (const i of [6, 5, 7, 4, 8, 3, 9, 2, 10, 1, 11]) { const x = r.left + r.width * i / 12, y = r.top + r.height * j / 12; if (document.elementFromPoint(x, y) === e) return { x, y }; } return null; }, id);
  const press = async id => { const p = await ptOf(id); if (!p) return false; await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(250); return true; };   // 本物のマウス
  const sel = () => page.evaluate(() => [...document.querySelectorAll('.booking-modal-inner [data-bppadsvg] [data-bppnl][data-bppnlon="1"]')].map(e => e.getAttribute('data-bppnl')));
  const chips = () => page.evaluate(() => [...document.querySelectorAll('.booking-modal-inner [data-bpdmgname]')].map(e => e.innerText.trim()));
  const look = id => page.evaluate(id => { const e = document.querySelector('.booking-modal-inner [data-bppadsvg] [data-bppnl="' + id + '"]'); const c = getComputedStyle(e); return { on: e.getAttribute('data-bppnlon'), fill: c.fill, op: Number(c.fillOpacity) }; }, id);
  const allIds = await page.evaluate(() => BP_PNL.map(p => p.id));
  const reach = []; for (const id of allIds) { if (await ptOf(id)) reach.push(id); }
  t('★33枚のパネルが図に重なっていて、どれにも押せる所がある', allIds.length === 33 && reach.length === 33, allIds.filter(x => !reach.includes(x)));
  t('★ヘッドライトとグリルの間に境界線を2本足してある', await page.evaluate(() => { const e = document.querySelector('.booking-modal-inner [data-bppadsvg] [data-bpcarline]'); return !!e && (e.getAttribute('d').match(/M/g) || []).length === 2 && e.getAttribute('stroke') !== 'none'; }));
  const deco = await page.evaluate(() => { const g = document.querySelector('.booking-modal-inner [data-bppadsvg]'); const m = [...g.querySelectorAll('[data-bpmask]')].map(e => [Number(e.getAttribute('x')), Number(e.getAttribute('y')), Number(e.getAttribute('width')), e.getAttribute('fill')]);
    const f = g.querySelector('[data-bpfront]'); const fb = g.querySelector('[data-bppnl="fb"]').getBBox(); return { m, ft: f ? f.textContent : '', fx: f ? Number(f.getAttribute('x')) : 0, fy: f ? Number(f.getAttribute('y')) : 999, fbTop: fb.y, fbMid: fb.x + fb.width / 2 }; });
  t('★★図の「左」「右」は白でかくしてある（左上・右上の2か所）', deco.m.length === 2 && deco.m.every(x => x[3] === '#fff' && x[1] <= 15 && x[2] >= 34) && deco.m[0][0] < 10 && deco.m[1][0] > 300, deco.m);
  t('★★フロントバンパーの上（まん中）に「前」と書いてある', deco.ft === '前' && deco.fy + 13 < deco.fbTop && Math.abs(deco.fx - deco.fbMid) < 4, deco);
  t('★丸を描く仕組みはもう無い', await page.evaluate(() => document.querySelectorAll('.booking-modal-inner [data-bppadsvg] ellipse').length === 0) && src.indexOf('bpEllipse') < 0 && src.indexOf('BpDamagePad') < 0);
  await press('bn');
  const L = await look('bn');
  t('★★パネルを押すと、そのパネルがグレーになる（ボンネット）', L.on === '1' && /107,\s*114,\s*128/.test(L.fill) && L.op > 0.4, L);
  t('★ほかのパネルは変わらない', (await sel()).join() === 'bn' && (await look('rf')).op === 0, await sel());
  t('★「損傷箇所：1か所」と、押した所の名前が出る', /損傷箇所：1か所/.test(await q('[data-bpdmgcount]')) && (await chips()).join() === 'ボンネット', [await q('[data-bpdmgcount]'), await chips()]);
  await press('hlL'); await press('gr');
  t('★★ヘッドライトとグリルは別々に押せる（左ヘッドライトとグリルだけグレー・右ヘッドライトは白のまま）', (await sel()).join() === 'hlL,gr,bn' && (await look('hlR')).op === 0, await sel());
  await press('fg'); await press('fdgL'); await press('rg');
  const s3 = await sel();
  t('★★ガラスも押すとグレーになる（フロント・リア・左のドア）', ['fg', 'rg', 'fdgL'].every(id => s3.includes(id)) && (await look('fg')).op > 0.4 && (await look('fdgR')).op === 0, s3);
  await press('fdL'); await press('qpR');
  const s4 = await sel();
  t('左のドア・右のリアフェンダーも押せる（左右は別）', s4.includes('fdL') && s4.includes('qpR') && !s4.includes('fdR') && !s4.includes('qpL'), s4);
  t('★名前は決まった順（前から後ろ・左・右）で並ぶ', (await chips()).join('|') === (await page.evaluate(ids => bpPnlOf({ pnl: ids }).map(bpPnlName), s4)).join('|') && (await chips()).length === 8, await chips());
  const pr = await ptOf('rdR'); await page.mouse.move(pr.x, pr.y); await page.waitForTimeout(250);
  t('★なぞると、そのパネルの名前が図の下に出る', (await q('[data-bppnlhover]', 'data-bppnlhover')) === '右リアドア', await q('[data-bppnlhover]', 'data-bppnlhover'));
  if (process.env.SHOT) { await page.locator('.booking-modal-inner [data-bpsec]').screenshot({ path: process.env.SHOT }).catch(() => {}); }
  await press('bn');
  t('★★もう一度押すと元に戻る（ボンネット）', !(await sel()).includes('bn') && (await look('bn')).on === '0' && (await chips()).indexOf('ボンネット') < 0, await sel());
  const chipLook = await page.evaluate(() => { const a = [...document.querySelectorAll('.booking-modal-inner [data-bpdmgname]')]; return { n: a.length, x: a.filter(e => /[✕×xX✖]/.test(e.innerText)).length, btn: a.filter(e => e.tagName === 'BUTTON').length, del: document.querySelectorAll('.booking-modal-inner [data-bpdmgdel]').length }; });
  t('★★損傷箇所の名前は字だけ（✕ を付けない＝鈑金で ✕ は「交換」の意味）・押すボタンでもない', chipLook.n === 7 && chipLook.x === 0 && chipLook.btn === 0 && chipLook.del === 0, chipLook);
  await press('gr');
  t('★外す時は、図のパネルをもう一度押す（その1枚だけ外れる）', !(await sel()).includes('gr') && (await sel()).includes('hlL') && (await sel()).length === 6, await sel());
  const b0 = await svg.boundingBox(); await page.mouse.click(b0.x + b0.width * 0.5, b0.y + 6); await page.waitForTimeout(200);
  t('パネルの無い所（図の余白）を押しても何も変わらない', (await sel()).length === 6);
  await click('.booking-modal-inner [data-bpdmgclear]'); await page.waitForTimeout(200);
  t('「全部外す」で1つも無くなる', (await sel()).length === 0 && (await q('[data-bpdmgcount]', 'data-bpdmgcount')) === '0');
  for (const id of ['fdL', 'hlL', 'fg']) await press(id);
  const SEL = await sel();
  t('選び直せる（3か所）', SEL.join() === 'hlL,fg,fdL', SEL);
  t('★パネルを押してもカードは閉じない', await cardOpen());

  head('④ 案件・保険会社のクイックボタン・⚙ 編集');
  // 車台番号・年式・カラー番号は、鈑金の詳細のいちばん上
  const topOrder = await page.evaluate(() => { const y = s => { const e = document.querySelector('.booking-modal-inner ' + s); return e ? Math.round(e.getBoundingClientRect().top) : null; };
    return { vin: y('[data-bpfld="vin"]'), nen: y('[data-bpfld="nenshiki"]'), col: y('[data-bpfld="colorNo"]'), anken: y('[data-bpchip="anken:sharyo"]'), pad: y('[data-bppadsvg]'), addr: y('[data-bpfld="addr"]') }; });
  t('★★車台番号は鈑金の詳細のいちばん上（案件より上）・そのすぐ下に年式とカラー番号', topOrder.vin != null && topOrder.vin < topOrder.nen && topOrder.nen === topOrder.col && topOrder.nen < topOrder.anken && topOrder.anken < topOrder.pad, topOrder);
  const kmPos = await page.evaluate(() => { const r = s => { const e = document.querySelector('.booking-modal-inner ' + s); return e ? e.getBoundingClientRect() : null; }; const v = r('[data-bpfld="vin"]'), k = r('[data-bpfld="km"]'), u = r('[data-bpkmunit]'), sec = r('[data-bpsec]');
    return v && k && u ? { sameRow: Math.abs((v.top + v.bottom) / 2 - (k.top + k.bottom) / 2) < 4, right: k.left >= v.right, vw: Math.round(v.width), kw: Math.round(k.width), secw: Math.round(sec.width), unitOut: u.left >= k.right - 1, unit: document.querySelector('.booking-modal-inner [data-bpkmunit]').innerText.trim(), fit: u.right <= sec.right + 1 } : null; });
  t('★★車台番号の欄は小さく、そのとなり（同じ行の右）に走行距離の欄がある', !!kmPos && kmPos.sameRow && kmPos.right && kmPos.vw < kmPos.secw * 0.72 && kmPos.fit, kmPos);
  t('★★「km」は走行距離の枠の外（右）に出る', !!kmPos && kmPos.unitOut && kmPos.unit === 'km', kmPos);
  await page.locator('.booking-modal-inner [data-bpfld="km"]').click(); await page.keyboard.type('４５０００ｋｍ'); await page.waitForTimeout(200);
  t('★走行距離は数字だけ入る（全角で打っても半角に・字は入らない）', (await q('[data-bpfld="km"]')) === '45000', await q('[data-bpfld="km"]'));
  if (process.env.SHOT6) { await page.evaluate(() => { const e = document.querySelector('.booking-modal-inner [data-bpsec]'); if (e) { e.scrollIntoView({ block: 'start' }); let p = e.parentElement; while (p && p.scrollHeight <= p.clientHeight + 4) p = p.parentElement; if (p) p.scrollTop = Math.max(0, p.scrollTop - 110); } }); await page.waitForTimeout(300); await page.screenshot({ path: process.env.SHOT6 }).catch(() => {}); }
  t('★走行距離の欄に number 型・inputmode を付けていない', await page.evaluate(() => { const e = document.querySelector('.booking-modal-inner [data-bpfld="km"]'); return e.type === 'text' && !e.getAttribute('inputmode'); }));
  t('案件を選ぶ前は、保険会社の欄を出さない', !(await page.evaluate(() => !!document.querySelector('.booking-modal-inner [data-bpquick]'))));
  await click('.booking-modal-inner [data-bpchip="anken:taibutsu"]');
  const tb = await page.evaluate(() => { const r = s => { const e = document.querySelector('.booking-modal-inner ' + s); return e ? e.getBoundingClientRect() : null; }; const m = r('[data-bpblock="menseki"]'), c = r('[data-bpblock="choka"]'), mi = r('[data-bpfld="menseki"]');
    return { gap: m && c ? Math.round(c.top - m.bottom) : null, mw: mi ? Math.round(mi.width) : null, amt: !!document.querySelector('.booking-modal-inner [data-bpfld="chokaMan"]'), side: m && c ? (c.top < m.bottom - 2) : null }; });
  t('★★対物保険：対物免責と対物超過特約は横に並べない・間をあけて別の枠（免責の欄は小さく）', tb.side === false && tb.gap >= 10 && tb.mw <= 110, tb);
  t('★超過特約「有」を押すまでは、金額の欄を出さない', tb.amt === false);
  await click('.booking-modal-inner [data-bpchip="choka:有"]');
  const cw = await page.evaluate(() => ({ b: [...document.querySelectorAll('.booking-modal-inner [data-bpamt^="chokaMan:"]')].map(e => e.innerText.trim()), w: Math.round(document.querySelector('.booking-modal-inner [data-bpfld="chokaMan"]').getBoundingClientRect().width), mw: Math.round(document.querySelector('.booking-modal-inner [data-bpfld="menseki"]').getBoundingClientRect().width) }));
  t('★★超過特約「有」→ 金額の欄と「50万円」「100万円」のボタンが出る（欄は免責より幅が広い）', cw.b.join('|') === '50万円|100万円' && cw.w > cw.mw, cw);
  await click('.booking-modal-inner [data-bpamt="chokaMan:50"]');
  t('★「50万円」を押すと 50 が入る', (await q('[data-bpfld="chokaMan"]')) === '50' && (await q('[data-bpamt="chokaMan:50"]', 'data-bpon')) === '1');
  await click('.booking-modal-inner [data-bpamt="chokaMan:100"]');
  t('「100万円」に替えられる', (await q('[data-bpfld="chokaMan"]')) === '100' && (await q('[data-bpamt="chokaMan:50"]', 'data-bpon')) === '0');
  await page.locator('.booking-modal-inner [data-bpfld="chokaMan"]').click(); await page.keyboard.press('Control+A'); await page.keyboard.type('３００'); await page.waitForTimeout(200);
  t('★50万・100万でない金額は手打ちできる（全角でも半角に・ボタンはどちらも消える）', (await q('[data-bpfld="chokaMan"]')) === '300' && (await q('[data-bpamt="chokaMan:100"]', 'data-bpon')) === '0', await q('[data-bpfld="chokaMan"]'));
  await click('.booking-modal-inner [data-bpchip="choka:無"]');
  t('超過特約を「無」にすると、金額の欄は消えて中身も空になる', !(await page.evaluate(() => !!document.querySelector('.booking-modal-inner [data-bpfld="chokaMan"]'))) && (await page.evaluate(() => window.__bpForm ? true : true)));
  await click('.booking-modal-inner [data-bpchip="choka:有"]');
  t('★「無」の後で「有」に戻しても、前の金額は残っていない', (await q('[data-bpfld="chokaMan"]')) === '');
  await click('.booking-modal-inner [data-bpamt="chokaMan:50"]');
  if (process.env.SHOT4) { await page.locator('.booking-modal-inner [data-bpblock="menseki"]').scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await page.screenshot({ path: process.env.SHOT4 }).catch(() => {}); }
  await click('.booking-modal-inner [data-bpchip="anken:sharyo"]');
  t('★車両保険を選ぶと、車両保険（万円）・免責・保険会社が出る', await page.evaluate(() => !!document.querySelector('[data-bpfld="sharyoMan"]') && !!document.querySelector('[data-bpfld="menseki"]') && !!document.querySelector('[data-bpquick="ins"]')));
  await page.locator('.booking-modal-inner [data-bpfld="sharyoMan"]').click(); await page.keyboard.type('１００'); await page.waitForTimeout(200);
  await page.locator('.booking-modal-inner [data-bpfld="menseki"]').click(); await page.keyboard.type('5万'); await page.waitForTimeout(200);
  t('★全角で打っても半角の数字になる・数字でない字は入らない', (await q('[data-bpfld="sharyoMan"]')) === '100' && (await q('[data-bpfld="menseki"]')) === '5', [await q('[data-bpfld="sharyoMan"]'), await q('[data-bpfld="menseki"]')]);
  // ⚡ クイックの窓（保険会社）
  const qItems = () => page.evaluate(() => [...document.querySelectorAll('[data-bpinsmodal] [data-bpqitem]')].map(e => e.getAttribute('data-bpqitem')));
  const qMode = () => q('[data-bpinsmodal]', 'data-bpqmode');
  const qOpen = () => page.evaluate(() => !!document.querySelector('[data-bpinsmodal]'));
  t('★★カードには保険会社の名前のボタンを並べない（「⚡ クイック」のボタン1つ）', await page.evaluate(() => document.querySelectorAll('.booking-modal-inner [data-bpins]').length === 0 && document.querySelectorAll('.booking-modal-inner [data-bpinsedit]').length === 0 && /クイック/.test(document.querySelector('.booking-modal-inner [data-bpquick="ins"]').innerText)));
  await click('.booking-modal-inner [data-bpquick="ins"]');
  const ins0 = await qItems();
  t('★★「⚡ クイック」を押すと窓が開き、保険会社の名前がボタンで並ぶ', (await qOpen()) && (await qMode()) === 'pick' && ins0.length >= 3 && (await q('[data-bpinsmodal]', 'data-bpinsmodal')) === '保険会社', ins0);
  if (process.env.SHOT5) { await page.screenshot({ path: process.env.SHOT5 }).catch(() => {}); }
  t('★窓の中に「⚙ 編集」がある', await page.evaluate(() => /編集/.test((document.querySelector('[data-bpinsmodal] [data-bpqgear]') || { innerText: '' }).innerText)));
  await click('[data-bpqgear]');
  t('★「⚙ 編集」で編集の形に切り替わる', (await qMode()) === 'edit' && await page.evaluate(() => !!document.querySelector('[data-bpinsnew]')));
  await page.locator('[data-bpinsnew]').click(); await page.keyboard.type('みほん損害保険'); await click('[data-bpinsadd]');
  t('足した名前が窓の一覧に出る', await page.evaluate(() => !!document.querySelector('[data-bpinsrow="みほん損害保険"]')));
  await page.mouse.click(1400, 60); await page.waitForTimeout(400);   // 窓の外の暗い所
  t('★★窓の暗い所を押しても、後ろの予約カード（保存済み）は閉じない・窓も残る', (await cardOpen()) && (await qOpen()));
  t('★「保存する」を押すまでは1文字も書かない', (await page.evaluate(s => window.__fakeFb.get(s + 'bpins'), STOR)) == null);
  await click('[data-bpinscancel]');
  t('★「やめる」なら足されない・選ぶ形に戻る', (await qMode()) === 'pick' && !(await qItems()).includes('みほん損害保険') && (await page.evaluate(s => window.__fakeFb.get(s + 'bpins'), STOR)) == null);
  await click('[data-bpqgear]');
  await page.locator('[data-bpinsnew]').click(); await page.keyboard.type('みほん損害保険'); await click('[data-bpinsadd]');
  await page.evaluate(n => { const b = document.querySelector('[data-bpinsdel="' + n + '"]'); if (b) b.click(); }, ins0[1]); await page.waitForTimeout(200);
  await click('[data-bpinssave]'); await page.waitForTimeout(1200);
  const ins1 = await qItems(); const insSrv = await page.evaluate(s => window.__fakeFb.get(s + 'bpins'), STOR);
  t('★★保存すると選ぶ形に戻り、足した保険会社が一覧に出る・消した分は出ない', (await qMode()) === 'pick' && ins1.includes('みほん損害保険') && !ins1.includes(ins0[1]) && ins1.length === ins0.length, ins1);
  t('★全員ぶんの並び（bpins）に書かれている', Array.isArray(insSrv) && insSrv.join('|') === ins1.join('|'), insSrv);
  t('★編集しても、予約カードは開いたまま・選んだパネルも残っている', (await cardOpen()) && (await sel()).join() === SEL.join());
  await click('[data-bpinsmodal] [data-bpqitem="みほん損害保険"]');
  t('★★一覧の名前を押すと保険会社の欄に入り、窓が閉じる', (await q('[data-bpfld="hoken"]')) === 'みほん損害保険' && !(await qOpen()));
  await click('.booking-modal-inner [data-bpquick="ins"]');
  t('もう一度開くと、入っている名前に ✓ が付いている', (await q('[data-bpinsmodal] [data-bpqitem="みほん損害保険"]', 'data-bpqon')) === '1');
  await click('[data-bpqclose]');
  t('「閉じる」で、何も変えずに閉じる', !(await qOpen()) && (await q('[data-bpfld="hoken"]')) === 'みほん損害保険');
  // 双方過失 → 過失の割合と 確定／未確定
  t('双方過失案件を押す前は、過失の欄を出さない', !(await page.evaluate(() => !!document.querySelector('.booking-modal-inner [data-bpfld="kashitsu"]'))));
  await click('.booking-modal-inner [data-bpchip="souhou"]');
  const kz = await page.evaluate(() => { const a = document.querySelector('.booking-modal-inner [data-bpchip="souhou"]').getBoundingClientRect(), b = document.querySelector('.booking-modal-inner [data-bpfld="kashitsu"]'); if (!b) return null; const r = b.getBoundingClientRect();
    return { right: r.left > a.right - 2, sameRow: Math.abs((r.top + r.bottom) / 2 - (a.top + a.bottom) / 2) < 14, chips: ['kashitsuKaku:確定', 'kashitsuKaku:未確定'].every(c => !!document.querySelector('.booking-modal-inner [data-bpchip="' + c + '"]')) }; });
  t('★★双方過失案件のとなりに、過失の割合の欄と「確定／未確定」が出る', !!kz && kz.right && kz.sameRow && kz.chips, kz);
  await page.locator('.booking-modal-inner [data-bpfld="kashitsu"]').click(); await page.keyboard.type('19'); await page.locator('.booking-modal-inner [data-bpfld="menseki"]').click(); await page.waitForTimeout(200);
  t('★★「19」と打って欄を離れると「1対9」になる', (await q('[data-bpfld="kashitsu"]')) === '1対9', await q('[data-bpfld="kashitsu"]'));
  await page.locator('.booking-modal-inner [data-bpfld="kashitsu"]').click(); await page.keyboard.press('Control+A'); await page.keyboard.type('82'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  t('★「82」→ Enter で「8対2」', (await q('[data-bpfld="kashitsu"]')) === '8対2', await q('[data-bpfld="kashitsu"]'));
  await click('.booking-modal-inner [data-bpchip="kashitsuKaku:未確定"]');
  t('★「未確定」を選べる（確定とどちらか1つ）', (await q('[data-bpchip="kashitsuKaku:未確定"]', 'data-bpon')) === '1' && (await q('[data-bpchip="kashitsuKaku:確定"]', 'data-bpon')) === '0');
  // センター名（⚡ クイック）
  t('★センター名も「⚡ クイック」のボタン1つ（最初は一覧が空＝名前を当て推量で入れていない）', (await q('[data-bpquick="cen"]', 'data-bpquickn')) === '0' && await page.evaluate(() => !!document.querySelector('.booking-modal-inner [data-bpfld="hokenCen"]')));
  await click('.booking-modal-inner [data-bpquick="cen"]');
  t('★センター名の窓：空の時は「⚙ 編集で足せます」と出る', (await q('[data-bpinsmodal]', 'data-bpinsmodal')) === 'センター名' && await page.evaluate(() => !!document.querySelector('[data-bpqempty]')));
  await click('[data-bpqgear]');
  for (const n of ['みほん第一センター', 'みほん損害サービス']) { await page.locator('[data-bpinsnew]').click(); await page.keyboard.type(n); await click('[data-bpinsadd]'); }
  t('★保存するまでは書かない（センター名）', (await page.evaluate(s => window.__fakeFb.get(s + 'bpcen'), STOR)) == null);
  await click('[data-bpinssave]'); await page.waitForTimeout(1200);
  const cenSrv = await page.evaluate(s => window.__fakeFb.get(s + 'bpcen'), STOR);
  t('★★保存すると、足したセンター名が一覧に出る・全員ぶんの並び（bpcen）に書かれる', (await qItems()).join('|') === 'みほん第一センター|みほん損害サービス' && Array.isArray(cenSrv) && cenSrv.join('|') === 'みほん第一センター|みほん損害サービス', [await qItems(), cenSrv]);
  t('★センター名を足しても、保険会社の並びは変わらない', JSON.stringify(await page.evaluate(s => window.__fakeFb.get(s + 'bpins'), STOR)) === JSON.stringify(insSrv));
  await click('[data-bpinsmodal] [data-bpqitem="みほん第一センター"]');
  t('★一覧の名前を押すとセンター名に入る（保険会社とは別の項目）', (await q('[data-bpfld="hokenCen"]')) === 'みほん第一センター' && (await q('[data-bpfld="hoken"]')) === 'みほん損害保険' && !(await qOpen()));
  // 鑑定会社（⚡ クイック）
  await click('.booking-modal-inner [data-bpquick="kan"]');
  t('★★鑑定会社にも「⚡ クイック」があり、鑑定会社の窓が開く', (await q('[data-bpinsmodal]', 'data-bpinsmodal')) === '鑑定会社' && (await qMode()) === 'pick');
  await click('[data-bpqgear]');
  await page.locator('[data-bpinsnew]').click(); await page.keyboard.type('みほん鑑定事務所'); await click('[data-bpinssave]'); await page.waitForTimeout(1200);
  const kanSrv = await page.evaluate(s => window.__fakeFb.get(s + 'bpkan'), STOR);
  t('★★「⚙ 編集」で足した鑑定会社が一覧に出る・全員ぶんの並び（bpkan）に書かれる（追加の押し忘れも拾う）', (await qItems()).join('|') === 'みほん鑑定事務所' && Array.isArray(kanSrv) && kanSrv.join('|') === 'みほん鑑定事務所', [await qItems(), kanSrv]);
  await click('[data-bpinsmodal] [data-bpqitem="みほん鑑定事務所"]');
  t('★一覧の名前を押すと鑑定会社に入る', (await q('[data-bpfld="kantei"]')) === 'みほん鑑定事務所' && (await q('[data-bpfld="hokenCen"]')) === 'みほん第一センター');
  await page.locator('.booking-modal-inner [data-bpfld="kantei"]').click(); await page.keyboard.press('Control+A'); await page.keyboard.type('みほん鑑定事務所'); await page.waitForTimeout(150);
  t('一覧に無い名前は、欄にそのまま打てる（手打ち）', (await q('[data-bpfld="kantei"]')) === 'みほん鑑定事務所');
  const typeIn = async (k, v) => { await page.locator('.booking-modal-inner [data-bpfld="' + k + '"]').click(); await page.keyboard.type(v); await page.waitForTimeout(120); };
  await typeIn('hokenTan', '保険 花子'); await typeIn('hokenTel', '０７８－０００－１１１１'); await typeIn('adj', '鑑定 次郎'); await typeIn('nenshiki', 'Ｒ３'); await typeIn('colorNo', 'zvr'); await typeIn('kanteiTel', '078-000-2222');
  await page.locator('.booking-modal-inner [data-bpfld="adj"]').click(); await page.waitForTimeout(200);
  t('★保険会社の担当者・連絡先／鑑定会社・アジャスター・連絡先を入れられる（連絡先は半角にそろう）', (await q('[data-bpfld="hokenTan"]')) === '保険 花子' && (await q('[data-bpfld="hokenTel"]')) === '078-000-1111' && (await q('[data-bpfld="kantei"]')) === 'みほん鑑定事務所' && (await q('[data-bpfld="adj"]')) === '鑑定 次郎' && (await q('[data-bpfld="kanteiTel"]')) === '078-000-2222',
    [await q('[data-bpfld="hokenTel"]'), await q('[data-bpfld="kanteiTel"]')]);
  t('★年式・カラー番号を入れられる（半角・大文字にそろう）', (await q('[data-bpfld="nenshiki"]')) === 'R3' && (await q('[data-bpfld="colorNo"]')) === 'ZVR', [await q('[data-bpfld="nenshiki"]'), await q('[data-bpfld="colorNo"]')]);
  // レンタカー特約・他社レンタカー（レッカー搬送の上）
  const rt = await page.evaluate(() => { const y = s => { const e = document.querySelector('.booking-modal-inner ' + s); return e ? e.getBoundingClientRect().top : null; }; return { rent: y('[data-bpblock="rent"]'), tow: y('[data-bpchip="tow:自社"]'), b: [...document.querySelectorAll('.booking-modal-inner [data-bpamt^="rentToku:"]')].map(e => e.innerText.trim()), tasha: !!document.querySelector('.booking-modal-inner [data-bpchip="rentTasha"]') }; });
  t('★★レッカー搬送の上に、レンタカー特約（5,000円・7,000円のボタン）と「他社レンタカー」がある', rt.rent != null && rt.rent < rt.tow && rt.b.join('|') === '5,000円|7,000円' && rt.tasha, rt);
  await click('.booking-modal-inner [data-bpamt="rentToku:5000"]');
  t('★「5,000円」を押すと 5000 が入る', (await q('[data-bpfld="rentToku"]')) === '5000');
  await click('.booking-modal-inner [data-bpamt="rentToku:7000"]');
  t('「7,000円」に替えられる', (await q('[data-bpfld="rentToku"]')) === '7000' && (await q('[data-bpamt="rentToku:5000"]', 'data-bpon')) === '0');
  await page.locator('.booking-modal-inner [data-bpfld="rentToku"]').click(); await page.keyboard.press('Control+A'); await page.keyboard.type('１００００'); await page.waitForTimeout(200);
  t('★ほかの金額は手打ちできる', (await q('[data-bpfld="rentToku"]')) === '10000');
  await click('.booking-modal-inner [data-bpamt="rentToku:7000"]');
  await click('.booking-modal-inner [data-bpchip="rentTasha"]');
  t('★「他社レンタカー」を選ぶと、会社名の欄が出る', (await q('[data-bpchip="rentTasha"]', 'data-bpon')) === '1' && await page.evaluate(() => !!document.querySelector('.booking-modal-inner [data-bpfld="rentTashaName"]')));
  await typeIn('rentTashaName', 'みほんレンタ');
  if (process.env.SHOT3) { await page.locator('.booking-modal-inner [data-bpquick="cen"]').scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await page.screenshot({ path: process.env.SHOT3 }).catch(() => {}); }
  // コーティング → 施工書も同じ方に入る
  const chipOn = c => q('[data-bpchip="' + c + '"]', 'data-bpon');
  await click('.booking-modal-inner [data-bpchip="coat:無"]');
  t('★★コーティング「無」を押すと、施工書も「無」に入る', (await chipOn('coat:無')) === '1' && (await chipOn('sekou:無')) === '1' && (await chipOn('sekou:有')) === '0');
  await click('.booking-modal-inner [data-bpchip="coat:有"]');
  t('★★コーティング「有」を押すと、施工書も「有」に入る', (await chipOn('coat:有')) === '1' && (await chipOn('sekou:有')) === '1' && (await chipOn('sekou:無')) === '0');
  await click('.booking-modal-inner [data-bpchip="sekou:無"]');
  t('施工書だけを後から変えても、コーティングは変わらない', (await chipOn('coat:有')) === '1' && (await chipOn('sekou:無')) === '1');
  await click('.booking-modal-inner [data-bpchip="sekou:有"]');
  for (const c of ['tow:自社', 'norikae:無し']) await click('.booking-modal-inner [data-bpchip="' + c + '"]');
  t('レッカー・お乗り替え・コーティング・施工書を選べる', await page.evaluate(() => ['tow:自社', 'norikae:無し', 'coat:有', 'sekou:有', 'souhou'].every(c => (document.querySelector('[data-bpchip="' + c + '"]') || { getAttribute: () => '' }).getAttribute('data-bpon') === '1')));
  await click('.booking-modal-inner [data-bpkansei]');
  t('完成予定日：押すとカレンダーが出る', await page.evaluate(() => !!document.querySelector('[data-bpkanseipop]')));
  const kdk = await page.evaluate(() => { const m = document.querySelector('[data-bpkanseimon]').getAttribute('data-bpkanseimon'); const e = document.querySelector('[data-bpday="' + m + '-28"]'); e.click(); return m + '-28'; }); await page.waitForTimeout(250);
  t('★日を押すと完成予定日に入り、カレンダーが閉じる', (await q('[data-bpkansei]', 'data-bpkansei')) === kdk && !(await page.evaluate(() => !!document.querySelector('[data-bpkanseipop]'))), [kdk, await q('[data-bpkansei]', 'data-bpkansei')]);
  await page.locator('.booking-modal-inner [data-bpfld="addr"]').click(); await page.keyboard.type('兵庫県みほん市1-2-3'); await page.waitForTimeout(200);

  head('⑤ 車台番号（顧客ファイルの索引から）');
  const vinOk = await page.waitForFunction(() => { const e = document.querySelector('.booking-modal-inner [data-bpfld="vin"]'); return !!e && e.value === 'MK53S-123456'; }, null, { timeout: 8000 }).then(() => true).catch(() => false);
  t('★★氏名とナンバー4桁が合う行に車台番号が1通りだけある → 自動で入る（空白の違いは同じ人）', vinOk, await q('[data-bpfld="vin"]'));
  t('★「顧客ファイルから入れました」と出る', await page.evaluate(() => !!document.querySelector('.booking-modal-inner [data-bpvinhint]')));
  t('★同じ人の別の車（別のナンバー）の車台番号は入れていない', (await q('[data-bpfld="vin"]')) !== 'ZZ99Z-999999');

  head('⑥ 指示書');
  await page.evaluate(() => { window.__printed = ''; });
  await click('.booking-modal-inner [data-bpprint]'); await page.waitForTimeout(500);
  const printed = await page.evaluate(() => String(window.__printed || ''));
  const R = await page.evaluate(() => {
    const d = document.implementation.createHTMLDocument('p');
    d.documentElement.innerHTML = String(window.__printed || '').replace(/<!DOCTYPE[^>]*>/i, '');
    const tx = e => (e.textContent || '').replace(/\s+/g, ' ').trim();
    return { ttl: tx(d.querySelector('.ttl') || {}), v: [...d.querySelectorAll('.v')].map(tx), on: [...d.querySelectorAll('.o.on')].map(tx),
      pn: [...d.querySelectorAll('.zuin svg [data-bppnl]')].map(e => [e.getAttribute('data-bppnl'), e.getAttribute('fill'), Number(e.getAttribute('fill-opacity'))]),
      line: !!d.querySelector('.zuin svg [data-bpcarline]'), km: tx(d.querySelector('[data-bpkm]') || {}), ks: tx(d.querySelector('[data-bpkashitsu]') || {}), cm: !!d.querySelector('[data-bpchokaman]'), mask: d.querySelectorAll('.zuin svg [data-bpmask]').length, front: tx(d.querySelector('.zuin svg [data-bpfront]') || {}),
      sg: [...d.querySelectorAll('[data-bpsg]')].reduce((o, e) => { o[e.getAttribute('data-bpsg')] = tx(e); return o; }, {}), ell: d.querySelectorAll('ellipse').length, names: tx(d.querySelector('[data-bppnlnames]') || {}),
      img: String((d.querySelector('.zuin img') || { getAttribute: () => '' }).getAttribute('src') || '').slice(0, 22),
      ext: [...d.querySelectorAll('[src],[href]')].map(e => e.getAttribute('src') || e.getAttribute('href')).filter(u => !/^data:/.test(u)),
      all: tx(d.body) };
  });
  const hasV = s => R.v.some(x => x.indexOf(s) >= 0);
  t('★「鈑金塗装指示書」が別の窓に出る', R.ttl.replace(/\s/g, '') === '鈑金塗装指示書', R.ttl);
  t('★お客様・車種・フルナンバー・電話が入る', hasV('鈑金 太郎') && hasV('ハスラー') && hasV('神戸580あ1234') && hasV('078-000-1234'), R.v);
  t('★入庫日（きょう）・納車日（3日後）が曜日つきで入る', hasV(slashOf(now)) && hasV(slashOf(D3)), R.v);
  t('★受付担当・住所・車台番号が入る', hasV('検査 太郎') && hasV('兵庫県みほん市1-2-3') && hasV('MK53S-123456'), R.v);
  t('★車両保険 100 万円・免責 5・保険会社名', hasV('100') && R.v.includes('5') && hasV('みほん損害保険'), R.v);
  t('★代車の名前が入り、「工場代車」に〇', hasV('アルト (1111)') && R.on.includes('工場代車') && !R.on.includes('自社レンタ'), [R.v, R.on]);
  t('★〇が付くのは選んだ所だけ（他社レンタにも〇）', R.on.slice().sort().join('|') === ['車両保険', '双方過失案件', '工場代車', '他社レンタ', '自社', '無し', '有', '有'].sort().join('|'), R.on);
  t('★★年式・カラー番号が紙に入る', hasV('R3') && hasV('ZVR'), R.v);
  t('★★走行距離が紙の「入庫時走行距離」に桁区切りで入る', R.km === '45,000', R.km);
  t('★★過失の割合と 確定／未確定 が、双方過失案件のとなりに出る', R.ks === '8対2 未確定', R.ks);
  t('★★レンタカー特約の金額（桁区切り）と、他社レンタの会社名が紙に入る', hasV('7,000') && hasV('みほんレンタ'), R.v);
  t('★車両保険の時は、対物超過特約の金額を紙に出さない（前に入れた 50 が残っていても）', R.cm === false);
  t('★内容が「損傷箇所及び修理内容」に入る', hasV('左フロントドア 板金・塗装') && hasV('ミラー交換'), R.v);
  t('★完成予定日が入る', R.v.some(x => /^\d{4}年\d{1,2}月28日（.）$/.test(x)), R.v);
  t('★★押したパネルだけが、図にグレーで出る（3か所・丸は無い）', R.pn.map(x => x[0]).join() === SEL.join() && R.pn.every(x => x[1] === '#6b7280' && x[2] > 0.4) && R.ell === 0 && hasV('3か所'), R.pn);
  t('★ヘッドライトとグリルの境界線も紙に出る', R.line === true);
  t('★★「損傷箇所及び修理内容」の頭に、押したパネルの名前が出る', R.names === '左ヘッドライト・フロントガラス・左フロントドア', R.names);
  t('★★紙の図も「左」「右」をかくして「前」', R.mask === 2 && R.front === '前', [R.mask, R.front]);
  t('★★保険会社のセンター名・担当者・連絡先が紙に入る', R.sg.hokenCen === '保険会社 センター名みほん第一センター' && R.sg.hokenTan === '担当者保険 花子' && R.sg.hokenTel === '連絡先078-000-1111', R.sg);
  t('★★鑑定会社・アジャスター・連絡先が紙に入る', R.sg.kantei === '鑑定会社みほん鑑定事務所' && R.sg.adj === 'アジャスター鑑定 次郎' && R.sg.kanteiTel === '連絡先078-000-2222', R.sg);
  t('★車の図も中に入っている・外から何も読み込まない', R.img === 'data:image/gif;base64,' && R.ext.length === 0 && !/<script|<link/i.test(printed), [R.img, R.ext]);
  // A4 1枚に収まるか（別のページで開いて測る）
  const pp = await ctx.newPage();
  await pp.setContent(printed, { waitUntil: 'load' }); await pp.emulateMedia({ media: 'print' });
  const fit = await pp.evaluate(() => { const p = document.querySelector('.paper'), r = p.getBoundingClientRect();
    const over = [...document.querySelectorAll('.c:not(.wr)')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim().slice(0, 14));
    const pre = document.querySelector('.pre'); const sgo = [...document.querySelectorAll('.sg')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim().slice(0, 14));
    const ff = getComputedStyle(document.body).fontFamily, fv = getComputedStyle(document.querySelector('.v')).fontFamily, ft = getComputedStyle(document.querySelector('.ttl')).fontFamily; return { sgo, ff, same: ff === fv && ff === ft, h: Math.round(r.height), w: Math.round(r.width), over, zu: document.querySelector('.zuin').getBoundingClientRect().width > 100, preOver: pre.scrollHeight > pre.clientHeight + 1 }; });
  const pdf = await pp.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  t('★★A4 縦 1枚に収まる', pages === 1 && fit.h <= 1078, [pages, fit]);
  t('★枠から字がはみ出していない', fit.over.length === 0 && fit.sgo.length === 0 && fit.zu && !fit.preOver, fit);
  // 枠の角の丸み／右の2つの枠が、図の枠の上・下にそろう（v3.164.2）
  const geo = await pp.evaluate(() => { const rc = e => e.getBoundingClientRect(), px = (e, k) => parseFloat(getComputedStyle(e)[k]) || 0;
    const rows = [...document.querySelectorAll('.paper > .r')].filter(r => r.querySelector('.c')), cs = r => [...r.querySelectorAll(':scope > .c')];
    const f = [...document.querySelectorAll('.r.f > .c, .c.f')], l = [...document.querySelectorAll('.r.l > .c, .c.l')];
    const mid = rows.filter(r => !r.classList.contains('f') && !r.classList.contains('l')).flatMap(cs);
    const zu = document.querySelector('[data-bpzu]'), k = document.querySelector('[data-bpkanseibox]'), p = document.querySelector('[data-bprepairbox]'), boxes = [...document.querySelectorAll('.box, .zu')];
    return { fN: f.length, lN: l.length, fTop: f.every(e => px(e, 'borderTopLeftRadius') > 3 && px(e, 'borderTopRightRadius') > 3 && px(e, 'borderBottomLeftRadius') === 0),
      lBot: l.every(e => px(e, 'borderBottomLeftRadius') > 3 && px(e, 'borderBottomRightRadius') > 3 && px(e, 'borderTopLeftRadius') === 0),
      midSq: mid.length > 0 && mid.every(e => px(e, 'borderTopLeftRadius') === 0 && px(e, 'borderBottomRightRadius') === 0),
      boxN: boxes.length, boxR: boxes.every(e => ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius'].every(q => px(e, q) > 3)),
      top: Math.round((rc(k).top - rc(zu).top) * 10) / 10, bot: Math.round((rc(p).bottom - rc(zu).bottom) * 10) / 10, ph: Math.round(rc(p).height), zh: Math.round(rc(zu).height), mm705: Math.round(70.5 * 96 / 25.4) }; });
  t('★★ひとかたまりの枠は、最初の段の上の角・最後の段の下の角が丸い（上の2つ・案件の2つ・保険会社と鑑定会社の枠）', geo.fN === 5 && geo.lN === 5 && geo.fTop && geo.lBot, geo);
  t('★途中の段は四角のまま（段と段の線がとぎれない）', geo.midSq, geo);
  t('★★図の枠・完成予定日・損傷箇所及び修理内容・備考の枠も、4つの角が丸い', geo.boxN === 4 && geo.boxR, geo);
  t('★★完成予定日の枠の上の線が、左の図の枠の上の線とそろう', Math.abs(geo.top) <= 0.6, geo);
  t('★★損傷箇所及び修理内容の枠の下の線が、左の図の枠の下の線とそろう・前より大きい', Math.abs(geo.bot) <= 0.6 && geo.ph > geo.mm705 + 10, geo);
  t('★★紙の字はどこもゴシック体（見出しも・項目も・中身も同じ字体・明朝でない）', fit.same && !/Mincho|明朝/.test(fit.ff) && /Segoe UI/.test(fit.ff), fit.ff);
  if (process.env.SHOT2) { await pp.emulateMedia({ media: 'screen' }); await pp.setViewportSize({ width: 820, height: 1160 }); await pp.screenshot({ path: process.env.SHOT2, fullPage: true }).catch(() => {}); }
  await pp.close();

  head('⑥-2 指示書の字の大きさ・長い字でもはみ出さない・太めの字体でも1枚（v3.171.1）');
  // v3.171.1（2026-12-17 ユーザー指示「文字をもう少し小さく…ナンバー・距離もスペースがあまりない・レンタカー特約もはみ出てる・全体的に字を小さく」）
  const FULL = { inD: '2026-12-16', outD: '2026-12-25', staff: '検査 太郎', name: '鈑金 太郎左衛門', car: 'スペーシアカスタム', plate: '神戸580あ1234', phone: '078-000-1234',
    content: '左フロントドア 交換' + NL + 'フロントバンパー 脱着・塗装', carKind: 'rental', carName: '🔑 スペーシアカスタム (1234)',
    bp: { anken: 'taibutsu', menseki: '5', choka: '有', chokaMan: '100', souhou: true, kashitsu: '8対2', kashitsuKaku: '未確定', hoken: 'みほん損害保険', hokenCen: '神戸第一損害サービスセンター', hokenTan: '保険 花子', hokenTel: '078-000-0000',
      kantei: 'みほん鑑定事務所', adj: '鑑定 次郎', kanteiTel: '090-0000-0000', rentToku: '7000', rentTasha: true, rentTashaName: 'みほんレンタカー神戸店', tow: '自社', norikae: '金額によっては有り', coat: '有', sekou: '有',
      kansei: '2026-12-25', vin: 'MK53S-123456', km: '123456', nenshiki: 'R2', colorNo: 'ZVR', addr: '兵庫県神戸市北区みほん町1丁目2-3 みほんマンション101', pnl: ['hlL', 'fdL'] } };
  const LONG = JSON.parse(JSON.stringify(FULL)); Object.assign(LONG, { staff: '検査 太郎左衛門之介', name: 'かぶしきがいしゃ みほん自動車販売 神戸北営業所 総務部', car: 'スペーシアカスタム ハイブリッドXSターボ 4WD', plate: '尾張小牧580あ1234', carName: 'スペーシアカスタム ハイブリッドXSターボ (1234)' });
  Object.assign(LONG.bp, { km: '1234567', nenshiki: '令和2年3月', colorNo: 'ZVR/5PK', rentTashaName: 'みほんレンタカー神戸三田インター前店', hoken: 'みほんニッセイ同和損害保険株式会社 神戸支店', hokenCen: '神戸第一損害サービスセンター 第二課', hokenTan: '保険 花子左衛門', adj: '鑑定 次郎左衛門', kantei: 'みほん損害鑑定事務所 神戸三田営業所',
    addr: '兵庫県神戸市北区みほん町みほん台1丁目2番地の3 みほんグランドマンション北神戸 第2号棟 1012号室', vin: 'JTDKN3DU0A0123456' });
  const sheetOf = d => page.evaluate(x => bpSheetHtml(x), d);
  const measure = async (html, font, media) => { const q = await ctx.newPage();
    await q.setContent(font ? html.replace('</style>', 'body{font-family:"' + font + '",sans-serif !important}</style>') : html, { waitUntil: 'load' }); await q.emulateMedia({ media: media || 'print' });
    const r = await q.evaluate(() => { const pt = e => Math.round(parseFloat(getComputedStyle(e).fontSize) * 72 / 96 * 10) / 10, vOf = sel => { const e = document.querySelector(sel); return e ? pt(e) : null; };
      const cellOf = lab => [...document.querySelectorAll('.c')].find(c => c.textContent.indexOf(lab) >= 0);
      const clip = [...document.querySelectorAll('.c, .sg')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1).map(e => e.textContent.trim().slice(0, 12));
      return { h: Math.round(document.querySelector('.paper').getBoundingClientRect().height), clip, body: pt(document.body), lh: getComputedStyle(document.body).lineHeight, ttl: vOf('.ttl'), hd: vOf('.hd'),
        plate: pt(cellOf('ナンバー').querySelector('.v')), km: pt(document.querySelector('[data-bpkm]')), kmTx: document.querySelector('[data-bpkm]').textContent, name: pt(cellOf('お客様').querySelector('.v')),
        vs: [...document.querySelectorAll('.v')].map(pt), w2: document.querySelectorAll('.v.w2').length, tasha: document.querySelector('[data-bptasha]').textContent, adj: getComputedStyle(document.documentElement).webkitTextSizeAdjust || getComputedStyle(document.documentElement).textSizeAdjust || '' }; });
    const pdf = await q.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true }); r.pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
    if (process.env.SHOT9 && font === process.env.SHOT9_FONT) { await q.emulateMedia({ media: 'screen' }); await q.setViewportSize({ width: 820, height: 1160 }); await q.screenshot({ path: process.env.SHOT9, fullPage: true }).catch(() => {}); }
    await q.close(); return r; };
  const hFull = await sheetOf(FULL), hLong = await sheetOf(LONG);
  const m1 = await measure(hFull, '');
  t('★★字を小さくした：項目の名前 9pt（前は 10pt）・中身 10pt（前は 11.5pt）・題 17pt・見出し 9pt', m1.body === 9 && m1.plate === 10 && m1.km === 10 && m1.name === 10 && m1.ttl === 17 && m1.hd === 9 && Math.max(...m1.vs) <= 10, m1);
  t('★行の高さを決めてある（字体で行の高さが変わらない）・スマホが字を勝手に大きくしない', /^\d/.test(m1.lh) && /line-height:1\.3\}/.test(hFull) && /-webkit-text-size-adjust:100%;text-size-adjust:100%/.test(hFull), [m1.lh]);
  t('★ふつうの中身：どの枠も字が切れない・A4 1枚', m1.clip.length === 0 && m1.pages === 1 && m1.h <= 1078, m1);
  t('★★他社レンタの会社名は、かっこの中に入る（「（会社名）」の字と並べない＝枠からはみ出さない）', m1.tasha.replace(/\s/g, '') === '他社レンタ（みほんレンタカー神戸店）', m1.tasha);
  const hNo = await sheetOf(Object.assign({}, FULL, { bp: Object.assign({}, FULL.bp, { rentTasha: false, rentTashaName: '' }) }));
  t('会社名が無い時は、今までどおり「他社レンタ（会社名）」（手で書ける）', /data-bptasha="1"><span class="o">他社レンタ<\/span>（会社名）<\/div>/.test(hNo));
  t('走行距離は桁区切りのまま（123,456）', m1.kmTx === '123,456', m1.kmTx);
  for (const font of ['Meiryo', 'Yu Gothic UI']) { const m = await measure(hFull, font);
    t('★★字体が「' + font + '」でも（iPhone などの太めの字の代わり）：どの枠も字が切れない・A4 1枚・紙の高さが同じ', m.clip.length === 0 && m.pages === 1 && m.h === m1.h, [m.clip, m.pages, m.h, m1.h]); }
  for (const font of ['', 'Meiryo']) { const m = await measure(hLong, font);
    t('★★とても長い中身（長い住所・会社名・車名・センター名）' + (font ? '・字体「' + font + '」' : '') + 'でも：どの枠も字が切れない・A4 1枚', m.clip.length === 0 && m.pages === 1 && m.h <= 1078, [m.clip, m.pages, m.h]);
    const ms = await measure(hLong, font, 'screen');
    t('★★とても長い中身' + (font ? '・字体「' + font + '」' : '') + '：画面で見せる時（スマホの見本・PC の別の窓）も、どの枠も字が切れない', ms.clip.length === 0, ms.clip);
    if (!font) t('長い中身は字が自動で小さくなる（6.5pt より小さくはしない）・入りきらない所だけ折り返す', Math.min(...m.vs) >= 6.5 && m.vs.some(x => x < 10) && m.w2 >= 1, [Math.min(...m.vs), m.w2]); }

  head('⑦ 保存');
  const before = await schedSrv();
  await page.evaluate(() => { const b = [...document.querySelectorAll('.booking-modal-inner button')].find(e => /予約確定/.test(e.innerText) && e.offsetParent !== null); if (b) b.click(); });
  await page.waitForTimeout(3500);
  const after = await schedSrv(); const row = after['10:00'] || {}; const bp = row.bp || {};
  t('★★予約に bp が入る（案件・金額・保険会社・押したパネル・車台番号・完成予定日）', bp.anken === 'sharyo' && bp.sharyoMan === '100' && bp.menseki === '5' && bp.hoken === 'みほん損害保険' && bp.souhou === true
    && bp.tow === '自社' && bp.norikae === '無し' && bp.coat === '有' && bp.sekou === '有' && bp.kansei === kdk && bp.vin === 'MK53S-123456' && bp.addr === '兵庫県みほん市1-2-3'
    && JSON.stringify(bp.pnl) === JSON.stringify(SEL) && !('dmg' in bp), bp);
  t('★★年式・カラー番号・過失の割合・確定／未確定・レンタカー特約・他社レンタカーも bp に入る', bp.nenshiki === 'R3' && bp.colorNo === 'ZVR' && bp.km === '45000' && bp.kashitsu === '8対2' && bp.kashitsuKaku === '未確定' && bp.rentToku === '7000' && bp.rentTasha === true && bp.rentTashaName === 'みほんレンタ', bp);
  t('★★センター名・担当者・連絡先・鑑定会社・アジャスターも bp に入る', bp.hokenCen === 'みほん第一センター' && bp.hokenTan === '保険 花子' && bp.hokenTel === '078-000-1111' && bp.kantei === 'みほん鑑定事務所' && bp.adj === '鑑定 次郎' && bp.kanteiTel === '078-000-2222', bp);
  t('★空の項目は持っていない', !Object.keys(bp).some(k => bp[k] === '' || bp[k] == null || bp[k] === false), bp);
  t('★お名前・内容・ナンバー・代車などは変わっていない', ['name', 'carType', 'no', 'noChi', 'phone', 'work', 'loaner'].every(k => JSON.stringify(row[k]) === JSON.stringify(BP_ROW[k])) && String(row.content || '').indexOf(BP_ROW.content) >= 0, row);   // 内容の頭の「【◯/◯ 納車】」は前からの決まり
  t('★ほかの予約は1文字も変わらない・bp も付かない', JSON.stringify(after['09:00']) === JSON.stringify(before['09:00']) && JSON.stringify(after['13:00']) === JSON.stringify(before['13:00']) && !('bp' in after['09:00']) && !('bp' in after['13:00']), [after['09:00'], after['13:00']]);
  t('開き直すと、入れた中身がそのまま出る', (await openRow('ハスラー')) && (await sel()).join() === SEL.join() && (await q('[data-bpfld="hoken"]')) === 'みほん損害保険' && (await q('[data-bpchip="anken:sharyo"]', 'data-bpon')) === '1' && (await q('[data-bpfld="vin"]')) === 'MK53S-123456');
  t('開き直しても、センター名・鑑定会社が出る・センター名のボタンが選ばれている', (await q('[data-bpfld="hokenCen"]')) === 'みほん第一センター' && (await q('[data-bpfld="kashitsu"]')) === '8対2' && (await q('[data-bpfld="nenshiki"]')) === 'R3' && (await q('[data-bpfld="kantei"]')) === 'みほん鑑定事務所');
  await closeCard();

  head('⑧ 車台番号：2通りある時は入れない／消したら入れ直さない');
  t('同じ氏名・同じナンバーの鈑金のカードが開く', await openRow('ソリオ'));
  await page.waitForTimeout(3000);
  t('★★車台番号が2通りある時は、自動で入れない（取り違えない）', (await q('[data-bpfld="vin"]')) === '' && !(await page.evaluate(() => !!document.querySelector('[data-bpvinhint]'))), await q('[data-bpfld="vin"]'));
  await closeCard();
  t('もう一度、鈑金 太郎のカードを開く', await openRow('ハスラー'));
  await page.locator('.booking-modal-inner [data-bpfld="vin"]').click(); await page.keyboard.press('Control+A'); await page.keyboard.press('Delete');
  await page.waitForTimeout(3000);
  t('★人が消した車台番号は、勝手に入り直さない', (await q('[data-bpfld="vin"]')) === '', await q('[data-bpfld="vin"]'));
  await closeCard();
  t('JSエラーなし（PC）', errs.length === 0, errs.slice(0, 3));
  t('★知らないサイトへ1回も取りに行っていない', outside.length === 0, outside.slice(0, 3));
  await ctx.close();

  head('⑨ スマホで開いて保存しても、bp は消えない');
  const BP0 = { anken: 'taibutsu', choka: '有', chokaMan: '50', souhou: true, kashitsu: '1対9', kashitsuKaku: '確定', rentToku: '5000', rentTasha: true, nenshiki: 'R3', colorNo: 'ZVR', km: '45000', hoken: 'みほん損害保険', hokenCen: 'みほん第一センター', kantei: 'みほん鑑定事務所', adj: '鑑定 次郎', kanteiTel: '078-000-2222', tow: '他社', vin: 'MK53S-123456', pnl: ['bn', 'fdL', 'rgx'] };   // 知らない id が混ざっていても、スマホは触らない
  const seedSp = { ...seed, [STOR + 'honten-sched']: { [DK]: { '10:00': { ...BP_ROW, loaner: '', loanerId: undefined, deliveryDate: '', bp: BP0 } } }, [STOR + 'honten-lres']: {} };
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx2.addInitScript(signedInInit, [ME, STOR]);
  await routes(ctx2, seedSp);
  const sp = await ctx2.newPage(); const errs2 = []; sp.on('pageerror', e => errs2.push(String(e))); sp.on('dialog', async d => { await d.accept().catch(() => {}); });
  await sp.goto('http://localhost:' + PORT + '/mobile.html', { waitUntil: 'domcontentloaded' });
  await seeText(sp, '検査　太郎', 25000); await clickText(sp, '検査　太郎');
  await seeText(sp, 'カレンダー', 25000);
  await sp.evaluate(() => { const d = [...document.querySelectorAll('div')].filter(e => e.innerText.trim() === 'スケジュール' && e.offsetParent !== null); if (d.length) (d[d.length - 1].parentElement || d[0]).click(); });
  await sp.waitForTimeout(1800);
  await sp.getByText('鈑金', { exact: false }).last().click({ timeout: 8000 }).catch(() => {});
  await sp.waitForTimeout(1200);
  const typed = await sp.evaluate(val => {
    const lab = [...document.querySelectorAll('label')].find(e => /^電話/.test(e.innerText.trim()) && e.offsetParent !== null);
    const inp = lab && lab.parentElement && lab.parentElement.querySelector('input'); if (!inp) return false;
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(inp, val); inp.dispatchEvent(new Event('input', { bubbles: true })); return true;
  }, '078-999-0000');
  t('スマホで鈑金の予約カードが開き、電話を直せる', typed);
  await sp.waitForTimeout(300);
  await sp.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => /予約確定|保存/.test(e.innerText) && e.offsetParent !== null); if (b) b.click(); });
  await sp.waitForTimeout(3500);
  const spRow = await sp.evaluate(([s, dk]) => { const d = (window.__fakeFb.get(s + 'honten-sched') || {})[dk] || {}; for (const k in d) if (d[k] && String(d[k].name || '').indexOf('鈑金') >= 0) return d[k]; return null; }, [STOR, DK]);
  t('スマホの保存が通った（電話が変わっている）', !!spRow && spRow.phone === '078-999-0000', spRow);
  t('★★bp は1文字も変わらずに残っている', !!spRow && JSON.stringify(spRow.bp) === JSON.stringify(BP0), spRow && spRow.bp);
  t('JSエラーなし（スマホ）', errs2.length === 0, errs2.slice(0, 3));

  head('⑩ スマホの予約カードにも「鈑金の詳細」と指示書の印刷（v3.165.0）');
  {
    const nrm = x => x.replace(/\r\n/g, NL);
    const cut = x => { const a = x.indexOf('// ╔══ 鈑金塗装の詳細と'), b = x.indexOf('// ╚══ 鈑金塗装の詳細と指示書：ここまで'); return (a >= 0 && b > a) ? x.slice(a, b) : ''; };
    t('★鈑金の部品は、PC とスマホで1文字も違わない', cut(nrm(src)).length > 30000 && cut(nrm(src)) === cut(nrm(srcSp)), [cut(nrm(src)).length, cut(nrm(srcSp)).length]);
    const mk = srcSp.slice(srcSp.indexOf('const MOBILE_KEYS=()=>['), srcSp.indexOf('];', srcSp.indexOf('const MOBILE_KEYS=()=>[')));
    t('★スマホの読むキーの【最後】に bpins・bpcen・bpkan（順番で受け取るため）', /STOR\+'bpins',STOR\+'bpcen',STOR\+'bpkan'\s*$/.test(mk), mk.slice(-80));
    t('★受け取りの並びの最後も同じ3つ', srcSp.indexOf(',aixH,aixS,bins,bcen,bkan]=vals;') >= 0);
    t('★スマホの指示書の見本は body のすぐ下に置く（createPortal）＋印刷の時は後ろのアプリを隠す', srcSp.indexOf('ReactDOM.createPortal(') >= 0 && srcSp.indexOf("'body>*:not(#'+BP_PREV_ID+'){display:none !important}'") >= 0);
    { const a = srcSp.indexOf('// ── 指示書を PDF にする'), b = srcSp.indexOf('// ╚══ 鈑金（スマホ）：指示書の見本と印刷：ここまで'); const part = a >= 0 && b > a ? srcSp.slice(a, b) : '';
      t('★PDF は端末の中だけで作る（通信・保存の呼び出しが部品の中に無い）', part.length > 3000 && !/\bfetch\s*\(|XMLHttpRequest|sendBeacon|\bsSet\s*\(|\bfbSet\s*\(|\bfbTxn\s*\(|writeShared\s*\(|localStorage/.test(part), part.length);
      t('★共有に渡すのは PDF だけ（title・text・url を付けない）', part.indexOf('navigator.share({files:[pdf.file]})') >= 0 && !/navigator\.share\(\{[^}]*(title|text|url)\s*:/.test(part));
      t('★黒い線を「透明」と読み違えない見分け（rgba の4つ目が 0 の時だけ透明）', part.indexOf("!/^rgba\\([^,]+,[^,]+,[^,]+,\\s*0(\\.0+)?\\s*\\)$/.test(c)") >= 0);
      t('PC（index_dev.html）には PDF づくりを入れていない（PC は別の窓で刷る）', src.indexOf('bpSheetCanvas') < 0 && src.indexOf('bpPdfFromCanvas') < 0);
    }
    t('★スマホのカードは車検には出さない（!isInsp と 鈑金塗装 の時だけ）', srcSp.indexOf('{!isInsp&&form.work===BP_WORK&&(()=>{') >= 0);
  }
  {   // ★ここから下の名前（s3 など）は、この囲いの中だけ
  const ctx3 = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx3.addInitScript(signedInInit, [ME, STOR]);
  await ctx3.addInitScript(() => { window.__printCalls = 0; window.print = () => { window.__printCalls++; }; });
  await ctx3.addInitScript(() => {   // にせの共有：渡された物を覚えるだけ（__canShare=false で「共有が使えない端末」・__shareFail で失敗／'abort' で人がやめた）
    window.__shared = [];
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: d => window.__canShare !== false && !!(d && d.files && d.files.length) });
    Object.defineProperty(navigator, 'share', { configurable: true, value: d => { window.__shared.push(d); if (window.__shareFail === 'abort') return Promise.reject(new DOMException('やめた', 'AbortError')); return window.__shareFail ? Promise.reject(new Error('だめ')) : Promise.resolve(); } });
  });
  await routes(ctx3, seed);
  const s3 = await ctx3.newPage(); const errs3 = []; s3.on('pageerror', e => errs3.push(String(e))); s3.on('dialog', async d => { await d.accept().catch(() => {}); });
  await s3.goto('http://localhost:' + PORT + '/mobile.html', { waitUntil: 'domcontentloaded' });
  await seeText(s3, '検査　太郎', 25000); await clickText(s3, '検査　太郎');
  await seeText(s3, 'カレンダー', 25000);
  await s3.evaluate(() => { const d = [...document.querySelectorAll('div')].filter(e => e.innerText.trim() === 'スケジュール' && e.offsetParent !== null); if (d.length) (d[d.length - 1].parentElement || d[0]).click(); });
  await s3.waitForTimeout(1800);
  const openCard = async nm => { await s3.getByText(nm, { exact: false }).first().click({ timeout: 8000 }).catch(() => {}); await s3.waitForTimeout(1200); };
  const q3 = sel => s3.locator(sel);
  const val3 = sel => s3.evaluate(x => { const e = document.querySelector(x); return e ? e.value : null; }, sel);
  const has3 = sel => s3.evaluate(x => !!document.querySelector(x), sel);
  const tap3 = async sel => { await q3(sel).first().scrollIntoViewIfNeeded().catch(() => {}); await q3(sel).first().tap({ timeout: 6000 }).catch(async () => { await q3(sel).first().click({ timeout: 3000 }).catch(() => {}); }); await s3.waitForTimeout(250); };

  // 鈑金でない整備のカードには出ない
  await openCard('整備　花子');
  t('クイック整備のカードには「鈑金の詳細」が出ない（スマホ）', !(await has3('[data-bpsec]')) && (await seeText(s3, '作業内容', 3000)));
  await s3.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.trim() === '✕' && e.offsetParent !== null); if (b) b.click(); });
  await s3.waitForTimeout(700);
  t('（カードを ✕ で閉じた）', !(await seeText(s3, '整備の編集', 600)));

  await openCard('鈑金　太郎');
  t('★鈑金塗装のカードに「🔧 鈑金の詳細」が出る（スマホ）', await has3('[data-bpsec]'));
  const box3 = await s3.evaluate(() => { const e = document.querySelector('[data-bpsec]'); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, w: innerWidth, sw: e.scrollWidth, cw: e.clientWidth }; });
  t('かたまりが画面の幅に収まっている（横にはみ出さない）', !!box3 && box3.l >= 0 && box3.r <= box3.w + 0.5 && box3.sw <= box3.cw + 1, box3);
  let vin3 = ''; for (let i = 0; i < 16 && vin3 !== 'MK53S-123456'; i++) { await s3.waitForTimeout(400); vin3 = await val3('[data-bpfld="vin"]'); }
  t('★顧客ファイルの索引から、車台番号が自動で入る（スマホ）', vin3 === 'MK53S-123456' && (await has3('[data-bpvinhint]')), vin3);
  // 数字の欄
  await q3('[data-bpfld="km"]').fill('４５０００'); await s3.waitForTimeout(200);
  t('走行距離：全角で打っても半角の数字・数字のキーボード・km は欄の外', (await val3('[data-bpfld="km"]')) === '45000' && (await q3('[data-bpfld="km"]').getAttribute('inputmode')) === 'numeric' && (await has3('[data-bpkmunit]')));
  await q3('[data-bpfld="nenshiki"]').fill('ｒ３'); await q3('[data-bpfld="colorNo"]').fill('zvr'); await q3('[data-bpfld="colorNo"]').blur(); await s3.waitForTimeout(200);
  t('年式・カラー番号：欄を離れると半角・大文字', (await val3('[data-bpfld="nenshiki"]')) === 'R3' && (await val3('[data-bpfld="colorNo"]')) === 'ZVR', [await val3('[data-bpfld="nenshiki"]'), await val3('[data-bpfld="colorNo"]')]);
  // 対物保険 → 超過特約 有 → 50万
  await tap3('[data-bpchip="anken:taibutsu"]');
  t('対物保険を押すと、対物免責と対物超過特約が【別々の枠】で出る', (await has3('[data-bpblock="menseki"]')) && (await has3('[data-bpblock="choka"]')));
  await tap3('[data-bpchip="choka:有"]'); await tap3('[data-bpamt="chokaMan:50"]');
  t('超過特約「有」→「50万円」を押すと金額の欄に 50', (await val3('[data-bpfld="chokaMan"]')) === '50');
  await tap3('[data-bpchip="souhou"]');
  await q3('[data-bpfld="kashitsu"]').fill('19'); await q3('[data-bpfld="kashitsu"]').blur(); await s3.waitForTimeout(250);
  t('双方過失 →「19」と打って離れると「1対9」', (await val3('[data-bpfld="kashitsu"]')) === '1対9', await val3('[data-bpfld="kashitsu"]'));
  await tap3('[data-bpchip="kashitsuKaku:未確定"]');
  // ⚡ クイック：保険会社（最初の6社）
  await tap3('[data-bpquick="ins"]');
  const insN = await s3.evaluate(() => document.querySelectorAll('[data-bpinsmodal="保険会社"] [data-bpqitem]').length);
  t('⚡ クイック（保険会社）の窓が開き、最初の6社が並ぶ', insN === 6, insN);
  const insBox = await s3.evaluate(() => { const e = document.querySelector('[data-bpinsmodal] > div'); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, w: innerWidth }; });
  t('窓が画面の幅に収まっている', !!insBox && insBox.l >= 0 && insBox.r <= insBox.w + 0.5, insBox);
  await tap3('[data-bpinsmodal="保険会社"] [data-bpqitem="損保ジャパン"]');
  t('★名前を押すと欄に入って窓が閉じる・後ろの予約カードは閉じない', (await val3('[data-bpfld="hoken"]')) === '損保ジャパン' && !(await has3('[data-bpinsmodal]')) && (await has3('[data-bpsec]')));
  // ⚡ クイック：センター名（最初は空 → ⚙ 編集で足す → 保存 → 選ぶ）
  await tap3('[data-bpquick="cen"]');
  t('センター名は最初は空（「まだ1つも登録されていません」）', await has3('[data-bpinsmodal="センター名"] [data-bpqempty]'));
  await tap3('[data-bpinsmodal] [data-bpqgear]');
  await q3('[data-bpinsnew]').fill('みほん第一センター'); await tap3('[data-bpinsadd]');
  const before3 = await s3.evaluate(s => window.__fakeFb.get(s + 'bpcen'), STOR);
  t('★「✓ 保存する」を押すまでは1文字も書かない', before3 == null, before3);
  await tap3('[data-bpinssave]'); await s3.waitForTimeout(900);
  const cen3 = await s3.evaluate(s => window.__fakeFb.get(s + 'bpcen'), STOR);
  t('★保存すると bpcen に入る（PC と同じ入れ物）', JSON.stringify(cen3) === JSON.stringify(['みほん第一センター']), cen3);
  await tap3('[data-bpinsmodal="センター名"] [data-bpqitem="みほん第一センター"]');
  t('足した名前を選ぶとセンター名の欄に入る', (await val3('[data-bpfld="hokenCen"]')) === 'みほん第一センター' && (await has3('[data-bpsec]')));
  t('連絡先は電話のキーボード', (await q3('[data-bpfld="hokenTel"]').getAttribute('type')) === 'tel' && (await q3('[data-bpfld="kanteiTel"]').getAttribute('type')) === 'tel');
  // 図のパネルを指で押す
  await q3('[data-bppadsvg]').scrollIntoViewIfNeeded(); await s3.waitForTimeout(300);
  const tapPnl = async id => { const p = await s3.evaluate(x => { const e = document.querySelector('[data-bppadsvg] [data-bppnl="' + x + '"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, id); if (p) { await s3.touchscreen.tap(p.x, p.y); await s3.waitForTimeout(250); } return p; };
  await tapPnl('bn'); await tapPnl('rf');
  const pn3 = await s3.evaluate(() => [...document.querySelectorAll('[data-bpdmgname]')].map(e => e.getAttribute('data-bpdmgname')));
  t('★図のパネルを指で押すとグレーになり、名前の札が出る（✕ は付かない）', pn3.length === 2 && pn3.indexOf('bn') >= 0 && (await s3.evaluate(() => [...document.querySelectorAll('[data-bpdmgname]')].every(e => e.innerText.indexOf('✕') < 0))), pn3);
  const pad3 = await s3.evaluate(() => { const e = document.querySelector('[data-bppadsvg]'); const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, w: innerWidth }; });
  t('図が画面の幅に収まっている', pad3.l >= 0 && pad3.r <= pad3.w + 0.5, pad3);
  if (process.env.SHOT7) {   // 画面3枚：かたまりの頭／対物の欄／保険会社のあたり（SHOT7 の名前に -1 -2 -3 を付ける）
    const shots = ['[data-bpsec]', '[data-bpblock="menseki"]', '[data-bpfld="hokenTan"]', '[data-bpblock="rent"]'];
    for (let i = 0; i < shots.length; i++) { await s3.evaluate(x => { const e = document.querySelector(x); if (e) e.scrollIntoView({ block: 'start' }); }, shots[i]); await s3.waitForTimeout(300); await s3.screenshot({ path: process.env.SHOT7.replace(/\.png$/, '-' + (i + 1) + '.png') }).catch(() => {}); }
  }

  // 指示書を出す → 画面に重ねて見せる → 印刷
  await tap3('[data-bpprint]'); await s3.waitForTimeout(700);
  const pv = await s3.evaluate(() => {
    const host = document.getElementById('bp-print-host'); if (!host) return null;
    const sh = host.querySelector('[data-bpprevhost]'); const sr = sh && sh.shadowRoot; const paper = sr && sr.querySelector('[data-bpsheet]');
    if (!paper) return { host: true, paper: false };
    const r = paper.getBoundingClientRect(); const img = sr.querySelector('.zuin img');
    return { host: true, paper: true, parentIsBody: host.parentElement === document.body, txt: paper.innerText, l: r.left, r: r.right, w: innerWidth,
      on: [...sr.querySelectorAll('.o.on')].map(e => e.innerText.trim()), names: (sr.querySelector('[data-bppnlnames]') || {}).innerText || '',
      img: !!img && img.naturalWidth > 0, gray: sr.querySelectorAll('svg [data-bppnlon="1"]').length, font: getComputedStyle(paper).fontFamily };
  });
  t('★「🖨 鈑金塗装指示書を出す」で、指示書が同じ画面の上に出る（body のすぐ下）', !!pv && pv.paper && pv.parentIsBody, pv && { host: pv.host, paper: pv.paper });
  t('指示書が画面の幅に収まって全体が見える', !!pv && pv.paper && pv.l >= -0.5 && pv.r <= pv.w + 0.5, pv && [pv.l, pv.r, pv.w]);
  const tx = (pv && pv.txt) || '';
  t('★指示書の中身：お客様・車種・車台番号・走行距離・年式・カラー', ['鈑金塗装指示書', '鈑金　太郎', 'ハスラー', 'MK53S-123456', '45,000', 'R3', 'ZVR'].every(x => tx.indexOf(x) >= 0), tx.slice(0, 300));
  t('★指示書の中身：超過特約50万円・過失1対9 未確定・保険会社・センター名', ['50万円', '1対9 未確定', '損保ジャパン', 'みほん第一センター'].every(x => tx.indexOf(x) >= 0));
  t('★指示書の〇：対物保険・有・双方過失案件・工場代車（いま付いている代車）', !!pv && ['対物保険', '有', '双方過失案件', '工場代車'].every(x => (pv.on || []).indexOf(x) >= 0) && tx.indexOf('アルト (1111)') >= 0, pv && pv.on);
  t('★指示書の図：押したパネルがグレー・名前も出る・絵が出ている', !!pv && pv.gray === 2 && pv.names.indexOf('ボンネット') >= 0 && pv.names.indexOf('ルーフ') >= 0 && pv.img, pv && [pv.gray, pv.names, pv.img]);
  t('指示書の字はゴシック体（明朝にしない）', !!pv && !/mincho|serif\s*$/i.test(String(pv.font).replace(/sans-serif/gi, '')), pv && pv.font);
  if (process.env.SHOT8) await s3.screenshot({ path: process.env.SHOT8 }).catch(() => {});
  // ⑩-2 共有から印刷（v3.172.0）：指示書を PDF にして、端末の共有の画面へ渡す
  const pvReady = () => s3.waitForFunction(() => { const e = document.querySelector('[data-bpprevshare]'); return !!e && e.getAttribute('data-bpprevshare') !== 'wait'; }, null, { timeout: 20000 }).catch(() => {});
  const noteOf = () => s3.evaluate(() => { const e = document.querySelector('[data-bpprevnote]'); return e ? { k: e.getAttribute('data-bpprevnote'), tx: e.innerText } : null; });
  await pvReady();
  const sb = await s3.evaluate(() => { const e = document.querySelector('[data-bpprevshare]'), b = document.querySelector('[data-bpprevsharebtn]'), p = document.querySelector('[data-bpprevprint]'); const rc = x => { if (!x) return null; const r = x.getBoundingClientRect(); return { l: r.left, r: r.right, h: r.height }; };
    return { st: e && e.getAttribute('data-bpprevshare'), tx: b ? b.innerText.trim() : '', b: rc(b), p: rc(p), w: innerWidth, note: !!document.querySelector('[data-bpprevnote]'), box: document.querySelectorAll('[data-bppdfbox]').length }; });
  t('★見本を出すと PDF が用意されて「📤 共有から印刷」が出る', sb.st === 'share' && sb.tx.indexOf('共有から印刷') >= 0, sb);
  t('「印刷する」「共有から印刷」が画面の幅に収まり、指で押せる高さ（40px 以上）', !!sb.b && !!sb.p && sb.p.l >= 0 && sb.b.r <= sb.w + 0.5 && sb.p.r <= sb.b.l + 0.5 && sb.b.h >= 40 && sb.p.h >= 40, sb);
  t('開いただけでは知らせを出さない・PDF づくりの作業場は片づいている', !sb.note && sb.box === 0, sb);
  await tap3('[data-bpprevsharebtn]'); await s3.waitForTimeout(300);
  const sh = await s3.evaluate(async () => { const a = window.__shared || [], d = a[0]; if (!d || !d.files) return { n: a.length };
    const f0 = d.files[0], buf = new Uint8Array(await f0.arrayBuffer()); let x = ''; for (let i = 0; i < buf.length; i += 8192) x += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
    return { n: a.length, keys: Object.keys(d).join(','), count: d.files.length, name: f0.name, type: f0.type, b64: btoa(x) }; });
  t('★「共有から印刷」で端末の共有（navigator.share）を1回呼び、渡すのは PDF 1つだけ', sh.n === 1 && sh.keys === 'files' && sh.count === 1 && sh.name === '鈑金塗装指示書.pdf' && sh.type === 'application/pdf', { n: sh.n, keys: sh.keys, name: sh.name, type: sh.type });
  t('共有の画面を開けた時は、知らせを出さない', (await noteOf()) === null);
  const pdfB = Buffer.from(sh.b64 || '', 'base64'), ps = pdfB.toString('latin1');
  if (process.env.PDF10) fs.writeFileSync(process.env.PDF10, pdfB);
  const wh = /\/Width (\d+) \/Height (\d+)/.exec(ps) || [], jl = +((/\/DCTDecode \/Length (\d+)/.exec(ps) || [])[1] || 0), ja = ps.indexOf('stream\n', ps.indexOf('/DCTDecode')) + 7, jpg = pdfB.subarray(ja, ja + jl);
  if (process.env.SHOT10) fs.writeFileSync(process.env.SHOT10, jpg);
  const xr = ps.lastIndexOf('xref\n0 6\n'), offs = (ps.slice(xr).match(/\n(\d{10}) 00000 n /g) || []).map(x => +x.slice(1, 11));
  t('★PDF の形：A4 縦・1ページ・絵は 1985×2808（約240dpi）の JPEG', ps.slice(0, 5) === '%PDF-' && (ps.match(/\/Type\s*\/Page[^s]/g) || []).length === 1 && ps.indexOf('/MediaBox [0 0 595.28 841.89]') > 0 && wh[1] === '1985' && wh[2] === '2808' && jl > 50000 && jpg[0] === 0xFF && jpg[1] === 0xD8 && jpg[jl - 2] === 0xFF && jpg[jl - 1] === 0xD9, [ps.slice(0, 8), wh[1], wh[2], jl]);
  t('PDF の目次（xref）が、5つの部品の頭を正しく指している', xr > 0 && offs.length === 5 && offs.every((o, i) => ps.substr(o, String(i + 1).length + 6) === (i + 1) + ' 0 obj') && +(/startxref\n(\d+)/.exec(ps) || [])[1] === xr && /%%EOF\n$/.test(ps), offs);
  {   // 見本（同じ指示書を印刷の見え方で A4 の同じ場所に置いた絵）と、マスごとの濃さを見比べる
    const parts = await s3.evaluate(() => { const sr = document.querySelector('[data-bpprevhost]').shadowRoot; return { css: sr.querySelector('style').textContent, body: [...sr.children].filter(e => e.tagName !== 'STYLE').map(e => e.outerHTML).join('') }; });
    const ctxR = await browser.newContext({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2.5 }); const pgR = await ctxR.newPage();
    await pgR.setContent('<!DOCTYPE html><html><head><meta charset="UTF-8"><style>' + parts.css.split(':host{').join('html,body{') + 'html,body{margin:0 !important;background:#fff !important}.paper{margin:22.7px auto 0 !important;padding:0 !important}</style></head><body>' + parts.body + '</body></html>');
    await pgR.waitForTimeout(300); const ref = await pgR.screenshot();
    const cmp = await pgR.evaluate(async ([a, b]) => {
      const load = u => new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ng; i.src = u; });
      const A = await load(a), B = await load(b), W = 794, H = 1123, GX = 40, GY = 56;
      const ink = im => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(im, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data; const out = new Float64Array(GX * GY), n = new Float64Array(GX * GY);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, k = Math.min(GY - 1, Math.floor(y / H * GY)) * GX + Math.min(GX - 1, Math.floor(x / W * GX)); out[k] += 1 - (d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114) / 255; n[k]++; }
        for (let k = 0; k < out.length; k++) out[k] /= n[k]; return out; };
      const x = ink(A), y = ink(B); let sum = 0, mx = 0, ta = 0, tb = 0;
      for (let k = 0; k < x.length; k++) { const d = Math.abs(x[k] - y[k]); sum += d; ta += x[k]; tb += y[k]; if (d > mx) mx = d; }
      return { mean: sum / x.length, max: mx, inkPdf: ta / x.length, inkRef: tb / x.length };
    }, ['data:image/jpeg;base64,' + jpg.toString('base64'), 'data:image/png;base64,' + ref.toString('base64')]).catch(e => ({ err: String(e) }));
    t('★★PDF の中身が、印刷の見え方と同じ（枠・字・〇・図。マスごとの濃さの差：平均 0.8% まで・いちばん違うマスでも 12% まで）', !cmp.err && cmp.mean < 0.008 && cmp.max < 0.12 && cmp.inkPdf > 0.04 && Math.abs(cmp.inkPdf - cmp.inkRef) < 0.006, cmp);
    await ctxR.close();
  }
  await tap3('[data-bpprevprint]');
  t('★「🖨 印刷する」で、端末の印刷（window.print）を1回呼ぶ', (await s3.evaluate(() => window.__printCalls)) === 1, await s3.evaluate(() => window.__printCalls));
  await s3.waitForTimeout(1900);
  { const nt = await noteOf();
    t('★印刷の画面が開いた合図が無い時（iPhone のホーム画面の Hub など）は、黙ったままにせず「共有から印刷」→「プリント」を知らせる', !!nt && nt.k === 'print' && nt.tx.indexOf('共有から印刷') >= 0 && nt.tx.indexOf('プリント') >= 0, nt); }
  if (process.env.SHOT11) await s3.screenshot({ path: process.env.SHOT11 }).catch(() => {});
  await tap3('[data-bpprevzoombtn]');
  const bigW = await s3.evaluate(() => { const p = document.querySelector('[data-bpprevhost]').shadowRoot.querySelector('[data-bpsheet]'); return Math.round(p.getBoundingClientRect().width); });
  t('「🔍 大きく」で等倍（紙の幅 約733px）になる', Math.abs(bigW - 733) <= 3, bigW);
  await tap3('[data-bpprevzoombtn]');
  // 印刷の時の見え方（紙には指示書だけ・A4 1枚）
  await s3.emulateMedia({ media: 'print' }); await s3.waitForTimeout(300);
  const pr = await s3.evaluate(() => {
    const host = document.getElementById('bp-print-host'); const paper = host.querySelector('[data-bpprevhost]').shadowRoot.querySelector('[data-bpsheet]'); const r = paper.getBoundingClientRect();
    return { root: getComputedStyle(document.getElementById('root')).display, bar: getComputedStyle(host.querySelector('[data-bpprevbar]')).display, pos: getComputedStyle(host).position,
      others: [...document.body.children].filter(e => e !== host && getComputedStyle(e).display !== 'none').map(e => e.tagName + '#' + e.id), w: Math.round(r.width), h: Math.round(r.height) };
  });
  t('★印刷の時は、後ろのアプリと上のボタンを隠して、指示書だけを出す', pr.root === 'none' && pr.bar === 'none' && pr.pos === 'static' && pr.others.length === 0, pr);
  t('★印刷の時は等倍（紙の幅 約733px）・高さは A4 1枚（1078px まで）', Math.abs(pr.w - 733) <= 3 && pr.h > 900 && pr.h <= 1078, [pr.w, pr.h]);
  let pages = -1; try { const pdf = await s3.pdf({ preferCSSPageSize: true, printBackground: true }); if (process.env.PDF8) fs.writeFileSync(process.env.PDF8, pdf); pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length; } catch (e) { pages = -2; console.log('   （PDF を作れませんでした：' + String(e).slice(0, 120) + '）'); }
  t('★スマホの画面から PDF にすると、ちょうど1ページ', pages === 1, pages);
  await s3.emulateMedia({ media: null }); await s3.waitForTimeout(200);
  await tap3('[data-bpprevclose]'); await s3.waitForTimeout(300);
  t('★「✕ とじる」で見本が消え、予約カードは開いたまま・打った中身も残っている', !(await has3('#bp-print-host')) && (await has3('[data-bpsec]')) && (await val3('[data-bpfld="km"]')) === '45000');
  // ⑩-3 印刷の画面が開いた時／共有が使えない端末／共有に失敗した時／人がやめた時
  const openPv = async () => { await tap3('[data-bpprint]'); await s3.waitForTimeout(400); await pvReady(); };
  await s3.evaluate(() => { window.print = () => { window.__printCalls++; window.dispatchEvent(new Event('beforeprint')); }; });
  await openPv(); await tap3('[data-bpprevprint]'); await s3.waitForTimeout(1900);
  t('★印刷の画面が開いた（合図 beforeprint が来た）時は、知らせを出さない', (await noteOf()) === null && (await s3.evaluate(() => window.__printCalls)) === 2, await noteOf());
  await tap3('[data-bpprevclose]'); await s3.waitForTimeout(300);
  await s3.evaluate(() => { window.print = () => { window.__printCalls++; }; window.__canShare = false; });
  await openPv();
  const sv = await s3.evaluate(() => { const e = document.querySelector('[data-bpprevshare]'), a = document.querySelector('[data-bpprevpdf]'); return { st: e && e.getAttribute('data-bpprevshare'), dl: a && a.getAttribute('download'), href: a ? a.getAttribute('href') : '', tx: a ? a.innerText.trim() : '', btn: !!document.querySelector('[data-bpprevsharebtn]') }; });
  t('★共有が使えない端末では「📄 PDF を保存」に替わる（PDF をそのまま開く・保存する入口）', sv.st === 'save' && sv.dl === '鈑金塗装指示書.pdf' && /^blob:/.test(sv.href || '') && sv.tx.indexOf('PDF を保存') >= 0 && !sv.btn, sv);
  await tap3('[data-bpprevprint]'); await s3.waitForTimeout(1900);
  { const nt = await noteOf(); t('　その時の知らせは「PDF を保存」を案内する', !!nt && nt.k === 'print' && nt.tx.indexOf('PDF を保存') >= 0 && nt.tx.indexOf('共有から印刷') < 0, nt); }
  await tap3('[data-bpprevclose]'); await s3.waitForTimeout(300);
  await s3.evaluate(() => { window.__canShare = true; window.__shareFail = true; window.__shared = []; });
  await openPv(); await tap3('[data-bpprevsharebtn]'); await s3.waitForTimeout(500);
  { const nt = await noteOf(); const op = await s3.evaluate(() => { const a = document.querySelector('[data-bpprevpdfopen]'); return a ? a.getAttribute('href') : ''; });
    t('★共有の画面を開けなかった時は知らせて、「📄 PDF を開く」を出す', !!nt && nt.k === 'share' && /^blob:/.test(op || ''), [nt, op]); }
  await tap3('[data-bpprevclose]'); await s3.waitForTimeout(300);
  await s3.evaluate(() => { window.__shareFail = 'abort'; window.__shared = []; });
  await openPv(); await tap3('[data-bpprevsharebtn]'); await s3.waitForTimeout(500);
  t('共有の画面で人がやめた時は、何も言わない', (await noteOf()) === null && (await s3.evaluate(() => window.__shared.length)) === 1);
  await tap3('[data-bpprevclose]'); await s3.waitForTimeout(300);
  await s3.evaluate(() => { window.__shareFail = false; });
  t('見本を何度開いて閉じても、作業場が残らない・カードの打った中身はそのまま', (await s3.evaluate(() => document.querySelectorAll('[data-bppdfbox]').length)) === 0 && !(await has3('#bp-print-host')) && (await val3('[data-bpfld="km"]')) === '45000');
  // 保存
  const others0 = await s3.evaluate(([s, dk]) => { const d = (window.__fakeFb.get(s + 'honten-sched') || {})[dk] || {}; const o = {}; for (const k in d) if (d[k] && String(d[k].name || '').indexOf('鈑金') < 0) o[k] = d[k]; return JSON.stringify(o); }, [STOR, DK]);
  await s3.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => /予約確定|保存/.test(e.innerText) && e.offsetParent !== null); if (b) b.click(); });
  await s3.waitForTimeout(3500);
  const row3 = await s3.evaluate(([s, dk]) => { const d = (window.__fakeFb.get(s + 'honten-sched') || {})[dk] || {}; for (const k in d) if (d[k] && String(d[k].name || '').indexOf('鈑金') >= 0) return d[k]; return null; }, [STOR, DK]);
  const b3 = (row3 && row3.bp) || {};
  t('★★スマホで保存すると、予約に bp が入る（PC と同じ形）', b3.anken === 'taibutsu' && b3.choka === '有' && b3.chokaMan === '50' && b3.souhou === true && b3.kashitsu === '1対9' && b3.kashitsuKaku === '未確定' &&
    b3.hoken === '損保ジャパン' && b3.hokenCen === 'みほん第一センター' && b3.vin === 'MK53S-123456' && b3.km === '45000' && b3.nenshiki === 'R3' && b3.colorNo === 'ZVR' && JSON.stringify(b3.pnl) === JSON.stringify(['bn', 'rf']), b3);
  t('空の項目は持たない（入れていない項目が bp に無い）', !('tow' in b3) && !('addr' in b3) && !('kantei' in b3) && !('rentToku' in b3), Object.keys(b3));
  t('予約のほかの項目（お名前・内容・代車）は変わっていない（内容の頭の【◯/◯ 納車】は、スマホが前から付けるもの）', !!row3 && row3.name === BP_ROW.name && String(row3.content).endsWith(BP_ROW.content) && row3.loaner === BP_ROW.loaner && row3.work === 'B', row3 && [row3.name, row3.loaner, row3.work, row3.content]);
  const others1 = await s3.evaluate(([s, dk]) => { const d = (window.__fakeFb.get(s + 'honten-sched') || {})[dk] || {}; const o = {}; for (const k in d) if (d[k] && String(d[k].name || '').indexOf('鈑金') < 0) o[k] = d[k]; return JSON.stringify(o); }, [STOR, DK]);
  t('★ほかの予約は1文字も変わっていない', others0 === others1 && others0.length > 20);
  t('JSエラーなし（スマホ・鈑金の詳細）', errs3.length === 0, errs3.slice(0, 3));
  await ctx3.close();
  }

  await browser.close(); server.close();
  console.log(NL + (fail === 0 ? '✅ PASS' : '❌ FAIL') + '  成功 ' + pass + ' / 失敗 ' + fail);
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error('検査が止まりました:', e); process.exit(1); });

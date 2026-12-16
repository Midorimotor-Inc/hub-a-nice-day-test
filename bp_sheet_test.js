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
//   実行: node bp_sheet_test.js   撮る: SHOT=<カード.png> SHOT2=<指示書.png> SHOT3=<保険会社の欄.png> node bp_sheet_test.js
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
  t('★保険会社の編集の窓は、カードの白い箱の外に置く', /onSaveList=\{[^\n]+\}\/>\s*\n[^\n]*鈑金の保険会社のボタンの編集[^\n]*\n\s*<BpInsEditModal /.test(src));
  const CFX = "  ...(c.vin ? { v: String(c.vin) } : {}),";
  t('★索引の行（cfxRow）に車台番号：4か所とも同じ字', [src, srcCu, srcSp, srcIx].every(x => x.split(CFX).length === 2));
  const cfxOf = x => { const a = x.indexOf('const cfxRow = (c, fileName) => ({'); return x.slice(a, x.indexOf('});', a)).split(/\r?\n/).map(l => l.replace(/\s*\/\/.*$/, '').trim()).filter(Boolean).join(NL); };   // 注釈の字は見ない
  t('★cfxRow の中身は4か所で同じ（注釈は除く）', new Set([src, srcCu, srcSp, srcIx].map(cfxOf)).size === 1);
  const keychk = fs.readFileSync(path.join(DIR, 'fb_snap_keycheck.js'), 'utf8');
  t('★時点保存のキーの表に bpins（PC・スマホ・確かめの道具）', [src, srcSp, keychk].every(x => { const a = x.indexOf('const SNAP_KEYS_COMMON = ['); return x.slice(a, x.indexOf('];', a)).indexOf("'bpins'") >= 0; }));
  t('★時点保存のキーの表に bpcen（センター名のボタン）も', [src, srcSp, keychk].every(x => { const a = x.indexOf('const SNAP_KEYS_COMMON = ['); return x.slice(a, x.indexOf('];', a)).indexOf("'bpcen'") >= 0; }) && src.indexOf("bpcen:'鈑金のセンター名のボタン'") >= 0);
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
  t('案件を選ぶ前は、保険会社の欄を出さない', !(await page.evaluate(() => !!document.querySelector('.booking-modal-inner [data-bpinsrowlist]'))));
  await click('.booking-modal-inner [data-bpchip="anken:sharyo"]');
  t('★車両保険を選ぶと、車両保険（万円）・免責・保険会社が出る', await page.evaluate(() => !!document.querySelector('[data-bpfld="sharyoMan"]') && !!document.querySelector('[data-bpfld="menseki"]') && !!document.querySelector('[data-bpinsrowlist]')));
  await page.locator('.booking-modal-inner [data-bpfld="sharyoMan"]').click(); await page.keyboard.type('１００'); await page.waitForTimeout(200);
  await page.locator('.booking-modal-inner [data-bpfld="menseki"]').click(); await page.keyboard.type('5万'); await page.waitForTimeout(200);
  t('★全角で打っても半角の数字になる・数字でない字は入らない', (await q('[data-bpfld="sharyoMan"]')) === '100' && (await q('[data-bpfld="menseki"]')) === '5', [await q('[data-bpfld="sharyoMan"]'), await q('[data-bpfld="menseki"]')]);
  const insBtns = () => page.evaluate(() => [...document.querySelectorAll('.booking-modal-inner [data-bpins]')].map(e => e.getAttribute('data-bpins')));
  const ins0 = await insBtns();
  t('★保険会社がクイックボタンで並ぶ', ins0.length >= 3, ins0);
  await click('.booking-modal-inner [data-bpinsedit]');
  t('★「⚙ 編集」で編集の窓が開く', await page.evaluate(() => !!document.querySelector('[data-bpinsmodal]')));
  await page.locator('[data-bpinsnew]').click(); await page.keyboard.type('みほん損害保険'); await click('[data-bpinsadd]');
  t('足した名前が窓の一覧に出る', await page.evaluate(() => !!document.querySelector('[data-bpinsrow="みほん損害保険"]')));
  await page.mouse.click(1400, 60); await page.waitForTimeout(400);   // 窓の外の暗い所
  t('★★窓の暗い所を押しても、後ろの予約カード（保存済み）は閉じない・窓も残る', (await cardOpen()) && await page.evaluate(() => !!document.querySelector('[data-bpinsmodal]')));
  t('★「保存する」を押すまでは1文字も書かない', (await page.evaluate(s => window.__fakeFb.get(s + 'bpins'), STOR)) == null);
  await click('[data-bpinscancel]');
  t('★「やめる」なら足されない', !(await insBtns()).includes('みほん損害保険') && (await page.evaluate(s => window.__fakeFb.get(s + 'bpins'), STOR)) == null);
  await click('.booking-modal-inner [data-bpinsedit]');
  await page.locator('[data-bpinsnew]').click(); await page.keyboard.type('みほん損害保険'); await click('[data-bpinsadd]');
  await page.evaluate(n => { const b = document.querySelector('[data-bpinsdel="' + n + '"]'); if (b) b.click(); }, ins0[1]); await page.waitForTimeout(200);
  await click('[data-bpinssave]'); await page.waitForTimeout(1200);
  const ins1 = await insBtns(); const insSrv = await page.evaluate(s => window.__fakeFb.get(s + 'bpins'), STOR);
  t('★★保存すると、足した保険会社がボタンに出る・消した分は出ない', ins1.includes('みほん損害保険') && !ins1.includes(ins0[1]) && ins1.length === ins0.length, ins1);
  t('★全員ぶんの並び（bpins）に書かれている', Array.isArray(insSrv) && insSrv.join('|') === ins1.join('|'), insSrv);
  t('★編集の窓を使っても、予約カードは開いたまま・選んだパネルも残っている', (await cardOpen()) && (await sel()).join() === SEL.join());
  await click('.booking-modal-inner [data-bpins="みほん損害保険"]');
  t('★ボタンを押すと保険会社に入る', (await q('[data-bpfld="hoken"]')) === 'みほん損害保険' && (await q('[data-bpins="みほん損害保険"]', 'data-bpon')) === '1');
  await click('.booking-modal-inner [data-bpchip="souhou"]');
  // センター名（クイックボタン＋編集）・担当者・連絡先／鑑定会社・アジャスター・連絡先
  const cenBtns = () => page.evaluate(() => [...document.querySelectorAll('.booking-modal-inner [data-bpcen]')].map(e => e.getAttribute('data-bpcen')));
  t('★センター名の欄と「⚙ 編集」がある（最初はボタン無し＝名前を当て推量で入れていない）', (await cenBtns()).length === 0 && await page.evaluate(() => !!document.querySelector('.booking-modal-inner [data-bpcenedit]') && !!document.querySelector('.booking-modal-inner [data-bpfld="hokenCen"]')));
  await click('.booking-modal-inner [data-bpcenedit]');
  t('★センター名の「⚙ 編集」で、センター名の編集の窓が開く', (await q('[data-bpinsmodal]', 'data-bpinsmodal')) === 'センター名' && /センター名のボタンを編集/.test(await page.evaluate(() => document.querySelector('[data-bpinsmodal]').innerText)));
  for (const n of ['みほん第一センター', 'みほん損害サービス']) { await page.locator('[data-bpinsnew]').click(); await page.keyboard.type(n); await click('[data-bpinsadd]'); }
  t('★保存するまでは書かない（センター名）', (await page.evaluate(s => window.__fakeFb.get(s + 'bpcen'), STOR)) == null && (await cenBtns()).length === 0);
  await click('[data-bpinssave]'); await page.waitForTimeout(1200);
  const cenSrv = await page.evaluate(s => window.__fakeFb.get(s + 'bpcen'), STOR);
  t('★★保存すると、足したセンター名がボタンに出る・全員ぶんの並び（bpcen）に書かれる', (await cenBtns()).join('|') === 'みほん第一センター|みほん損害サービス' && Array.isArray(cenSrv) && cenSrv.join('|') === 'みほん第一センター|みほん損害サービス', [await cenBtns(), cenSrv]);
  t('★センター名を足しても、保険会社のボタンは変わらない', (await insBtns()).join('|') === ins1.join('|') && JSON.stringify(await page.evaluate(s => window.__fakeFb.get(s + 'bpins'), STOR)) === JSON.stringify(insSrv));
  await click('.booking-modal-inner [data-bpcen="みほん第一センター"]');
  t('★ボタンを押すとセンター名に入る（保険会社とは別の項目）', (await q('[data-bpfld="hokenCen"]')) === 'みほん第一センター' && (await q('[data-bpfld="hoken"]')) === 'みほん損害保険');
  const typeIn = async (k, v) => { await page.locator('.booking-modal-inner [data-bpfld="' + k + '"]').click(); await page.keyboard.type(v); await page.waitForTimeout(120); };
  await typeIn('hokenTan', '保険 花子'); await typeIn('hokenTel', '０７８－０００－１１１１'); await typeIn('kantei', 'みほん鑑定事務所'); await typeIn('adj', '鑑定 次郎'); await typeIn('kanteiTel', '078-000-2222');
  await page.locator('.booking-modal-inner [data-bpfld="adj"]').click(); await page.waitForTimeout(200);
  t('★保険会社の担当者・連絡先／鑑定会社・アジャスター・連絡先を入れられる（連絡先は半角にそろう）', (await q('[data-bpfld="hokenTan"]')) === '保険 花子' && (await q('[data-bpfld="hokenTel"]')) === '078-000-1111' && (await q('[data-bpfld="kantei"]')) === 'みほん鑑定事務所' && (await q('[data-bpfld="adj"]')) === '鑑定 次郎' && (await q('[data-bpfld="kanteiTel"]')) === '078-000-2222',
    [await q('[data-bpfld="hokenTel"]'), await q('[data-bpfld="kanteiTel"]')]);
  if (process.env.SHOT3) { await page.locator('.booking-modal-inner [data-bpcenrowlist]').scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await page.screenshot({ path: process.env.SHOT3 }).catch(() => {}); }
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
      line: !!d.querySelector('.zuin svg [data-bpcarline]'), mask: d.querySelectorAll('.zuin svg [data-bpmask]').length, front: tx(d.querySelector('.zuin svg [data-bpfront]') || {}),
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
  t('★〇が付くのは選んだ所だけ', R.on.slice().sort().join('|') === ['車両保険', '双方過失案件', '工場代車', '自社', '無し', '有', '有'].sort().join('|'), R.on);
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
  t('★★紙の字はどこもゴシック体（見出しも・項目も・中身も同じ字体・明朝でない）', fit.same && !/Mincho|明朝/.test(fit.ff) && /Segoe UI/.test(fit.ff), fit.ff);
  if (process.env.SHOT2) { await pp.emulateMedia({ media: 'screen' }); await pp.setViewportSize({ width: 820, height: 1160 }); await pp.screenshot({ path: process.env.SHOT2, fullPage: true }).catch(() => {}); }
  await pp.close();

  head('⑦ 保存');
  const before = await schedSrv();
  await page.evaluate(() => { const b = [...document.querySelectorAll('.booking-modal-inner button')].find(e => /予約確定/.test(e.innerText) && e.offsetParent !== null); if (b) b.click(); });
  await page.waitForTimeout(3500);
  const after = await schedSrv(); const row = after['10:00'] || {}; const bp = row.bp || {};
  t('★★予約に bp が入る（案件・金額・保険会社・押したパネル・車台番号・完成予定日）', bp.anken === 'sharyo' && bp.sharyoMan === '100' && bp.menseki === '5' && bp.hoken === 'みほん損害保険' && bp.souhou === true
    && bp.tow === '自社' && bp.norikae === '無し' && bp.coat === '有' && bp.sekou === '有' && bp.kansei === kdk && bp.vin === 'MK53S-123456' && bp.addr === '兵庫県みほん市1-2-3'
    && JSON.stringify(bp.pnl) === JSON.stringify(SEL) && !('dmg' in bp), bp);
  t('★★センター名・担当者・連絡先・鑑定会社・アジャスターも bp に入る', bp.hokenCen === 'みほん第一センター' && bp.hokenTan === '保険 花子' && bp.hokenTel === '078-000-1111' && bp.kantei === 'みほん鑑定事務所' && bp.adj === '鑑定 次郎' && bp.kanteiTel === '078-000-2222', bp);
  t('★空の項目は持っていない', !Object.keys(bp).some(k => bp[k] === '' || bp[k] == null || bp[k] === false), bp);
  t('★お名前・内容・ナンバー・代車などは変わっていない', ['name', 'carType', 'no', 'noChi', 'phone', 'work', 'loaner'].every(k => JSON.stringify(row[k]) === JSON.stringify(BP_ROW[k])) && String(row.content || '').indexOf(BP_ROW.content) >= 0, row);   // 内容の頭の「【◯/◯ 納車】」は前からの決まり
  t('★ほかの予約は1文字も変わらない・bp も付かない', JSON.stringify(after['09:00']) === JSON.stringify(before['09:00']) && JSON.stringify(after['13:00']) === JSON.stringify(before['13:00']) && !('bp' in after['09:00']) && !('bp' in after['13:00']), [after['09:00'], after['13:00']]);
  t('開き直すと、入れた中身がそのまま出る', (await openRow('ハスラー')) && (await sel()).join() === SEL.join() && (await q('[data-bpfld="hoken"]')) === 'みほん損害保険' && (await q('[data-bpchip="anken:sharyo"]', 'data-bpon')) === '1' && (await q('[data-bpfld="vin"]')) === 'MK53S-123456');
  t('開き直しても、センター名・鑑定会社が出る・センター名のボタンが選ばれている', (await q('[data-bpfld="hokenCen"]')) === 'みほん第一センター' && (await q('[data-bpcen="みほん第一センター"]', 'data-bpon')) === '1' && (await q('[data-bpfld="kantei"]')) === 'みほん鑑定事務所');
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
  const BP0 = { anken: 'taibutsu', choka: '有', hoken: 'みほん損害保険', hokenCen: 'みほん第一センター', kantei: 'みほん鑑定事務所', adj: '鑑定 次郎', kanteiTel: '078-000-2222', tow: '他社', vin: 'MK53S-123456', pnl: ['bn', 'fdL', 'rgx'] };   // 知らない id が混ざっていても、スマホは触らない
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

  await browser.close(); server.close();
  console.log(NL + (fail === 0 ? '✅ PASS' : '❌ FAIL') + '  成功 ' + pass + ' / 失敗 ' + fail);
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error('検査が止まりました:', e); process.exit(1); });

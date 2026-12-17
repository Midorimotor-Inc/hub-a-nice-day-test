// 写真から読む（スマホ・試し）：コーションプレート → 車台番号・カラー番号／ナンバープレート → ナンバー（v3.166.0・2026-12-16）
//   ユーザー指示：「A案（端末の中だけで読む）で一度試したい。カメラと写真の両方で」「ナンバープレートも同じように」
//   ここで見ること：⓪ ファイルの中身 ① コーションプレートの読み分け ② ナンバープレートの読み分け
//     ③ 鈑金のカードから読む（候補 → 人が確かめて「カードに入れる」→ 保存）④ ナンバー欄の 📷（車検・整備）⑤ 本物の読み取り（配信元に実接続）
//   v3.167.0：走行距離（メーターの写真）＝②-2 読み分け・④-2 鈑金のカードから読む・⑤ 本物の読み取り
//   v3.168.0：写真を選んだ後に、読む所を枠で選ぶ（④-3）。ナンバーは枠の中を上下2段に分けて読む
//   v3.171.0：カメラ・写真のボタンは出さない（PR_PHOTO_ON=false）。開いたら貼り付けから・貼った字の札から選ぶ（④-4）。
//     ★写真で読む流れ（③〜④-3・⑤）は、PR_PHOTO_ON=true に差し替えた画面で通す（部品は消していないので、こわれていないかを見る）。
//   実行: node photo_read_test.js　　本物の読み取りを飛ばす: NO_REAL=1　　撮る: SHOT=<保存先.png>（-1 -2 -3 と絵2枚）　　対象の差し替え: HTML_SP=<スマホのファイル>
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }

const DIR = __dirname, PORT = 8608, STOR = 'hub-v8-dev-';
const HTML = path.join(DIR, 'index_dev.html');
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
let PHOTO_ON = false;   // true＝写真で読む入口を出した形（配る時に PR_PHOTO_ON=true へ差し替える）。false＝出しているままの画面
const mkServer = () => new Promise(res => {
  const server = http.createServer((req, rs) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    const f = p === 'index_dev.html' ? HTML : p === 'mobile.html' ? HTML_SP : null;
    if (f) {
      let body = fs.readFileSync(f, 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;');
      if (PHOTO_ON && p === 'mobile.html') body = body.replace('const PR_PHOTO_ON=false;', 'const PR_PHOTO_ON=true;');
      rs.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); rs.end(body); return;
    }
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
  const srcSp = fs.readFileSync(HTML_SP, 'utf8'), srcPc = fs.readFileSync(path.join(DIR, 'index_dev.html'), 'utf8');
  head('⓪ ファイルの中身');
  const r0 = srcSp.indexOf('// ╔══ 写真から読む（スマホ・試し）'), r1 = srcSp.indexOf('// ╚══ 写真から読む（スマホ・試し）：ここまで');
  const MOD = r0 >= 0 && r1 > r0 ? srcSp.slice(r0, r1) : '';
  t('部品のかたまりがある（スマホだけ）', MOD.length > 8000 && srcPc.indexOf('PhotoReadSheet') < 0, MOD.length);
  t('★カメラ用（capture）と写真用の2つの入口がある', /data-prcam="1" type="file" accept="image\/\*" capture="environment"/.test(MOD) && /data-prfile="1" type="file" accept="image\/\*" onChange/.test(MOD));
  t('★写真を外へ送らない（fetch・XMLHttpRequest・sendBeacon を使っていない）', !/fetch\(|XMLHttpRequest|sendBeacon/.test(MOD));
  t('★読んだ値を勝手に保存しない（部品の中に保存の呼び出しが無い）', !/fbTxn|fbSet|sSet\(|writeShared|saveCore/.test(MOD));
  t('★後読み（古い Safari が止まる書き方）を使っていない', MOD.indexOf('(?<') < 0);
  t('走行距離（メーターの写真）の読み分けと入口がある', MOD.indexOf('const odoParse=') > 0 && /odo:\{title:'走行距離を読み取る',lang:'eng'/.test(MOD) && srcSp.indexOf('data-bpread="odo"') > 0);
  t('★写真を選んだ後に、読む所を枠で選ぶ画面がある（枠の中を読む／全体を読む）', /data-prcropgo="1" onClick=\{\(\)=>runRead\(true\)\}/.test(MOD) && /data-prcropall="1" onClick=\{\(\)=>runRead\(false\)\}/.test(MOD) && MOD.indexOf("setStep('crop')") > 0);
  t('★枠で切ったナンバーは、上の段・下の段を1行ずつ読む（_psm 7）', /top\._psm='7'; bot\._psm='7'; cvs=\[top,bot,g,prInvert\(g\)\]/.test(MOD) && /tessedit_pageseg_mode:pm/.test(MOD));
  t('★コピーした字を貼り付けて選ぶ画面がある（写真も読み取りの道具も使わない）', /data-prpastebox="1"/.test(MOD) && /data-prpastego="1"/.test(MOD) && /data-prlines="1"/.test(MOD) && (() => { const a = MOD.indexOf('const readPaste=(txt)=>{'), b = MOD.indexOf('const pasteClip=async()=>{'); const m = MOD.slice(a, b); return a > 0 && b > a && m.indexOf('putRes([t],true)') > 0 && !/prOcr|ocrPrep|ocrLoad/.test(m); })());
  t('★カメラ・写真のボタンを出さない設定で出している（PR_PHOTO_ON=false が1か所・はじめは貼り付けの画面・入口の部品も出さない）',
    MOD.split('const PR_PHOTO_ON=false;').length === 2 && MOD.indexOf('const PR_PHOTO_ON=true;') < 0 && MOD.indexOf("useState(PR_PHOTO_ON?'pick':'paste')") > 0
    && /\{PR_PHOTO_ON&&<input ref=\{camRef\} data-prcam="1"/.test(MOD) && /\{PR_PHOTO_ON&&<input ref=\{fileRef\} data-prfile="1"/.test(MOD));
  t('★カードの3つの入口は、押した時にコピーしてある字を読みに行く（prClipKick）・読むのは押した時だけ（くり返し読む作りが無い）',
    srcSp.split('prClipKick(); setPhotoRead(').length === 4 && MOD.split('navigator.clipboard.readText()').length === 3 && !/setInterval/.test(MOD));
  t('貼り付ける欄の字は16px以上（iPhone が勝手に拡大しない）', (() => { const i = MOD.indexOf('data-prpastebox="1"'); return i > 0 && MOD.slice(i, i + 700).indexOf('fontSize:16,') > 0; })());
  t('読み取りの画面は body のすぐ下に出す（カードの動きに巻き込まれない）', /ReactDOM\.createPortal\(\s*<div data-photoread=/.test(MOD) && /, document\.body\);/.test(MOD));

  const server = await mkServer();
  const browser = await chromium.launch({ headless: true });
  const mkCtx = async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await ctx.addInitScript(signedInInit, [ME, STOR]);
    await ctx.addInitScript(() => { window.__hubTestHooks = true; });
    await routes(ctx, seed);
    return ctx;
  };
  const ctx = await mkCtx();
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('dialog', async d => { await d.accept().catch(() => {}); });
  PHOTO_ON = true;   // ①〜④-3 は、写真で読む入口を出した形で通す
  await pg.goto('http://localhost:' + PORT + '/mobile.html', { waitUntil: 'domcontentloaded' });
  await seeText(pg, '検査　太郎', 25000); await clickText(pg, '検査　太郎');
  await seeText(pg, 'カレンダー', 25000);
  await pg.evaluate(() => { const d = [...document.querySelectorAll('div')].filter(e => e.innerText.trim() === 'スケジュール' && e.offsetParent !== null); if (d.length) (d[d.length - 1].parentElement || d[0]).click(); });
  await pg.waitForTimeout(1800);

  head('① コーションプレートの読み分け（部品だけ）');
  const cp = (...texts) => pg.evaluate(ts => cpParse(ts), texts);
  let r = await cp('SUZUKI MOTOR CORPORATION' + NL + 'MODEL DAA-MK53S' + NL + 'CHASSIS NO. MK53S-123456' + NL + 'COLOR ZVR TRIM 5PK');
  t('スズキの形：車台番号 MK53S-123456・カラー ZVR', r.vin[0] === 'MK53S-123456' && r.color[0] === 'ZVR' && r.vinSure && r.colSure, r);
  r = await cp('TOYOTA MOTOR CORPORATION' + NL + 'MODEL DAA-ZVW30-AHXEB' + NL + 'FRAME NO. ZVW30-1234567' + NL + 'C/TR 070/FB13' + NL + 'TRANS/AXLE P410');
  t('トヨタの形：「C/TR 070/FB13」は 070・車台番号 ZVW30-1234567', r.vin[0] === 'ZVW30-1234567' && r.color[0] === '070', r);
  r = await cp('FRAME NO. JF3-I2O456S' + NL + 'COLOR' + NL + 'NH731P');
  t('数字の所のまぎらわしい字を直す（I→1・O→0・S→5）／カラーが次の行でも拾う', r.vin[0] === 'JF3-1204565' && r.color[0] === 'NH731P', r);
  r = await cp('MODEL DBA-MK53S' + NL + 'TYPE ABCDE-FGHIJK');
  t('★型式（DBA-MK53S）や字だけの並びを、車台番号にしない', r.vin.length === 0 && !r.vinSure, r);
  r = await cp('WVWZZZ1KZAW123456');
  t('輸入車の17桁も候補に出す', r.vin[0] === 'WVWZZZ1KZAW123456', r);
  r = await cp('XQ MK53S-123456 QQ', 'CHASSIS NO MK53S-123456' + NL + 'COLOR ZVR', 'MK538-123456');
  t('★何回か読んだ時は、項目名のある行・多く出た方を上に', r.vin[0] === 'MK53S-123456' && r.vin.indexOf('MK538-123456') > 0, r.vin);
  r = await cp('ABC DEF 12');
  t('★項目名が読めない時、カラーは当て推量で入れない（候補なし・下の字から選ぶ）', r.color.length === 0 && !r.colSure && r.tokens.indexOf('ABC') >= 0, r);
  r = await cp('CHASSISNOMK53S-123456' + NL + 'COLORZVRTRIM5PK');
  t('★項目名と値がつながって読めた時も拾う（CHASSISNOMK53S-… → MK53S-…／COLORZVRTRIM… → ZVR）', r.vin[0] === 'MK53S-123456' && r.color[0] === 'ZVR', r);
  r = await cp('');
  t('何も読めなかった時は、候補も字も空', r.vin.length === 0 && r.color.length === 0 && r.tokens.length === 0, r);

  head('② ナンバープレートの読み分け（部品だけ）');
  const np = (...texts) => pg.evaluate(ts => npParse(ts), texts);
  r = await np('神戸 580' + NL + 'あ 12-34');
  t('「神戸 580／あ 12-34」→ 神戸 580 あ 1234', r.cands[0] === '神戸 580 あ 1234' && r.best.no === '1234', r);
  r = await np('神 戸 ５８０' + NL + 'あ １２ー３４');
  t('字の間があいていても・全角でも・長音の「ー」でも同じ', r.cands[0] === '神戸 580 あ 1234', r);
  r = await np('なにわ 300' + NL + 'さ ・1 23');
  t('3桁の番号（・1 23）とひらがなの地名', r.cands[0] === 'なにわ 300 さ 123', r);
  r = await np('姫路 480' + NL + 'わ ・・・7');
  t('1桁の番号（・・・7）', r.cands[0] === '姫路 480 わ 7', r);
  r = await np('尾張小牧 33A' + NL + 'ね 56-78');
  t('長い地名（尾張小牧）・英字の入った分類番号（33A）', r.cands[0] === '尾張小牧 33A ね 5678', r);
  r = await np('神戸 580' + NL + 'ぁ 12-34');
  t('★かなが小さい字（ぁ）で読めた時は、大きい字（あ）に直す', r.cands[0] === '神戸 580 あ 1234', r);
  r = await np('580' + NL + '12-34');
  t('★地名・かなが読めない時は、読めた所だけ（当て推量で埋めない）', r.cands[0] === '580 1234' && r.best.noChi === '' && r.best.noKana === '', r);
  r = await np('神戸 580' + NL + 'あ 12-34', '神戸 530' + NL + 'あ 12-34', '神戸 580' + NL + '12-34');
  t('★何回か読んだ時は、項目ごとに多く出た方を合わせる（580）・ほかも候補に残す', r.cands[0] === '神戸 580 あ 1234' && r.cands.indexOf('神戸 530 あ 1234') > 0, r.cands);
  const ok2 = await pg.evaluate(() => { const p = platePick('神戸 580 あ 1234'); return p.noChi === '神戸' && p.noBun === '580' && p.noKana === 'あ' && p.no === '1234'; });
  t('候補の字は、予約カードのナンバー欄と同じ読み方（platePick）でそのまま4つに分かれる', ok2);

  r = await np('神戸 580' + NL + 'あ1234');
  t('★「‐」が無く、かなに番号がくっついていても読める（あ1234）', r.cands[0] === '神戸 580 あ 1234' && r.best.noKana === 'あ', r);
  r = await np('神戸580 あ 12 34');
  t('★「‐」が無く、番号が2つに分かれていても読める（あ 12 34）・1行でも同じ', r.cands[0] === '神戸 580 あ 1234', r);
  r = await np('神戸' + NL + '580' + NL + 'あ' + NL + '12-34');
  t('1つずつ行が分かれていても同じ', r.cands[0] === '神戸 580 あ 1234', r);

  head('②-2 走行距離の読み分け（部品だけ）');
  const od = (...texts) => pg.evaluate(ts => odoParse(ts), texts);
  r = await od('ODO 45678 km');
  t('「ODO 45678 km」→ 45678（たしか）', r.km[0] === '45678' && r.sure, r);
  r = await od('12:34' + NL + 'TRIP A 123.4 km' + NL + '045678');
  t('★時計（12:34）・TRIP（123.4）は外す／頭の 0 は取る（045678 → 45678）／項目名も km も無い時は「たしか」としない', r.km.length === 1 && r.km[0] === '45678' && !r.sure, r);
  r = await od('60 km/h' + NL + '123,456 km' + NL + '18.5 km/L');
  t('★速度（km/h）・燃費（km/L）は外す／桁区切りつき（123,456）は 123456', r.km.length === 1 && r.km[0] === '123456', r);
  r = await od('RANGE 320 km' + NL + 'TRIP B 1234' + NL + '45678');
  t('★航続距離（RANGE）・TRIP の行の数字は候補にしない', r.km.length === 1 && r.km[0] === '45678' && !r.sure, r);
  r = await od('4 5 6 7 8');
  t('1桁ずつ離れて読めた時は、つなげる', r.km[0] === '45678', r);
  r = await od('45673', '45678 km', '45678');
  t('★何回か読んだ時は、km のそば・多く出た方を上に（ほかも候補に残す）', r.km[0] === '45678' && r.km.indexOf('45673') > 0, r.km);
  r = await od('25℃' + NL + '88' + NL + 'P R N D');
  t('★1〜2桁だけの数字（気温・速度など）は候補にしない', r.km.length === 0 && !r.sure, r);
  r = await od('ODO 7 km');
  t('新車の1桁（ODO 7 km）は、項目名があるので拾う', r.km[0] === '7', r);
  t('数字だけにそろえる（全角・桁区切り・頭の 0・7桁まで）', await pg.evaluate(() => odoDigits('０４５，６７８km') === '45678' && odoDigits('123456789') === '1234567' && odoDigits('0') === '0' && odoDigits('abc') === ''));

  head('③ 鈑金の予約カード：コーションプレートから読み取る（読み取りはにせ物）');
  const q = sel => pg.locator(sel);
  const has = sel => pg.evaluate(x => !!document.querySelector(x), sel);
  const val = sel => pg.evaluate(x => { const e = document.querySelector(x); return e ? e.value : null; }, sel);
  const tap = async sel => { await q(sel).first().scrollIntoViewIfNeeded().catch(() => {}); await q(sel).first().tap({ timeout: 6000 }).catch(async () => { await q(sel).first().click({ timeout: 3000 }).catch(() => {}); }); await pg.waitForTimeout(250); };
  // 写真を入れる → 枠の画面が出る → how＝'all'（写真の全体を読む）／'crop'（いまの枠の中を読む）／'stay'（枠の画面で止まる）
  const feed = async (sel, f, how) => { await q(sel).setInputFiles(f); await pg.waitForSelector('[data-prstep="crop"]', { timeout: 10000 }).catch(() => {}); if (how === 'stay') return; await tap(how === 'crop' ? '[data-prcropgo]' : '[data-prcropall]'); };
  const cropV = pp => pp.evaluate(() => { const e = document.querySelector('[data-prcroprect]'); return e ? e.getAttribute('data-prcropv').split(',').map(Number) : null; });
  const dragBy = async (pp, sel, dx, dy) => { const b = await pp.locator(sel).first().boundingBox(); if (!b) return false; const cx = b.x + b.width / 2, cy = b.y + b.height / 2; await pp.mouse.move(cx, cy); await pp.mouse.down(); await pp.mouse.move(cx + dx / 2, cy + dy / 2, { steps: 4 }); await pp.mouse.move(cx + dx, cy + dy, { steps: 4 }); await pp.mouse.up(); await pp.waitForTimeout(150); return true; };
  const openCard = async nm => { await pg.getByText(nm, { exact: false }).first().click({ timeout: 8000 }).catch(() => {}); await pg.waitForTimeout(1200); };
  const closeCard = async () => { await pg.evaluate(() => { const bs = [...document.querySelectorAll('button')].filter(e => e.innerText.trim() === '✕' && e.offsetParent !== null); const b = bs[bs.length - 1]; if (b) b.click(); }); await pg.waitForTimeout(700); };   // いちばん手前（後ろに書かれた方）の ✕
  // 写真のファイル（中身は何でもよい絵）。検査のブラウザの中で作る
  const pngOf = async draw => Buffer.from((await pg.evaluate(d => { const c = document.createElement('canvas'); c.width = 900; c.height = 420; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 900, 420); x.fillStyle = '#111'; (new Function('x', d))(x); return c.toDataURL('image/png').split(',')[1]; }, draw)), 'base64');
  const CAUTION_PNG = await pngOf("x.font='bold 54px Arial'; x.fillText('CHASSIS NO. MK53S-123456',40,150); x.fillText('COLOR ZVR',40,290);");
  const fakeOcr = texts => pg.evaluate(ts => { window.__ocrCalls = []; window.__hubPhotoOcr = async (cvs, lang) => { window.__ocrCalls.push({ n: cvs.length, lang, w: cvs[0].width, h: cvs[0].height, all: cvs.map(c => [c.width, c.height, c._psm || '']) }); await new Promise(r => setTimeout(r, 150)); return ts; }; }, texts);
  const before0 = await pg.evaluate(([s, dk]) => JSON.stringify((window.__fakeFb.get(s + 'honten-sched') || {})[dk]), [STOR, DK]);

  await openCard('整備　花子');
  t('クイック整備のカード：コーションプレートの入口は無い／ナンバー欄の 📷 はある', !(await has('[data-bpread]')) && (await has('[data-plateread]')));
  await closeCard();
  await openCard('同名　二郎');   // 車台番号が自動では入らない人（索引に2通り）
  t('★鈑金のカードに「📷 コーションプレートから読み取る（試し）」がある', await has('[data-bpread="caution"]'));
  await fakeOcr(['CHASSIS NO. AB12C-345678' + NL + 'COLOR ZVR TRIM 5PK', 'AB12C-345678 XYZ']);
  await tap('[data-bpread="caution"]');
  t('読み取りの画面が開く（撮る・選ぶ の2つのボタン・試しの注意書き）', (await has('[data-photoread="caution"][data-prstep="pick"]')) && (await has('[data-prcambtn]')) && (await has('[data-prfilebtn]')) && (await has('[data-prnote]')));
  const pbox = await pg.evaluate(() => { const e = document.querySelector('[data-photoread]'); const r = e.getBoundingClientRect(); return { top: r.top, l: r.left, w: r.width, h: r.height, iw: innerWidth, ih: innerHeight, parentIsBody: e.parentElement === document.body }; });
  t('画面いっぱいに出る・body のすぐ下', pbox.parentIsBody && Math.abs(pbox.w - pbox.iw) < 1 && Math.abs(pbox.h - pbox.ih) < 1 && pbox.top === 0, pbox);
  if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT.replace(/\.png$/, '-1.png') }).catch(() => {});
  await feed('[data-prfile]', { name: 'plate.png', mimeType: 'image/png', buffer: CAUTION_PNG });
  await pg.waitForSelector('[data-prstep="done"]', { timeout: 15000 }).catch(() => {});
  const call = await pg.evaluate(() => window.__ocrCalls);
  t('★読める字に空白が入っている（入れないと言葉がつながって出る）', srcSp.indexOf("0123456789-/.: '") >= 0);
  t('★コーションプレートは英数字（eng）で読む・絵は3通り（そのまま／白黒に分けた物／白黒を逆にした物）', call.length === 1 && call[0].lang === 'eng' && call[0].n === 3 && call[0].w === 900, call);
  t('★候補が欄に入って出る：車台番号 AB12C-345678・カラー番号 ZVR', (await val('[data-prfld="vin"]')) === 'AB12C-345678' && (await val('[data-prfld="col"]')) === 'ZVR', [await val('[data-prfld="vin"]'), await val('[data-prfld="col"]')]);
  t('写真が出ている（見比べるため）', await pg.evaluate(() => { const i = document.querySelector('[data-primg]'); return !!i && i.naturalWidth === 900; }));
  t('★この時点では、予約カードにも保存先にも1文字も入っていない', (await val('[data-bpfld="vin"]')) === '' && (await pg.evaluate(([s, dk]) => JSON.stringify((window.__fakeFb.get(s + 'honten-sched') || {})[dk]), [STOR, DK])) === before0);
  // 読めた字を押して入れる
  await tap('[data-prfld="col"]'); await tap('[data-prtok="5PK"]');
  t('「読み取れた字」を押すと、選んでいる欄（カラー番号）に入る', (await val('[data-prfld="col"]')) === '5PK');
  await tap('[data-prcand="col:ZVR"]');
  t('候補を押すと、その値に戻る', (await val('[data-prfld="col"]')) === 'ZVR');
  await q('[data-prfld="vin"]').fill('ab12c-345679');
  await tap('[data-prraw]');
  t('「読んだままの字を見る」で、読んだ字がそのまま出る', (await pg.evaluate(() => (document.querySelector('[data-prrawtext]') || {}).innerText || '')).indexOf('CHASSIS NO. AB12C-345678') >= 0);
  if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT.replace(/\.png$/, '-2.png'), fullPage: false }).catch(() => {});
  await tap('[data-prapply]');
  t('★「✓ カードに入れる」で、手で直した値がカードの欄に入る（半角・大文字にそろう）・画面は閉じる', !(await has('[data-photoread]')) && (await val('[data-bpfld="vin"]')) === 'AB12C-345679' && (await val('[data-bpfld="colorNo"]')) === 'ZVR', [await val('[data-bpfld="vin"]'), await val('[data-bpfld="colorNo"]')]);
  t('★カードに入れただけでは保存しない（保存はカードの「予約確定」）', (await pg.evaluate(([s, dk]) => JSON.stringify((window.__fakeFb.get(s + 'honten-sched') || {})[dk]), [STOR, DK])) === before0);
  // とじる＝何も入らない
  await fakeOcr(['FRAME NO. ZZ99Z-111111' + NL + 'COLOR QQQ']);
  await tap('[data-bpread="caution"]');
  await feed('[data-prfile]', { name: 'plate.png', mimeType: 'image/png', buffer: CAUTION_PNG });
  await pg.waitForSelector('[data-prstep="done"]', { timeout: 15000 }).catch(() => {});
  await tap('[data-prclose]');
  t('★「✕ とじる」では何も入らない（カードの値はそのまま）・カードは開いたまま', !(await has('[data-photoread]')) && (await val('[data-bpfld="vin"]')) === 'AB12C-345679' && (await val('[data-bpfld="colorNo"]')) === 'ZVR' && (await has('[data-bpsec]')));
  // 何も読めない
  await fakeOcr(['', '', '']);
  await tap('[data-bpread="caution"]');
  await feed('[data-prcam]', { name: 'cam.png', mimeType: 'image/png', buffer: CAUTION_PNG });
  await pg.waitForSelector('[data-prstep="done"]', { timeout: 15000 }).catch(() => {});
  t('カメラの入口からも同じように読む／何も読めない時は知らせを出し、「カードに入れる」は押せない', (await has('[data-prnone]')) && (await pg.evaluate(() => document.querySelector('[data-prapply]').disabled)) && (await val('[data-prfld="vin"]')) === '');
  // 画像でないファイル
  await q('[data-prfile]').setInputFiles({ name: 'memo.txt', mimeType: 'text/plain', buffer: Buffer.from('abc') });
  await pg.waitForSelector('[data-prerr]', { timeout: 8000 }).catch(() => {});
  t('画像でないファイルを選んだ時は、止まらずに知らせを出して選び直せる', (await has('[data-prerr]')) && (await has('[data-prstep="pick"]')));
  await tap('[data-prclose]');
  // 保存
  await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => /予約確定|保存/.test(e.innerText) && e.offsetParent !== null); if (b) b.click(); });
  await pg.waitForTimeout(3500);
  const rowA = await pg.evaluate(([s, dk]) => { const d = (window.__fakeFb.get(s + 'honten-sched') || {})[dk] || {}; for (const k in d) if (d[k] && String(d[k].name || '').indexOf('同名') >= 0) return d[k]; return null; }, [STOR, DK]);
  t('★カードを保存すると、読み取った車台番号・カラー番号が予約に入る', !!rowA && !!rowA.bp && rowA.bp.vin === 'AB12C-345679' && rowA.bp.colorNo === 'ZVR', rowA && rowA.bp);

  head('④ ナンバープレートから読み取る（車検・整備とも／読み取りはにせ物）');
  await openCard('整備　花子');
  await fakeOcr(['神戸 580' + NL + 'あ 12-34', '神戸 530' + NL + 'あ 12-34']);
  await tap('[data-plateread]');
  t('ナンバー欄の 📷 で読み取りの画面が開く（ナンバープレート用）', await has('[data-photoread="plate"][data-prstep="pick"]'));
  await feed('[data-prfile]', { name: 'np.png', mimeType: 'image/png', buffer: CAUTION_PNG });
  await pg.waitForSelector('[data-prstep="done"]', { timeout: 15000 }).catch(() => {});
  const call2 = await pg.evaluate(() => window.__ocrCalls);
  t('★ナンバープレートは日本語（jpn）で読む・絵は2通り', call2.length === 1 && call2[0].lang === 'jpn' && call2[0].n === 2, call2);
  const cands2 = await pg.evaluate(() => [...document.querySelectorAll('[data-prcand]')].map(e => e.getAttribute('data-prcand')));
  t('★候補「神戸 580 あ 1234」が欄に入り、ほかの読み方も候補に並ぶ', (await val('[data-prfld="plate"]')) === '神戸 580 あ 1234' && cands2.length >= 2 && cands2.some(x => x.indexOf('530') >= 0), cands2);
  const parts = await pg.evaluate(() => [...document.querySelectorAll('[data-prparts] > div')].map(e => e.innerText.replace(/\s+/g, ' ').trim()));
  t('地名・分類番号・かな・番号 に分けて見せる', parts.join('|') === '地名 神戸|分類番号 580|かな あ|番号 1234', parts);
  if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT.replace(/\.png$/, '-3.png') }).catch(() => {});
  await tap('[data-prapply]');
  t('★「✓ カードに入れる」で、ナンバー欄に入る・画面は閉じる', !(await has('[data-photoread]')) && (await val('[data-plate]')) === '神戸 580 あ 1234', await val('[data-plate]'));
  await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => /予約確定|保存/.test(e.innerText) && e.offsetParent !== null); if (b) b.click(); });
  await pg.waitForTimeout(3500);
  const rowQ = await pg.evaluate(([s, dk]) => { const d = (window.__fakeFb.get(s + 'honten-sched') || {})[dk] || {}; for (const k in d) if (d[k] && String(d[k].name || '').indexOf('整備') >= 0) return d[k]; return null; }, [STOR, DK]);
  t('★保存すると、予約にフルナンバーが4つに分かれて入る（4桁は no のまま）', !!rowQ && rowQ.noChi === '神戸' && rowQ.noBun === '580' && rowQ.noKana === 'あ' && String(rowQ.no) === '1234' && !('_plate' in rowQ), rowQ && [rowQ.noChi, rowQ.noBun, rowQ.noKana, rowQ.no, '_plate' in rowQ]);
  // 車検のカードにも 📷
  await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.indexOf('車検を追加') >= 0 && e.offsetParent !== null); if (b) b.click(); });
  await pg.waitForTimeout(1200);
  t('車検の予約カードにも、ナンバー欄の 📷 がある（コーションプレートの入口は無い）', (await has('[data-plateread]')) && !(await has('[data-bpread]')));
  await fakeOcr(['580' + NL + '12-34']);
  await tap('[data-plateread]');
  await feed('[data-prfile]', { name: 'np.png', mimeType: 'image/png', buffer: CAUTION_PNG });
  await pg.waitForSelector('[data-prstep="done"]', { timeout: 15000 }).catch(() => {});
  const parts2 = await pg.evaluate(() => [...document.querySelectorAll('[data-prparts] > div')].map(e => e.innerText.replace(/\s+/g, ' ').trim()));
  t('★読めなかった所（地名・かな）は「なし」と赤で見せる（当て推量で埋めない）', (await val('[data-prfld="plate"]')) === '580 1234' && parts2[0] === '地名 なし' && parts2[2] === 'かな なし', parts2);
  await q('[data-prfld="plate"]').fill('神戸 580 さ 1234');
  await tap('[data-prapply]');
  t('手で直してから入れられる（車検のカードのナンバー欄に入る）', (await val('[data-plate]')) === '神戸 580 さ 1234');

  head('④-2 鈑金の予約カード：走行距離を読み取る（読み取りはにせ物）');
  await closeCard(); await pg.waitForTimeout(500);
  await openCard('同名　二郎');
  t('★鈑金のカードの走行距離の右に 📷 がある', (await has('[data-bpread="odo"]')) && (await val('[data-bpfld="km"]')) === '');
  const kmBox = await pg.evaluate(() => { const e = document.querySelector('[data-bpread="odo"]'); if (!e) return { r: 9999, iw: innerWidth, w: 0 }; const b = e.getBoundingClientRect(); return { r: b.right, iw: innerWidth, w: b.width }; });
  t('📷 は画面の幅に収まっている', kmBox.r <= kmBox.iw - 4 && kmBox.w >= 44, kmBox);
  if (process.env.SHOT) { await q('[data-bpread="odo"]').scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {}); await pg.screenshot({ path: process.env.SHOT.replace(/\.png$/, '-4.png') }).catch(() => {}); }
  const beforeKm = await pg.evaluate(([s, dk]) => JSON.stringify((window.__fakeFb.get(s + 'honten-sched') || {})[dk]), [STOR, DK]);
  await fakeOcr(['12:34' + NL + 'TRIP A 123.4 km' + NL + 'ODO 45678 km', '45673']);
  await tap('[data-bpread="odo"]');
  t('読み取りの画面が開く（走行距離用・撮る／選ぶ の2つ）', (await has('[data-photoread="odo"][data-prstep="pick"]')) && (await has('[data-prcam][capture="environment"]')) && (await has('[data-prfile]')) && (await seeText(pg, '走行距離を読み取る', 3000)));
  await feed('[data-prfile]', { name: 'meter.png', mimeType: 'image/png', buffer: CAUTION_PNG });
  await pg.waitForSelector('[data-prstep="done"]', { timeout: 15000 }).catch(() => {});
  const call3 = await pg.evaluate(() => window.__ocrCalls);
  t('★メーターは英数字（eng）で読む・絵は3通り', call3.length === 1 && call3[0].lang === 'eng' && call3[0].n === 3, call3);
  t('★候補 45678 が欄に入る（TRIP・時計は入らない）・桁区切りで見せる', (await val('[data-prfld="km"]')) === '45678' && (await pg.evaluate(() => (document.querySelector('[data-prkmview]') || {}).innerText || '')) === '45,678 km', await val('[data-prfld="km"]'));
  const cands3 = await pg.evaluate(() => [...document.querySelectorAll('[data-prcand]')].map(e => e.getAttribute('data-prcand')));
  t('ほかの読み方（45673）も候補に並ぶ', cands3.join('|') === 'km:45678|km:45673', cands3);
  t('★この時点では、カードにも保存先にも入っていない', (await val('[data-bpfld="km"]')) === '' && (await pg.evaluate(([s, dk]) => JSON.stringify((window.__fakeFb.get(s + 'honten-sched') || {})[dk]), [STOR, DK])) === beforeKm);
  if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT.replace(/\.png$/, '-5.png') }).catch(() => {});
  await tap('[data-prtok="45673"]');
  t('「読み取れた字」を押すと、走行距離の欄に入る', (await val('[data-prfld="km"]')) === '45673');
  await q('[data-prfld="km"]').fill('０４５，６８０km');
  t('手で直せる（数字だけ残る・全角も半角に・頭の 0 は取る）', (await val('[data-prfld="km"]')) === '45680', await val('[data-prfld="km"]'));
  await tap('[data-prapply]');
  t('★「✓ カードに入れる」で、走行距離の欄に入る・画面は閉じる・ほかの欄は変わらない', !(await has('[data-photoread]')) && (await val('[data-bpfld="km"]')) === '45680' && (await val('[data-bpfld="vin"]')) === 'AB12C-345679' && (await val('[data-bpfld="colorNo"]')) === 'ZVR', [await val('[data-bpfld="km"]'), await val('[data-bpfld="vin"]')]);
  await fakeOcr(['', '', '']);
  await tap('[data-bpread="odo"]');
  await feed('[data-prcam]', { name: 'cam.png', mimeType: 'image/png', buffer: CAUTION_PNG });
  await pg.waitForSelector('[data-prstep="done"]', { timeout: 15000 }).catch(() => {});
  t('何も読めない時は「カードに入れる」は押せない・とじてもカードの値はそのまま', (await pg.evaluate(() => document.querySelector('[data-prapply]').disabled)) && (await has('[data-prnone]')));
  await tap('[data-prclose]');
  t('とじた後も、走行距離は 45680 のまま', (await val('[data-bpfld="km"]')) === '45680');
  await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => /予約確定|保存/.test(e.innerText) && e.offsetParent !== null); if (b) b.click(); });
  await pg.waitForTimeout(3500);
  const rowK = await pg.evaluate(([s, dk]) => { const d = (window.__fakeFb.get(s + 'honten-sched') || {})[dk] || {}; for (const k in d) if (d[k] && String(d[k].name || '').indexOf('同名') >= 0) return d[k]; return null; }, [STOR, DK]);
  t('★保存すると、予約の鈑金の詳細に走行距離が入る（車台番号・カラー番号は残る）', !!rowK && !!rowK.bp && rowK.bp.km === '45680' && rowK.bp.vin === 'AB12C-345679' && rowK.bp.colorNo === 'ZVR', rowK && rowK.bp);

  head('④-3 読む所を枠で選ぶ（読み取りはにせ物・枠は本物のマウスで動かす）');
  await openCard('整備　花子');
  const plate0 = await val('[data-plate]');
  await fakeOcr(['神戸 580', 'あ 12-34', '', '']);
  await tap('[data-plateread]');
  await feed('[data-prfile]', { name: 'np.png', mimeType: 'image/png', buffer: CAUTION_PNG }, 'stay');
  t('★写真を選ぶと、読む前に枠の画面が出る（まだ読んでいない）', (await has('[data-photoread="plate"][data-prstep="crop"]')) && (await pg.evaluate(() => window.__ocrCalls.length)) === 0);
  const c0 = await cropV(pg);
  t('枠のはじめの置き場所（ナンバー用・横長）と、四すみのつまみ・ボタン2つ', !!c0 && c0.join(',') === '0.1,0.3,0.8,0.4' && (await pg.evaluate(() => document.querySelectorAll('[data-prcroph]').length)) === 4 && (await has('[data-prcropgo]')) && (await has('[data-prcropall]')), c0);
  const geo = await pg.evaluate(() => { const i = document.querySelector('[data-prcropimg]').getBoundingClientRect(), b = document.querySelector('[data-prcropbox]').getBoundingClientRect(), r = document.querySelector('[data-prcroprect]').getBoundingClientRect(); return { iw: i.width, ih: i.height, bw: b.width, bh: b.height, rx: (r.left - i.left) / i.width, rw: r.width / i.width, right: i.right, vw: innerWidth }; });
  t('枠の入れ物は写真とぴったり同じ大きさ・写真は画面の幅に収まる・枠は割合どおりの所にある', Math.abs(geo.iw - geo.bw) < 1 && Math.abs(geo.ih - geo.bh) < 1 && geo.right <= geo.vw && Math.abs(geo.rx - 0.1) < 0.01 && Math.abs(geo.rw - 0.8) < 0.01, geo);
  if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT.replace(/\.png$/, '-6.png') }).catch(() => {});
  await dragBy(pg, '[data-prcroph="se"]', -Math.round(geo.iw * 0.2), -Math.round(geo.ih * 0.1));
  const c1 = await cropV(pg);
  t('★右下のつまみを引くと、枠が小さくなる（左上は動かない）', c1[0] === 0.1 && c1[1] === 0.3 && Math.abs(c1[2] - 0.6) < 0.02 && Math.abs(c1[3] - 0.3) < 0.02, c1);
  await dragBy(pg, '[data-prcroph="nw"]', -Math.round(geo.iw * 0.05), -Math.round(geo.ih * 0.1));
  const c2 = await cropV(pg);
  t('左上のつまみを引くと、左上だけ動く（右下は動かない）', Math.abs(c2[0] - 0.05) < 0.02 && Math.abs(c2[1] - 0.2) < 0.02 && Math.abs((c2[0] + c2[2]) - (c1[0] + c1[2])) < 0.005 && Math.abs((c2[1] + c2[3]) - (c1[1] + c1[3])) < 0.005, c2);
  await dragBy(pg, '[data-prcroprect]', Math.round(geo.iw * 0.1), -Math.round(geo.ih * 0.1));
  const c3 = await cropV(pg);
  t('★枠の中を引くと、大きさはそのままで枠ごと動く', Math.abs(c3[0] - c2[0] - 0.1) < 0.02 && Math.abs(c3[1] - c2[1] + 0.1) < 0.02 && Math.abs(c3[2] - c2[2]) < 0.002 && Math.abs(c3[3] - c2[3]) < 0.002, c3);
  await dragBy(pg, '[data-prcroprect]', 2000, 2000);
  const c4 = await cropV(pg);
  t('★写真の外へは出ない（右下へ大きく引いても、枠は写真の中で止まる）', Math.abs(c4[0] + c4[2] - 1) < 0.002 && Math.abs(c4[1] + c4[3] - 1) < 0.002 && Math.abs(c4[2] - c3[2]) < 0.002, c4);
  await dragBy(pg, '[data-prcroph="nw"]', 2000, 2000);
  const c5 = await cropV(pg);
  t('★つぶれない（つまみを反対側まで引いても、つまみが重ならない大きさ＝画面の上で 46px で止まる）', Math.abs(c5[2] * geo.iw - 46) < 1.5 && Math.abs(c5[3] * geo.ih - 46) < 1.5, [c5, geo.iw, geo.ih]);
  await dragBy(pg, '[data-prcroph="nw"]', -2000, -2000); await dragBy(pg, '[data-prcroph="se"]', 2000, 2000);
  await dragBy(pg, '[data-prcroph="se"]', -Math.round(geo.iw * 0.5), 0);
  const c6 = await cropV(pg);
  t('枠を写真いっぱい → 左半分 に合わせ直せる', c6[0] === 0 && c6[1] === 0 && Math.abs(c6[2] - 0.5) < 0.02 && c6[3] === 1, c6);
  t('枠を動かしている間は、まだ読んでいない', (await pg.evaluate(() => window.__ocrCalls.length)) === 0);
  await tap('[data-prcropgo]');
  await pg.waitForSelector('[data-prstep="done"]', { timeout: 15000 }).catch(() => {});
  const call4 = await pg.evaluate(() => window.__ocrCalls);
  const sw = Math.round(c6[2] * 900), kk = Math.min(3, 1000 / Math.max(sw, 420)), ew = Math.round(sw * kk), eh = Math.round(420 * kk);
  t('★「この枠の中を読む」は、枠の中だけを切り出して読む（小さい時は大きくする）', call4.length === 1 && call4[0].lang === 'jpn' && call4[0].n === 4 && Math.abs(call4[0].all[2][0] - ew) <= 2 && Math.abs(call4[0].all[2][1] - eh) <= 2, [call4[0] && call4[0].all, ew, eh]);
  t('★ナンバーは上の段・下の段に分けて1行ずつ（少し重ねる）＋全体の2通り', call4[0].all[0][2] === '7' && call4[0].all[1][2] === '7' && call4[0].all[2][2] === '' && call4[0].all[3][2] === '' && Math.abs(call4[0].all[0][1] - Math.round(call4[0].all[2][1] * 0.42)) <= 1 && Math.abs(call4[0].all[1][1] - Math.round(call4[0].all[2][1] * 0.64)) <= 1 && call4[0].all[0][0] === call4[0].all[2][0], call4[0].all);
  t('★上の段「神戸 580」と下の段「あ 12-34」を合わせて、候補「神戸 580 あ 1234」が1つだけ', (await val('[data-prfld="plate"]')) === '神戸 580 あ 1234' && (await pg.evaluate(() => document.querySelectorAll('[data-prcand]').length)) === 1 && (await has('[data-prused="crop"]')), await pg.evaluate(() => [...document.querySelectorAll('[data-prcand]')].map(e => e.getAttribute('data-prcand'))));
  await tap('[data-prrecrop]');
  const c7 = await cropV(pg);
  t('★「枠を合わせ直して、もう一度読む」で枠の画面へ戻る（枠はさっきのまま）', (await has('[data-prstep="crop"]')) && !!c7 && c7.join(',') === c6.join(','), c7);
  await tap('[data-prcropall]');
  await pg.waitForSelector('[data-prstep="done"]', { timeout: 15000 }).catch(() => {});
  const call5 = await pg.evaluate(() => window.__ocrCalls);
  t('「枠を使わず、写真の全体を読む」は今までどおり（全体を2通り・写真の大きさのまま）', call5.length === 2 && call5[1].n === 2 && call5[1].w === 900 && call5[1].h === 420 && (await has('[data-prused="all"]')), call5[1]);
  await tap('[data-prclose]');
  t('とじると、カードのナンバーは変わっていない', (await val('[data-plate]')) === plate0, [plate0, await val('[data-plate]')]);
  head('④-4 入口を出した形：貼り付けの画面へ行ける・写真の方へ戻れる（v3.170.0 と同じ）');
  const setClip = v => pg.evaluate(x => { window.__clip = x; window.__clipN = window.__clipN || 0; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: async () => { window.__clipN++; if (window.__clip === '!!') throw new Error('no'); return window.__clip; }, writeText: async () => {} } }); }, v);
  const txt = sel => pg.evaluate(x => { const e = document.querySelector(x); return e ? e.innerText : ''; }, sel);
  const attr = (sel, a) => pg.evaluate(([x, y]) => { const e = document.querySelector(x); return e ? e.getAttribute(y) : null; }, [sel, a]);
  await setClip('神戸 580' + NL + 'あ1234');
  await tap('[data-plateread]');
  t('撮る・選ぶ の下に「📋 コピーした字を貼り付ける」がある（入口では、コピーしてある字を読みに行かない）', (await has('[data-prstep="pick"] [data-prpastebtn]')) && (await has('[data-prcambtn]')) && (await has('[data-prfilebtn]')) && (await pg.evaluate(() => window.__clipN)) === 0);
  await tap('[data-prpastebtn]');
  t('貼る画面に「📷 写真で読む方へ」があり、押すと 撮る・選ぶ の画面へ戻る', (await has('[data-prstep="paste"] [data-prpasteback]')) && (await (async () => { await tap('[data-prpasteback]'); return has('[data-prstep="pick"]'); })()));
  await tap('[data-prclose]'); await closeCard(); await pg.waitForTimeout(400);

  head('④-5 ★出しているままの画面：カメラのボタンなし・貼り付けから始めて、貼った字から選ぶ（v3.171.0）');
  PHOTO_ON = false;
  await pg.goto('http://localhost:' + PORT + '/mobile.html', { waitUntil: 'domcontentloaded' });
  await seeText(pg, '検査　太郎', 25000); await clickText(pg, '検査　太郎');
  await seeText(pg, 'カレンダー', 25000);
  await pg.evaluate(() => { const d = [...document.querySelectorAll('div')].filter(e => e.innerText.trim() === 'スケジュール' && e.offsetParent !== null); if (d.length) (d[d.length - 1].parentElement || d[0]).click(); });
  await pg.waitForTimeout(1800);
  await fakeOcr(['使われないはず']);
  await setClip('!!');
  await openCard('整備　花子');
  t('★ナンバー欄の入口は 📋（📷 ではない）', (await txt('[data-plateread]')).indexOf('📋') >= 0 && (await txt('[data-plateread]')).indexOf('📷') < 0, await txt('[data-plateread]'));
  await tap('[data-plateread]'); await pg.waitForTimeout(300);
  t('★開くと、貼り付けの画面から始まる（カメラ・写真のボタンも、その入口の部品も無い）', (await has('[data-photoread="plate"][data-prstep="paste"]')) && !(await has('[data-prcambtn]')) && !(await has('[data-prfilebtn]')) && !(await has('[data-prcam]')) && !(await has('[data-prfile]')) && !(await has('[data-prpasteback]')) && !(await has('[data-prpastebtn]')));
  t('入口で読めなかった時は、何も言わない（知らせなし）・①②③の印は①・読みに行ったのは1回だけ', !(await has('[data-prpastemsg]')) && (await attr('[data-prsteps]', 'data-prsteps')) === '1' && (await pg.evaluate(() => window.__clipN)) === 1, await pg.evaluate(() => window.__clipN));
  const headTx = await txt('[data-photoread]');
  t('見出しは 📋・注意書きは「貼り付けた字は…外へ送りません」（📷 の字はどこにも無い）', headTx.indexOf('📋 ナンバープレートを読み取る') >= 0 && headTx.indexOf('📷') < 0 && (await txt('[data-prnote]')).indexOf('外へ送りません') >= 0, headTx.slice(0, 80));
  t('やり方3つ（ナンバープレート に向ける）・「この字から選ぶ」は、空の間は押せない', (await pg.evaluate(() => document.querySelectorAll('[data-prpastehow] > li').length)) === 3 && (await txt('[data-prpastehow]')).indexOf('ナンバープレート') >= 0 && (await pg.evaluate(() => document.querySelector('[data-prpastego]').disabled)));
  const pbx = await pg.evaluate(() => { const e = document.querySelector('[data-prpastebox]'); const b = e.getBoundingClientRect(); return { fs: parseFloat(getComputedStyle(e).fontSize), r: b.right, iw: innerWidth }; });
  t('欄は16px以上・画面の幅に収まる', pbx.fs >= 16 && pbx.r <= pbx.iw, pbx);
  if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT.replace(/\.png$/, '-7.png') }).catch(() => {});
  await tap('[data-prpasteclip]'); await pg.waitForTimeout(300);
  t('★ボタンで貼れない端末では、止まらずに「欄を長押しして ペースト」と知らせる', (await txt('[data-prpastemsg]')).indexOf('長押し') >= 0);
  await setClip('神戸 580' + NL + 'あ1234'); await tap('[data-prpasteclip]'); await pg.waitForTimeout(400);
  t('★「📋 貼り付ける」を押すと、そのまま選ぶ画面へ：神戸 580 あ 1234（読み取りの道具は1回も動かない）', (await has('[data-prstep="done"]')) && (await val('[data-prfld="plate"]')) === '神戸 580 あ 1234' && (await pg.evaluate(() => window.__ocrCalls.length)) === 0, await val('[data-prfld="plate"]'));
  t('写真は出ない・撮り直す／別の写真／枠のやり直しも無い・「貼り付け直す」がある・①②③の印は②', !(await has('[data-primg]')) && !(await has('[data-prretry]')) && !(await has('[data-prrecrop]')) && (await has('[data-prrepaste]')) && (await attr('[data-prused="paste"]', 'data-prfound')) === '1' && (await attr('[data-prsteps]', 'data-prsteps')) === '2');
  const pl = await pg.evaluate(() => [...document.querySelectorAll('[data-prline]')].map(l => [...l.querySelectorAll('[data-prtok]')].map(b => b.getAttribute('data-prtok'))));
  t('★貼り付けた字は、貼ったままの行ごとの札で出る（神戸・580／あ1234）', JSON.stringify(pl) === JSON.stringify([['神戸', '580'], ['あ1234']]), pl);
  if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT.replace(/\.png$/, '-8.png') }).catch(() => {});
  await tap('[data-prrepaste]');
  t('「貼り付け直す」で貼る画面へ戻る（さっきの字は残っている）', (await has('[data-prstep="paste"]')) && (await val('[data-prpastebox]')).indexOf('あ1234') >= 0);
  await q('[data-prpastebox]').fill('なにわ 300' + String.fromCharCode(13, 10) + 'さ ・1 23');
  await tap('[data-prpastego]');
  t('欄に手で入れて「🔎 この字から選ぶ」でも同じ', (await val('[data-prfld="plate"]')) === 'なにわ 300 さ 123', await val('[data-prfld="plate"]'));
  await tap('[data-prapply]');
  t('★「✓ カードに入れる」で、ナンバー欄に入る・画面は閉じる', !(await has('[data-photoread]')) && (await val('[data-plate]')) === 'なにわ 300 さ 123', await val('[data-plate]'));
  await closeCard(); await pg.waitForTimeout(500);

  await openCard('同名　二郎');
  const vin0 = await val('[data-bpfld="vin"]'), km0 = await val('[data-bpfld="km"]');
  t('★鈑金のカードの入口は「📋 コーションプレートの字を貼り付ける（試し）」・走行距離の入口も 📋', (await txt('[data-bpread="caution"]')).indexOf('📋 コーションプレートの字を貼り付ける') >= 0 && (await txt('[data-bpread="odo"]')).indexOf('📋') >= 0 && (await txt('[data-bpsec]')).indexOf('📷') < 0, await txt('[data-bpread="caution"]'));
  await setClip('SUZUKI MOTOR CORPORATION' + NL + 'MODEL DBA-MK53S' + NL + 'CHASSIS NO. MK53S-123456' + NL + 'COLOR ZVR  TRIM 5PK');
  const n0 = await pg.evaluate(() => window.__clipN);
  await tap('[data-bpread="caution"]'); await pg.waitForTimeout(500);
  t('★カードの「📋」を押すだけで、コピーしてあった字から選ぶ画面へ進む（読みに行くのは1回）：車台番号 MK53S-123456・カラー番号 ZVR', (await has('[data-photoread="caution"][data-prstep="done"]')) && (await val('[data-prfld="vin"]')) === 'MK53S-123456' && (await val('[data-prfld="col"]')) === 'ZVR' && (await attr('[data-prused="paste"]', 'data-prfound')) === '2' && (await pg.evaluate(() => window.__clipN)) === n0 + 1, [await val('[data-prfld="vin"]'), await val('[data-prfld="col"]')]);
  const chips = await pg.evaluate(() => { const g = s => document.querySelector('[data-prtok="' + s + '"]'); const o = s => { const e = g(s); if (!e) return null; const b = e.getBoundingClientRect(); return { use: e.getAttribute('data-prtokuse'), dim: e.getAttribute('data-prtokdim'), tx: e.innerText, h: Math.round(b.height), r: Math.round(b.right) }; };
    return { n: document.querySelectorAll('[data-prline]').length, vin: o('MK53S-123456'), col: o('ZVR'), lab: o('CHASSIS'), trim: o('5PK'), maxR: Math.max(...[...document.querySelectorAll('[data-prtok]')].map(e => e.getBoundingClientRect().right)), iw: innerWidth }; });
  t('★札は貼ったままの4行・選ばれた札に「車台」「カラー」の印と色・項目名（CHASSIS）は薄い・5PK は薄くない', chips.n === 4 && chips.vin && chips.vin.use === 'vin' && chips.vin.tx.indexOf('車台') >= 0 && chips.col.use === 'col' && chips.col.tx.indexOf('カラー') >= 0 && chips.lab.dim === '1' && chips.trim.dim === '0' && chips.trim.use === '', chips);
  t('札は指で押せる大きさ（高さ44px以上）・画面の幅に収まる', chips.col.h >= 44 && chips.vin.h >= 44 && chips.maxR <= chips.iw, chips);
  if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT.replace(/\.png$/, '-9.png'), fullPage: false }).catch(() => {});
  await tap('[data-prsel="col"]');
  t('欄の見出しを押すと、その欄が「いま、ここに入ります」になる', (await attr('[data-prbox="col"]', 'data-prboxon')) === '1' && (await attr('[data-prbox="vin"]', 'data-prboxon')) === '0' && (await txt('[data-prbox="col"]')).indexOf('いま、ここに入ります') >= 0);
  await tap('[data-prtok="5PK"]');
  t('★札を押すと、選んでいる欄に入る（カラー番号 5PK・印も移る）', (await val('[data-prfld="col"]')) === '5PK' && (await attr('[data-prtok="5PK"]', 'data-prtokuse')) === 'col' && (await attr('[data-prtok="ZVR"]', 'data-prtokuse')) === '', await val('[data-prfld="col"]'));
  await tap('[data-prclr="vin"]');
  t('「消す」で欄が空になり、その欄が選ばれる', (await val('[data-prfld="vin"]')) === '' && (await attr('[data-prbox="vin"]', 'data-prboxon')) === '1');
  await tap('[data-prtok="DBA-MK53S"]');
  t('型式の札（DBA-MK53S）を車台番号へ入れても、字を書き換えない', (await val('[data-prfld="vin"]')) === 'DBA-MK53S', await val('[data-prfld="vin"]'));
  await tap('[data-prclose]');
  t('とじると、カードには入らない', (await val('[data-bpfld="vin"]')) === vin0, [vin0, await val('[data-bpfld="vin"]')]);

  await setClip('ZVR 5PK' + NL + 'MK53S-12345O');
  await tap('[data-bpread="caution"]'); await pg.waitForTimeout(500);
  t('★片方だけ自動で選べた時：車台番号は入り（O→0 に直る）、カラー番号の欄が「いま、ここに入ります」', (await val('[data-prfld="vin"]')) === 'MK53S-123450' && (await val('[data-prfld="col"]')) === '' && (await attr('[data-prused="paste"]', 'data-prfound')) === '1' && (await attr('[data-prbox="col"]', 'data-prboxon')) === '1' && (await attr('[data-prtok="MK53S-12345O"]', 'data-prtokuse')) === 'vin', [await val('[data-prfld="vin"]'), await attr('[data-prused="paste"]', 'data-prfound')]);
  await tap('[data-prclose]');
  await setClip('ZVR' + NL + '5PK' + NL + 'R06A');
  await tap('[data-bpread="caution"]'); await pg.waitForTimeout(500);
  t('★自動で見つからない時：赤い知らせ・どちらも空・車台番号の欄から', (await attr('[data-prused="paste"]', 'data-prfound')) === '0' && (await val('[data-prfld="vin"]')) === '' && (await val('[data-prfld="col"]')) === '' && (await attr('[data-prbox="vin"]', 'data-prboxon')) === '1' && (await pg.evaluate(() => document.querySelector('[data-prapply]').disabled)));
  await tap('[data-prtok="R06A"]');
  const afterV = [await val('[data-prfld="vin"]'), await attr('[data-prbox="col"]', 'data-prboxon')];
  await tap('[data-prtok="ZVR"]');
  t('★「これとこれ」と続けて押せる：1つ目が車台番号に入ると、空いているカラー番号の欄へ自動で移る', afterV[0] === 'R06A' && afterV[1] === '1' && (await val('[data-prfld="col"]')) === 'ZVR', afterV);
  await tap('[data-prapply]');
  t('★「✓ カードに入れる」で、車台番号とカラー番号の欄に入る（走行距離は変わらない）', !(await has('[data-photoread]')) && (await val('[data-bpfld="vin"]')) === 'R06A' && (await val('[data-bpfld="colorNo"]')) === 'ZVR' && (await val('[data-bpfld="km"]')) === km0, [await val('[data-bpfld="vin"]'), await val('[data-bpfld="colorNo"]')]);

  await setClip('TRIP A 123.4 km' + NL + 'ODO 45,678 km');
  await tap('[data-bpread="odo"]'); await pg.waitForTimeout(500);
  t('★走行距離：コピーしてあった字から 45678（TRIP は入らない・小数の札は薄い・選ばれた札に色）', (await val('[data-prfld="km"]')) === '45678' && (await attr('[data-prtok="45,678"]', 'data-prtokuse')) === 'km' && (await attr('[data-prtok="123.4"]', 'data-prtokdim')) === '1', await val('[data-prfld="km"]'));
  await tap('[data-prrepaste]'); await tap('[data-prpasteclear]');
  t('「欄を空にする」で空になり、「この字から選ぶ」は押せなくなる', (await val('[data-prpastebox]')) === '' && (await pg.evaluate(() => document.querySelector('[data-prpastego]').disabled)));
  await pg.evaluate(v => { const e = document.querySelector('[data-prpastebox]'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, v); e.dispatchEvent(new ClipboardEvent('paste', { bubbles: true })); }, '12:34' + NL + '51234 km');
  await pg.waitForTimeout(500);
  t('★欄を長押しして「ペースト」した時も、そのまま選ぶ画面へ進む（51234）', (await has('[data-prstep="done"]')) && (await val('[data-prfld="km"]')) === '51234', await val('[data-prfld="km"]'));
  await tap('[data-prclose]');
  await setClip('');
  await tap('[data-bpread="odo"]'); await pg.waitForTimeout(400);
  t('コピーしてある字が無い時は、貼り付けの画面のまま（知らせなし・欄は空）', (await has('[data-photoread="odo"][data-prstep="paste"]')) && !(await has('[data-prpastemsg]')) && (await val('[data-prpastebox]')) === '');
  await tap('[data-prclose]');
  t('とじると、走行距離は変わっていない・読み取りの道具は1回も動いていない', (await val('[data-bpfld="km"]')) === km0 && (await pg.evaluate(() => window.__ocrCalls.length)) === 0, [km0, await val('[data-bpfld="km"]')]);
  await closeCard();
  t('JSエラーなし（にせの読み取り）', errs.length === 0, errs.slice(0, 3));
  await ctx.close();

  if (process.env.NO_REAL) { console.log(NL + '（NO_REAL：本物の読み取りは飛ばしました）'); }
  else {
    head('⑤ 本物の読み取り（tesseract.js を配信元から読む・はっきり書いた絵で）');
    const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await ctx2.addInitScript(signedInInit, [ME, STOR]);
    await routes(ctx2, seed);
    PHOTO_ON = true;   // 本物の読み取りも、写真で読む入口を出した形で通す
    const p2 = await ctx2.newPage(); const errs2 = []; p2.on('pageerror', e => errs2.push(String(e))); p2.on('dialog', async d => { await d.accept().catch(() => {}); });
    await p2.goto('http://localhost:' + PORT + '/mobile.html', { waitUntil: 'domcontentloaded' });
    await seeText(p2, '検査　太郎', 25000); await clickText(p2, '検査　太郎');
    await seeText(p2, 'カレンダー', 25000);
    await p2.evaluate(() => { const d = [...document.querySelectorAll('div')].filter(e => e.innerText.trim() === 'スケジュール' && e.offsetParent !== null); if (d.length) (d[d.length - 1].parentElement || d[0]).click(); });
    await p2.waitForTimeout(1800);
    const png2 = async (w, h, draw) => Buffer.from((await p2.evaluate(([w, h, d]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); (new Function('x', 'w', 'h', d))(x, w, h); return c.toDataURL('image/png').split(',')[1]; }, [w, h, draw])), 'base64');
    // 灰色の金属ふうの地に、黒い字。上から下へ明るさのむらを付ける
    const PLATE1 = await png2(1200, 620, "const g=x.createLinearGradient(0,0,w,h); g.addColorStop(0,'#d9d9d9'); g.addColorStop(1,'#8f8f8f'); x.fillStyle=g; x.fillRect(0,0,w,h); x.fillStyle='#161616'; x.font='bold 46px Arial'; x.fillText('SUZUKI MOTOR CORPORATION',60,90); x.font='bold 60px Arial'; x.fillText('MODEL  DAA-MK53S',60,210); x.fillText('CHASSIS NO.  MK53S-123456',60,340); x.fillText('COLOR  ZVR    TRIM  5PK',60,470);");
    const PLATE2 = await png2(1000, 520, "x.fillStyle='#f4f4f0'; x.fillRect(0,0,w,h); x.fillStyle='#0b5d2a'; x.font='bold 110px sans-serif'; x.fillText('神戸 580',250,150); x.font='bold 90px sans-serif'; x.fillText('あ',60,400); x.font='bold 250px Arial'; x.fillText('12-34',230,450);");
    if (process.env.SHOT) { fs.writeFileSync(process.env.SHOT.replace(/\.png$/, '-plate1.png'), PLATE1); fs.writeFileSync(process.env.SHOT.replace(/\.png$/, '-plate2.png'), PLATE2); }
    const q2 = sel => p2.locator(sel);
    const val2 = sel => p2.evaluate(x => { const e = document.querySelector(x); return e ? e.value : null; }, sel);
    const feed2 = async (sel, f, how) => { await q2(sel).setInputFiles(f); await p2.waitForSelector('[data-prstep="crop"]', { timeout: 10000 }).catch(() => {});
      if (how === 'crop') { await dragBy(p2, '[data-prcroph="nw"]', -2000, -2000); await dragBy(p2, '[data-prcroph="se"]', 2000, 2000); }   // 絵がプレートそのものなので、枠を写真いっぱいに
      await p2.locator(how === 'crop' ? '[data-prcropgo]' : '[data-prcropall]').first().click({ timeout: 6000 }).catch(() => {}); };
    const tap2 = async sel => { await q2(sel).first().scrollIntoViewIfNeeded().catch(() => {}); await q2(sel).first().tap({ timeout: 6000 }).catch(async () => { await q2(sel).first().click({ timeout: 3000 }).catch(() => {}); }); await p2.waitForTimeout(250); };
    await p2.getByText('同名　二郎', { exact: false }).first().click({ timeout: 8000 }).catch(() => {}); await p2.waitForTimeout(1200);
    await tap2('[data-bpread="caution"]');
    let t0 = Date.now();
    await feed2('[data-prfile]', { name: 'plate.png', mimeType: 'image/png', buffer: PLATE1 });
    const done1 = await p2.waitForSelector('[data-prstep="done"]', { timeout: 180000 }).then(() => true).catch(() => false);
    const raw1 = done1 ? await p2.evaluate(() => { document.querySelector('[data-prraw]').click(); return new Promise(r => setTimeout(() => r((document.querySelector('[data-prrawtext]') || {}).innerText || ''), 200)); }) : '';
    console.log('   （コーションプレート：' + Math.round((Date.now() - t0) / 100) / 10 + '秒）読んだ字＝' + JSON.stringify(raw1.slice(0, 260)));
    t('★本物の読み取りが最後まで動く（コーションプレート・英数字）', done1, await p2.evaluate(() => (document.querySelector('[data-prerr]') || {}).innerText || ''));
    t('★はっきりした絵なら、車台番号 MK53S-123456 とカラー番号 ZVR が候補に出る', (await val2('[data-prfld="vin"]')) === 'MK53S-123456' && (await val2('[data-prfld="col"]')) === 'ZVR', [await val2('[data-prfld="vin"]'), await val2('[data-prfld="col"]')]);
    await tap2('[data-prclose]');
    await tap2('[data-plateread]');
    t0 = Date.now();
    await feed2('[data-prfile]', { name: 'np.png', mimeType: 'image/png', buffer: PLATE2 }, 'crop');
    const done2 = await p2.waitForSelector('[data-prstep="done"]', { timeout: 240000 }).then(() => true).catch(() => false);
    const raw2 = done2 ? await p2.evaluate(() => { document.querySelector('[data-prraw]').click(); return new Promise(r => setTimeout(() => r((document.querySelector('[data-prrawtext]') || {}).innerText || ''), 200)); }) : '';
    const got2 = await val2('[data-prfld="plate"]');
    console.log('   （ナンバープレート：' + Math.round((Date.now() - t0) / 100) / 10 + '秒）読んだ字＝' + JSON.stringify(raw2.slice(0, 200)) + '　候補＝' + JSON.stringify(got2));
    t('★本物の読み取りが最後まで動く（ナンバープレート・日本語）', done2, await p2.evaluate(() => (document.querySelector('[data-prerr]') || {}).innerText || ''));
    t('★はっきりした絵なら、「神戸 580 あ 1234」が候補に入る（枠で切って、上下2段で読む）', got2 === '神戸 580 あ 1234' && (await p2.evaluate(() => !!document.querySelector('[data-prused="crop"]'))), got2);
    await tap2('[data-prclose]');
    // メーターふう：黒い地に白い字（時計・TRIP・ODO）
    const METER = await png2(1100, 560, "x.fillStyle='#0b0b0f'; x.fillRect(0,0,w,h); x.fillStyle='#e8f0ff'; x.font='bold 54px Arial'; x.fillText('12:34',60,100); x.fillText('TRIP A   123.4 km',60,230); x.font='bold 96px Arial'; x.fillText('ODO  45678 km',60,420);");
    if (process.env.SHOT) fs.writeFileSync(process.env.SHOT.replace(/\.png$/, '-meter.png'), METER);
    await tap2('[data-bpread="odo"]');
    t0 = Date.now();
    await feed2('[data-prfile]', { name: 'meter.png', mimeType: 'image/png', buffer: METER });
    const done3 = await p2.waitForSelector('[data-prstep="done"]', { timeout: 180000 }).then(() => true).catch(() => false);
    const raw3 = done3 ? await p2.evaluate(() => { document.querySelector('[data-prraw]').click(); return new Promise(r => setTimeout(() => r((document.querySelector('[data-prrawtext]') || {}).innerText || ''), 200)); }) : '';
    const got3 = await val2('[data-prfld="km"]');
    console.log('   （走行距離：' + Math.round((Date.now() - t0) / 100) / 10 + '秒）読んだ字＝' + JSON.stringify(raw3.slice(0, 200)) + '　候補＝' + JSON.stringify(got3));
    t('★本物の読み取りが最後まで動く（走行距離）', done3, await p2.evaluate(() => (document.querySelector('[data-prerr]') || {}).innerText || ''));
    t('★はっきりした絵なら、ODO の 45678 が候補に入る（時計・TRIP は入らない）', got3 === '45678', got3);
    t('JSエラーなし（本物の読み取り）', errs2.length === 0, errs2.slice(0, 3));
    await ctx2.close();
  }
  await browser.close(); server.close();
  console.log(NL + (fail ? '❌ FAIL' : '✅ PASS') + '  成功 ' + pass + ' / 失敗 ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('検査が止まりました:', e); process.exit(1); });

// bp_kanri_test.js ── 鈑金：入金・粗利の管理表（ダッシュボード・A案）の検査（v3.173.0・2026-12-21）
//   本物の画面（index_dev.html・mobile.html）を、にせの firebase の上で動かす。お名前・金額はすべて架空。日付は「きょう」から数える。
//   見ること：
//     ⓪ ファイルの中身（PC の決まり・保存の道）　① 計算と読み替えの部品
//     ② 鈑金の予約だけが表に出る（ほかの作業・取り消しは出ない）・予約カードから入る所
//     ③ 打つと保存される／ほかの予約は1文字も変わらない／粗利・修理代・入金予定・行の色・№ の札
//     ④ 入金日・「今日」（黄→白）・伝票の段［仮］［納］［経］（水色→薄い緑→濃い緑）・印を外す・おかしい日にち・前に入れた名前のボタン・しぼる・店・月送り・合計
//     ④-2 部品・外注先のクイックボタンと「⚙ 編集」　④-3 案件内容のボタン
//     ⑤ 保管箱にある日の予約も直せる（先に箱から出る）
//     ⑥ 予約カード（PC）を保存しても、管理表で入れた分が消えない（開いている間に入れた分も）
//     ⑦ スマホで保存しても消えない　⑧ 操作履歴に読める言葉で出る
//   実行: node bp_kanri_test.js      SHOT=<保存先.png>（幅1900）・SHOT2（幅1366・右へ送った所）・SHOT3（幅1366・左の端）で管理表の画面を撮れる
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const C = require('./sched_arch_core.js');
const DIR = __dirname, PORT = 8611, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10);
const HTML = process.env.HTML || path.join(DIR, 'index_dev.html'), HTML_SP = process.env.HTML_SP || path.join(DIR, 'mobile.html');
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 520)); } };
const head = s => console.log(NL + '■ ' + s);
const J = x => JSON.stringify(x);
const FAKE_FB = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
const ME = { email: 'kensa@example.com', fbuid: 'uid_kensa', uid: 'k1', name: '検査　太郎', store: 'honten', role: 'admin' };
const signedInInit = ([me, stor]) => {
  window.__hubTestHooks = true;
  localStorage.setItem('__fakeFbUser', JSON.stringify({ email: me.email, uid: me.fbuid }));
  const st = JSON.parse(localStorage.getItem('__fakeFbStore') || '{}');
  st['meta/allowed'] = { [me.email.replace(/\./g, ',')]: { email: me.email, name: me.name, store: me.store, uid: me.uid, role: me.role, active: true, kind: 'staff' } };
  st['devices/dev1'] = { env: stor, e: me.email, n: me.name, names: [me.name], s: me.store, k: 'own', l: '端末', ua: 't', at: 1, last: Date.now() };
  localStorage.setItem('__fakeFbStore', JSON.stringify(st));
  localStorage.setItem(stor + 'auth-devid', 'dev1');
  localStorage.setItem(stor + 'auth-mine', JSON.stringify([{ uid: me.uid, name: me.name, store: me.store, email: me.email, isAdmin: true }]));
  localStorage.setItem(stor + 'auth-kind', 'own');
};
const now = new Date(); now.setHours(0, 0, 0, 0);
const dAt = n => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
const dk = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const D0 = dAt(0), D40 = dAt(-40), D38 = dAt(-38), T0 = dk(D0), T40 = dk(D40), TODAY = iso(D0);
const YM = TODAY.slice(0, 7), MD = (D0.getMonth() + 1) + '/' + D0.getDate();
// ── 種データ（本物と同じ形：日付キーはゼロなし・枠は時刻・at は最初に保存した時刻）──
const R1 = { name: '鈑金　一郎', carType: 'ハスラー', no: '1234', phone: '078-000-0001', work: 'B', qkind: [], content: 'リアバンパー修理', staff: '検査　太郎', store: 'honten', bookingStatus: 'new',
  loaner: 'アルト (1111)', loanerId: 1, deliveryDate: TODAY, at: 1001, id: 1001, bp: { anken: 'taibutsu', hoken: 'みほん損害保険', menseki: '5' } };
const R2 = { name: '鈑金　二郎', carType: 'ソリオ', no: '7777', work: 'B', qkind: [], content: 'ドア板金', staff: '検査　太郎', store: 'honten', bookingStatus: 'new', at: 1002, id: 1002,
  bp: { anken: 'jippi', menseki: '3', pay: '現金' }, bpn: { parts: [{ w: 'みほん部品商会', a: 20000 }], kyo: 88000, ln: { 0: { k: '現金', d: iso(dAt(-1)), p: 'お客様' } } } };
const RQ = { name: '整備　花子', carType: 'ワゴンR', no: '3333', work: 'Q', qkind: [], content: 'オイル交換', staff: '検査　太郎', store: 'honten', bookingStatus: 'new', at: 1003, id: 1003 };
const RX = { name: '鈑金　取消', carType: 'ミラ', no: '4444', work: 'B', qkind: [], content: '取り消した予約', staff: '検査　太郎', store: 'honten', bookingStatus: 'cancelled', at: 1004, id: 1004, bpn: { kyo: 999999 } };
const R3 = { name: '鈑金　三郎', carType: 'スペーシア', no: '5555', work: 'B', qkind: [], content: 'フェンダー交換', staff: '検査　太郎', store: 'sanda', bookingStatus: 'new', deliveryDate: TODAY, at: 2001, id: 2001,
  bp: { anken: 'sharyo', hoken: 'みほん海上保険', menseki: '10' } };
const ROLD = { name: '鈑金　古男', carType: 'ラパン', no: '6666', work: 'B', qkind: [], content: '古い鈑金', staff: '検査　太郎', store: 'honten', bookingStatus: 'new', deliveryDate: iso(D38), delivered: true, arrived: true, at: 901, id: 901,
  bp: { anken: 'taibutsu', hoken: 'みほん損害保険', menseki: '5' }, bpn: { kyo: 110000 } };
const HOT_H = { [T0]: { '09:00': R1, '10:00': RQ, '11:00': RX, '13:00': R2 }, [T40]: { '09:00': ROLD, '10:00': { ...RQ, name: '整備　古子', at: 902, id: 902 } } };
const HOT_S = { [T0]: { '09:00': R3 } };
const sp = C.schedArchSplit(HOT_H, C.schedArchCutoff(now), {}), PL = C.schedArchApplyMove(sp, null, {});
const BASE = {
  [STOR + 'insp']: {}, [STOR + 'insp-arch']: {}, [STOR + 'sanda-sched']: HOT_S,
  [STOR + 'honten-staff-v2']: [{ uid: 'k1', name: '検査　太郎', myNumber: 1, badge: 'bodywork', store: 'honten' }], [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {}, [STOR + 'honten-dayoff']: {}, [STOR + 'honten-pleave']: {},
  [STOR + 'honten-cars']: [{ id: 1, name: 'アルト', num: '1111' }], [STOR + 'sanda-cars']: [], [STOR + 'rentalcars']: [],
  [STOR + 'honten-lres']: { '1': { r1: { id: 5001, user: '鈑金　一郎', fy: D0.getFullYear(), fm: D0.getMonth(), fd: D0.getDate(), ty: D0.getFullYear(), tm: D0.getMonth(), td: D0.getDate(), carName: 'アルト', carNum: '1111', bookingKey: 'sched-' + T0 + '-09:00' } } },
  [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {}, [STOR + 'cf-index']: [],
};
const seedBoxed = () => { const s = Object.assign({}, BASE, { [STOR + 'honten-sched']: PL.keep, [STOR + 'honten-sched-arch-index']: PL.idx }); PL.write.forEach(w => { s[STOR + C.schedArchName('honten', w[0], w[1])] = w[2]; }); return s; };

(async () => {
  head('⓪ ファイルの中身');
  const src = fs.readFileSync(HTML, 'utf8');
  const a0 = src.indexOf('// ╔══ 鈑金：入金・粗利の管理表'), a1 = src.indexOf('// ╚══ 鈑金：入金・粗利の管理表：ここまで');
  const piece = a0 >= 0 && a1 > a0 ? src.slice(a0, a1) : '';
  const code = piece.split(/\r?\n/).filter(l => !/^\s*\/\//.test(l)).join(NL);
  t('管理表の部品が入っている', piece.length > 20000, piece.length);
  t('★PC の決まり：<select>・type=number/date/tel・inputMode を使っていない', !/<select|type=["'](number|date|time|tel)["']|inputMode/.test(code));
  t('★部品の中から保存の層をじかに呼んでいない（fbTxn・fbSet・sSet・writeVerified・fetch）', !/\b(fbTxn|fbSet|sSet|writeVerified|fetch)\s*\(/.test(code));
  t('★テスト版の色（オレンジ）を直書きしていない', !/#EA580C|#f97316|#FF9500|#c2410c/i.test(code));
  t('★整備の保存は今までどおり守りつきの2つだけ（Raw をじかに使う所が増えていない）', (src.match(/setSchedDataHRaw/g) || []).length === 3 && (src.match(/setSchedDataSRaw/g) || []).length === 3);
  t('★保存の入口 saveBpn は setSchedDataH／S を通り、箱にある日は先に出す', /const saveBpn=useCallback\(/.test(src) && /const setter=st==='honten'\?setSchedDataH:setSchedDataS;/.test(src) && /schedArchBring\(\[\[st,dk\]\],'view'\);/.test(src));
  t('★管理表に渡すのは、箱の月も重ねた【見せるだけ】のもの', /bpnH=\{schedSeeH\} bpnS=\{schedSeeS\} onBpnSave=\{saveBpnAny\}/.test(src) && src.indexOf("String(dk).indexOf('x:')===0?saveBpx(String(dk).slice(2),String(slot),next,what):saveBpn(st,dk,slot,who,next,what)") >= 0);   // v3.183.0：管理表だけの行（日付の所が x:月）は別の入れ物へ・予約の行は今までどおり saveBpn
  t('★予約カードの保存は、いまの行の bpn を引き継ぐ（2か所）', (src.match(/=bpnCarry\(\{\.\.\.cleanData,/g) || []).length === 2);
  const srcSp0 = fs.readFileSync(HTML_SP, 'utf8'), keychk0 = fs.readFileSync(path.join(DIR, 'fb_snap_keycheck.js'), 'utf8');
  t('★伝票の段の色は定数（水色・薄い緑・濃い緑）・案件のボタンの表がある', /const BPN_D=\[\['伝票まだ','#ffffff'/.test(piece) && /'仮伝票','#bae6fd'/.test(piece) && /'納品書','#bbf7d0'/.test(piece) && /'経理へ','#69d291'/.test(piece) && /const BPN_ANK=\[/.test(piece));
  t('★部品・外注先のボタンの並び（bpven）：時点保存の表3か所と、操作履歴の呼び名', [src, srcSp0, keychk0].every(x => { const a = x.indexOf('const SNAP_KEYS_COMMON = ['); return x.slice(a, x.indexOf('];', a)).indexOf("'bpven'") >= 0; }) && /bpven:'鈑金の部品・外注先のボタン'/.test(src) && /useShared\(STOR\+'bpven', BPN_VEN_DEFAULT\)/.test(src));
  t('★スマホの読むキーには足していない（管理表は PC だけ）', srcSp0.indexOf("STOR+'bpven'") < 0);
  t('★案件のボタンの保存も saveBpn の同じ守りを通る（6つ目が bp の時だけ鈑金の詳細を書く）', /const saveBpn=useCallback\(\(st,dk,slot,who,next,what\)=>/.test(src) && /const F=what==='bp'\?'bp':'bpn', CL=what==='bp'\?bpClean:bpnClean;/.test(src) && /if\(nb\) nr\[F\]=nb; else delete nr\[F\];/.test(src));
  t('★鈑金の詳細の部品（2ファイル同じ字）には手を入れていない', (() => { const cut = x => { const a = x.indexOf('// ╔══ 鈑金塗装の詳細と'), b = x.indexOf('// ╚══ 鈑金塗装の詳細と指示書：ここまで'); return a >= 0 && b > a ? x.slice(a, b).replace(/\r/g, '') : null; }; const p1 = cut(src), p2 = cut(srcSp0); return !!p1 && p1 === p2; })());
  t('操作履歴の呼び名がある', /bpn:'鈑金の入金・粗利'/.test(src) && /if\(f==='bpn'\)\{ try\{ return bpnSummary\(v\); \}/.test(src));
  t('部品の用意：40日前の日が箱へ行き、きょうは残る', PL.ok && sp.days === 1 && J(Object.keys(PL.keep)) === J([T0]), { ok: PL.ok, days: sp.days });

  const server = http.createServer((req, rs) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    const f = p === 'index_dev.html' ? HTML : p === 'mobile.html' ? HTML_SP : null;
    if (f) { rs.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); rs.end(fs.readFileSync(f, 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return; }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { rs.writeHead(404); rs.end('nf'); return; } rs.writeHead(200, { 'Content-Type': /\.js$/.test(p) ? 'application/javascript' : 'application/octet-stream' }); rs.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const mkCtx = async (seed, opt) => {
    const ctx = await browser.newContext(opt || { viewport: { width: 1900, height: 1000 } });
    await ctx.addInitScript(signedInInit, [ME, STOR]);
    await ctx.route('https://www.gstatic.com/firebasejs/**', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: route.request().url().indexOf('firebase-app-compat') >= 0 ? FAKE_FB + NL + '(function(){ if (localStorage.getItem("__seeded")) return; localStorage.setItem("__seeded","1"); const s=' + JSON.stringify(seed) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();' : '' }));
    await ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', body: 'null' }));
    return ctx;
  };
  const ctx = await mkCtx(seedBoxed());
  const page = await ctx.newPage(); const errs = [], dialogs = [];
  page.on('pageerror', e => errs.push(String(e.message || e).slice(0, 200)));
  page.on('dialog', d => { dialogs.push(d.message()); d.accept().catch(() => {}); });
  const W = ms => page.waitForTimeout(ms);
  const login = async q => {
    await page.goto('http://localhost:' + PORT + '/index_dev.html' + (q || ''), { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.body.innerText.includes('担当者を選択してください'), null, { timeout: 60000 }).catch(() => {});
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes('検査　太郎')); if (b) b.click(); });
    await W(300);
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes('でログイン')); if (b) b.click(); });
    await page.waitForFunction(() => !!window.__hubSchedSet, null, { timeout: 30000 });
    await W(1500);
  };
  const get = k => page.evaluate(k => window.__fakeFb.get(k), STOR + k);
  const ID1 = 'honten|' + T0 + '|09:00', ID2 = 'honten|' + T0 + '|13:00', ID3 = 'sanda|' + T0 + '|09:00', IDOLD = 'honten|' + T40 + '|09:00';
  const qamt = sel => page.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const i = e.querySelector('input'); return i ? i.value : e.innerText.replace(/\s+/g, ' ').trim(); }, sel);   // 金額のマス：欄があれば欄の字（v3.186.0 から鈑金修理代・免責代も欄）
  const q = sel => page.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, sel);
  const attr = (sel, a) => page.evaluate(([s, a]) => { const e = document.querySelector(s); return e ? e.getAttribute(a) : null; }, [sel, a]);
  const fld = k => '[data-bpnk="' + k + '"]';
  // 欄に打つ → Tab で離れる（＝保存）
  const type = async (k, v) => { const e = await page.$(fld(k)); if (!e) return false; await e.click(); await e.fill(''); await page.keyboard.type(v); await page.keyboard.press('Tab'); await W(900); return true; };
  const st = id => attr('[data-bpnno="' + id + '"] [data-bpnst]', 'data-bpnst');
  const ls = (id, j) => attr('[data-bpnline="' + id + ':' + j + '"]', 'data-bpnls');
  const cnt = id => attr('[data-bpnno="' + id + '"] [data-bpncnt]', 'data-bpncnt');
  const qa = id => attr('[data-bpnanklab="' + id + '"]', 'title');   // 案件の言葉（画面は2行。つないだ言葉は title に入っている）
  const kindPick = async (id, j, v) => { await page.click('[data-bpnkind="' + id + ':' + j + '"]'); await W(300); const ok = await page.evaluate(k => { const b = [...document.querySelectorAll('[data-bpnkindpick]')].find(e => e.getAttribute('data-bpnkindpick') === k); if (!b) return false; b.click(); return true; }, id + ':' + j + ':' + v); await W(800); return ok; };
  const lds = (id, j) => attr('[data-bpnline="' + id + ':' + j + '"]', 'data-bpnlds');
  const bgOf = sel => page.evaluate(s => { const e = document.querySelector(s); return e ? getComputedStyle(e).backgroundColor : null; }, sel);
  const den = async (id, j, k) => { await page.click('[data-bpndenbtn="' + id + ':' + j + ':' + k + '"]'); await W(800); };
  const C_KARI = 'rgb(186, 230, 253)', C_NOU = 'rgb(187, 247, 208)', C_KEI = 'rgb(105, 210, 145)', C_WAIT = 'rgb(254, 240, 138)', C_WHITE = 'rgb(255, 255, 255)';
  const down = sel => page.evaluate(s => { const b = document.querySelector(s); if (!b) return false; b.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); return true; }, sel);
  const pickIn = v => page.evaluate(v => { const b = [...document.querySelectorAll('[data-bpnsugg] [data-bpnpick]')].find(e => e.getAttribute('data-bpnpick') === v); if (!b) return false; b.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); return true; }, v);
  const suggs = () => page.evaluate(() => [...document.querySelectorAll('[data-bpnsugg] [data-bpnpick]')].map(e => e.getAttribute('data-bpnpick')));
  const rowH = async (slot) => ((await get('honten-sched'))[T0] || {})[slot];

  head('① 計算と読み替えの部品');
  await login('?dash=1');
  const pure = await page.evaluate(([today, md]) => {
    const o = {};
    o.day1 = bpnParseDay(md); o.day2 = bpnParseDay('2027/1/5'); o.day3 = bpnParseDay('99/99'); o.day4 = bpnParseDay('２０２７年２月３日'); o.day5 = bpnParseDay('2/30');
    o.num = [bpnNum('１６５，０００'), bpnNum('abc'), bpnNum('12,300円')];
    o.kinds = [bpnKindOf('振込'), bpnKindOf('PayPay銀行'), bpnKindOf('三井住友銀行'), bpnKindOf('但馬銀行'), bpnKindOf('現金'), bpnKindOf('コイニー'), bpnKindOf('PayPay'), bpnKindOf('キャッシュレス'), bpnKindOf('へん'), bpnKindOf(null)];
    o.kindAll = BPN_KINDS.slice(); o.kindG = BPN_KIND_G;
    o.car2 = [bpnCar2('🔑 ハスラーオフブルー (8178)'), bpnCar2('アルトSベージュ (1111)'), bpnCar2('スペカス・パール (1741)'), bpnCar2('ワゴンRスティングレー (2222)'), bpnCar2('他社の車'), bpnCar2('')];
    o.al = [bpnAnkLines({ anken: 'sharyo' }), bpnAnkLines({ anken: 'sharyo', menseki: '10' }), bpnAnkLines({ anken: 'taibutsu', menseki: '5' }), bpnAnkLines({ anken: 'taibutsu' }), bpnAnkLines({ anken: 'taibutsu', souhou: true, kashitsu: '8対2', menseki: '5' }), bpnAnkLines({ anken: 'jippi' }), bpnAnkLines({})];
    o.clean0 = bpnClean({ parts: [{ w: '', a: 0 }], kyo: 0, ln: { 0: {}, 2: { k: 'へん' } }, biko: '  ' });
    o.clean1 = bpnClean({ parts: [{ w: ' あ ', a: '1,000' }, { w: '', a: '' }], kyo: '50000', ln: { 1: { k: '振込', d: '2027-1-5', p: ' 保険 ', e: '2027-01-06' }, 3: { e: '2027-01-06' } }, zzz: 1 });
    const row = { bp: { anken: 'taibutsu', menseki: '5' }, bpn: { kyo: 165000, parts: [{ w: 'a', a: 33000 }], ren: 22000, ln: { 0: { d: today }, 3: { d: today, e: today } } } };
    const c = bpnCalc(row); o.calc = { amt: c.amt, arari: c.arari, yotei: c.yotei, paid: c.paid, rest: c.rest, kei: c.kei, keiRest: c.keiRest, ls: c.ls, st: c.st, n: [c.nLine, c.nPaid, c.nKei] };
    o.jippi = bpnCalc({ bp: { anken: 'jippi', menseki: '5' }, bpn: { kyo: 88000 } }).amt;
    o.stMada = bpnCalc({ bp: {}, bpn: { dai: 5000 } }).st; o.stMi = bpnCalc({ bpn: { kyo: 1000 } }).st;
    o.stDone = bpnCalc({ bpn: { kyo: 1000, ln: { 0: { d: today, e: today } } } }).st; o.stKei = bpnCalc({ bpn: { kyo: 1000, ln: { 0: { d: today } } } }).st;
    o.sum = bpnSummary(row.bpn); o.sum0 = bpnSummary(null);
    o.clean2 = bpnClean({ kyo: 1000, ln: { 0: { s: 1 }, 1: { s: '2', d: '2027-1-5' }, 2: { s: 5 }, 3: { s: 2, e: '2027-01-06' } } });
    const c2 = bpnCalc({ bp: { anken: 'taibutsu', menseki: '5' }, bpn: { kyo: 165000, ren: 22000, dai: 3000, ln: { 0: { s: 1 }, 1: { s: 2, d: today }, 2: { d: today, s: 2, e: today } } } });
    o.calc2 = { ds: c2.ds, dst: c2.dst, n: [c2.nLine, c2.nPaid, c2.nKari, c2.nNou, c2.nKei], ls: c2.ls };
    o.dst = [bpnCalc({ bpn: {} }).dst, bpnCalc({ bpn: { kyo: 1000, ln: { 0: { d: today, e: today } } } }).dst, bpnCalc({ bpn: { kyo: 1000, ln: { 0: { s: 1 } } } }).dst];
    o.sum2 = bpnSummary({ kyo: 1000, ln: { 0: { s: 1 }, 1: { s: 2, d: today } } });
    o.ankId = [{ anken: 'sharyo' }, { anken: 'sharyo', menseki: '5' }, { anken: 'sharyo', menseki: '10' }, { anken: 'sharyo', menseki: '3' }, { anken: 'taibutsu' }, { anken: 'taibutsu', souhou: true }, { anken: 'jippi' }, {}].map(bpnAnkId);
    o.ankLab = [{ anken: 'sharyo' }, { anken: 'sharyo', menseki: '3' }, { anken: 'taibutsu', menseki: '5' }, { anken: 'taibutsu', souhou: true, kashitsu: '8対2' }, { anken: 'jippi' }, {}].map(bpnAnkLabel);
    const P = id => BPN_ANK.find(x => x.id === id).p;
    o.ankP = { s0: P('s0')({ anken: 'sharyo', menseki: '5' }), t100a: P('t100')({ anken: 'taibutsu', menseki: '5', souhou: true }), t100b: P('t100')({ anken: 'sharyo', menseki: '10' }), tso: P('tso')({ anken: 'taibutsu', menseki: '5' }) };
    o.ankN = BPN_ANK.map(x => x.id);
    o.carry1 = bpnCarry({ name: 'a', at: 5, bpn: { kyo: 1 } }, { name: 'a', at: 5, bpn: { kyo: 2 } }).bpn;
    o.carry2 = 'bpn' in bpnCarry({ name: 'a', at: 5, bpn: { kyo: 1 } }, { name: 'a', at: 5 });
    o.carry3 = bpnCarry({ name: 'a', at: 5, bpn: { kyo: 1 } }, { name: 'b', at: 6, bpn: { kyo: 2 } }).bpn;
    o.carry4 = bpnCarry({ name: 'a', at: 5, bpn: { kyo: 1 } }, undefined).bpn;
    o.ym = [bpnYmAdd('2026-12', 1), bpnYmAdd('2027-01', -1), bpnYmAdd('2026-12', -12)];
    return o;
  }, [TODAY, MD]);
  t('日にち：「' + MD + '」＝きょう／「2027/1/5」／全角と年月日の字／読めない字・無い日は空', pure.day1 === TODAY && pure.day2 === '2027-01-05' && pure.day3 === '' && pure.day4 === '2027-02-03' && pure.day5 === '', pure);
  t('金額：全角・桁区切り・円の字つきでも数になる／字だけは 0', J(pure.num) === J([165000, 0, 12300]), pure.num);
  t('★空の中身は持たない（何も入っていなければ null）', pure.clean0 === null, pure.clean0);
  t('★入金種別：前の「振込」は PayPay銀行 に読み替える／銀行3つ・現金・コイニー・PayPay／前の「キャッシュレス」は選び直すまで残す／知らない字は落とす', J(pure.kinds) === J(['PayPay銀行', 'PayPay銀行', '三井住友銀行', '但馬銀行', '現金', 'コイニー', 'PayPay', 'キャッシュレス', '', '']) && J(pure.kindAll) === J(['PayPay銀行', '三井住友銀行', '但馬銀行', '現金', 'コイニー', 'PayPay']) && J(pure.kindG.map(g => g[0])) === J(['振込', '現金', 'キャッシュレス']), [pure.kinds, pure.kindAll]);
  t('★代車・レンタカーの名前：色の言葉を省いて、車名とナンバーに分ける（スティングレーは車名のまま・ナンバーの無い名前はそのまま）', J(pure.car2) === J([{ n: 'ハスラー', no: '8178' }, { n: 'アルト', no: '1111' }, { n: 'スペカス', no: '1741' }, { n: 'ワゴンRスティングレー', no: '2222' }, { n: '他社の車', no: '' }, null]), pure.car2);
  t('★案件の言葉を2行に分ける（車両保険／免責なし・対物100／免責5万・免責の無い対物と実費払いは1行）', J(pure.al) === J([['車両保険', '免責なし'], ['車両保険', '免責10万'], ['対物100', '免責5万'], ['対物100', ''], ['対物・双方過失 8対2', '免責5万'], ['実費払い', ''], ['', '']]), pure.al);
  t('★知らない項目・空の行・入金日の無い行の「経理へ」は落とす／日にちは YYYY-MM-DD にそろえる', J(pure.clean1) === J({ parts: [{ w: 'あ', a: 1000 }], kyo: 50000, ln: { 1: { k: 'PayPay銀行', d: '2027-01-05', p: '保険', e: '2027-01-06' } } }), pure.clean1);
  t('★計算：修理代＝協定額−免責／粗利＝協定額−部品外注／入金予定・入金済み・経理へ', J(pure.calc.amt) === J([115000, 50000, 0, 22000, 0]) && pure.calc.arari === 132000 && pure.calc.yotei === 187000 && pure.calc.paid === 137000 && pure.calc.rest === 50000 && pure.calc.kei === 22000 && pure.calc.keiRest === 115000, pure.calc);
  t('★行ごとの状態：入金済み・経理まだ／入金待ち／金額なし／経理へ渡した', J(pure.calc.ls) === J(['paid', 'wait', 'none', 'done', 'none']) && pure.calc.st === 'ichibu' && J(pure.calc.n) === J([3, 2, 1]), pure.calc);
  t('★伝票の段 s は 1・2 だけ残す（入金日が無くても持てる）。入金日の無い行の「経理へ」は落とす', J(pure.clean2) === J({ kyo: 1000, ln: { 0: { s: 1 }, 1: { d: '2027-01-05', s: 2 }, 3: { s: 2 } } }), pure.clean2);
  t('★行ごとの伝票の段 ds（0＝まだ／1＝仮／2＝納／3＝経）・いちばん遅れている段 dst・数', J(pure.calc2.ds) === J([1, 2, 3, 0, 0]) && pure.calc2.dst === 0 && J(pure.calc2.n) === J([4, 2, 3, 2, 1]) && J(pure.calc2.ls) === J(['wait', 'paid', 'done', 'wait', 'none']), pure.calc2);
  t('  金額がまだ＝-1／ぜんぶ経理へ＝3／仮伝票だけ＝1', J(pure.dst) === J([-1, 3, 1]), pure.dst);
  t('  操作履歴の言葉に「仮伝票」「納品書」が出る', /鈑金修理代（仮伝票）/.test(pure.sum2) && /納品書/.test(pure.sum2), pure.sum2);
  t('★案件のボタン6つ：いまの案件がどれに当たるか（免責3万のような ほかの額はどれにも当たらない）', J(pure.ankN) === J(['s0', 's5', 's10', 't100', 'tso', 'j']) && J(pure.ankId) === J(['s0', 's5', 's10', '', 't100', 'tso', 'j', '']), pure.ankId);
  t('  表に出す言葉', J(pure.ankLab) === J(['車両保険・免責なし', '車両保険・免責3万', '対物100・免責5万', '対物・双方過失 8対2', '実費払い', '']), pure.ankLab);
  t('★ボタンで当てる中身：対物どうしの切り替えでは対物免責に触らない／案件の種類が変わる時は免責を空に', pure.ankP.s0.menseki === '' && !('menseki' in pure.ankP.t100a) && pure.ankP.t100a.souhou === false && pure.ankP.t100b.menseki === '' && pure.ankP.tso.souhou === true && !('menseki' in pure.ankP.tso), pure.ankP);
  t('実費払いは免責を引かない', J(pure.jippi) === J([88000, 0, 0, 0, 0]), pure.jippi);
  t('№ の札：金額まだ／未入金／経理まだ／完了', pure.stMada === 'mada' && pure.stMi === 'mi' && pure.stKei === 'kei' && pure.stDone === 'done', [pure.stMada, pure.stMi, pure.stKei, pure.stDone]);
  t('操作履歴の言葉になる', /協定額165,000円/.test(pure.sum) && /部品・外注1件 33,000円/.test(pure.sum) && /レンタカー費用22,000円/.test(pure.sum) && /経理へ/.test(pure.sum) && pure.sum0 === '（空）', pure.sum);
  t('★カードの保存の引き継ぎ：同じ予約なら手元の行の分／手元に無ければ外す／別の予約・行が無い時はカードのまま', pure.carry1.kyo === 2 && pure.carry2 === false && pure.carry3.kyo === 1 && pure.carry4.kyo === 1, [pure.carry1, pure.carry2, pure.carry3, pure.carry4]);
  t('月送りの計算（年またぎ）', J(pure.ym) === J(['2027-01', '2026-12', '2025-12']), pure.ym);

  head('② ダッシュボードの入口 → 管理表：鈑金の予約だけが出る');
  t('ダッシュボードに入口がある', !!(await page.$('[data-dashtile="bpn"]')));
  t('入口に「入金待ち」「経理まだ」の数が出る（二郎の修理代が経理まだ）', (await attr('[data-bpntilekei]', 'data-bpntilekei')) === '1', await q('[data-dashtile="bpn"]'));
  const before = { H: await get('honten-sched'), S: await get('sanda-sched'), idx: await get('honten-sched-arch-index') };
  await page.click('[data-dashtile="bpn"]'); await W(1200);
  t('管理表が開く・見出しの札が出る', !!(await page.$('[data-bpnpage]')) && !!(await page.$('[data-dashtag="bpn"]')));
  t('見ている月はきょうの月', (await attr('[data-bpnym]', 'data-bpnym')) === YM);
  const names = await page.evaluate(() => [...document.querySelectorAll('[data-bpnname]')].map(e => e.innerText.trim()));
  t('★鈑金の予約3件が出る（本店2・三田店1）。整備・取り消しは出ない', J(names) === J(['鈑金　一郎', '鈑金　二郎', '鈑金　三郎']), names);
  const r1txt = await page.evaluate(id => { const tr = [...document.querySelectorAll('tr[data-bpnrow]')].find(e => e.getAttribute('data-bpnrow') === id); return tr ? tr.innerText.replace(/\s+/g, ' ') : ''; }, ID1);
  t('予約カードから入る所：車名・ナンバー・担当・代車・案件（保）・保険会社', /ハスラー/.test(r1txt) && /1234/.test(r1txt) && /検査/.test(r1txt) && /アルト 1111/.test(r1txt) && !/\(1111\)/.test(r1txt) && /保/.test(r1txt) && /みほん損害保険/.test(r1txt), r1txt.slice(0, 200));
  t('案件内容の言葉：一郎＝対物100・免責5万／二郎＝実費払い／三郎＝車両保険・免責10万', (await qa(ID1)) === '対物100・免責5万' && (await qa(ID2)) === '実費払い' && (await qa(ID3)) === '車両保険・免責10万' && (await attr('[data-bpnankcell="' + ID1 + '"]', 'data-bpnankid')) === 't100');
  t('★表の上の説明書きは出さない（ユーザー指示）。下の ※ の説明も無い', !(await page.$('[data-bpnhow]')) && !(await page.$('[data-bpnlegend]')) && !/白い欄にそのまま打って|色の変え方|直す時は「📅 予約へ」から/.test(await q('[data-bpnpage]') || ''));
  const car1 = await page.evaluate(() => { const g = s => { const e = document.querySelector(s); return e ? e.innerText.trim() : null; }; const td = document.querySelector('[data-bpncar="dai"]'); return { n: g('[data-bpncarname="dai"]'), no: g('[data-bpncarno="dai"]'), w: td ? Math.round(td.getBoundingClientRect().width) : -1, title: td ? td.getAttribute('title') : '' }; });
  t('★工場代車は「車名／ナンバー」の2行・幅は 90px まで（なぞると元の名前）', car1.n === 'アルト' && car1.no === '1111' && car1.w > 0 && car1.w <= 90 && car1.title === 'アルト (1111)', car1);
  const ank1 = await page.evaluate(id => { const l = document.querySelector('[data-bpnanklab="' + id + '"]'), td = document.querySelector('[data-bpnankcell="' + id + '"]'); return { lines: l ? l.innerText.split('\n').map(x => x.trim()).filter(Boolean) : [], w: td ? Math.round(td.getBoundingClientRect().width) : -1, txt: td ? td.innerText : '' }; }, ID1);
  t('★案件内容は2行（対物100／免責5万）・幅は 100px まで・「押して選ぶ」の字は出さない', J(ank1.lines) === J(['対物100', '免責5万']) && ank1.w > 0 && ank1.w <= 100 && !/押して選ぶ/.test(ank1.txt), ank1);
  t('免責代は鈑金の詳細から（5万円＝50,000）。実費払いは空', (await qamt('[data-bpnamt="' + ID1 + ':1"]')) === '50,000' && (await qamt('[data-bpnamt="' + ID2 + ':1"]')) === '');
  t('前から入っていた分：二郎の粗利 68,000・修理代 88,000・札「経理まだ」', (await q('[data-bpnara="' + ID2 + '"]')) === '68,000' && (await qamt('[data-bpnamt="' + ID2 + ':0"]')) === '88,000' && (await st(ID2)) === 'kei' && (await ls(ID2, 0)) === 'paid');
  t('まだ何も入れていない一郎は「金額まだ」', (await st(ID1)) === 'mada');
  t('★開いただけでは1文字も書かない・箱から出さない', J(await get('honten-sched')) === J(before.H) && J(await get('sanda-sched')) === J(before.S) && J(await get('honten-sched-arch-index')) === J(before.idx));
  const oldOk = await page.waitForFunction(() => { const e = document.querySelector('[data-bpnold]'); return e && e.getAttribute('data-bpnold') === '1'; }, null, { timeout: 12000 }).then(() => true).catch(() => false);
  // ★v3.184.0 から、表の上の帯は無い＝「⚠ 未処理分」のボタン → 一覧の窓（押した時だけ出る）
  await page.click('[data-bpntodo]'); await W(300);
  t('★前の月までの未入金（保管箱の中の予約）が「未処理分」の一覧に出る（表の上に帯は出さない）', oldOk && /鈑金.古男/.test(await q('[data-bpntodomodal]') || '') && !/前の月までの分/.test(await q('[data-bpnpage]') || ''), await q('[data-bpntodomodal]'));
  await page.click('[data-bpntodoclose]'); await W(200);

  head('③ 打つと保存される・計算が出る・ほかの予約は変わらない');
  t('協定額に全角で打つ', await type(ID1 + ':kyo', '１６５０００'));
  let r = await rowH('09:00');
  t('★予約の行の bpn に保存される（協定額 165000）', !!r && r.bpn && r.bpn.kyo === 165000, r && r.bpn);
  t('★その予約のほかの項目は1文字も変わらない', (() => { const a = { ...r }, b = { ...R1 }; delete a.bpn; return J(a) === J(b); })(), r);
  let H = await get('honten-sched');
  t('★ほかの予約は1文字も変わらない（同じ日のほかの枠・三田店・箱）', J(H[T0]['10:00']) === J(RQ) && J(H[T0]['11:00']) === J(RX) && J(H[T0]['13:00']) === J(R2) && J(await get('sanda-sched')) === J(before.S) && J(await get('honten-sched-arch-index')) === J(before.idx));
  t('修理代＝115,000（自動）・入金予定 165,000・札「未入金」・2行が入金待ち', (await qamt('[data-bpnamt="' + ID1 + ':0"]')) === '115,000' && /^165,000/.test(await q('[data-bpnyotei="' + ID1 + '"]')) && (await st(ID1)) === 'mi' && (await ls(ID1, 0)) === 'wait' && (await ls(ID1, 1)) === 'wait' && (await ls(ID1, 2)) === 'none');
  t('欄は桁区切りで出る', (await page.inputValue(fld(ID1 + ':kyo'))) === '165,000');
  await type(ID1 + ':p:0:w', 'みほん塗装'); await type(ID1 + ':p:0:a', '33,000');
  r = await rowH('09:00');
  t('部品・外注を1件入れる → 保存され、粗利 132,000', J(r.bpn.parts) === J([{ w: 'みほん塗装', a: 33000 }]) && (await q('[data-bpnara="' + ID1 + '"]')) === '132,000', r.bpn);
  t('  次の空の行ができている（続けて足せる）', !!(await page.$(fld(ID1 + ':p:1:w'))));
  await type(ID1 + ':p:1:a', '5000');
  r = await rowH('09:00');
  t('  金額だけの2件目も足せる → 粗利 127,000', r.bpn.parts.length === 2 && r.bpn.parts[1].a === 5000 && (await q('[data-bpnara="' + ID1 + '"]')) === '127,000', r.bpn.parts);
  await type(ID1 + ':p:1:a', '');
  r = await rowH('09:00');
  t('  名前も金額も空にすると消える → 粗利 132,000', r.bpn.parts.length === 1 && (await q('[data-bpnara="' + ID1 + '"]')) === '132,000', r.bpn.parts);
  await type(ID1 + ':ren', '22000');
  r = await rowH('09:00');
  t('レンタカー費用 22,000 → 入金予定 187,000・レンタカーの行が入金待ち', r.bpn.ren === 22000 && /^187,000/.test(await q('[data-bpnyotei="' + ID1 + '"]')) && (await ls(ID1, 3)) === 'wait' && (await cnt(ID1)) === '0/3|0/3|0/3', [r.bpn, await cnt(ID1)]);
  // 入金種別：押すと選ぶ窓（振込先の銀行3つ・現金・コイニー・PayPay）
  await page.click('[data-bpnkind="' + ID1 + ':0"]'); await W(400);
  const kp = await page.evaluate(k => { const p = document.querySelector('[data-bpnkindpop="' + k + '"]'); if (!p) return null; const b = p.getBoundingClientRect(), bx = document.querySelector('[data-bpnbox]').getBoundingClientRect();
    return { list: [...p.querySelectorAll('[data-bpnkindpick]')].map(e => e.innerText.trim()), clr: !!p.querySelector('[data-bpnkindclr]'), txt: p.innerText, inBox: b.left >= bx.left - 1 && b.right <= window.innerWidth, sel: p.querySelectorAll('select').length }; }, ID1 + ':0');
  t('★入金種別のボタンを押す → 選ぶ窓：PayPay銀行（保険の修理なので初めから ✓）・三井住友銀行・但馬銀行／現金／コイニー・PayPay（「振込」のボタンは無い）', kp && J(kp.list) === J(['✓ PayPay銀行', '三井住友銀行', '但馬銀行', '現金', 'コイニー', 'PayPay']) && /振込/.test(kp.txt) && /キャッシュレス/.test(kp.txt) && !kp.clr && kp.inBox && kp.sel === 0, kp);
  r = await rowH('09:00');
  t('  窓を開いただけでは、まだ何も入らない', !(r.bpn.ln && r.bpn.ln[0] && r.bpn.ln[0].k), r.bpn.ln);
  await page.mouse.click(700, 60); await W(400);
  t('  外を押すと、選ばずに閉じる（保険の修理なので、初めの PayPay銀行 のまま）', !(await page.$('[data-bpnkindpop]')) && (await q('[data-bpnkind="' + ID1 + ':0"]')) === 'PayPay銀行');
  await kindPick(ID1, 0, 'コイニー');
  r = await rowH('09:00');
  t('★コイニーを選ぶ → 保存されて窓が閉じる', r.bpn.ln && r.bpn.ln[0] && r.bpn.ln[0].k === 'コイニー' && (await q('[data-bpnkind="' + ID1 + ':0"]')) === 'コイニー' && !(await page.$('[data-bpnkindpop]')), r.bpn.ln);
  await page.click('[data-bpnkind="' + ID1 + ':0"]'); await W(400);
  const kp2 = await page.evaluate(() => ({ on: [...document.querySelectorAll('[data-bpnkindpick][data-bpnkindon="1"]')].map(e => e.innerText.trim()), clr: !!document.querySelector('[data-bpnkindclr]') }));
  t('  もう一度開くと、いまの種別に ✓・「空にする」が出る', J(kp2.on) === J(['✓ コイニー']) && kp2.clr, kp2);
  await page.click('[data-bpnkindclr]'); await W(800);
  r = await rowH('09:00');
  t('  「PayPay銀行 に戻す」→ 手で入れた種別が消える（初めの PayPay銀行 に戻る）', !(r.bpn.ln && r.bpn.ln[0] && r.bpn.ln[0].k) && (await q('[data-bpnkind="' + ID1 + ':0"]')) === 'PayPay銀行', r.bpn.ln);
  await kindPick(ID1, 0, 'PayPay銀行');
  r = await rowH('09:00');
  t('★PayPay銀行を選ぶ（振込のふだんの入金先）＝初めの値と同じなので書き込まない', !(r.bpn.ln && r.bpn.ln[0] && r.bpn.ln[0].k) && (await q('[data-bpnkind="' + ID1 + ':0"]')) === 'PayPay銀行', r.bpn.ln);

  head('④ 入金の確認（黄 → 白）・伝票の段（水色 → 薄い緑 → 濃い緑）・まとめて／別々');
  t('はじめ：金額のある行は黄（入金待ち）・伝票のマスは白（まだ）・№ のマスも白', (await bgOf('[data-bpnline="' + ID1 + ':0"]')) === C_WAIT && (await bgOf('[data-bpnden="' + ID1 + ':0"]')) === C_WHITE && (await bgOf('[data-bpnno="' + ID1 + '"]')) === C_WHITE && (await attr('[data-bpnno="' + ID1 + '"]', 'data-bpndst')) === '0');
  t('  金額の無い行（代車費用）には伝票のボタンが出ない', !(await page.$('[data-bpndenbtn="' + ID1 + ':2:1"]')) && !!(await page.$('[data-bpndenbtn="' + ID1 + ':0:1"]')) && !!(await page.$('[data-bpndenbtn="' + ID1 + ':0:3"]')));
  await page.click('[data-bpntoday="' + ID1 + ':0"]'); await W(800);
  r = await rowH('09:00');
  t('★修理代の行で「今日」→ 入金日が入り、その行だけ入金済み。札は「一部入金」', r.bpn.ln[0].d === TODAY && (await ls(ID1, 0)) === 'paid' && (await ls(ID1, 1)) === 'wait' && (await ls(ID1, 3)) === 'wait' && (await st(ID1)) === 'ichibu' && (await cnt(ID1)) === '1/3|0/3|0/3', [r.bpn.ln, await st(ID1), await cnt(ID1)]);
  const colors = await page.evaluate(id => { const c = j => getComputedStyle(document.querySelector('[data-bpnline="' + id + ':' + j + '"]')).backgroundColor; return [c(0), c(1), c(2)]; }, ID1);
  t('★入金の色：入金を確認した行＝白（黄 → 白）／入金待ち＝黄／金額なし＝白', colors[0] === C_WHITE && colors[1] === C_WAIT && colors[2] === C_WHITE && (await bgOf('[data-bpnamt="' + ID1 + ':0"]')) === C_WHITE && (await bgOf('[data-bpnamt="' + ID1 + ':1"]')) === C_WAIT, colors);
  await type(ID1 + ':l:3:d', MD);
  r = await rowH('09:00');
  t('レンタカーの行は入金日を手で打つ（' + MD + '）→ その行も入金済み', r.bpn.ln[3] && r.bpn.ln[3].d === TODAY && (await ls(ID1, 3)) === 'paid' && (await cnt(ID1)) === '2/3|0/3|0/3', r.bpn.ln);
  const keiTitle = await attr('[data-bpnkei="' + ID1 + ':0"]', 'title');
  t('★［経］をなぞると、同じ日に入った分の合計が読める（修理代＋レンタカー＝137,000円）', /137,000円/.test(keiTitle || ''), keiTitle);
  const bef = J(await rowH('09:00'));
  await type(ID1 + ':l:1:d', '99/99');
  t('★おかしい日にちは保存しない（欄が赤くなる）', (await attr(fld(ID1 + ':l:1:d'), 'data-bpnbad')) === '1' && J(await rowH('09:00')) === bef);
  await type(ID1 + ':l:1:d', '');
  // 伝票の段
  await den(ID1, 1, 1);
  r = await rowH('09:00');
  t('★［仮］＝仮伝票（水色）。入金がまだの行にも付けられる・金額のマスは黄のまま', r.bpn.ln[1] && r.bpn.ln[1].s === 1 && !r.bpn.ln[1].d && (await lds(ID1, 1)) === '1' && (await bgOf('[data-bpnline="' + ID1 + ':1"]')) === C_KARI && (await bgOf('[data-bpnden="' + ID1 + ':1"]')) === C_KARI && (await bgOf('[data-bpnamt="' + ID1 + ':1"]')) === C_WAIT && (await ls(ID1, 1)) === 'wait', [r.bpn.ln, await bgOf('[data-bpnline="' + ID1 + ':1"]')]);
  const ndA = dialogs.length, befA = J(await rowH('09:00'));
  await den(ID1, 1, 3);
  t('★入金日が無い行の［経］は、知らせを出して何も書かない', dialogs.length === ndA + 1 && /先に入金日を入れてください/.test(dialogs[ndA]) && J(await rowH('09:00')) === befA, dialogs.slice(ndA));
  await den(ID1, 0, 2);
  r = await rowH('09:00');
  t('★［納］＝納品書に変わった（薄い緑）。［仮］を飛ばして押してもよい', r.bpn.ln[0].s === 2 && !r.bpn.ln[0].e && (await lds(ID1, 0)) === '2' && (await bgOf('[data-bpnline="' + ID1 + ':0"]')) === C_NOU && (await bgOf('[data-bpnden="' + ID1 + ':0"]')) === C_NOU && (await cnt(ID1)) === '2/3|1/3|0/3', [r.bpn.ln, await cnt(ID1)]);
  t('  押した段までのボタンに ✓ が付く（仮・納＝入／経＝切）', (await attr('[data-bpndenbtn="' + ID1 + ':0:1"]', 'data-bpndenon')) === '1' && (await attr('[data-bpndenbtn="' + ID1 + ':0:2"]', 'data-bpndenon')) === '1' && (await attr('[data-bpndenbtn="' + ID1 + ':0:3"]', 'data-bpndenon')) === '0');
  await den(ID1, 0, 2);
  r = await rowH('09:00');
  t('  同じボタンをもう一度押すと1つ戻る（納 → 仮）', r.bpn.ln[0].s === 1 && (await lds(ID1, 0)) === '1' && (await bgOf('[data-bpnden="' + ID1 + ':0"]')) === C_KARI, r.bpn.ln);
  await den(ID1, 0, 2);
  await page.click('[data-bpnkei="' + ID1 + ':0"]'); await W(800);
  r = await rowH('09:00');
  t('★修理代の行だけ［経］→ その行だけ濃い緑（経理へ上げた日＝今日）。レンタカーの行はそのまま（別々に付けられる）', r.bpn.ln[0].e === TODAY && r.bpn.ln[0].s === 2 && !r.bpn.ln[3].e && (await ls(ID1, 0)) === 'done' && (await lds(ID1, 0)) === '3' && (await bgOf('[data-bpnline="' + ID1 + ':0"]')) === C_KEI && (await ls(ID1, 3)) === 'paid' && (await lds(ID1, 3)) === '0' && (await st(ID1)) === 'ichibu' && (await cnt(ID1)) === '2/3|1/3|1/3', [r.bpn.ln, await cnt(ID1)]);
  t('★№ のマスの色＝いちばん遅れている行の段（レンタカーの行が「伝票まだ」＝白）', (await attr('[data-bpnno="' + ID1 + '"]', 'data-bpndst')) === '0' && (await bgOf('[data-bpnno="' + ID1 + '"]')) === C_WHITE);
  await den(ID1, 3, 1);
  t('  レンタカーの行を［仮］にすると、№ のマスは水色（いちばん遅れている段＝仮伝票）', (await attr('[data-bpnno="' + ID1 + '"]', 'data-bpndst')) === '1' && (await bgOf('[data-bpnno="' + ID1 + '"]')) === C_KARI);
  await page.click('[data-bpntoday="' + ID1 + ':1"]'); await W(700);
  t('  免責代も入金 → 札は「入金済み」（経理へ上げていない行が残っている）', (await st(ID1)) === 'kei' && (await cnt(ID1)) === '3/3|1/3|1/3' && /入金済み/.test(await q('[data-bpnno="' + ID1 + '"] [data-bpnst]')), [await st(ID1), await cnt(ID1)]);
  await page.click('[data-bpnkei="' + ID1 + ':1"]'); await W(600); await page.click('[data-bpnkei="' + ID1 + ':3"]'); await W(800);
  r = await rowH('09:00');
  t('★ぜんぶ［経］にすると「完了」（№ のマスが濃い緑）。仮から一気に経へ進めてもよい', (await st(ID1)) === 'done' && (await cnt(ID1)) === '3/3|3/3|3/3' && (await bgOf('[data-bpnno="' + ID1 + '"]')) === C_KEI && r.bpn.ln[1].s === 2 && r.bpn.ln[1].e === TODAY, [await cnt(ID1), r.bpn.ln]);
  const nd = dialogs.length;
  await page.click('[data-bpnkeidone="' + ID1 + ':3"]'); await W(800);
  r = await rowH('09:00');
  t('［経］をもう一度押すと、たずねてから印を外せる → 納品書（薄い緑）に戻る', dialogs.length === nd + 1 && /印を外しますか/.test(dialogs[nd]) && !r.bpn.ln[3].e && r.bpn.ln[3].s === 2 && r.bpn.ln[3].d === TODAY && (await st(ID1)) === 'kei' && (await bgOf('[data-bpnline="' + ID1 + ':3"]')) === C_NOU, [dialogs.slice(nd), r.bpn.ln]);
  await type(ID1 + ':l:0:d', '');
  r = await rowH('09:00');
  t('★入金日を消すと、その行の「経理へ」の印も消える（入金待ち・納品書の段に戻る）', !r.bpn.ln[0].d && !r.bpn.ln[0].e && r.bpn.ln[0].s === 2 && !r.bpn.ln[0].k && (await q('[data-bpnkind="' + ID1 + ':0"]')) === 'PayPay銀行' && (await ls(ID1, 0)) === 'wait' && (await lds(ID1, 0)) === '2', r.bpn.ln);
  // 支払者：前に入れた名前のボタン
  await page.click(fld(ID1 + ':l:0:p')); await W(300);
  const sugg = await page.evaluate(() => [...document.querySelectorAll('[data-bpnsugg] [data-bpnpick]')].map(e => e.getAttribute('data-bpnpick')));
  t('支払者の欄に入ると、保険会社・お客様のボタンが出る', sugg.indexOf('みほん損害保険') >= 0 && sugg.indexOf('お客様') >= 0, sugg);
  t('  支払者の欄には「⚙ 編集」は出ない（部品・外注先だけ）', !(await page.$('[data-bpnsugg] [data-bpngear]')));
  await pickIn('みほん損害保険');
  await W(900);
  r = await rowH('09:00');
  // ★v3.179.0：予約カードの保険会社は、支払者に【見せるだけ】（書き込まない）。同じ名前のボタンを押しても p は持たない。ほかの名前は保存される
  t('  保険会社のボタンを押すと欄に入る（予約カードの保険会社と同じ名前は書き込まない＝v3.179.0）', r.bpn.ln[0].p === undefined && (await page.evaluate(s => (document.querySelector(s) || {}).value, fld(ID1 + ':l:0:p'))) === 'みほん損害保険', r.bpn.ln[0]);
  await page.click(fld(ID1 + ':l:0:p')); await W(300); await pickIn('お客様'); await W(900);
  r = await rowH('09:00');
  t('  ほかの名前（お客様）のボタンを押すと入って保存される', r.bpn.ln[0].p === 'お客様', r.bpn.ln[0]);
  await page.click(fld(ID1 + ':l:0:p')); await W(300); await pickIn('みほん損害保険'); await W(900);
  r = await rowH('09:00');
  t('  保険会社のボタンで戻すと、手で入れた名前は消える', r.bpn.ln[0].p === undefined, r.bpn.ln[0]);
  await type(ID1 + ':biko', '見積り再提出あり');
  t('備考が保存される', (await rowH('09:00')).bpn.biko === '見積り再提出あり');

  head('④-2 部品・外注先のクイックボタンと「⚙ 編集」');
  t('はじめは、ボタンの並び（bpven）は保存先に無い', (await get('bpven')) == null);
  await page.click(fld(ID1 + ':p:1:w')); await W(300);
  let sg = await suggs();
  t('★「＋ 部品・外注先」の欄を押すとクイックボタンが出る（最初の並び＋前に表へ入れた名前）・「⚙ 編集」もある', J(sg.slice(0, 2)) === J(['スズキ部品', 'MW']) && sg.indexOf('みほん塗装') >= 2 && sg.indexOf('みほん部品商会') >= 2 && !!(await page.$('[data-bpnsugg] [data-bpngear]')), sg);
  t('  ボタンは PC で押しやすい大きさ・欄のすぐ下に出る', await page.evaluate(k => { const i = [...document.querySelectorAll('input[data-bpnk]')].find(e => e.getAttribute('data-bpnk') === k), p = document.querySelector('[data-bpnsugg]'); if (!i || !p) return false; const a = i.getBoundingClientRect(), b = p.getBoundingClientRect(), bt = p.querySelector('[data-bpnpick]').getBoundingClientRect(); return b.top >= a.bottom - 2 && b.top <= a.bottom + 6 && bt.height >= 24 && b.right <= window.innerWidth; }, ID1 + ':p:1:w'));
  await pickIn('スズキ部品'); await W(900);
  r = await rowH('09:00');
  const act = await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-bpnk'));
  t('★ボタンを押すと名前が入って保存され、そのまま金額の欄へ移る（金額は手で打つ）', r.bpn.parts.length === 2 && r.bpn.parts[1].w === 'スズキ部品' && !r.bpn.parts[1].a && act === ID1 + ':p:1:a', [r.bpn.parts, act]);
  await page.keyboard.type('11000'); await page.keyboard.press('Tab'); await W(900);
  r = await rowH('09:00');
  t('  金額を打つ → 粗利 121,000', J(r.bpn.parts[1]) === J({ w: 'スズキ部品', a: 11000 }) && (await q('[data-bpnara="' + ID1 + '"]')) === '121,000', r.bpn.parts);
  t('  一覧に無い名前は、今までどおり手で打てる', await type(ID1 + ':p:1:w', 'みほん硝子店') && (await rowH('09:00')).bpn.parts[1].w === 'みほん硝子店');
  t('  ボタンを押しただけでは、ボタンの並びは保存されない', (await get('bpven')) == null);
  // ⚙ 編集
  await page.click(fld(ID1 + ':p:2:w')); await W(300);
  await down('[data-bpnsugg] [data-bpngear]'); await W(500);
  t('★「⚙ 編集」で編集の窓が開く（いまの並び＝スズキ部品・MW）', !!(await page.$('[data-bpnvenmodal]')) && J(await page.evaluate(() => [...document.querySelectorAll('[data-bpnvenrow]')].map(e => e.getAttribute('data-bpnvenrow')))) === J(['スズキ部品', 'MW']));
  t('  窓はダッシュボードより手前に出る', await page.evaluate(() => { const m = document.querySelector('[data-bpnvenmodal]'); const b = m.querySelector('[data-bpnvensave]').getBoundingClientRect(); const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!e && !!e.closest('[data-bpnvenmodal]'); }));
  await page.fill('[data-bpnvennew]', 'みほんガラス'); await page.click('[data-bpnvenadd]'); await W(200);
  await page.evaluate(() => { const b = [...document.querySelectorAll('[data-bpnvenhist]')].find(e => e.getAttribute('data-bpnvenhist') === 'みほん塗装'); if (b) b.click(); }); await W(200);
  await page.evaluate(() => { const b = [...document.querySelectorAll('[data-bpnvendel]')].find(e => e.getAttribute('data-bpnvendel') === 'MW'); if (b) b.click(); }); await W(200);
  t('  足す・前に入れた名前から足す・消す（窓の中）', J(await page.evaluate(() => [...document.querySelectorAll('[data-bpnvenrow]')].map(e => e.getAttribute('data-bpnvenrow')))) === J(['スズキ部品', 'みほんガラス', 'みほん塗装']));
  t('★「✓ 保存する」を押すまで1文字も書かない', (await get('bpven')) == null);
  await page.fill('[data-bpnvennew]', 'みほんレッカー');
  await page.click('[data-bpnvensave]'); await W(1200);
  t('★保存すると全員ぶんの並び（bpven）に入る（「追加」の押し忘れも拾う）・窓が閉じる', J(await get('bpven')) === J(['スズキ部品', 'みほんガラス', 'みほん塗装', 'みほんレッカー']) && !(await page.$('[data-bpnvenmodal]')), await get('bpven'));
  await page.click(fld(ID1 + ':p:2:w')); await W(300);
  sg = await suggs();
  t('  クイックボタンが新しい並びになる（消した MW は出ない・前に入れた名前は後ろに）', J(sg.slice(0, 4)) === J(['スズキ部品', 'みほんガラス', 'みほん塗装', 'みほんレッカー']) && sg.indexOf('MW') < 0 && sg.indexOf('みほん部品商会') >= 4, sg);
  await down('[data-bpnsugg] [data-bpngear]'); await W(500);
  await page.evaluate(() => { const b = document.querySelector('[data-bpnvendel]'); if (b) b.click(); }); await W(200);
  await page.click('[data-bpnvencancel]'); await W(600);
  t('  「やめる」は何も書かない', J(await get('bpven')) === J(['スズキ部品', 'みほんガラス', 'みほん塗装', 'みほんレッカー']) && !(await page.$('[data-bpnvenmodal]')));
  t('  編集の窓を開け閉めしても、ダッシュボード・管理表は閉じない', !!(await page.$('[data-bpnpage]')));
  if (process.env.SHOT4) { await page.click(fld(ID1 + ':p:2:w')); await W(400); await page.screenshot({ path: process.env.SHOT4 }); console.log('  （画面写真：' + process.env.SHOT4 + '）'); await page.keyboard.press('Escape'); await page.keyboard.press('Tab'); await W(300); }
  // 後ろの検査（合計）のために、足した2件目を消しておく
  await type(ID1 + ':p:1:a', ''); await type(ID1 + ':p:1:w', '');
  r = await rowH('09:00');
  t('  （片づけ）足した2件目を消す → 粗利 132,000', r.bpn.parts.length === 1 && (await q('[data-bpnara="' + ID1 + '"]')) === '132,000', r.bpn.parts);

  head('④-3 案件内容をボタンで選ぶ（鈑金の詳細＝予約カードと同じ所に入る）');
  const rowBefore = await rowH('09:00');
  await page.click('[data-bpnankbtn="' + ID1 + '"]'); await W(400);
  const ank = await page.evaluate(id => [...document.querySelectorAll('[data-bpnankpop] [data-bpnankpick]')].map(e => [e.getAttribute('data-bpnankpick').slice(id.length + 1), e.getAttribute('data-bpnankon'), e.innerText.trim()]), ID1);
  t('★案件のマスを押すとボタンが6つ出る・いまの案件（対物100）に ✓', J(ank.map(x => x[0])) === J(['s0', 's5', 's10', 't100', 'tso', 'j']) && J(ank.map(x => x[1])) === J(['0', '0', '0', '1', '0', '0']) && /車両保険・免責なし/.test(ank[0][2]) && /免責5万/.test(ank[1][2]) && /免責10万/.test(ank[2][2]) && /対物100（相手の過失100%）/.test(ank[3][2]) && /双方過失あり/.test(ank[4][2]) && /実費払い/.test(ank[5][2]), ank);
  if (process.env.SHOT5) { await page.screenshot({ path: process.env.SHOT5 }); console.log('  （画面写真：' + process.env.SHOT5 + '）'); }
  await page.mouse.click(700, 120); await W(400);
  t('  外を押すと閉じる（何も書かない）', !(await page.$('[data-bpnankpop]')) && J(await rowH('09:00')) === J(rowBefore));
  await page.click('[data-bpnankbtn="' + ID1 + '"]'); await W(300);
  await page.click('[data-bpnankpick="' + ID1 + ':tso"]'); await W(1000);
  r = await rowH('09:00');
  t('★「対物・双方過失あり」→ 予約の鈑金の詳細に入る（双方過失＝入）。保険会社・対物免責はそのまま', J(r.bp) === J({ anken: 'taibutsu', hoken: 'みほん損害保険', menseki: '5', souhou: true }) && (await qa(ID1)) === '対物・双方過失・免責5万' && !(await page.$('[data-bpnankpop]')), r.bp);
  t('★その予約のほかの項目（入金・粗利も）は1文字も変わらない・ほかの予約も変わらない', (() => { const a = { ...r }, b = { ...rowBefore }; delete a.bp; delete b.bp; return J(a) === J(b); })() && J(H = await get('honten-sched')) && J(H[T0]['10:00']) === J(RQ) && J(H[T0]['11:00']) === J(RX));
  t('  免責代は変わらない（50,000）', (await qamt('[data-bpnamt="' + ID1 + ':1"]')) === '50,000');
  await page.click('[data-bpnankbtn="' + ID1 + '"]'); await W(300);
  await page.click('[data-bpnankpick="' + ID1 + ':t100"]'); await W(1000);
  r = await rowH('09:00');
  t('★「対物100」に戻す → 双方過失が外れ、はじめと同じ中身に戻る', J(r.bp) === J(R1.bp) && (await qa(ID1)) === '対物100・免責5万', r.bp);
  // 車両保険（三田店の予約）
  await page.click('[data-bpnankbtn="' + ID3 + '"]'); await W(300);
  await page.click('[data-bpnankpick="' + ID3 + ':s0"]'); await W(1000);
  let r3 = ((await get('sanda-sched'))[T0] || {})['09:00'];
  t('★車両保険・免責なし → 免責が空になり、免責代の行が消える（三田店の入れ物に入る）', J(r3.bp) === J({ anken: 'sharyo', hoken: 'みほん海上保険' }) && (await qamt('[data-bpnamt="' + ID3 + ':1"]')) === '' && (await qa(ID3)) === '車両保険・免責なし', r3.bp);
  await page.click('[data-bpnankbtn="' + ID3 + '"]'); await W(300);
  await page.click('[data-bpnankpick="' + ID3 + ':s5"]'); await W(1000);
  r3 = ((await get('sanda-sched'))[T0] || {})['09:00'];
  t('  車両保険・免責5万 → 免責代 50,000', r3.bp.menseki === '5' && (await qamt('[data-bpnamt="' + ID3 + ':1"]')) === '50,000', r3.bp);
  await page.click('[data-bpnankbtn="' + ID3 + '"]'); await W(300);
  await page.click('[data-bpnankpick="' + ID3 + ':s10"]'); await W(1000);
  r3 = ((await get('sanda-sched'))[T0] || {})['09:00'];
  t('  車両保険・免責10万 → はじめと同じ中身に戻る・ほかの項目は変わらない', J(r3) === J(R3) && (await qamt('[data-bpnamt="' + ID3 + ':1"]')) === '100,000', r3);
  const h2 = J((await get('honten-sched'))[T0]['13:00']);
  await page.click('[data-bpnankbtn="' + ID2 + '"]'); await W(300);
  await page.click('[data-bpnankpick="' + ID2 + ':j"]'); await W(800);
  t('  いまと同じ案件を押しても何も書かない', J((await get('honten-sched'))[T0]['13:00']) === h2 && !(await page.$('[data-bpnbusy]')));
  await W(900);
  t('  画面の保存中・失敗の知らせが残っていない', !(await page.$('[data-bpnbusy]')));
  // 三田店
  await type(ID3 + ':kyo', '200000');
  const S1 = await get('sanda-sched');
  t('★三田店の予約に打つと、三田店の入れ物にだけ入る（本店は変わらない）', S1[T0]['09:00'].bpn.kyo === 200000 && (await qamt('[data-bpnamt="' + ID3 + ':0"]')) === '100,000' && J((await get('honten-sched'))[T0]['13:00']) === J(R2), S1[T0]['09:00'].bpn);
  // 合計
  const tot = await page.evaluate(() => { const o = {}; document.querySelectorAll('[data-bpntotrow]').forEach(tr => { o[tr.getAttribute('data-bpntotrow')] = [...tr.children].map(td => td.innerText.trim()); }); return o; });
  //   本店：協定 165000+88000=253000・部品 33000+20000=53000・粗利 200000・レンタカー 22000 ／ 三田店：協定 200000・粗利 200000
  t('★下の合計（店ごと・両店・税抜）', tot.honten && tot.honten[1] === '2 件' && tot.honten[2] === '53,000' && tot.honten[3] === '253,000' && tot.honten[4] === '200,000' && tot.honten[6] === '22,000' && tot.sanda[4] === '200,000' && tot.all[4] === '400,000' && tot.all[8] === '422,000' && tot.net[8] === '383,636', tot);
  t('上のタイル：件数 3件・作業粗利 400,000 円', /3 件/.test(await q('[data-bpntile="n"]')) && /400,000 円/.test(await q('[data-bpntile="ara"]')), [await q('[data-bpntile="n"]'), await q('[data-bpntile="ara"]')]);
  const lay = () => page.evaluate(() => { const R = s => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : null; };
    const tiles = [...document.querySelectorAll('[data-bpntile]')].map(e => Math.round(e.getBoundingClientRect().top)), box = R('[data-bpnbox]'), bar = R('[data-lhbar="bpn"]'), th = R('[data-bpntable] thead th'), bx = document.querySelector('[data-bpnbox]'), br = document.querySelector('[data-lhbar="bpn"]');
    return { n: tiles.length, rows: [...new Set(tiles)].length, tileH: Math.round(R('[data-bpntile]').height), thTop: Math.round(th.top), boxBottom: Math.round(box.bottom), barTop: bar ? Math.round(bar.top) : -1, barBottom: bar ? Math.round(bar.bottom) : -1, barShown: !!br && getComputedStyle(br).display !== 'none', barW: bar ? Math.round(bar.width) : 0, boxW: Math.round(box.width), vh: window.innerHeight, fix: bx.classList.contains('fix-hscroll'), wide: bx.scrollWidth - bx.clientWidth }; });
  const lay19 = await lay();
  t('★金額の枠は7つが1行（高さ 34px まで）', lay19.n === 7 && lay19.rows === 1 && lay19.tileH <= 34, lay19);
  // 横に長い表：№ の列（状態の色・数）は、横へ送っても左に残る
  await page.setViewportSize({ width: 1366, height: 768 }); await W(700);
  const lay13 = await lay();
  t('★ふつうの PC（1366×768）でも金額の枠は1行・表の見出しは上から 230px までに来る（前は 約430px）', lay13.rows === 1 && lay13.thTop <= 230, lay13);
  t('★左右スクロールのバーが、いつも画面の中に出ている（表のすぐ下・表と同じ幅・表の中のもとのバーは出さない）', lay13.barShown && lay13.fix && lay13.wide > 100 && lay13.barBottom <= lay13.vh && lay13.barTop >= lay13.boxBottom - 2 && lay13.barTop <= lay13.boxBottom + 6 && Math.abs(lay13.barW - lay13.boxW) <= 4, lay13);
  const hb = await page.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); const bx = document.querySelector('[data-bpnbox]'), br = document.querySelector('[data-lhbar="bpn"]'); br.scrollLeft = 240; await W(300); const a = bx.scrollLeft; bx.scrollLeft = 80; await W(300); const b = br.scrollLeft; br.scrollLeft = 999999; await W(300); const c = bx.scrollLeft, mx = bx.scrollWidth - bx.clientWidth; bx.scrollLeft = 0; await W(200); return { a, b, c, mx }; });
  t('  バーを動かすと表が同じだけ動く／表を動かすとバーが合わせる／端まで行ける', Math.abs(hb.a - 240) <= 2 && Math.abs(hb.b - 80) <= 2 && Math.abs(hb.c - hb.mx) <= 2, hb);
  const stick = await page.evaluate(id => { const box = document.querySelector('[data-bpnbox]'); box.scrollLeft = 0; const wide = box.scrollWidth - box.clientWidth; box.scrollLeft = 99999;
    const b = box.getBoundingClientRect(), n = document.querySelector('[data-bpnno="' + id + '"]').getBoundingClientRect(), th = document.querySelector('[data-bpntable] thead th').getBoundingClientRect(), sn = document.querySelector('[data-bpnstorename]').getBoundingClientRect(), nm = document.querySelector('[data-bpnname="' + id + '"]').getBoundingClientRect();
    const nn = document.querySelector('[data-bpnnoname="' + id + '"]'), nr = nn.getBoundingClientRect();
    return { nn: nn.innerText.trim(), nnIn: nr.left >= b.left && nr.right <= b.left + 110, wide, sl: box.scrollLeft, no: Math.round(n.left - b.left), th: Math.round(th.left - b.left), sn: Math.round(sn.left - b.left), nmStay: nm.left >= b.left + 80 && nm.right <= b.right - 200 }; }, ID1);
  // ★v3.182.0：入庫・出庫・名前・車名も左に固定した（ユーザー指示）＝名前の列は流れていかない。くわしくは bp_goto_test.js の ⑤
  t('★ふつうの PC の幅（1366）では表が横に長い → 横へ送っても、№ の列・見出しの №・店の名前・名前の列は左に残る', stick.wide > 100 && stick.sl > 100 && Math.abs(stick.no) <= 2 && Math.abs(stick.th) <= 2 && stick.sn >= 0 && stick.sn < 30 && stick.nmStay, stick);
  t('  名前の列が見えなくなっても、№ のマスにお名前が出ている', stick.nn === '鈑金　一郎' && stick.nnIn, stick);
  if (process.env.SHOT2) { await page.screenshot({ path: process.env.SHOT2 }); console.log('  （画面写真：' + process.env.SHOT2 + '）'); }
  await page.evaluate(() => { document.querySelector('[data-bpnbox]').scrollLeft = 0; });
  if (process.env.SHOT3) { await page.screenshot({ path: process.env.SHOT3 }); }
  await page.setViewportSize({ width: 1900, height: 1000 }); await W(400);
  await page.evaluate(() => { document.querySelector('[data-bpnbox]').scrollLeft = 0; });
  if (process.env.DUMPC) console.log('  色：' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-bpnline]')].slice(0, 5).map(e => [e.getAttribute('data-bpnline').slice(-1), e.getAttribute('data-bpnls'), e.getAttribute('data-bpnlds'), getComputedStyle(e).backgroundColor, e.getAttribute('style')]))));
  console.log('  （幅1900 での表のはみ出し：' + (await page.evaluate(() => { const b = document.querySelector('[data-bpnbox]'); return b.scrollWidth - b.clientWidth; })) + 'px）');
  if (process.env.SHOT) { await page.screenshot({ path: process.env.SHOT }); console.log('  （画面写真：' + process.env.SHOT + '）'); }
  // しぼる・店・月
  await page.click('[data-bpnfilt="kei"]'); await W(400);
  let nm = await page.evaluate(() => [...document.querySelectorAll('[data-bpnname]')].map(e => e.innerText.trim()));
  t('しぼる「経理へ まだ」→ 入金済みで渡していない行のある予約だけ', J(nm) === J(['鈑金　一郎', '鈑金　二郎']), nm);
  await page.click('[data-bpnfilt="wait"]'); await W(400);
  nm = await page.evaluate(() => [...document.querySelectorAll('[data-bpnname]')].map(e => e.innerText.trim()));
  t('しぼる「入金待ち」', J(nm) === J(['鈑金　一郎', '鈑金　三郎']), nm);
  await page.click('[data-bpnfilt="all"]'); await page.click('[data-bpnstorebtn="sanda"]'); await W(400);
  nm = await page.evaluate(() => [...document.querySelectorAll('[data-bpnname]')].map(e => e.innerText.trim()));
  t('店を三田店だけに', J(nm) === J(['鈑金　三郎']) && !(await page.$('[data-bpnstore="honten"]')), nm);
  await page.click('[data-bpnstorebtn="all"]'); await page.click('[data-bpnnav="1"]'); await W(400);
  t('次の月へ → その月の予約は無い', (await page.evaluate(() => document.querySelectorAll('[data-bpnname]').length)) === 0 && /この月の鈑金塗装の予約はありません/.test(await q('[data-bpntable]')));
  await page.click('[data-bpnnav="-1"]'); await W(400);
  t('前の月で戻る', (await page.evaluate(() => document.querySelectorAll('[data-bpnname]').length)) === 3);

  head('④-6 入金日の欄を押すとカレンダーが出る（v3.176.0）');
  {
    const K = ID3 + ':l:1:d', FIRST = iso(new Date(D0.getFullYear(), D0.getMonth(), 1)), PREV = new Date(D0.getFullYear(), D0.getMonth() - 1, 1);
    const s3 = async () => ((await get('sanda-sched'))[T0] || {})['09:00'];
    const calInfo = () => page.evaluate(k => { const c = document.querySelector('[data-bpncal]'); if (!c) return null; const r = c.getBoundingClientRect(), b = document.querySelector('[data-bpnbox]').getBoundingClientRect(), i = [...document.querySelectorAll('input[data-bpnk]')].find(e => e.getAttribute('data-bpnk') === k).getBoundingClientRect();
      return { key: c.getAttribute('data-bpncal'), mon: c.querySelector('[data-bpncalmon]').getAttribute('data-bpncalmon'), days: c.querySelectorAll('[data-bpncalday]').length, now: (c.querySelector('[data-bpncalnow]') || { getAttribute: () => '' }).getAttribute('data-bpncalday'), sel: (c.querySelector('[data-bpncalsel]') || { getAttribute: () => '' }).getAttribute('data-bpncalday'),
        clr: !!c.querySelector('[data-bpncalclr]'), inBox: r.top >= b.top && r.bottom <= b.bottom + 1 && r.left >= b.left && r.right <= b.right + 1, up: r.bottom <= i.top + 1, w: Math.round(r.width), h: Math.round(r.height), sel0: c.querySelectorAll('select,input').length }; }, K);
    const before3 = J((await s3()).bpn);
    t('はじめは出ていない・三郎の免責代は入金日が空', !(await page.$('[data-bpncal]')) && (await page.inputValue(fld(K))) === '');
    await page.click(fld(K)); await W(400);
    let c = await calInfo();
    const daysInMon = new Date(D0.getFullYear(), D0.getMonth() + 1, 0).getDate();
    t('★入金日の欄を押す → その欄のカレンダーが出る（きょうの月・きょうに印・日にちの数が合う）', c && c.key === K && c.mon === D0.getFullYear() + '-' + (D0.getMonth() + 1) && c.days === daysInMon && c.now === TODAY && !c.sel && !c.clr && c.sel0 === 0, c);
    t('  表の入れ物の中に収まる（下に入らない行では上へ出る）・見積もった大きさどおり', c && c.inBox && c.up && c.w === 232 && c.h <= 262, c);
    t('  出しただけでは何も書かない', J((await s3()).bpn) === before3);
    if (process.env.SHOT6) { await page.screenshot({ path: process.env.SHOT6 }); console.log('  （画面写真：' + process.env.SHOT6 + '）'); }
    await page.click('[data-bpncalnav="prev"]'); await W(300);
    c = await calInfo();
    t('  ‹ で前の月（欄にいるまま・カレンダーは閉じない）', c && c.mon === PREV.getFullYear() + '-' + (PREV.getMonth() + 1) && (await page.evaluate(k => document.activeElement && document.activeElement.getAttribute('data-bpnk') === k, K)), c);
    await page.click('[data-bpncalnav="next"]'); await W(300);
    await page.click('[data-bpncalday="' + FIRST + '"]'); await W(900);
    let r3 = await s3();
    t('★日を押す → その日で保存されてカレンダーが閉じる・行が黄から白へ', r3.bpn.ln && r3.bpn.ln[1] && r3.bpn.ln[1].d === FIRST && !(await page.$('[data-bpncal]')) && (await ls(ID3, 1)) === 'paid' && (await page.inputValue(fld(K))) !== '', [r3.bpn.ln, await page.inputValue(fld(K))]);
    t('  ほかの行（鈑金修理代）は変わらない', !(r3.bpn.ln[0] && r3.bpn.ln[0].d) && (await ls(ID3, 0)) === 'wait', r3.bpn.ln);
    await page.click(fld(K)); await W(400);
    c = await calInfo();
    t('  もう一度押す → 入っている日に印・「空にする」が出る', c && c.sel === FIRST && c.clr, c);
    await page.keyboard.press('Escape'); await W(400);
    t('  Esc で閉じる（中身はそのまま）', !(await page.$('[data-bpncal]')) && (await s3()).bpn.ln[1].d === FIRST);
    await page.click(fld(K)); await W(300); await page.click('[data-bpncaltoday]'); await W(900);
    r3 = await s3();
    t('  カレンダーの「今日」→ きょうの日付', r3.bpn.ln[1].d === TODAY, r3.bpn.ln);
    await page.click(fld(K)); await W(300); await page.click('[data-bpncalclr]'); await W(900);
    r3 = await s3();
    t('★「空にする」→ 入金日が消えて、行が黄に戻る（はじめと同じ中身）', J(r3.bpn) === before3 && (await ls(ID3, 1)) === 'wait' && (await page.inputValue(fld(K))) === '', r3.bpn);
    await page.click(fld(K)); await W(300); await page.keyboard.type('1/5'); await W(200);
    t('  カレンダーが出ていても、手で打てる（打っている間もカレンダーは出たまま）', (await page.inputValue(fld(K))) === '1/5' && !!(await page.$('[data-bpncal]')));
    await page.keyboard.press('Escape'); await W(400);
    t('  Esc で打ちかけをやめる → 何も書かない', J((await s3()).bpn) === before3 && (await page.inputValue(fld(K))) === '');
    t('  金額・支払者の欄ではカレンダーは出ない', await (async () => { await page.click(fld(ID3 + ':kyo')); await W(300); const a = !(await page.$('[data-bpncal]')); await page.keyboard.press('Escape'); await W(300); return a; })());
  }

  head('④-7 画面の最大化（管理表のページだけ・v3.176.0）');
  {
    const fsInfo = () => page.evaluate(() => { const b = document.querySelector('[data-dashfs]'), x = document.querySelector('[data-dashbox]'), r = x.getBoundingClientRect(), bk = document.querySelector('[data-dashback]'), cl = document.querySelector('[data-dashclose]');
      return { btn: b ? b.getAttribute('data-dashfs') : null, txt: b ? b.innerText.trim() : '', box: x.getAttribute('data-dashbox'), w: Math.round(r.width), h: Math.round(r.height), vw: window.innerWidth, vh: window.innerHeight, fs: !!document.fullscreenElement, root: document.fullscreenElement === document.documentElement,
        order: b && bk && cl ? (b.getBoundingClientRect().right <= bk.getBoundingClientRect().left && bk.getBoundingClientRect().right <= cl.getBoundingClientRect().left) : false }; });
    let f = await fsInfo();
    t('★見出しの右に「最大化」のボタン（戻る・✕ の左）。はじめはふつうの大きさ', f.btn === '0' && /最大化/.test(f.txt) && f.box === 'win' && f.order && f.w < f.vw, f);
    await page.click('[data-dashfs]'); await W(900);
    f = await fsInfo();
    t('  押しても落ちない', !!(await page.$('[data-bpnpage]')), errs);
    if (f.fs) {
      t('★押す → ページ全体が全画面・ダッシュボードの箱が画面いっぱい・ボタンは「元に戻す」', f.root && f.btn === '1' && /元に戻す/.test(f.txt) && f.box === 'max' && f.w === f.vw && f.h === f.vh, f);
      const lf = await page.evaluate(() => { const b = document.querySelector('[data-bpnbox]').getBoundingClientRect(), h = document.querySelector('[data-lhbar="bpn"]').getBoundingClientRect(); return { top: Math.round(b.top), max: parseInt(document.querySelector('[data-bpnbox]').style.maxHeight, 10) || 0, barBottom: Math.round(h.bottom), vh: window.innerHeight }; });
      t('  広げた後も、表の入れ物は画面の下の端まで使える（測り直している）・左右スクロールのバーは画面の中', lf.barBottom <= lf.vh && lf.top + lf.max <= lf.vh && lf.top + lf.max >= lf.vh - 90, lf);   // 下に残るのは 入れ物の下の余白（約40px）＋バーの場所（32px）
      await page.click(fld(ID1 + ':p:0:w')); await W(400); await page.evaluate(() => { const g = document.querySelector('[data-bpngear]'); g.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); }); await W(600);
      const vm = await page.evaluate(() => { const m = document.querySelector('[data-bpnvenmodal]'); if (!m) return null; const r = m.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { seen: !!e && m.contains(e), fs: !!document.fullscreenElement }; });
      t('★広げたままでも「⚙ 編集」の窓（body のすぐ下に出す窓）が見える', vm && vm.seen && vm.fs, vm);
      await page.evaluate(() => { const c = document.querySelector('[data-bpnvencancel]') || [...document.querySelectorAll('[data-bpnvenmodal] button')].find(b => /やめる|閉じる|キャンセル|✕/.test(b.innerText)); c && c.click(); }); await W(500);
      if (process.env.SHOT7) { await page.screenshot({ path: process.env.SHOT7 }); console.log('  （画面写真：' + process.env.SHOT7 + '）'); }
      await page.click('[data-dashfs]'); await W(900);
      f = await fsInfo();
      t('  もう一度押す → 元の大きさ', !f.fs && f.btn === '0' && f.box === 'win' && f.w < f.vw, f);
      await page.click('[data-dashfs]'); await W(900);
      await page.click('[data-dashback]'); await W(900);
      const out = await page.evaluate(() => ({ fs: !!document.fullscreenElement, btn: !!document.querySelector('[data-dashfs]'), box: document.querySelector('[data-dashbox]').getAttribute('data-dashbox'), home: !!document.querySelector('[data-dashtile="bpn"]') }));
      t('★広げたまま「ダッシュボードに戻る」→ 全画面は元に戻る・入口の画面に最大化のボタンは無い', !out.fs && !out.btn && out.box === 'win' && out.home, out);
    } else {
      console.log('  （この検査用ブラウザは全画面にならない＝広げた後の見え方は飛ばす）');
      await page.click('[data-dashback]'); await W(900);
      t('  入口の画面に最大化のボタンは無い', !(await page.$('[data-dashfs]')) && !!(await page.$('[data-dashtile="bpn"]')));
    }
    await page.click('[data-dashtile="bpn"]'); await W(1200);
    t('  管理表へ入り直す → 3件そのまま・ふつうの大きさ', (await page.evaluate(() => document.querySelectorAll('[data-bpnname]').length)) === 3 && (await attr('[data-dashbox]', 'data-dashbox')) === 'win' && (await attr('[data-dashfs]', 'data-dashfs')) === '0');
  }

  head('⑤ 保管箱にある日の予約も直せる（先に箱から出る）');
  t('箱の中の日は、まだ箱にある', !!(await get('honten-sched-arch-index')).days[T40] && !(await get('honten-sched'))[T40]);
  await page.click('[data-bpntodo]'); await W(300);
  await page.click('[data-bpnoldrow="' + IDOLD + '"]'); await W(900);
  t('一覧の行を押すと、その月が開いて予約が出る（窓は閉じる）', (await attr('[data-bpnym]', 'data-bpnym')) === iso(D38).slice(0, 7) && !!(await page.$('[data-bpnname="' + IDOLD + '"]')), await attr('[data-bpnym]', 'data-bpnym'));
  t('  箱の中の予約の中身（協定額 110,000）が読めている', (await page.inputValue(fld(IDOLD + ':kyo'))) === '110,000');
  const nd2 = dialogs.length;
  await type(IDOLD + ':dai', '5000');
  const boxOk = await page.waitForFunction(([k, d]) => { const h = window.__fakeFb.get(k) || {}; return !!(h[d] && h[d]['09:00'] && h[d]['09:00'].bpn && h[d]['09:00'].bpn.dai === 5000); }, [STOR + 'honten-sched', T40], { timeout: 20000 }).then(() => true).catch(() => false);
  const H40 = (await get('honten-sched'))[T40] || {};
  t('★★代車費用を打つと、その日が箱から出て、そこへ保存される', boxOk && H40['09:00'] && H40['09:00'].bpn.dai === 5000 && H40['09:00'].bpn.kyo === 110000, H40['09:00'] && H40['09:00'].bpn);
  t('★★その日のほかの予約・その予約のほかの項目は欠けていない', !!H40['10:00'] && H40['10:00'].name === '整備　古子' && (() => { const a = { ...(H40['09:00'] || {}) }; delete a.bpn; const b = { ...ROLD }; delete b.bpn; return J(a) === J(b); })(), H40);
  t('  索引からその日が外れた（箱と二重になっていない）', !(T40 in (await get('honten-sched-arch-index')).days));
  t('  「もう一度 操作してください」の知らせは出ない（黙って出して、そのまま保存）', dialogs.length === nd2, dialogs.slice(nd2));
  await W(1200);
  t('  画面の保存中・失敗の知らせが残っていない', !(await page.$('[data-bpnbusy]')));

  head('⑥ 予約カード（PC）を保存しても、管理表で入れた分は消えない');
  await page.click('[data-bpnnav="1"]').catch(() => {}); await W(300);
  for (let i = 0; i < 3 && (await attr('[data-bpnym]', 'data-bpnym')) !== YM; i++) { await page.click('[data-bpnnav="1"]'); await W(300); }
  const bpnBefore = J((await rowH('09:00')).bpn);
  // ★v3.182.0：「📅 予約へ」は、ふつうはスケジュールを別のタブで開く（bp_goto_test.js が見る）。ここでは別タブを開けない形にして、同じタブで移る方を通す（この先の検査が同じタブで続くため）
  await page.evaluate(() => { window.open = () => null; });
  await page.click('[data-bpngo="' + ID1 + '"]'); await W(1500);
  t('「📅 予約へ」（別タブを開けない時）→ ダッシュボードが閉じて、その日のスケジュールが出る', !(await page.$('[data-dash]')) && /鈑金　一郎/.test(await page.evaluate(() => document.body.innerText)));
  const openRow = async nm => { await page.evaluate(c => { const r = [...document.querySelectorAll('tr')].find(x => !x.hasAttribute('data-cxband') && x.innerText.indexOf(c) >= 0 && x.offsetParent !== null); if (!r) return; const tds = [...r.querySelectorAll('td')]; const td = tds.find(e => getComputedStyle(e).cursor === 'pointer' && e.innerText.indexOf('様') >= 0) || tds.find(e => e.innerText.indexOf('様') >= 0) || tds[1]; if (td) td.click(); }, nm); await W(1300); return page.evaluate(() => !!document.querySelector('.booking-modal-inner')); };
  const saveCard = async () => { await page.evaluate(() => { const b = [...document.querySelectorAll('.booking-modal-inner button')].find(e => /予約確定/.test(e.innerText) && e.offsetParent !== null); if (b) b.click(); }); await W(3000); };
  t('予約カードが開く', await openRow('ハスラー'));
  // カードを開いたまま、別の所（管理表）で入金を足した、という形を作る
  await page.evaluate(([d]) => window.__hubSchedSet.honten(prev => { const day = { ...prev[d] }; day['09:00'] = { ...day['09:00'], bpn: { ...day['09:00'].bpn, rek: 7700 } }; return { ...prev, [d]: day }; }), [T0]);
  await W(600);
  await saveCard();
  r = await rowH('09:00');
  t('★カードを保存した（id が新しくなった）', !!r && r.id !== 1001 && r.at === 1001, r && [r.id, r.at]);
  t('★★管理表で入れた分はそのまま。カードを開いている間に足した分（レッカー代 7,700）も残る', !!r && r.bpn && r.bpn.rek === 7700 && J({ ...r.bpn, rek: undefined }) === J({ ...JSON.parse(bpnBefore), rek: undefined }), r && r.bpn);
  t('JSエラーなし（PC）', errs.length === 0, errs.slice(0, 3));

  head('⑧ 操作履歴に読める言葉で出る');
  const opKeys = await page.evaluate(stor => window.__fakeFb.keys ? window.__fakeFb.keys().filter(k => k.indexOf(stor + 'oplog-') === 0) : [], STOR).catch(() => []);
  const opKey = 'oplog-' + T0;
  const op = await get(opKey);
  const mods = ((op && op.e) || []).filter(x => (x.c || []).some(c => c.o === 'mod' && c.a && 'bpn' in c.a));
  t('★管理表の保存が操作履歴に残っている（変わった項目＝bpn）', mods.length >= 3, { keys: opKeys.slice(0, 3), n: ((op && op.e) || []).length, mods: mods.length });
  await login('?dash=1');
  await page.click('[data-dashtile="oplog"]'); await W(2500);
  const opTxt = await page.evaluate(() => document.body.innerText);
  t('操作履歴の画面に、鈑金のお名前の行が出る', /鈑金　一郎|鈑金 一郎/.test(opTxt));
  await page.evaluate(() => { const rows = [...document.querySelectorAll('[data-oprow]')]; const r0 = rows.find(e => /鈑金.?一郎/.test(e.innerText)); if (r0) r0.click(); });
  await W(800);
  const opTxt2 = await page.evaluate(() => document.body.innerText);
  t('★中身に「鈑金の入金・粗利」と、読める言葉（協定額◯円 など）で出る。英字の名前（bpn・kyo）は出ない', /鈑金の入金・粗利/.test(opTxt2) && /協定額[0-9,]+円/.test(opTxt2) && !/\bbpn\b|"kyo"/.test(opTxt2), opTxt2.match(/鈑金の入金[^\n]{0,120}/));
  const modsBp = ((op && op.e) || []).filter(x => (x.c || []).some(c => c.o === 'mod' && c.a && 'bp' in c.a));
  t('★案件のボタンの保存も操作履歴に残っている（変わった項目＝鈑金の詳細）', modsBp.length >= 2, modsBp.length);
  const venOp = ((op && op.e) || []).filter(x => /bpven$/.test(x.k || ''));
  t('  部品・外注先のボタンの並びの保存も残っている', venOp.length >= 1, venOp.length);
  await ctx.close();

  head('⑦ スマホで開いて保存しても、bpn は消えない');
  const BPN0 = { parts: [{ w: 'みほん塗装', a: 33000 }], kyo: 165000, ren: 22000, ln: { 0: { k: '振込', d: TODAY, p: 'みほん損害保険', s: 2, e: TODAY }, 1: { s: 1 }, 3: { d: TODAY, s: 2 } }, biko: 'メモ' };
  const seedSp = Object.assign({}, BASE, { [STOR + 'honten-sched']: { [T0]: { '10:00': { ...R1, loaner: '', loanerId: undefined, deliveryDate: '', bpn: BPN0 } } }, [STOR + 'honten-lres']: {} });
  const ctx2 = await mkCtx(seedSp, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const spg = await ctx2.newPage(); const errs2 = []; spg.on('pageerror', e => errs2.push(String(e))); spg.on('dialog', async d => { await d.accept().catch(() => {}); });
  const seeText = async (s, ms = 25000) => { try { await spg.waitForFunction(x => document.body.innerText.includes(x), s, { timeout: ms }); return true; } catch (e) { return false; } };
  await spg.goto('http://localhost:' + PORT + '/mobile.html', { waitUntil: 'domcontentloaded' });
  await seeText('検査　太郎'); await spg.evaluate(x => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes(x) && e.offsetParent !== null); if (b) b.click(); }, '検査　太郎');
  await seeText('カレンダー');
  await spg.evaluate(() => { const d = [...document.querySelectorAll('div')].filter(e => e.innerText.trim() === 'スケジュール' && e.offsetParent !== null); if (d.length) (d[d.length - 1].parentElement || d[0]).click(); });
  await spg.waitForTimeout(1800);
  await spg.getByText('鈑金', { exact: false }).last().click({ timeout: 8000 }).catch(() => {});
  await spg.waitForTimeout(1200);
  const typed = await spg.evaluate(val => {
    const lab = [...document.querySelectorAll('label')].find(e => /^電話/.test(e.innerText.trim()) && e.offsetParent !== null);
    const inp = lab && lab.parentElement && lab.parentElement.querySelector('input'); if (!inp) return false;
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(inp, val); inp.dispatchEvent(new Event('input', { bubbles: true })); return true;
  }, '078-999-0000');
  t('スマホで鈑金の予約カードが開き、電話を直せる', typed);
  await spg.waitForTimeout(300);
  await spg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => /予約確定|保存/.test(e.innerText) && e.offsetParent !== null); if (b) b.click(); });
  await spg.waitForTimeout(3500);
  const spRow = await spg.evaluate(([s, d]) => { const day = (window.__fakeFb.get(s + 'honten-sched') || {})[d] || {}; for (const k in day) if (day[k] && String(day[k].name || '').indexOf('鈑金') >= 0) return day[k]; return null; }, [STOR, T0]);
  t('スマホの保存が通った（電話が変わっている）', !!spRow && spRow.phone === '078-999-0000', spRow);
  t('★★bpn は1文字も変わらずに残っている（伝票の段の印も）', !!spRow && J(spRow.bpn) === J(BPN0), spRow && spRow.bpn);
  t('JSエラーなし（スマホ）', errs2.length === 0, errs2.slice(0, 3));
  await ctx2.close();

  await browser.close(); server.close();
  console.log(NL + '結果: ' + pass + ' 件 OK / ' + fail + ' 件 NG');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

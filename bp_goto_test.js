// bp_goto_test.js ── 「その予約の行まで送る」と、管理表の見た目の詰め（v3.182.0・2026-12-27）
//   見ること：① 管理表の「📅 予約へ」：スケジュールを【別のタブ】で開く（管理表は残る）・その予約の行が画面の中に見えている・数秒 光る
//             ② スケジュールのタブが無い時：新しいタブで開く（アドレスの印は受け取ったら消す）
//             ③ 重ねて出したダッシュボード（別タブを開けない時）：同じタブで移って、行まで送る
//             ④ 全体検索：車検・整備の行を選ぶと、その行まで送る（朝の所で止まらない）
//             ⑤ 管理表：左の列（№・入庫・出庫・名前・車名）は横へ送っても残る／ナンバーは2行／お名前の（株）／金額の欄は狭く・長い数字で広がる
//   本物の画面（index_dev.html）を、にせの firebase の上で動かす。お名前・金額はすべて架空。日付は「きょう」から数える。
//   実行: node bp_goto_test.js      SHOT=<保存先.png>（スケジュールで光っている行）・SHOT2=<保存先.png>（管理表を右へ送った所）
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const DIR = __dirname, PORT = 8614, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10);
const HTML = process.env.HTML || path.join(DIR, 'index_dev.html');
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 620)); } };
const head = s => console.log(NL + '■ ' + s);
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
const dk = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const D0 = now, T0 = dk(D0), TODAY = iso(D0);
// 同じ月の中の別の日（月末なら前の日へ）＝管理表の同じ月に出る
const DX = (() => { const a = new Date(D0.getFullYear(), D0.getMonth(), D0.getDate() + 3); return a.getMonth() === D0.getMonth() ? a : new Date(D0.getFullYear(), D0.getMonth(), D0.getDate() - 3); })();
const TX = dk(DX);
const B = (name, car, no, extra) => Object.assign({ name, carType: car, no, work: 'B', qkind: [], content: '鈑金の検査', staff: '検査　太郎', store: 'honten', bookingStatus: 'new' }, extra || {});
const W1 = (name, car, no) => ({ name, carType: car, no, work: 'A', qkind: [], content: 'オイル交換', staff: '検査　太郎', store: 'honten', bookingStatus: 'new' });
// きょう：朝から夕方まで埋める（鈑金 一郎は 17:00＝いちばん下の方）
const DAY0 = {}; ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00'].forEach((s, i) => { DAY0[s] = Object.assign(W1('整備　' + (i + 1) + '番', 'アルト', String(2000 + i)), { at: 3000 + i, id: 3000 + i }); });
DAY0['17:00'] = B('鈑金　一郎', 'ハスラー', '1234', { at: 1001, id: 1001, bp: { anken: 'taibutsu', hoken: 'みほん損害保険', menseki: '5' } });
// 別の日：会社のお名前・フルナンバー（16:30）
const DAYX = { '09:00': Object.assign(W1('整備　朝一', 'ミラ', '3001'), { at: 3101, id: 3101 }), '10:00': Object.assign(W1('整備　朝二', 'ミラ', '3002'), { at: 3102, id: 3102 }),
  '16:30': B('株式会社 みほん自動車工業', 'スペーシアギア', '2538', { at: 1002, id: 1002, noChi: '神戸', noBun: '580', noKana: 'あ', deliveryDate: iso(DX), bp: { anken: 'sharyo', hoken: 'みほん海上保険' }, bpn: { kyo: 165000 } }) };
const INSPX = []; for (let i = 0; i < 12; i++) INSPX.push({ name: i === 10 ? '車検　十郎' : '車検　' + (i + 1) + '番', carType: 'ワゴンR', no: String(4000 + i), course: 2, store: 'honten', seq: i + 1, time: '09:00', bookingStatus: 'confirmed', staff: '検査　太郎', at: 5000 + i, id: 5000 + i });
const SEED = {
  [STOR + 'insp']: { [TX]: INSPX }, [STOR + 'insp-arch']: {}, [STOR + 'honten-sched']: { [T0]: DAY0, [TX]: DAYX }, [STOR + 'sanda-sched']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'k1', name: '検査　太郎', myNumber: 1, badge: 'bodywork', store: 'honten' }], [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {}, [STOR + 'honten-dayoff']: {}, [STOR + 'honten-pleave']: {},
  [STOR + 'honten-cars']: [], [STOR + 'sanda-cars']: [], [STOR + 'rentalcars']: [], [STOR + 'honten-lres']: {}, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {}, [STOR + 'cf-index']: [],
};

(async () => {
  head('⓪ ファイルの中身');
  const src = fs.readFileSync(HTML, 'utf8');
  t('別タブの名前は環境ごと（HUB_TAB_SCHED＝hub-sched＋HUB_TAB_SFX）', src.indexOf("const HUB_TAB_SCHED='hub-sched'+HUB_TAB_SFX;") >= 0);
  t('アドレスに載せるのは 店・日付・枠 だけ（お名前を載せない）', /const hubGoRowUrl=g=>location\.pathname\+'\?go=1&gk='\+encodeURIComponent\(g\.kind\)\+'&gs='\+encodeURIComponent\(g\.st\)\+'&gd='\+encodeURIComponent\(g\.dk\)\+'&gy='\+encodeURIComponent\(g\.key\);/.test(src));
  t('検索から移る時に、いつも先頭へ戻す作りではない（車検・整備は行まで送る）', /if\(p\.length===3&&h\.kind==='insp'&&h\.ix!=null\) rowFocusGo\('insp',h\.dk,h\.ix\);/.test(src) && /else if\(p\.length===3&&h\.kind==='sched'&&h\.sk\) rowFocusGo\('sched',h\.dk,h\.sk\);/.test(src));
  t('行の目印は出す属性だけ（data-irow／data-srow／data-rowdk／data-rowhas）', src.indexOf("<tr data-irow={idx} data-rowdk={dk} data-rowhas={row.name?'1':'0'} style={{background:rowBg,opacity:isCancelled?0.75:1}}>") >= 0 && src.indexOf("data-srow={slot} data-rowdk={dk} data-rowhas={row.name?'1':'0'}") >= 0);
  t('行まで送る作りは、サーバーも保存も呼ばない', (() => { const a = src.indexOf('// ╔══ 行き先の行まで送る'), b = src.indexOf('// ╚══ 行き先の行まで送る：ここまで'); const p = a >= 0 && b > a ? src.slice(a, b).split(/\r?\n/).filter(l => !/^\s*\/\//.test(l)).join(NL) : ''; return p.length > 1500 && !/\b(fbTxn|fbSet|sSet|sGet|fbGet|writeVerified|fetch|setSchedData[HS]?)\s*\(/.test(p); })());

  // お名前を短くする決まり（部品をそのまま取り出して動かす）
  { const m = src.match(/const BPN_CORP=\[[\s\S]*?\]\];\r?\nconst bpnNameShort=[^\n]*\n/);
    let f = null; try { f = m ? new Function(m[0] + 'return bpnNameShort;')() : null; } catch (e) {}
    const got = f ? ['株式会社 みほん', 'みほん 株式会社', '有限会社みほん', 'みほん　合同会社', '医療法人社団 みほん会', '医療法人みほん', '社会福祉法人みほん', '一般社団法人 みほん協会', '山田 法人', '鈑金　一郎', ''].map(f) : null;
    t('お名前を短く：(株)(有)(同)(医)(福)(一社)／お名前の「法人」さん・ふつうのお名前は変えない', !!got && JSON.stringify(got) === JSON.stringify(['(株)みほん', 'みほん(株)', '(有)みほん', 'みほん(同)', '(医)みほん会', '(医)みほん', '(福)みほん', '(一社)みほん協会', '山田 法人', '鈑金　一郎', '']), got); }

  const server = http.createServer((req, rs) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p === 'index_dev.html') { rs.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); rs.end(fs.readFileSync(HTML, 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return; }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { rs.writeHead(404); rs.end('nf'); return; } rs.writeHead(200, { 'Content-Type': /\.js$/.test(p) ? 'application/javascript' : 'application/octet-stream' }); rs.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await ctx.addInitScript(signedInInit, [ME, STOR]);
  await ctx.route('https://www.gstatic.com/firebasejs/**', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: route.request().url().indexOf('firebase-app-compat') >= 0 ? FAKE_FB + NL + '(function(){ if (localStorage.getItem("__seeded")) return; localStorage.setItem("__seeded","1"); const s=' + JSON.stringify(SEED) + '; Object.keys(s).forEach(k=>window.__fakeFb.set(k,s[k])); })();' : '' }));
  await ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', body: 'null' }));
  const errs = [];
  const wire = pg => { pg.on('pageerror', e => errs.push(String((e.stack || e.message || e)).slice(0, 400))); pg.on('dialog', d => { d.accept().catch(() => {}); }); };
  const login = async pg => {
    await pg.waitForFunction(() => document.body.innerText.includes('担当者を選択してください') || !!window.__hubSchedSet, null, { timeout: 60000 }).catch(() => {});
    if (await pg.evaluate(() => !!window.__hubSchedSet)) return;
    await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes('検査　太郎')); if (b) b.click(); });
    await pg.waitForTimeout(300);
    await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes('でログイン')); if (b) b.click(); });
    await pg.waitForFunction(() => !!window.__hubSchedSet, null, { timeout: 30000 });
  };
  // その行が、画面の中（タイムスケジュールの箱の中・見出しの下）に見えているか
  const rowSee = (pg, at, key, dkey) => pg.evaluate(([at, key, dkey]) => {
    const el = [...document.querySelectorAll('tr[' + at + ']')].find(e => e.getAttribute(at) === key && e.getAttribute('data-rowdk') === dkey); if (!el) return { found: false };
    const r = el.getBoundingClientRect(); let top = 0, bot = window.innerHeight;
    const hd = document.querySelector('header'); if (hd) top = Math.max(top, hd.getBoundingClientRect().bottom);
    const sc = el.closest('#sec-sched'); if (sc) { const b = sc.getBoundingClientRect(), th = sc.querySelector('thead'); top = Math.max(top, b.top + (th ? th.getBoundingClientRect().height : 0)); bot = Math.min(bot, b.bottom); }
    return { found: true, see: r.top >= top - 2 && r.bottom <= bot + 2, top: Math.round(r.top), bottom: Math.round(r.bottom), lim: [Math.round(top), Math.round(bot)], focus: el.getAttribute('data-rowfocus') === '1', cls: el.className, txt: el.innerText.replace(/\s+/g, ' ').slice(0, 60) };
  }, [at, key, dkey]);
  const selDay = pg => pg.evaluate(() => { const e = document.querySelector('tr[data-srow]'); return e ? e.getAttribute('data-rowdk') : null; });
  const schedTop = pg => pg.evaluate(() => { const c = document.getElementById('sec-sched'); return c ? Math.round(c.scrollTop) : -1; });

  head('① 「📅 予約へ」：スケジュールを別のタブで開いて、その予約の行まで送る');
  const A = await ctx.newPage(); wire(A);
  await A.goto('http://localhost:' + PORT + '/index_dev.html', { waitUntil: 'domcontentloaded' });
  await login(A); await A.waitForTimeout(1800);
  t('スケジュールのタブに名前が付いている（hub-sched-dev）', (await A.evaluate(() => window.name)) === 'hub-sched-dev', await A.evaluate(() => window.name));
  const [Bp] = await Promise.all([ctx.waitForEvent('page'), A.click('[data-dashnav]')]);
  wire(Bp); await Bp.waitForLoadState('domcontentloaded'); await login(Bp); await Bp.waitForTimeout(1500);
  t('ダッシュボードは別のタブ（?dash=1）・名前は付け替えていない', /dash=1/.test(Bp.url()) && (await Bp.evaluate(() => window.name)) === 'hub-dashboard-dev', [Bp.url(), await Bp.evaluate(() => window.name)]);
  await Bp.click('[data-dashtile="bpn"]'); await Bp.waitForSelector('[data-bpntable]', { timeout: 20000 }); await Bp.waitForTimeout(800);
  const ID0 = 'honten|' + T0 + '|17:00', IDX = 'honten|' + TX + '|16:30';
  t('管理表に2件（きょうの分・別の日の分）', !!(await Bp.$('[data-bpngo="' + ID0 + '"]')) && !!(await Bp.$('[data-bpngo="' + IDX + '"]')));
  const nPages0 = ctx.pages().length;
  await Bp.click('[data-bpngo="' + IDX + '"]'); await A.waitForTimeout(1500);
  t('★新しいタブは増えない（開いてあるスケジュールのタブを使う）', ctx.pages().length === nPages0, ctx.pages().length);
  t('★管理表のタブは、管理表のまま', !!(await Bp.$('[data-bpntable]')) && /dash=1/.test(Bp.url()));
  t('スケジュールのタブが、その予約の日に移っている', (await selDay(A)) === TX, await selDay(A));
  let rs = await rowSee(A, 'data-srow', '16:30', TX);
  t('★その予約の行が、画面の中に見えている（朝の所で止まっていない）', rs.found && rs.see && /みほん自動車工業/.test(rs.txt), rs);
  t('  その行が光っている（目印 data-rowfocus・hub-rowfocus）', rs.focus && /hub-rowfocus/.test(rs.cls), rs);
  t('  タイムスケジュールは下へ送られている', (await schedTop(A)) > 40, await schedTop(A));
  if (process.env.SHOT) { await A.bringToFront(); await A.waitForTimeout(200); await A.screenshot({ path: process.env.SHOT }); console.log('  （画面写真：' + process.env.SHOT + '）'); }
  await A.waitForTimeout(4600);
  rs = await rowSee(A, 'data-srow', '16:30', TX);
  t('  数秒たつと、光は消える（行は見えたまま）', rs.see && !rs.focus && !/hub-rowfocus/.test(rs.cls), rs);
  // きょうの予約（自動追従のある日）
  await Bp.click('[data-bpngo="' + ID0 + '"]'); await A.waitForTimeout(1500);
  rs = await rowSee(A, 'data-srow', '17:00', T0);
  t('★きょうの予約：17:00 の行まで送る', (await selDay(A)) === T0 && rs.found && rs.see && rs.focus && /鈑金 一郎/.test(rs.txt), rs);
  await A.waitForTimeout(3800);
  rs = await rowSee(A, 'data-srow', '17:00', T0);
  t('  ★しばらくしても、現在時刻の所へ引き戻されない', rs.see, rs);
  // 予約カードを開いている間は移らない
  await A.evaluate(() => { const tr = [...document.querySelectorAll('tr[data-srow]')].find(e => e.getAttribute('data-srow') === '17:00'); const c = tr && [...tr.querySelectorAll('td')].find(x => /鈑金/.test(x.innerText)); if (c) c.click(); });
  await A.waitForTimeout(900);
  const cardOpen = await A.evaluate(() => !!document.querySelector('[data-bmoverlay]'));
  if (cardOpen) {
    const dlg = []; Bp.on('dialog', d => dlg.push(d.message()));
    await Bp.click('[data-bpngo="' + IDX + '"]'); await A.waitForTimeout(900);
    t('★スケジュールのタブで予約カードを開いている間は、日を動かさない（知らせる）', (await selDay(A)) === T0 && dlg.some(m => /予約カードを開いたまま/.test(m)), [await selDay(A), dlg]);
    await A.click('[data-bmx]'); await A.waitForTimeout(500);
  } else t('（予約カードが開けなかった＝この項は見られない）', false, cardOpen);

  head('② スケジュールのタブが無い時：新しいタブで開く');
  await A.close(); await Bp.waitForTimeout(300);
  const [C] = await Promise.all([ctx.waitForEvent('page'), Bp.click('[data-bpngo="' + IDX + '"]')]);
  wire(C); await C.waitForURL(/go=1/, { timeout: 15000 }).catch(() => {}); await C.waitForLoadState('domcontentloaded');
  t('新しいタブのアドレスに 店・日付・枠 の印（お名前は無い）', /go=1/.test(C.url()) && /gs=honten/.test(C.url()) && C.url().indexOf(encodeURIComponent('みほん')) < 0 && !/dash=1/.test(C.url()), C.url());
  await login(C); await C.waitForTimeout(3000);
  rs = await rowSee(C, 'data-srow', '16:30', TX);
  t('★新しいタブ：その予約の日・その行まで送る', (await selDay(C)) === TX && rs.found && rs.see, rs);
  t('  受け取った後は、アドレスの印を消す（読み込み直しで何度も移らない）', !/go=1|gk=|gd=/.test(C.url()), C.url());
  t('  新しいタブの名前は hub-sched-dev／管理表のタブは管理表のまま', (await C.evaluate(() => window.name)) === 'hub-sched-dev' && !!(await Bp.$('[data-bpntable]')));

  head('③ 重ねて出したダッシュボード（別タブを開けない時）：同じタブで移って、行まで送る');
  await C.evaluate(() => { window.open = () => null; });
  await C.click('[data-dashnav]'); await C.waitForSelector('[data-dashtile="bpn"]', { timeout: 15000 });
  await C.click('[data-dashtile="bpn"]'); await C.waitForSelector('[data-bpntable]', { timeout: 20000 }); await C.waitForTimeout(600);
  await C.click('[data-bpngo="' + ID0 + '"]'); await C.waitForTimeout(1600);
  rs = await rowSee(C, 'data-srow', '17:00', T0);
  t('★同じタブでスケジュールへ移り、17:00 の行が見えている・光っている', !(await C.$('[data-bpntable]')) && (await selDay(C)) === T0 && rs.found && rs.see && rs.focus, rs);

  head('④ 全体検索：選んだ予約の行まで送る');
  const openFind = async () => { await C.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.replace(/\s/g, '') === '検索' && e.offsetParent !== null); if (b) b.click(); }); await C.waitForTimeout(700); return C.evaluate(() => !!document.querySelector('[data-findmodal]')); };
  const typeIn = async q => { await C.evaluate(x => { const i = [...document.querySelectorAll('input[data-searchq]')].find(e => e.offsetParent !== null); if (!i) return; const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; s.call(i, x); i.dispatchEvent(new Event('input', { bubbles: true })); }, q); await C.waitForTimeout(700); };
  const pick = kind => C.evaluate(k => { const r = [...document.querySelectorAll('[data-findmodal] [data-findrow]')].find(e => e.getAttribute('data-findrow') === k && e.offsetParent !== null); if (r) { r.click(); return true; } return false; }, kind);
  t('検索の窓が開く', await openFind());
  await typeIn('みほん自動車');
  t('整備の予約が当たる → 押す', await pick('s'));
  await C.waitForTimeout(1600);
  rs = await rowSee(C, 'data-srow', '16:30', TX);
  t('★検索から：その日の 16:30 の行が見えている・光っている', (await selDay(C)) === TX && rs.found && rs.see && rs.focus, rs);
  await openFind(); await typeIn('車検　十郎');
  t('車検の予約が当たる → 押す', await pick('i'));
  await C.waitForTimeout(1600);
  rs = await rowSee(C, 'data-irow', '10', TX);
  t('★検索から：車検の表の、その人の行が見えている・光っている', rs.found && rs.see && rs.focus && /車検 十郎/.test(rs.txt), rs);
  await openFind(); await typeIn('鈑金　一郎'); await pick('s'); await C.waitForTimeout(1600);
  rs = await rowSee(C, 'data-srow', '17:00', T0);
  t('  もう一度 検索から きょうの 17:00 へ（車検の表の所から、タイムスケジュールの行へ）', (await selDay(C)) === T0 && rs.found && rs.see && rs.focus, rs);

  head('⑤ 管理表：左の列の固定・ナンバー2行・お名前・金額の欄');
  const P = Bp; await P.bringToFront(); await P.waitForTimeout(300);
  const geo = () => P.evaluate(([idx]) => {
    const box = document.querySelector('[data-bpnbox]'), bx = box.getBoundingClientRect();
    const ths = [...document.querySelectorAll('[data-bpntable] thead th')].slice(0, 6).map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left - bx.left), Math.round(r.width), e.getAttribute('data-bpnstk') === '1' && getComputedStyle(e).position === 'sticky' && e.style.left !== '' ? 'fix' : 'flow']; });
    const one = s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left - bx.left), Math.round(r.width)]; };
    return { sl: Math.round(box.scrollLeft), max: box.scrollWidth - box.clientWidth, bw: Math.round(bx.width), ths, no: one('[data-bpnno="' + idx + '"]'), in: one('[data-bpnin="' + idx + '"]'), out: one('[data-bpnout="' + idx + '"]'), nm: one('[data-bpnname="' + idx + '"]'), car: one('[data-bpncarcell="' + idx + '"]'), pl: one('[data-bpnplate="' + idx + '"]'), kyo: one('[data-bpnk="' + idx + ':kyo"]') };
  }, [IDX]);
  const g0 = await geo();
  t('見出しの №・入庫・出庫・名前・車名 は左に固定（sticky）・ナンバーは固定しない', g0.ths.slice(0, 5).every(x => x[2] === 'fix') && g0.ths[5][2] === 'flow' && g0.ths[0][0] <= 2, g0.ths);
  t('  固定の列の合計は、表の幅の 6割2分 まで', (g0.ths[4][0] + g0.ths[4][1]) <= g0.bw * 0.62, [g0.ths, g0.bw]);
  // 表を横へ送る（画面を狭くして、送れる幅を作る）
  await P.setViewportSize({ width: 1100, height: 768 }); await P.waitForTimeout(700);
  const g1 = await geo();
  await P.evaluate(() => { const b = document.querySelector('[data-bpnbox]'); b.scrollLeft = 320; }); await P.waitForTimeout(400);
  const g2 = await geo();
  t('表を右へ送れる（幅1100）', g1.max > 300 && g2.sl >= 300, [g1.max, g2.sl]);
  t('★右へ送っても、入庫・出庫・名前・車名 のマスは同じ場所に残る', ['no', 'in', 'out', 'nm', 'car'].every(k => g2[k] && Math.abs(g2[k][0] - g1[k][0]) <= 1), [g1, g2]);
  t('★見出しも同じ場所に残る', [0, 1, 2, 3, 4].every(i => Math.abs(g2.ths[i][0] - g1.ths[i][0]) <= 1), [g1.ths, g2.ths]);
  t('  ナンバーから右は流れる（左へ動く）', g2.pl[0] < g1.pl[0] - 250 && g2.ths[5][0] < g1.ths[5][0] - 250, [g1.pl, g2.pl]);
  t('  固定のマスは、すき間なく並んでいる（№→入庫→出庫→名前→車名）', Math.abs(g2.no[0] + g2.no[1] - g2.in[0]) <= 2 && Math.abs(g2.in[0] + g2.in[1] - g2.out[0]) <= 2 && Math.abs(g2.out[0] + g2.out[1] - g2.nm[0]) <= 2 && Math.abs(g2.nm[0] + g2.nm[1] - g2.car[0]) <= 2, g2);
  const front = await P.evaluate(([idx]) => { const bx = document.querySelector('[data-bpnbox]'); const ok = s => { const e = document.querySelector(s); const r = e.getBoundingClientRect(); const x = document.elementFromPoint(r.left + r.width / 2, r.top + 12); return !!x && (x === e || e.contains(x)); };
    return [ok('[data-bpnin="' + idx + '"]'), ok('[data-bpnname="' + idx + '"]'), ok('[data-bpncarcell="' + idx + '"]')]; }, [IDX]);
  t('  固定のマスが手前（流れてきたマスに隠れない）', front.every(Boolean), front);
  if (process.env.SHOT2) { await P.screenshot({ path: process.env.SHOT2 }); console.log('  （画面写真：' + process.env.SHOT2 + '）'); }
  // 固定した車名のマスで、ボディ色の札が開く・下の行の固定マスに隠れない
  await P.click('[data-bpncarcell="' + IDX + '"]', { position: { x: 20, y: 8 } }); await P.waitForTimeout(500);
  const pop = await P.evaluate(([idx]) => { const p = document.querySelector('[data-bpnbodypop="' + idx + '"]'); if (!p) return null; const b = p.querySelector('button'), r = b.getBoundingClientRect(); const x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!x && p.contains(x); }, [IDX]);
  t('  送った後も、車名を押すとボディ色の札が出て押せる', pop === true, pop);
  await P.keyboard.press('Escape'); await P.click('[data-bpntiles]', { position: { x: 5, y: 5 } }).catch(() => {}); await P.waitForTimeout(300);
  await P.evaluate(() => { const b = document.querySelector('[data-bpnbox]'); b.scrollLeft = 0; });
  await P.setViewportSize({ width: 1366, height: 768 }); await P.waitForTimeout(700);
  // ナンバー・お名前
  const tx = await P.evaluate(([idx, id0]) => { const g = s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }; const a = (s, k) => { const e = document.querySelector(s); return e ? e.getAttribute(k) : null; };
    const nm = document.querySelector('[data-bpnname="' + idx + '"]'), nr = nm.getBoundingClientRect(), lh = parseFloat(getComputedStyle(nm).lineHeight) || 16;
    return { p1: g('[data-bpnplate1="' + idx + '"]'), p2: g('[data-bpnplate2="' + idx + '"]'), pt: a('[data-bpnplate="' + idx + '"]', 'title'), pw: Math.round(document.querySelector('[data-bpnplate="' + idx + '"]').getBoundingClientRect().width),
      p0: g('[data-bpnplate="' + id0 + '"]'), p0n: a('[data-bpnplate="' + id0 + '"]', 'data-bpnplaten'), nm: nm.innerText.trim(), nmT: nm.getAttribute('title'), nmW: Math.round(nr.width), nmLines: (() => { const rg = document.createRange(); rg.selectNodeContents(nm); return new Set([...rg.getClientRects()].map(x => Math.round(x.top))).size; })(),
      nm0: g('[data-bpnname="' + id0 + '"]'), noNm: g('[data-bpnnoname="' + idx + '"]') }; }, [IDX, ID0]);
  t('★ナンバーは2行：「神戸 580」／「あ 2538」', tx.p1 === '神戸 580' && tx.p2 === 'あ 2538' && tx.pt === '神戸580あ2538', tx);
  t('  ナンバーの列は 80px まで（前は1行で 110px ほど）', tx.pw <= 80, tx.pw);
  t('  4桁だけの予約は、今までどおり1行', tx.p0 === '1234' && tx.p0n === '1', tx);
  t('★お名前：株式会社 → (株)・空白も詰める／なぞると元のお名前', tx.nm === '(株)みほん自動車工業' && tx.nmT === '株式会社 みほん自動車工業' && tx.noNm === '(株)みほん自動車工業', tx);
  t('  長いお名前は折り返す（列の幅は 120px まで・2行）', tx.nmW <= 120 && tx.nmLines === 2, tx);
  t('  ふつうのお名前はそのまま', tx.nm0 === '鈑金 一郎', tx.nm0);
  t('  保存してあるお名前は変わっていない', ((await P.evaluate(k => window.__fakeFb.get(k), STOR + 'honten-sched'))[TX]['16:30'] || {}).name === '株式会社 みほん自動車工業');
  // 金額の欄
  const wOf = k => P.evaluate(s => { const e = document.querySelector('[data-bpnk="' + s + '"]'); return e ? [Math.round(e.getBoundingClientRect().width), e.scrollWidth, e.clientWidth, e.value] : null; }, k);
  const w0 = { kyo: await wOf(IDX + ':kyo'), pa: await wOf(IDX + ':p:0:a'), dai: await wOf(IDX + ':dai'), pw: await wOf(IDX + ':p:0:w') };
  t('★金額の欄は狭く（協定額 70px まで・部品の金額と代車費用 64px まで・部品外注先 102px まで）', w0.kyo[0] <= 70 && w0.pa[0] <= 64 && w0.dai[0] <= 64 && w0.pw[0] <= 102, w0);
  t('  165,000 は欄に収まっている', w0.kyo[3] === '165,000' && w0.kyo[1] <= w0.kyo[2] + 1, w0.kyo);
  const fit = await P.evaluate(() => { const box = document.querySelector('[data-bpnbox]').getBoundingClientRect(); const th = [...document.querySelectorAll('[data-bpntable] thead th')].find(e => /入金予定/.test(e.innerText)), th2 = [...document.querySelectorAll('[data-bpntable] thead th')].find(e => /支払者/.test(e.innerText)); return [Math.round(th.getBoundingClientRect().right), Math.round(th2.getBoundingClientRect().right), Math.round(box.right)]; });
  t('  幅1366 で「入金予定金額」の見出しまで見える', fit[0] <= fit[2] + 1, fit);
  const typeK = async (k, v) => { const e = await P.$('[data-bpnk="' + k + '"]'); await e.click(); await e.fill(''); await P.keyboard.type(v); await P.keyboard.press('Tab'); await P.waitForTimeout(900); };
  await typeK(IDX + ':kyo', '12345678');
  const w1 = await wOf(IDX + ':kyo');
  t('★長い数字（12,345,678）を入れると、欄が広がって全部見える', w1[3] === '12,345,678' && w1[0] > w0.kyo[0] + 10 && w1[1] <= w1[2] + 1, [w0.kyo, w1]);
  await typeK(IDX + ':p:0:a', '1234567');
  const w2 = await wOf(IDX + ':p:0:a');
  t('  部品の金額も同じ（1,234,567）', w2[3] === '1,234,567' && w2[1] <= w2[2] + 1, w2);
  await typeK(IDX + ':p:0:w', 'みほん自動車部品販売センター');
  const w3 = await wOf(IDX + ':p:0:w');
  t('  部品・外注先の長い名前も、欄が広がって見える（240px まで）', w3[0] > 110 && w3[0] <= 241 && w3[1] <= w3[2] + 1, w3);
  await typeK(IDX + ':kyo', '165000');
  const w4 = await wOf(IDX + ':kyo');
  t('  短い数字に戻すと、欄も元の幅に戻る', w4[0] === w0.kyo[0], [w0.kyo, w4]);
  t('画面のエラーが出ていない', errs.length === 0, errs);

  await browser.close(); server.close();
  console.log(NL + '結果：' + pass + ' 件 OK ／ ' + fail + ' 件 NG');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

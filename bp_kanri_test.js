// bp_kanri_test.js ── 鈑金：入金・粗利の管理表（ダッシュボード・A案）の検査（v3.173.0・2026-12-21）
//   本物の画面（index_dev.html・mobile.html）を、にせの firebase の上で動かす。お名前・金額はすべて架空。日付は「きょう」から数える。
//   見ること：
//     ⓪ ファイルの中身（PC の決まり・保存の道）　① 計算と読み替えの部品
//     ② 鈑金の予約だけが表に出る（ほかの作業・取り消しは出ない）・予約カードから入る所
//     ③ 打つと保存される／ほかの予約は1文字も変わらない／粗利・修理代・入金予定・行の色・№ の札
//     ④ 入金日・「今日」・経理へ・印を外す・おかしい日にち・前に入れた名前のボタン・しぼる・店・月送り・合計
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
  t('★管理表に渡すのは、箱の月も重ねた【見せるだけ】のもの', /bpnH=\{schedSeeH\} bpnS=\{schedSeeS\} onBpnSave=\{saveBpn\}/.test(src));
  t('★予約カードの保存は、いまの行の bpn を引き継ぐ（2か所）', (src.match(/=bpnCarry\(\{\.\.\.cleanData,/g) || []).length === 2);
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
  const q = sel => page.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, sel);
  const attr = (sel, a) => page.evaluate(([s, a]) => { const e = document.querySelector(s); return e ? e.getAttribute(a) : null; }, [sel, a]);
  const fld = k => '[data-bpnk="' + k + '"]';
  // 欄に打つ → Tab で離れる（＝保存）
  const type = async (k, v) => { const e = await page.$(fld(k)); if (!e) return false; await e.click(); await e.fill(''); await page.keyboard.type(v); await page.keyboard.press('Tab'); await W(900); return true; };
  const st = id => attr('[data-bpnno="' + id + '"] [data-bpnst]', 'data-bpnst');
  const ls = (id, j) => attr('[data-bpnline="' + id + ':' + j + '"]', 'data-bpnls');
  const cnt = id => attr('[data-bpnno="' + id + '"] [data-bpncnt]', 'data-bpncnt');
  const rowH = async (slot) => ((await get('honten-sched'))[T0] || {})[slot];

  head('① 計算と読み替えの部品');
  await login('?dash=1');
  const pure = await page.evaluate(([today, md]) => {
    const o = {};
    o.day1 = bpnParseDay(md); o.day2 = bpnParseDay('2027/1/5'); o.day3 = bpnParseDay('99/99'); o.day4 = bpnParseDay('２０２７年２月３日'); o.day5 = bpnParseDay('2/30');
    o.num = [bpnNum('１６５，０００'), bpnNum('abc'), bpnNum('12,300円')];
    o.clean0 = bpnClean({ parts: [{ w: '', a: 0 }], kyo: 0, ln: { 0: {}, 2: { k: 'へん' } }, biko: '  ' });
    o.clean1 = bpnClean({ parts: [{ w: ' あ ', a: '1,000' }, { w: '', a: '' }], kyo: '50000', ln: { 1: { k: '振込', d: '2027-1-5', p: ' 保険 ', e: '2027-01-06' }, 3: { e: '2027-01-06' } }, zzz: 1 });
    const row = { bp: { anken: 'taibutsu', menseki: '5' }, bpn: { kyo: 165000, parts: [{ w: 'a', a: 33000 }], ren: 22000, ln: { 0: { d: today }, 3: { d: today, e: today } } } };
    const c = bpnCalc(row); o.calc = { amt: c.amt, arari: c.arari, yotei: c.yotei, paid: c.paid, rest: c.rest, kei: c.kei, keiRest: c.keiRest, ls: c.ls, st: c.st, n: [c.nLine, c.nPaid, c.nKei] };
    o.jippi = bpnCalc({ bp: { anken: 'jippi', menseki: '5' }, bpn: { kyo: 88000 } }).amt;
    o.stMada = bpnCalc({ bp: {}, bpn: { dai: 5000 } }).st; o.stMi = bpnCalc({ bpn: { kyo: 1000 } }).st;
    o.stDone = bpnCalc({ bpn: { kyo: 1000, ln: { 0: { d: today, e: today } } } }).st; o.stKei = bpnCalc({ bpn: { kyo: 1000, ln: { 0: { d: today } } } }).st;
    o.sum = bpnSummary(row.bpn); o.sum0 = bpnSummary(null);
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
  t('★知らない項目・空の行・入金日の無い行の「経理へ」は落とす／日にちは YYYY-MM-DD にそろえる', J(pure.clean1) === J({ parts: [{ w: 'あ', a: 1000 }], kyo: 50000, ln: { 1: { k: '振込', d: '2027-01-05', p: '保険', e: '2027-01-06' } } }), pure.clean1);
  t('★計算：修理代＝協定額−免責／粗利＝協定額−部品外注／入金予定・入金済み・経理へ', J(pure.calc.amt) === J([115000, 50000, 0, 22000, 0]) && pure.calc.arari === 132000 && pure.calc.yotei === 187000 && pure.calc.paid === 137000 && pure.calc.rest === 50000 && pure.calc.kei === 22000 && pure.calc.keiRest === 115000, pure.calc);
  t('★行ごとの状態：入金済み・経理まだ／入金待ち／金額なし／経理へ渡した', J(pure.calc.ls) === J(['paid', 'wait', 'none', 'done', 'none']) && pure.calc.st === 'ichibu' && J(pure.calc.n) === J([3, 2, 1]), pure.calc);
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
  t('予約カードから入る所：車名・ナンバー・担当・代車・案件（保）・保険会社', /ハスラー/.test(r1txt) && /1234/.test(r1txt) && /検査/.test(r1txt) && /アルト \(1111\)/.test(r1txt) && /保/.test(r1txt) && /みほん損害保険/.test(r1txt), r1txt.slice(0, 200));
  t('免責代は鈑金の詳細から（5万円＝50,000）。実費払いは空', (await q('[data-bpnamt="' + ID1 + ':1"]')) === '50,000' && (await q('[data-bpnamt="' + ID2 + ':1"]')) === '');
  t('前から入っていた分：二郎の粗利 68,000・修理代 88,000・札「経理まだ」', (await q('[data-bpnara="' + ID2 + '"]')) === '68,000' && (await q('[data-bpnamt="' + ID2 + ':0"]')) === '88,000' && (await st(ID2)) === 'kei' && (await ls(ID2, 0)) === 'paid');
  t('まだ何も入れていない一郎は「金額まだ」', (await st(ID1)) === 'mada');
  t('★開いただけでは1文字も書かない・箱から出さない', J(await get('honten-sched')) === J(before.H) && J(await get('sanda-sched')) === J(before.S) && J(await get('honten-sched-arch-index')) === J(before.idx));
  const oldOk = await page.waitForFunction(() => { const e = document.querySelector('[data-bpnold]'); return e && e.getAttribute('data-bpnold') === '1'; }, null, { timeout: 12000 }).then(() => true).catch(() => false);
  t('★前の月までの未入金（保管箱の中の予約）が帯に出る', oldOk && /鈑金.古男/.test(await q('[data-bpnold]') || ''), await q('[data-bpnold]'));

  head('③ 打つと保存される・計算が出る・ほかの予約は変わらない');
  t('協定額に全角で打つ', await type(ID1 + ':kyo', '１６５０００'));
  let r = await rowH('09:00');
  t('★予約の行の bpn に保存される（協定額 165000）', !!r && r.bpn && r.bpn.kyo === 165000, r && r.bpn);
  t('★その予約のほかの項目は1文字も変わらない', (() => { const a = { ...r }, b = { ...R1 }; delete a.bpn; return J(a) === J(b); })(), r);
  let H = await get('honten-sched');
  t('★ほかの予約は1文字も変わらない（同じ日のほかの枠・三田店・箱）', J(H[T0]['10:00']) === J(RQ) && J(H[T0]['11:00']) === J(RX) && J(H[T0]['13:00']) === J(R2) && J(await get('sanda-sched')) === J(before.S) && J(await get('honten-sched-arch-index')) === J(before.idx));
  t('修理代＝115,000（自動）・入金予定 165,000・札「未入金」・2行が入金待ち', (await q('[data-bpnamt="' + ID1 + ':0"]')) === '115,000' && /^165,000/.test(await q('[data-bpnyotei="' + ID1 + '"]')) && (await st(ID1)) === 'mi' && (await ls(ID1, 0)) === 'wait' && (await ls(ID1, 1)) === 'wait' && (await ls(ID1, 2)) === 'none');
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
  t('レンタカー費用 22,000 → 入金予定 187,000・レンタカーの行が入金待ち', r.bpn.ren === 22000 && /^187,000/.test(await q('[data-bpnyotei="' + ID1 + '"]')) && (await ls(ID1, 3)) === 'wait' && (await cnt(ID1)) === '0/3|0/3', [r.bpn, await cnt(ID1)]);
  await page.click('[data-bpnkind="' + ID1 + ':0"]'); await W(800);
  r = await rowH('09:00');
  t('入金種別の札を押す → 振込', r.bpn.ln && r.bpn.ln[0] && r.bpn.ln[0].k === '振込' && (await q('[data-bpnkind="' + ID1 + ':0"]')) === '振込', r.bpn.ln);

  head('④ 入金の確認（黄 → 水色）・経理へ（→ 白と ✓）・まとめて／別々');
  await page.click('[data-bpntoday="' + ID1 + ':0"]'); await W(800);
  r = await rowH('09:00');
  t('★修理代の行で「今日」→ 入金日が入り、その行だけ「入金済み・経理まだ」。札は「一部入金」', r.bpn.ln[0].d === TODAY && (await ls(ID1, 0)) === 'paid' && (await ls(ID1, 1)) === 'wait' && (await ls(ID1, 3)) === 'wait' && (await st(ID1)) === 'ichibu' && (await cnt(ID1)) === '1/3|0/3', [r.bpn.ln, await st(ID1), await cnt(ID1)]);
  const colors = await page.evaluate(id => { const c = j => getComputedStyle(document.querySelector('[data-bpnline="' + id + ':' + j + '"]')).backgroundColor; return [c(0), c(1), c(2)]; }, ID1);
  t('  色が3通り：入金済み（水色）／入金待ち（黄）／金額なし（白）', colors[0] === 'rgb(186, 230, 253)' && colors[1] === 'rgb(254, 240, 138)' && colors[2] === 'rgb(255, 255, 255)', colors);
  await type(ID1 + ':l:3:d', MD);
  r = await rowH('09:00');
  t('レンタカーの行は入金日を手で打つ（' + MD + '）→ その行も入金済み', r.bpn.ln[3] && r.bpn.ln[3].d === TODAY && (await ls(ID1, 3)) === 'paid' && (await cnt(ID1)) === '2/3|0/3', r.bpn.ln);
  const keiTitle = await attr('[data-bpnkei="' + ID1 + ':0"]', 'title');
  t('★「経理へ」をなぞると、同じ日に入った分の合計が読める（修理代＋レンタカー＝137,000円）', /137,000円/.test(keiTitle || ''), keiTitle);
  const bef = J(await rowH('09:00'));
  await type(ID1 + ':l:1:d', '99/99');
  t('★おかしい日にちは保存しない（欄が赤くなる）', (await attr(fld(ID1 + ':l:1:d'), 'data-bpnbad')) === '1' && J(await rowH('09:00')) === bef);
  await type(ID1 + ':l:1:d', '');
  await page.click('[data-bpnkei="' + ID1 + ':0"]'); await W(800);
  r = await rowH('09:00');
  t('★修理代の行だけ「経理へ」→ その行だけ ✓。レンタカーの行は水色のまま（別々に付けられる）', r.bpn.ln[0].e === TODAY && !r.bpn.ln[3].e && (await ls(ID1, 0)) === 'done' && (await ls(ID1, 3)) === 'paid' && (await st(ID1)) === 'ichibu' && (await cnt(ID1)) === '2/3|1/3', [r.bpn.ln, await cnt(ID1)]);
  await page.click('[data-bpntoday="' + ID1 + ':1"]'); await W(700);
  t('  免責代も入金 → 札は「経理まだ」', (await st(ID1)) === 'kei' && (await cnt(ID1)) === '3/3|1/3', [await st(ID1), await cnt(ID1)]);
  await page.click('[data-bpnkei="' + ID1 + ':1"]'); await W(600); await page.click('[data-bpnkei="' + ID1 + ':3"]'); await W(800);
  t('★ぜんぶ経理へ渡すと「完了」（№ のマスが緑）', (await st(ID1)) === 'done' && (await cnt(ID1)) === '3/3|3/3' && (await page.evaluate(id => getComputedStyle(document.querySelector('[data-bpnno="' + id + '"]')).backgroundColor, ID1)) === 'rgb(187, 247, 208)');
  const nd = dialogs.length;
  await page.click('[data-bpnkeidone="' + ID1 + ':3"]'); await W(800);
  r = await rowH('09:00');
  t('✓ を押すとたずねてから印を外せる → 「経理まだ」に戻る', dialogs.length === nd + 1 && /印を外しますか/.test(dialogs[nd]) && !r.bpn.ln[3].e && r.bpn.ln[3].d === TODAY && (await st(ID1)) === 'kei', [dialogs.slice(nd), r.bpn.ln]);
  await type(ID1 + ':l:0:d', '');
  r = await rowH('09:00');
  t('★入金日を消すと、その行の「経理へ」の印も消える（入金待ちに戻る）', !r.bpn.ln[0].d && !r.bpn.ln[0].e && r.bpn.ln[0].k === '振込' && (await ls(ID1, 0)) === 'wait', r.bpn.ln);
  // 支払者：前に入れた名前のボタン
  await page.click(fld(ID1 + ':l:0:p')); await W(300);
  const sugg = await page.evaluate(() => [...document.querySelectorAll('[data-bpnsugg] [data-bpnpick]')].map(e => e.getAttribute('data-bpnpick')));
  t('支払者の欄に入ると、保険会社・お客様のボタンが出る', sugg.indexOf('みほん損害保険') >= 0 && sugg.indexOf('お客様') >= 0, sugg);
  await page.evaluate(() => { const b = [...document.querySelectorAll('[data-bpnsugg] [data-bpnpick]')].find(e => e.getAttribute('data-bpnpick') === 'みほん損害保険'); if (b) b.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); });
  await W(900);
  r = await rowH('09:00');
  t('  ボタンを押すと入って保存される', r.bpn.ln[0].p === 'みほん損害保険', r.bpn.ln[0]);
  await type(ID1 + ':biko', '見積り再提出あり');
  t('備考が保存される', (await rowH('09:00')).bpn.biko === '見積り再提出あり');
  // 三田店
  await type(ID3 + ':kyo', '200000');
  const S1 = await get('sanda-sched');
  t('★三田店の予約に打つと、三田店の入れ物にだけ入る（本店は変わらない）', S1[T0]['09:00'].bpn.kyo === 200000 && (await q('[data-bpnamt="' + ID3 + ':0"]')) === '100,000' && J((await get('honten-sched'))[T0]['13:00']) === J(R2), S1[T0]['09:00'].bpn);
  // 合計
  const tot = await page.evaluate(() => { const o = {}; document.querySelectorAll('[data-bpntotrow]').forEach(tr => { o[tr.getAttribute('data-bpntotrow')] = [...tr.children].map(td => td.innerText.trim()); }); return o; });
  //   本店：協定 165000+88000=253000・部品 33000+20000=53000・粗利 200000・レンタカー 22000 ／ 三田店：協定 200000・粗利 200000
  t('★下の合計（店ごと・両店・税抜）', tot.honten && tot.honten[1] === '2 件' && tot.honten[2] === '53,000' && tot.honten[3] === '253,000' && tot.honten[4] === '200,000' && tot.honten[6] === '22,000' && tot.sanda[4] === '200,000' && tot.all[4] === '400,000' && tot.all[8] === '422,000' && tot.net[8] === '383,636', tot);
  t('上のタイル：件数 3件・作業粗利 400,000 円', /3 件/.test(await q('[data-bpntile="n"]')) && /400,000 円/.test(await q('[data-bpntile="ara"]')), [await q('[data-bpntile="n"]'), await q('[data-bpntile="ara"]')]);
  // 横に長い表：№ の列（状態の色・数）は、横へ送っても左に残る
  await page.setViewportSize({ width: 1366, height: 768 }); await W(400);
  const stick = await page.evaluate(id => { const box = document.querySelector('[data-bpnbox]'); box.scrollLeft = 0; const wide = box.scrollWidth - box.clientWidth; box.scrollLeft = 99999;
    const b = box.getBoundingClientRect(), n = document.querySelector('[data-bpnno="' + id + '"]').getBoundingClientRect(), th = document.querySelector('[data-bpntable] thead th').getBoundingClientRect(), sn = document.querySelector('[data-bpnstorename]').getBoundingClientRect(), nm = document.querySelector('[data-bpnname="' + id + '"]').getBoundingClientRect();
    const nn = document.querySelector('[data-bpnnoname="' + id + '"]'), nr = nn.getBoundingClientRect();
    return { nn: nn.innerText.trim(), nnIn: nr.left >= b.left && nr.right <= b.left + 110, wide, sl: box.scrollLeft, no: Math.round(n.left - b.left), th: Math.round(th.left - b.left), sn: Math.round(sn.left - b.left), nmHidden: nm.right < b.left + 80 }; }, ID1);
  t('★ふつうの PC の幅（1366）では表が横に長い → 横へ送っても、№ の列・見出しの №・店の名前は左に残る', stick.wide > 100 && stick.sl > 100 && Math.abs(stick.no) <= 2 && Math.abs(stick.th) <= 2 && stick.sn >= 0 && stick.sn < 30 && stick.nmHidden, stick);
  t('  名前の列が見えなくなっても、№ のマスにお名前が出ている', stick.nn === '鈑金　一郎' && stick.nnIn, stick);
  if (process.env.SHOT2) { await page.screenshot({ path: process.env.SHOT2 }); console.log('  （画面写真：' + process.env.SHOT2 + '）'); }
  await page.evaluate(() => { document.querySelector('[data-bpnbox]').scrollLeft = 0; });
  if (process.env.SHOT3) { await page.screenshot({ path: process.env.SHOT3 }); }
  await page.setViewportSize({ width: 1900, height: 1000 }); await W(400);
  await page.evaluate(() => { document.querySelector('[data-bpnbox]').scrollLeft = 0; });
  if (process.env.SHOT) { await page.screenshot({ path: process.env.SHOT }); console.log('  （画面写真：' + process.env.SHOT + '）'); }
  // しぼる・店・月
  await page.click('[data-bpnfilt="kei"]'); await W(400);
  let nm = await page.evaluate(() => [...document.querySelectorAll('[data-bpnname]')].map(e => e.innerText.trim()));
  t('しぼる「経理へ まだ」→ 入金済みで渡していない行のある予約だけ', J(nm) === J(['鈑金　一郎', '鈑金　二郎']), nm);
  await page.click('[data-bpnfilt="wait"]'); await W(400);
  nm = await page.evaluate(() => [...document.querySelectorAll('[data-bpnname]')].map(e => e.innerText.trim()));
  t('しぼる「入金待ちがある」', J(nm) === J(['鈑金　一郎', '鈑金　三郎']), nm);
  await page.click('[data-bpnfilt="all"]'); await page.click('[data-bpnstorebtn="sanda"]'); await W(400);
  nm = await page.evaluate(() => [...document.querySelectorAll('[data-bpnname]')].map(e => e.innerText.trim()));
  t('店を三田店だけに', J(nm) === J(['鈑金　三郎']) && !(await page.$('[data-bpnstore="honten"]')), nm);
  await page.click('[data-bpnstorebtn="all"]'); await page.click('[data-bpnnav="1"]'); await W(400);
  t('次の月へ → その月の予約は無い', (await page.evaluate(() => document.querySelectorAll('[data-bpnname]').length)) === 0 && /この月の鈑金塗装の予約はありません/.test(await q('[data-bpntable]')));
  await page.click('[data-bpnnav="-1"]'); await W(400);
  t('前の月で戻る', (await page.evaluate(() => document.querySelectorAll('[data-bpnname]').length)) === 3);

  head('⑤ 保管箱にある日の予約も直せる（先に箱から出る）');
  t('箱の中の日は、まだ箱にある', !!(await get('honten-sched-arch-index')).days[T40] && !(await get('honten-sched'))[T40]);
  await page.click('[data-bpnoldrow="' + IDOLD + '"]'); await W(900);
  t('帯の名前を押すと、その月が開いて予約が出る', (await attr('[data-bpnym]', 'data-bpnym')) === iso(D38).slice(0, 7) && !!(await page.$('[data-bpnname="' + IDOLD + '"]')), await attr('[data-bpnym]', 'data-bpnym'));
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
  await page.click('[data-bpngo="' + ID1 + '"]'); await W(1500);
  t('「📅 予約へ」→ ダッシュボードが閉じて、その日のスケジュールが出る', !(await page.$('[data-dash]')) && /鈑金　一郎/.test(await page.evaluate(() => document.body.innerText)));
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
  await ctx.close();

  head('⑦ スマホで開いて保存しても、bpn は消えない');
  const BPN0 = { parts: [{ w: 'みほん塗装', a: 33000 }], kyo: 165000, ren: 22000, ln: { 0: { k: '振込', d: TODAY, p: 'みほん損害保険', e: TODAY }, 3: { d: TODAY } }, biko: 'メモ' };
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
  t('★★bpn は1文字も変わらずに残っている', !!spRow && J(spRow.bpn) === J(BPN0), spRow && spRow.bpn);
  t('JSエラーなし（スマホ）', errs2.length === 0, errs2.slice(0, 3));
  await ctx2.close();

  await browser.close(); server.close();
  console.log(NL + '結果: ' + pass + ' 件 OK / ' + fail + ' 件 NG');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

// bp_kanri2_test.js ── 鈑金：入金・粗利の管理表の検査その2（v3.179.0・2026-12-26）
//   見ること：① 管理表から消す（🗑 → 消す／やめる・「消した分」から戻す）　② 納車日を手で入れる（出庫の欄・カレンダー・月が変わる時の知らせ）
//             ③ 支払者は、予約カードの保険会社（手で変えられる・書き込まない）
//   本物の画面（index_dev.html）を、にせの firebase の上で動かす。お名前・金額はすべて架空。日付は「きょう」から数える。
//   実行: node bp_kanri2_test.js      SHOT=<保存先.png>（幅1366）で画面を撮れる。もとの検査 bp_kanri_test.js（10分）より短い（1〜2分）
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const DIR = __dirname, PORT = 8612, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10);
const HTML = process.env.HTML || path.join(DIR, 'index_dev.html');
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
const dk = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const md = d => (d.getMonth() + 1) + '/' + d.getDate();
const D0 = now, T0 = dk(D0), TODAY = iso(D0), YM = TODAY.slice(0, 7);
const DN = new Date(D0.getFullYear(), D0.getMonth() + 1, 8), NEXT = iso(DN), YMN = NEXT.slice(0, 7);   // 次の月の8日
const DP = new Date(D0.getFullYear(), D0.getMonth(), D0.getDate() - 3);                                 // 3日前（入庫より前の日）
const R1 = { name: '鈑金　一郎', carType: 'ハスラー', no: '1234', work: 'B', qkind: [], content: 'リアバンパー修理', staff: '検査　太郎', store: 'honten', bookingStatus: 'new',
  loaner: 'アルト (1111)', loanerId: 1, deliveryDate: TODAY, at: 1001, id: 1001, bp: { anken: 'taibutsu', hoken: 'みほん損害保険', menseki: '5' } };
const R2 = { name: '鈑金　二郎', carType: 'ソリオ', no: '7777', work: 'B', qkind: [], content: 'ドア板金', staff: '検査　太郎', store: 'honten', bookingStatus: 'new', at: 1002, id: 1002,
  bp: { anken: 'jippi', pay: '現金' }, bpn: { parts: [{ w: 'みほん部品商会', a: 20000 }], kyo: 88000, ln: { 0: { k: '現金', d: TODAY, p: 'お客様' } } } };
const R4 = { name: '見積　四郎', carType: 'アルト', no: '4040', work: 'B', qkind: [], content: '見積もりだけ', staff: '検査　太郎', store: 'honten', bookingStatus: 'new', at: 1004, id: 1004 };
const R3 = { name: '鈑金　三郎', carType: 'スペーシア', no: '5555', work: 'B', qkind: [], content: 'フェンダー交換', staff: '検査　太郎', store: 'sanda', bookingStatus: 'new', deliveryDate: TODAY, at: 2001, id: 2001,
  bp: { anken: 'sharyo', hoken: 'みほん海上保険', menseki: '10' }, rentalLabel: '🔑 ソリオ (2222)', rentalCarId: 'r1790000000001' };
const LRES = { '1': { r1: { id: 5001, user: '鈑金　一郎', fy: D0.getFullYear(), fm: D0.getMonth(), fd: D0.getDate(), ty: D0.getFullYear(), tm: D0.getMonth(), td: D0.getDate(), carName: 'アルト', carNum: '1111', bookingKey: 'sched-' + T0 + '-09:00' } } };
const SEED = {
  [STOR + 'insp']: {}, [STOR + 'insp-arch']: {}, [STOR + 'honten-sched']: { [T0]: { '09:00': R1, '13:00': R2, '14:00': R4 } }, [STOR + 'sanda-sched']: { [T0]: { '09:00': R3 } },
  [STOR + 'honten-staff-v2']: [{ uid: 'k1', name: '検査　太郎', myNumber: 1, badge: 'bodywork', store: 'honten' }], [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {}, [STOR + 'honten-dayoff']: {}, [STOR + 'honten-pleave']: {},
  [STOR + 'honten-cars']: [{ id: 1, name: 'アルト', num: '1111' }], [STOR + 'sanda-cars']: [], [STOR + 'rentalcars']: [],
  [STOR + 'honten-lres']: LRES, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {}, [STOR + 'cf-index']: [],
};

(async () => {
  head('⓪ ファイルの中身');
  const src = fs.readFileSync(HTML, 'utf8');
  const a0 = src.indexOf('// ╔══ 鈑金：入金・粗利の管理表'), a1 = src.indexOf('// ╚══ 鈑金：入金・粗利の管理表：ここまで');
  const piece = a0 >= 0 && a1 > a0 ? src.slice(a0, a1) : '';
  const code = piece.split(/\r?\n/).filter(l => !/^\s*\/\//.test(l)).join(NL);
  t('★PC の決まり：<select>・type=number/date/tel・inputMode を使っていない', piece.length > 20000 && !/<select|type=["'](number|date|time|tel)["']|inputMode/.test(code));
  t('★部品の説明文にも <select の字が無い（操作履歴の検査が見張る）', piece.indexOf('<select') < 0);
  t('★部品の中から保存の層をじかに呼んでいない', !/\b(fbTxn|fbSet|sSet|writeVerified|fetch)\s*\(/.test(code));
  t('★鈑金修理代・免責代は打てる欄（v3.186.0）・免責代は1万円きざみの確かめつき', /dkey=\{id\+':a0'\}/.test(piece) && /dkey=\{id\+':a1'\}[^\n]*chk=/.test(piece) && /b\.kyo=v\+r\.men/.test(piece));
  t('★消す時に確認の窓（confirm）を使っていない＝最大化が戻らない', !/data-bpndelyes[^\n]*confirm\(/.test(code) && /data-bpndelyes/.test(code));
  t('入口の数は、消した分を数えない', /bpnCollect\(bpnH,bpnS,bpnX\)\.forEach\(it=>\{ if\(it\.off\) return; nJob\+\+;/.test(src));
  const vs = ['index_dev.html', 'mobile.html', 'customers.html'].map(f => { const x = fs.readFileSync(path.join(DIR, f), 'utf8'); return [(x.match(/(?:APP_VERSION|MOBILE_VERSION)\s*=\s*'([\d.]+)'/) || [])[1], (x.match(/__APP_BUILD='(build-\d+)'/) || [])[1]]; });
  t('版とビルドの印は3ファイルそろっている', vs.every(v => v[0] === vs[0][0] && v[1] === vs[0][1]) && !!vs[0][0], vs);

  const server = http.createServer((req, rs) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p === 'index_dev.html') { rs.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); rs.end(fs.readFileSync(HTML, 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return; }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { rs.writeHead(404); rs.end('nf'); return; } rs.writeHead(200, { 'Content-Type': /\.js$/.test(p) ? 'application/javascript' : 'application/octet-stream' }); rs.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await ctx.addInitScript(signedInInit, [ME, STOR]);
  await ctx.route('https://www.gstatic.com/firebasejs/**', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: route.request().url().indexOf('firebase-app-compat') >= 0 ? FAKE_FB + NL + '(function(){ if (localStorage.getItem("__seeded")) return; localStorage.setItem("__seeded","1"); const s=' + JSON.stringify(SEED) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();' : '' }));
  await ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', body: 'null' }));
  const page = await ctx.newPage(); const errs = [], dialogs = [];
  page.on('pageerror', e => errs.push(String(e.message || e).slice(0, 200)));
  page.on('dialog', d => { dialogs.push(d.message()); d.accept().catch(() => {}); });
  const W = ms => page.waitForTimeout(ms);
  await page.goto('http://localhost:' + PORT + '/index_dev.html?dash=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.body.innerText.includes('担当者を選択してください'), null, { timeout: 60000 }).catch(() => {});
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes('検査　太郎')); if (b) b.click(); });
  await W(300);
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes('でログイン')); if (b) b.click(); });
  await page.waitForFunction(() => !!window.__hubSchedSet, null, { timeout: 30000 });
  await W(1500);
  const get = k => page.evaluate(k => window.__fakeFb.get(k), STOR + k);
  const ID1 = 'honten|' + T0 + '|09:00', ID2 = 'honten|' + T0 + '|13:00', ID4 = 'honten|' + T0 + '|14:00', ID3 = 'sanda|' + T0 + '|09:00';
  const q = sel => page.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, sel);
  const attr = (sel, a) => page.evaluate(([s, a]) => { const e = document.querySelector(s); return e ? e.getAttribute(a) : null; }, [sel, a]);
  const fld = k => '[data-bpnk="' + k + '"]';
  const val = k => page.evaluate(s => { const e = document.querySelector(s); return e ? e.value : null; }, fld(k));
  const type = async (k, v) => { const e = await page.$(fld(k)); if (!e) return false; await e.click(); await e.fill(''); if (v) await page.keyboard.type(v); await page.keyboard.press('Tab'); await W(900); return true; };
  const bgOf = sel => page.evaluate(s => { const e = document.querySelector(s); return e ? getComputedStyle(e).backgroundColor : null; }, sel);
  const names = () => page.evaluate(() => [...document.querySelectorAll('[data-bpnname]')].map(e => e.innerText.trim()));
  const rowH = async slot => ((await get('honten-sched'))[T0] || {})[slot];
  const tile = k => q('[data-bpntile="' + k + '"]');
  const C_WHITE = 'rgb(255, 255, 255)', C_AUTO = 'rgb(241, 245, 249)';

  head('① 部品（読み替え・片づけ・言葉）');
  const pure = await page.evaluate(([today, next, mdN, mdP, prev]) => ({
    p1: bpnParseDay(mdN, today), p2: bpnParseDay(mdP, today), p3: bpnParseDay('99/99', today), p4: bpnParseDay('2030/1/5', today),
    s1: bpnDayShow(next, today), c1: bpnClean({ off: 1, out: next.replace(/-0/g, '-') }), c2: bpnClean({ off: 0, out: 'へん' }), c3: bpnClean({ off: true, kyo: 5000 }),
    o1: bpnOutOf({ deliveryDate: today, bpn: { out: next } }), o2: bpnOutOf({ deliveryDate: today }), o3: bpnOutOf({}),
    sum: bpnSummary({ off: 1, out: next, kyo: 5000 }),
    col: bpnCollect({ [today.replace(/-0/g, '-')]: { a: { name: 'あ', work: BP_WORK, bpn: { off: 1 } }, b: { name: 'い', work: BP_WORK, deliveryDate: today, bpn: { out: next } } } }, {}).map(x => [x.row.name, x.off, x.outD]),
  }), [TODAY, NEXT, md(DN), md(DP), iso(DP)]);
  t('納車日の読み替え：年を書かない時は入庫日のあとの その月日（次の月の8日）', pure.p1 === NEXT, pure.p1);
  t('  入庫日の少し前の日も、同じ年のまま読む（1年先へ飛ばさない）', pure.p2 === iso(DP), pure.p2);
  t('  おかしい日は読まない・年を書けばその年', pure.p3 === '' && pure.p4 === '2030-01-05', [pure.p3, pure.p4]);
  t('  画面には「月/日」で出る', pure.s1 === md(DN), pure.s1);
  t('片づけ：out は日付の形に・off は 1 に。おかしい値・0 は持たない', J(pure.c1) === J({ out: NEXT, off: 1 }) && pure.c2 === null && J(pure.c3) === J({ kyo: 5000, off: 1 }), [pure.c1, pure.c2, pure.c3]);
  t('出庫の日：手で入れた日 → 無ければ予約の納車日 → どちらも無ければ空', pure.o1 === NEXT && pure.o2 === TODAY && pure.o3 === '', [pure.o1, pure.o2, pure.o3]);
  t('集める部品：消した印と、手で入れた納車日が付く', J(pure.col) === J([['あ', true, ''], ['い', false, NEXT]]), pure.col);
  t('操作履歴の言葉：「管理表から消した」「納車日」', /管理表から消した/.test(pure.sum) && /納車日 /.test(pure.sum) && /協定額5,000円/.test(pure.sum), pure.sum);

  head('② 管理表を開く');
  await page.click('[data-dashtile="bpn"]'); await W(1200);
  t('鈑金の予約4件が出る（本店3・三田店1）', J(await names()) === J(['鈑金　一郎', '鈑金　二郎', '見積　四郎', '鈑金　三郎']), await names());
  t('「消した分」のボタンは、1件も無い間は出ない', !(await page.$('[data-bpnfilt="off"]')));
  t('★月の分け方のボタン・しぼるのボタンは無い（v3.189.0）', !(await page.$('[data-bpnmode]')) && !(await page.$('[data-bpnfilt="wait"],[data-bpnfilt="kei"],[data-bpnfilt="done"],[data-bpnfilt="mada"]')));
  const before = { H: J(await get('honten-sched')), S: J(await get('sanda-sched')), L: J(await get('honten-lres')) };

  const kind = (id, j) => q('[data-bpnkind="' + id + ':' + j + '"]'), kauto = (id, j) => attr('[data-bpnkindcell="' + id + ':' + j + '"]', 'data-bpnkindauto');
  const kindPick = async (id, j, v) => { await page.click('[data-bpnkind="' + id + ':' + j + '"]'); await W(350); await page.click('[data-bpnkindpick="' + id + ':' + j + ':' + v + '"]'); await W(900); };
  t('★入金種別（金額を入れる前）：一郎（対物・レンタカーなし）＝鈑金修理代は初めから PayPay銀行・レンタカーの行は「選ぶ」', (await kind(ID1, 0)) === 'PayPay銀行' && (await kauto(ID1, 0)) === '1' && (await kind(ID1, 3)) === '選ぶ' && (await kauto(ID1, 3)) === '0', [await kind(ID1, 0), await kind(ID1, 3)]);

  head('③ 支払者：予約カードの保険会社が入る（書き込まない・手で変えられる）');
  // ★v3.181.1：金額を入れる前から出す（鈑金修理代の行はいつも／レンタカー費用の行は、予約にレンタカーが付いている時）
  t('★金額を入れる前：一郎（対物・レンタカーなし）＝鈑金修理代の行に保険会社・レンタカーの行は空', (await val(ID1 + ':l:0:p')) === 'みほん損害保険' && (await attr('[data-bpnpay="' + ID1 + ':0"]', 'data-bpnpayauto')) === '1' && (await val(ID1 + ':l:3:p')) === '' && (await val(ID1 + ':l:1:p')) === '', [await val(ID1 + ':l:0:p'), await val(ID1 + ':l:3:p')]);
  t('★金額を入れる前：三郎（車両保険・レンタカーつき）＝鈑金修理代とレンタカー費用の行に保険会社・免責代／代車／レッカーの行は空', (await val(ID3 + ':l:0:p')) === 'みほん海上保険' && (await val(ID3 + ':l:3:p')) === 'みほん海上保険' && (await attr('[data-bpnpay="' + ID3 + ':3"]', 'data-bpnpayauto')) === '1' && (await val(ID3 + ':l:1:p')) === '' && (await val(ID3 + ':l:2:p')) === '' && (await val(ID3 + ':l:4:p')) === '', [await val(ID3 + ':l:0:p'), await val(ID3 + ':l:3:p'), await val(ID3 + ':l:2:p')]);
  t('  金額を入れる前は、何も書き込んでいない（見せているだけ）', !((await rowH('09:00')).bpn || {}).ln, (await rowH('09:00')).bpn);
  t('  二郎（実費払い）・四郎（案件なし）には出ない', (await attr('[data-bpnpay="' + ID2 + ':0"]', 'data-bpnpayauto')) === '0' && (await val(ID4 + ':l:0:p')) === '');
  // 本番の実物の形：予約カードにレンタカーは付いていないが、レンタカー特約の金額が入っている／レンタカー費用の行に入金種別だけ入れてある
  const patch1 = fn => page.evaluate(([d, f]) => window.__hubSchedSet.honten(prev => { const day = { ...prev[d] }; day['09:00'] = (new Function('r', 'return (' + f + ')(r)'))({ ...day['09:00'] }); return { ...prev, [d]: day }; }), [T0, fn.toString()]);
  await patch1(r => ({ ...r, bp: { ...r.bp, rentToku: '7000' } })); await W(1500);
  t('★レンタカー特約の金額が入っている予約：レンタカー費用の行にも保険会社・入金種別は PayPay銀行（レンタカーが付いていなくても）', (await val(ID1 + ':l:3:p')) === 'みほん損害保険' && (await attr('[data-bpnpay="' + ID1 + ':3"]', 'data-bpnpayauto')) === '1' && (await kind(ID1, 3)) === 'PayPay銀行' && (await kauto(ID1, 3)) === '1', [await val(ID1 + ':l:3:p'), await kind(ID1, 3)]);
  await patch1(r => { const bp = { ...r.bp }; delete bp.rentToku; return { ...r, bp, bpn: { ln: { 3: { k: 'PayPay銀行' } } } }; }); await W(1500);
  t('★レンタカー費用の行に入金種別だけ入れてある予約：その行の支払者にも保険会社', (await val(ID1 + ':l:3:p')) === 'みほん損害保険' && (await val(ID1 + ':l:0:p')) === 'みほん損害保険', [await val(ID1 + ':l:3:p')]);
  await patch1(r => { const o = { ...r }; delete o.bpn; return o; }); await W(1500);
  t('  元に戻すと、レンタカー費用の行は空・入金種別は「選ぶ」', (await val(ID1 + ':l:3:p')) === '' && (await kind(ID1, 3)) === '選ぶ' && !(await rowH('09:00')).bpn, [await val(ID1 + ':l:3:p'), await kind(ID1, 3)]);
  await type(ID1 + ':kyo', '165000'); await type(ID1 + ':ren', '22000');
  let r = await rowH('09:00');
  t('一郎（対物・みほん損害保険）：金額のある行（修理代・レンタカー）の支払者に保険会社が出る', (await val(ID1 + ':l:0:p')) === 'みほん損害保険' && (await val(ID1 + ':l:3:p')) === 'みほん損害保険' && (await attr('[data-bpnpay="' + ID1 + ':0"]', 'data-bpnpayauto')) === '1', [await val(ID1 + ':l:0:p'), await val(ID1 + ':l:3:p')]);
  t('  免責代の行（お客様が払う分）と、金額の無い代車費用・レッカー代の行には入れない', (await val(ID1 + ':l:1:p')) === '' && (await val(ID1 + ':l:2:p')) === '' && (await val(ID1 + ':l:4:p')) === '' && (await attr('[data-bpnpay="' + ID1 + ':1"]', 'data-bpnpayauto')) === '0', [await val(ID1 + ':l:1:p'), await val(ID1 + ':l:2:p')]);
  t('★保険会社の名前は書き込んでいない（見せているだけ）', !r.bpn.ln && r.bpn.kyo === 165000, r.bpn);
  await type(ID1 + ':l:0:p', 'お客様');
  r = await rowH('09:00');
  t('★手で「お客様」に変えられる（その行だけ保存される）', r.bpn.ln && r.bpn.ln[0].p === 'お客様' && !r.bpn.ln[3] && (await val(ID1 + ':l:0:p')) === 'お客様' && (await attr('[data-bpnpay="' + ID1 + ':0"]', 'data-bpnpayauto')) === '0' && (await val(ID1 + ':l:3:p')) === 'みほん損害保険', r.bpn.ln);
  await page.click('[data-bpntoday="' + ID1 + ':0"]'); await W(700); await page.click('[data-bpntoday="' + ID1 + ':3"]'); await W(700);
  const tip1 = await attr('[data-bpnkei="' + ID1 + ':3"]', 'title');
  t('  ［経］をなぞった合計は、支払者ごと（レンタカー＝保険会社から 22,000円だけ）', /みほん損害保険 から入った分の合計：22,000円/.test(tip1 || ''), tip1);
  await type(ID1 + ':l:0:p', '');
  r = await rowH('09:00');
  t('★空にすると、保険会社に戻る（手で入れた名前は消える）', !(r.bpn.ln[0] || {}).p && (await val(ID1 + ':l:0:p')) === 'みほん損害保険', [r.bpn.ln, await val(ID1 + ':l:0:p')]);
  const tip2 = await attr('[data-bpnkei="' + ID1 + ':3"]', 'title');
  t('  そろうと合計も一緒になる（修理代 115,000＋レンタカー 22,000＝137,000円）', /137,000円/.test(tip2 || ''), tip2);
  await type(ID1 + ':l:0:p', 'みほん損害保険');
  r = await rowH('09:00');
  t('  保険会社と同じ名前を打っても、書き込まない', !(r.bpn.ln[0] || {}).p, r.bpn.ln);
  t('二郎（実費払い）：保険会社は入らない・前に入れた「お客様」はそのまま', (await val(ID2 + ':l:0:p')) === 'お客様' && (await attr('[data-bpnpay="' + ID2 + ':0"]', 'data-bpnpayauto')) === '0');
  await type(ID3 + ':kyo', '200000');
  t('三郎（車両保険・みほん海上保険）：修理代の支払者に保険会社・免責代の行は空', (await val(ID3 + ':l:0:p')) === 'みほん海上保険' && (await val(ID3 + ':l:1:p')) === '', [await val(ID3 + ':l:0:p'), await val(ID3 + ':l:1:p')]);
  t('四郎（案件なし）：何も入らない', (await val(ID4 + ':l:0:p')) === '');

  head('③-2 入金種別：実費でない時（保険の修理）は、鈑金修理代とレンタカーの行が初めから PayPay銀行');
  r = await rowH('09:00');
  t('一郎（対物）：鈑金修理代と、金額を入れたレンタカー費用の行が PayPay銀行', (await kind(ID1, 0)) === 'PayPay銀行' && (await kind(ID1, 3)) === 'PayPay銀行' && (await kauto(ID1, 0)) === '1' && (await kauto(ID1, 3)) === '1', [await kind(ID1, 0), await kind(ID1, 3)]);
  t('  免責代・代車費用・レッカー代の行は「選ぶ」のまま', (await kind(ID1, 1)) === '選ぶ' && (await kind(ID1, 2)) === '選ぶ' && (await kind(ID1, 4)) === '選ぶ' && (await kauto(ID1, 1)) === '0', [await kind(ID1, 1), await kind(ID1, 2), await kind(ID1, 4)]);
  t('★PayPay銀行は書き込んでいない（見せているだけ）', !(r.bpn.ln[0] || {}).k && !(r.bpn.ln[3] || {}).k, r.bpn.ln);
  t('三郎（車両保険・レンタカー付き・金額はまだ）：鈑金修理代も、レンタカーの行も PayPay銀行', (await kind(ID3, 0)) === 'PayPay銀行' && (await kind(ID3, 3)) === 'PayPay銀行' && (await kauto(ID3, 3)) === '1' && (await kind(ID3, 1)) === '選ぶ', [await kind(ID3, 0), await kind(ID3, 3), await kind(ID3, 1)]);
  t('二郎（実費払い）：前に入れた「現金」のまま・ほかの行は「選ぶ」／四郎（案件なし）：何も入らない', (await kind(ID2, 0)) === '現金' && (await kauto(ID2, 0)) === '0' && (await kind(ID2, 3)) === '選ぶ' && (await kind(ID4, 0)) === '選ぶ' && (await kauto(ID4, 0)) === '0', [await kind(ID2, 0), await kind(ID2, 3), await kind(ID4, 0)]);
  if (process.env.SHOT8) { await page.screenshot({ path: process.env.SHOT8 }); console.log('  （画面写真：' + process.env.SHOT8 + '）'); }
  await page.click('[data-bpnkind="' + ID1 + ':0"]'); await W(350);
  const kq = await page.evaluate(k => { const p = document.querySelector('[data-bpnkindpop="' + k + '"]'); return p ? { on: [...p.querySelectorAll('[data-bpnkindon="1"]')].map(e => e.innerText.trim()), clr: !!p.querySelector('[data-bpnkindclr]') } : null; }, ID1 + ':0');
  t('  窓を開くと PayPay銀行 に ✓・戻すボタンは出ない（手で入れた物が無いため）', kq && J(kq.on) === J(['✓ PayPay銀行']) && !kq.clr, kq);
  await page.click('[data-bpnkindpick="' + ID1 + ':0:現金"]'); await W(900);
  r = await rowH('09:00');
  t('★ちがう時は選び直せる（現金）→ その行だけ保存される・レンタカーの行は PayPay銀行 のまま', r.bpn.ln[0].k === '現金' && !(r.bpn.ln[3] || {}).k && (await kind(ID1, 0)) === '現金' && (await kauto(ID1, 0)) === '0' && (await kind(ID1, 3)) === 'PayPay銀行', r.bpn.ln);
  await page.click('[data-bpnkind="' + ID1 + ':0"]'); await W(350);
  const kb = await q('[data-bpnkindclr="' + ID1 + ':0"]');
  await page.click('[data-bpnkindclr="' + ID1 + ':0"]'); await W(900);
  r = await rowH('09:00');
  t('★「PayPay銀行 に戻す」→ 手で入れた種別が消えて、PayPay銀行に戻る', kb === 'PayPay銀行 に戻す' && !(r.bpn.ln[0] || {}).k && (await kind(ID1, 0)) === 'PayPay銀行' && (await kauto(ID1, 0)) === '1', [kb, r.bpn.ln]);
  await kindPick(ID1, 0, 'PayPay銀行');
  r = await rowH('09:00');
  t('  初めの値と同じ PayPay銀行 を選んでも、書き込まない', !(r.bpn.ln[0] || {}).k && (await kind(ID1, 0)) === 'PayPay銀行', r.bpn.ln);
  await kindPick(ID1, 2, 'PayPay銀行');
  r = await rowH('09:00');
  t('  初めの値が無い行（代車費用）で PayPay銀行 を選ぶと、今までどおり保存される', (r.bpn.ln[2] || {}).k === 'PayPay銀行' && (await kauto(ID1, 2)) === '0', r.bpn.ln);
  await page.click('[data-bpnkind="' + ID1 + ':2"]'); await W(350);
  const kb2 = await q('[data-bpnkindclr="' + ID1 + ':2"]');
  await page.click('[data-bpnkindclr="' + ID1 + ':2"]'); await W(900);
  r = await rowH('09:00');
  t('  その行の「空にする」は今までどおり（空に戻る）', kb2 === '空にする' && !(r.bpn.ln[2] || {}).k && (await kind(ID1, 2)) === '選ぶ', [kb2, r.bpn.ln]);
  await page.click('[data-bpnankbtn="' + ID3 + '"]'); await W(350); await page.click('[data-bpnankpick="' + ID3 + ':j"]'); await W(1000);
  t('★案件を「実費払い」に変えると、初めの PayPay銀行 は出なくなる（レンタカーが付いていても）', (await kind(ID3, 0)) === '選ぶ' && (await kind(ID3, 3)) === '選ぶ' && (await kauto(ID3, 0)) === '0', [await kind(ID3, 0), await kind(ID3, 3)]);
  await page.click('[data-bpnankbtn="' + ID3 + '"]'); await W(350); await page.click('[data-bpnankpick="' + ID3 + ':s10"]'); await W(1000);
  const bpBack = (((await get('sanda-sched'))[T0]['09:00']).bp || {});
  t('  案件を車両保険・免責10万に戻すと、また PayPay銀行（保険会社の名前は消えていない）', (await kind(ID3, 0)) === 'PayPay銀行' && (await kind(ID3, 3)) === 'PayPay銀行' && bpBack.anken === 'sharyo' && bpBack.menseki === '10' && bpBack.hoken === 'みほん海上保険', bpBack);

  head('④ 納車日を手で入れる（出庫の欄）');
  t('はじめ：一郎は予約の納車日（灰色）・四郎は空（未定）', (await val(ID1 + ':out')) === md(D0) && (await attr('[data-bpnout="' + ID1 + '"]', 'data-bpnoutman')) === '0' && (await bgOf('[data-bpnout="' + ID1 + '"]')) === C_AUTO && (await val(ID4 + ':out')) === '' && (await attr(fld(ID4 + ':out'), 'placeholder')) === '未定', [await val(ID1 + ':out'), await bgOf('[data-bpnout="' + ID1 + '"]'), await val(ID4 + ':out')]);
  await type(ID4 + ':out', md(D0));
  let r4 = await rowH('14:00');
  t('★四郎に納車日（きょう）を打つ → bpn.out に入る・予約の納車日は書かない・マスは白', r4.bpn && r4.bpn.out === TODAY && r4.deliveryDate === undefined && (await attr('[data-bpnout="' + ID4 + '"]', 'data-bpnoutman')) === '1' && (await bgOf('[data-bpnout="' + ID4 + '"]')) === C_WHITE && /（/.test(await q('[data-bpnout="' + ID4 + '"]') || ''), [r4.bpn, r4.deliveryDate, await q('[data-bpnout="' + ID4 + '"]')]);
  t('  月は変わらないので、知らせは出ない', !(await page.$('[data-bpnmoved]')));
  const b1 = J((await rowH('09:00')).bpn);
  await type(ID1 + ':out', md(D0));
  t('一郎に予約の納車日と同じ日を打っても、何も書かない', J((await rowH('09:00')).bpn) === b1 && (await attr('[data-bpnout="' + ID1 + '"]', 'data-bpnoutman')) === '0');
  await type(ID1 + ':out', md(DN));
  r = await rowH('09:00');
  t('★一郎に次の月の日（' + md(DN) + '）を打つ → 入庫日のあとの年で入る・予約の納車日はそのまま', r.bpn.out === NEXT && r.deliveryDate === TODAY, [r.bpn.out, r.deliveryDate]);
  t('★代車の帯・三田店の予約は1文字も変わらない', J(await get('honten-lres')) === before.L);
  t('★入庫した月で分けるので、次の月の納車日を入れても一郎はこの月の表に残る・行き先の知らせは出ない（v3.189.0）', (await names()).indexOf('鈑金　一郎') >= 0 && !(await page.$('[data-bpnmoved]')) && (await attr('[data-bpnym]', 'data-bpnym')) === YM, [await names(), await q('[data-bpnmoved]')]);
  t('  出庫の欄は打った日・手で入れた印', (await val(ID1 + ':out')) === md(DN) && (await attr('[data-bpnout="' + ID1 + '"]', 'data-bpnoutman')) === '1', [await val(ID1 + ':out')]);
  // カレンダー：手で入れた日には「空にする」が出る
  await page.click(fld(ID1 + ':out')); await W(400);
  const cal1 = await page.evaluate(() => { const c = document.querySelector('[data-bpncal]'); return c ? { mon: c.querySelector('[data-bpncalmon]').getAttribute('data-bpncalmon'), sel: (c.querySelector('[data-bpncalsel]') || { getAttribute: () => '' }).getAttribute('data-bpncalday'), clr: !!c.querySelector('[data-bpncalclr]') } : null; });
  t('★出庫の欄を押すとカレンダーが出る（入っている日に印・「空にする」あり）', !!cal1 && cal1.mon === DN.getFullYear() + '-' + (DN.getMonth() + 1) && cal1.sel === NEXT && cal1.clr, cal1);
  if (process.env.SHOT2) { await page.screenshot({ path: process.env.SHOT2 }); console.log('  （画面写真：' + process.env.SHOT2 + '）'); }
  await page.evaluate(() => { const b = document.querySelector('[data-bpncalclr]'); if (b) b.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); }); await W(1000);
  r = await rowH('09:00');
  t('★「空にする」→ 手で入れた日が消えて、予約の納車日に戻る（表に残ったまま）', r.bpn.out === undefined && r.deliveryDate === TODAY && (await names()).indexOf('鈑金　一郎') >= 0, [r.bpn, await names()]);
  t('  月はそのまま・一郎は予約の納車日に戻っている（予約の納車日・灰色）', (await attr('[data-bpnym]', 'data-bpnym')) === YM && (await names()).indexOf('鈑金　一郎') >= 0 && (await val(ID1 + ':out')) === md(D0) && (await attr('[data-bpnout="' + ID1 + '"]', 'data-bpnoutman')) === '0', [await attr('[data-bpnym]', 'data-bpnym'), await names(), await val(ID1 + ':out')]);
  await page.click(fld(ID1 + ':out')); await W(400);
  t('  予約の納車日のままの欄には「空にする」を出さない', !!(await page.$('[data-bpncal]')) && !(await page.$('[data-bpncalclr]')));
  // カレンダーで日を選ぶ
  const pickDay = iso(new Date(D0.getFullYear(), D0.getMonth(), D0.getDate() === 15 ? 16 : 15));
  await page.evaluate(d => { const b = document.querySelector('[data-bpncalday="' + d + '"]'); if (b) b.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); }, pickDay); await W(1000);
  r = await rowH('09:00');
  t('★カレンダーの日を押すと、その日で入る', r.bpn.out === pickDay && r.deliveryDate === TODAY, [r.bpn.out, pickDay]);
  await type(ID1 + ':out', 'あいう');
  t('  おかしい日にちは書かない（欄が赤くなる）', (await attr(fld(ID1 + ':out'), 'data-bpnbad')) === '1' && (await rowH('09:00')).bpn.out === pickDay);
  await page.click(fld(ID1 + ':out')); await page.keyboard.press('Escape'); await W(400);
  await type(ID1 + ':out', '');
  t('  手で空にしても、予約の納車日に戻る', (await rowH('09:00')).bpn.out === undefined && (await val(ID1 + ':out')) === md(D0));
  await type(ID4 + ':out', md(DN));
  t('四郎も同じ：次の月の納車日を入れても表から出ない・知らせも出ない', (await rowH('14:00')).bpn.out === NEXT && (await names()).indexOf('見積　四郎') >= 0 && !(await page.$('[data-bpnmoved]')), await names());
  await type(ID4 + ':out', md(D0));

  head('⑤ 管理表から消す（見積もりだけの車）');
  await type(ID4 + ':kyo', '50000');
  const n0 = await tile('n'), k0 = await tile('kyo'), w0 = await tile('wait');
  t('消す前：4件・協定額 503,000 に四郎の 50,000 が入っている', /4 件/.test(n0 || '') && /503,000/.test(k0 || ''), [n0, k0, w0]);
  t('どの行にも 🗑 がある', (await page.$$('[data-bpndel]')).length === 4);
  // ★🗑 は大きく・濃く（v3.179.1・ユーザー「削除ボタンはどこにありますか？」→「大きく濃くする」）：白い地＋ふち・うすくしない・番号やお名前に重ならない
  const delLook = await page.evaluate(() => {
    const hit = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
    const txt = el => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
    return [...document.querySelectorAll('[data-bpndel]')].map(b => {
      const td = b.closest('td'), cs = getComputedStyle(b), bb = b.getBoundingClientRect(), tb = td.getBoundingClientRect();
      const num = td.querySelector('div'), nm = td.querySelector('[data-bpnnoname]'), st = td.querySelector('[data-bpnst]');
      return { w: Math.round(bb.width), h: Math.round(bb.height), op: cs.opacity, bg: cs.backgroundColor, bw: parseFloat(cs.borderTopWidth), fs: parseFloat(cs.fontSize),
        inside: bb.left >= tb.left - 0.5 && bb.right <= tb.right + 0.5 && bb.top >= tb.top - 0.5,
        onNum: hit(bb, txt(num)), onName: hit(bb, txt(nm)), onSt: !!st && hit(bb, st.getBoundingClientRect()) };
    });
  });
  t('★🗑 は大きく・濃く：字 16px 以上・たて横 20px 以上・うすくしていない・白い地とふち', delLook.length === 4 && delLook.every(d => d.fs >= 16 && d.w >= 20 && d.h >= 20 && d.op === '1' && d.bg === 'rgb(255, 255, 255)' && d.bw >= 1), delLook);
  t('★🗑 は № のマスの中にあり、番号・お名前・札に重ならない', delLook.every(d => d.inside && !d.onNum && !d.onName && !d.onSt), delLook);
  if (process.env.SHOT6) { await page.screenshot({ path: process.env.SHOT6, clip: { x: 0, y: 150, width: 520, height: 420 } }); console.log('  （画面写真：' + process.env.SHOT6 + '）'); }
  await page.click('[data-bpndel="' + ID4 + '"]'); await W(400);
  t('🗑 を押すと「消す」「やめる」が出る（まだ何も書かない）', !!(await page.$('[data-bpndelyes="' + ID4 + '"]')) && !!(await page.$('[data-bpndelno="' + ID4 + '"]')) && !(await rowH('14:00')).bpn.off);
  if (process.env.SHOT) { await page.screenshot({ path: process.env.SHOT }); console.log('  （画面写真：' + process.env.SHOT + '）'); }
  await page.click('[data-bpndelno="' + ID4 + '"]'); await W(400);
  t('「やめる」→ 元に戻る・何も書かない', !(await page.$('[data-bpndelyes]')) && !!(await page.$('[data-bpndel="' + ID4 + '"]')) && !(await rowH('14:00')).bpn.off);
  await page.click('[data-bpndel="' + ID4 + '"]'); await W(300);
  await page.click('[data-bpnname="' + ID1 + '"]'); await W(400);
  t('ほかの所を押しても、やめた事になる', !(await page.$('[data-bpndelyes]')) && !(await rowH('14:00')).bpn.off);
  const otherB = J([await rowH('09:00'), await rowH('13:00'), await get('sanda-sched')]);
  await page.click('[data-bpndel="' + ID4 + '"]'); await W(300);
  await page.click('[data-bpndelyes="' + ID4 + '"]'); await W(1100);
  r4 = await rowH('14:00');
  t('★「消す」→ 表から消える（3件）・確認の窓は出ない', J(await names()) === J(['鈑金　一郎', '鈑金　二郎', '鈑金　三郎']) && dialogs.length === 0, [await names(), dialogs]);
  t('★予約そのものは消えない・入れてあった金額も残る（off の印が付くだけ）', !!r4 && r4.name === '見積　四郎' && r4.work === 'B' && r4.bookingStatus === 'new' && r4.bpn.off === 1 && r4.bpn.kyo === 50000 && r4.bpn.out === TODAY, r4);
  t('★ほかの予約は1文字も変わらない', J([await rowH('09:00'), await rowH('13:00'), await get('sanda-sched')]) === otherB);
  t('★合計から外れる（3件・協定額 453,000）', /3 件/.test(await tile('n') || '') && /453,000/.test(await tile('kyo') || ''), [await tile('n'), await tile('kyo')]);
  t('  店の見出しも 2件', /本店\s*2 件/.test(await q('[data-bpnstorename="honten"]') || ''), await q('[data-bpnstorename="honten"]'));
  t('★「🗑 消した分 1」のボタンが出る', /消した分\s*1/.test(await q('[data-bpnfilt="off"]') || ''), await q('[data-bpnfilt="off"]'));
  await page.click('[data-dashback]').catch(() => {}); await W(900);
  const tileTxt = await q('[data-dashtile="bpn"]');
  t('  入口の数も、消した分を数えない（入金待ち 2行＝一郎の免責代・三郎の2行のうち…ではなく 3行）', (await attr('[data-bpntilewait]', 'data-bpntilewait')) === '3', tileTxt);
  await page.click('[data-dashtile="bpn"]'); await W(1200);
  await page.click('[data-bpnfilt="off"]'); await W(500);
  t('  消した分を見ている間は「← 表に戻る」が出る（しぼるの「すべて」の代わり）', /表に戻る/.test(await q('[data-bpnfilt="all"]') || '') && (await attr('[data-bpnfilt="off"]', 'data-on')) === '1');
  t('「消した分」を押すと、消した予約だけが出る（↩ 戻す あり・🗑 なし）', J(await names()) === J(['見積　四郎']) && !!(await page.$('[data-bpnundel="' + ID4 + '"]')) && !(await page.$('[data-bpndel]')) && /消した分 1 件/.test(await q('[data-bpnstorename="honten"]') || ''), [await names(), await q('[data-bpnstorename="honten"]')]);
  if (process.env.SHOT3) { await page.screenshot({ path: process.env.SHOT3 }); console.log('  （画面写真：' + process.env.SHOT3 + '）'); }
  await page.click('[data-bpnundel="' + ID4 + '"]'); await W(1200);
  r4 = await rowH('14:00');
  t('★「↩ 戻す」→ 表に戻る（4件）・金額もそのまま・「消した分」のボタンは消えて、ふつうの表に戻る', r4.bpn.off === undefined && r4.bpn.kyo === 50000 && J(await names()) === J(['鈑金　一郎', '鈑金　二郎', '見積　四郎', '鈑金　三郎']) && !(await page.$('[data-bpnfilt="off"]')) && /4 件/.test(await tile('n') || ''), [r4.bpn, await names()]);
  // 何も入れていない予約を消す → 戻す＝bpn そのものが無くなる
  await type(ID4 + ':kyo', ''); await type(ID4 + ':out', '');
  t('  金額も納車日も空にすると、bpn そのものが無くなる', (await rowH('14:00')).bpn === undefined, await rowH('14:00'));
  await page.click('[data-bpndel="' + ID4 + '"]'); await W(300); await page.click('[data-bpndelyes="' + ID4 + '"]'); await W(1100);
  t('  何も入れていない予約も消せる（off だけが入る）', J((await rowH('14:00')).bpn) === J({ off: 1 }));
  await page.click('[data-bpnfilt="off"]'); await W(400); await page.click('[data-bpnundel="' + ID4 + '"]'); await W(1100);
  t('  戻すと、予約は最初と1文字も同じ', J(await rowH('14:00')) === J(R4), await rowH('14:00'));

  head('⑤-2 ボディ色（車名のマスの色分け）');
  const CAR1 = '[data-bpncarcell="' + ID1 + '"]';
  t('はじめ：車名のマスは灰色・小さい 🎨 が出ている', (await bgOf(CAR1)) === C_AUTO && (await attr(CAR1, 'data-bpnbody')) === '' && !!(await page.$('[data-bpnbodyadd="' + ID1 + '"]')) && /ハスラー/.test(await q(CAR1) || ''), [await bgOf(CAR1), await q(CAR1)]);
  const bB = J((await rowH('09:00')).bpn);
  await page.click(CAR1); await W(400);
  t('車名のマスを押すと色の札（16色）が出る（まだ何も書かない）', (await page.$$('[data-bpnbodypop="' + ID1 + '"] [data-bpnbodypick]')).length === 16 && !(await page.$('[data-bpnbodyclr]')) && J((await rowH('09:00')).bpn) === bB);
  if (process.env.SHOT5) { await page.screenshot({ path: process.env.SHOT5 }); console.log('  （画面写真：' + process.env.SHOT5 + '）'); }
  await page.click('[data-bpnbodypick="' + ID1 + ':r"]'); await W(1000);
  r = await rowH('09:00');
  t('★赤を選ぶ → bpn.col に入る・マスが赤・字は白・札は閉じる・🎨 は消える', r.bpn.col === 'r' && (await bgOf(CAR1)) === 'rgb(220, 38, 38)' && (await page.evaluate(s => getComputedStyle(document.querySelector(s)).color, CAR1)) === 'rgb(255, 255, 255)' && !(await page.$('[data-bpnbodypop]')) && !(await page.$('[data-bpnbodyadd="' + ID1 + '"]')) && /赤/.test(await attr(CAR1, 'title') || ''), [r.bpn.col, await bgOf(CAR1)]);
  t('  ほかの項目（協定額・入金日）は変わらない・予約の車名も変わらない', r.bpn.kyo === 165000 && r.carType === 'ハスラー' && J({ ...r.bpn, col: undefined }) === bB, r.bpn);
  await page.click(CAR1); await W(400);
  t('  もう一度押すと、選んである色に ✓・「色なし」が出る', (await attr('[data-bpnbodypick="' + ID1 + ':r"]', 'data-bpnbodyon')) === '1' && !!(await page.$('[data-bpnbodyclr="' + ID1 + '"]')));
  await page.click('[data-bpnname="' + ID2 + '"]'); await W(400);
  t('  ほかの所を押すと、選ばずに閉じる', !(await page.$('[data-bpnbodypop]')) && (await rowH('09:00')).bpn.col === 'r');
  await page.click(CAR1); await W(300); await page.click('[data-bpnbodypick="' + ID1 + ':w"]'); await W(1000);
  t('  白に変えられる（マスは白）', (await rowH('09:00')).bpn.col === 'w' && (await bgOf(CAR1)) === C_WHITE);
  await page.click(CAR1); await W(300); await page.click('[data-bpnbodyclr="' + ID1 + '"]'); await W(1000);
  t('★「色なし」→ 色が外れて灰色に戻る', (await rowH('09:00')).bpn.col === undefined && J((await rowH('09:00')).bpn) === bB && (await bgOf(CAR1)) === C_AUTO);
  const cl = await page.evaluate(() => [bpnClean({ col: 'r' }), bpnClean({ col: 'zzz' }), bpnSummary({ col: 'n' })]);
  t('  片づけ：知らない色は持たない／操作履歴の言葉「ボディ色 紺」', J(cl[0]) === J({ col: 'r' }) && cl[1] === null && /ボディ色 紺/.test(cl[2]), cl);
  await page.click('[data-bpncarcell="' + ID3 + '"]'); await W(300); await page.click('[data-bpnbodypick="' + ID3 + ':n"]'); await W(1000);
  await page.click(CAR1); await W(300); await page.click('[data-bpnbodypick="' + ID1 + ':r"]'); await W(1000);
  t('  三田店の予約にも付けられる（紺）', ((await get('sanda-sched'))[T0]['09:00'].bpn || {}).col === 'n');

  head('⑤-3 選ぶ窓（案件内容・入金種別・ボディ色）は、表の下の方の行でも全体が見える');
  // 画面を低くして、いちばん下の予約のマスを、表の入れ物の下の端の近くへ送る（＝直す前は、窓の下が入れ物の外へ出て切れた）
  await page.setViewportSize({ width: 1366, height: 640 }); await W(700);
  const toBottom = sel => page.evaluate(s => { const box = document.querySelector('[data-bpnbox]'), c = document.querySelector(s); if (!box || !c) return null;
    box.scrollTop = 0; const b = box.getBoundingClientRect(), r = c.getBoundingClientRect(); box.scrollTop = Math.max(0, r.top - (b.bottom - 46)); const r2 = c.getBoundingClientRect();
    return { gap: Math.round(b.bottom - r2.top), boxH: Math.round(b.height) }; }, sel);
  const popLook = sel => page.evaluate(s => { const el = document.querySelector(s), box = document.querySelector('[data-bpnbox]'); if (!el || !box) return null;
    const b = box.getBoundingClientRect(), th = box.querySelector('thead').getBoundingClientRect(), r = el.getBoundingClientRect();
    const keep = el.style.transform; el.style.transform = ''; const r0 = el.getBoundingClientRect(); el.style.transform = keep;
    const btns = [...el.querySelectorAll('button')], last = btns[btns.length - 1], lr = last.getBoundingClientRect();
    const hitEl = document.elementFromPoint(lr.left + lr.width / 2, lr.top + lr.height / 2);
    return { fit: el.getAttribute('data-bpnpopfit') || '', in: r.top >= th.bottom - 0.5 && r.bottom <= Math.min(b.bottom, innerHeight) + 0.5 && r.left >= b.left - 0.5 && r.right <= Math.min(b.right, innerWidth) + 0.5,
      was: Math.round(r0.bottom - Math.min(b.bottom, innerHeight)), lastOk: !!hitEl && (hitEl === last || last.contains(hitEl)), n: btns.length, h: Math.round(r.height) }; }, sel);
  const ANK3 = '[data-bpnankbtn="' + ID3 + '"]';
  let tb = await toBottom('[data-bpnankcell="' + ID3 + '"]');
  await page.click(ANK3); await W(400);
  let pl = await popLook('[data-bpnankpop="' + ID3 + '"]');
  t('（前提）いちばん下の予約の案件のマスが、表の下の端の近くにある・ずらさなければ窓は下にはみ出す', !!tb && tb.gap <= 60 && !!pl && pl.was > 20, [tb, pl]);
  t('★案件内容の窓：全体が表の中に見える（下で切れない）・6つのボタンのいちばん下まで押せる', !!pl && pl.in && pl.lastOk && pl.n === 6 && !!pl.fit, pl);
  if (process.env.SHOT7) { await page.screenshot({ path: process.env.SHOT7 }); console.log('  （画面写真：' + process.env.SHOT7 + '）'); }
  const bp3 = J((await get('sanda-sched'))[T0]['09:00'].bp);
  await page.click('[data-bpnankpick="' + ID3 + ':s5"]'); await W(1000);
  t('  ずらした窓のボタンで選べる（車両保険・免責5万）', J((await get('sanda-sched'))[T0]['09:00'].bp) !== bp3 && ((await get('sanda-sched'))[T0]['09:00'].bp || {}).menseki === '5' && !(await page.$('[data-bpnankpop]')), (await get('sanda-sched'))[T0]['09:00'].bp);
  await toBottom('[data-bpnankcell="' + ID3 + '"]'); await page.click(ANK3); await W(300); await page.click('[data-bpnankpick="' + ID3 + ':s10"]'); await W(1000);
  tb = await toBottom('[data-bpnkindcell="' + ID3 + ':0"]');
  await page.click('[data-bpnkind="' + ID3 + ':0"]'); await W(400);
  pl = await popLook('[data-bpnkindpop="' + ID3 + ':0"]');
  t('★入金種別の窓も、下で切れない', !!pl && pl.in && pl.lastOk, [tb, pl]);
  await page.click('[data-bpnname="' + ID3 + '"]'); await W(300);
  tb = await toBottom('[data-bpncarcell="' + ID3 + '"]');
  await page.click('[data-bpncarcell="' + ID3 + '"]', { position: { x: 6, y: 6 } }); await W(400);
  pl = await popLook('[data-bpnbodypop="' + ID3 + '"]');
  t('★ボディ色の札も、下で切れない', !!pl && pl.in && pl.lastOk, [tb, pl]);
  await page.click('[data-bpnname="' + ID3 + '"]'); await W(300);
  await page.setViewportSize({ width: 1366, height: 768 }); await W(700);
  await page.evaluate(() => { const b = document.querySelector('[data-bpnbox]'); if (b) b.scrollTop = 0; }); await W(200);
  await page.click('[data-bpnankbtn="' + ID1 + '"]'); await W(400);
  pl = await popLook('[data-bpnankpop="' + ID1 + '"]');
  t('  上の方の行では、今までどおりマスのすぐ下に出る（ずらさない）', !!pl && pl.in && pl.fit === '', pl);
  await page.click('[data-bpnname="' + ID2 + '"]'); await W(300);

  head('⑥ 幅1366 の画面でのおさまり');
  await page.evaluate(() => { const b = document.querySelector('[data-bpnbox]'); if (b) b.scrollLeft = 0; }); await W(300);
  const fit = await page.evaluate(() => { const box = document.querySelector('[data-bpnbox]').getBoundingClientRect(); const th = [...document.querySelectorAll('[data-bpntable] thead th')].find(e => /入金予定/.test(e.innerText)); const no = document.querySelector('[data-bpnno]').getBoundingClientRect(), out = document.querySelector('[data-bpnout]').getBoundingClientRect(); const rows = [...document.querySelectorAll('tr[data-bpnsub="0"]')].map(e => Math.round(e.parentElement.querySelector('[data-bpnno]') ? e.querySelector('[data-bpnno]').getBoundingClientRect().height : 0)); const ths = [...document.querySelectorAll('[data-bpntable] thead th')].map(e => e.innerText.replace(/\s+/g, '') + ':' + Math.round(e.getBoundingClientRect().width)).join(' ');
    return { right: Math.round(th.getBoundingClientRect().right), box: Math.round(box.right), noW: Math.round(no.width), outW: Math.round(out.width), rows, ths }; });
  t('★「入金予定金額」の見出しまで見える（右へ送らなくても）', fit.right <= fit.box + 1, fit);
  t('  № のマスは広がっていない（100px まで）・出庫の列は 72px まで', fit.noW <= 100 && fit.outW <= 72, fit);
  t('  1件ぶんの高さは 190px まで（🗑 を足しても行が伸びていない）', fit.rows.every(h => h > 0 && h <= 190), fit.rows);
  if (process.env.SHOT4) { await page.screenshot({ path: process.env.SHOT4 }); console.log('  （画面写真：' + process.env.SHOT4 + '）'); }
  head('⑦ 前の月の行：出庫が未定の欄のカレンダーは、入庫日の月から開く（v3.185.1）');
  // ★それまでの検査は、予約をいつも「きょう」に置いていた＝前の月の行（本番にいちばん多い「出庫 未定」）を1回も押していなかった
  const DQ = new Date(D0.getFullYear(), D0.getMonth() - 1, 20), TQ = dk(DQ), ISOQ = iso(DQ), YMQ = ISOQ.slice(0, 7), MONQ = DQ.getFullYear() + '-' + (DQ.getMonth() + 1), ID5 = 'honten|' + TQ + '|10:00';
  const PICKQ = iso(new Date(DQ.getFullYear(), DQ.getMonth(), 25));
  const R5 = { name: '入庫　五郎', carType: 'ワゴンR', no: '5050', work: 'B', qkind: [], content: '前の月に入庫', staff: '検査　太郎', store: 'honten', bookingStatus: 'new', at: 1005, id: 1005 };
  await page.evaluate(([d, r]) => window.__hubSchedSet.honten(prev => ({ ...prev, [d]: { ...(prev[d] || {}), '10:00': r } })), [TQ, R5]); await W(900);
  for (let i = 0; i < 4 && (await attr('[data-bpnym]', 'data-bpnym')) !== YMQ; i++) { await page.click('[data-bpnnav="' + ((await attr('[data-bpnym]', 'data-bpnym')) > YMQ ? '-1' : '1') + '"]'); await W(700); }
  t('前の月を開くと、出庫が未定の五郎が出ている', (await attr('[data-bpnym]', 'data-bpnym')) === YMQ && (await names()).indexOf('入庫　五郎') >= 0 && (await val(ID5 + ':out')) === '' && (await attr('[data-bpnout="' + ID5 + '"]', 'data-bpnoutday')) === '', [await attr('[data-bpnym]', 'data-bpnym'), await names()]);
  await page.click(fld(ID5 + ':out')); await W(400);
  const calQ = await page.evaluate(() => { const c = document.querySelector('[data-bpncal]'); if (!c) return null; const b = c.querySelector('[data-bpncalbase]'); return { mon: c.querySelector('[data-bpncalmon]').getAttribute('data-bpncalmon'), base: b ? b.getAttribute('data-bpncalday') : '', title: b ? b.getAttribute('title') : '' }; });
  t('★空の出庫の欄のカレンダーは【入庫日の月】で開く（今日の月ではない）', !!calQ && calQ.mon === MONQ, [calQ, MONQ]);
  t('  カレンダーの入庫日に印が付いている', !!calQ && calQ.base === ISOQ && calQ.title === '入庫日', calQ);
  await page.click('[data-bpncalday="' + PICKQ + '"]'); await W(1300);
  const r5 = ((await get('honten-sched'))[TQ] || {})['10:00'] || {};
  t('★開いたカレンダーでそのまま日を押す → その行に日が入って、表に残る（ほかの月へ出ていかない）', (r5.bpn || {}).out === PICKQ && (await names()).indexOf('入庫　五郎') >= 0 && (await val(ID5 + ':out')) === md(new Date(DQ.getFullYear(), DQ.getMonth(), 25)) && (await attr('[data-bpnout="' + ID5 + '"]', 'data-bpnoutman')) === '1' && !(await page.$('[data-bpnmoved]')), [r5.bpn, await val(ID5 + ':out'), await names()]);
  t('  予約のほかの項目は変わっていない', r5.name === R5.name && r5.carType === R5.carType && r5.at === 1005 && !r5.deliveryDate, r5);
  await page.click(fld(ID5 + ':l:0:d')); await W(400);
  const calD = await page.evaluate(() => { const c = document.querySelector('[data-bpncal]'); return c ? { mon: c.querySelector('[data-bpncalmon]').getAttribute('data-bpncalmon'), base: !!c.querySelector('[data-bpncalbase]') } : null; });
  t('  入金日の欄（空）は、今までどおり今日の月で開く・入庫日の印は無い', !!calD && calD.mon === D0.getFullYear() + '-' + (D0.getMonth() + 1) && !calD.base, calD);
  await page.keyboard.press('Escape'); await W(300);
  if (process.env.SHOT9) { await page.click(fld(ID5 + ':out')); await W(400); await page.screenshot({ path: process.env.SHOT9 }); console.log('  （画面写真：' + process.env.SHOT9 + '）'); await page.keyboard.press('Escape'); await W(300); }
  head('⑧ 鈑金修理代・免責代のマスも打てる（スケジュールから来た行）（v3.186.0）');
  { const r5 = async () => ((await get('honten-sched'))[TQ] || {})['10:00'] || {};
    const bad = k => attr(fld(k), 'data-bpnbad');
    await type(ID5 + ':a0', '80000'); let r = await r5();
    t('★鈑金修理代を打つ → 協定額に入る（免責なし＝同じ額）', (r.bpn || {}).kyo === 80000 && (await val(ID5 + ':kyo')) === '80,000' && (await val(ID5 + ':a0')) === '80,000', [r.bpn, await val(ID5 + ':kyo')]);
    await type(ID5 + ':a1', '30000'); r = await r5();
    t('★免責代を打つ（3万＝ボタンに無い額）→ 予約の鈑金の詳細の免責に入る・鈑金修理代 50,000', r.bp && String(r.bp.menseki) === '3' && r.bpn.kyo === 80000 && (await val(ID5 + ':a0')) === '50,000' && (await val(ID5 + ':a1')) === '30,000', [r.bp, r.bpn, await val(ID5 + ':a0')]);
    await type(ID5 + ':a0', '100000'); r = await r5();
    t('  鈑金修理代を打ち直す → 協定額＝打った額＋免責代（130,000）', r.bpn.kyo === 130000 && String(r.bp.menseki) === '3' && (await val(ID5 + ':kyo')) === '130,000', [r.bpn, r.bp]);
    await type(ID5 + ':a1', '35000'); r = await r5();
    t('  1万円きざみでない免責代は入らない（赤・保存しない）', (await bad(ID5 + ':a1')) === '1' && String(r.bp.menseki) === '3', [await bad(ID5 + ':a1'), r.bp]);
    await page.keyboard.press('Escape'); await page.click(fld(ID5 + ':a1')); await page.keyboard.press('Escape'); await W(300);
    t('  予約のほかの項目は変わっていない', r.name === R5.name && r.carType === R5.carType && r.at === 1005 && r.content === R5.content && r.staff === R5.staff, r);
    await page.click('[data-bpnname="' + ID5 + '"]'); await W(400);
    t('  スケジュールから来た行は、お名前のマスを押しても窓は開かない（予約カードの項目）', !(await page.$('[data-bpnxmodal]')) && (await attr('[data-bpnname="' + ID5 + '"]', 'data-bpnxcell')) === null);
    await page.click('[data-bpnnav="1"]'); await W(900);
    for (let i = 0; i < 3 && (await attr('[data-bpnym]', 'data-bpnym')) !== YM; i++) { await page.click('[data-bpnnav="' + ((await attr('[data-bpnym]', 'data-bpnym')) > YM ? '-1' : '1') + '"]'); await W(700); }
    t('  実費払いの予約（二郎）の免責代は、打てない（欄なし）', (await attr('[data-bpnamt="' + ID2 + ':1"]', 'data-bpnamtfix')) === '1' && !(await page.$(fld(ID2 + ':a1'))) && !!(await page.$(fld(ID2 + ':a0'))), await attr('[data-bpnym]', 'data-bpnym')); }
  head('⑨ 入庫日を表の上で直す（スケジュールから来た行）（v3.187.0）');
  { const r5 = async () => ((await get('honten-sched'))[TQ] || {})['10:00'] || {}, keys = async () => J(Object.keys((await get('honten-sched'))[TQ] || {}).sort());
    const src = fs.readFileSync(HTML, 'utf8');
    t('見張り：入庫の欄がある（:in）・手で入れた日は bpn.in・予約の日（entryDate）へ書く所は無い', src.indexOf("dkey={id+':in'}") >= 0 && src.indexOf('if(keep) b.in=keep; else delete b.in;') >= 0 && src.indexOf('const bpnInOf=(row,dk)=>') >= 0 && !/setIn=[\s\S]{0,1800}entryDate\s*[:=][^=]/.test(src));
    for (let i = 0; i < 3 && (await attr('[data-bpnym]', 'data-bpnym')) !== YMQ; i++) { await page.click('[data-bpnnav="' + ((await attr('[data-bpnym]', 'data-bpnym')) > YMQ ? '-1' : '1') + '"]'); await W(700); }
    const k0 = await keys(), other0 = J({ ...(await get('honten-sched')), [TQ]: 0 }), D17 = new Date(DQ.getFullYear(), DQ.getMonth(), 17), D18 = new Date(DQ.getFullYear(), DQ.getMonth(), 18);
    t('入庫のマスは打てる欄（予約の日が入っている・手で入れた印なし）', (await val(ID5 + ':in')) === md(DQ) && (await attr('[data-bpnin="' + ID5 + '"]', 'data-bpninman')) === '0' && (await attr('[data-bpnin="' + ID5 + '"]', 'data-bpninday')) === ISOQ, [await val(ID5 + ':in')]);
    await type(ID5 + ':in', md(D17)); let r = await r5();
    t('★入庫日を打つ → 予約の bpn.in に入る（予約の日・枠・事前入庫日は動かない）', (r.bpn || {}).in === iso(D17) && !r.entryDate && r.name === R5.name && r.at === 1005 && (await keys()) === k0 && (await val(ID5 + ':in')) === md(D17) && (await attr('[data-bpnin="' + ID5 + '"]', 'data-bpninman')) === '1', [r.bpn, await val(ID5 + ':in')]);
    t('  金額・出庫日はそのまま／ほかの日の予約は1文字も変わらない', r.bpn.kyo === 130000 && r.bpn.out === PICKQ && J({ ...(await get('honten-sched')), [TQ]: 0 }) === other0, r.bpn);
    await page.click(fld(ID5 + ':in')); await W(400);
    const cal = await page.evaluate(() => { const c = document.querySelector('[data-bpncal]'), m = c && c.querySelector('[data-bpncalmon]'); return c ? { mon: m && m.getAttribute('data-bpncalmon'), clr: !!c.querySelector('[data-bpncalclr]') } : null; });
    t('  欄を押すとカレンダーが、入庫日の月で開く・手で入れた日には「空にする」が出る', !!cal && cal.mon === YMQ.replace(/-0/, '-') || (!!cal && cal.mon === YMQ) ? cal.clr : false, cal);
    await page.evaluate(d => { const b = document.querySelector('[data-bpncalday="' + d + '"]'); b.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); }, iso(D18)); await W(900); r = await r5();
    t('  カレンダーの日を押す → その日が入る', (r.bpn || {}).in === iso(D18) && (await val(ID5 + ':in')) === md(D18), r.bpn);
    await type(ID5 + ':in', md(DQ)); r = await r5();
    t('  予約の日と同じ日を打つ → 手で入れた日は持たない（予約の日のまま）', !('in' in (r.bpn || {})) && (await attr('[data-bpnin="' + ID5 + '"]', 'data-bpninman')) === '0', r.bpn);
    await type(ID5 + ':in', md(D17)); await type(ID5 + ':in', ''); r = await r5();
    t('  空にする → 予約の日に戻る', !('in' in (r.bpn || {})) && (await val(ID5 + ':in')) === md(DQ), [r.bpn, await val(ID5 + ':in')]);
    // 月は入庫した月で分ける（v3.189.0）＝別の月の日を入れる → 行き先の知らせ・その月に出る
    await type(ID5 + ':in', D0.getFullYear() + '/' + (D0.getMonth() + 1) + '/3'); await W(600); r = await r5();
    const mv = await page.evaluate(() => { const e = document.querySelector('[data-bpnmoved]'); return e ? e.innerText : null; });
    t('★入庫日を別の月の日に直す → 知らせが出て、その行は見ている月から出る', (r.bpn || {}).in === iso(new Date(D0.getFullYear(), D0.getMonth(), 3)) && !!mv && /五郎/.test(mv) && (await names()).indexOf('入庫　五郎') < 0, [r.bpn, mv]);
    await page.click('[data-bpnmoved]'); await W(900);
    t('  知らせを押す → その月にその行が出ている（入庫の欄はその日）', (await attr('[data-bpnym]', 'data-bpnym')) === YM && (await names()).indexOf('入庫　五郎') >= 0 && (await val(ID5 + ':in')) === (D0.getMonth() + 1) + '/3', [await attr('[data-bpnym]', 'data-bpnym'), await val(ID5 + ':in')]);
    await type(ID5 + ':in', ''); await W(600); r = await r5();
    for (let i = 0; i < 3 && (await attr('[data-bpnym]', 'data-bpnym')) !== YM; i++) { await page.click('[data-bpnnav="' + ((await attr('[data-bpnym]', 'data-bpnym')) > YM ? '-1' : '1') + '"]'); await W(700); }
    t('  空に戻す → 予約の日に戻っている・予約のほかの項目は最後まで変わっていない', !('in' in (r.bpn || {})) && r.name === R5.name && r.carType === R5.carType && r.content === R5.content && r.staff === R5.staff && (await keys()) === k0, r); }
  head('⑩ 乗り換えの印（番号のマスのボタン）（v3.190.0）');
  { const nk = id => page.evaluate(id => { const b = document.querySelector('[data-bpnnk="' + id + '"]'); if (!b) return null; const td = b.closest('td'), r = b.getBoundingClientRect(), tr = td.getBoundingClientRect(), d = td.querySelector('[data-bpndel]'), dr = d && d.getBoundingClientRect();
      return { on: b.getAttribute('data-on'), txt: b.innerText.trim(), inNo: td.getAttribute('data-bpnno') === id, inside: r.left >= tr.left - 1 && r.right <= tr.right + 1 && r.bottom <= tr.bottom + 1, hitDel: !!dr && !(r.right <= dr.left || r.left >= dr.right || r.bottom <= dr.top || r.top >= dr.bottom), h: Math.round(tr.height), w: Math.round(tr.width), bg: getComputedStyle(b).backgroundColor }; }, id);
    const cl = await page.evaluate(() => [bpnClean({ nk: 1 }), bpnClean({ nk: 'x', kyo: 100 }), bpnClean({ nk: 0, kyo: 100 }), bpnSummary({ nk: 1, kyo: 5000 })]);
    t('部品：乗り換えの印（nk）は 1 だけを持つ・無い時は項目を持たない・操作履歴の言葉に「乗り換え」', J(cl[0]) === J({ nk: 1 }) && cl[1].nk === 1 && !('nk' in cl[2]) && /乗り換え/.test(cl[3]), cl);
    for (let i = 0; i < 3 && (await attr('[data-bpnym]', 'data-bpnym')) !== YM; i++) { await page.click('[data-bpnnav="' + ((await attr('[data-bpnym]', 'data-bpnym')) > YM ? '-1' : '1') + '"]'); await W(700); }
    await page.evaluate(id => document.querySelector('[data-bpnno="' + id + '"]').scrollIntoView({ block: 'center' }), ID1); await W(300);
    const ids = await page.evaluate(() => [[...document.querySelectorAll('[data-bpnno]')].length, [...document.querySelectorAll('[data-bpnnk]')].length]);
    const n0 = await nk(ID1), r0 = await rowH('09:00'), oth0 = J({ ...(await get('honten-sched')), [T0]: { ...((await get('honten-sched'))[T0]), '09:00': 0 } }), s0 = J(await get('sanda-sched'));
    t('★どの行にも、番号のマスの中に「乗り換え」のボタン（はじめは付いていない）', ids[0] > 0 && ids[0] === ids[1] && !!n0 && n0.inNo && n0.on === '0' && n0.txt === '乗り換え', [ids, n0]);
    t('  ボタンはマスの中に収まる・🗑 に重ならない・番号のマスは広がらない（100px まで）・1件の高さは 190px まで', n0.inside && !n0.hitDel && n0.w <= 100 && n0.h <= 190, n0);
    await page.click('[data-bpnnk="' + ID1 + '"]'); await W(1100);
    const r1 = await rowH('09:00'), n1 = await nk(ID1);
    t('★押す → その予約の bpn に乗り換えの印が入る・ボタンは色つきの「🔁 乗り換え」', (r1.bpn || {}).nk === 1 && n1.on === '1' && /乗り換え/.test(n1.txt) && n1.bg === 'rgb(190, 24, 93)', [r1.bpn, n1]);
    t('  金額・入金・ほかの項目は変わらない（印が足されただけ）', J({ ...r1.bpn, nk: undefined }) === J({ ...(r0.bpn || {}), nk: undefined }) && J({ ...r1, bpn: 0 }) === J({ ...r0, bpn: 0 }), [r0.bpn, r1.bpn]);
    t('  ほかの予約・三田店は1文字も変わらない', J({ ...(await get('honten-sched')), [T0]: { ...((await get('honten-sched'))[T0]), '09:00': 0 } }) === oth0 && J(await get('sanda-sched')) === s0);
    t('  付けても、番号のマスは広がらない・1件の高さもそのまま', n1.w <= 100 && n1.h === n0.h && n1.inside && !n1.hitDel, [n0, n1]);
    const tot0 = await q('[data-bpntotbox]');
    if (!(await page.$('[data-bpnamtq]'))) { await page.click('[data-bpnamtbtn]'); await W(250); } await page.fill('[data-bpnamtq]', '乗り換え'); await W(350);
    const hit = await page.evaluate(() => [...document.querySelectorAll('[data-bpnamthit]')].map(e => e.innerText.replace(/\s+/g, ' ')));
    t('★「🔍 さがす」に「乗り換え」と打つ → 印を付けた車だけが出る', hit.length === 1 && /一郎/.test(hit[0]), hit);
    await page.fill('[data-bpnamtq]', ''); await page.keyboard.press('Escape'); await W(300);
    if (process.env.SHOT10) { await page.screenshot({ path: process.env.SHOT10 }); console.log('  （画面写真：' + process.env.SHOT10 + '）'); }
    await page.click('[data-bpnnk="' + ID1 + '"]'); await W(1100);
    const r2 = await rowH('09:00'), n2 = await nk(ID1);
    t('★もう一度押す → 印が外れる（予約は押す前と1文字も同じ）', !('nk' in (r2.bpn || {})) && J(r2) === J(r0) && n2.on === '0' && n2.txt === '乗り換え', [r2.bpn, n2]);
    t('  「この月の合計」は、印を付けても外しても変わらない（印だけ＝金額の計算は変えない）', (await q('[data-bpntotbox]')) === tot0); }
  head('⑪ 乗り換えの行：鈑金修理代を協定額と別に手で直す（v3.191.0）');
  { const u = await page.evaluate(() => { const c = b => { const r = bpnCalc({ bpn: b, bp: {} }); return [r.amt[0], r.kyo, r.arari, r.st, r.yotei, r.smOn]; };
      return { cl: [bpnClean({ nk: 1, sm: 0 }), bpnClean({ sm: '770000' }), bpnClean({ kyo: 5 }), bpnClean({ nk: 1, sm: '' }), bpnClean({ nk: 1, sm: {} })],
        a: c({ nk: 1, kyo: 770000, sm: 0, parts: [{ w: 'x', a: 100000 }] }), b: c({ nk: 1, sm: 770000 }), n: c({ kyo: 770000, sm: 0 }), k: c({ nk: 1, kyo: 770000 }), m: c({ kyo: 0 }),
        sum: bpnSummary({ nk: 1, kyo: 770000, sm: 0 }), mg: bpnDupMerge({ bpn: { nk: 1 } }, { bpn: { kyo: 5, sm: 7 } }, 'x').bpn }; });
    t('部品：手で直した修理代（sm）は 0 でも持つ・空や形の違う物は持たない', J(u.cl[0]) === J({ nk: 1, sm: 0 }) && u.cl[1].sm === 770000 && !('sm' in u.cl[2]) && !('sm' in u.cl[3]) && !('sm' in u.cl[4]), u.cl);
    t('部品：乗り換え＋修理代 0 → 修理代 0・協定額と粗利は残る・状態は「入金なし」・入金予定 0', J(u.a) === J([0, 770000, 670000, 'nashi', 0, true]), u.a);
    t('部品：逆の形（協定額 0・修理代 77万）→ 修理代 77万・入金予定 77万・状態は「未入金」', J(u.b) === J([770000, 0, 0, 'mi', 770000, true]), u.b);
    t('部品：乗り換えの印が無い行では、手で直した額は効かない（今までどおり自動）／印だけなら自動のまま', J(u.n) === J([770000, 770000, 770000, 'mi', 770000, false]) && J(u.k) === J([770000, 770000, 770000, 'mi', 770000, false]) && u.m[3] === 'mada', [u.n, u.k, u.m]);
    t('部品：操作履歴の言葉・まとめる時は印と手で直した額を持って行く', /鈑金修理代（手で）0円/.test(u.sum) && u.mg.nk === 1 && u.mg.sm === 7 && u.mg.kyo === 5, [u.sum, u.mg]);
    const row1 = () => rowH('09:00'), a0 = () => val(ID1 + ':a0'), num = s => Number(String(s || '').replace(/[^0-9\-]/g, '')) || 0;
    const geo = () => page.evaluate(id => { const td = document.querySelector('[data-bpnline="' + id + ':0"]'), no = document.querySelector('[data-bpnno="' + id + '"]').getBoundingClientRect(), b = td.querySelector('[data-bpnsmclr]');
      const rg = document.createRange(); rg.selectNodeContents(td.firstChild); const tx = rg.getBoundingClientRect(), tr = td.getBoundingClientRect(), br = b && b.getBoundingClientRect();
      return { w: Math.round(tr.width), h: Math.round(no.height), btn: !!b, clear: !b || (br.left >= tx.right - 0.5 && br.right <= tr.right + 0.5 && br.top >= tr.top - 0.5 && br.bottom <= tr.bottom + 0.5) }; }, ID1);
    const r0 = await row1(), kyo0 = (r0.bpn || {}).kyo || 0;
    await type(ID1 + ':kyo', '770000'); const men = num(await val(ID1 + ':a1')), g0 = await geo(), tot0 = await q('[data-bpntotbox]');
    t('はじめ（印なし）：協定額 77万 → 鈑金修理代は自動（協定額 − 免責代）・「手」の印は無い', num(await a0()) === 770000 - men && !g0.btn && (await attr('[data-bpnamt="' + ID1 + ':0"]', 'data-bpnsm')) === '0', [await a0(), men]);
    await page.click('[data-bpnnk="' + ID1 + '"]'); await W(1100);
    t('乗り換えの印を付けただけでは、鈑金修理代は自動のまま', num(await a0()) === 770000 - men && !('sm' in ((await row1()).bpn || {})) && !(await geo()).btn);
    await type(ID1 + ':a0', ''); let r = await row1(), g = await geo();
    t('★鈑金修理代を消す → その行だけ 0（空）・協定額 77万はそのまま・粗利のマスも「この月の合計」も変わらない', r.bpn.sm === 0 && r.bpn.kyo === 770000 && (await a0()) === '' && (await val(ID1 + ':kyo')) === '770,000' && (await q('[data-bpntotbox]')) === tot0, [r.bpn, await a0()]);
    t('  「手」の印が出る・行の名前に重ならない・列の幅と1件の高さは変わらない', g.btn && g.clear && g.w === g0.w && g.h === g0.h && (await attr('[data-bpnamt="' + ID1 + ':0"]', 'data-bpnsm')) === '1', [g0, g]);
    if (process.env.SHOT11) { await page.screenshot({ path: process.env.SHOT11 }); console.log('  （画面写真：' + process.env.SHOT11 + '）'); }
    await type(ID1 + ':kyo', ''); await type(ID1 + ':a0', '770000'); r = await row1();
    t('★逆の形：協定額を消して、鈑金修理代に 77万 → 協定額は空・修理代は 77万・入金予定に「まだ」', !('kyo' in r.bpn) && r.bpn.sm === 770000 && (await val(ID1 + ':kyo')) === '' && (await a0()) === '770,000' && /まだ/.test(await q('[data-bpnyotei="' + ID1 + '"]')), [r.bpn, await a0()]);
    await type(ID1 + ':kyo', '500000'); r = await row1();
    t('  手で直した後は、協定額を直しても鈑金修理代は動かない', r.bpn.kyo === 500000 && r.bpn.sm === 770000 && (await a0()) === '770,000', r.bpn);
    await page.click('[data-bpnsmclr="' + ID1 + '"]'); await W(1100); r = await row1();
    t('★「手」の印を押す → 自動（協定額 − 免責代）に戻る・印は消える', !('sm' in r.bpn) && r.bpn.kyo === 500000 && num(await a0()) === 500000 - men && !(await geo()).btn, [r.bpn, await a0()]);
    await type(ID1 + ':a0', '123000'); await page.click('[data-bpnnk="' + ID1 + '"]'); await W(1100); r = await row1();
    t('乗り換えの印を外す → 鈑金修理代は自動に戻る（手で直した額は残してある・「手」の印は出ない）', !('nk' in r.bpn) && r.bpn.sm === 123000 && num(await a0()) === 500000 - men && !(await geo()).btn, [r.bpn, await a0()]);
    await page.click('[data-bpnnk="' + ID1 + '"]'); await W(1100);
    t('  印を付け直す → 手で直した額に戻る', (await a0()) === '123,000' && (await geo()).btn);
    await page.click('[data-bpnsmclr="' + ID1 + '"]'); await W(1100); await page.click('[data-bpnnk="' + ID1 + '"]'); await W(1100);
    await type(ID1 + ':a0', String(600000)); r = await row1();
    t('印の無い行は今までどおり：鈑金修理代を直すと、協定額が「直した額 ＋ 免責代」になる', r.bpn.kyo === 600000 + men && !('sm' in r.bpn) && !('nk' in r.bpn), r.bpn);
    await type(ID1 + ':kyo', kyo0 ? String(kyo0) : ''); r = await row1();
    t('  片づけ：予約は ⑪ の前と1文字も同じ', J(r) === J(r0), [r0.bpn, r.bpn]); }
  t('画面のエラーが出ていない', errs.length === 0, errs);

  await browser.close(); server.close();
  console.log(NL + '結果：' + pass + ' 件 OK ／ ' + fail + ' 件 NG');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

// 操作履歴（見るだけ）の検査（v3.140.0・2026-11-29 ユーザー要望・モック mock_oplog.html の A案）
//   ① 記録の部品が3ファイル（index／customers／mobile）に同じ形で入っている
//   ② 見比べ（hubOpDiff）：足した・消した・直した／お名前を直しても「消した＋足した」にしない
//   ③ 本物の保存の通り道（fbTxn／fbSet）を通ると、記録が1行残る。保存の結果は変わらない
//   ④ 残さないもの：個人のマイスケジュール・履歴そのもの・作業中の印
//   ⑤ 顧客リスト・スマホからの保存も残る（どの画面か・だれか）
//   ⑥ 画面（A案）：一覧＋右に中身／種類・人・画面で絞る／90日ぶんからさがす／見るだけ
//   ⑦ 90日より古い履歴だけを片づける（予約には触らない）
//   実行: node oplog_test.js      （Firebase には繋がず、にせの firebase を使う。お名前はすべて架空）
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }

const DIR = __dirname, PORT = 8551, STOR = 'hub-v8-dev-';
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 600)); } };
const ME = { email: 'tanaka@example.com', fbuid: 'uid_tanaka', uid: 'x77', name: '田中実', store: 'honten', role: 'admin' };

// 画面の時計を 2026-10-21（水）10:00 から【進む】ようにする（止めると、続けた操作が全部同じ時刻になる）
const FIX = [2026, 10, 21];
const TODAY = '2026-10-21', YESTERDAY = '2026-10-20';
const ins = (nm, extra) => Object.assign({ name: nm, user: '', carType: 'アルト', no: '1234', course: 2, store: 'honten',
  time: '09:00', staff: '木村', bookingStatus: 'confirmed', seq: 1000 + Math.floor(Math.random() * 1e6) }, extra || {});
const CF = [
  { custId: '202611__1__青木健一__1234', rowIdx: 1, name: '青木 健一', no: 1234, carType: 'タント', expiry: '2026-11-27', status: 'cancel', entryDate: '', staff: '木村', note: 'LINE' },
  { custId: '202611__2__井上美咲__9012', rowIdx: 2, name: '井上 美咲', no: 9012, carType: 'ワゴンR', expiry: '2026-11-12', status: 'none', entryDate: '' },
];
const seed = {
  [STOR + 'insp']: {
    '2026-10-3': [ins('青木　健一', { user: '青木 健一', seq: 11 })],
    '2026-10-22': [ins('森田 大輔', { seq: 21, rcvBy: '木村', rcvAt: 1760000000000 }), ins('松本 由美', { seq: 22 })],
  },
  [STOR + 'insp-arch']: {},
  [STOR + 'inspLimits']: {},
  [STOR + 'honten-sched']: {}, [STOR + 'sanda-sched']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'x77', name: '田中実', myNumber: 77, badge: 'office', store: 'honten' }],
  [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-cdow']: [], [STOR + 'honten-cdate']: [], [STOR + 'sanda-cdow-v2']: [], [STOR + 'sanda-cdate']: [],
  [STOR + 'honten-cars']: [], [STOR + 'sanda-cars']: [], [STOR + 'rentalcars']: [{ id: 'r1', name: 'RAIZE', num: '3928' }],
  [STOR + 'honten-lres']: {}, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {},
  [STOR + 'cf-index']: [{ name: '202611', count: CF.length }],
  [STOR + 'cf-202611-index']: { name: '202611', total: CF.length, chunks: 1 },
  [STOR + 'cf-202611-chunk-0']: CF,
  [STOR + 'custbk']: {}, [STOR + 'cust-updates']: [],
};

// 3ファイルから「記録の部品」を取り出す
const HEAD = '// ★操作履歴の記録（v3.140.0', TAIL = '// ══ 操作履歴の記録：ここまで';
const modOf = f => { const s = fs.readFileSync(path.join(DIR, f), 'utf8').replace(/\r\n/g, '\n'); const a = s.indexOf(HEAD), b = s.indexOf(TAIL); return (a < 0 || b < 0) ? '' : s.slice(a, b); };
const srcOf = f => fs.readFileSync(path.join(DIR, f), 'utf8').replace(/\r\n/g, '\n');

(async () => {
  console.log('\n■ ① 記録の部品が3ファイルに同じ形で入っている（ファイルの中身）');
  const FILES = [['index_dev.html', 'pc'], ['customers.html', 'list'], ['mobile.html', 'sp']];
  const mods = FILES.map(([f]) => modOf(f));
  t('★3ファイルとも部品がある', mods.every(m => m.length > 3000), mods.map(m => m.length));
  const norm = m => m.replace(/const HUB_OP_SCR = '[a-z]+';/, "const HUB_OP_SCR = '?';");
  t('★中身は3つとも同じ（違うのは「どの画面か」の1語だけ）', norm(mods[0]) === norm(mods[1]) && norm(mods[1]) === norm(mods[2]));
  FILES.forEach(([f, scr], i) => {
    const s = srcOf(f);
    t('★' + f + '：画面の印は ' + scr, mods[i].indexOf("const HUB_OP_SCR = '" + scr + "';") >= 0);
    t('★' + f + '：fbSet は【書けた後】に1行残す', /'set ' \+ k\); (markGasUp|fbUp)\(\); hubOpNote\(k, undefined, v, true\); return 'ok'; \}/.test(s));
    t('★' + f + '：fbTxn は【通った後】に1行残す', /\}\), 'txn ' \+ k\);\n\s+(markGasUp|fbUp)\(\);\n\s+if \(r === 'ok' && _op\) hubOpNote\(k, _op\[0\], _op\[1\]\);/.test(s));
    t('★' + f + '：記録を待たない（await hubOpNote と書いていない）', s.indexOf('await hubOpNote') < 0);
  });
  t('★記録の中から fbTxn／fbSet／sSet を呼ばない（記録の記録で回らない）', !/\b(fbTxn|fbSet|sSet|writeVerified)\(/.test(mods[0].replace(/\/\/.*$/gm, '')));
  t('★個人のマイスケジュール（myprv-）は残さない決まりが入っている', /myprv-/.test(mods[0]) && /oplog-/.test(mods[0]) && /auth-/.test(mods[0]));
  t('★控え（fb_backup.js）は操作履歴を入れない', /\/\^oplog-\//.test(srcOf('fb_backup.js')));
  t('★写し（fb_copy／fb_mirror）は操作履歴を写さない', /\/\^oplog-\//.test(srcOf('fb_copy_prod_to_dev.js')) && /\/\^oplog-\//.test(srcOf('fb_mirror_prod_to_dev.js')));
  t('★スケジュール本体に <select> で絞る所を作っていない（日本語入力を英数にしないため）', (() => {
    const s = srcOf('index_dev.html'); const a = s.indexOf('const OpLogPage ='), b = s.indexOf('const DashboardModal = memo(('); return a > 0 && b > a && s.slice(a, b).indexOf('<select') < 0; })());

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
  const ctx = await browser.newContext({ viewport: { width: 1700, height: 980 } });
  await ctx.addInitScript(([me, stor, sd]) => {
    if (location.protocol !== 'http:') return;      // about:blank では何もしない
    if (localStorage.getItem('__seeded')) return;
    localStorage.setItem('__seeded', '1');
    localStorage.setItem('__fakeFbUser', JSON.stringify({ email: me.email, uid: me.fbuid }));
    const st = {};
    st['meta/allowed'] = { [me.email.replace(/\./g, ',')]: { email: me.email, name: me.name, store: me.store, uid: me.uid, role: me.role, active: true, kind: 'staff' } };
    st['devices/dev1'] = { env: stor, e: me.email, n: me.name, names: [me.name], s: me.store, k: 'own', l: 't', at: 1, last: Date.now() };
    for (const k in sd) st['kv/' + k] = { v: JSON.stringify(sd[k]), u: Date.now() };
    localStorage.setItem('__fakeFbStore', JSON.stringify(st));
    localStorage.setItem(stor + 'auth-devid', 'dev1');
    localStorage.setItem(stor + 'auth-mine', JSON.stringify([{ uid: me.uid, name: me.name, store: me.store, email: me.email }]));
    localStorage.setItem(stor + 'auth-kind', 'own');
  }, [ME, STOR, seed]);
  await ctx.addInitScript(([y, m, d]) => {
    if (location.protocol !== 'http:') return;
    const DT = Date;
    let off = Number(localStorage.getItem('__clockOff') || 0);
    if (!off) { off = new DT(y, m - 1, d, 10, 0, 0).getTime() - DT.now(); localStorage.setItem('__clockOff', String(off)); }
    window.Date = class extends DT { constructor(...a) { if (a.length) super(...a); else super(DT.now() + off); } static now() { return DT.now() + off; } };
  }, FIX);
  const FAKE = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
  await ctx.route('https://www.gstatic.com/firebasejs/**', r =>
    r.fulfill({ status: 200, contentType: 'application/javascript', body: r.request().url().indexOf('firebase-app-compat') >= 0 ? FAKE : '' }));
  await ctx.route('https://script.google.com/**', r => r.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  page.on('dialog', async d => { await d.accept().catch(() => {}); });
  const click = (x) => page.evaluate(s => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes(s) && e.offsetParent !== null); if (b) { b.click(); return true; } return false; }, x);
  const see = async (s, ms = 20000) => { try { await page.waitForFunction(x => document.body.innerText.includes(x), s, { timeout: ms }); return true; } catch (e) { return false; } };
  const login = async (q) => {
    await page.goto('http://localhost:' + PORT + '/index_dev.html' + (q || ''), { waitUntil: 'domcontentloaded' });
    await see(ME.name); await click(ME.name); await click('でログイン');
    await see('スケジュール'); await click('このまま使う');
    await page.waitForTimeout(2400);
  };
  const logOf = (day, pg) => (pg || page).evaluate(([k]) => { const v = window.__fakeFb.get(k); return (v && v.e) || []; }, [STOR + 'oplog-' + day]);
  const wait = ms => page.waitForTimeout(ms);
  await login();

  console.log('\n■ ② 見比べ（どこが変わったかを取り出す）');
  const d2 = await page.evaluate(() => {
    const row = (n, x) => Object.assign({ name: n, carType: 'アルト', no: '1', time: '09:00', course: 2, bookingStatus: 'confirmed' }, x || {});
    const B = { '2026-10-22': [row('甲', { seq: 1 }), row('乙', { seq: 2, note: '前の備考' })], '2026-10-23': [row('丙', { seq: 3 })] };
    const A = { '2026-10-22': [row('甲', { seq: 1 }), row('乙', { seq: 2, note: '後の備考', id: 999 })], '2026-10-24': [row('丁', { seq: 4 })] };
    const insp = hubOpDiff('insp', B, A);
    // お名前を直しただけ（seq も custId も無い行）
    const nm = hubOpDiff('insp', { '2026-10-22': [row('藤井 さく')] }, { '2026-10-22': [row('藤井 さくら')] });
    // 保存のたびに変わる印（id）だけが違う＝変わっていない
    const noise = hubOpDiff('insp', { d: [row('甲', { seq: 1, id: 1 })] }, { d: [row('甲', { seq: 1, id: 2 })] });
    const sched = hubOpDiff('honten-sched', { '2026-10-22': { '10:00': { name: '甲', work: 'Q' } } }, { '2026-10-22': { '15:00': { name: '甲', work: 'Q' } } });
    const lres = hubOpDiff('honten-lres', { c1: { k1: { user: '甲', fy: 2026, fm: 9, fd: 22, ty: 2026, tm: 9, td: 23 } } }, { c1: {}, c2: { k1: { user: '甲', fy: 2026, fm: 9, fd: 22, ty: 2026, tm: 9, td: 23 } } });
    const cf = hubOpDiff('cf-202611-chunk-0', [{ custId: 'a', name: '甲', status: 'cancel', entryDate: '' }, { custId: 'b', name: '乙', status: 'none' }],
      [{ custId: 'a', name: '甲', status: 'confirm', entryDate: '2026-11-20' }, { custId: 'b', name: '乙', status: 'none' }]);
    const off = hubOpDiff('honten-dayoff', { '2026-10-22': ['甲'] }, { '2026-10-22': ['甲', '乙'] });
    return { insp, nm, noise, sched, lres, cf, off, skip: ['myprv-abc', 'oplog-2026-10-21', 'locks', 'auth-devices', 'cust-updates', 'cf-202611-index', 'vehdoc-1-chunk-0', 'diag-display'].map(hubOpSkip),
      keep: ['insp', 'honten-sched', 'cf-202611-chunk-0', 'cf-index', 'custbk', 'rres', 'mysched'].map(hubOpSkip) };
  });
  const byO = (a, o) => a.filter(x => x.o === o);
  t('★直した行は「変わる前の1件まるごと（r）」と「変わった項目（a）」で残る', (() => { const m = byO(d2.insp, 'mod'); return m.length === 1 && m[0].r.name === '乙' && m[0].r.note === '前の備考' && m[0].a.note === '後の備考' && !('id' in m[0].a); })(), d2.insp);
  t('★消した行は丸ごと残る（手で入れ直せるように）', (() => { const m = byO(d2.insp, 'del'); return m.length === 1 && m[0].b.name === '丙' && m[0].p[0] === '2026-10-23'; })(), d2.insp);
  t('★足した行も丸ごと残る', (() => { const m = byO(d2.insp, 'add'); return m.length === 1 && m[0].a.name === '丁' && m[0].p[0] === '2026-10-24'; })(), d2.insp);
  t('★触っていない行（甲）は残さない', d2.insp.length === 3, d2.insp.length);
  t('★★お名前を直しただけなら「直した」1件（消した＋足した にならない）', d2.nm.length === 1 && d2.nm[0].o === 'mod' && d2.nm[0].r.name === '藤井 さく' && d2.nm[0].a.name === '藤井 さくら', d2.nm);
  t('★保存のたびに変わる印（id）だけの違いは残さない', d2.noise.length === 0, d2.noise);
  t('★整備：枠を移すと「消した＋足した」が同じ日に出る', d2.sched.length === 2 && byO(d2.sched, 'del')[0].p[1] === '10:00' && byO(d2.sched, 'add')[0].p[1] === '15:00', d2.sched);
  t('★代車：帯を別の車へ移すと 車c1 から消え 車c2 に入る', d2.lres.length === 2 && byO(d2.lres, 'del')[0].p[0] === 'c1' && byO(d2.lres, 'add')[0].p[0] === 'c2', d2.lres);
  t('★顧客リスト：変わった人だけ・変わった項目だけ', d2.cf.length === 1 && d2.cf[0].r.status === 'cancel' && d2.cf[0].a.status === 'confirm' && d2.cf[0].a.entryDate === '2026-11-20', d2.cf);
  t('★休日（名前の並び）も前後が残る', d2.off.length === 1 && d2.off[0].b.length === 1 && d2.off[0].a.length === 2, d2.off);
  t('★残さないキー：マイスケジュール・履歴そのもの・作業中の印・端末・待ち行列・目次・写真・調査', d2.skip.every(Boolean), d2.skip);
  t('★残すキー：予約・整備・顧客リスト・仮予約・レンタカー・共有スケジュール', d2.keep.every(x => !x), d2.keep);

  console.log('\n■ ③ 本物の保存の通り道を通ると、記録が1行残る');
  const before3 = (await logOf(TODAY)).length;
  const r3 = await page.evaluate(async ([stor]) => {
    // 予約のキャンセル（帯にする）と同じ形の書き込みを、本物の writeVerified（→ fbTxn）で行う
    const ok = await writeVerified(stor + 'insp', base => {
      const n = { ...base }; n['2026-10-22'] = n['2026-10-22'].map(r => r.seq === 21 ? { ...r, bookingStatus: 'cancelled', cxAt: Date.now(), cxBy: '田中実', cxFrom: '2026-10-22', cxTo: '' } : r); return n;
    }, () => true, 3);
    return { ok, saved: window.__fakeFb.get(stor + 'insp')['2026-10-22'].map(r => r.bookingStatus) };
  }, [STOR]);
  t('★保存そのものは今までどおり通る', r3.ok === true && r3.saved[0] === 'cancelled' && r3.saved[1] === 'confirmed', r3);
  await wait(1200);
  const log3 = await logOf(TODAY);
  const e3 = log3[log3.length - 1] || {};
  t('★記録が1行増えた', log3.length === before3 + 1, { before3, now: log3.length });
  t('★だれが：サインインしている人の名前', e3.w === ME.name, e3.w);
  t('★どの画面か：スケジュール（pc）', e3.s === 'pc', e3.s);
  t('★どのキーか・いつか', e3.k === 'insp' && typeof e3.t === 'number' && typeof e3.i === 'string' && e3.i.length >= 4, e3);
  t('★中身：変わる前は本予約・変わった後はキャンセル', e3.c && e3.c.length === 1 && e3.c[0].o === 'mod' && e3.c[0].r.bookingStatus === 'confirmed' && e3.c[0].a.bookingStatus === 'cancelled' && e3.c[0].r.name === '森田 大輔', e3.c);
  // 変更なし（mutate が undefined）なら残さない
  const n3 = (await logOf(TODAY)).length;
  await page.evaluate(([stor]) => writeVerified(stor + 'insp', () => undefined, () => true, 1), [STOR]);
  await page.evaluate(([stor]) => writeVerified(stor + 'insp', base => ({ ...base }), () => true, 1), [STOR]);
  await wait(1000);
  t('★何も変わらない保存では、記録は増えない', (await logOf(TODAY)).length === n3, { n3, now: (await logOf(TODAY)).length });
  // 丸ごと保存（sSet → fbSet）
  await page.evaluate(async ([stor]) => {
    const a = await sGet(stor + 'insp-arch'); hubOpSeed(stor + 'insp-arch', a || {});
    await sSet(stor + 'insp-arch', { '2026-9-1': [{ name: '古川 進', carType: 'ミラ', seq: 77, bookingStatus: 'confirmed' }] });
  }, [STOR]);
  await wait(1000);
  const eSet = (await logOf(TODAY)).slice(-1)[0];
  t('★丸ごと保存でも、直前に読んだ値を渡していれば前後が残る', eSet.k === 'insp-arch' && eSet.c[0].o === 'add' && eSet.c[0].a.name === '古川 進', eSet);
  await page.evaluate(async ([stor]) => { await new Promise(r => setTimeout(r, 50)); await sSet(stor + 'honten-staff-v2', [{ uid: 'x77', name: '田中実', myNumber: 77, badge: 'office', store: 'honten' }, { uid: 'x78', name: '木村', myNumber: 78, store: 'honten' }]); }, [STOR]);
  await wait(1000);
  const eUnk = (await logOf(TODAY)).slice(-1)[0];
  t('★渡していない丸ごと保存は「前の中身は記録なし」とだけ残る（でっち上げない）', eUnk.k === 'honten-staff-v2' && eUnk.c[0].o === 'unk', eUnk);

  console.log('\n■ ④ 残さないもの');
  const n4 = (await logOf(TODAY)).length;
  await page.evaluate(async ([stor]) => {
    await writeVerified(stor + 'myprv-x77', () => ({ a: { dk: '2026-10-22', title: 'ひみつ' } }), () => true, 1);
    await writeVerified(stor + 'locks', () => ({ x: { lockedBy: '田中実' } }), () => true, 1);
    await sSet(stor + 'cust-updates', [{ ts: 1, name: '甲' }]);
  }, [STOR]);
  await wait(1000);
  const log4 = await logOf(TODAY);
  t('★マイスケジュール・作業中の印・待ち行列は記録に入らない', log4.length === n4 && !JSON.stringify(log4).includes('ひみつ'), log4.slice(n4));
  t('★履歴を書いたこと自体は記録しない（回り続けない）', !log4.some(e => /^oplog-/.test(e.k)));
  t('★記録に渡す値が変でも、何も投げない', await page.evaluate(() => { try { const c = {}; c.self = c; hubOpNote('hub-v8-dev-insp', c, c); hubOpNote(null, undefined, undefined, true); return true; } catch (e) { return false; } }));

  console.log('\n■ ⑤ 画面を実際に押して起きた保存も残る（車検済みチェック）');
  await login('?dash=1');
  await page.evaluate(() => document.querySelector('[data-dashtile="shaken"]').click());
  await wait(700);
  const n5 = (await logOf(TODAY)).length;
  await page.evaluate(() => { const b = document.querySelector('[data-dashrow] [data-dashmark]'); if (b) b.click(); });
  await wait(1500);
  const log5 = await logOf(TODAY);
  t('★チェックを押すと記録が増える', log5.length === n5 + 1 && log5[log5.length - 1].k === 'usrchk', log5.slice(n5));
  t('★押した人の名前が入る', (log5[log5.length - 1] || {}).w === ME.name);
  t('★お客様の予約（車検）そのものは書き換えていない＝記録は別の場所', await page.evaluate(([stor]) => !JSON.stringify(window.__fakeFb.get(stor + 'insp')).includes('oplog'), [STOR]));

  console.log('\n■ ⑤-2 顧客リスト・スマホからの保存も残る');
  await page.goto('about:blank');
  const pc = await ctx.newPage(); pc.on('dialog', async d => { await d.accept().catch(() => {}); });
  const errsC = []; pc.on('pageerror', e => errsC.push(String(e)));
  await pc.goto('http://localhost:' + PORT + '/customers.html', { waitUntil: 'domcontentloaded' });
  await pc.waitForTimeout(3500);
  const rc = await pc.evaluate(async ([stor]) => {
    hubOpCtx('syncfix');
    const rows = await cfSaveRowFields('202611', '202611__1__青木健一__1234', { status: 'confirm', entryDate: '2026-11-20', linkedInspDate: '2026-11-20' }, null);
    return { ok: !!rows, who: window.__hubOpWho, st: window.__fakeFb.get(stor + 'cf-202611-chunk-0')[0].status };
  }, [STOR]);
  await pc.waitForTimeout(1500);
  const eC = (await logOf(TODAY, pc)).filter(e => e.s === 'list').slice(-1)[0] || {};
  t('★顧客リストの保存は今までどおり通る', rc.ok && rc.st === 'confirm', rc);
  // ★顧客リストを直接開いた時（スケジュールから名前が渡っていない）でも、この端末の登録から名前が入る
  t('★顧客リストからの記録：画面は list・名前あり（直接開いても、端末の登録から名前を引く）', eC.s === 'list' && eC.w === ME.name, eC);
  t('★変わった1人だけ・前はキャンセル／後は本予約', eC.k === 'cf-202611-chunk-0' && eC.c && eC.c.length === 1 && eC.c[0].r.status === 'cancel' && eC.c[0].a.status === 'confirm', eC.c);
  t('★「同期チェックの直し」の印が付く', eC.x === 'syncfix', eC.x);
  t('★顧客リストに画面エラーが出ていない', errsC.length === 0, errsC.slice(0, 2));
  await pc.close();
  const pm = await ctx.newPage(); pm.on('dialog', async d => { await d.accept().catch(() => {}); });
  const errsM = []; pm.on('pageerror', e => errsM.push(String(e)));
  await pm.goto('http://localhost:' + PORT + '/mobile.html', { waitUntil: 'domcontentloaded' });
  await pm.waitForTimeout(3500);
  const rm = await pm.evaluate(async ([stor]) => {
    const r = await fbTxn(stor + 'honten-sched', base => ({ ...(base || {}), '2026-10-23': { '14:00': { name: '井上 美咲', carType: 'ワゴンR', no: '9012', work: 'Q', content: 'オイル交換', store: 'honten' } } }));
    return r;
  }, [STOR]);
  await pm.waitForTimeout(1500);
  const eM = (await logOf(TODAY, pm)).filter(e => e.s === 'sp').slice(-1)[0] || {};
  t('★スマホの保存は今までどおり通る', rm === 'ok', rm);
  t('★スマホからの記録：画面は sp・整備に1件足した', eM.s === 'sp' && eM.k === 'honten-sched' && eM.c && eM.c[0].o === 'add' && eM.c[0].a.name === '井上 美咲', eM);
  t('★スマホに画面エラーが出ていない', errsM.length === 0, errsM.slice(0, 2));
  await pm.close();

  console.log('\n■ ⑥ 画面（A案：一覧＋右に中身）');
  // にせの firebase は、別のタブが書いた分を開き直すまで読めない（本物は読める）。ここで開き直す。
  await login('?dash=1');
  // きのうの分として、いろいろな形の操作を置く（見比べは本物の hubOpDiff で作る）
  await page.evaluate(([stor, yday]) => {
    const T0 = new Date(2026, 9, 20, 8, 12, 0).getTime();
    const row = (n, x) => Object.assign({ name: n, carType: 'タント', no: '1234', time: '10:00', course: 2, store: 'honten', staff: '木村', bookingStatus: 'confirmed', custId: 'c-' + n }, x || {});
    const E = [];
    const put = (min, who, scr, sid, k, B, A, x) => { const c = hubOpDiff(k, B, A); const e = { t: T0 + min * 60000 + E.length, w: who, s: scr, i: sid, k, c }; if (x) e.x = x; E.push(e); };
    // 8:12 顧客リストから：ほかの人が受けた予約が別の日へ動いた（古い行はキャンセルの帯・代車が外れた・リストも変わった）
    const aoki = row('青木 健一', { seq: 501, loaner: 'N-BOX（56-78）', rcvBy: '木村', rcvAt: T0 - 9 * 86400000, note: '引き取り希望' });
    put(0, '田中実', 'list', 's1', 'insp', { '2026-12-8': [aoki] },
      { '2026-12-8': [{ ...aoki, bookingStatus: 'cancelled', cxAt: T0, cxBy: '田中実', cxFrom: '2026-12-8', cxTo: '2026-12-15', loaner: '' }], '2026-12-15': [{ ...aoki, seq: 502, time: '09:00', staff: '田中実', loaner: '', note: '', rcvBy: '田中実', rcvAt: T0 }] });
    put(0, '田中実', 'list', 's1', 'honten-lres', { c5: { 'insp-2026-12-8-0': { user: '青木 健一', carName: 'N-BOX', carNum: '56-78', fy: 2026, fm: 11, fd: 8, ty: 2026, tm: 11, td: 9 } } }, { c5: {} });
    put(0, '田中実', 'list', 's1', 'cf-202612-chunk-0', [{ custId: 'c-青木 健一', name: '青木 健一', carType: 'タント', no: 1234, status: 'confirm', entryDate: '2026-12-08', staff: '木村' }],
      [{ custId: 'c-青木 健一', name: '青木 健一', carType: 'タント', no: 1234, status: 'confirm', entryDate: '2026-12-15', staff: '田中実' }]);
    // 8:40 整備を1件入れた
    put(28, '木村', 'pc', 's2', 'honten-sched', { '2026-12-3': {} }, { '2026-12-3': { '14:00': { name: '井上 美咲', carType: 'ワゴンR', no: '9012', work: 'Q', content: 'オイル交換・ワイパー', staff: '木村', store: 'honten' } } });
    // 9:00 手打ちの予約をキャンセル
    const taka = { name: '高山 誠', carType: 'アルト', no: '', time: '09:00', course: 2, store: 'sanda', staff: '木村', bookingStatus: 'confirmed', seq: 601, rcvBy: '木村', rcvAt: T0 - 6 * 86400000 };
    put(48, '小林', 'pc', 's3', 'insp', { '2026-11-26': [taka] }, { '2026-11-26': [{ ...taka, bookingStatus: 'cancelled', cxAt: T0, cxBy: '小林', cxFrom: '2026-11-26', cxTo: '' }] });
    // 9:01 その知らせを受けて、別の画面の顧客リストが自動で変わった
    put(49, '田中実', 'list', 's1', 'cf-202611-chunk-0', [{ custId: 'c-高山', name: '高山 誠', carType: 'アルト', no: 4567, status: 'confirm', entryDate: '2026-11-20' }],
      [{ custId: 'c-高山', name: '高山 誠', carType: 'アルト', no: 4567, status: 'cancel', entryDate: '' }], 'upd');
    // 10:05 スマホで代車の帯を別の車へ
    const res = { user: '森田 大輔', carName: 'ハスラー', carNum: '11-22', fy: 2026, fm: 11, fd: 2, ty: 2026, tm: 11, td: 3, bookingKey: 'insp-2026-12-2-0' };
    put(113, '佐々木', 'sp', 's4', 'honten-lres', { c1: { k: res }, c2: {} }, { c1: {}, c2: { k: { ...res, carName: 'ワゴンR', carNum: '33-44' } } });
    // 10:48 お名前を直した（代車の帯の名前も付いてくる）
    const fuji = { name: '藤井 さく', carType: 'N-ONE', no: '7890', time: '13:00', course: 3, store: 'honten', staff: '小林', bookingStatus: 'confirmed', seq: 701 };
    put(156, '小林', 'pc', 's3', 'insp', { '2026-12-4': [fuji] }, { '2026-12-4': [{ ...fuji, name: '藤井 さくら', user: '藤井 さくら', note: '車検証で確認' }] });
    put(156, '小林', 'pc', 's3', 'honten-lres', { c3: { k: { user: '藤井 さく', carName: 'ミライース', carNum: '88-99', fy: 2026, fm: 11, fd: 4, ty: 2026, tm: 11, td: 5 } } },
      { c3: { k: { user: '藤井 さくら', carName: 'ミライース', carNum: '88-99', fy: 2026, fm: 11, fd: 4, ty: 2026, tm: 11, td: 5 } } });
    // 13:02 整備を削除（代車つき）
    const oka = { name: '岡本 直樹', carType: 'ジムニー', no: '6543', work: 'B', content: '左リアドア へこみ', staff: '佐々木', loaner: 'ミライース（88-99）', store: 'honten' };
    put(290, '佐々木', 'pc', 's5', 'honten-sched', { '2026-12-4': { '13:30': oka } }, { '2026-12-4': {} });
    // 14:14 同期チェックの直し
    put(362, '田中実', 'list', 's1', 'cf-202611-chunk-0', [{ custId: 'c-高山', name: '高山 誠', carType: 'アルト', no: 4567, status: 'cancel', entryDate: '', bookingTime: '09:00' }],
      [{ custId: 'c-高山', name: '高山 誠', carType: 'アルト', no: 4567, status: 'confirm', entryDate: '2026-11-20', linkedInspDate: '2026-11-20', bookingTime: '09:00' }], 'syncfix');
    // 15:30 入庫チェック2件を続けて（6秒以内）→ 別々の行になること
    const m1 = row('松本 由美', { seq: 801 }), m2 = row('石田 修', { seq: 802 });
    put(438, '木村', 'pc', 's2', 'insp', { '2026-10-20': [m1, m2] }, { '2026-10-20': [{ ...m1, arrived: true }, m2] });
    put(438, '木村', 'pc', 's2', 'insp', { '2026-10-20': [{ ...m1, arrived: true }, m2] }, { '2026-10-20': [{ ...m1, arrived: true }, { ...m2, arrived: true }] });
    // 16:00 休日を足した／16:05 保管箱の自動の整理
    put(468, '木村', 'pc', 's2', 'honten-dayoff', { '2026-10-25': ['木村'] }, { '2026-10-25': ['木村', '小林'] });
    // 16:02 レンタカーを付けた（レンタカーの帯は車名を持たない＝車の一覧から名前を引く）
    put(470, '木村', 'pc', 's7', 'rres', { r1: {} }, { r1: { k9: { user: '山口 茂', carId: 'r1', fy: 2026, fm: 11, fd: 10, ty: 2026, tm: 11, td: 20 } } });
    const old = row('古川 進', { seq: 901 });
    put(473, '木村', 'pc', 's6', 'insp', { '2026-10-5': [old] }, {});
    put(473, '木村', 'pc', 's6', 'insp-arch', {}, { '2026-10-5': [old] });
    window.__fakeFb.set(stor + 'oplog-' + yday, { e: E });
    // 40日前にも1件（90日ぶんからさがす用）
    const d40 = new Date(2026, 9, 21); d40.setDate(d40.getDate() - 40);
    const k40 = d40.getFullYear() + '-' + (d40.getMonth() + 1) + '-' + d40.getDate();
    const e40 = { t: d40.getTime() + 11 * 3600000, w: '木村', s: 'pc', i: 's9', k: 'insp', c: hubOpDiff('insp', {}, { '2026-10-1': [row('遠藤 咲', { seq: 950, carType: 'スペーシア', no: '4321' })] }) };
    window.__fakeFb.set(stor + 'oplog-' + k40, { e: [e40] });
  }, [STOR, YESTERDAY]);

  t('★入口に「操作履歴」のボタンがある（見るだけ・90日前まで）', await page.evaluate(() => { const e = document.querySelector('[data-dashtile="oplog"]'); return !!e && /操作履歴/.test(e.innerText) && /見るだけ/.test(e.innerText) && /90日前まで/.test(e.innerText); }));
  await page.evaluate(() => document.querySelector('[data-dashtile="oplog"]').click());
  await page.waitForSelector('[data-oplog]', { timeout: 8000 }).catch(() => {});
  await wait(900);
  t('★押すと操作履歴が開く・見出しに「操作履歴（見るだけ）」', await page.evaluate(() => !!document.querySelector('[data-oplog]') && /操作履歴（見るだけ）/.test(document.querySelector('[data-dashtag="oplog"]').innerText)));
  t('★最初は本日・さきほど本物の保存で残した分が並ぶ', await page.evaluate(([d]) => document.querySelector('[data-opday]').getAttribute('data-opday') === d && document.querySelectorAll('[data-oprow]').length >= 4, [TODAY]),
    await page.evaluate(() => document.querySelectorAll('[data-oprow]').length));
  t('★本日からは「次の日」へ進めない', await page.evaluate(() => document.querySelector('[data-opnext]').disabled));
  const rowsOf = () => page.evaluate(() => [...document.querySelectorAll('[data-oprow]')].map(tr => ({ kind: tr.getAttribute('data-opkind'), text: tr.innerText.replace(/\s+/g, ' ') })));
  const today6 = await rowsOf();
  t('★本物のキャンセルが「キャンセル」の行で出る（森田 大輔 様）', today6.some(r => r.kind === 'cx' && /森田 大輔 様/.test(r.text) && /田中実/.test(r.text) && /本予約/.test(r.text)), today6);
  t('★顧客リストの直しが「ズレの直し」で出る・スマホの追加が「予約を入れた」で出る',
    today6.some(r => r.kind === 'fix' && /顧客リスト/.test(r.text) && /青木 健一/.test(r.text)) && today6.some(r => r.kind === 'new' && /スマホ/.test(r.text) && /井上 美咲/.test(r.text)), today6);
  // きのうへ
  await page.evaluate(() => document.querySelector('[data-opprev]').click());
  await wait(900);
  const y6 = await rowsOf();
  t('★「前の日」できのうの履歴が出る', await page.evaluate(([d]) => document.querySelector('[data-opday]').getAttribute('data-opday') === d, [YESTERDAY]) && y6.length >= 10, y6.length);
  t('★新しい順に並ぶ', (() => { const tm = y6.map(r => (r.text.match(/^(\d\d:\d\d)/) || [])[1]); return tm.every((x, i) => i === 0 || tm[i - 1] >= x); })(), y6.map(r => r.text.slice(0, 5)));
  const find = (kind, re) => y6.find(r => r.kind === kind && re.test(r.text));
  const mv = find('move', /青木 健一/);
  t('★日にち変更：1行にまとまる（予約・代車・顧客リストの3つの保存が1つ）', !!mv && y6.filter(r => /青木 健一/.test(r.text)).length === 1, y6.filter(r => /青木/.test(r.text)));
  t('★日にち変更：「車検日：12/8（火）10:00 → 12/15（火）09:00」と出る', !!mv && /車検日：\s*12\/8（火） 10:00\s*→\s*12\/15（火） 09:00/.test(mv.text), mv);
  t('★★ほかの人が受けた予約を動かした時は印が付く（受け付けは 木村 さん）', !!mv && /⚠ 受け付けは 木村 さん/.test(mv.text), mv);
  t('★整備の追加：「予約を入れた」＋日時と作業', !!find('new', /井上 美咲/) && /12\/3（木） 14:00/.test(find('new', /井上 美咲/).text), find('new', /井上 美咲/));
  t('★キャンセル：手打ちの予約（ナンバー未入力）', !!find('cx', /高山 誠/) && /ナンバー未入力/.test(find('cx', /高山 誠/).text) && /小林/.test(find('cx', /高山 誠/).text));
  const upd = y6.find(r => r.kind === 'list' && /高山 誠/.test(r.text));
  t('★その知らせで変わった顧客リストは別の行・「自動」の印', !!upd && /リストの状態：\s*本予約（11\/20（金））\s*→\s*キャンセル/.test(upd.text) && /自動（スケジュールからの知らせ）/.test(upd.text), upd);
  t('★代車の入れ替え：「代車」＋ ハスラー → ワゴンR', (() => { const r = find('car', /森田 大輔/); return !!r && /スマホ/.test(r.text) && /ハスラー（11-22）.*→.*ワゴンR（33-44）/.test(r.text); })(), find('car', /森田/));
  t('★レンタカー：帯に車名が無くても、車の一覧から名前とナンバーが出る', (() => { const r = find('car', /山口 茂/); return !!r && /レンタカー RAIZE（3928）/.test(r.text) && /12\/10〜12\/20 を貸出/.test(r.text); })(), find('car', /山口/));
  t('★お名前の直し：「中身を直した」1行（新しいお名前で出る）', (() => { const r = find('edit', /藤井 さくら/); return !!r && /お名前：\s*藤井 さく\s*→\s*藤井 さくら/.test(r.text) && y6.filter(x => /藤井/.test(x.text)).length === 1; })(), y6.filter(x => /藤井/.test(x.text)));
  t('★削除：「削除」＋消える前の日時と作業', (() => { const r = find('del', /岡本 直樹/); return !!r && /12\/4（金） 13:30/.test(r.text) && /（削除）/.test(r.text); })(), find('del', /岡本/));
  t('★同期チェックの直し：「ズレの直し」＋ キャンセル → 本予約（11/20）', (() => { const r = find('fix', /高山 誠/); return !!r && /キャンセル\s*→\s*本予約（11\/20（金））/.test(r.text); })(), find('fix', /高山/));
  t('★★続けて押した入庫チェック2件は、別々の2行になる', y6.filter(r => r.kind === 'edit' && /入庫チェック/.test(r.text)).length === 2 && !!find('edit', /松本 由美/) && !!find('edit', /石田 修/), y6.filter(r => /入庫チェック/.test(r.text)));
  t('★休日などの設定は「そのほか」', (() => { const r = find('etc', /スタッフ休日（本店）/); return !!r && /木村、小林/.test(r.text); })(), y6.filter(r => r.kind === 'etc'));
  t('★保管箱の自動の整理は、ふだんの一覧に出さない', !y6.some(r => r.kind === 'auto') && !y6.some(r => /古川 進/.test(r.text)), y6.filter(r => r.kind === 'auto'));

  // 右の中身
  t('★何も選んでいない時は、右に案内が出る', await page.evaluate(() => /左の行を押すと/.test(document.querySelector('[data-opside]').innerText)));
  const pick = re => page.evaluate(src => { const tr = [...document.querySelectorAll('[data-oprow]')].find(x => new RegExp(src).test(x.innerText)); if (tr) tr.click(); return !!tr; }, re);
  const side = () => page.evaluate(() => { const s = document.querySelector('[data-opside]');
    return { text: s.innerText.replace(/[ \t]+/g, ' '), rows: [...s.querySelectorAll('[data-opba] tbody tr')].map(tr => ({ chg: tr.getAttribute('data-opchg'), c: [...tr.children].map(td => td.innerText.trim()) })),
      also: [...s.querySelectorAll('[data-opalso] > div')].slice(1).map(d => d.innerText.trim()), jump: (s.querySelector('[data-opjump]') || {}).innerText || '', btns: [...s.querySelectorAll('button')].map(b => b.innerText.trim()) }; });
  await pick('青木 健一'); await wait(300);
  const s1 = await side();
  const rowOf = (s, name) => (s.rows.find(r => r.c[0] === name) || { c: [] });
  t('★行を押すと右に中身が出る（一覧はそのまま）', /青木 健一 様/.test(s1.text) && s1.rows.length >= 5 && (await rowsOf()).length === y6.length, s1.text.slice(0, 120));
  t('★車検日：12/8（火）→ 12/15（火）（変わった所は色つき）', rowOf(s1, '車検日').c[1] === '12/8（火）' && rowOf(s1, '車検日').c[2] === '12/15（火）' && rowOf(s1, '車検日').chg === '1', rowOf(s1, '車検日'));
  t('★★変わる前の中身が読める：担当 木村・代車 N-BOX・備考 引き取り希望', rowOf(s1, '担当').c[1] === '木村' && rowOf(s1, '代車').c[1] === 'N-BOX（56-78）' && rowOf(s1, '備考').c[1] === '引き取り希望', s1.rows);
  t('★変わった後：担当 田中実・代車（空）', rowOf(s1, '担当').c[2] === '田中実' && rowOf(s1, '代車').c[2] === '（空）', s1.rows);
  t('★変わっていない項目（コース）は色なしで出る', rowOf(s1, 'コース').chg === '0' && rowOf(s1, 'コース').c[1] === 'クイック車検', rowOf(s1, 'コース'));
  t('★中だけで使う印（seq・custId・cxAt など）は出さない', !s1.rows.some(r => /^(seq|custId|cxAt|cxBy|cxTo|rcvAt|id)$/.test(r.c[0])), s1.rows.map(r => r.c[0]));
  t('★★あわせて変わったもの：代車の帯が外れた', s1.also.some(a => /代車の帯：N-BOX（56-78） 12\/8〜12\/9 の貸出が 外れた/.test(a)), s1.also);
  t('★★あわせて変わったもの：顧客リストの入庫日・担当', s1.also.some(a => /顧客リスト：/.test(a) && /入庫日 12\/8（火） → 12\/15（火）/.test(a) && /担当 木村 → 田中実/.test(a)), s1.also);
  t('★覚え書き：もとはだれが受けた予約か', /もとは 木村 さんが/.test(s1.text), s1.text.slice(-260));
  t('★「見るだけ」と書いてある', /この画面は見るだけです/.test(s1.text));
  t('★★戻す・消す・直すボタンは無い（あるのは その日のスケジュールを開く だけ）', s1.btns.length === 1 && /12\/15（火） のスケジュールを開く/.test(s1.btns[0]), s1.btns);
  await pick('岡本 直樹'); await wait(300);
  const s2 = await side();
  t('★削除：消える前の中身が全部読める（作業・内容・担当・代車）', rowOf(s2, '内容').c[1] === '左リアドア へこみ' && rowOf(s2, '担当').c[1] === '佐々木' && rowOf(s2, '代車').c[1] === 'ミライース（88-99）' && rowOf(s2, '内容').c[2] === '—', s2.rows);
  t('★削除：日にちと時間も出る', rowOf(s2, '日にち').c[1] === '12/4（金）' && rowOf(s2, '時間').c[1] === '13:30', s2.rows.slice(0, 2));
  await pick('藤井 さくら'); await wait(300);
  const s3 = await side();
  t('★お名前の直し：帯のご利用者も付いてきたことが分かる', s3.also.some(a => /代車の帯：/.test(a) && /ご利用者 藤井 さく → 藤井 さくら/.test(a)), s3.also);
  await pick('自動（スケジュールからの知らせ）'); await wait(300);
  const s4 = await side();
  t('★自動で変わったリスト：なぜ変わったかの覚え書きが出る', /知らせを受けて、顧客リストが自動で書き換わりました/.test(s4.text) && rowOf(s4, '状態').c[1] === '本予約' && rowOf(s4, '状態').c[2] === 'キャンセル', s4.text.slice(-300));
  await pick('ズレの直し'); await wait(300);
  const s5 = await side();
  t('★ズレの直し：「本予約にそろえる」を押したと分かる・入庫日 （空）→ 11/20（金）', /本予約にそろえる/.test(s5.text) && rowOf(s5, '入庫日').c[1] === '（空）' && rowOf(s5, '入庫日').c[2] === '11/20（金）', s5.rows);

  // 絞り込み
  const cnt = () => page.evaluate(() => document.querySelectorAll('[data-oprow]').length);
  await page.evaluate(() => document.querySelector('[data-opkf="cx"]').click()); await wait(200);
  t('★種類の札「キャンセル」で絞れる', (await rowsOf()).every(r => r.kind === 'cx') && (await cnt()) === 1, await rowsOf());
  await page.evaluate(() => document.querySelector('[data-opkf="auto"]').click()); await wait(200);
  t('★「自動の整理」を押した時だけ、保管箱の整理が出る', (await cnt()) === 1 && /保管箱へ移した/.test((await rowsOf())[0].text), await rowsOf());
  await page.evaluate(() => document.querySelector('[data-opkf=""]').click()); await wait(200);
  await page.evaluate(() => document.querySelector('[data-opwho="佐々木"]').click()); await wait(200);
  t('★人で絞れる（佐々木さんの2件）', (await cnt()) === 2 && (await rowsOf()).every(r => /佐々木/.test(r.text)), await rowsOf());
  await page.evaluate(() => document.querySelector('[data-opscr="sp"]').click()); await wait(200);
  t('★画面で絞れる（スマホの1件）', (await cnt()) === 1 && /スマホ/.test((await rowsOf())[0].text));
  await page.evaluate(() => { document.querySelector('[data-opwho=""]').click(); document.querySelector('[data-opscr=""]').click(); }); await wait(200);
  await page.fill('[data-opq]', '9012'); await wait(300);
  t('★ナンバーで探せる（その日の中から）', (await cnt()) === 1 && /井上 美咲/.test((await rowsOf())[0].text), await rowsOf());
  await page.fill('[data-opq]', '遠藤'); await wait(300);
  t('★その日に無ければ0件と出る', (await cnt()) === 0 && await page.evaluate(() => !!document.querySelector('[data-opempty]')));
  await page.evaluate(() => document.querySelector('[data-opall]').click());
  await page.waitForSelector('[data-opallback]', { timeout: 15000 }).catch(() => {});
  await wait(300);
  const all6 = await rowsOf();
  t('★★「90日ぶんからさがす」で、40日前の操作が見つかる（日付つき）', all6.length === 1 && /遠藤 咲/.test(all6[0].text) && /^9\/11 11:00/.test(all6[0].text), all6);
  await page.evaluate(() => document.querySelector('[data-opallback]').click()); await wait(200);
  await page.fill('[data-opq]', ''); await wait(200);
  t('★「その日の表示に戻る」で元の一覧に戻る', (await cnt()) === y6.length);
  // 90日より前へは行けない
  const lim = await page.evaluate(async () => {
    let n = 0; const sleep = ms => new Promise(r => setTimeout(r, ms));
    while (!document.querySelector('[data-opprev]').disabled && n < 120) { document.querySelector('[data-opprev]').click(); n++; await sleep(15); }
    return { n, day: document.querySelector('[data-opday]').getAttribute('data-opday') };
  });
  t('★90日前より先へは戻れない', lim.n === 89 && lim.day === '2026-7-23', lim);
  await page.evaluate(() => document.querySelector('[data-optoday]').click()); await wait(600);
  t('★「本日へ」で戻れる', await page.evaluate(([d]) => document.querySelector('[data-opday]').getAttribute('data-opday') === d, [TODAY]));
  t('★この画面を見ている間、予約には1文字も書いていない', await page.evaluate(([stor]) => { const w = window.__fakeFb.get(stor + 'insp'); return w['2026-10-22'].length === 2 && w['2026-10-3'].length === 1; }, [STOR]));
  if (process.env.SHOT) {
    await page.evaluate(() => document.querySelector('[data-opprev]').click()); await wait(800);
    await pick('青木 健一'); await wait(300);
    await page.screenshot({ path: process.env.SHOT });
  }

  console.log('\n■ ⑦ 90日より古い履歴だけを片づける');
  const r7 = await page.evaluate(async ([stor]) => {
    const key = n => { const d = new Date(); d.setDate(d.getDate() - n); return stor + 'oplog-' + d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
    const one = { e: [{ t: 1, w: 'x', s: 'pc', i: 'z', k: 'insp', c: [{ p: [], o: 'unk' }] }] };
    window.__fakeFb.set(key(95), { e: one.e, full: true }); window.__fakeFb.set(key(95) + '-p2', one); window.__fakeFb.set(key(91), one); window.__fakeFb.set(key(90), one); window.__fakeFb.set(key(30), one);
    localStorage.removeItem(stor + 'oplog-prune');
    const inspBefore = JSON.stringify(window.__fakeFb.get(stor + 'insp'));
    await hubOpPrune();
    const first = { d95: window.__fakeFb.get(key(95)), d95p2: window.__fakeFb.get(key(95) + '-p2'), d91: window.__fakeFb.get(key(91)), d90: window.__fakeFb.get(key(90)), d30: window.__fakeFb.get(key(30)) };
    window.__fakeFb.set(key(92), one);
    await hubOpPrune();     // 同じ日の2回目は何もしない
    return { first, again: !!window.__fakeFb.get(key(92)), inspSame: inspBefore === JSON.stringify(window.__fakeFb.get(stor + 'insp')) };
  }, [STOR]);
  t('★91日より前の履歴は消える（分かれた続きの分も）', r7.first.d95 === null && r7.first.d95p2 === null && r7.first.d91 === null, r7.first);
  t('★90日前・30日前の履歴は残る', !!r7.first.d90 && !!r7.first.d30);
  t('★片づけは1日1回だけ', r7.again === true);
  t('★★消えるのは履歴だけ。予約はそのまま', r7.inspSame === true);

  console.log('\n■ ⑧ あふれた時は次の1本へ続ける');
  const r8 = await page.evaluate(async ([stor, day]) => {
    const big = 'あ'.repeat(180);
    const cur = window.__fakeFb.get(stor + 'oplog-' + day);
    const pad = []; for (let i = 0; i < 1400; i++) pad.push({ t: 1, w: 'x', s: 'pc', i: 'z', k: 'insp', c: [{ p: [], o: 'unk', z: big }] });
    window.__fakeFb.set(stor + 'oplog-' + day, { e: cur.e.concat(pad) });
    await writeVerified(stor + 'inspLimits', base => ({ ...(base || {}), '2026-10-30': 4 }), () => true, 1);
    await new Promise(r => setTimeout(r, 1300));
    const p1 = window.__fakeFb.get(stor + 'oplog-' + day), p2 = window.__fakeFb.get(stor + 'oplog-' + day + '-p2');
    const read = await opLoadDay(day);
    return { full: !!(p1 && p1.full), p2n: p2 && p2.e ? p2.e.length : 0, p2k: p2 && p2.e && p2.e[0] ? p2.e[0].k : '', readN: read.length, p1n: p1.e.length };
  }, [STOR, TODAY]);
  t('★1本目を閉じて、2本目に書く', r8.full && r8.p2n === 1 && r8.p2k === 'inspLimits', r8);
  t('★読む時は続きも読む', r8.readN === r8.p1n + r8.p2n, r8);

  t('★画面エラーが出ていない', errs.length === 0, errs.slice(0, 3));
  await browser.close(); server.close();
  console.log('\n' + (fail ? '✖ 不合格 ' + fail + '件 / ' : '') + '合格 ' + pass + '件' + (fail ? '' : '（ぜんぶ合格）'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

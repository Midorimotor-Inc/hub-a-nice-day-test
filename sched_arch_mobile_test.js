// sched_arch_mobile_test.js ── 整備の保管箱：スマホ（mobile.html）への組み込みの検査（v3.149.0・2026-12-02）
//   本物の画面を、にせの firebase の上で動かす。データは全部 架空。日付は「きょう」から数えて作る。
//   スマホの保存は「サーバーの最新値に対して書く」作り（writeShared）。箱にある日へ書く時は、先に戻してから同じ書き込みをやり直す。
//   見ること：
//     ① 箱がある状態で開いても、きょうを見ているだけなら何も動かさない
//     ② 見たら戻す（その日を開いた合図で、箱から出る）
//     ③ 箱にある日へ予約を足す：先に戻ってから足される＝前からの予約は1件も消えず、空いている枠へ入る
//     ④ 箱にある日の予約を消す：戻ってから消える＝もう一度箱へ移しても生き返らない
//     ⑤ 索引が読めない時は、書かない
//     ⑥ 箱が1つも無い時は、今までと同じ
//   実行: node sched_arch_mobile_test.js
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const C = require('./sched_arch_core.js');
const DIR = __dirname, PORT = 8562, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10);
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 420)); } };
const head = s => console.log(NL + '■ ' + s);
const same = (a, b) => C.schedArchCanon(a) === C.schedArchCanon(b);
const FAKE_FB = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
const ME = { email: 'egawa@midori-m.com', fbuid: 'uid_egawa', uid: 'h7', name: '江川京志', store: 'honten', role: 'admin' };
const signedInInit = ([me, stor]) => {
  window.__hubTestHooks = true;
  localStorage.setItem('__fakeFbUser', JSON.stringify({ email: me.email, uid: me.fbuid }));
  const st = JSON.parse(localStorage.getItem('__fakeFbStore') || '{}');
  st['meta/allowed'] = { [me.email.replace(/\./g, ',')]: { email: me.email, name: me.name, store: me.store, uid: me.uid, role: me.role, active: true, kind: 'staff' } };
  st['devices/dev1'] = { env: stor, e: me.email, n: me.name, names: [me.name], s: me.store, k: 'own', l: '端末', ua: 't', at: 1, last: Date.now() };
  localStorage.setItem('__fakeFbStore', JSON.stringify(st));
  localStorage.setItem(stor + 'auth-devid', 'dev1');
  localStorage.setItem(stor + 'auth-mine', JSON.stringify([{ uid: me.uid, name: me.name, store: me.store, email: me.email }]));
  localStorage.setItem(stor + 'auth-kind', 'own');
};
const now = new Date(); now.setHours(0, 0, 0, 0);
const dAt = n => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
const dk = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
const row = (name, extra) => Object.assign({ name, work: 'Q', content: name + ' の作業', staff: '江川京志', id: 1 }, extra || {});
const D30 = dk(dAt(-30)), D25 = dk(dAt(-25)), D20 = dk(dAt(-20)), D0 = dk(dAt(0));
const HOT0 = {
  [D30]: { '09:00': row('三十 前男'), '13:00': row('三十 後男') },
  [D25]: { '10:00': row('二五 太郎'), '11:00': row('二五 次郎') },
  [D20]: { '09:00': row('二十 一郎'), '11:00': row('二十 二郎') },
  [D0]: { '09:00': row('本日 花子') },
};
const sp = C.schedArchSplit(HOT0, C.schedArchCutoff(now), {}), PL = C.schedArchApplyMove(sp, null, {});
const BASE = { [STOR + 'insp']: {}, [STOR + 'sanda-sched']: {}, [STOR + 'honten-lres']: {}, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {},
  [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, badge: 'bodywork', store: 'honten' }], [STOR + 'sanda-staff-v2']: [], [STOR + 'cf-index']: [] };
const seedBoxed = () => { const s = Object.assign({}, BASE, { [STOR + 'honten-sched']: PL.keep, [STOR + 'honten-sched-arch-index']: PL.idx }); PL.write.forEach(w => { s[STOR + C.schedArchName('honten', w[0], w[1])] = w[2]; }); return s; };
const seedPlain = () => Object.assign({}, BASE, { [STOR + 'honten-sched']: HOT0 });
// スマホの保存（saveCore）と同じ形の書き込み：その時間の空いている枠（枠, 枠__1…）を、サーバーの最新値で探して入れる
const ADD = `(dk, slot, name) => base => { const out = Object.assign({}, base); const day = Object.assign({}, out[dk] || {}); let k = slot, n = 0; while (day[k] && day[k].name) { n++; k = slot + '__' + n; } day[k] = { name: name, work: 'Q', id: Date.now() }; out[dk] = day; return out; }`;
const DEL = `(dk, slot) => base => { const day = Object.assign({}, (base && base[dk]) || {}); delete day[slot]; return Object.assign({}, base, { [dk]: day }); }`;

(async () => {
  head('⓪ ファイルの中身');
  const src = fs.readFileSync(path.join(DIR, 'mobile.html'), 'utf8');
  t('部品の用意：3日が箱へ行き、きょうは残る', PL.ok && sp.days === 3);
  t('★読むキーの並び：索引2つ → その後ろに鈑金の一覧3つ（v3.165.0）が【最後】／受け取りの並びも同じ順', /STOR\+'carban',\s*storKey\('sched-arch-index','honten'\),storKey\('sched-arch-index','sanda'\),\s*STOR\+'bpins',STOR\+'bpcen',STOR\+'bpkan'\];/.test(src) && /,witems,wgroups,cban,aixH,aixS,bins,bcen,bkan\]=vals;/.test(src));
  t('★保存・削除の手前で、関わる日を先に戻す', /await ensureSchedDaysM\(\[\[vsId,req\.dk\],\[tSt,tDk\]\]\);/.test(src) && /await ensureSchedDaysM\(\[\[vsId,req\.dk\]\]\);/.test(src));
  t('★見たら戻す：その日のスケジュール／カレンダーの日の詳細', /useEffect\(\(\)=>\{ if\(archDays&&archDays\[dk\]&&onArchNeed\)onArchNeed\(dk\); \},\[dk,archDays,vsId\]\);/.test(src) && /useEffect\(\(\)=>\{ if\(_ddDk\)archNeedView\(_ddDk\); \},/.test(src) && /<ScheduleView archDays=\{/.test(src));

  const server = http.createServer((req, r2) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p.endsWith('.html')) { r2.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r2.end(fs.readFileSync((p === 'mobile.html' && process.env.HTML_SP) ? process.env.HTML_SP : path.join(DIR, p), 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;').replace(/const AUTH_REQUIRED=(true|false);/, 'const AUTH_REQUIRED=false;')); return; }
    fs.readFile(path.join(DIR, p), (e, dd) => { if (e) { r2.writeHead(404); r2.end('nf'); return; } r2.writeHead(200, { 'Content-Type': /\.js$/.test(p) ? 'application/javascript' : 'application/octet-stream' }); r2.end(dd); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const open = async seed => {
    const ctx = await browser.newContext({ viewport: { width: 400, height: 850 } });
    await ctx.addInitScript(signedInInit, [ME, STOR]);
    // 検査用：印（__breakKey）が立っている間は、ページを開くたびに、にせの保存先のそのキーを「読めない値」にする
    //   （動いている画面は自分の中身を保存先へ書き戻すので、開く前に差し替えないと元に戻ってしまう）
    await ctx.addInitScript(() => { try { const k = localStorage.getItem('__breakKey'); if (!k) return; const st = JSON.parse(localStorage.getItem('__fakeFbStore') || '{}'); st['kv/' + k] = { v: '{こわれた', u: 1 }; localStorage.setItem('__fakeFbStore', JSON.stringify(st)); } catch (e) {} });
    await ctx.route('https://www.gstatic.com/firebasejs/**', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: route.request().url().indexOf('firebase-app-compat') >= 0 ? FAKE_FB + NL + '(function(){ if (localStorage.getItem("__seeded")) return; localStorage.setItem("__seeded","1"); const s=' + JSON.stringify(seed) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();' : '' }));
    await ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(String(e.message || e).slice(0, 160))); page.on('dialog', d => d.accept().catch(() => {}));
    await page.goto('http://localhost:' + PORT + '/mobile.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.body.innerText.includes('江川京志'), null, { timeout: 60000 }).catch(() => {});
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(el => el.textContent.includes('江川京志')); if (b) b.click(); });
    await page.waitForFunction(() => !!window.__hubMobileArch && !!window.__hubSchedArch, null, { timeout: 30000 });
    await page.waitForTimeout(2000);
    const get = k => page.evaluate(k => window.__fakeFb.get(k), STOR + k);
    const write = (fnSrc, args) => page.evaluate(async ([k, f, a]) => { try { const mut = (0, eval)('(' + f + ')').apply(null, a); const r = await window.__hubMobileArch.writeShared(k, {}, mut, () => {}, null, true); return { ok: true, wrote: !!r }; } catch (e) { return { ok: false, why: String((e && e.message) || e) }; } }, [STOR + 'honten-sched', fnSrc, args]);
    return { ctx, page, errs, get, write };
  };

  {
    const A = await open(seedBoxed());
    head('① 箱がある状態で開く');
    const idx0 = await A.get('honten-sched-arch-index');
    t('★何も動かしていない：箱の3日はそのまま・ふだんの入れ物はきょうだけ', same(Object.keys(idx0.days).sort(), [D20, D25, D30].sort()) && same(Object.keys(await A.get('honten-sched')), [D0]), idx0.days);

    head('② 見たら戻す');
    await A.page.evaluate(d => window.__hubMobileArch.need(d), D30); await A.page.waitForTimeout(1500);
    const hot2 = await A.get('honten-sched'), idx2 = await A.get('honten-sched-arch-index');
    t('★その日を開いた合図で、箱から出る（まるごと・箱と索引からは無くなる）', same(hot2[D30], HOT0[D30]) && !(D30 in idx2.days), { d: idx2.days });
    t('  ほかの日はまだ箱のまま', !!idx2.days[D25] && !!idx2.days[D20] && !(D25 in hot2));

    head('③ 箱にある日へ予約を足す');
    const w3 = await A.write(ADD, [D20, '09:00', '足す 人']);
    const hot3 = await A.get('honten-sched'), idx3 = await A.get('honten-sched-arch-index');
    t('保存は通る（やり直しは中でやる＝「もう一度」と言わない）', w3.ok && w3.wrote, w3);
    t('★★前からの2件は1件も消えず、新しい1件は空いている続きの枠（09:00__1）へ入る', Object.keys(hot3[D20] || {}).length === 3 && hot3[D20]['09:00'].name === '二十 一郎' && hot3[D20]['11:00'].name === '二十 二郎' && hot3[D20]['09:00__1'].name === '足す 人', hot3[D20]);
    t('  その日は箱と索引から無くなっている（まるごとふだんの入れ物にある）', !(D20 in idx3.days) && !(D20 in ((await A.get(C.schedArchName('honten', C.schedArchYm(D20), 1))) || {})));

    head('④ 箱にある日の予約を消す');
    const w4 = await A.write(DEL, [D25, '10:00']);
    const hot4 = await A.get('honten-sched');
    t('★戻ってから消える：その日はふだんの入れ物にあり、消した 10:00 だけが無い', w4.ok && same(Object.keys(hot4[D25] || {}), ['11:00']) && hot4[D25]['11:00'].name === '二五 次郎', hot4[D25]);
    const r = await A.page.evaluate(() => window.__hubSchedArch.run('honten'));
    const box = Object.assign({}, ...(await Promise.all([D20, D25, D30].map(async d => (await A.get(C.schedArchName('honten', C.schedArchYm(d), 1))) || {}))));
    t('★★もう一度 箱へ移しても、消した予約は生き返らない／足した予約は入っている', r.ok && r.days === 3 && same(Object.keys(box[D25]), ['11:00']) && Object.keys(box[D20]).length === 3 && same(box[D30], HOT0[D30]), { r, d25: box[D25] });
    t('  ふつうの日（きょう）への保存は、箱に触らない', await (async () => { const w = await A.write(ADD, [D0, '15:00', '本日 追加']); const h = await A.get('honten-sched'); const ix = await A.get('honten-sched-arch-index'); return w.ok && h[D0]['15:00'].name === '本日 追加' && Object.keys(ix.days).length === 3; })());

    head('⑤ 索引が読めない時は、書かない');
    const good = await A.get('honten-sched-arch-index'), hot5 = await A.get('honten-sched');
    await A.page.evaluate(k => localStorage.setItem('__breakKey', k), STOR + 'honten-sched-arch-index');
    await A.page.reload({ waitUntil: 'domcontentloaded' });
    await A.page.waitForFunction(() => document.body.innerText.includes('江川京志'), null, { timeout: 60000 }).catch(() => {});
    await A.page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(el => el.textContent.includes('江川京志')); if (b) b.click(); });
    await A.page.waitForFunction(() => !!window.__hubMobileArch, null, { timeout: 30000 }); await A.page.waitForTimeout(1500);
    await A.page.evaluate(() => localStorage.removeItem('__breakKey'));
    const w5 = await A.write(ADD, [D20, '09:00', '読めない時']);
    t('★保存は失敗として返る（理由つき）／ふだんの入れ物は変わらない', w5.ok === false && /読めない入れ物/.test(w5.why || '') && same(await A.get('honten-sched'), hot5), w5);
    await A.page.evaluate(([k, v]) => window.__fakeFb.set(k, v), [STOR + 'honten-sched-arch-index', good]);
    t('JSエラーなし', A.errs.length === 0, A.errs.slice(0, 3));
    await A.ctx.close();
  }

  {
    head('⑥ 箱が1つも無い時は、今までと同じ');
    const B = await open(seedPlain());
    const w = await B.write(ADD, [D20, '09:00', '古い日 追加']);
    const h = await B.get('honten-sched'), keys = await B.page.evaluate(() => window.__fakeFb.docs('kv').map(d => d.id));
    t('★古い日への保存も、今までどおり通る（前からの2件＋1件）', w.ok && Object.keys(h[D20]).length === 3 && h[D20]['09:00__1'].name === '古い日 追加', h[D20]);
    t('★箱も索引も作っていない', !keys.some(k => /sched-arch/.test(k)), keys.filter(k => /sched-arch/.test(k)));
    t('きょうの予定が画面に出ている', await B.page.evaluate(() => document.body.innerText.includes('本日 花子')) || await (async () => { await B.page.evaluate(() => { const d = [...document.querySelectorAll('div')].filter(e => e.innerText.trim() === 'スケジュール' && e.offsetParent !== null); if (d.length) d[d.length - 1].parentElement.click(); }); await B.page.waitForTimeout(800); return B.page.evaluate(() => document.body.innerText.includes('本日 花子')); })());
    t('JSエラーなし', B.errs.length === 0, B.errs.slice(0, 3));
    await B.ctx.close();
  }

  {
    head('⑦ 読むだけの画面（検索・代車タブ）は、箱にある古い日も見える');
    t('★検索と代車タブへ渡すのは「見せるだけ」の重ねたもの', src.indexOf("schedData={vsId==='honten'?schedSeeH:schedSeeS}") > 0 && src.indexOf("schedOther={vsId==='honten'?schedSeeS:schedSeeH}") > 0 && src.indexOf('<FindSheet inspData={inspData} schedDataH={schedSeeH} schedDataS={schedSeeS}') > 0 && src.indexOf('(schedSeeH') < 0 && src.indexOf('(schedSeeS') < 0);
    // 20日前の予定につながる、もう返ってきた代車の貸出を1本。予約カードの側にも代車の名前を入れておく（本物と同じ形）
    const b0 = dAt(-20), b1 = dAt(-19);
    const seed = Object.assign(seedBoxed(), {
      [STOR + 'honten-cars']: [{ id: 1, name: 'ハスラー', num: '7074' }],
      [STOR + 'honten-lres']: { '1': { a: { id: 701, user: '二十 一郎', bookingKey: 'sched-' + D20 + '-09:00', carName: 'ハスラー', carNum: '7074', fy: b0.getFullYear(), fm: b0.getMonth(), fd: b0.getDate(), ty: b1.getFullYear(), tm: b1.getMonth(), td: b1.getDate() } } },
    });
    const pk20 = STOR + C.schedArchName('honten', C.schedArchYm(D20), 1);
    seed[pk20] = JSON.parse(JSON.stringify(seed[pk20])); Object.assign(seed[pk20][D20]['09:00'], { loaner: 'ハスラー (7074)', loanerId: 1 });
    const E = await open(seed);
    const tapTab = label => E.page.evaluate(x => { const d = [...document.querySelectorAll('div')].filter(e => e.innerText.trim() === x && e.offsetParent !== null); const tg = d.length ? d[d.length - 1].parentElement : null; if (tg) { tg.click(); return true; } return false; }, label);
    // 代車タブ：箱にある予定につながる過去の貸出を「予約が無い過去の分」に数えない
    await tapTab('代車'); await E.page.waitForTimeout(2500);
    await E.page.evaluate(() => { const b = [...document.querySelectorAll('button,div')].find(e => /^(✓ スケジュールと一致|⚠ スケジュールとズレ)/.test((e.innerText || '').trim()) && e.offsetParent !== null && e.children.length === 0); if (b) b.click(); });
    await E.page.waitForTimeout(700);
    const tx = await E.page.evaluate(() => document.body.innerText);
    t('代車タブ：ズレのチェックを開ける', /スケジュールと一致しています|スケジュールとのズレ/.test(tx), tx.slice(0, 60));
    t('★★代車タブ：箱にある予定につながる過去の貸出を、「予約が無い過去の分」に数えない', !/返却が済んだ過去の分/.test(tx), (tx.match(/返却が済んだ過去の分[^。]*/) || [''])[0]);
    t('  代車タブを開いただけでは、箱から出さない', !!(await E.get('honten-sched-arch-index')).days[D20]);
    await E.ctx.close();
    // 検索：箱にある日の整備が出る
    const F = await open(seed);
    await F.page.evaluate(() => { const b = document.querySelector('button[title="検索"]'); if (b) b.click(); });
    await F.page.waitForTimeout(1800);
    const typeIn = async q => { await F.page.evaluate(x => { const i = [...document.querySelectorAll('input[data-searchq]')].find(e => e.offsetParent !== null); if (!i) return; const st = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; st.call(i, x); i.dispatchEvent(new Event('input', { bubbles: true })); }, q); await F.page.waitForTimeout(600); };
    const cnt = async name => F.page.evaluate(x => { const i = document.querySelector('input[data-searchq]'); let el = i; for (let k = 0; k < 6 && el && el.parentElement; k++) el = el.parentElement; return ((el || document.body).innerText.split(x).length - 1); }, name);
    await typeIn('三十 後男');
    let n30 = await cnt('三十 後男'); for (let i = 0; i < 8 && !n30; i++) { await F.page.waitForTimeout(500); await typeIn('三十 後男'); n30 = await cnt('三十 後男'); }
    t('★★検索：箱にある日（30日前）の整備が出る', n30 >= 1, n30);
    await typeIn('二五 次郎');
    t('  ほかの日（25日前）の整備も出る', (await cnt('二五 次郎')) >= 1);
    const ixF = await F.get('honten-sched-arch-index');
    t('★見ただけでは箱から出さない（索引の3日はそのまま）', Object.keys(ixF.days).length === 3 && Object.keys(await F.get('honten-sched')).length === 1, ixF.days);
    t('JSエラーなし', E.errs.length === 0 && F.errs.length === 0, E.errs.concat(F.errs).slice(0, 3));
    await F.ctx.close();
  }

  await browser.close(); server.close();
  console.log(NL + (fail ? '❌ FAIL' : '✅ PASS') + '  成功 ' + pass + ' / 失敗 ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

// bp_photo_test.js ── 鈑金：入金・粗利の管理表の「事故の写真」（v3.181.0・2026-12-26）
//   見ること：① 車名のマスの 📷 と枚数　② 写真の窓（ファイルから選ぶ・貼り付け・引っぱって入れる・4枚まで・大きく見る・外す）
//             ③ 小さくして保存（長い辺 1280px・1枚 60万字まで）・置き場所（vehdoc-bp<番号>-index／-chunk-0）・予約の行には番号だけ
//             ④ 操作履歴に写真の字が入らない・時点保存に入らない　⑤ 「📷 写真で見る」（写真と協定額の一覧）
//   本物の画面（index_dev.html）を、にせの firebase の上で動かす。お名前・金額はすべて架空。写真は検査の中で描いた絵。
//   実行: node bp_photo_test.js      SHOT=<保存先.png>（写真の窓）・SHOT2（表）・SHOT3（一覧）で画面を撮れる。1〜2分
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }
const DIR = __dirname, PORT = 8613, STOR = 'hub-v8-dev-', NL = String.fromCharCode(10);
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
const D0 = now, T0 = dk(D0), TODAY = iso(D0);
// 種データは本物と同じ形（レンタカーの番号は文字・代車の帯は月0始まり）
const R1 = { name: '鈑金　一郎', carType: 'ハスラー', no: '1234', work: 'B', qkind: [], content: 'リアバンパー修理', staff: '検査　太郎', store: 'honten', bookingStatus: 'new',
  deliveryDate: TODAY, at: 1001, id: 1001, bp: { anken: 'taibutsu', hoken: 'みほん損害保険', menseki: '5' }, bpn: { kyo: 165000, col: 'r' } };
const R2 = { name: '鈑金　二郎', carType: 'ソリオ', no: '7777', work: 'B', qkind: [], content: 'ドア板金', staff: '検査　太郎', store: 'honten', bookingStatus: 'new', at: 1002, id: 1002,
  bp: { anken: 'jippi', pay: '現金' }, bpn: { parts: [{ w: 'みほん部品商会', a: 20000 }], kyo: 88000, ln: { 0: { k: '現金', d: TODAY, p: 'お客様' } } } };
const R4 = { name: '見積　四郎', carType: 'アルト', no: '4040', work: 'B', qkind: [], content: '見積もりだけ', staff: '検査　太郎', store: 'honten', bookingStatus: 'new', at: 1004, id: 1004 };
const R3 = { name: '鈑金　三郎', carType: 'スペーシア', no: '5555', work: 'B', qkind: [], content: 'フェンダー交換', staff: '検査　太郎', store: 'sanda', bookingStatus: 'new', deliveryDate: TODAY, at: 2001, id: 2001,
  bp: { anken: 'sharyo', hoken: 'みほん海上保険', menseki: '10' } };
const SEED = {
  [STOR + 'insp']: {}, [STOR + 'insp-arch']: {}, [STOR + 'honten-sched']: { [T0]: { '09:00': R1, '13:00': R2, '14:00': R4 } }, [STOR + 'sanda-sched']: { [T0]: { '09:00': R3 } },
  [STOR + 'honten-staff-v2']: [{ uid: 'k1', name: '検査　太郎', myNumber: 1, badge: 'bodywork', store: 'honten' }], [STOR + 'sanda-staff-v2']: [],
  [STOR + 'honten-memo']: {}, [STOR + 'sanda-memo']: {}, [STOR + 'honten-dayoff']: {}, [STOR + 'honten-pleave']: {},
  [STOR + 'honten-cars']: [], [STOR + 'sanda-cars']: [], [STOR + 'rentalcars']: [],
  [STOR + 'honten-lres']: {}, [STOR + 'sanda-lres']: {}, [STOR + 'rres']: {}, [STOR + 'cf-index']: [], [STOR + 'vehicles-v2']: [],
};

(async () => {
  head('⓪ ファイルの中身');
  const src = fs.readFileSync(HTML, 'utf8');
  const a0 = src.indexOf('// ╔══ 鈑金：入金・粗利の管理表'), a1 = src.indexOf('// ╚══ 鈑金：入金・粗利の管理表：ここまで');
  const piece = src.slice(a0, a1), code = piece.split(NL).filter(l => !/^\s*\/\//.test(l)).join(NL);
  t('管理表の部品が見つかる・写真の部品が中にある', a0 > 0 && a1 > a0 && /const BpnPhotoModal=/.test(piece) && /const BpnPhThumbImg=/.test(piece) && /const bpnPhShrink=/.test(piece));
  t('★管理表の部品の中から保存の層をじかに呼んでいない（写真の保存は、外の bpnPhSave／bpnPhDel を呼ぶだけ）', !/\b(fbTxn|fbSet|sSet|sGet|writeVerified|fetch)\s*\(/.test(code));
  const m0 = src.indexOf('const BpnPhotoModal='), m1 = src.indexOf('const BpnVenEdit=');
  const modal = src.slice(m0, m1);
  t('★写真の窓に <select・type=date/number/tel・inputMode・confirm が無い', m0 > 0 && m1 > m0 && !/<select|type="(date|number|tel)"|inputMode|confirm\(/.test(modal));
  t('★写真のキーは vehdoc-bp で始まる（頭を変えると、操作履歴に写真の字が入る）', /const bpnPhKey=\(pid,part\)=>STOR\+'vehdoc-bp'\+pid\+\(part==='c'\?'-chunk-0':'-index'\);/.test(src));
  const skipSrc = (src.match(/const hubOpSkip = s => (\/.*?\/)\.test\(s\)/) || [])[1] || '';
  t('  操作履歴の除外に vehdoc- が入っている（BLOCK-B は変えていない）', /vehdoc-/.test(skipSrc), skipSrc);
  t('  1台 4枚まで・長い辺 1280px・1枚 60万字まで', /const BPN_PH_MAX=4, BPN_PH_EDGE=1280, BPN_PH_TH=320, BPN_PH_LIMIT=600000;/.test(src));
  const snapFn = src.slice(src.indexOf('const fbSnapKeyList = async'), src.indexOf('const fbSnapKeyList = async') + 3000);
  t('  時点保存のキー集めは、写真（bpnPh…）を見ていない＝時点保存に入れない', !/bpnPh|vehdoc-bp/.test(snapFn));
  t('スマホ・顧客リストには写真の部品を入れていない（PC の管理表だけ）', ['mobile.html', 'customers.html'].every(f => !/bpnPh|BpnPhotoModal/.test(fs.readFileSync(path.join(DIR, f), 'utf8'))));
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
  const boot = async () => {
    await page.goto('http://localhost:' + PORT + '/index_dev.html?dash=1', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.body.innerText.includes('担当者を選択してください') || !!window.__hubSchedSet, null, { timeout: 60000 }).catch(() => {});
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes('検査　太郎')); if (b) b.click(); });
    await W(300);
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes('でログイン')); if (b) b.click(); });
    await page.waitForFunction(() => !!window.__hubSchedSet, null, { timeout: 30000 });
    await W(1500);
    await page.click('[data-dashtile="bpn"]'); await W(1200);
  };
  await boot();
  const get = k => page.evaluate(k => window.__fakeFb.get(k), STOR + k);
  const kvIds = re => page.evaluate(re => window.__fakeFb.docs('kv').map(d => d.id).filter(id => new RegExp(re).test(id)), re);
  const ID1 = 'honten|' + T0 + '|09:00', ID2 = 'honten|' + T0 + '|13:00', ID4 = 'honten|' + T0 + '|14:00', ID3 = 'sanda|' + T0 + '|09:00';
  const q = sel => page.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, sel);
  const attr = (sel, a) => page.evaluate(([s, a]) => { const e = document.querySelector(s); return e ? e.getAttribute(a) : null; }, [sel, a]);
  const phBtn = id => '[data-bpnphbtn="' + id + '"]';
  const rowH = async slot => ((await get('honten-sched'))[T0] || {})[slot];
  const phOf = async slot => (((await rowH(slot)) || {}).bpn || {}).ph || [];
  const nHas = () => page.evaluate(() => document.querySelectorAll('[data-bpnphslot][data-has="1"]').length);
  const waitHas = n => page.waitForFunction(n => document.querySelectorAll('[data-bpnphslot][data-has="1"]').length === n && !/保存しています/.test((document.querySelector('[data-bpnphmodal]') || {}).innerText || ''), n, { timeout: 20000 }).then(() => true, () => false);
  const msg = () => q('[data-bpnphmsg]');
  // 検査の中で絵を描く（写真の代わり）。kind＝色の名前 か 'noise'（ざらざら＝小さくしにくい絵）
  const mkImg = (w, h, kind, label) => page.evaluate(([w, h, kind, label]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    if (kind === 'noise') { const d = x.createImageData(w, h); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = Math.random() * 255; d.data[i + 1] = Math.random() * 255; d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); }
    else { x.fillStyle = kind; x.fillRect(0, 0, w, h); x.fillStyle = '#111'; x.font = Math.round(h / 8) + 'px sans-serif'; x.fillText(label || 'みほん', Math.round(w / 12), Math.round(h / 2)); }
    return c.toDataURL(kind === 'noise' ? 'image/jpeg' : 'image/png', 0.95).split(',')[1];
  }, [w, h, kind, label]);
  const fileArg = (name, b64, type) => ({ name, mimeType: type || 'image/png', buffer: Buffer.from(b64, 'base64') });
  const imgA = await mkImg(1600, 1200, '#f59e0b', '事故A'), imgB = await mkImg(800, 600, '#60a5fa', '事故B'), imgC = await mkImg(600, 900, '#86efac', '事故C'), imgD = await mkImg(640, 480, '#fca5a5', '事故D');
  const imgBig = await mkImg(2600, 1800, 'noise');
  const before = { H: await get('honten-sched'), S: J(await get('sanda-sched')) };

  head('① 部品（片づけ・言葉）');
  const pure = await page.evaluate(() => ({
    c1: bpnClean({ ph: ['pabc1234', 'pabc1234', 'x', 12, 'pzz99887766', 'p1', 'pAAAAAAAA'] }),
    c2: bpnClean({ ph: ['pa000001', 'pa000002', 'pa000003', 'pa000004', 'pa000005'] }),
    c3: bpnClean({ ph: [] }), c4: bpnClean({ ph: 'pabc1234' }), c5: bpnClean({ kyo: 5000 }),
    s1: bpnSummary({ kyo: 5000, ph: ['pabc1234', 'pabc5678'] }),
    k1: bpnPhKey('pabc1234', 'i'), k2: bpnPhKey('pabc1234', 'c'), id: bpnPhNewId(), ok: bpnPhIdOk(bpnPhNewId()),
    skip: hubOpSkip('vehdoc-bppabc1234-index') && hubOpSkip('vehdoc-bppabc1234-chunk-0'),
  }));
  t('片づけ：写真の番号は、形の合う物だけ・重ねない', J(pure.c1) === J({ ph: ['pabc1234', 'pzz99887766'] }), pure.c1);
  t('  4枚まで（5つ目は落とす）', J(pure.c2) === J({ ph: ['pa000001', 'pa000002', 'pa000003', 'pa000004'] }), pure.c2);
  t('  空・配列でない物は持たない／写真の無い予約には ph を足さない', pure.c3 === null && pure.c4 === null && J(pure.c5) === J({ kyo: 5000 }), [pure.c3, pure.c4, pure.c5]);
  t('操作履歴の言葉：「写真2枚」', /写真2枚/.test(pure.s1), pure.s1);
  t('キーの名前：vehdoc-bp<番号>-index ／ -chunk-0', pure.k1 === STOR + 'vehdoc-bppabc1234-index' && pure.k2 === STOR + 'vehdoc-bppabc1234-chunk-0', [pure.k1, pure.k2]);
  t('  新しい番号は決まった形・操作履歴は写真のキーを残さない', pure.ok === true && /^p[0-9a-z]+$/.test(pure.id) && pure.skip === true, [pure.id, pure.skip]);

  head('② 車名のマスの 📷');
  t('どの車にも 📷 のボタンがある（写真の無い車は「📷 なし」＝0）', (await page.$$('[data-bpnphbtn]')).length === 4 && (await attr(phBtn(ID1), 'data-bpnphn')) === '0' && /📷\s*なし/.test(await q(phBtn(ID1))), await q(phBtn(ID1)));
  t('「📷 写真で見る」は 0', (await attr('[data-bpngal]', 'data-bpngaln')) === '0' && (await attr('[data-bpngal]', 'data-bpngal')) === '0');
  await page.click(phBtn(ID1)); await W(500);
  t('📷 を押すと写真の窓が出る（ボディ色の札は出ない）', !!(await page.$('[data-bpnphmodal]')) && !(await page.$('[data-bpnbodypop]')));
  t('  見出しに車名とお名前・下に案件と協定額', /ハスラー/.test(await q('[data-bpnphtitle]')) && /一郎/.test(await q('[data-bpnphtitle]')) && /対物/.test(await q('[data-bpnphsub]')) && /165,000/.test(await q('[data-bpnphsub]')), [await q('[data-bpnphtitle]'), await q('[data-bpnphsub]')]);
  t('  枠は4つ・全部 空き', (await page.$$('[data-bpnphslot]')).length === 4 && (await nHas()) === 0);
  const modalFit = await page.evaluate(() => { const r = document.querySelector('[data-bpnphmodal] > div').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), w: innerWidth, h: innerHeight }; });
  t('  窓は画面の中に収まる', modalFit.top >= 0 && modalFit.left >= 0 && modalFit.bottom <= modalFit.h && modalFit.right <= modalFit.w, modalFit);

  head('③ ファイルから選ぶ → 小さくして保存');
  await page.setInputFiles('[data-bpnphfile]', [fileArg('jiko-a.png', imgA)]);
  t('1枚入る', await waitHas(1), await msg());
  await W(1200);
  const ph1 = await phOf('09:00');
  t('予約の行には、写真の番号だけ（bpn.ph＝1つ）', ph1.length === 1 && /^p[0-9a-z]{6,24}$/.test(ph1[0]), ph1);
  const r1 = await rowH('09:00');
  t('  ほかの項目は変わっていない（協定額・ボディ色・予約の中身）', r1.bpn.kyo === 165000 && r1.bpn.col === 'r' && J({ ...r1, bpn: 0 }) === J({ ...before.H[T0]['09:00'], bpn: 0 }) && J(r1).length < 900, J(r1).length);
  const ix1 = await get('vehdoc-bp' + ph1[0] + '-index'), ch1 = await get('vehdoc-bp' + ph1[0] + '-chunk-0');
  t('索引：id・chunks 1・JPEG・大きさ・いつ・だれ・小さい写真', !!ix1 && ix1.id === 'bp' + ph1[0] && ix1.chunks === 1 && ix1.type === 'image/jpeg' && ix1.size === ch1.length && /^\d{4}-/.test(ix1.at) && ix1.by === '検査　太郎' && /^data:image\/jpeg;base64,/.test(ix1.t), ix1 && { ...ix1, t: (ix1.t || '').length });
  t('写真：JPEG の字・60万字まで', typeof ch1 === 'string' && /^data:image\/jpeg;base64,/.test(ch1) && ch1.length <= 600000, ch1 && ch1.length);
  const dim = d => page.evaluate(d => new Promise(res => { const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight]); i.onerror = () => res(null); i.src = d; }), d);
  const d1 = await dim(ch1), d1t = await dim(ix1.t);
  t('★小さくして保存：1600×1200 → 長い辺 1280（1280×960）・小さい写真は長い辺 320', J(d1) === J([1280, 960]) && J(d1t) === J([320, 240]), [d1, d1t]);
  t('  小さい写真は 3万字まで（一覧はこれだけ読む）', ix1.t.length < 30000, ix1.t.length);
  t('車名のマスが「📷 1」になる', (await attr(phBtn(ID1), 'data-bpnphn')) === '1' && /📷\s*1/.test(await q(phBtn(ID1))), await q(phBtn(ID1)));
  t('窓の枠に写真が出る', !!(await page.$('[data-bpnphimg="' + ph1[0] + '"]')));

  head('④ 貼り付け（Ctrl+V）');
  const paste = (b64, name, type) => page.evaluate(([b64, name, type]) => { const dt = new DataTransfer();
    if (b64) dt.items.add(new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], name, { type })); else dt.setData('text/plain', 'ただの字');
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, [b64, name, type]);
  await paste('', '', ''); await W(400);
  t('字だけを貼った時は、写真が無いと知らせる（何も入らない）', /写真がありません/.test(await msg()) && (await nHas()) === 1, await msg());
  await paste(imgB, 'image.png', 'image/png');
  t('写真を貼ると2枚目に入る', await waitHas(2), await msg());
  await W(1200);
  const ph2 = await phOf('09:00');
  t('  番号は貼った順（1枚目はそのまま）・小さい絵は大きくしない（800×600 のまま）', ph2.length === 2 && ph2[0] === ph1[0] && J(await dim(await get('vehdoc-bp' + ph2[1] + '-chunk-0'))) === J([800, 600]), ph2);

  head('⑤ 引っぱって入れる・4枚まで');
  const drop = files => page.evaluate(async files => { const dt = new DataTransfer();
    files.forEach(([b64, name, type]) => dt.items.add(new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], name, { type })));
    const el = document.querySelector('[data-bpnphdrop]');
    el.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 120)); const over = el.getAttribute('data-over');
    el.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); return over; }, files);
  const over = await drop([[imgBig, 'big.jpg', 'image/jpeg']]);
  t('引っぱって来ると、置き場の色が変わる', over === '1', over);
  t('ざらざらの大きい絵（2600×1800）も入る', await waitHas(3), await msg());
  await W(1200);
  const ph3 = await phOf('09:00'), chBig = await get('vehdoc-bp' + ph3[2] + '-chunk-0'), dBig = await dim(chBig);
  t('★小さくしにくい絵でも、1枚 60万字まで・長い辺 1280 まで（画質を落として作り直す）', ph3.length === 3 && chBig.length <= 600000 && Math.max(dBig[0], dBig[1]) <= 1280, [chBig.length, dBig]);
  await drop([[imgC, 'c.png', 'image/png'], [imgD, 'd.png', 'image/png']]);
  t('2枚いっぺんに入れても、4枚までしか入らない', await waitHas(4), await msg());
  await W(1200);
  t('  「4枚までなので、1枚だけ入れました」', /4枚までなので、1枚だけ/.test(await msg()), await msg());
  const ph4 = await phOf('09:00');
  t('  たて長の絵（600×900）はそのままの形', ph4.length === 4 && J(await dim(await get('vehdoc-bp' + ph4[3] + '-chunk-0'))) === J([600, 900]), ph4);
  await drop([[imgD, 'd.png', 'image/png']]); await W(700);
  t('5枚目は入らない・知らせる', (await nHas()) === 4 && /4枚までです/.test(await msg()) && (await phOf('09:00')).length === 4, await msg());
  t('写真のキーは 4枚ぶん（索引4・写真4）', (await kvIds('vehdoc-bp.*-index$')).length === 4 && (await kvIds('vehdoc-bp.*-chunk-0$')).length === 4, await kvIds('vehdoc-bp'));
  t('車名のマスは「📷 4」', (await attr(phBtn(ID1), 'data-bpnphn')) === '4');
  if (process.env.SHOT) { await page.screenshot({ path: process.env.SHOT }); console.log('  （画面写真：' + process.env.SHOT + '）'); }

  head('⑥ 大きく見る');
  await page.click('[data-bpnphimg="' + ph4[0] + '"]'); await W(300);
  const big = await page.evaluate(() => { const b = document.querySelector('[data-bpnphbig]'); if (!b) return null; const i = b.querySelector('img').getBoundingClientRect(); return { id: b.getAttribute('data-bpnphbig'), w: Math.round(i.width), h: Math.round(i.height), vw: innerWidth, vh: innerHeight }; });
  t('写真を押すと大きく出る（画面に収まる）', !!big && big.id === ph4[0] && big.w > 600 && big.w <= big.vw && big.h <= big.vh, big);
  await page.click('[data-bpnphbig]'); await W(300);
  t('  もう一度押すと閉じる（窓はそのまま）', !(await page.$('[data-bpnphbig]')) && !!(await page.$('[data-bpnphmodal]')));

  head('⑦ 外す');
  await page.click('[data-bpnphdel="' + ph4[1] + '"]'); await W(300);
  t('🗑 を押すと、枠の中で「外す／やめる」とたずねる（確認の窓は使わない）', !!(await page.$('[data-bpnphdelyes="' + ph4[1] + '"]')) && !!(await page.$('[data-bpnphdelno="' + ph4[1] + '"]')) && dialogs.length === 0, dialogs);
  await page.click('[data-bpnphdelno="' + ph4[1] + '"]'); await W(500);
  t('  「やめる」＝外れない', (await nHas()) === 4 && (await phOf('09:00')).length === 4 && !!(await get('vehdoc-bp' + ph4[1] + '-index')));
  await page.click('[data-bpnphdel="' + ph4[1] + '"]'); await W(200);
  await page.click('[data-bpnphdelyes="' + ph4[1] + '"]'); await W(1500);
  const ph5 = await phOf('09:00');
  t('  「外す」＝その1枚だけ外れる（ほかの3枚は順番もそのまま）', J(ph5) === J([ph4[0], ph4[2], ph4[3]]) && (await nHas()) === 3, ph5);
  t('  外した写真のキーは空になる（索引・写真とも）', (await get('vehdoc-bp' + ph4[1] + '-index')) === null && (await get('vehdoc-bp' + ph4[1] + '-chunk-0')) === null);
  t('  ほかの写真のキーは残る', !!(await get('vehdoc-bp' + ph4[0] + '-index')) && !!(await get('vehdoc-bp' + ph4[3] + '-chunk-0')));
  t('  車名のマスは「📷 3」', (await attr(phBtn(ID1), 'data-bpnphn')) === '3');

  head('⑧ 読めないファイル・保存の失敗');
  await page.setInputFiles('[data-bpnphfile]', [{ name: 'memo.txt', mimeType: 'text/plain', buffer: Buffer.from('ただの字') }]); await W(600);
  t('写真でないファイルは入らない・知らせる', /写真のファイルではありません/.test(await msg()) && (await nHas()) === 3, await msg());
  await page.setInputFiles('[data-bpnphfile]', [{ name: 'kowareta.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('これは写真ではありません') }]); await W(1500);
  t('こわれた写真（読めない形式）は入らない・知らせる', /読めませんでした/.test(await msg()) && (await nHas()) === 3 && (await phOf('09:00')).length === 3, await msg());
  const nKeys0 = (await kvIds('vehdoc-bp')).length;
  await page.evaluate(() => { window.__fakeFbFailSet = [{ re: 'vehdoc-bp.*-index$', times: 1 }]; });
  await page.setInputFiles('[data-bpnphfile]', [fileArg('d.png', imgD)]); await W(2500);
  t('★保存に失敗した時は、予約の行に番号を足さない・知らせる', /保存できませんでした/.test(await msg()) && (await nHas()) === 3 && (await phOf('09:00')).length === 3, await msg());
  const left = await page.evaluate(stor => window.__fakeFb.docs('kv').filter(d => /vehdoc-bp/.test(d.id) && d.data && d.data.v !== 'null').map(d => d.id.slice(stor.length)), STOR);
  t('  書きかけの写真は残らない（中身のあるキーは3枚ぶん＝6つ）', left.length === 6, [nKeys0, left]);
  await page.setInputFiles('[data-bpnphfile]', [fileArg('d.png', imgD)]);
  t('  もう一度入れれば入る', await waitHas(4), await msg());
  await W(1200);

  head('⑨ 閉じる・開き直す');
  await page.click('[data-bpnphclose]'); await W(400);
  t('「✕ 閉じる」で窓が消える・表はそのまま', !(await page.$('[data-bpnphmodal]')) && !!(await page.$('[data-bpntable]')) && (await attr(phBtn(ID1), 'data-bpnphn')) === '4');
  if (process.env.SHOT2) { await page.screenshot({ path: process.env.SHOT2 }); console.log('  （画面写真：' + process.env.SHOT2 + '）'); }
  const fit = await page.evaluate(() => { const box = document.querySelector('[data-bpnbox]').getBoundingClientRect(); const th = [...document.querySelectorAll('[data-bpntable] thead th')].find(e => /入金予定/.test(e.innerText));
    const cells = [...document.querySelectorAll('[data-bpncarcell]')].map(e => Math.round(e.getBoundingClientRect().width)); const hs = [...document.querySelectorAll('[data-bpncarcell]')].map(e => Math.round(e.getBoundingClientRect().height));
    const btn = [...document.querySelectorAll('[data-bpnphbtn]')].map(e => { const b = e.getBoundingClientRect(), c = e.closest('td').getBoundingClientRect(); return b.left >= c.left - 0.5 && b.right <= c.right + 0.5 && b.bottom <= c.bottom + 0.5; });
    return { right: Math.round(th.getBoundingClientRect().right), box: Math.round(box.right), cells, hs, btn }; });
  t('★幅1366 で「入金予定金額」の見出しまで見える（車名の列が広がっていない＝86px まで）', fit.right <= fit.box + 1 && fit.cells.every(w => w <= 87), fit);
  t('  📷 のボタンは車名のマスの中に収まる・1件の高さは 190px まで', fit.btn.every(Boolean) && fit.hs.every(h => h <= 190), fit);
  await boot();
  t('読み込み直しても「📷 4」', (await attr(phBtn(ID1), 'data-bpnphn')) === '4', await q(phBtn(ID1)));
  const reads0 = await page.evaluate(() => window.__fakeFb.stats().reads);
  await W(1500);
  const reads1 = await page.evaluate(() => window.__fakeFb.stats().reads);
  t('★表を出しているだけでは、写真を1枚も読まない（開いた時だけ読む）', reads1 === reads0, [reads0, reads1]);
  await page.click(phBtn(ID1));
  const loaded = await page.waitForFunction(() => document.querySelectorAll('[data-bpnphmodal] [data-bpnphimg]').length === 4, null, { timeout: 15000 }).then(() => true, () => false);
  t('窓を開くと、保存してある4枚が出る', loaded, await q('[data-bpnphmodal]'));
  const reads2 = await page.evaluate(() => window.__fakeFb.stats().reads);
  t('  読むのは写真4枚ぶん（4回）だけ', reads2 - reads1 === 4, [reads1, reads2]);
  await page.click('[data-bpnphclose]'); await W(300);

  head('⑩ 操作履歴・時点保存');
  await W(1500);
  const ops = await page.evaluate(stor => window.__fakeFb.docs('kv').filter(d => d.id.indexOf(stor + 'oplog-') === 0).map(d => d.data.v).join('\n'), STOR);
  t('操作履歴に、予約の変更（写真の番号）は残る', ops.length > 0 && ops.indexOf(ph4[0]) >= 0, ops.length);
  t('★操作履歴に、写真の字・写真のキーは入っていない', ops.indexOf('data:image') < 0 && ops.indexOf('vehdoc-bp') < 0, [ops.indexOf('data:image'), ops.indexOf('vehdoc-bp')]);
  t('  操作履歴は小さいまま（3万字まで）', ops.length < 30000, ops.length);
  const snapKeys = await page.evaluate(async () => { try { const l = await fbSnapKeyList(); return Array.isArray(l) ? l : Object.keys(l || {}); } catch (e) { return 'ERR ' + e.message; } });
  t('★時点保存に入れるキーの中に、写真は1つも無い（予約の入れ物は入っている）', Array.isArray(snapKeys) && snapKeys.length > 5 && !snapKeys.some(k => /vehdoc-bp/.test(k)) && snapKeys.indexOf(STOR + 'honten-sched') >= 0, Array.isArray(snapKeys) ? snapKeys.filter(k => /vehdoc/.test(k)) : snapKeys);
  const hs = J(await get('honten-sched'));
  t('予約の入れ物に写真の字は入っていない（増えたのは番号ぶんだけ）', hs.indexOf('data:image') < 0 && hs.length - J(before.H).length < 200, hs.length - J(before.H).length);
  t('三田店の入れ物・ほかの予約は1文字も変わっていない', J(await get('sanda-sched')) === before.S && J(await rowH('13:00')) === J(before.H[T0]['13:00']) && J(await rowH('14:00')) === J(before.H[T0]['14:00']));

  head('⑪ 📷 写真で見る（写真と協定額の一覧）');
  // 二郎（実費・協定額 88,000）と三郎（三田店・金額まだ）にも1枚ずつ
  for (const [id, b64] of [[ID2, imgB], [ID3, imgC]]) {
    await page.click(phBtn(id)); await W(400);
    await page.setInputFiles('[data-bpnphfile]', [fileArg('x.png', b64)]); await waitHas(1); await W(1200);
    await page.click('[data-bpnphclose]'); await W(300);
  }
  t('写真のある車は3台（一郎4枚・二郎1枚・三郎1枚）＝「📷 写真で見る 3」', (await attr('[data-bpngal]', 'data-bpngaln')) === '3' && (await attr(phBtn(ID2), 'data-bpnphn')) === '1' && (await attr(phBtn(ID3), 'data-bpnphn')) === '1' && (await attr(phBtn(ID4), 'data-bpnphn')) === '0');
  await page.click('[data-bpngal]'); await W(900);
  const cards = () => page.evaluate(() => [...document.querySelectorAll('[data-bpngalcard]')].map(c => ({ id: c.getAttribute('data-bpngalcard'), txt: c.innerText.replace(/\s+/g, ' ').trim(), img: !!c.querySelector('img[data-bpnphthumb]'), src: ((c.querySelector('img[data-bpnphthumb]') || {}).src || '').slice(0, 22) })));
  await page.waitForFunction(() => document.querySelectorAll('[data-bpngalcard] img[data-bpnphthumb]').length === 3, null, { timeout: 15000 }).catch(() => {});
  const cs = await cards();
  t('一覧に切り替わる（表は隠れる・写真のある3台だけ・写真なしの四郎は出ない）', (await attr('[data-bpngal]', 'data-bpngal')) === '1' && !!(await page.$('[data-bpngalbox]')) && !(await page.isVisible('[data-bpntable]')) && J(cs.map(c => c.id)) === J([ID1, ID2, ID3]), cs.map(c => c.id));
  t('  どのカードにも小さい写真', cs.every(c => c.img && c.src === 'data:image/jpeg;base64'), cs.map(c => c.src));
  t('  車名・協定額・案件・枚数が並ぶ', /ハスラー/.test(cs[0].txt) && /165,000 円/.test(cs[0].txt) && /対物/.test(cs[0].txt) && /📷 4/.test(cs[0].txt) && /ソリオ/.test(cs[1].txt) && /88,000 円/.test(cs[1].txt) && /実費/.test(cs[1].txt), cs.map(c => c.txt));
  t('  協定額がまだの車は「金額まだ」・両店の時は店の名前も', /スペーシア/.test(cs[2].txt) && /金額まだ/.test(cs[2].txt) && /三田店/.test(cs[2].txt) && /本店/.test(cs[0].txt), cs[2].txt);
  const galFit = await page.evaluate(() => { const b = document.querySelector('[data-bpngalbox]').getBoundingClientRect(); const c = [...document.querySelectorAll('[data-bpngalcard]')].map(e => Math.round(e.getBoundingClientRect().width)); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: innerHeight, c }; });
  t('  一覧の箱は画面の中（下の端まで）・カードは同じ幅', galFit.top > 60 && galFit.bottom <= galFit.h && galFit.c.every(w => w === galFit.c[0] && w >= 230), galFit);
  if (process.env.SHOT3) { await page.screenshot({ path: process.env.SHOT3 }); console.log('  （画面写真：' + process.env.SHOT3 + '）'); }
  const readsG0 = await page.evaluate(() => window.__fakeFb.stats().reads);
  await page.click('[data-bpnstorebtn="honten"]'); await W(600);
  t('店でしぼれる（本店＝2台）', J((await cards()).map(c => c.id)) === J([ID1, ID2]) && (await attr('[data-bpngal]', 'data-bpngaln')) === '2');
  await page.click('[data-bpnfilt="done"]'); await W(500);
  t('「しぼる」も効く（完了の車は無い＝「写真のある車はありません」）', (await cards()).length === 0 && !!(await page.$('[data-bpngalnone]')), await q('[data-bpngalbox]'));
  await page.click('[data-bpnfilt="all"]'); await page.click('[data-bpnstorebtn="all"]'); await W(600);
  const readsG1 = await page.evaluate(() => window.__fakeFb.stats().reads);
  t('★しぼり直しても、小さい写真を読み直さない（1回読んだら おぼえている）', readsG1 === readsG0 && (await cards()).length === 3, [readsG0, readsG1]);
  await page.click('[data-bpngalcard="' + ID2 + '"]'); await W(600);
  t('カードを押すと、その車の写真の窓が出る', !!(await page.$('[data-bpnphmodal]')) && /ソリオ/.test(await q('[data-bpnphtitle]')) && (await nHas()) === 1, await q('[data-bpnphtitle]'));
  await page.click('[data-bpnphclose]'); await W(300);
  await page.click('[data-bpngal]'); await W(700);
  t('もう一度押すと表に戻る', (await attr('[data-bpngal]', 'data-bpngal')) === '0' && !(await page.$('[data-bpngalbox]')) && (await page.isVisible('[data-bpntable]')));
  const boxH = await page.evaluate(() => { const b = document.querySelector('[data-bpnbox]').getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: innerHeight }; });
  t('  表の高さは元どおり（画面の中に収まる）', boxH.top > 60 && boxH.bottom <= boxH.h, boxH);

  head('⑫ 全部外す');
  await page.click(phBtn(ID2)); await W(500);
  const p2 = (((await rowH('13:00')) || {}).bpn || {}).ph || [];
  await page.click('[data-bpnphdel="' + p2[0] + '"]'); await W(200); await page.click('[data-bpnphdelyes="' + p2[0] + '"]'); await W(1500);
  const r2 = await rowH('13:00');
  t('最後の1枚を外すと、予約の行から ph そのものが消える（入金の中身はそのまま）', !('ph' in r2.bpn) && J(r2) === J(before.H[T0]['13:00']), r2.bpn);
  await page.click('[data-bpnphclose]'); await W(300);
  t('  車名のマスは「📷 なし」に戻る・「写真で見る」は 2', (await attr(phBtn(ID2), 'data-bpnphn')) === '0' && (await attr('[data-bpngal]', 'data-bpngaln')) === '2');
  t('確認の窓（confirm・alert）は1回も出ていない', dialogs.length === 0, dialogs);
  t('画面のエラーが出ていない', errs.length === 0, errs);

  await browser.close(); server.close();
  console.log(NL + '結果：' + pass + ' 件 OK ／ ' + fail + ' 件 NG');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

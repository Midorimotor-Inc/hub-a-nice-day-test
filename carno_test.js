// ナンバー4桁の検査（2026-09-30 ユーザー指示・A案）。
//   ・予約カードに「ナンバー 4桁」の欄があり、車種の右横に並ぶ。数字だけ・4桁まで。
//   ・顧客リスト（検索）から予約した人は、リストの「No.」がナンバーとして自動で入る。
//   ・スケジュール表：ナンバーは車種の下。電話はコース（整備は作業内容）のバッジの下。
//   実行: node carno_test.js
const path = require('path'), fs = require('fs'), http = require('http');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }

const DIR = __dirname, PORT = 8241, STOR = 'hub-v8-dev-';
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); } };
const seeText = async (page, s, ms = 8000) => { try { await page.waitForFunction(x => document.body.innerText.includes(x), s, { timeout: ms }); return true; } catch (e) { return false; } };
const clickText = (page, s) => page.evaluate(x => { const b = [...document.querySelectorAll('button')].find(e => e.innerText.includes(x) && e.offsetParent !== null); if (b) { b.click(); return true; } return false; }, s);
const FAKE_FB = fs.readFileSync(path.join(DIR, 'fake_firebase.js'), 'utf8');
const ME = { email: 'egawa@midori-m.com', fbuid: 'uid_egawa', uid: 'h7', name: '江川京志', store: 'honten', role: 'admin' };
const signedInInit = ([me, stor]) => {
  localStorage.setItem('__fakeFbUser', JSON.stringify({ email: me.email, uid: me.fbuid }));
  const st = JSON.parse(localStorage.getItem('__fakeFbStore') || '{}');
  st['meta/allowed'] = { [me.email.replace(/\./g, ',')]: { email: me.email, name: me.name, store: me.store, uid: me.uid, role: me.role, active: true, kind: 'staff' } };
  st['devices/dev1'] = { env: stor, e: me.email, n: me.name, names: [me.name], s: me.store, k: 'own', l: '端末', ua: 't', at: 1, last: Date.now() };
  localStorage.setItem('__fakeFbStore', JSON.stringify(st));
  localStorage.setItem(stor + 'auth-devid', 'dev1');
  localStorage.setItem(stor + 'auth-mine', JSON.stringify([{ uid: me.uid, name: me.name, store: me.store, email: me.email }]));
  localStorage.setItem(stor + 'auth-kind', 'own');
};
const now = new Date();
const DK = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;

// 予約カードの中の入力欄を、その上のラベルの文字で探す
const fieldByLabel = (page, label) => page.evaluate(lb => {
  const box = document.querySelector('.booking-modal-inner'); if (!box) return null;
  // ★ナンバーは【1枠だけ】（2026-11-19・A案）。そのまま貼り付けできる。
  if (lb === 'ナンバー') {
    const i4 = box.querySelector('[data-plate]'); if (!i4) return null;
    const r4 = i4.getBoundingClientRect();
    return { value: i4.value, x: Math.round(r4.x), y: Math.round(r4.y), w: Math.round(r4.width), max: i4.maxLength,
             inputmode: i4.getAttribute('inputmode') || '', type: i4.getAttribute('type') || 'text' };
  }
  const wrap = [...box.querySelectorAll('div')].find(d => {
    const l = d.querySelector(':scope > label');
    return l && l.innerText.replace(/\s/g, '').startsWith(lb) && d.querySelector(':scope > input');
  });
  if (!wrap) return null;
  const inp = wrap.querySelector(':scope > input');
  const r = inp.getBoundingClientRect();
  return { value: inp.value, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), max: inp.maxLength };
}, label);

(async () => {
  const seed = {
    [STOR + 'insp']: { [DK]: [
      { name: '原村', carType: 'シエンタ', no: '3310', phone: '090-1234-5678', course: 2, store: 'honten', seq: 1, time: '09:00', bookingStatus: 'confirmed', note: '' },
    ] },
    [STOR + 'honten-sched']: { [DK]: { '10:00': { id: 11, name: '相原', carType: 'ワゴンR', no: '8612', phone: '079-560-0000', work: 'オイル', content: '' } } },
    [STOR + 'sanda-sched']: {},
    [STOR + 'honten-staff-v2']: [{ uid: 'h7', name: '江川京志', myNumber: 7, badge: 'bodywork', store: 'honten' }],
    [STOR + 'sanda-staff-v2']: [],
    [STOR + 'cf-index']: [{ name: '202610', count: 1 }],
    [STOR + 'cf-202610-index']: { name: '202610', total: 1, chunks: 1 },
    [STOR + 'cf-202610-chunk-0']: [{ custId: 'c1', rowIdx: 1, name: '井上花子', no: 7879, carType: 'スイフト', phoneMobile: '090-1111-2222', address: '三田市', expiry: '2026-11-30', status: '', entryDate: '', tokuten: '-', course: null, store: 'honten', staff: '', note: '', bookingTime: '', linkedInspDate: '' }],
  };
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
    if (p.endsWith('.html')) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(fs.readFileSync(path.join(DIR, (process.env.SRC && p === 'index_dev.html') ? process.env.SRC : p), 'utf8').replace(/const AUTH_REQUIRED = (true|false);/, 'const AUTH_REQUIRED = false;')); return; }
    fs.readFile(path.join(DIR, p), (e, d) => { if (e) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200); res.end(d); });
  });
  await new Promise(r => server.listen(PORT, r));
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } });
  await ctx.addInitScript(signedInInit, [ME, STOR]);
  await ctx.route('https://www.gstatic.com/firebasejs/**', route => {
    const u = route.request().url();
    const body = (u.indexOf('firebase-app-compat') >= 0) ? FAKE_FB + '\n(function(){ const s=' + JSON.stringify(seed) + '; for (const k in s) window.__fakeFb.set(k, s[k]); })();' : '';
    return route.fulfill({ status: 200, contentType: 'application/javascript', body });
  });
  await ctx.route('https://script.google.com/**', route => route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'null' }));
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  page.on('dialog', async d => { await d.accept().catch(() => {}); });
  await page.goto('http://localhost:' + PORT + '/index_dev.html', { waitUntil: 'domcontentloaded' });
  await seeText(page, '江川京志', 20000); await clickText(page, '江川京志'); await clickText(page, 'でログイン');
  await seeText(page, 'スケジュール', 20000);
  await clickText(page, 'このまま使う');
  await page.waitForTimeout(500);
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(el => el.textContent.includes('スケジュール') && el.offsetParent !== null && el.textContent.replace(/\s/g, '').length < 12); if (b) b.click(); });
  t('その日の車検が出ている', await seeText(page, '原村', 15000));

  // ── ① 表の見え方（A案） ──
  console.log('\n■ ① スケジュール表：ナンバーは車種の下、電話はバッジの下');
  const inspCells = await page.evaluate(() => {
    const tr = [...document.querySelectorAll('tr')].find(r => r.innerText.includes('原村')); if (!tr) return null;
    return [...tr.querySelectorAll('td')].map(td => td.innerText.replace(/\s+/g, ' ').trim());
  });
  t('車検：ナンバーが車種と同じマスに出る', !!inspCells && inspCells.some(c => /シエンタ/.test(c) && /3310/.test(c) && !/ナンバー/.test(c)), inspCells);
  t('車検：電話がコースと同じマスに出る', !!inspCells && inspCells.some(c => /クイック/.test(c) && /090-1234-5678/.test(c)), inspCells);
  t('車検：電話は車種のマスから消えている', !!inspCells && !inspCells.some(c => /シエンタ/.test(c) && /090-1234-5678/.test(c)), inspCells);
  const schedCells = await page.evaluate(() => {
    const tr = [...document.querySelectorAll('tr')].find(r => r.innerText.includes('相原')); if (!tr) return null;
    return [...tr.querySelectorAll('td')].map(td => td.innerText.replace(/\s+/g, ' ').trim());
  });
  t('整備：ナンバーが車種と同じマスに出る', !!schedCells && schedCells.some(c => /ワゴンR/.test(c) && /8612/.test(c) && !/ナンバー/.test(c)), schedCells);
  t('整備：電話が作業内容と同じマスに出る', !!schedCells && schedCells.some(c => /079-560-0000/.test(c) && !/ワゴンR/.test(c)), schedCells);

  // ── ② 予約カードの欄 ──
  console.log('\n■ ② 予約カード：車種の下にナンバー（1枠だけ・そのまま貼り付けできる）');
  await page.click('td:has-text("原村")', { timeout: 8000 }).catch(() => {});
  t('予約カードが開く', await seeText(page, '車検予約カード', 8000));
  const car = await fieldByLabel(page, '車種');
  const no = await fieldByLabel(page, 'ナンバー');
  t('ナンバーの欄がある', !!no, { car, no });
  t('既に入っているナンバーが出ている', !!no && no.value === '3310', no);
  // ★2026-11-19 からナンバーは【車種の下に1枠だけ】（A案）。そのまま貼り付けできる。
  t('★車種の下にある', !!car && !!no && no.y > car.y, { car, no });
  t('★★枠は1つだけ', await page.evaluate(() => document.querySelectorAll('[data-plate]').length === 1));
  t('★★4つに分かれた枠はもう無い', await page.evaluate(() =>
    ['nochi', 'nobun', 'nokana', 'nofour'].every(k => !document.querySelector('[data-' + k + ']'))));
  // ★1枠なので【数字だけに削らない】（地名・かなが入る）。打った字はそのまま残す＝日本語入力が壊れない。
  await page.evaluate(() => {
    const box = document.querySelector('.booking-modal-inner');
    const wrap = { querySelector: () => box.querySelector('[data-plate]') };   // ★ナンバーの枠（2026-11-19 から1枠だけ）
    const inp = wrap.querySelector(':scope > input');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(inp, '姫路 300 あ 12-34');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(400);
  const after = await fieldByLabel(page, 'ナンバー');
  t('★★打った字はそのまま残る（数字だけに削らない）', !!after && after.value === '姫路 300 あ 12-34', after);

  // ★日本語入力（ひらがな）が解除されないこと（2026-10-13 ユーザー報告）
  //   Windows は inputMode="numeric" の欄に入ると IME を英数にし、**次の欄へ移っても戻らない**。
  //   そのため予約カードの数字欄には inputMode を付けない（電話欄は 2026-09-23 に同じ理由で外した）。
  const imeAttrs = await page.evaluate(() => {
    const box = document.querySelector('.booking-modal-inner');
    const pick = (label) => {
      const wrap = (label === 'ナンバー') ? { querySelector: () => box.querySelector('[data-plate]') }
        : [...box.querySelectorAll('div')].find(d => { const l = d.querySelector(':scope > label'); return l && l.innerText.replace(/\s/g, '').startsWith(label) && d.querySelector(':scope > input'); });
      const i = wrap && wrap.querySelector(':scope > input');
      return i ? { inputmode: i.getAttribute('inputmode') || '', type: i.getAttribute('type') || 'text' } : null;
    };
    return { no: pick('ナンバー'), tel: pick('電話') };
  });
  t('★ナンバー欄は日本語入力を解除しない（inputmode を付けない）', !!imeAttrs.no && !imeAttrs.no.inputmode, imeAttrs.no);
  t('ナンバー欄は number 型でもない（これも解除してしまう）', !!imeAttrs.no && imeAttrs.no.type !== 'number', imeAttrs.no);
  t('電話欄も解除しない（2026-09-23 の直しが残っている）', !!imeAttrs.tel && !imeAttrs.tel.inputmode && imeAttrs.tel.type !== 'tel', imeAttrs.tel);
  // ★★日本語入力（ひらがな）のまま、変換しながら打つ（2026-10-17 現場報告）
  //   「何度打っても任意の数字が入らず、30回以上やってようやく入った」の再現。
  //   inputMode を外した（v3.61.1）ので、この欄にも IME の変換が効くようになった。
  //   打つたびに数字以外を削って value を書き換えると、変換中の文字が壊れて数字が入らない。
  //   ★本物の IME と同じ経路（CDP の Input.imeSetComposition）で確かめること。
  //     手作りの input イベントでは composition が起きないので、このバグは絶対に見つからない。
  const cdp = await ctx.newCDPSession(page);
  const noInput = () => page.evaluate(() => {
    const box = document.querySelector('.booking-modal-inner');
    const wrap = { querySelector: () => box.querySelector('[data-plate]') };   // ★ナンバーの枠（2026-11-19 から1枠だけ）
    const i = wrap && wrap.querySelector(':scope > input'); if (!i) return null; i.focus(); return i.value;
  });
  // いったん空にする
  await page.evaluate(() => {
    const box = document.querySelector('.booking-modal-inner');
    const wrap = { querySelector: () => box.querySelector('[data-plate]') };   // ★ナンバーの枠（2026-11-19 から1枠だけ）
    const i = wrap.querySelector(':scope > input');
    const st = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    st.call(i, ''); i.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(300);
  await noInput();
  for (const c of ['３', '３３', '３３１', '３３１０']) {
    await cdp.send('Input.imeSetComposition', { text: c, selectionStart: c.length, selectionEnd: c.length });
    await page.waitForTimeout(120);
  }
  const during = await noInput();
  t('★変換している最中は、打った文字がそのまま見えている（消えない）', during === '３３１０', during);
  await cdp.send('Input.insertText', { text: '３３１０' });   // 確定（Enter）
  await page.waitForTimeout(500);
  const fixed = await fieldByLabel(page, 'ナンバー');
  // ★1枠は【打った字を書き換えない】のが肝（書き換えると 2026-10-17 の「30回打っても入らない」が再発する）。
  //   半角4桁に直るのは中で持っている no の側。それは下の「保存するとナンバーが残る」で確かめている。
  t('★★日本語入力のまま変換して打っても、打った字がそのまま残る', !!fixed && fixed.value === '３３１０', fixed);
  t('★変換で打った後も number 型や inputmode は付いていない', !!fixed && !fixed.inputmode && fixed.type !== 'number', fixed);
  t('★maxLength は付けない（変換中の文字が切られて壊れるため）', await page.evaluate(() => {
    const box = document.querySelector('.booking-modal-inner');
    const wrap = { querySelector: () => box.querySelector('[data-plate]') };   // ★ナンバーの枠（2026-11-19 から1枠だけ）
    const i = wrap.querySelector(':scope > input'); return !i.hasAttribute('maxlength');
  }));

  // 全角で打っても半角4桁になる（ひらがなのまま打てる）
  await page.evaluate(() => {
    const box = document.querySelector('.booking-modal-inner');
    const wrap = { querySelector: () => box.querySelector('[data-plate]') };   // ★ナンバーの枠（2026-11-19 から1枠だけ）
    const inp = wrap.querySelector(':scope > input');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(inp, '３３１０');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(400);
  const zen = await fieldByLabel(page, 'ナンバー');
  t('★全角で打った字もそのまま残る（半角に直すのは中で持っている no の側）', !!zen && zen.value === '３３１０', zen);
  // 元に戻してから保存へ進む
  await page.evaluate(() => {
    const box = document.querySelector('.booking-modal-inner');
    const wrap = { querySelector: () => box.querySelector('[data-plate]') };   // ★ナンバーの枠（2026-11-19 から1枠だけ）
    const inp = wrap.querySelector(':scope > input');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(inp, '神戸 582 は 1234');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(300);
  // 保存するとサーバーに入る（★1枠に貼った字が 地名／分類番号／かな／4桁 に切り分けられる）
  await page.evaluate(() => { const box = document.querySelector('.booking-modal-inner'); const b = [...box.querySelectorAll('button')].find(x => /確定|保存/.test(x.innerText)); if (b) b.click(); });
  t('★★保存すると 4桁（no）も フルナンバー（noChi／noBun／noKana）も残る', await page.waitForFunction(([k, dk]) => {
    const rows = (window.__fakeFb.get(k + 'insp') || {})[dk] || [];
    return rows.some(r => r && r.name === '原村' && String(r.no) === '1234'
      && r.noChi === '神戸' && r.noBun === '582' && r.noKana === 'は');
  }, [STOR, DK], { timeout: 15000 }).then(() => true).catch(() => false),
    await page.evaluate(([k, dk]) => ((window.__fakeFb.get(k + 'insp') || {})[dk] || []).map(r => r && { n: r.name, no: r.no }), [STOR, DK]));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);

  // ── ③ 検索から選んだ人はナンバーが自動で入る ──
  console.log('\n■ ③ 顧客リスト（検索）から予約するとナンバーが自動で入る');
  const found = await page.evaluate(() => {
    const rows = window.__fakeFb.get('hub-v8-dev-cf-202610-chunk-0') || [];
    return rows[0] && rows[0].no;
  });
  t('顧客リストの「No.」がナンバー（7879）', String(found) === '7879', found);
  const src = fs.readFileSync(path.join(DIR, process.env.SRC || 'index_dev.html'), 'utf8');
  t('リストから予約する時に no を渡している', /no:\s*cust\.no/.test(src));
  t('新しい予約の初期値に no がある（車検・整備とも）',
    /blankInsp\s*=\s*\(\)\s*=>\s*\(\{[^)]*no:''/.test(src) && /blankSched\s*=\s*\(\)\s*=>\s*\(\{[^)]*no:''/.test(src));
  t('★フルナンバーの入れ物（noChi／noBun／noKana）も初期値にある',
    /blankInsp\s*=\s*\(\)\s*=>\s*\(\{[^)]*noChi:''[^)]*noBun:''[^)]*noKana:''/.test(src), '');

  // ★PC には「日本語入力を解除する欄」をひとつも置かない（2026-10-15 ユーザー報告：予定や備考も英数になる）
  //   type="date" / "time" / "number" も inputMode と同じく Windows の IME を英数にし、次の欄で ひらがな に戻さない。
  //   日付は HubDatePick（ボタン＋自前のカレンダー）、時刻は「900→9:00」に直すふつうの文字欄にしてある。
  //   ※ mobile.html は対象外（iPhone は欄ごとに切り替わるので、数字キーパッドが出る利点のほうが大きい）。
  const badFields = (txt) => (txt.match(/<input[^>]*\stype="(date|time|number)"/g) || []);
  t('★PC（スケジュール）に type=date/time/number の入力欄が無い', badFields(src).length === 0, badFields(src).slice(0, 3));
  const custSrc = fs.readFileSync(path.join(DIR, 'customers.html'), 'utf8');
  t('★PC（顧客リスト）にも無い', badFields(custSrc).length === 0, badFields(custSrc).slice(0, 3));
  t('日付はボタン＋自前のカレンダーで選ぶ（HubDatePick がある）', /const HubDatePick\s*=/.test(src));
  t('予定の時刻は文字欄で、900→9:00 に直す道具がある', /const toTimeStr\s*=/.test(src) && /data-tmfld="start"/.test(src));

  t('JSエラーなし', errs.length === 0, errs.slice(0, 3));
  await page.screenshot({ path: path.join(DIR, 'smoke-carno.png') });
  await ctx.close(); await browser.close(); server.close();
  console.log(`\n${fail === 0 ? '✅ PASS' : '❌ FAIL'}  成功 ${pass} / 失敗 ${fail}`);
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error('検査が止まりました:', e); process.exit(1); });

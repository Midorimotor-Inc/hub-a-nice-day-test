// hub_paper.js（毎朝の控え → 紙の控え1枚）の検査。
//   ・にせの控え（架空の氏名・電話）を作って hub_paper.js にかけ、できた HTML を調べる
//   ・**外から何も読み込まない**ことを確かめる（回線が死んでいても開ける＝ここが肝）
//   ・予定表／代車管理表／お客様／車両台帳／休日表／受付メモ の6つが出て、印刷の形になっているか
//   実行: node paper_test.js
//   ★本番の控えは読まない（お客様の実データを検査に使わないため）。
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
let chromium;
for (const base of [__dirname, path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify')]) {
  try { chromium = require(path.join(base, 'node_modules', 'playwright')).chromium; break; } catch (e) {}
}
if (!chromium) { try { chromium = require('playwright').chromium; } catch (e) {} }
if (!chromium) { console.error('playwright が見つかりません'); process.exit(1); }

const NL = String.fromCharCode(10);
let pass = 0, fail = 0;
const t = (label, ok, extra) => { if (ok) { pass++; console.log('  ✔ ' + label); } else { fail++; console.log('  ✖ ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 300)); } };
const head = s => console.log(NL + '■ ' + s);

const pad = n => String(n).padStart(2, '0');
const now = new Date();
const dk = (plus) => { const x = new Date(now); x.setDate(x.getDate() + plus); return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); };
const lo = (s) => { const a = s.split('-'); return +a[0] + '-' + +a[1] + '-' + +a[2]; };
const TD = dk(0), D1 = dk(1), FAR = dk(46), OLD = dk(-30);
const YB = now.getFullYear();   // 年をまたぐ貸出（この年の 12/30 〜 次の年の 1/3）の年

// ── にせの控え（毎朝の fb_backup.js が出すものと同じ形）──
const S = (o) => JSON.stringify(o);
const fake = {
  これは何: '検査用のにせの控え', 環境: 'テスト版', 接頭辞: 'hub-v8-dev-',
  作成日時: now.getTime(), 作成日時_表示: now.toLocaleString('ja-JP'), 項目数: 0,
  data: {
    'hub-v8-dev-insp': S({
      [TD]: [
        { name: '甲野一郎', carType: 'アルト', no: 1111, course: 2, store: 'honten', staff: '見取大介', phone: '090-0000-0001', time: '09:00', loaner: 'ハスラー青 (8178)', note: '' },
        { name: '乙野二郎', carType: 'ワゴンR', no: 2222, course: 1, store: 'sanda', staff: '岡上秀一', phone: '090-0000-0002', time: '10:00', note: '', parts: true },
        // ★部品注文チェック（2026-11-05）。マッハで【未注文】の行
        { name: '部品未子', carType: 'ハスラー', no: 5151, course: 1, store: 'honten', staff: '見取大介', phone: '', time: '11:00', note: '' }
      ],
      [FAR]: [{ name: '丙野三郎', carType: 'スペーシア', no: 3333, course: 3, store: 'honten', staff: '江川京志', phone: '090-0000-0003', time: '13:00', note: '遠い先の予約' }],
      [OLD]: [{ name: '古野四郎', carType: 'タント', no: 4444, course: 2, store: 'honten', staff: '江川京志', phone: '', time: '09:00', note: '' }]
    }),
    'hub-v8-dev-honten-sched': S({ [lo(TD)]: { '09:30': { name: '丁野五郎', staff: '見取大介', carType: 'プロボックス', work: 'Q', content: 'エンジンオイル交換', phone: '090-0000-0005' } } }),
    'hub-v8-dev-sanda-sched': S({ [lo(D1)]: { '14:00': { name: '戊野六郎', staff: '幸田', carType: 'ハスラー', work: '納', content: '納車', phone: '' } } }),
    'hub-v8-dev-honten-cars': S([{ id: 1, name: 'ハスラー青', num: '8178', store: 'honten' }, { id: 2, name: 'アルト白', num: '7033', store: 'honten' }]),
    'hub-v8-dev-sanda-cars': S([{ id: 11, name: 'スペーシア黄', num: '4750', store: 'sanda' }]),
    'hub-v8-dev-honten-lres': S({
      // ★★貸出の月（fm・tm）は【0はじまり】（12月＝11・1月＝0）。本物の Hub と同じ形で入れること。
      //   2026-12-02 まではここを1はじまりで入れていたので、紙が1か月ずれていても検査が通っていた。
      1: { [lo(TD)]: { id: 1, fy: +TD.slice(0, 4), fm: +TD.slice(5, 7) - 1, fd: +TD.slice(8, 10), ty: +D1.slice(0, 4), tm: +D1.slice(5, 7) - 1, td: +D1.slice(8, 10), user: '甲野一郎', carName: 'ハスラー青', carNum: '8178', bookingKey: 'insp-' + lo(TD) + '-0' } }
    }),
    // ★年をまたぐ貸出（12/30〜翌年1/3）。1月は tm=0 なので、0 を「入っていない」と読むと消える。
    'hub-v8-dev-sanda-lres': S({ 11: { ny: { id: 9, fy: YB, fm: 11, fd: 30, ty: YB + 1, tm: 0, td: 3, user: '年越十一郎', carName: 'スペーシア黄', carNum: '4750' } } }),
    'hub-v8-dev-rentalcars': S([{ id: 'r1', name: 'レンタ・パール', num: '1741' }]),
    'hub-v8-dev-rres': S({ r1: { rr1: { id: 'rr1', carId: 'r1', user: '己野七郎', fy: +TD.slice(0, 4), fm: +TD.slice(5, 7) - 1, fd: +TD.slice(8, 10), ty: +TD.slice(0, 4), tm: +TD.slice(5, 7) - 1, td: +TD.slice(8, 10) } } }),
    'hub-v8-dev-honten-dayoff': S({ [lo(TD)]: ['岡上秀一'] }),
    'hub-v8-dev-honten-pleave': S({ [lo(TD)]: ['江川京志'], [lo(D1)]: ['江川京志'] }),
    'hub-v8-dev-sanda-dayoff': S({}), 'hub-v8-dev-sanda-pleave': S({}),
    'hub-v8-dev-honten-memo': S({ [lo(TD)]: [{ content: 'きょうの申し送り' }] }),
    'hub-v8-dev-sanda-memo': S({}),
    'hub-v8-dev-honten-staff-v2': S([{ uid: 'h1', name: '見取大介' }, { uid: 'h2', name: '岡上秀一' }, { uid: 'h7', name: '江川京志' }]),
    'hub-v8-dev-sanda-staff-v2': S([{ uid: 's1', name: '幸田' }]),
    'hub-v8-dev-honten-cdate': S(['2026-01-01']), 'hub-v8-dev-honten-cdow': S([]),
    'hub-v8-dev-sanda-cdate': S([]), 'hub-v8-dev-sanda-cdow-v2': S([3]),
    // 検索用の索引（細かい方が無い控えのための予備）
    'hub-v8-dev-cf-search-index': S({ built: now.getTime(), total: 3, chunks: 1, files: ['202611', '202612'] }),
    'hub-v8-dev-cf-search-chunk-0': S([
      { n: '庚野八郎', c: 'ヴォクシー', no: 604, p: '090-0000-0008', a: '三田市あ1-1', e: '2026-11-03', f: '202611' },
      { n: '辛野九郎', c: 'ソリオ', no: 9582, p: '090-0000-0009', a: '三田市い2-2', e: '2026-11-04', f: '202611' },
      { n: '壬野十郎', c: 'ワゴンR', no: 9556, p: '090-0000-0010', a: '神戸市う3-3', e: '2026-12-05', f: '202612' }
    ]),
    // 細かい方（1件の用紙はこちらを使う）
    'hub-v8-dev-cf-index': S([{ name: '202611', count: 2 }, { name: '202612', count: 2 }]),
    'hub-v8-dev-cf-202611-index': S({ name: '202611', total: 2, chunks: 1 }),
    'hub-v8-dev-cf-202611-chunk-0': S([
      { custId: '202611__1__庚野八郎__604', rowIdx: 1, expiry: '2026-11-03', name: '庚野八郎', no: 604, carType: 'ヴォクシー', phoneHome: '079-000-0008', phoneMobile: '090-0000-0008', address: '三田市あ1-1', dm1Date: '2026-08-01', dm1Book: '', dm2Date: '2026-08-20', dm2Book: '', entryDate: '', tokuten: '①', course: 2, store: 'honten', staff: '見取大介', note: '', status: 'confirm', bookingTime: '09:00', linkedInspDate: '' },
      { custId: '202611__2__辛野九郎__9582', rowIdx: 2, expiry: '2026-11-04', name: '辛野九郎', no: 9582, carType: 'ソリオ', phoneHome: '', phoneMobile: '090-0000-0009', address: '三田市い2-2', dm1Date: '', dm1Book: '', dm2Date: '', dm2Book: '', entryDate: '', tokuten: '-', course: null, store: '', staff: '', note: '乗換えの相談あり', status: 'none', bookingTime: '', linkedInspDate: '' }
    ]),
    'hub-v8-dev-cf-202612-index': S({ name: '202612', total: 2, chunks: 1 }),
    'hub-v8-dev-cf-202612-chunk-0': S([
      { custId: '202612__3__壬野十郎__9556', rowIdx: 3, expiry: '2026-12-05', name: '壬野十郎', no: 9556, carType: 'ワゴンR', phoneHome: '', phoneMobile: '090-0000-0010', address: '神戸市う3-3', dm1Date: '', dm1Book: '', dm2Date: '', dm2Book: '', entryDate: '', tokuten: '-', course: null, store: 'sanda', staff: '幸田', note: '', status: 'temp', bookingTime: '', linkedInspDate: '' },
      { custId: '202612__4__甲野一郎__1111', rowIdx: 4, expiry: '2026-12-20', name: '甲野一郎', no: 1111, carType: 'アルト', phoneHome: '', phoneMobile: '090-0000-0001', address: '三田市え4-4', dm1Date: '', dm1Book: '', dm2Date: '', dm2Book: '', entryDate: '', tokuten: '②', course: 2, store: 'honten', staff: '見取大介', note: '', status: 'confirm', bookingTime: '09:00', linkedInspDate: TD }
    ]),
    'hub-v8-dev-vehicles-v2': S([
      { id: 'v1', group: 'factory', name: 'ハスラー青', num: '神戸582は8178', plate4: '8178', purpose: 'loaner', purposeRaw: '代車', store: 'honten', maker: 'スズキ', expiry: '2027-02-17', expiryRaw: 'R09.02.17', tire: 'summer', nav: 'MDV-L405', firstReg: '2022-02', inspections: { m6: { dueAt: '2026-12-18' } } },
      { id: 'v2', group: 'rental', name: 'レンタ・パール', num: '神戸505わ1741', plate4: '1741', purpose: 'rental', purposeRaw: 'レンタカー', store: 'honten', maker: 'スズキ', expiry: '2026-11-30', expiryRaw: 'R08.11.30', tire: 'winter' },
      { id: 'v3', group: 'factory', name: '消した車', num: '神戸000あ0000', purpose: 'other', archived: true }
    ]),
    'hub-v8-dev-mholidays': S({ [+TD.slice(0, 4) + '-' + +TD.slice(5, 7)]: 9 })
  }
};
fake.項目数 = Object.keys(fake.data).length;

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-paper-'));
const SRCDIR = path.join(TMP, 'src'), OUTDIR = path.join(TMP, 'out');
fs.mkdirSync(SRCDIR); fs.mkdirSync(OUTDIR);
const srcFile = path.join(SRCDIR, 'hub-backup-dev-2026-01-01_000000.json');
fs.writeFileSync(srcFile, JSON.stringify(fake));

(async () => {
  head('道具を動かす');
  let out = '';
  try {
    out = cp.execFileSync(process.execPath, [path.join(__dirname, 'hub_paper.js'), '--dev', '--file', srcFile, '--out', OUTDIR, '--also', 'off', '--dests', 'off', '--scan', 'off'], { encoding: 'utf8' });
    t('hub_paper.js が最後まで走る', true);
  } catch (e) { t('hub_paper.js が最後まで走る', false, String(e.stdout || e.message)); }
  const made = fs.readdirSync(OUTDIR).filter(f => f.endsWith('.html'));
  t('紙の控えが1個できる', made.length === 1, made);
  if (!made.length) { console.log(NL + '合計: ' + pass + ' 合格 / ' + fail + ' 不合格'); process.exit(1); }
  const file = path.join(OUTDIR, made[0]);
  const html = fs.readFileSync(file, 'utf8');

  head('外から何も読み込まないこと（回線が死んでいても開ける）');
  t('<link> で外を読まない', !/<link[^>]+href=["']?https?:/i.test(html));
  t('<script src> で外を読まない', !/<script[^>]+src=/i.test(html));
  t('<img> を使わない', !/<img/i.test(html));
  t('url( ) で外を読まない', !/url\(\s*["']?https?:/i.test(html));
  t('doctype と文字の決まりがある', /^<!doctype html>/i.test(html) && /charset=["']?utf-8/i.test(html));
  t('[hidden] が効くようにしてある', html.indexOf('[hidden]{display:none!important}') >= 0);
  t('印刷の紙が A4 で決まっている', /@page\{size:A4 portrait/.test(html) && /@page land\{size:A4 landscape/.test(html));

  const browser = await chromium.launch();
  const page = await browser.newPage();
  const outside = [];
  page.on('request', r => { if (!/^file:/.test(r.url())) outside.push(r.url()); });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e.message)));
  await page.goto('file:///' + file.replace(/\\/g, '/'));
  await page.waitForTimeout(400);

  head('開いたときの様子');
  t('画面の中で止まっていない（JSのエラーなし）', errs.length === 0, errs);
  t('外へ1回も取りに行かない', outside.length === 0, outside);
  t('見出しが出る', (await page.innerText('body')).indexOf('紙の控え') >= 0);
  t('6つのタブがある', (await page.$$eval('.tb', a => a.length)) === 6);

  head('① 予定表');
  let txt = await page.innerText('#t1');
  t('きょうの日付の紙が出ている', txt.indexOf('車検（入庫予定') >= 0 && txt.indexOf('整備（タイムスケジュール）') >= 0);
  t('車検の予約が名前で出る（様が付く）', txt.indexOf('甲野一郎 様') >= 0, txt.slice(0, 200));
  t('整備の予約が出る', txt.indexOf('丁野五郎 様') >= 0 && txt.indexOf('エンジンオイル交換') >= 0);
  // ★車検だけは【両店あわせて】（2026-11-04 ユーザー指示・C案）。オフライン予定表の控えと同じ決まり。
  //   insp は両店が1本・台数制限も両店共通なので、片方だけ出すと紙と画面で数が食い違う。
  t('★三田店の車検も本店の紙に出る（車検は両店あわせて）', txt.indexOf('乙野二郎 様') >= 0, txt.slice(0, 400));
  t('★あいだに「三田店 入庫」の見出しが出る', txt.indexOf('三田店　入庫') >= 0);
  t('★自店が先・他店が後', txt.indexOf('甲野一郎') < txt.indexOf('三田店　入庫')
    && txt.indexOf('三田店　入庫') < txt.indexOf('乙野二郎'));
  t('★上の台数は合算＋内訳', /車検 3台（本店2・三田店1）/.test(txt), (txt.match(/車検 [^\n]{0,40}/) || [])[0]);
  t('★整備は混ぜない（三田店の整備は出ない）', txt.indexOf('戊野六郎') < 0);
  t('代車の貸出が出る', txt.indexOf('ハスラー青') >= 0 && txt.indexOf('レンタ・パール') >= 0);
  t('空いている代車が出る', txt.indexOf('空いている代車') >= 0 && txt.indexOf('アルト白') >= 0);
  // ★★代車・レンタカーの【月】が合っているか（2026-12-02 ユーザー報告「オフラインで見たら全然違ってた」）。
  //   貸出の月は 0 はじまり（12月＝11）。紙が +1 を忘れていて、まるごと1か月前にずれていた。
  const HD = await page.evaluate(() => JSON.parse(JSON.stringify(window.HUBDATA.days)));
  const mdOf = s => (+s.slice(5, 7)) + '/' + (+s.slice(8, 10)) + '（';
  const dToday = (HD.honten || []).find(d => d.dk === TD) || { loan: [] };
  const lnA = dToday.loan.find(r => /甲野一郎/.test(r.user)), lnR = dToday.loan.find(r => /己野七郎/.test(r.user));
  t('★★きょうの紙に、きょうからの貸出が【きょうの月日】で出る（1か月ずれない）', !!lnA && lnA.span.indexOf(mdOf(TD)) === 0 && lnA.span.indexOf('〜' + mdOf(D1)) > 0, { span: lnA && lnA.span, want: mdOf(TD) + '…〜' + mdOf(D1) });
  t('★レンタカーも同じ（きょうの月日）', !!lnR && lnR.span.indexOf(mdOf(TD)) === 0, lnR && lnR.span);
  const prevM = (() => { const x = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate()); return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); })();
  t('★1か月前の日の紙には、その貸出は出ない', !(HD.honten || []).some(d => d.dk === prevM && d.loan.some(r => /甲野一郎/.test(r.user))));
  const dDec = (HD.sanda || []).find(d => d.dk === YB + '-12-30'), dJan = (HD.sanda || []).find(d => d.dk === (YB + 1) + '-01-03');
  const nyOf = d => d ? d.loan.find(r => /年越十一郎/.test(r.user)) : null;
  t('★★年をまたぐ貸出（12/30〜1/3）が、12/30 の紙にも 1/3 の紙にも出る（1月が消えない）', !!nyOf(dDec) && !!nyOf(dJan), { dec: dDec && dDec.loan, jan: dJan && dJan.loan });
  t('★期間は「12/30（…）〜1/3（…）」と出る', !!nyOf(dJan) && /^12\/30（.）〜1\/3（.）$/.test(nyOf(dJan).span), nyOf(dJan) && nyOf(dJan).span);
  t('★貸している間は「空いている代車」に出ない', !!dJan && dJan.free.join(' ').indexOf('スペーシア黄') < 0, dJan && dJan.free);
  t('備考と休日が出る', txt.indexOf('きょうの申し送り') >= 0 && txt.indexOf('岡上秀一') >= 0);
  t('30日前の予約は入れない', (await page.$$eval('#days .day', a => a.map(x => x.getAttribute('data-dk')))).indexOf(OLD) < 0);
  t('遠い先の予約も選べる', (await page.$$eval('#days .day', a => a.map(x => x.getAttribute('data-dk')))).indexOf(FAR) >= 0);
  await page.selectOption('#dsel', FAR); await page.waitForTimeout(150);
  t('遠い先の日に切り替わる', (await page.innerText('#t1')).indexOf('丙野三郎 様') >= 0);
  await page.selectOption('#dsel', TD); await page.waitForTimeout(150);
  await page.click('#p2'); await page.waitForTimeout(150);
  t('「この日＋次の日」で紙が2枚になる', (await page.$$eval('#sheets .sheet', a => a.length)) === 2);
  await page.selectOption('#dstore', 'sanda'); await page.waitForTimeout(200);
  txt = await page.innerText('#t1');
  t('三田店に切り替えると三田店の予約が出る', txt.indexOf('乙野二郎 様') >= 0 || txt.indexOf('三田店') >= 0);
  await page.selectOption('#dsel', D1); await page.waitForTimeout(150);
  t('三田店の整備も出る', (await page.innerText('#t1')).indexOf('戊野六郎 様') >= 0);
  t('水曜が休業日として出る', (await page.$$eval('#days .day.closed', a => a.length)) > 0);

  head('② 代車管理表');
  await page.click('.tb[data-t="t2"]'); await page.waitForTimeout(250);
  t('代車管理表のタブが開く', !(await page.$eval('#t2', e => e.hidden)));
  t('月間の表が出る', (await page.$$eval('#t2 table.grid', a => a.length)) === 1);
  t('車が行になっている', (await page.$$eval('#t2 table.grid tbody tr', a => a.length)) === 2);
  t('貸出のマスが日数ぶんつながる', (await page.$$eval('#t2 td.on', a => a.map(x => x.getAttribute('colspan')))).some(x => +x >= 1));
  t('貸出先の名前がマスに出る', (await page.innerText('#t2')).indexOf('甲野一郎') >= 0);
  t('その月の貸出一覧も出る', (await page.innerText('#t2')).indexOf('貸出の一覧') >= 0 && (await page.innerText('#t2')).indexOf('もとの予約') >= 0);
  t('横置きで刷る印が付いている', (await page.$$eval('#t2 .sheet.land', a => a.length)) === 1);
  await page.selectOption('#lstore', 'rental'); await page.waitForTimeout(200);
  t('レンタカーに切り替わる', (await page.innerText('#t2')).indexOf('己野七郎') >= 0);

  head('③ お客様');
  await page.click('.tb[data-t="t3"]'); await page.waitForTimeout(250);
  txt = await page.innerText('#t3');
  t('お客様の一覧が出る', txt.indexOf('庚野八郎') >= 0 && txt.indexOf('壬野十郎') >= 0);
  t('細かい方から読めている（予約の状態・店が出る）', txt.indexOf('本予約') >= 0 && txt.indexOf('三田店') >= 0, txt.slice(0,200));
  t('件数が出る', txt.indexOf('全4件') >= 0, txt.slice(0, 120));
  t('車検満了の早い順に並ぶ', (await page.$$eval('#cout tbody tr td:first-child', a => a.map(x => x.innerText)))[0] === '2026-11-03');
  await page.selectOption('#cfile', '202612'); await page.waitForTimeout(200);
  txt = await page.innerText('#t3');
  t('満了の月でしぼれる', txt.indexOf('壬野十郎') >= 0 && txt.indexOf('甲野一郎') >= 0 && txt.indexOf('庚野八郎') < 0);
  await page.selectOption('#cfile', ''); await page.fill('#cq', '9582'); await page.waitForTimeout(200);
  txt = await page.innerText('#t3');
  t('ナンバーでさがせる', txt.indexOf('辛野九郎') >= 0 && txt.indexOf('庚野八郎') < 0);
  await page.fill('#cq', '三田市'); await page.waitForTimeout(200);
  t('住所でもさがせる', (await page.$$eval('#cout tbody tr', a => a.length)) === 3);
  await page.fill('#cq', '');

  head('③-2 お客様 1件だけの用紙（何千件の中から呼び出して1枚刷る）');
  await page.fill('#cq', '9556'); await page.waitForTimeout(200);
  t('1件にしぼれる', (await page.$$eval('#cout tbody tr', a => a.length)) === 1);
  await page.click('#cout tbody tr.pick1'); await page.waitForTimeout(200);
  txt = await page.innerText('#cout');
  t('その1件の用紙になる', txt.indexOf('壬野十郎 様') >= 0 && (await page.$$eval('#cout table.kv', a => a.length)) === 1);
  t('電話・住所が出る', txt.indexOf('090-0000-0010') >= 0 && txt.indexOf('神戸市う3-3') >= 0);
  t('車検満了と車が出る', txt.indexOf('2026-12-05') >= 0 && txt.indexOf('ワゴンR') >= 0);
  t('窓口メモの枠が出る', txt.indexOf('窓口メモ') >= 0);
  t('印刷のボタンが「この1件」に変わる', (await page.innerText('#p4')).indexOf('この1件') >= 0);
  t('1件の用紙は紙1枚ぶん（.sheet が1つ）', (await page.$$eval('#cout .sheet', a => a.length)) === 1);
  await page.click('#cback'); await page.waitForTimeout(200);
  t('一覧にもどれる', (await page.$$eval('#cout table.kv', a => a.length)) === 0 && (await page.$eval('#cback', e => e.hidden)));
  await page.fill('#cq', '甲野'); await page.waitForTimeout(200);
  await page.click('#cout tbody tr.pick1'); await page.waitForTimeout(200);
  txt = await page.innerText('#cout');
  t('その方の予定も用紙に出る', txt.indexOf('この方の予定') >= 0 && txt.indexOf('車検（クイック）') >= 0, txt.slice(0, 300));
  t('担当や代車も予定に出る', txt.indexOf('ハスラー青') >= 0 && txt.indexOf('見取大介') >= 0);
  await page.click('#cback'); await page.fill('#cq', ''); await page.waitForTimeout(150);

  head('④ 車両台帳');
  await page.click('.tb[data-t="t4"]'); await page.waitForTimeout(250);
  txt = await page.innerText('#t4');
  t('車両が出る', txt.indexOf('ハスラー青') >= 0 && txt.indexOf('神戸582は8178') >= 0);
  t('消した車は出さない', txt.indexOf('消した車') < 0);
  t('車検満了が元の書き方で出る', txt.indexOf('R09.02.17') >= 0);
  t('次の点検が出る', txt.indexOf('2026-12-18') >= 0);
  t('車検満了の早い順に並ぶ', (await page.$$eval('#vout tbody tr td:first-child', a => a.map(x => x.innerText)))[0] === 'R08.11.30');
  await page.selectOption('#vg', 'レンタカー'); await page.waitForTimeout(200);
  t('レンタカーだけにしぼれる', (await page.$$eval('#vout tbody tr', a => a.length)) === 1);
  await page.selectOption('#vg', '');

  head('⑤ 休日表');
  await page.click('.tb[data-t="t5"]'); await page.waitForTimeout(250);
  txt = await page.innerText('#t5');
  t('休日表が出る', txt.indexOf('スタッフ休日表') >= 0);
  t('スタッフが行になっている', (await page.$$eval('#oout tbody tr', a => a.length)) === 3);
  t('公休が「休」で出る', (await page.$$eval('#oout td.o', a => a.length)) === 1);
  // 有給は TD と D1 の2日に入れてある。月末だと D1 が翌月＝表に出るのは1件だけ
  t('有給が「有」で出る', (await page.$$eval('#oout td.y', a => a.length)) === (D1.slice(0, 7) === TD.slice(0, 7) ? 2 : 1));
  t('その月の公休日数が出る', txt.indexOf('公休日数は 9日') >= 0, txt.slice(0, 160));

  head('⑥ 受付メモ用紙');
  await page.click('.tb[data-t="t6"]'); await page.waitForTimeout(250);
  txt = await page.innerText('#t6');
  t('手書き用の紙が出る', txt.indexOf('オフライン受付メモ') >= 0);
  t('書く行がある', (await page.$$eval('#t6 table.blank tbody tr', a => a.length)) === 16);
  t('シュレッダーの注意が出る', txt.indexOf('シュレッダー') >= 0);

  head('印刷のとき');
  await page.emulateMedia({ media: 'print' });
  await page.waitForTimeout(150);
  t('選ぶところは印刷に出ない', (await page.$$eval('.noprint', a => a.every(x => getComputedStyle(x).display === 'none'))));
  t('いま見ていないタブは印刷に出ない', (await page.$eval('#t1', e => e.hidden)) && !(await page.$eval('#t6', e => e.hidden)));
  await page.emulateMedia({ media: 'screen' });

  head('古い写しのとき');
  const old = JSON.parse(JSON.stringify(fake));
  old.作成日時 = now.getTime() - 5 * 86400000;
  const f2 = path.join(SRCDIR, 'hub-backup-dev-2026-01-02_000000.json');
  fs.writeFileSync(f2, JSON.stringify(old));
  cp.execFileSync(process.execPath, [path.join(__dirname, 'hub_paper.js'), '--dev', '--file', f2, '--out', OUTDIR, '--also', 'off', '--dests', 'off', '--scan', 'off'], { encoding: 'utf8' });
  const made2 = fs.readdirSync(OUTDIR).filter(f => f.endsWith('.html')).sort();
  const oldFile = path.join(OUTDIR, made2[0]);
  await page.goto('file:///' + oldFile.replace(/\\/g, '/'));
  await page.waitForTimeout(300);
  t('3日以上前の写しは赤く出る', (await page.innerText('#stamp')).indexOf('古いです') >= 0);

  await browser.close();

  head('写し先（共有PC・USB・ドライブ）');
  const M1 = path.join(TMP, 'mirror1'), M2 = path.join(TMP, 'mirror2'), M3 = path.join(TMP, 'mirror3');
  const MEMO = path.join(TMP, '写し先.txt');
  const WALL = path.join(TMP, 'かべ.txt'); fs.writeFileSync(WALL, 'x', 'utf8');
  const NOWHERE = path.join(WALL, 'Hub控え');   // ファイルの下＝作れない所（電源の切れた共有PC に見立てる）
  fs.writeFileSync(MEMO, '# 写し先メモ' + NL + M2 + NL + NL + '# ' + M3 + NL + NOWHERE + NL, 'utf8');
  const O3 = path.join(TMP, 'out3'); fs.mkdirSync(O3);
  let m = cp.execFileSync(process.execPath, [path.join(__dirname, 'hub_paper.js'), '--dev', '--file', srcFile,
    '--out', O3, '--also', M1, '--dests', MEMO, '--scan', 'off'], { encoding: 'utf8' });
  const nm = fs.readdirSync(O3).filter(f => f.endsWith('.html'))[0];
  t('指定した写し先に同じものが置かれる', fs.existsSync(path.join(M1, nm))
    && fs.readFileSync(path.join(M1, nm), 'utf8').length === fs.readFileSync(path.join(O3, nm), 'utf8').length);
  t('写し先メモの行にも置かれる', fs.existsSync(path.join(M2, nm)));
  t('# の行は読み飛ばす', !fs.existsSync(M3));
  t('見えない所は飛ばして最後まで走る', m.indexOf('写せませんでした') >= 0 && m.indexOf('紙の控えを作りました') >= 0);

  // ── 写しの成否を記録に残す（2026-12-23：共有PCへ約7週間 届いていないのに「紙:OK」のままだった）──
  const lineOf = o => String(o).split(/\r?\n/).filter(x => x.indexOf('紙の写し:') === 0)[0] || '';
  const STAT = path.join(O3, 'Hub控え-写し状況-テスト版.json');
  const statOf = () => { try { return JSON.parse(fs.readFileSync(STAT, 'utf8')); } catch (e) { return null; } };
  const destOf = (st, dir) => { const d = (st && st.dests) || {}; return Object.keys(d).map(k => d[k]).filter(r => r.dir === dir)[0] || null; };
  let ln = lineOf(m), st = statOf();
  t('届かない写し先があれば「紙の写し:NG」の1行が出る', ln.indexOf('紙の写し:NG') === 0 && ln.indexOf(NOWHERE) >= 0, ln);
  t('その行に「記録を始めてから1回も届いていない」「続けて1回」と出る', ln.indexOf('から1回も届いていません') >= 0 && ln.indexOf('続けて1回') >= 0, ln);
  t('写しの状況のファイルができる', !!st && st.line === ln);
  t('届いた所は ok・最後に届いた紙の名前が残る', !!destOf(st, M2) && destOf(st, M2).ok === true && destOf(st, M2).lastOkPaper === nm && destOf(st, M2).fails === 0);
  t('届かなかった所は ok でない・1回', !!destOf(st, NOWHERE) && destOf(st, NOWHERE).ok === false && destOf(st, NOWHERE).fails === 1 && !!destOf(st, NOWHERE).failFrom);
  t('写しの状況のファイルは、写し先へは写さない', fs.readdirSync(M1).concat(fs.readdirSync(M2)).every(f => f.endsWith('.html')));
  const first = destOf(st, NOWHERE).failFrom;
  m = cp.execFileSync(process.execPath, [path.join(__dirname, 'hub_paper.js'), '--dev', '--file', srcFile,
    '--out', O3, '--also', M1, '--dests', MEMO, '--scan', 'off'], { encoding: 'utf8' });
  ln = lineOf(m); st = statOf();
  t('もう一度流すと「続けて2回」・届かなくなった時刻は最初のまま', ln.indexOf('続けて2回') >= 0 && destOf(st, NOWHERE).fails === 2 && destOf(st, NOWHERE).failFrom === first, ln);
  // 前は届いていた所が届かなくなる（フォルダをファイルに置き換える＝中へ書けない）
  fs.rmSync(M2, { recursive: true, force: true }); fs.writeFileSync(M2, 'x', 'utf8');
  m = cp.execFileSync(process.execPath, [path.join(__dirname, 'hub_paper.js'), '--dev', '--file', srcFile,
    '--out', O3, '--also', M1, '--dests', MEMO, '--scan', 'off'], { encoding: 'utf8' });
  ln = lineOf(m); st = statOf();
  t('前は届いていた所が落ちると「最後に届いたのは ◯/◯」と出る', ln.indexOf(M2 + ' に届いていません') >= 0 && /最後に届いたのは \d+\/\d+/.test(ln) && destOf(st, M2).fails === 1 && destOf(st, M2).lastOkPaper === nm, ln);
  // 届くようになれば OK に戻る
  fs.rmSync(M2, { force: true }); fs.rmSync(WALL, { force: true }); fs.mkdirSync(WALL);
  m = cp.execFileSync(process.execPath, [path.join(__dirname, 'hub_paper.js'), '--dev', '--file', srcFile,
    '--out', O3, '--also', M1, '--dests', MEMO, '--scan', 'off'], { encoding: 'utf8' });
  ln = lineOf(m); st = statOf();
  t('全部届けば「紙の写し:OK」に戻り、回数も 0 に戻る', ln.indexOf('紙の写し:OK') === 0 && destOf(st, NOWHERE).ok === true && destOf(st, NOWHERE).fails === 0 && destOf(st, NOWHERE).failFrom === '' && fs.existsSync(path.join(NOWHERE, nm)), ln);
  // メモから外した所は NG にしない
  fs.writeFileSync(MEMO, '# 写し先メモ' + NL + M2 + NL, 'utf8');
  m = cp.execFileSync(process.execPath, [path.join(__dirname, 'hub_paper.js'), '--dev', '--file', srcFile,
    '--out', O3, '--also', M1, '--dests', MEMO, '--scan', 'off'], { encoding: 'utf8' });
  t('メモから外した所は NG にしない', lineOf(m).indexOf('紙の写し:OK') === 0, lineOf(m));
  // 名前で届かない共有PCを番号で探す作り（2026-12-23）：名前が合う機械にしか写さない
  const ppSrc = fs.readFileSync(path.join(__dirname, 'hub_paper.js'), 'utf8');
  t('番号で探す時は、機械の名乗る名前がメモの PC名と同じ時だけ写す', ppSrc.indexOf('if (sameHost(nm, host)) return {') >= 0 && ppSrc.indexOf("sameHost(nbName(prevVia), host)") >= 0);
  t('探すのは、名前で届かなかった時だけ', ppSrc.indexOf('if (!reach) { const f = findShare(m.dir, prev.via);') >= 0);
  fs.writeFileSync(MEMO, '# 写し先メモ' + NL + '\\\\NO-SUCH-PC-ZZ9\\HUB控え' + NL, 'utf8');
  m = cp.execFileSync(process.execPath, [path.join(__dirname, 'hub_paper.js'), '--dev', '--file', srcFile,
    '--out', O3, '--also', M1, '--dests', MEMO, '--scan', 'off'], { encoding: 'utf8', env: Object.assign({}, process.env, { HUB_PAPER_NOFIND: '1' }) });
  t('見つからない共有PCは NG のまま最後まで走る', lineOf(m).indexOf('紙の写し:NG') === 0 && lineOf(m).indexOf('NO-SUCH-PC-ZZ9') >= 0 && m.indexOf('紙の控えを作りました') >= 0, lineOf(m));
  // --help は何も作らない
  const O5 = path.join(TMP, 'out5'); fs.mkdirSync(O5);
  m = cp.execFileSync(process.execPath, [path.join(__dirname, 'hub_paper.js'), '--help', '--dev', '--file', srcFile, '--out', O5, '--also', 'off', '--dests', 'off', '--scan', 'off'], { encoding: 'utf8' });
  t('--help は説明を出すだけで、紙を作らない', m.indexOf('使い方') >= 0 && fs.readdirSync(O5).length === 0);
  // 控えの道具（fb_backup.js）が、その1行を記録に写す
  const fbSrc = fs.readFileSync(path.join(__dirname, 'fb_backup.js'), 'utf8');
  t('fb_backup.js が「紙の写し:」の行を記録（hub-backup.log）に写す', fbSrc.indexOf("x.indexOf('紙の写し:') === 0") >= 0 && fbSrc.indexOf("note.paperCopy ? ('\\t' + note.paperCopy)") >= 0);
  // 写し先でも古いものを片づける（--keep 1）
  fs.writeFileSync(path.join(M1, 'Hub控え-テスト版-2020-01-01.html'), 'ふるいの', 'utf8');
  cp.execFileSync(process.execPath, [path.join(__dirname, 'hub_paper.js'), '--dev', '--file', srcFile,
    '--out', O3, '--also', M1, '--dests', 'off', '--scan', 'off', '--keep', '1'], { encoding: 'utf8' });
  t('写し先でも古いものを片づける', !fs.existsSync(path.join(M1, 'Hub控え-テスト版-2020-01-01.html')));
  // 全部止めれば PC の控えだけ
  const O4 = path.join(TMP, 'out4'); fs.mkdirSync(O4);
  m = cp.execFileSync(process.execPath, [path.join(__dirname, 'hub_paper.js'), '--dev', '--file', srcFile,
    '--out', O4, '--also', 'off', '--dests', 'off', '--scan', 'off'], { encoding: 'utf8' });
  t('写し先を全部止められる', m.indexOf('写し先が1つも見えない') >= 0 && fs.readdirSync(O4).filter(f => f.endsWith('.html')).length === 1
    && m.indexOf('紙の写し:OK（写し先なし）') >= 0);

  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  console.log(NL + '合計: ' + pass + ' 合格 / ' + fail + ' 不合格');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

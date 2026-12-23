// hub_paper.js ── 毎朝の控え（JSON）から「紙の控え」（1枚のHTML）を作る
//
//   使い方：
//     node hub_paper.js                 … いちばん新しい本番の控えから作る
//     node hub_paper.js --dev           … テスト版の控えから作る
//     node hub_paper.js --file <JSON>   … 使う控えを指定する
//     node hub_paper.js --out <場所>    … 出す場所を変える（既定は下の OUT_DIR）
//     node hub_paper.js --also off      … Google ドライブへの写しをしない
//     node hub_paper.js --dests off     … 写し先メモ（Hub控え-写し先.txt）を読まない
//     node hub_paper.js --scan off      … USB や共有PC（Hub控え フォルダ）をさがさない
//
//   出すもの：Hub控え-YYYY-MM-DD.html（1個だけ・外から何も読み込まない）
//     ・ネットが無くてもダブルクリックで開ける（Node も要らない。開くのはブラウザだけ）
//     ・中は 予定表／代車管理表／顧客／車両／休日 の5つ。どこからでも見て印刷できる
//
//   ★ここで作る HTML にはお客様の氏名・電話が入る。リポジトリにも OneDrive にも置かないこと。
//   ★Firestore には一切つながらない（毎朝の JSON を読むだけ）。鍵も要らない。

const fs = require('fs');
const path = require('path');

// ★--help／-h は説明を出して、何もせずに終わる（付けて流すと ふつうに動いて紙を作り直していた・2026-12-23）
if (process.argv.indexOf('--help') >= 0 || process.argv.indexOf('-h') >= 0) {
  console.log(fs.readFileSync(__filename, 'utf8').split(/\r?\n/).filter(l => l.indexOf('//') === 0).slice(0, 18).map(l => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(0);
}

const arg = (name, def) => { const i = process.argv.indexOf(name); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : def; };
const DEV = process.argv.indexOf('--dev') >= 0;
const SRC_DIR = arg('--src', 'C:/Users/A/Documents/Hub重要書類/hub-backup');
const OUT_DIR = arg('--out', 'C:/Users/A/Documents/Hub重要書類/Hub控え');
const KEEP = Math.max(1, Number(arg('--keep', '7')) || 7);

// ── 写し先（PCの控えのほかに、同じ紙を置く所）──────────────
//   ① Google ドライブ（既定・`--also off` で止める）
//   ② 写し先メモ `Hub控え-写し先.txt` に1行ずつ書いた所（共有PC の `\\PC名\Hub控え` など・`--dests off` で止める）
//   ③ `Hub控え` というフォルダが置いてあるドライブ（USB・割り当てたドライブ。`--scan off` で止める）
//   ★見えない所は飛ばすだけ（共有PC の電源が切れていても、PCの控えは必ず取れる）
const DRIVE_DIR = 'G:/マイドライブ/Hub控え';
const DEST_MEMO = arg('--dests', 'C:/Users/A/Documents/Hub重要書類/Hub控え-写し先.txt');
const MIRRORS = (() => {
  const also = arg('--also', DRIVE_DIR), seen = {}, list = [];
  const add = (d, why) => {
    const p = String(d || '').trim().replace(/[\\/]+$/, '');
    if (!p) return;
    const k = p.toLowerCase().replace(/\//g, '\\');
    if (seen[k]) return;
    seen[k] = 1; list.push({ dir: p, why: why });
  };
  if (also !== 'off') {
    // ドライブ（や指定された所）は、親が見えている時だけ足す
    let ok = false; try { ok = fs.existsSync(path.dirname(also)); } catch (e) {}
    if (ok) add(also, 'ドライブ');
  }
  if (DEST_MEMO !== 'off') {
    try {
      fs.readFileSync(DEST_MEMO, 'utf8').split(/\r?\n/).forEach(line => {
        const s = line.replace(/^\uFEFF/, '').trim();
        if (s && s[0] !== '#') add(s, '写し先メモ');
      });
    } catch (e) {}
  }
  if (arg('--scan', '') !== 'off') {
    'DEFHIJKLMNOPQRSTUVWXYZ'.split('').forEach(L => {   // G は ① と重なるので見ない
      const d = L + ':/Hub控え';
      let ok = false; try { ok = fs.existsSync(d); } catch (e) {}
      if (ok) add(d, L + ' ドライブ');
    });
  }
  return list;
})();

// ── 使う控えを決める（指定が無ければ、いちばん新しいもの）──
const pickSrc = () => {
  const f = arg('--file', '');
  if (f) return f;
  const head = 'hub-backup-' + (DEV ? 'dev' : 'prod') + '-';
  const list = fs.readdirSync(SRC_DIR).filter(x => x.indexOf(head) === 0 && x.endsWith('.json')).sort();
  if (!list.length) { console.error('✖ ' + SRC_DIR + ' に ' + head + '*.json が見つかりません'); process.exit(1); }
  return path.join(SRC_DIR, list[list.length - 1]);
};

const SRC = pickSrc();
const book = JSON.parse(fs.readFileSync(SRC, 'utf8'));
const RAW = book.data || {};
const PREFIX = book.接頭辞 || (DEV ? 'hub-v8-dev-' : 'hub-v8-');
const ENVNAME = book.環境 || (DEV ? 'テスト版' : '本番');

const P = (key) => {
  const v = RAW[PREFIX + key];
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v); } catch (e) { return v; }
};

// ── 日付の道具 ───────────────────────────────────────────
//   ★Hub の中では日付キーが2通りある（insp は 2026-11-15 と 2026-12-7 が混在、
//     sched/dayoff/memo は 2026-10-2 のような0なし）。どちらでも拾えるようにする。
const pad = n => String(n).padStart(2, '0');
const toYmd = (dk) => { const a = String(dk).split('-'); return { y: +a[0], m: +a[1], d: +a[2] }; };
const norm = (dk) => { const t = toYmd(dk); return t.y + '-' + pad(t.m) + '-' + pad(t.d); };
const loose = (dk) => { const t = toYmd(dk); return t.y + '-' + t.m + '-' + t.d; };
const okDk = (dk) => /^\d{4}-\d{1,2}-\d{1,2}$/.test(String(dk));
const pick2 = (obj, dk) => { if (!obj) return undefined; const a = obj[norm(dk)]; return a !== undefined ? a : obj[loose(dk)]; };
const DOW = ['日', '月', '火', '水', '木', '金', '土'];
const dowOf = (dk) => { const t = toYmd(dk); return new Date(t.y, t.m - 1, t.d).getDay(); };
const label = (dk) => { const t = toYmd(dk); return t.y + '年' + t.m + '月' + t.d + '日（' + DOW[dowOf(dk)] + '）'; };
const short = (dk) => { const t = toYmd(dk); return t.m + '/' + t.d + '（' + DOW[dowOf(dk)] + '）'; };
const addDays = (dk, n) => { const t = toYmd(dk); const d = new Date(t.y, t.m - 1, t.d + n); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const madeAt = new Date(book.作成日時 || Date.now());
const madeDk = madeAt.getFullYear() + '-' + pad(madeAt.getMonth() + 1) + '-' + pad(madeAt.getDate());
const stamp = book.作成日時_表示 || madeAt.toLocaleString('ja-JP');

const COURSES = { 1: 'マッハ', 2: 'クイック', 3: 'レギュラー' };
// ★紙に出す部品注文の印（2026-11-05 ユーザー指示）。マッハ車検の行だけ。
//   注文済み＝「(部)✓」／未注文＝「(部)」／ほかのコースは空。
//   ★同じものが index_dev.html（partsTextMark）にもある。片方だけ変えないこと。
const partsTextMark = function (r) { return (Number(r && r.course) === 1) ? ((r && r.parts) ? '(部)✓' : '(部)') : ''; };
// ★★主作業は PC の「🔧 主作業の設定」から足せる（v3.114.0）。名前と月数は控えの workItems から引く。
//   控えに無い時（古い控え・昔の id）だけ下の古い表を使う。★昔の id をこの表から消さないこと。
const WORKS_OLD_P = { Q: 'クイック整備・修理', 'メンパ': 'メンパ', '有点': '有料点検', '無点': '無料点検', '⑫': '12ヶ月点検', M12: 'メンパ12ヶ月', M6: 'メンパ6ヶ月', M1: 'メンパ1ヶ月', N1: '新車1ヶ月', N6: '新車6ヶ月', B: '鈑金塗装', R: 'リコール', 商: '商談', 保: '保険', 試: '試乗', 納: '納車', 他: 'その他' };
const WORK_SUB_OLD_P = { 'メンパ': ['1', '6', '12'], '有点': ['12'], '無点': ['1', '6'] };
const WORK_ITEMS_P = (function () { const a = P('workItems'); return Array.isArray(a) ? a : []; })();
const workDefP = (id) => WORK_ITEMS_P.find(w => w && String(w.id) === id) || null;
// ★点検は「何ヶ月か」まで出す（2026-11-04）。画面のバッジは M1／M6／M12・有12・無1／無6、紙は言葉で出す。
//   ★設定から月数を外しても、すでに入っている予定の月数は消さない（画面の workMonOf と同じ決まり）。
const workNameP = (r) => { const id = String((r && r.work) || ''); if (!id) return '';
  const w = workDefP(id);
  const nm = (w && w.name) || WORKS_OLD_P[id] || id;
  const sub = (w && Array.isArray(w.mon) && w.mon.length) ? w.mon : WORK_SUB_OLD_P[id];
  const m = String((r && r.wkmon) || '');
  return (sub && m) ? (nm + '（' + m + 'ヶ月）') : nm; };
const STORES = [{ id: 'honten', name: '本店' }, { id: 'sanda', name: '三田店' }];
// ★フルナンバー（2026-11-04）。地名＋分類番号＋かな＋4桁。無ければ4桁のまま（Hub の画面と同じ決まり）。
const plateFullP = (r) => { const n = String((r && r.no) == null ? '' : r.no);
  const h = String((r && r.noChi) || '') + String((r && r.noBun) || '') + String((r && r.noKana) || ''); return h ? h + n : n; };
const sama = (n) => { const s = String(n == null ? '' : n).trim(); return (!s || /様|さん|御中|店$|社$|会社/.test(s)) ? s : s + ' 様'; };

// ── ① 予定表（日ごと）─────────────────────────────────
const insp = P('insp') || {};
const inspArch = P('insp-arch') || {};
const sched = {}, lres = {}, cars = {}, dayoff = {}, pleave = {}, training = {}, memo = {}, closed = {}, staff = {};
STORES.forEach(s => {
  sched[s.id] = P(s.id + '-sched') || {};
  lres[s.id] = P(s.id + '-lres') || {};
  cars[s.id] = P(s.id + '-cars') || [];
  dayoff[s.id] = P(s.id + '-dayoff') || {};
  pleave[s.id] = P(s.id + '-pleave') || {};
  // ★研修（2026-11-04）＝出勤しているけれど研修で不在。**休みではない**ので休・有に数えない。
  training[s.id] = P(s.id + '-training') || {};
  memo[s.id] = P(s.id + '-memo') || {};
  staff[s.id] = (P(s.id + '-staff-v2') || P(s.id + '-staff') || []).filter(x => x && x.name).map(x => x.name);
  closed[s.id] = { dates: (P(s.id + '-cdate') || []).map(norm), dow: (P(s.id + '-cdow-v2') || P(s.id + '-cdow') || []).map(Number) };
});
const rentalCars = P('rentalcars') || [];
const rres = P('rres') || {};

const isClosed = (sid, dk) => closed[sid].dates.indexOf(norm(dk)) >= 0 || closed[sid].dow.indexOf(dowOf(dk)) >= 0;

// 代車・レンタカーの貸出（期間 → 日ごとに展開できる形にそろえる）
const loanRows = (sid) => {
  const out = [];
  const byId = {};
  (sid === 'rental' ? rentalCars : cars[sid]).forEach(c => { byId[String(c.id)] = c; });
  const src = sid === 'rental' ? rres : lres[sid];
  Object.keys(src || {}).forEach(carId => {
    const book = src[carId] || {};
    Object.keys(book).forEach(k => {
      const r = book[k];
      if (!r || !r.fy) return;
      const c = byId[String(carId)] || byId[String(r.carId)] || {};
      // ★★貸出の月（fm・tm）は【0はじまり】（1月＝0・12月＝11）。Hub の画面と同じ決まり。紙に出す時は +1 する。
      //   2026-12-02 まで +1 を忘れていて、紙の代車・レンタカーが【まるごと1か月前】にずれていた
      //   （12月の貸出が11月の用紙に出る／12月の用紙には年をまたぐ貸出だけが、おかしな期間で出る／1月は 0 なので消える）。
      //   ユーザー報告「オフラインで見たら、昨日の予定を見ても全然違ってた」で調べて分かった。作った日（2026-10-31）からずっと。
      //   検査の種データも月を1はじまりで入れていたので、検査は通っていた＝気づけなかった。
      //   ★0 は「入っていない」ではない（1月）。`r.tm || r.fm` のように || で受けないこと。
      const has = v => v !== undefined && v !== null && v !== '';
      const f = r.fy + '-' + pad(Number(r.fm) + 1) + '-' + pad(r.fd);
      const t = (has(r.ty) ? r.ty : r.fy) + '-' + pad(Number(has(r.tm) ? r.tm : r.fm) + 1) + '-' + pad(has(r.td) ? r.td : r.fd);
      out.push({
        carId: String(carId), car: r.carName || c.name || '（不明）', num: String(r.carNum || c.num || ''),
        user: r.user || '', f: f, t: (t < f ? f : t), kind: sid === 'rental' ? 'レンタカー' : '代車',
        key: r.bookingKey || ''
      });
    });
  });
  return out.sort((a, b) => cmp(a.f, b.f) || cmp(a.car, b.car));
};
const LOANS = { honten: loanRows('honten'), sanda: loanRows('sanda'), rental: loanRows('rental') };

// どの日を入れるか：控えを作った日の7日前から。予定のある日はすべて。先の30日はカラでも入れる
const dayKeys = (sid) => {
  const from = addDays(madeDk, -7);
  const set = {};
  const add = dk => { if (okDk(dk) && norm(dk) >= from) set[norm(dk)] = 1; };
  // ★車検は【両店あわせて】出すので、他店にしか予約が無い日も1枚つくる（2026-11-04 ユーザー指示）
  Object.keys(insp).forEach(dk => { if ((insp[dk] || []).some(r => r && r.name && r.bookingStatus !== 'cancelled')) add(dk); });
  Object.keys(sched[sid]).forEach(add);
  Object.keys(memo[sid]).forEach(dk => { if ((pick2(memo[sid], dk) || []).length) add(dk); });
  Object.keys(dayoff[sid]).forEach(dk => { if ((pick2(dayoff[sid], dk) || []).length) add(dk); });
  Object.keys(training[sid]).forEach(dk => { if ((pick2(training[sid], dk) || []).length) add(dk); });
  LOANS[sid].concat(LOANS.rental).forEach(r => { if (r.t >= from) { add(r.f); add(r.t); } });
  for (let i = -7; i <= 30; i++) add(addDays(madeDk, i));
  return Object.keys(set).sort();
};

const dayOf = (sid, dk) => {
  // ★車検は【両店あわせて】（2026-11-04 ユーザー指示・C案）。この店が上 → 一行空け＋見出し → もう一方の店。
  //   オフライン予定表の控え（index_dev.html の offlineCollect）と同じ決まり。片方だけ変えないこと。
  //   ★整備・代車・備考・休日は今までどおり「その店のぶんだけ」。
  const inspRow = (r, other) => ({
    time: r.time || r.bookingTime || '', name: sama(r.name), carType: r.carType || '', no: plateFullP(r),
    // ★コースの字のうしろに部品注文の印（マッハの行だけ）。列は増やさない
    course: [COURSES[r.course] || '', partsTextMark(r)].filter(Boolean).join('　'),
    phone: r.phone || '', loaner: r.loaner || r.rentalLabel || '',
    staff: r.staff || '', other: !!other,
    note: [r.note, r.entryDate ? '前日入庫 ' + r.entryDate : '', r.deliveryDate ? '納車 ' + r.deliveryDate + ' ' + (r.deliveryTime || '') : ''].filter(Boolean).join(' / ')
  });
  const byTime = (a, b) => cmp(a.time || a.bookingTime || 'zz', b.time || b.bookingTime || 'zz');
  // ★帯（キャンセル／日にち変更の記録）は紙には出さない（2026-11-16）
  const iAll = (pick2(insp, dk) || []).filter(r => r && r.name && r.bookingStatus !== 'cancelled');
  const iMine = iAll.filter(r => (r.store || 'honten') === sid).sort(byTime).map(r => inspRow(r, false));
  const iOther = iAll.filter(r => (r.store || 'honten') !== sid).sort(byTime).map(r => inspRow(r, true));
  const il = iMine.concat(iOther);
  const sd = pick2(sched[sid], dk) || {};
  const sl = Object.keys(sd).sort().map(k => {
    const r = sd[k] || {};
    return {
      time: k.split('__')[0], name: sama(r.name), carType: r.carType || '', no: plateFullP(r),
      phone: r.phone || '', work: workNameP(r), content: r.content || '',
      loaner: r.loaner || r.rentalLabel || '', staff: r.staff || ''
    };
  });
  const lent = LOANS[sid].concat(LOANS.rental).filter(r => r.f <= norm(dk) && norm(dk) <= r.t)
    .map(r => ({ car: r.car, num: r.num, user: sama(r.user), span: short(r.f) + '〜' + short(r.t), kind: r.kind }));
  const used = {};
  LOANS[sid].filter(r => r.f <= norm(dk) && norm(dk) <= r.t).forEach(r => { used[r.carId] = 1; });
  const free = cars[sid].filter(c => !used[String(c.id)]).map(c => c.name + ' ' + c.num);
  const mm = (pick2(memo[sid], dk) || []).map(x => (typeof x === 'string' ? x : (x && x.content) || '')).filter(Boolean);
  const off = (pick2(dayoff[sid], dk) || []).slice();
  const paid = (pick2(pleave[sid], dk) || []).slice();
  // ★研修は休みの列に「（研修）」と添えて区別する（休みではない）。
  //   オフライン予定表の控え（offlineCollect）と同じ出し方。片方だけ変えないこと。
  const trn = (pick2(training[sid], dk) || []).filter(n => off.indexOf(n) < 0 && paid.indexOf(n) < 0);
  return {
    dk: norm(dk), label: label(dk), short: short(dk), closed: isClosed(sid, dk),
    insp: il, nMine: iMine.length, nOther: iOther.length, sched: sl, loan: lent, free: free, memo: mm,
    off: off.map(n => (paid.indexOf(n) >= 0 ? n + '（有給）' : n)).concat(paid.filter(n => off.indexOf(n) < 0).map(n => n + '（有給）'))
      .concat(trn.map(n => n + '（研修）'))
  };
};

const DAYS = {};
STORES.forEach(s => { DAYS[s.id] = dayKeys(s.id).map(dk => dayOf(s.id, dk)); });

// ── ② 顧客（満了月ごと）───────────────────────────────
//   ★細かい方（cf-<満了月>-chunk-N）を先に読む。1件を呼び出して紙にする時、
//     検索用の索引（cf-search-*）だけでは氏名・車・電話しか無くて足りないため。
const CUSTF = (P('cf-index') || []).map(x => ({ name: x.name, count: x.count })).sort((a, b) => cmp(a.name, b.name));
const STATUS = { none: '未予約', temp: '仮予約', confirm: '本予約', cancel: 'キャンセル', new_car: '初回車検' };
let CUST = [];
CUSTF.forEach(f => {
  const idx = P('cf-' + f.name + '-index');
  const n = Number(idx && idx.chunks) || 0;
  for (let i = 0; i < n; i++) {
    const a = P('cf-' + f.name + '-chunk-' + i);
    if (!Array.isArray(a)) continue;
    a.forEach(r => CUST.push({
      i: r.custId || '', n: r.name || '', c: r.carType || '', no: String(r.no == null ? '' : r.no),
      e: r.expiry || '', f: f.name,
      p: r.phoneMobile || r.phoneHome || '', ph: r.phoneHome || '', pm: r.phoneMobile || '',
      a: r.address || '',
      st: r.store === 'sanda' ? '三田店' : r.store === 'honten' ? '本店' : '',
      sf: r.staff || '', co: COURSES[r.course] || '', tk: (r.tokuten && r.tokuten !== '-') ? r.tokuten : '',
      sta: STATUS[r.status] || '', d1: r.dm1Date || '', d1b: r.dm1Book || '', d2: r.dm2Date || '', d2b: r.dm2Book || '',
      en: r.entryDate || '', bt: r.bookingTime || '', li: r.linkedInspDate || '', nt: r.note || ''
    }));
  }
});
// 細かい方が無い控えのときは、検索用の索引で間に合わせる（中身は少ない）
if (!CUST.length) {
  const si = P('cf-search-index') || { chunks: 0 };
  for (let i = 0; i < Number(si.chunks || 0); i++) {
    const a = P('cf-search-chunk-' + i);
    if (Array.isArray(a)) a.forEach(c => CUST.push({
      i: c.i || '', n: c.n || '', c: c.c || '', no: String(c.no == null ? '' : c.no), e: c.e || '', f: c.f || '',
      p: c.p || '', ph: '', pm: c.p || '', a: c.a || '', st: '', sf: '', co: '', tk: '', sta: '',
      d1: '', d1b: '', d2: '', d2b: '', en: '', bt: '', li: '', nt: ''
    }));
  }
}
CUST.sort((a, b) => cmp(a.e, b.e) || cmp(a.n, b.n));

// ── ③ 車両台帳 ───────────────────────────────────────
const PURPOSE = { loaner: '代車', rental: 'レンタカー', exhibit: '展示車', company: '社用車', other: 'その他' };
const VEH = (P('vehicles-v2') || []).filter(v => v && !v.archived).map(v => {
  const ins = v.inspections || {};
  const next = Object.keys(ins).map(k => ins[k]).filter(x => x && x.dueAt && !x.doneAt)
    .sort((a, b) => cmp(a.dueAt, b.dueAt))[0];
  return {
    group: v.group === 'rental' ? 'レンタカー' : '工場', purpose: PURPOSE[v.purpose] || v.purposeRaw || '',
    store: v.store === 'sanda' ? '三田店' : v.store === 'honten' ? '本店' : '',
    name: v.name || '', num: v.num || '', plate4: v.plate4 || '', maker: v.maker || '',
    expiry: v.expiryRaw || v.expiry || '', expiryKey: v.expiry || '', tire: v.tire === 'summer' ? '夏' : v.tire === 'winter' ? '冬' : '',
    nav: v.nav || '', supplier: v.supplier || '', user: v.user || '', firstReg: v.firstReg || '',
    next: next ? (next.name || '') + ' ' + (next.dueAt || '') : '', note: v.note || ''
  };
}).sort((a, b) => cmp(a.expiryKey || 'zzzz', b.expiryKey || 'zzzz'));

// ── ④ 代車管理表（月ごとのグリッド）用に、月の一覧を作る ───────
const months = (() => {
  const set = {};
  ['honten', 'sanda', 'rental'].forEach(k => LOANS[k].forEach(r => {
    const a = toYmd(r.f), b = toYmd(r.t);
    for (let y = a.y, m = a.m; y < b.y || (y === b.y && m <= b.m); m++) { if (m > 12) { m = 1; y++; } set[y + '-' + pad(m)] = 1; }
  }));
  set[madeDk.slice(0, 7)] = 1;
  return Object.keys(set).sort();
})();

const CARS = {
  honten: cars.honten.map(c => ({ id: String(c.id), name: c.name, num: String(c.num || '') })),
  sanda: cars.sanda.map(c => ({ id: String(c.id), name: c.name, num: String(c.num || '') })),
  rental: rentalCars.map(c => ({ id: String(c.id), name: c.name, num: String(c.num || '') }))
};

// ── ⑤ 休日表 ────────────────────────────────────────
const OFF = {};
STORES.forEach(s => {
  const o = {};
  Object.keys(dayoff[s.id]).forEach(dk => { if (okDk(dk)) { o[norm(dk)] = o[norm(dk)] || { off: [], paid: [], trn: [] }; o[norm(dk)].off = (dayoff[s.id][dk] || []).slice(); } });
  Object.keys(pleave[s.id]).forEach(dk => { if (okDk(dk)) { o[norm(dk)] = o[norm(dk)] || { off: [], paid: [], trn: [] }; o[norm(dk)].paid = (pleave[s.id][dk] || []).slice(); } });
  Object.keys(training[s.id]).forEach(dk => { if (okDk(dk)) { o[norm(dk)] = o[norm(dk)] || { off: [], paid: [], trn: [] }; o[norm(dk)].trn = (training[s.id][dk] || []).slice(); } });
  OFF[s.id] = o;
});
const offMonths = (() => {
  const set = {};
  STORES.forEach(s => Object.keys(OFF[s.id]).forEach(dk => { set[dk.slice(0, 7)] = 1; }));
  set[madeDk.slice(0, 7)] = 1;
  return Object.keys(set).sort();
})();

// ── 出すデータ（この1個だけが HTML に埋まる）──────────────
const DATA = {
  env: ENVNAME, stamp: stamp, madeDk: madeDk, src: path.basename(SRC),
  stores: STORES, days: DAYS, cars: CARS, loans: LOANS, months: months,
  cust: CUST, custFiles: CUSTF, veh: VEH, off: OFF, offMonths: offMonths,
  staff: staff, mholidays: P('mholidays') || {}
};

// ══════════════════════════════════════════════════════
//  ここから下は、できる HTML の中身
// ══════════════════════════════════════════════════════
const CSS = [
  ":root{--ink:#1b2129;--ink2:#475569;--ink3:#94a3b8;--line:#cbd5e1;--blue:#1d4ed8;--bg:#f1f5f9}",
  "*{box-sizing:border-box;margin:0;padding:0}",
  "[hidden]{display:none!important}",
  "body{font-family:-apple-system,'Yu Gothic','Hiragino Sans',Meiryo,sans-serif;color:var(--ink);background:var(--bg);font-size:13px;line-height:1.6}",
  ".wrap{max-width:1180px;margin:0 auto;padding:14px 16px 60px}",
  ".top{background:#fff;border:2px solid var(--blue);border-radius:12px;padding:12px 14px;margin-bottom:12px}",
  ".top h1{font-size:17px;font-weight:900}.top .sub{font-size:12px;color:var(--ink2);margin-top:4px}",
  ".stamp{display:inline-block;background:#eff6ff;color:var(--blue);border:1px solid #bfdbfe;border-radius:8px;padding:3px 9px;font-weight:800;font-size:12px;margin-top:7px}",
  ".stamp.old{background:#fef2f2;color:#b91c1c;border-color:#fecaca}",
  ".warn{margin-top:9px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:8px 10px;font-size:12px;color:#b45309}",
  ".tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}",
  ".tb{font:inherit;font-size:13px;font-weight:800;padding:8px 14px;border-radius:9px 9px 0 0;border:1.5px solid var(--line);border-bottom:none;background:#fff;color:var(--ink2);cursor:pointer}",
  ".tb.on{background:var(--blue);border-color:var(--blue);color:#fff}",
  ".pick{background:#fff;border:1px solid var(--line);border-radius:12px;padding:11px 13px;margin-bottom:12px}",
  ".pick .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.pick label{font-weight:800;font-size:12.5px}",
  "input[type=search],select{font:inherit;font-size:14px;padding:7px 9px;border:1.5px solid var(--line);border-radius:8px;background:#fff}",
  "input[type=search]{min-width:230px}",
  ".days{display:flex;flex-wrap:wrap;gap:5px;margin-top:10px;max-height:116px;overflow:auto}",
  ".day{border:1px solid var(--line);background:#fff;border-radius:7px;padding:4px 8px;font-size:12px;cursor:pointer;white-space:nowrap}",
  ".day.on{background:var(--blue);border-color:var(--blue);color:#fff;font-weight:800}",
  ".day .n{color:var(--ink3);margin-left:5px;font-size:11px}.day.on .n{color:#c7d8ff}",
  ".day.closed{background:#f8fafc;color:var(--ink3)}",
  ".btn{font:inherit;font-weight:800;font-size:13px;padding:8px 15px;border-radius:9px;border:none;cursor:pointer;background:var(--blue);color:#fff}",
  ".btn.ghost{background:#fff;color:var(--ink2);border:1.5px solid var(--line)}",
  ".sheet{background:#fff;border:1px solid var(--line);border-radius:12px;padding:16px 18px;margin-bottom:12px}",
  ".sheet h2{font-size:19px;font-weight:900;border-bottom:3px solid var(--ink);padding-bottom:6px;margin-bottom:4px}",
  ".sheet .meta{font-size:12px;color:var(--ink2);margin-bottom:12px}",
  "h3{font-size:13.5px;font-weight:900;margin:16px 0 6px;padding-left:8px;border-left:4px solid var(--blue)}",
  "h3.r{border-left-color:#dc2626}h3.g{border-left-color:#047857}h3.a{border-left-color:#b45309}",
  "table{width:100%;border-collapse:collapse}",
  "th,td{border:1px solid var(--line);padding:5px 6px;font-size:12px;vertical-align:top}",
  "th{background:#f1f5f9;font-weight:800;font-size:11.5px;white-space:nowrap}",
  "thead{display:table-header-group}tr{break-inside:avoid}",
  "td.c{text-align:center;white-space:nowrap}",
  // ★車検の表で「もう一方の店」を分ける（C案・2026-11-04 ユーザー決定）：一行空け ＋ 見出しの行 ＋ 薄い地色
  "tr.gap td{height:14px;border-left:1px solid #cbd5e1;border-right:1px solid #cbd5e1;border-top:none;border-bottom:none;background:#fff;padding:0}",
  "tr.hdr td{background:#f8fafc;font-weight:900;font-size:11.5px;color:#475569;text-align:center;letter-spacing:2px;padding:4px}",
  "tr.other td{background:#fafbfc}",
  ".tel{font-variant-numeric:tabular-nums;white-space:nowrap}",
  ".chk{display:inline-block;width:13px;height:13px;border:1.5px solid #64748b;border-radius:3px}",
  ".tag{display:inline-block;border-radius:5px;padding:1px 6px;font-size:11px;font-weight:800;background:#f1f5f9;color:#475569}",
  ".none{color:var(--ink3);font-size:12px;padding:6px 2px}",
  ".memo{background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:8px 10px;font-size:12px}",
  ".blank td{height:30px}.blank th{font-size:11px}",
  // お客様1件の用紙
  ".pick1{cursor:pointer}.pick1:hover td{background:#eff6ff}",
  ".kv th{width:118px;text-align:left;background:#f8fafc}",
  ".kv td{font-size:13.5px}",
  // 代車管理表（月間グリッド）
  ".grid{table-layout:fixed}",
  ".grid th,.grid td{padding:2px 1px;font-size:10.5px;text-align:center;overflow:hidden;white-space:nowrap}",
  ".grid th.car,.grid td.car{text-align:left;width:120px;font-size:11px;white-space:normal}",
  ".grid td.on{background:#dbeafe;font-weight:800;color:#1e3a8a}",
  ".grid th.sun,.grid td.sun{background:#fff1f2}.grid th.sat,.grid td.sat{background:#eff6ff}",
  ".grid td.on.sun,.grid td.on.sat{background:#dbeafe}",
  // 休日表
  ".offg td.o{background:#fee2e2;font-weight:800;color:#991b1b}",
  ".offg td.y{background:#fef3c7;font-weight:800;color:#92400e}",
  ".offg td.t{background:#f9f0ff;font-weight:800;color:#7e22ce}",   /* ★研修（休みではない） */
  "@page{size:A4 portrait;margin:11mm 10mm}",
  "@page land{size:A4 landscape;margin:8mm 8mm}",
  "@media print{",
  "body{background:#fff;font-size:11px}.wrap{max-width:none;padding:0}",
  ".noprint{display:none!important}",
  ".sheet{border:none;border-radius:0;padding:0;margin:0}",
  ".sheet+.sheet{break-before:page}",
  "th,td{font-size:10px;padding:3px 4px}.sheet h2{font-size:15px}h3{margin:10px 0 4px}",
  ".land{page:land}",
  ".grid th,.grid td{font-size:8.5px;padding:1px 0}",
  "}"
].join("");

// 画面の中で動く仕掛け（外の部品は一切使わない）
const JS = `
var D = window.HUBDATA;
var E = function(v){ return String(v==null?'':v).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); };
var $ = function(id){ return document.getElementById(id); };
var DOW = ['日','月','火','水','木','金','土'];
var pad = function(n){ return (n<10?'0':'')+n; };

/* ─── タブ ─────────────────────────────── */
var TABS = ['t1','t2','t3','t4','t5','t6'];
function tab(id){
  TABS.forEach(function(t){ $(t).hidden = (t!==id); });
  [].slice.call(document.querySelectorAll('.tb')).forEach(function(b){
    b.className = (b.getAttribute('data-t')===id) ? 'tb on' : 'tb';
  });
  window.scrollTo(0,0);
}
[].slice.call(document.querySelectorAll('.tb')).forEach(function(b){
  b.onclick = function(){ tab(b.getAttribute('data-t')); };
});

/* ─── ① 予定表 ──────────────────────────── */
var curStore = 'honten', curDk = '';
function days(){ return D.days[curStore] || []; }
function dayBy(dk){ var a=days(); for(var i=0;i<a.length;i++) if(a[i].dk===dk) return a[i]; return null; }

// grp を渡すと、at 番目から下を「別の店」として出す（一行空け ＋ 見出しの行 ＋ 薄い地色＝C案・2026-11-04）
function tbl(rows, cols, grp){
  if(!rows.length) return '<div class=none>（ありません）</div>';
  var h = '<table><thead><tr>' + cols.map(function(c){
    return '<th'+(c.w?" style='width:"+c.w+"px'":'')+'>'+c.t+'</th>'; }).join('') + '</tr></thead><tbody>';
  h += rows.map(function(r,i){
    var pre = '';
    if(grp && grp.at>=0 && i===grp.at){
      if(grp.at>0) pre += '<tr class=gap><td colspan='+cols.length+'></td></tr>';   // 先頭なら空ける行は要らない
      pre += '<tr class=hdr><td colspan='+cols.length+'>─　'+E(grp.label)+'　入庫　─</td></tr>';
    }
    return pre + '<tr'+((grp && grp.at>=0 && i>=grp.at)?' class=other':'')+'>' + cols.map(function(c){
      if(c.chk) return '<td class=c><span class=chk></span></td>';
      return '<td'+(c.c?' class=c':(c.tel?' class=tel':''))+'>'+E(c.v(r))+'</td>';
    }).join('') + '</tr>';
  }).join('');
  return h + '</tbody></table>';
}

function daySheet(d){
  var store = curStore==='honten' ? '本店' : '三田店';
  var h = '<div class=sheet>';
  h += '<h2>'+E(d.label)+'　'+E(store)+(d.closed?" <span style='color:#b45309'>【休業日】</span>":'')+'</h2>';
  var other = curStore==='honten' ? '三田店' : '本店';
  h += '<div class=meta>車検 '+d.insp.length+'台'
     + (d.nOther ? '（'+E(store)+d.nMine+'・'+E(other)+d.nOther+'）' : '')
     + ' ／ 整備 '+d.sched.length+'件 ／ 代車の貸出 '+d.loan.length+'台　|　この写しは '+E(D.stamp)+' 時点</div>';
  h += '<h3 class=r>🚗 車検（入庫予定・両店舗）</h3>';
  h += tbl(d.insp, [{t:'入庫',w:52,c:1,v:function(r){return r.time||'未定';}},{t:'済',w:34,chk:1},
    {t:'氏名',v:function(r){return r.name;}},{t:'車種',v:function(r){return r.carType;}},{t:'ナンバー',w:76,c:1,v:function(r){return r.no;}},
    {t:'コース',w:88,c:1,v:function(r){return r.course;}},{t:'電話',w:104,tel:1,v:function(r){return r.phone;}},
    {t:'代車',w:110,v:function(r){return r.loaner;}},{t:'担当',w:58,c:1,v:function(r){return r.staff;}},{t:'備考',v:function(r){return r.note;}}],
    d.nOther ? {at:d.nMine, label:other} : null);
  h += '<h3>⏰ 整備（タイムスケジュール）</h3>';
  h += tbl(d.sched, [{t:'時間',w:52,c:1,v:function(r){return r.time;}},{t:'済',w:34,chk:1},
    {t:'氏名',v:function(r){return r.name;}},{t:'車種',v:function(r){return r.carType;}},{t:'ナンバー',w:76,c:1,v:function(r){return r.no;}},
    {t:'電話',w:104,tel:1,v:function(r){return r.phone;}},{t:'区分',w:90,v:function(r){return r.work;}},
    {t:'内容',v:function(r){return r.content;}},{t:'代車',w:100,v:function(r){return r.loaner;}},{t:'担当',w:58,c:1,v:function(r){return r.staff;}}]);
  h += '<h3 class=g>🚙 代車・レンタカー（この日に貸している分）</h3>';
  h += tbl(d.loan, [{t:'車',w:130,v:function(r){return r.car;}},{t:'ナンバー',w:60,c:1,v:function(r){return r.num;}},
    {t:'貸出先',v:function(r){return r.user;}},{t:'期間',w:150,c:1,v:function(r){return r.span;}},{t:'区分',w:76,c:1,v:function(r){return r.kind;}}]);
  if(d.free.length) h += "<div style='margin-top:6px;font-size:12px;color:#475569'><b>空いている代車：</b>"+E(d.free.join(' ／ '))+'</div>';
  h += '<h3 class=a>📝 備考・スタッフ休日</h3>';
  if(d.memo.length || d.off.length){
    h += '<div class=memo>';
    if(d.memo.length) h += '<b>備考：</b>'+d.memo.map(E).join('<br>')+(d.off.length?'<br>':'');
    if(d.off.length) h += '<b>休日：</b>'+d.off.map(function(x){return '<span class=tag>'+E(x)+'</span>';}).join(' ');
    h += '</div>';
  } else h += '<div class=none>（ありません）</div>';
  return h + '</div>';
}

function drawDays(){
  var a = days(), box = $('days'), sel = $('dsel');
  box.innerHTML = ''; sel.innerHTML = '';
  a.forEach(function(d){
    var o = document.createElement('option');
    o.value = d.dk; o.textContent = d.label + (d.dk===D.madeDk?'　本日':'');
    sel.appendChild(o);
    var b = document.createElement('span');
    b.className = d.closed ? 'day closed' : 'day';
    b.setAttribute('data-dk', d.dk);
    b.innerHTML = E(d.short) + '<span class=n>' + (d.closed ? '休' : (d.insp.length+d.sched.length)) + '</span>';
    b.onclick = function(){ showDay(d.dk); };
    box.appendChild(b);
  });
  var first = dayBy(D.madeDk) ? D.madeDk : (a.length ? a[0].dk : '');
  if(first) showDay(first);
}
function showDay(dk, also){
  curDk = dk; $('dsel').value = dk;
  [].slice.call($('days').children).forEach(function(b){
    var d = dayBy(b.getAttribute('data-dk'));
    b.className = (b.getAttribute('data-dk')===dk) ? ((d&&d.closed?'day closed':'day')+' on') : (d&&d.closed?'day closed':'day');
  });
  var list = [dayBy(dk)];
  if(also){ var a=days(); for(var i=0;i<a.length;i++) if(a[i].dk===dk && a[i+1]) list.push(a[i+1]); }
  $('sheets').innerHTML = list.filter(Boolean).map(daySheet).join('');
}
$('dsel').onchange = function(){ showDay(this.value); };
$('dstore').onchange = function(){ curStore = this.value; drawDays(); };
$('p1').onclick = function(){ showDay(curDk); print(); };
$('p2').onclick = function(){ showDay(curDk, true); print(); };

/* ─── ② 代車管理表 ───────────────────────── */
function lgrid(){
  var who = $('lstore').value, ym = $('lmonth').value;
  var y = +ym.split('-')[0], m = +ym.split('-')[1];
  var last = new Date(y, m, 0).getDate();
  var cars = D.cars[who] || [], res = D.loans[who] || [];
  var head = '<tr><th class=car>車（ナンバー）</th>';
  for(var i=1;i<=last;i++){
    var w = new Date(y,m-1,i).getDay();
    head += '<th class="'+(w===0?'sun':w===6?'sat':'')+'">'+i+'<br>'+DOW[w]+'</th>';
  }
  head += '</tr>';
  var body = cars.map(function(c){
    var mine = res.filter(function(r){ return r.carId===c.id; });
    var row = '<td class=car>'+E(c.name)+'<br><span style="color:#64748b">'+E(c.num)+'</span></td>';
    var day = 1;
    while(day<=last){
      var dk = y+'-'+pad(m)+'-'+pad(day);
      var hit = null;
      for(var i=0;i<mine.length;i++) if(mine[i].f<=dk && dk<=mine[i].t){ hit = mine[i]; break; }
      var w = new Date(y,m-1,day).getDay(), cls = (w===0?' sun':w===6?' sat':'');
      if(hit){
        var end = day;
        while(end<last){ var nx = y+'-'+pad(m)+'-'+pad(end+1); if(nx<=hit.t) end++; else break; }
        var n = end-day+1;
        row += '<td class="on'+cls+'" colspan='+n+'>'+E(hit.user||'貸出')+'</td>';
        day = end+1;
      } else { row += '<td class="'+cls.trim()+'"></td>'; day++; }
    }
    return '<tr>'+row+'</tr>';
  }).join('');
  var inM = res.filter(function(r){ return r.f.slice(0,7)<=ym && ym<=r.t.slice(0,7); })
    .sort(function(a,b){ return a.f<b.f?-1:a.f>b.f?1:0; });
  var name = who==='honten'?'本店の代車':who==='sanda'?'三田店の代車':'レンタカー';
  var h = '<div class="sheet land"><h2>'+E(name)+'　'+y+'年'+m+'月　代車管理表</h2>';
  h += '<div class=meta>この写しは '+E(D.stamp)+' 時点　|　青いマスが貸出中（名前は貸出先）</div>';
  h += cars.length ? '<table class=grid><thead>'+head+'</thead><tbody>'+body+'</tbody></table>' : '<div class=none>（車がありません）</div>';
  h += '</div><div class="sheet"><h2>'+E(name)+'　'+y+'年'+m+'月　貸出の一覧</h2>';
  h += tbl(inM, [{t:'車',w:140,v:function(r){return r.car;}},{t:'ナンバー',w:62,c:1,v:function(r){return r.num;}},
    {t:'貸出先',v:function(r){return r.user;}},
    {t:'開始',w:84,c:1,v:function(r){return r.f;}},{t:'返却',w:84,c:1,v:function(r){return r.t;}},
    {t:'日数',w:48,c:1,v:function(r){ return Math.round((new Date(r.t.replace(/-/g,'/'))-new Date(r.f.replace(/-/g,'/')))/86400000)+1; }},
    {t:'区分',w:76,c:1,v:function(r){return r.kind;}},{t:'もとの予約',w:150,v:function(r){return r.key;}}]);
  h += '</div>';
  $('lout').innerHTML = h;
}
$('lstore').onchange = lgrid; $('lmonth').onchange = lgrid;
$('p3').onclick = function(){ print(); };

/* ─── ③ 顧客 ───────────────────────────── */
var bare = function(s){ return String(s||'').replace(/[\\s　]/g,'').replace(/様$/,''); };

function cust(){
  $('cback').hidden = true; $('p4').textContent = '🖨 いま出ている分を印刷';
  var f = $('cfile').value, q = ($('cq').value||'').trim(), all = $('call').checked;
  var hit = [];
  for(var i=0;i<D.cust.length;i++){
    var c = D.cust[i];
    if(f && c.f!==f) continue;
    if(q && (c.n+' '+c.c+' '+c.no+' '+c.p+' '+c.a+' '+c.nt).indexOf(q)<0) continue;
    hit.push(i);
  }
  var cut = all ? hit : hit.slice(0,300);
  $('cn').textContent = '全'+D.cust.length+'件のうち '+hit.length+'件'
    + (cut.length<hit.length ? '（はじめの'+cut.length+'件だけ出しています。「全部出す」にチェックすると全件）' : '')
    + '　／　行をクリックすると、その1件だけの用紙になります';
  var ttl = (f? f.slice(0,4)+'年'+(+f.slice(4))+'月 車検満了のお客様' : 'お客様一覧') + (q? '　「'+q+'」' : '');
  var rows = cut.map(function(k){
    var c = D.cust[k];
    return '<tr class=pick1 data-k='+k+'>'
      + '<td class=c>'+E(c.e)+'</td><td>'+E(c.n)+'</td><td>'+E(c.c)+'</td><td class=c>'+E(c.no)+'</td>'
      + '<td class=tel>'+E(c.p)+'</td><td class=c>'+E(c.sta)+'</td><td class=c>'+E(c.st)+'</td>'
      + '<td>'+E(c.a||c.nt)+'</td><td class=c><span class=chk></span></td></tr>';
  }).join('');
  $('cout').innerHTML = '<div class=sheet><h2>'+E(ttl)+'</h2>'
    + '<div class=meta>'+cut.length+'件　|　この写しは '+E(D.stamp)+' 時点</div>'
    + (cut.length
      ? '<table><thead><tr><th style="width:82px">車検満了</th><th style="width:130px">氏名</th>'
        + '<th style="width:110px">車種</th><th style="width:58px">ナンバー</th><th style="width:104px">電話</th>'
        + '<th style="width:62px">予約</th><th style="width:52px">店</th><th>住所・備考</th><th style="width:30px">済</th>'
        + '</tr></thead><tbody>'+rows+'</tbody></table>'
      : '<div class=none>（見つかりません）</div>')
    + '</div>';
  [].slice.call(document.querySelectorAll('#cout tr.pick1')).forEach(function(tr){
    tr.onclick = function(){ card(+tr.getAttribute('data-k')); };
  });
}

/* その1件だけの用紙（何千件の中から呼び出して、これを1枚刷る） */
function card(k){
  var c = D.cust[k];
  $('cback').hidden = false; $('p4').textContent = '🖨 この1件を印刷';
  var key = bare(c.n), plan = [];
  ['honten','sanda'].forEach(function(sid){
    var sname = sid==='honten'?'本店':'三田店';
    (D.days[sid]||[]).forEach(function(d){
      d.insp.forEach(function(r){ if(key && bare(r.name)===key)
        plan.push({d:d.label, s:sname, k:'車検'+(r.course?'（'+r.course+'）':''), t:r.time||'未定',
          m:[r.loaner?'代車 '+r.loaner:'', r.note].filter(Boolean).join(' / '), w:r.staff}); });
      d.sched.forEach(function(r){ if(key && bare(r.name)===key)
        plan.push({d:d.label, s:sname, k:r.work||'整備', t:r.time, m:r.content, w:r.staff}); });
    });
  });
  var kv = function(t,v){ return v ? '<tr><th>'+t+'</th><td>'+E(v)+'</td></tr>' : ''; };
  var h = '<div class=sheet><h2>'+E(c.n)+' 様</h2>'
    + '<div class=meta>お客様の用紙　|　この写しは '+E(D.stamp)+' 時点</div>'
    + '<table class=kv>'
    + kv('車検満了', c.e) + kv('車種', c.c) + kv('ナンバー', c.no)
    + kv('携帯', c.pm) + kv('自宅', c.ph) + kv('住所', c.a)
    + kv('予約の状態', c.sta) + kv('コース', c.co) + kv('特典', c.tk)
    + kv('お店', c.st) + kv('担当', c.sf)
    + kv('入庫予定', [c.en, c.bt].filter(Boolean).join(' ')) + kv('車検の予定日', c.li)
    + kv('DM 1回目', [c.d1, c.d1b].filter(Boolean).join('　'))
    + kv('DM 2回目', [c.d2, c.d2b].filter(Boolean).join('　'))
    + kv('備考', c.nt) + kv('お客様番号', c.i)
    + '</table>'
    + '<h3>📅 この方の予定（この写しに入っている範囲）</h3>'
    + tbl(plan, [{t:'日',w:150,v:function(r){return r.d;}},{t:'店',w:56,c:1,v:function(r){return r.s;}},
      {t:'区分',w:110,v:function(r){return r.k;}},{t:'時間',w:52,c:1,v:function(r){return r.t;}},
      {t:'内容',v:function(r){return r.m;}},{t:'担当',w:62,c:1,v:function(r){return r.w;}}])
    + '<h3 class=a>✍ 窓口メモ（手書き用）</h3>'
    + '<table class=blank><tbody><tr><td></td></tr><tr><td></td></tr><tr><td></td></tr><tr><td></td></tr></tbody></table>'
    + '</div>';
  $('cout').innerHTML = h;
  window.scrollTo(0,0);
}
$('cback').onclick = cust;
$('cfile').onchange = cust; $('cq').oninput = cust; $('call').onchange = cust;
$('p4').onclick = function(){ print(); };

/* ─── ④ 車両台帳 ─────────────────────────── */
function veh(){
  var g = $('vg').value, p = $('vp').value, q = ($('vq').value||'').trim();
  var hit = D.veh.filter(function(v){
    if(g && v.group!==g) return false;
    if(p && v.purpose!==p) return false;
    if(q && (v.name+' '+v.num+' '+v.maker+' '+v.user+' '+v.note).indexOf(q)<0) return false;
    return true;
  });
  $('vn').textContent = '全'+D.veh.length+'台のうち '+hit.length+'台';
  $('vout').innerHTML = '<div class="sheet land"><h2>車両台帳'+(g?'（'+E(g)+'）':'')+(p?'　'+E(p):'')+'</h2>'
    + '<div class=meta>'+hit.length+'台　車検満了の早い順　|　この写しは '+E(D.stamp)+' 時点</div>'
    + tbl(hit, [{t:'車検満了',w:70,c:1,v:function(v){return v.expiry;}},{t:'区分',w:60,c:1,v:function(v){return v.purpose;}},
      {t:'置き場',w:50,c:1,v:function(v){return v.store;}},{t:'車名',w:150,v:function(v){return v.name;}},
      {t:'ナンバー',w:120,v:function(v){return v.num;}},{t:'メーカー',w:60,c:1,v:function(v){return v.maker;}},
      {t:'初度登録',w:60,c:1,v:function(v){return v.firstReg;}},{t:'タイヤ',w:40,c:1,v:function(v){return v.tire;}},
      {t:'ナビ',w:70,v:function(v){return v.nav;}},{t:'使用者',w:80,v:function(v){return v.user;}},
      {t:'次の点検',w:110,v:function(v){return v.next;}},{t:'備考',v:function(v){return v.note;}}])
    + '</div>';
}
$('vg').onchange = veh; $('vp').onchange = veh; $('vq').oninput = veh;
$('p5').onclick = function(){ print(); };

/* ─── ⑤ 休日表 ─────────────────────────── */
function offg(){
  var sid = $('ostore').value, ym = $('omonth').value;
  var y = +ym.split('-')[0], m = +ym.split('-')[1];
  var last = new Date(y, m, 0).getDate();
  var names = (D.staff[sid]||[]).slice();
  var book = D.off[sid] || {};
  for(var i=1;i<=last;i++){
    var o = book[y+'-'+pad(m)+'-'+pad(i)];
    if(o) (o.off||[]).concat(o.paid||[]).concat(o.trn||[]).forEach(function(n){ if(names.indexOf(n)<0) names.push(n); });
  }
  var head = '<tr><th class=car>スタッフ</th>';
  for(var i=1;i<=last;i++){ var w=new Date(y,m-1,i).getDay(); head += '<th class="'+(w===0?'sun':w===6?'sat':'')+'">'+i+'<br>'+DOW[w]+'</th>'; }
  head += '<th style="width:44px">休</th><th style="width:44px">有</th><th style="width:44px">研</th></tr>';
  var body = names.map(function(n){
    var row = '<td class=car>'+E(n)+'</td>', c1=0, c2=0, c3=0;
    for(var i=1;i<=last;i++){
      var o = book[y+'-'+pad(m)+'-'+pad(i)] || {};
      var w = new Date(y,m-1,i).getDay(), base = (w===0?'sun':w===6?'sat':'');
      var paid = (o.paid||[]).indexOf(n)>=0, off = (o.off||[]).indexOf(n)>=0, trn = (o.trn||[]).indexOf(n)>=0;
      if(paid){ c2++; row += '<td class="y '+base+'">有</td>'; }
      else if(off){ c1++; row += '<td class="o '+base+'">休</td>'; }
      else if(trn){ c3++; row += '<td class="t '+base+'">研</td>'; }   /* ★研修は休・有に数えない */
      else row += '<td class="'+base+'"></td>';
    }
    return '<tr>'+row+'<td>'+c1+'</td><td>'+c2+'</td><td>'+c3+'</td></tr>';
  }).join('');
  var mh = D.mholidays[y+'-'+m];
  $('oout').innerHTML = '<div class="sheet land"><h2>'+(sid==='honten'?'本店':'三田店')+'　'+y+'年'+m+'月　スタッフ休日表</h2>'
    + '<div class=meta>休＝公休　有＝有給　研＝研修（休みではありません）'+(mh?'　|　この月の公休日数は '+mh+'日':'')+'　|　この写しは '+E(D.stamp)+' 時点</div>'
    + (names.length ? '<table class="grid offg"><thead>'+head+'</thead><tbody>'+body+'</tbody></table>' : '<div class=none>（スタッフがいません）</div>')
    + '</div>';
}
$('ostore').onchange = offg; $('omonth').onchange = offg;
$('p6').onclick = function(){ print(); };

/* ─── 立ち上げ ───────────────────────────── */
(function(){
  D.months.forEach(function(ym){
    var o=document.createElement('option'); o.value=ym;
    o.textContent = ym.slice(0,4)+'年'+(+ym.slice(5))+'月'; $('lmonth').appendChild(o);
  });
  var nowYm = D.madeDk.slice(0,7);
  $('lmonth').value = D.months.indexOf(nowYm)>=0 ? nowYm : D.months[D.months.length-1];
  D.offMonths.forEach(function(ym){
    var o=document.createElement('option'); o.value=ym;
    o.textContent = ym.slice(0,4)+'年'+(+ym.slice(5))+'月'; $('omonth').appendChild(o);
  });
  $('omonth').value = D.offMonths.indexOf(nowYm)>=0 ? nowYm : D.offMonths[D.offMonths.length-1];
  D.custFiles.forEach(function(f){
    var o=document.createElement('option'); o.value=f.name;
    o.textContent = f.name.slice(0,4)+'年'+(+f.name.slice(4))+'月（'+f.count+'件）'; $('cfile').appendChild(o);
  });
  var ps = {}; D.veh.forEach(function(v){ if(v.purpose) ps[v.purpose]=1; });
  Object.keys(ps).forEach(function(p){ var o=document.createElement('option'); o.value=p; o.textContent=p; $('vp').appendChild(o); });
  var st = $('stamp'), made = new Date(D.madeDk.replace(/-/g,'/'));
  if((Date.now()-made.getTime())/86400000 > 2){ st.className='stamp old'; st.textContent='⚠ '+st.textContent+'　← この写しは古いです'; }
  drawDays(); lgrid(); cust(); veh(); offg(); tab('t1');
})();
`;

const blankRows = (n) => Array.from({ length: n }, () => "<tr>" + "<td></td>".repeat(10) + "<td class=c><span class=chk></span></td></tr>").join("");

const HTML = '<!doctype html>\n<html lang="ja">\n<head>\n<meta charset="utf-8">\n'
  + '<meta name="viewport" content="width=device-width,initial-scale=1">\n'
  + '<title>Hub控え ' + madeDk + '（' + ENVNAME + '）</title>\n<style>' + CSS + '</style>\n</head>\n<body>\n<div class="wrap">\n'
  + '<div class="top noprint"><h1>Hub a Nice Day ／ 紙の控え（オフライン）</h1>'
  + '<div class="sub">ネットが使えない時用の写しです。この1ファイルに <b>予定表・代車管理表・お客様・車両・休日</b> が全部入っています。見たいところを選んで印刷してください。</div>'
  + '<span class="stamp" id="stamp">📅 この写しをつくった時刻：' + stamp + '（' + ENVNAME + '）</span>'
  + '<div class="warn"><b>ここに書き込んでも、システムには反映されません。</b>'
  + 'ネットが止まっている間に受けた予約は、「受付メモ用紙」を印刷して手書きし、戻ってから Hub に入力してください。</div></div>\n'
  + '<div class="tabs noprint">'
  + '<button class="tb on" data-t="t1">📅 予定表</button>'
  + '<button class="tb" data-t="t2">🚙 代車管理表</button>'
  + '<button class="tb" data-t="t3">👤 お客様</button>'
  + '<button class="tb" data-t="t4">🚗 車両台帳</button>'
  + '<button class="tb" data-t="t5">🏖 休日表</button>'
  + '<button class="tb" data-t="t6">✍ 受付メモ用紙</button></div>\n'

  // ① 予定表
  + '<div id="t1"><div class="pick noprint"><div class="row">'
  + '<label for="dstore">お店</label><select id="dstore"><option value="honten">本店</option><option value="sanda">三田店</option></select>'
  + '<label for="dsel">日にち</label><select id="dsel"></select>'
  + '<button class="btn" id="p1">🖨 この日を印刷</button>'
  + '<button class="btn ghost" id="p2">🖨 この日＋次の日</button></div>'
  + '<div class="days" id="days"></div></div><div id="sheets"></div></div>\n'

  // ② 代車管理表
  + '<div id="t2" hidden><div class="pick noprint"><div class="row">'
  + '<label for="lstore">どれ</label><select id="lstore"><option value="honten">本店の代車</option><option value="sanda">三田店の代車</option><option value="rental">レンタカー</option></select>'
  + '<label for="lmonth">月</label><select id="lmonth"></select>'
  + '<button class="btn" id="p3">🖨 この月を印刷（横置き）</button></div></div><div id="lout"></div></div>\n'

  // ③ お客様
  + '<div id="t3" hidden><div class="pick noprint"><div class="row">'
  + '<label for="cfile">車検満了の月</label><select id="cfile"><option value="">ぜんぶ</option></select>'
  + '<label for="cq">さがす</label><input id="cq" type="search" placeholder="氏名・車種・ナンバー・電話・住所">'
  + '<label><input type="checkbox" id="call"> 全部出す</label>'
  + '<button class="btn ghost" id="cback" hidden>← 一覧にもどる</button>'
  + '<button class="btn" id="p4">🖨 いま出ている分を印刷</button></div>'
  + '<div id="cn" style="font-size:12px;color:#64748b;margin-top:6px"></div></div><div id="cout"></div></div>\n'

  // ④ 車両台帳
  + '<div id="t4" hidden><div class="pick noprint"><div class="row">'
  + '<label for="vg">どこの</label><select id="vg"><option value="">ぜんぶ</option><option value="工場">工場</option><option value="レンタカー">レンタカー</option></select>'
  + '<label for="vp">区分</label><select id="vp"><option value="">ぜんぶ</option></select>'
  + '<label for="vq">さがす</label><input id="vq" type="search" placeholder="車名・ナンバー・メーカー">'
  + '<button class="btn" id="p5">🖨 いま出ている分を印刷（横置き）</button></div>'
  + '<div id="vn" style="font-size:12px;color:#64748b;margin-top:6px"></div></div><div id="vout"></div></div>\n'

  // ⑤ 休日表
  + '<div id="t5" hidden><div class="pick noprint"><div class="row">'
  + '<label for="ostore">お店</label><select id="ostore"><option value="honten">本店</option><option value="sanda">三田店</option></select>'
  + '<label for="omonth">月</label><select id="omonth"></select>'
  + '<button class="btn" id="p6">🖨 この月を印刷（横置き）</button></div></div><div id="oout"></div></div>\n'

  // ⑥ 受付メモ用紙
  + '<div id="t6" hidden><div class="pick noprint"><div class="row">'
  + '<button class="btn" onclick="print()">🖨 受付メモ用紙を印刷</button>'
  + '<span style="font-size:12px;color:#64748b">ネットが止まっている間に受けた予約を手書きする紙です</span></div></div>'
  + '<div class="sheet"><h2>オフライン受付メモ</h2>'
  + '<div class="meta">ネットが止まっている間に受けた予約を手書きしてください。<br>'
  + '戻ったら上の行から順に Hub へ入力し、入力できた行の「入力済」に ✓ を付けてください。'
  + 'この用紙は入力後1週間ほど保管してから、シュレッダーで破棄してください（電話番号が入ります）。</div>'
  + '<table class="blank"><thead><tr>'
  + ['受けた日', '受けた人', 'お客様の氏名', '電話', '車種', 'ナンバー', '区分', '希望の日時', '代車', '内容・ご要望', '入力済']
      .map(t => '<th>' + t + '</th>').join('') + '</tr></thead><tbody>'
  + blankRows(16) + '</tbody></table></div></div>\n'

  + '</div>\n<script>window.HUBDATA=' + JSON.stringify(DATA).replace(/</g, '\\u003c') + ';</scr' + 'ipt>\n'
  + '<scr' + 'ipt>' + JS + '</scr' + 'ipt>\n</body>\n</html>\n';

// ── 書き出す ────────────────────────────────────────
fs.mkdirSync(OUT_DIR, { recursive: true });
const name = 'Hub控え-' + (DEV ? 'テスト版-' : '') + madeDk + '.html';
const out = path.join(OUT_DIR, name);
fs.writeFileSync(out, HTML, 'utf8');

const kb = Math.round(fs.statSync(out).size / 1024);
console.log('■ もとの控え：' + path.basename(SRC) + '（' + ENVNAME + '・' + stamp + '）');
console.log('■ 紙の控えを作りました：' + out + '（' + kb + 'KB）');
console.log('   予定表 本店' + DAYS.honten.length + '日 ／ 三田店' + DAYS.sanda.length + '日'
  + '　代車 本店' + CARS.honten.length + '台・三田' + CARS.sanda.length + '台・レンタカー' + CARS.rental.length + '台'
  + '　お客様' + CUST.length + '件　車両' + VEH.length + '台');

// 古い紙の控えを片づける（同じ環境のものだけ）。写し先でも同じことをする
const tidy = (dir, quiet) => {
  try {
    const head = 'Hub控え-' + (DEV ? 'テスト版-' : '');
    const mine = fs.readdirSync(dir)
      .filter(f => f.indexOf(head) === 0 && f.endsWith('.html') && (DEV || f.indexOf('テスト版') < 0))
      .sort().reverse();
    mine.slice(KEEP).forEach(f => {
      try { fs.unlinkSync(path.join(dir, f)); if (!quiet) console.log('   （古い紙の控えを片づけました：' + f + '）'); } catch (e) {}
    });
  } catch (e) {}
};
tidy(OUT_DIR);

// ほかの写し先へ（見えない所は飛ばす）
// ★★飛ばした事は、必ず記録に残す（2026-12-23）。
//   2026-11-02 に共有PCへの写しを通した後、約7週間 1回も届いていなかったのに、誰も気づけなかった：
//   ・通したのは、江川さんのPCを共有PCと同じ Wi-Fi（Buffalo-A-947E）につないだ46分間だけ。
//     ふだんの Wi-Fi（Buffalo-G-30D2）は別のルーターの奥＝共有PCの名前が引けない（UNKNOWN）
//   ・「見えない所は黙って飛ばす」作りで、記録（hub-backup.log）は主の1枚だけを見て「紙:OK」と書いていた
//   → 写し先ごとの成否を MIRROR_STAT（OUT_DIR の Hub控え-写し状況*.json）に持ち、
//     最後に「紙の写し:OK／NG（…）」の1行を出す。fb_backup.js がその行を記録に写す。
//   ★「写し先メモ」に書いた所（＝人が「ここにも置く」と決めた所）に届かないのは NG。
//     ドライブ・さがして見つけた所は、見えた時だけ並ぶので、落ちた時だけ NG。
const MIRROR_STAT = path.join(OUT_DIR, 'Hub控え-写し状況' + (DEV ? '-テスト版' : '') + '.json');
const mirrorKey = d => String(d).toLowerCase().replace(/\//g, '\\');
let mirrorOld = {}; try { mirrorOld = (JSON.parse(fs.readFileSync(MIRROR_STAT, 'utf8')) || {}).dests || {}; } catch (e) {}
const mirrorNow = {}; const mirrorAt = new Date();

// ── 名前で届かない共有PCを、番号（IPアドレス）で探す（2026-12-23）──────────────
//   江川さんのPCは、共有PCのいるネットワーク（192.168.0.x）から線を引いた先の【もう1台のルーターの奥】にいる。
//   ルーターをまたぐと PC の名前（\\SHOP-PC）は引けないが、番号でなら届く。
//   → 外へ出る道すじ（tracert）に出てくる手前のネットワークで、共有フォルダの口（445番）が開いている機械を探し、
//     【その機械が名乗る名前（nbtstat -A）がメモの PC名と同じ】時だけ、\\番号\共有名 へ写す。
//   ★名前が合わない機械には絶対に写さない（紙にはお客様の氏名・電話が入る）。
//   ★探すのは「名前で届かなかった時」だけ。前に届いた番号（via）を先に試す。全部で十数秒まで。失敗しても元の失敗のまま進む。
const cpx = require('child_process');
const sjis = b => { try { return new TextDecoder('shift_jis').decode(b); } catch (e) { return String(b || ''); } };
const runQ = (cmd, args, ms) => { try { const r = cpx.spawnSync(cmd, args, { timeout: ms, windowsHide: true }); return sjis(r.stdout || Buffer.alloc(0)); } catch (e) { return ''; } };
const nbName = ip => (runQ('nbtstat', ['-A', ip], 7000).match(/^\s*(\S+)\s+<00>\s+(?:一意|UNIQUE)/mi) || [])[1] || '';
const sameHost = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const upNets = () => {                       // 手前のネットワーク（自分のいる所は除く）を /24 で
  const mine = {}; try { const ni = require('os').networkInterfaces(); Object.keys(ni).forEach(k => (ni[k] || []).forEach(a => { if (a.family === 'IPv4') mine[a.address.split('.').slice(0, 3).join('.')] = 1; })); } catch (e) {}
  const out = [];
  (runQ('tracert', ['-d', '-h', '3', '-w', '500', '1.1.1.1'], 12000).match(/\b(?:10|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d+\.\d+(?:\.\d+)?\b/g) || []).forEach(ip => {
    const p = ip.split('.'); if (p.length !== 4) return; const n = p.slice(0, 3).join('.'); if (!mine[n] && out.indexOf(n) < 0) out.push(n);
  });
  return out;
};
const scan445 = net3 => {                    // その /24 で 445番が開いている番号（別の node に数えさせる＝ここは同期のまま）
  const js = "const n=require('net'),b=process.argv[1];let o=[],c=0;for(let i=1;i<255;i++){const ip=b+'.'+i,s=n.connect({host:ip,port:445});let d=0;const f=v=>{if(d)return;d=1;try{s.destroy()}catch(e){};if(v)o.push(ip);if(++c===254)console.log(JSON.stringify(o))};s.setTimeout(1500,()=>f(0));s.on('connect',()=>f(1));s.on('error',()=>f(0))}";
  try { const r = cpx.spawnSync(process.execPath, ['-e', js, net3], { timeout: 8000, encoding: 'utf8', windowsHide: true }); return JSON.parse(String(r.stdout || '[]').trim() || '[]'); } catch (e) { return []; }
};
const findShare = (dir, prevVia) => {        // 返すのは { dir:'\\番号\共有名', ip, note } か null
  const m = String(dir).replace(/\//g, '\\').match(/^\\\\([^\\]+)\\(.+)$/);
  if (!m || /^\d+\.\d+\.\d+\.\d+$/.test(m[1])) return null;          // 共有フォルダの形でない／もともと番号で書いてある
  const host = m[1], rest = m[2];
  if (process.env.HUB_PAPER_NOFIND === '1') return null;
  if (prevVia && sameHost(nbName(prevVia), host)) return { dir: '\\\\' + prevVia + '\\' + rest, ip: prevVia, note: '前に届いた番号' };
  const nets = upNets(); const seen = [];
  for (const n3 of nets) {
    for (const ip of scan445(n3)) { const nm = nbName(ip); seen.push(ip + '=' + (nm || '?')); if (sameHost(nm, host)) return { dir: '\\\\' + ip + '\\' + rest, ip: ip, note: n3 + '.x で見つけた' }; }
  }
  return { dir: '', ip: '', note: nets.length ? ('手前のネットワーク（' + nets.map(x => x + '.x').join('・') + '）にも ' + host + ' が見つかりません' + (seen.length ? '（口の開いた機械：' + seen.join(' ') + '）' : '（共有フォルダの口が開いた機械が1台もありません＝電源が切れているか、共有PCが さらに別のルーターの奥にいます）')) : '手前のネットワークが見つかりません' };
};
const mdLabel = iso => { const d = new Date(iso); return isNaN(d) ? '' : ((d.getMonth() + 1) + '/' + d.getDate()); };
if (MIRRORS.length) {
  MIRRORS.forEach(m => {
    const k = mirrorKey(m.dir), prev = mirrorOld[k] || {};
    const rec = { dir: m.dir, why: m.why, at: mirrorAt.toISOString(), ok: false,
      lastOk: prev.lastOk || '', lastOkPaper: prev.lastOkPaper || '', since: prev.since || mirrorAt.toISOString(),
      failFrom: prev.failFrom || '', fails: prev.fails || 0, error: '', code: '', via: prev.via || '', hint: '' };
    // 名前で届かない共有フォルダは、番号で探してそこへ写す（上の findShare）
    let dest = m.dir, viaNote = '';
    try {
      let reach = false; try { reach = fs.existsSync(m.dir); } catch (e) {}
      if (!reach) { const f = findShare(m.dir, prev.via); if (f && f.dir) { dest = f.dir; rec.via = f.ip; viaNote = '（' + f.note + '・番号 ' + f.ip + '）'; } else if (f) { rec.hint = f.note; } }
    } catch (e) {}
    try {
      // ★共有フォルダ（\\PC名\共有名）に mkdir してはいけない（2026-11-02）。
      //   そこは「共有の根っこ」なので、recursive の mkdir が \\PC名 まで作ろうとして落ちる。
      //   届いていない時の見え方がまぎらわしいので、直す順番を覚えておくこと：
      //   ・UNKNOWN（mkdir で落ちる）… 共有PCに届いていない。
      //     → ①まず、江川さんのPCと共有PCが【同じ Wi-Fi（同じルーター）】にいるか（2026-12-23 の原因はこれ）
      //       ②共有PCの電源が入っているか
      //       ③共有PCの「パスワード保護共有」がオフか（設定→ネットワークとインターネット
      //         →ネットワークの詳細設定→共有の詳細設定→すべてのネットワーク）
      //   ・ENOENT … 届いてはいるが、その名前の共有が無い
      //     → 共有名を確かめる（\\PC名 を一覧で見る）。★大文字小文字まで同じに書くこと。
      //       2026-11-02 の実例：共有名は「HUB控え」で、メモに「Hub控え」と書くと ENOENT になった
      //   ・EPERM … 共有はあるが、そのフォルダの許可が出ていない
      //     → 共有PCでフォルダを右クリック→その他のオプションを確認→アクセスを許可する
      //       →特定のユーザー→Everyone を追加→「読み取り/書き込み」
      if (dest === m.dir) { if (!fs.existsSync(m.dir)) fs.mkdirSync(m.dir, { recursive: true }); }   // 番号で見つけた所は共有の根っこ＝mkdir しない
      fs.copyFileSync(out, path.join(dest, name));
      tidy(dest, true);
      rec.ok = true; rec.lastOk = rec.at; rec.lastOkPaper = name; rec.failFrom = ''; rec.fails = 0; if (dest === m.dir) rec.via = '';
      console.log('■ ' + m.why + 'にも写しました：' + path.join(m.dir, name) + viaNote);
    } catch (e) {
      rec.error = String((e && e.message) || e).slice(0, 200); rec.code = String((e && e.code) || '');
      rec.fails = (prev.fails || 0) + 1; if (!rec.failFrom) rec.failFrom = rec.at;
      console.log('△ ' + m.why + '（' + m.dir + '）へは今回写せませんでした（' + e.message + '）。PCの控えは取れています');
      if (rec.hint) console.log('   └ ' + rec.hint);
    }
    mirrorNow[k] = rec;
  });
} else {
  console.log('△ 写し先が1つも見えないので、写しは飛ばしました（PCの控えは取れています）');
}
// 前に届いていたのに、今回は並びにも出てこなかった所（ドライブが外れた 等）も、落ちた所として残す
Object.keys(mirrorOld).forEach(k => {
  const p = mirrorOld[k]; if (mirrorNow[k] || !p || !p.dir) return;
  if (p.gone && p.gone >= 60) return;                                   // 60回（約1か月）見えないままなら、もう追わない
  mirrorNow[k] = Object.assign({}, p, { at: mirrorAt.toISOString(), ok: false, code: 'GONE', error: '写し先が見えません',
    fails: (p.fails || 0) + 1, failFrom: p.failFrom || mirrorAt.toISOString(), gone: (p.gone || 0) + 1 });
});
const mirrorBad = Object.keys(mirrorNow).map(k => mirrorNow[k]).filter(r => !r.ok && !(r.code === 'GONE' && r.why !== 'ドライブ'));   // メモから外した所・抜いた USB は NG にしない
const mirrorLine = mirrorBad.length
  ? ('紙の写し:NG（' + mirrorBad.map(r => r.dir + ' に届いていません・' + (r.code || 'エラー') + '・'
      + (r.lastOk ? ('最後に届いたのは ' + mdLabel(r.lastOk)) : ('記録を始めた ' + mdLabel(r.since) + ' から1回も届いていません'))
      + '・続けて' + r.fails + '回' + (r.hint ? ('・' + r.hint) : '')).join('／') + '）')
  : ('紙の写し:OK（' + (Object.keys(mirrorNow).map(k => mirrorNow[k]).filter(r => r.ok).map(r => r.why).join('・') || '写し先なし') + '）');
try { fs.writeFileSync(MIRROR_STAT, JSON.stringify({ at: mirrorAt.toISOString(), paper: name, line: mirrorLine, dests: mirrorNow }, null, 1)); } catch (e) {}
console.log(mirrorLine);

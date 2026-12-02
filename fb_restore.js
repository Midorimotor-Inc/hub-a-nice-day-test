// 控えから Hub のデータを戻す（2026-10-28 ユーザー依頼）
//   ★既定は「下見」。--write を付けないかぎり1文字も書かない。
//   ★本番へ戻すには --prod-yes も要る（二重の歯止め）。
//   ★戻す直前に、いまの中身の控えを必ず取る（fb_backup.js を呼ぶ）。失敗したら戻さない。
//   ★書いたあと読み直して、狙ったとおりになっているか照合する。
//
//   node fb_restore.js --from last --days 2026-10-26..2026-11-01
//                                      … その1週間ぶんが、どう変わるか見るだけ
//   node fb_restore.js --from last --days 2026-10-26..2026-11-01 --write
//                                      … 実際に戻す（テスト版）
//   node fb_restore.js --from last --keys insp,honten-sched --write
//                                      … そのキーだけ丸ごと戻す
//   node fb_restore.js --from last --keys insp-arch --days 2026-9-26 --write
//                                      … そのキーの、その日だけ（両方指定でいちばん狭くなる）
//   node fb_restore.js --from last --all --write
//                                      … 控えに入っているもの全部を戻す
//
//   --from <控え.json>  戻す元の控え。`last` でいちばん新しいものを自動で選ぶ。
//   --prod              本番の控えを使う（`--from last` の選び方にも効く）
//   --prod-yes          本番へ実際に書く合図（--write と両方そろって初めて書く）
//   --to-dev            本番の控えをテスト版へ戻す（向きは本番→テスト版の一方通行）
//   --no-pre            戻す前の控えを取らない（下見を繰り返す時だけ。本番では使えない）
//   --out <場所>        控えの置き場所（既定は下の OUT_DIR）
//
//   「戻す」の意味：
//     --days … その日の中身を、控えを取った時点の姿にそろえる。
//              控えに無くて今ある予約は消える（＝その時点に戻すのだから当然）。下見で件数を出す。
//     --keys / --all … そのキーを控えの値でまるごと置き換える。
//     --keys と --days を両方指定 … そのキーの、その日だけをそろえる
//              （2026-11-09 追加。狭くできるだけなので、戻しすぎる心配が減る。
//               例：9/26 の保管箱だけを戻し、custbk には触らない）
//     どちらも「控えに入っていないキー」には一切触らない。
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');

const KEY_FILE = process.env.HUB_FB_KEY || 'C:/Users/A/Documents/Hub重要書類/firebase-admin.json';
// ── 復旧の部品（firebase-admin）の居場所 ──
//   ★Temp は Windows の掃除で消える場所なので、消えない所から先に探す
//     （2026-10-28：Temp だけを見ていたため、掃除された日に復旧できなくなる状態だった）
//   USB や共有PCへ一式を移した時も、道具のとなりに node_modules を置けばそのまま動く
const MOD = (() => {
  const cand = [
    process.env.HUB_FB_MOD,                                               // ① 場所を指定された時
    path.join(__dirname, 'node_modules'),                                 // ② 道具のとなり（USBの一式）
    path.join(__dirname, '..', '復旧道具', 'node_modules'),                 // ③ 道具の隣のフォルダ
    'C:/Users/A/Documents/Hub重要書類/復旧道具/node_modules',               // ④ このPCの決まった場所
    path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify', 'node_modules'), // ⑤ 最後の頼み（消えうる）
  ].filter(Boolean);
  for (const c of cand) {
    try { if (fs.existsSync(path.join(c, 'firebase-admin'))) return c; } catch (e) {}
  }
  console.error('✖ 復旧の部品（firebase-admin）が見つかりません。探した場所：');
  cand.forEach(c => console.error('    ' + c));
  console.error('  → Hub重要書類\\復旧道具\\node_modules があるか確かめてください。');
  process.exit(1);
})();
const admin = require(path.join(MOD, 'firebase-admin'));

const has = n => process.argv.indexOf(n) >= 0;
const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };

const OUT_DIR = arg('--out', 'C:/Users/A/Documents/Hub重要書類/hub-backup');
const WRITE = has('--write');
const PRODYES = has('--prod-yes');
const TODEV = has('--to-dev');
const NOPRE = has('--no-pre');
const WANT_PROD = has('--prod');
const ALL = has('--all');
const DAYS = arg('--days', '');
const KEYS = arg('--keys', '');

// ── 日付のそろえ方（Hub の日付キーはゼロ詰めなし＝2026-3-6 のこともある）──
const dkNorm = s => {
  const q = String(s || '').split('-');
  if (q.length !== 3) return '';
  const n = q.map(Number);
  if (!n[0] || !n[1] || !n[2]) return '';
  const two = x => (x < 10 ? '0' : '') + x;
  return n[0] + '-' + two(n[1]) + '-' + two(n[2]);
};

// 整備の保管箱のキー：{店}-sched-arch-YYYY-MM（続きは -p2…）と、索引 {店}-sched-arch-index
const ARCH_PART = /^(honten|sanda)-sched-arch-\d{4}-\d{2}(-p\d+)?$/, ARCH_INDEX = /^(honten|sanda)-sched-arch-index$/;
const archStoreOf = base => { const m = String(base).match(/^(honten|sanda)-sched-arch-/); return m ? m[1] : ''; };
// ── キーの形。--days で日ごとに戻せるのはこの表に載っているものだけ ──
const shapeOf = base => {
  if (base === 'insp' || base === 'insp-arch' || base === 'inspLimits') return 'topday';
  if (base === 'usrchk') return 'topday';   // 車検証の使用者を確認した印（2026-10-29）
  if (/^(honten|sanda)-(sched|memo|dayoff|pleave|training|schedRestrictions)$/.test(base)) return 'topday';
  if (base === 'schedRestrictions') return 'topday';
  // ★整備の保管箱（2026-12-02）：月ごとの箱は整備と同じ形（日付ごと）。索引は専用の形。
  if (ARCH_PART.test(base)) return 'topday';
  if (ARCH_INDEX.test(base)) return 'archindex';
  if (/^(honten|sanda)-offnote$/.test(base)) return 'daynamekey';   // "YYYY-M-D::氏名"
  if (base === 'custbk') return 'namedaykey';                       // "氏名::YYYY-M-D"
  if (base === 'mysched') return 'entrydk';                         // {id:{dk,...}}
  if (/^(honten|sanda)-lres$/.test(base) || base === 'rres') return 'period'; // 期間を持つ＝日で切れない
  return 'whole';
};

// そのキーの中の「枝」から日付を取り出す
const dayOfBranch = (shape, k, v) => {
  if (shape === 'topday') return dkNorm(k);
  if (shape === 'daynamekey') return dkNorm(String(k).split('::')[0]);
  if (shape === 'namedaykey') return dkNorm(String(k).split('::')[1]);
  if (shape === 'entrydk') return dkNorm(v && v.dk);
  return '';
};

// 中身が同じかどうかは、キーの並び順に左右されない形にそろえてから比べる
//   （JSON.stringify をそのまま比べると、入れ直しで並びが変わるだけで「変わった」になる）
const canon = o => {
  if (o === null || typeof o !== 'object') return JSON.stringify(o === undefined ? null : o);
  if (Array.isArray(o)) return '[' + o.map(canon).join(',') + ']';
  return '{' + Object.keys(o).sort().map(k => JSON.stringify(k) + ':' + canon(o[k])).join(',') + '}';
};

// その枝の「件数」。fb_drill.js の数え方とそろえること
//   （訓練で「32件消えた／32件戻った」と見比べるので、片方が日の数だと話が合わなくなる）
const countBranch = (base, v) => {
  if (v === undefined || v === null) return 0;
  if (base === 'insp' || base === 'insp-arch') return Array.isArray(v) ? v.filter(r => r && r.name).length : 0;
  if (/-sched$/.test(base) || ARCH_PART.test(base)) return typeof v === 'object' ? Object.values(v).filter(r => r && r.name).length : 0;
  if (ARCH_INDEX.test(base)) return 0;   // 索引は件数に数えない
  if (/-memo$/.test(base)) return Array.isArray(v) ? v.filter(m => m && m.content).length : 0;
  if (/-(dayoff|pleave|training)$/.test(base)) return Array.isArray(v) ? v.length : 0;
  if (base === 'usrchk') return typeof v === 'object' ? Object.keys(v).length : 0;
  return 1;
};

const mb = n => (n / 1024 / 1024).toFixed(2) + 'MB';
const two = n => (n < 10 ? '0' : '') + n;
const stampNow = d => d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate())
  + '_' + two(d.getHours()) + two(d.getMinutes());

// ── 控えを選ぶ ──
const pickFrom = () => {
  const from = arg('--from', '');
  if (!from) throw new Error('--from <控え.json> か --from last を指定してください');
  if (from !== 'last') return from;
  const tag = WANT_PROD ? 'prod' : 'dev';
  // PCの控え → Google ドライブの写し の順に探す（PCを入れ替えた時でも戻せるように）
  const dirs = [OUT_DIR, arg('--also', 'G:/マイドライブ/Hub控え')];
  for (const d of dirs) {
    let mine = [];
    try {
      mine = fs.readdirSync(d)
        .filter(f => f.indexOf('hub-backup-' + tag + '-') === 0 && f.endsWith('.json')).sort().reverse();
    } catch (e) {}
    if (mine.length) {
      if (d !== OUT_DIR) console.log('  （PCに控えが無いので、Google ドライブの写しを使います）');
      return path.join(d, mine[0]);
    }
  }
  throw new Error(tag + ' の控えが見つかりません。探した場所：' + dirs.join('　'));
};

(async () => {
  const started = new Date();
  const note = {
    at: started.toISOString(), write: WRITE, from: '', env: '', prefix: '',
    range: DAYS, keys: KEYS, all: ALL, ok: false, changed: 0, removed: 0, verified: 0, error: '',
  };

  try {
    if (!DAYS && !KEYS && !ALL) {
      throw new Error('戻す範囲を決めてください：--days 2026-10-26..2026-11-01 ／ --keys insp,honten-sched ／ --all');
    }

    // ── 控えを読む ──
    const file = pickFrom();
    note.from = file;
    const body = JSON.parse(fs.readFileSync(file, 'utf8'));
    const data = body.data || {};
    const srcPrefix = body.接頭辞 || '';
    if (srcPrefix !== 'hub-v8-' && srcPrefix !== 'hub-v8-dev-') {
      throw new Error('控えの接頭辞が分かりません（' + srcPrefix + '）');
    }
    const dstPrefix = TODEV ? 'hub-v8-dev-' : srcPrefix;
    const toProd = dstPrefix === 'hub-v8-';
    note.env = toProd ? '本番' : 'テスト版';
    note.prefix = dstPrefix;

    console.log('── 控えから戻します' + (WRITE ? '' : '（下見・1文字も書きません）') + ' ──');
    console.log('  控え　　' + file);
    console.log('  取った日　' + (body.作成日時_表示 || body.作成日時 || '不明') + '（' + (body.環境 || '?') + '・' + (body.項目数 || 0) + '件）');
    console.log('  戻す先　' + note.env + '（' + dstPrefix + '）');
    if (TODEV && srcPrefix === 'hub-v8-dev-') console.log('  （--to-dev は本番の控えを使う時の指定です。この控えはもともとテスト版なので何も変わりません）');

    // ── 歯止め：本番へ書くには合図がもう1つ要る ──
    if (WRITE && toProd && !PRODYES) {
      throw new Error('本番へ戻すには --prod-yes も付けてください（間違って本番を書き換えないための歯止め）');
    }
    if (NOPRE && WRITE && toProd) {
      throw new Error('本番では --no-pre は使えません（戻す前の控えは必ず取ります）');
    }

    // ── 範囲を決める ──
    let from = '', to = '';
    if (DAYS) {
      const q = String(DAYS).split('..');
      from = dkNorm(q[0]); to = dkNorm(q[1] || q[0]);
      if (!from || !to) throw new Error('--days の書き方は 2026-10-26..2026-11-01 です');
      if (from > to) { const t = from; from = to; to = t; }
      console.log('  戻す日　' + from + ' 〜 ' + to);
    }
    const wantKeys = KEYS ? String(KEYS).split(',').map(s => s.trim()).filter(Boolean) : [];
    if (wantKeys.length) console.log('  戻す項目　' + wantKeys.join('　'));

    // 控えに入っているキー（控え側の接頭辞を外した名前）
    const bases = Object.keys(data).map(id => id.slice(srcPrefix.length));
    const targets = ALL ? bases
      : wantKeys.length ? wantKeys.filter(b => {
        if (bases.indexOf(b) < 0) { console.log('  ⚠ ' + b + ' はこの控えに入っていません（とばします）'); return false; }
        return true;
      })
        : bases.filter(b => shapeOf(b) !== 'whole' && shapeOf(b) !== 'period');

    // ★整備（{店}-sched）を --keys で丸ごと戻す時は、その店の保管箱（索引・月の箱）もひとまとめで戻す。
    //   ふだんの入れ物だけを戻すと、いま箱にある日が控えのふだんの入れ物にもあって二重になる。
    const wholeStores = ALL ? ['honten', 'sanda'] : ((!DAYS && wantKeys.length) ? ['honten', 'sanda'].filter(st => targets.indexOf(st + '-sched') >= 0) : []);
    if (!ALL) wholeStores.forEach(st => bases.forEach(b => { if (archStoreOf(b) === st && targets.indexOf(b) < 0) targets.push(b); }));
    if (!targets.length) throw new Error('戻すものがありません');

    // ── つなぐ ──
    admin.initializeApp({ credential: admin.credential.cert(JSON.parse(fs.readFileSync(KEY_FILE, 'utf8'))) });
    const db = admin.firestore();

    // ── 何がどう変わるか組み立てる（まだ書かない）──
    const plan = [];   // {base,id,next,addDays,delDays,sameAs}
    let nChanged = 0, nRemoved = 0, nExisting = 0;
    const skipped = [];

    // ★いまあって、控えには無い保管箱（控えの後にできた箱）。戻す範囲にかかる分は、そこからも外す／丸ごと戻す時は空にする。
    //   しないと、控えのふだんの入れ物にある日が、新しい箱にも残って二重になる。
    const orphan = [];
    {
      const stores = (DAYS && !ALL) ? ['honten', 'sanda'].filter(st => targets.indexOf(st + '-sched') >= 0 || targets.some(b => archStoreOf(b) === st)) : wholeStores;
      for (const st of stores) {
        const lo = dstPrefix + st + '-sched-arch-';
        const q = await db.collection('kv').where(admin.firestore.FieldPath.documentId(), '>=', lo).where(admin.firestore.FieldPath.documentId(), '<', lo + '\uf8ff').get();
        q.forEach(d => { const b = d.id.slice(dstPrefix.length); if ((ARCH_PART.test(b) || ARCH_INDEX.test(b)) && bases.indexOf(b) < 0) orphan.push(b); });
      }
    }
    for (const base of targets.concat(orphan)) {
      const id = dstPrefix + base;
      const shape = shapeOf(base);
      const isOrphan = orphan.indexOf(base) >= 0;
      const srcRaw = data[srcPrefix + base];
      let src; if (isOrphan) src = {}; else { try { src = JSON.parse(srcRaw); } catch (e) { skipped.push(base + '（控えの中身が読めません）'); continue; } }

      const curSnap = await db.collection('kv').doc(id).get();
      if (curSnap.exists) nExisting++;   // いま何か入っているか（＝戻す前の控えで守るものがあるか）
      const curRaw = curSnap.exists ? (curSnap.data() || {}).v : undefined;
      let cur = null; try { cur = typeof curRaw === 'string' ? JSON.parse(curRaw) : null; } catch (e) { cur = null; }

      // --days（日ごとにそろえる）
      if (DAYS && !ALL) {
        if (shape === 'whole') { skipped.push(base + '（日付で切れない形）'); continue; }
        if (shape === 'period') { skipped.push(base + '（期間を持つので日付で切れない。--keys ' + base + ' で丸ごと戻せます）'); continue; }
        if (!src || typeof src !== 'object' || Array.isArray(src)) { skipped.push(base + '（形がちがう）'); continue; }

        const next = (cur && typeof cur === 'object' && !Array.isArray(cur)) ? JSON.parse(JSON.stringify(cur)) : {};
        const inR = d => d && d >= from && d <= to;
        // 保管箱の索引：戻す範囲の日だけ、控えの時の「どの箱にあるか」にそろえる（箱の数は、いまと控えの多い方）
        if (shape === 'archindex') {
          const obj = x => (x && typeof x === 'object' && !Array.isArray(x)) ? x : {};
          const ni = { months: Object.assign({}, obj(src.months)), days: Object.assign({}, obj(next.days)) };
          Object.keys(obj(next.months)).forEach(ym => { ni.months[ym] = Math.max(Number(ni.months[ym]) || 0, Number(next.months[ym]) || 0); });
          Object.keys(ni.days).forEach(k => { if (inR(dkNorm(k))) delete ni.days[k]; });
          Object.keys(obj(src.days)).forEach(k => { if (inR(dkNorm(k))) ni.days[k] = src.days[k]; });
          if (canon(ni) === canon({ months: obj(next.months), days: obj(next.days) })) continue;
          plan.push({ base, id, nextStr: JSON.stringify(ni), diff: 0, gone: 0, fresh: 0, days: 0, idx: true });
          continue;
        }
        // ① いま入っていて範囲内のものを、いったん外す（＝その時点の姿にそろえるため）
        const dropped = [];
        Object.keys(next).forEach(k => {
          if (inR(dayOfBranch(shape, k, next[k]))) { dropped.push(k); delete next[k]; }
        });
        // ② 控えの範囲内のものを入れる
        const added = [];
        Object.keys(src).forEach(k => {
          if (inR(dayOfBranch(shape, k, src[k]))) { next[k] = src[k]; added.push(k); }
        });
        // ③ 何がどう変わるかを「中身で」数える（並び順の違いは変化ではない）
        //    日の数ではなく件数で出す（訓練で消した件数と見比べるため）
        const goneK = dropped.filter(k => added.indexOf(k) < 0);
        const freshK = added.filter(k => dropped.indexOf(k) < 0);
        const diffK = added.filter(k => dropped.indexOf(k) >= 0
          && canon(src[k]) !== canon(cur && cur[k]));
        if (!goneK.length && !freshK.length && !diffK.length) continue;   // いまの中身が控えと同じ＝書かない
        const sum = (ks, pick) => ks.reduce((n, k) => n + countBranch(base, pick(k)), 0);
        plan.push({
          base, id, nextStr: JSON.stringify(next),
          diff: sum(diffK, k => src[k]), gone: sum(goneK, k => cur && cur[k]), fresh: sum(freshK, k => src[k]),
          days: goneK.length + freshK.length + diffK.length,
        });
        const p = plan[plan.length - 1];
        nChanged += p.diff + p.fresh; nRemoved += p.gone;
        continue;
      }

      // --keys / --all（まるごと置き換え）
      if (curSnap.exists && canon(src) === canon(cur)) continue;   // 中身が同じ＝書かない
      plan.push({ base, id, nextStr: JSON.stringify(src), whole: true, had: curSnap.exists, orphan: isOrphan });
      nChanged++;
    }

    note.changed = nChanged; note.removed = nRemoved;

    // ── 下見の表 ──
    console.log('');
    if (!plan.length) {
      console.log('  いまの中身は控えと同じでした。戻すものはありません。');
      note.ok = true;
      return;
    }
    console.log('  変わるもの　' + plan.length + ' 項目');
    plan.forEach(p => {
      if (p.orphan) {
        console.log('   ・' + p.base + '　空にします（控えの後にできた保管箱。中の日は、控えのふだんの入れ物の方にあります）');
      } else if (p.idx) {
        console.log('   ・' + p.base + '　保管箱の索引を、戻す日の分だけそろえます');
      } else if (p.whole) {
        console.log('   ・' + p.base + '　まるごと入れ替え（' + mb(Buffer.byteLength(p.nextStr, 'utf8')) + '）'
          + (p.had ? '' : '　※いま空っぽ'));
      } else {
        const bits = [];
        if (p.diff) bits.push('書き戻す ' + p.diff + '件');
        if (p.fresh) bits.push('足す ' + p.fresh + '件');
        if (p.gone) bits.push('消える ' + p.gone + '件');
        console.log('   ・' + p.base + '　' + (bits.length ? bits.join(' / ') : '変化なし')
          + '（' + p.days + ' 日ぶん）');
      }
    });
    if (nChanged || nRemoved) {
      console.log('  ──────────');
      console.log('  戻る合計　' + nChanged + ' 件' + (nRemoved ? '　／　消える合計　' + nRemoved + ' 件' : ''));
    }
    if (plan.some(p => ARCH_PART.test(p.base))) {
      console.log('');
      console.log('  ※ 整備の古い日は「ふだんの入れ物」と「保管箱」のどちらかにあります。控えの時と置き場所が変わっている日は、');
      console.log('    片方で「足す」・もう片方で「消える」と数えます（中身が消えるわけではありません）。');
    }
    if (nRemoved) {
      console.log('');
      console.log('  ⚠ 「消える」は、控えを取ったあとに入った分です（' + nRemoved + ' 件）。');
      console.log('    その時点の姿にそろえるので消えます。残したい時は --days の範囲を狭めてください。');
    }
    if (skipped.length) {
      console.log('');
      console.log('  とばしたもの：');
      skipped.forEach(s => console.log('   ・' + s));
    }

    if (!WRITE) {
      console.log('');
      console.log('  下見なので、何も書いていません。実際に戻すには --write を付けてください'
        + (toProd ? '（本番なので --prod-yes も）' : '') + '。');
      note.ok = true;
      return;
    }

    // ── 戻す前に、いまの中身の控えを取る（これが無いと「戻しすぎ」を取り返せない）──
    if (NOPRE) {
      console.log('');
      console.log('  ⚠ --no-pre が付いているので、戻す前の控えを取りません。');
    } else if (!nExisting) {
      // ★全部消えた後は控えを取れない（控えを取る道具は0件をエラーにする）。
      //   そもそも失うものが無いので、ここは飛ばして先へ進む（2026-10-28 の全消去の予行演習で判明）
      console.log('');
      console.log('── いま空っぽなので、戻す前の控えは取りません（失うものがありません）──');
    } else {
      console.log('');
      console.log('── 念のため、いまの中身の控えを取ります ──');
      // ★戻す元の控え（命綱）が、この控え取りで上書きされていないことを必ず確かめる
      //   （2026-10-28 の訓練で実際に起きた。控えの名前が「分」までだったため同じ名前になった）
      const beforeStat = fs.statSync(file);
      try {
        execFileSync(process.execPath, [path.join(__dirname, 'fb_backup.js')].concat(toProd ? [] : ['--dev']),
          { stdio: 'inherit' });
      } catch (e) {
        throw new Error('戻す前の控えが取れなかったので、戻すのをやめました（' + String((e && e.message) || e) + '）');
      }
      const afterStat = fs.statSync(file);
      if (beforeStat.size !== afterStat.size || Number(beforeStat.mtimeMs) !== Number(afterStat.mtimeMs)) {
        throw new Error('戻す元の控え（' + path.basename(file) + '）が、いまの控え取りで書き換わりました。'
          + '上書きの恐れがあるので戻すのをやめました');
      }
    }

    // ── 書く（キーごとにトランザクション。他の画面の保存と競合しても壊さない）──
    console.log('');
    console.log('── 戻します ──');
    for (const p of plan) {
      const ref = db.collection('kv').doc(p.id);
      await db.runTransaction(async tx => {
        tx.set(ref, { v: p.nextStr, u: admin.firestore.FieldValue.serverTimestamp() });
      });
      console.log('  ✔ ' + p.base);
    }

    // ── 読み直して照合する ──
    let okN = 0, ngN = 0;
    for (const p of plan) {
      const s = await db.collection('kv').doc(p.id).get();
      const v = s.exists ? (s.data() || {}).v : '';
      if (v === p.nextStr) okN++; else { ngN++; console.log('  ✖ ' + p.base + ' が狙いどおりになっていません'); }
    }
    note.verified = okN;
    console.log('');
    console.log('  照合　' + okN + ' / ' + plan.length + ' 項目が狙いどおり' + (ngN ? '（' + ngN + ' 項目がちがいます）' : ''));
    if (ngN) throw new Error(ngN + ' 項目が狙いどおりになりませんでした');

    console.log('');
    console.log('  戻しました。画面は開いたままでも数秒で追いつきます（追いつかない時は Ctrl+Shift+R）。');
    note.ok = true;
  } catch (e) {
    note.error = String((e && e.message) || e);
    console.error('  ✖ ' + note.error);
  } finally {
    // 下見は記録を汚さない（控えを取る道具と同じ決まり）
    if (!WRITE) process.exit(note.ok ? 0 : 1);
    try {
      fs.mkdirSync(OUT_DIR, { recursive: true });
      const tag = note.prefix === 'hub-v8-' ? 'prod' : 'dev';
      fs.writeFileSync(path.join(OUT_DIR, 'hub-restore-status-' + tag + '.json'), JSON.stringify(note, null, 1));
      fs.appendFileSync(path.join(OUT_DIR, 'hub-restore.log'),
        started.toLocaleString('ja-JP') + '\t' + (note.env || '?') + '\t' + (note.ok ? 'OK' : 'NG')
        + '\t戻した ' + note.verified + '項目\t変更 ' + note.changed + '件\t消えた ' + note.removed + '件'
        + '\t' + (note.range || note.keys || (note.all ? '全部' : ''))
        + '\t' + (note.error || path.basename(note.from)) + '\n');
    } catch (e) {}
    process.exit(note.ok ? 0 : 1);
  }
})();

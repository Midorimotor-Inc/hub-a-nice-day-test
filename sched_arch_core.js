// sched_arch_core.js ── 整備（タイムスケジュール）の保管箱の【中心の部品】（2026-12-02 Kyoshi 承認「進めてください」）
//
//   なぜ要るか：Firestore は1つの入れ物 1MiB まで（プランを上げても変わらない）。整備の入れ物（{店}-sched）には保管箱が無く、
//   三田店は 2027年2月上旬に上限に届く見込み（CLAUDE.md「【決まり】容量の心配は、前もってユーザーに知らせる」）。
//
//   決めたこと（2026-12-02 ユーザーと合意）：
//     ・14日より前の日を、【月ごと】の保管箱（{店}-sched-arch-YYYY-MM）へ毎日 自動で移す。年ごと・1本にはしない
//       （三田店は1か月で 235KB＝23%。年ごとだと3〜4か月であふれる）。
//     ・保管箱が6割を超えたら、その月の「続きの箱」（…-p2, -p3）へ入れる。
//     ・★1件も失わない：移す時も戻す時も【枠ごと】に重ねる（同じ枠は新しい方＝ふだんの入れ物の方を取る）。日ごと置き換えない
//       （車検の保管箱は「日ごと置き換え」で 2026-09-26 に6件消えた）。
//     ・古い日を直す時は、その日を保管箱から【ふだんの入れ物へ戻してから】直す（＝保存の通り道には手を入れない）。
//
//   ★ここは「中身の計算だけ」。Firestore も画面も触らない純粋な関数。
//     index_dev.html・mobile.html に入れる時は、`// ★整備の保管箱の部品：ここから` 〜 `// ★整備の保管箱の部品：ここまで` を同じ字で写す。
//     検査と予行演習（sched_arch_test.js・sched_arch_rehearsal.js）は、このファイルをそのまま読む。

// ★整備の保管箱の部品：ここから
const SCHED_ARCH_DAYS = 14;                 // この日数より前の日を保管箱へ（車検の ARCHIVE_BUFFER_DAYS と同じ）
const SCHED_ARCH_MAX = 1048576;             // 1つの入れ物の上限（1MiB）
const SCHED_ARCH_PART = 0.6;                // 保管箱がこの割合を超えたら、続きの箱へ
const schedArchBytes = v => { try { return new TextEncoder().encode(JSON.stringify(v === undefined ? null : v)).length; } catch (e) { return 0; } };
// 日付キー（'2026-12-2'・ゼロ詰めなし）→ 数（20261202）。読めなければ 0
const schedArchNum = dk => { const p = String(dk == null ? '' : dk).split('-'); if (p.length !== 3) return 0; const y = +p[0], m = +p[1], d = +p[2]; return (y > 1900 && m >= 1 && m <= 12 && d >= 1 && d <= 31) ? y * 10000 + m * 100 + d : 0; };
// 日付キー → 月の名前（'2026-12'）。読めなければ ''
const schedArchYm = dk => { const n = schedArchNum(dk); return n ? Math.floor(n / 10000) + '-' + String(Math.floor(n / 100) % 100).padStart(2, '0') : ''; };
// きょうから数えて「この数より前の日」を保管箱へ移す（きょうの14日前）
const schedArchCutoff = (today) => { const t = today ? new Date(today) : new Date(); t.setHours(0, 0, 0, 0); t.setDate(t.getDate() - SCHED_ARCH_DAYS); return t.getFullYear() * 10000 + (t.getMonth() + 1) * 100 + t.getDate(); };
// 保管箱の名前。part は 1 はじまり（1＝その月の最初の箱）
const schedArchName = (store, ym, part) => store + '-sched-arch-' + ym + ((part || 1) > 1 ? '-p' + part : '');
const schedArchIndexName = store => store + '-sched-arch-index';   // {months:{'2026-11':2,…}}＝月ごとの箱の数
const schedArchObj = v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
// 1日ぶんを【枠ごと】に重ねる。同じ枠は over（新しい方）を取る。どちらかにしか無い枠は必ず残す＝1件も失わない。
const schedArchMergeDay = (base, over) => Object.assign({}, schedArchObj(base), schedArchObj(over));
// 中身を見比べる時の字（キーを並べ替えてから字にする＝並び順の違いを「違い」にしない）
const schedArchCanon = v => { if (Array.isArray(v)) return '[' + v.map(schedArchCanon).join(',') + ']'; if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + schedArchCanon(v[k])).join(',') + '}'; return JSON.stringify(v === undefined ? null : v); };
// ★★同じ日が「ふだんの入れ物」と「箱」の両方にあった時の重ね方（1件も失わない）。ふつうは起きない（古い日は、まるごとどちらか片方にある決まり）。
//   keep の枠はそのまま。add の枠は、①同じ名前の枠が無ければ入れる ②同じ名前で中身も同じなら何もしない
//   ③同じ名前で中身が違えば【上書きせず】、同じ時間の空いている続きの枠（枠__1, 枠__2…＝同じ時間の2件目・3件目と同じ形）へ入れる。
//   ＝最悪でも「同じ時間に2件並んで見える」で済む（人が見て消せる）。黙って1件消えることは無い。同じ中身がすでにどこかにあれば足さない（何度動かしても増えない）。
const schedArchSafeMerge = (keepDay, addDay) => {
  const out = Object.assign({}, schedArchObj(keepDay)), a = schedArchObj(addDay);
  Object.keys(a).forEach(s => {
    if (!Object.prototype.hasOwnProperty.call(out, s)) { out[s] = a[s]; return; }
    const c = schedArchCanon(a[s]);
    if (Object.keys(out).some(k => schedArchCanon(out[k]) === c)) return;
    const base = String(s).split('__')[0]; let n = 1; while (Object.prototype.hasOwnProperty.call(out, base + '__' + n)) n++;
    out[base + '__' + n] = a[s];
  });
  return out;
};
// 'YYYY-MM-DD'／'YYYY-M-D' の日付の字 → 数。空・読めない時は 0
const schedArchDateNum = s => schedArchNum(String(s == null ? '' : s).trim().replace(/\//g, '-'));
// ★★まだ終わっていない日（＝保管箱へ移してはいけない日）を集める（2026-12-02）。
//   古い日でも、次のどちらかに当たる予定が1件でもあれば、その日は【ふだんの入れ物に残す】：
//     ・納車日が、区切りの日（14日前）より後＝まだ預かっている／納めて間もない（鈑金など。入庫 11/3・納車 12/20 のような長い預かり）
//     ・その予定につながっている代車・レンタカーの貸出が、区切りの日より後まで続いている
//   理由：今日の画面は「今日が納車日の予定」を、入庫した日（古い日）の行から作っている。代車管理のズレの確かめも、
//   貸出の帯から入庫した日の予定を引く。そこが保管箱へ行くと、納車の行が消える／「予約が無い貸出」に見える（消すボタンまで出る）。
//   bands＝両店の代車（lres）とレンタカー（rres）の貸出をぜんぶ並べたもの（{bookingKey, ty, tm, td}。tm は 0 はじまり）。
const schedArchOpenDays = (hot, bands, cutoffNum) => {
  const open = {}; const h = schedArchObj(hot);
  Object.keys(h).forEach(dk => { const day = schedArchObj(h[dk]); if (Object.keys(day).some(k => { const r = day[k]; return !!r && typeof r === 'object' && schedArchDateNum(r.deliveryDate) >= cutoffNum; })) open[dk] = 1; });
  (Array.isArray(bands) ? bands : []).forEach(b => {
    if (!b || typeof b !== 'object') return;
    const m = String(b.bookingKey || '').match(/^sched-(\d+-\d+-\d+)-/); if (!m) return;
    const end = (Number(b.ty) || 0) * 10000 + ((Number(b.tm) || 0) + 1) * 100 + (Number(b.td) || 0);
    if (end >= cutoffNum) open[m[1]] = 1;
  });
  return open;
};
// ふだんの入れ物（hot）を「残す分」と「保管箱へ移す分（月ごと）」に分ける。hot は書き換えない。
//   cutoffNum より前の日だけ移す。日付が読めないキーは動かさない（残す）。openDays（schedArchOpenDays）に入っている日も残す。
const schedArchSplit = (hot, cutoffNum, openDays) => {
  const keep = {}, move = {}; let days = 0, slots = 0, held = 0; const open = schedArchObj(openDays);
  Object.keys(schedArchObj(hot)).forEach(dk => {
    const n = schedArchNum(dk);
    if (n && n < cutoffNum && open[dk]) { keep[dk] = hot[dk]; held++; return; }
    if (!n || n >= cutoffNum) { keep[dk] = hot[dk]; return; }
    const ym = schedArchYm(dk); (move[ym] = move[ym] || {})[dk] = hot[dk]; days++; slots += Object.keys(schedArchObj(hot[dk])).length;
  });
  return { keep, move, days, slots, held };
};
// 保管箱（1つの月。parts＝その月の箱を順に並べたもの）に、移す分を重ねる。新しい parts を返す（元は書き換えない）。
//   ・すでにどれかの箱にある日は、その箱の中で枠ごとに重ねる（同じ日を2つの箱に分けない）。同じ枠で中身が違う時は、どちらも残す（schedArchSafeMerge）
//   ・新しい日は最後の箱へ。最後の箱が6割を超えるなら、続きの箱を足してそこへ入れる
const schedArchPut = (parts, moveDays) => {
  const out = (Array.isArray(parts) && parts.length ? parts : [{}]).map(p => Object.assign({}, schedArchObj(p)));
  Object.keys(schedArchObj(moveDays)).sort((a, b) => schedArchNum(a) - schedArchNum(b)).forEach(dk => {
    const at = out.findIndex(p => Object.prototype.hasOwnProperty.call(p, dk));
    if (at >= 0) { out[at][dk] = schedArchSafeMerge(moveDays[dk], out[at][dk]); return; }
    let last = out[out.length - 1];
    if (Object.keys(last).length && schedArchBytes(last) + schedArchBytes(moveDays[dk]) > SCHED_ARCH_MAX * SCHED_ARCH_PART) { last = {}; out.push(last); }
    last[dk] = schedArchMergeDay(null, moveDays[dk]);
  });
  return out;
};
// 保管箱（その月の parts）から、1日ぶんをふだんの入れ物へ戻す。枠ごとに重ねる。同じ枠が hot（ふだんの入れ物）にもあって中身が違う時は、どちらも残す（箱の分を続きの枠へ）。
//   返すもの：{hot: 新しい hot, parts: 新しい parts, moved: 戻した枠の数}。その日が保管箱に無ければ moved は 0 で、何も変えない。
const schedArchPull = (hot, parts, dk) => {
  const h = Object.assign({}, schedArchObj(hot)), ps = (Array.isArray(parts) ? parts : []).map(p => Object.assign({}, schedArchObj(p)));
  let moved = 0;
  ps.forEach(p => { if (!Object.prototype.hasOwnProperty.call(p, dk)) return; moved += Object.keys(schedArchObj(p[dk])).length; h[dk] = schedArchSafeMerge(h[dk], p[dk]); delete p[dk]; });
  return { hot: moved ? h : schedArchObj(hot), parts: moved ? ps : (Array.isArray(parts) ? parts : []), moved };
};
// 画面に出す時：保管箱（読めている月ぶんの parts を全部つないだもの）とふだんの入れ物を、日ごと・枠ごとに重ねる。
const schedArchView = (hot, archDays) => {
  const out = Object.assign({}, schedArchObj(archDays)); const h = schedArchObj(hot);
  Object.keys(h).forEach(dk => { out[dk] = Object.prototype.hasOwnProperty.call(out, dk) ? schedArchMergeDay(out[dk], h[dk]) : h[dk]; });
  return out;
};
// 索引（{店}-sched-arch-index）：{months:{'2026-11':その月の箱の数}, days:{'2026-11-3':その日が入っている箱の番号（1はじまり）}}
//   ★days があるので、画面は「どの日が保管箱にあるか」を読みに行かなくても分かる（1日 約15バイト＝1年で 5KB ほど）。
const schedArchIdx = v => { const o = schedArchObj(v); return { months: Object.assign({}, schedArchObj(o.months)), days: Object.assign({}, schedArchObj(o.days)) }; };
// 【移す】sp（schedArchSplit の結果）を、索引 idx0 と、その月のいまの箱 partsByYm（{ym:[箱1,箱2…]}）に当てる。元は書き換えない。
//   返すもの：{ok, why, keep, idx, parts:{ym:[…]}, write:[[ym, 箱の番号, 中身]…]（中身が変わった箱だけ）, days, slots}
//   ★書く前の確かめ（1つでも合わなければ ok:false＝呼ぶ側は何も書かない）：
//     ・移す日の枠が、1つも欠けずに箱に入っている　・前から箱にあった枠が消えていない　・どの箱も上限の9割より下
const schedArchApplyMove = (sp, idx0, partsByYm) => {
  const idx = schedArchIdx(idx0), parts = {}, write = []; let why = '';
  const move = schedArchObj(sp && sp.move);
  Object.keys(move).forEach(ym => {
    const had = (partsByYm && Array.isArray(partsByYm[ym])) ? partsByYm[ym] : [];
    const nw = schedArchPut(had.length ? had : [{}], move[ym]); parts[ym] = nw; idx.months[ym] = nw.length;
    nw.forEach((p, i) => {
      if (schedArchBytes(p) > SCHED_ARCH_MAX * 0.9) why = why || ('箱が大きすぎます ' + ym + ' の ' + (i + 1) + ' つめ');
      if (i >= had.length || schedArchCanon(p) !== schedArchCanon(schedArchObj(had[i]))) write.push([ym, i + 1, p]);
      Object.keys(p).forEach(dk => { idx.days[dk] = i + 1; });
    });
    Object.keys(move[ym]).forEach(dk => {
      const at = nw.findIndex(p => Object.prototype.hasOwnProperty.call(p, dk)), want = schedArchObj(move[ym][dk]);
      if (at < 0) { why = why || ('箱に入っていない日 ' + dk); return; }
      if (!Object.keys(want).every(s => schedArchCanon(nw[at][dk][s]) === schedArchCanon(want[s]))) why = why || ('中身が合わない日 ' + dk);
      const before = had.reduce((a, p) => Object.assign(a, schedArchObj(schedArchObj(p)[dk])), {});
      const have = Object.keys(nw[at][dk]).map(s => schedArchCanon(nw[at][dk][s]));
      if (!Object.keys(before).every(s => have.indexOf(schedArchCanon(before[s])) >= 0)) why = why || ('前からあった予定が消える日 ' + dk);
    });
  });
  return { ok: !why, why, keep: schedArchObj(sp && sp.keep), idx, parts, write, days: (sp && sp.days) || 0, slots: (sp && sp.slots) || 0 };
};
// 【戻す】dks（日付キーの並び）を、箱からふだんの入れ物へ。partsByYm は {ym:[箱1,箱2…]}（その月の箱を全部）。元は書き換えない。
//   返すもの：{ok, why, hot, idx, write:[[ym, 箱の番号, 中身]…], moved（戻した枠の数）, days（戻した日の数）}
//   ★確かめ：箱にあった枠が、1つも欠けずにふだんの入れ物に入っている（同じ枠がふだんの入れ物に先にあれば、そちらを残す）。
const schedArchApplyPull = (hot0, idx0, partsByYm, dks) => {
  let hot = schedArchObj(hot0); const idx = schedArchIdx(idx0), cur = {}, write = []; let moved = 0, days = 0, why = '';
  (Array.isArray(dks) ? dks : []).forEach(dk => {
    const ym = schedArchYm(dk); if (!ym) return;
    if (!cur[ym]) cur[ym] = { parts: (partsByYm && Array.isArray(partsByYm[ym])) ? partsByYm[ym] : [], dirty: {} };
    const was = cur[ym].parts.reduce((a, p) => Object.assign(a, schedArchObj(schedArchObj(p)[dk])), {});
    const r = schedArchPull(hot, cur[ym].parts, dk);
    delete idx.days[dk];                                     // 箱に無かった（索引だけ残っていた）時も、索引からは外す
    if (!r.moved) return;
    cur[ym].parts.forEach((p, i) => { if (Object.prototype.hasOwnProperty.call(schedArchObj(p), dk)) cur[ym].dirty[i] = 1; });
    hot = r.hot; cur[ym].parts = r.parts; moved += r.moved; days++;
    const have = Object.keys(schedArchObj(hot[dk])).map(s => schedArchCanon(hot[dk][s]));
    if (!Object.keys(was).every(s => have.indexOf(schedArchCanon(was[s])) >= 0)) why = why || ('戻した後に予定が足りない日 ' + dk);
  });
  Object.keys(cur).forEach(ym => Object.keys(cur[ym].dirty).forEach(i => write.push([ym, Number(i) + 1, cur[ym].parts[Number(i)]])));
  return { ok: !why, why, hot, idx, write, moved, days };
};
// ★いま保管箱にある日へ書こうとしていないか（保存の手前の、最後の守り）。
//   prev → next で中身が変わった日のうち、索引 idx の days に載っている日（＝保管箱にある日）を返す。空なら書いてよい。
//   載っている日へそのまま書くと、ふだんの入れ物に「半端な日」ができて、次の仕分けで保管箱の同じ枠を上書きしうる。
const schedArchTouched = (prev, next, idx0) => {
  const days = schedArchObj(schedArchObj(idx0).days), p = schedArchObj(prev), n = schedArchObj(next), out = [];
  Object.keys(Object.assign({}, p, n)).forEach(dk => { if (days[dk] && p[dk] !== n[dk] && schedArchCanon(p[dk]) !== schedArchCanon(n[dk])) out.push(dk); });
  return out;
};
// ★整備の保管箱の部品：ここまで

if (typeof module !== 'undefined' && module.exports) module.exports = { SCHED_ARCH_DAYS, SCHED_ARCH_MAX, SCHED_ARCH_PART, schedArchBytes, schedArchNum, schedArchYm, schedArchCutoff, schedArchName, schedArchIndexName, schedArchMergeDay, schedArchSafeMerge, schedArchDateNum, schedArchOpenDays, schedArchSplit, schedArchPut, schedArchPull, schedArchView, schedArchCanon, schedArchIdx, schedArchApplyMove, schedArchApplyPull, schedArchTouched };

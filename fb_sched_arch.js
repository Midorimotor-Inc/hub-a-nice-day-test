// fb_sched_arch.js ── 整備の保管箱：PC から「下見つき」で動かす道具（2026-12-02）
//
//   画面の毎朝の自動（fbSchedArchRun）と【同じ部品（sched_arch_core.js）】で、同じことをする。
//   ・最初の1回を、人が見ている所で動かすため（何日・何件が箱へ行くかを、書く前に見られる）
//   ・自動が止まった時に、手で動かすため
//   ・箱から日を戻す（--pull）／いまの様子を見る（--status）
//
//   使い方：
//     node fb_sched_arch.js                 … テスト版の下見（1文字も書かない）
//     node fb_sched_arch.js --write         … テスト版で実際に移す（先に控えを取る。取れなければ移さない）
//     node fb_sched_arch.js --status        … いまの様子（ふだんの入れ物・箱・索引の大きさと日数）だけ見る
//     node fb_sched_arch.js --pull 2026-11-3,2026-11-4 --store sanda [--write]   … 箱から戻す
//     node fb_sched_arch.js --store sanda   … その店だけ
//     node fb_sched_arch.js --today 2026-12-20   … その日をきょうとして数える（下見・検査用）
//     --prod              本番を相手にする（下見は読むだけ）
//     --prod-yes          本番へ実際に書く合図（--write と両方そろって初めて書く）
//   ★お名前・中身は出さない（件数と大きさだけ）。
//   ★1店ぶんの移動は1つのトランザクション＝全部書けるか、1つも書けないか。書いた後に読み返して確かめる。
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');
const C = require('./sched_arch_core.js');
const KEY_FILE = process.env.HUB_FB_KEY || 'C:/Users/A/Documents/Hub重要書類/firebase-admin.json';
const MOD = (() => {
  const cand = [process.env.HUB_FB_MOD, path.join(__dirname, 'node_modules'), path.join(__dirname, '..', '復旧道具', 'node_modules'),
    'C:/Users/A/Documents/Hub重要書類/復旧道具/node_modules', path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify', 'node_modules')].filter(Boolean);
  for (const c of cand) { try { if (fs.existsSync(path.join(c, 'firebase-admin'))) return c; } catch (e) {} }
  console.error('✖ 部品（firebase-admin）が見つかりません'); process.exit(1);
})();
const admin = require(path.join(MOD, 'firebase-admin'));
const has = n => process.argv.indexOf(n) >= 0;
const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const PROD = has('--prod'), PRODYES = has('--prod-yes'), WRITE = has('--write'), STATUS = has('--status');
const PULL = arg('--pull', ''), ONLY = arg('--store', ''), TODAY = arg('--today', '');
const OUT_DIR = arg('--out', 'C:/Users/A/Documents/Hub重要書類/hub-backup');
const STOR = PROD ? 'hub-v8-' : 'hub-v8-dev-';
const stores = ONLY ? [ONLY] : ['honten', 'sanda'];
const NAME = { honten: '本店', sanda: '三田店' };
const today = (() => { if (!TODAY) return new Date(); const p = TODAY.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); })();
const pct = v => (C.schedArchBytes(v) / C.SCHED_ARCH_MAX * 100).toFixed(1) + '%';
const kb = v => Math.round(C.schedArchBytes(v) / 1024) + 'KB';
const cnt = o => Object.keys(o || {}).reduce((n, dk) => n + Object.keys((o || {})[dk] || {}).length, 0);
const abort = m => Object.assign(new Error(m), { hubAbort: true });
// あるのに読めない入れ物は、例外（何も書かせない）。無ければ {}
const strict = (snap, label, arrOk) => {
  if (!snap.exists) return {};
  const v = (snap.data() || {}).v; if (typeof v !== 'string' || v === '' || v === 'null') return {};
  let p = null; try { p = JSON.parse(v); } catch (e) { p = null; }
  if (arrOk && Array.isArray(p)) return {};
  if (!p || typeof p !== 'object' || Array.isArray(p)) throw abort('読めない入れ物があります：' + label);
  return p;
};

(async () => {
  try {
    if (stores.some(s => s !== 'honten' && s !== 'sanda')) throw new Error('--store は honten か sanda です');
    if (PROD && WRITE && !PRODYES) throw new Error('本番へ書くには --prod-yes も付けてください（間違って本番を書き換えないための歯止め）');
    admin.initializeApp({ credential: admin.credential.cert(JSON.parse(fs.readFileSync(KEY_FILE, 'utf8'))) });
    const db = admin.firestore();
    const ref = k => db.collection('kv').doc(STOR + k);
    const ts = () => admin.firestore.FieldValue.serverTimestamp();
    const readMonth = async (tx, st, ym, n) => { const arr = []; for (let i = 1; i <= 50; i++) { const s = await tx.get(ref(C.schedArchName(st, ym, i))); if (!s.exists && i > n) break; arr.push(strict(s, ym + ' の箱')); } return arr; };
    const cutoff = C.schedArchCutoff(today);
    console.log('■ 整備の保管箱（' + (PROD ? '本番' : 'テスト版') + '）　' + (STATUS ? 'いまの様子' : PULL ? '箱から戻す' : '14日より前を箱へ移す') + (WRITE ? '' : (STATUS ? '' : '　【下見・1文字も書きません】')));
    if (!STATUS && !PULL) console.log('  区切りの日：' + cutoff + '（これより前の日を移す。まだ終わっていない日は残す）');

    // ── いまの様子 ──
    const status = async st => {
      const hot = strict(await ref(st + '-sched').get(), 'ふだんの入れ物'), idx = C.schedArchIdx(strict(await ref(C.schedArchIndexName(st)).get(), '索引'));
      console.log('  【' + NAME[st] + '】ふだんの入れ物　' + Object.keys(hot).length + '日・' + cnt(hot) + '件・' + kb(hot) + '（' + pct(hot) + '）　箱にある日 ' + Object.keys(idx.days).length + '日');
      const all = {};
      for (const ym of Object.keys(idx.months).sort()) for (let i = 1; i <= (Number(idx.months[ym]) || 0); i++) {
        const p = strict(await ref(C.schedArchName(st, ym, i)).get(), ym + ' の箱');
        console.log('      箱 ' + C.schedArchName(st, ym, i).padEnd(30) + Object.keys(p).length + '日・' + cnt(p) + '件・' + kb(p) + '（' + pct(p) + '）');
        Object.keys(p).forEach(dk => { all[dk] = C.schedArchMergeDay(all[dk], p[dk]); });
      }
      // 索引と箱が合っているか
      const inBox = Object.keys(all).filter(dk => Object.keys(all[dk] || {}).length).sort(), inIdx = Object.keys(idx.days).sort();
      const both = Object.keys(hot).filter(dk => idx.days[dk]);
      const okIdx = inIdx.every(dk => dk in all) , extra = inBox.filter(dk => !idx.days[dk]);
      console.log('      ' + (okIdx && !extra.length && !both.length ? '✔' : '✖') + ' 索引と箱の中身が合っている' + (okIdx ? '' : '（索引にあるのに箱に無い日があります）') + (extra.length ? '（箱にあるのに索引に無い日 ' + extra.length + '）' : '') + (both.length ? '（★ふだんの入れ物と箱の両方にある日 ' + both.length + '）' : ''));
      return { hot, idx, all, ok: okIdx && !extra.length && !both.length };
    };
    if (STATUS) { let ok = true; for (const st of stores) ok = (await status(st)).ok && ok; process.exit(ok ? 0 : 1); }

    // ── 控え（書く時だけ・先に取る）──
    const backupFirst = () => {
      console.log(''); console.log('── まず、いまの控えを取ります ──');
      try { execFileSync(process.execPath, [path.join(__dirname, 'fb_backup.js')].concat(PROD ? [] : ['--dev']), { stdio: 'inherit' }); }
      catch (e) { throw new Error('控えが取れなかったので、やめました（' + String((e && e.message) || e) + '）'); }
      const s = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'hub-backup-status-' + (PROD ? 'prod' : 'dev') + '.json'), 'utf8'));
      if (!s.ok || !s.file) throw new Error('控えの記録が「取れた」になっていません。やめました');
      console.log('  控え：' + s.file);
    };

    // ── 箱から戻す ──
    if (PULL) {
      if (stores.length !== 1) throw new Error('--pull は --store honten か --store sanda と一緒に使ってください');
      const st = stores[0], dks = PULL.split(',').map(s => s.trim()).filter(Boolean).map(s => { const p = s.split('-').map(Number); return p[0] + '-' + p[1] + '-' + p[2]; });
      const plan = async tx => {
        const idx = C.schedArchIdx(strict(await tx.get(ref(C.schedArchIndexName(st))), '索引'));
        const need = dks.filter(dk => idx.days[dk]); if (!need.length) return null;
        const hot = strict(await tx.get(ref(st + '-sched')), 'ふだんの入れ物'), parts = {};
        for (const dk of need) { const ym = C.schedArchYm(dk); if (!parts[ym]) parts[ym] = await readMonth(tx, st, ym, Number(idx.months[ym]) || 0); }
        const pl = C.schedArchApplyPull(hot, idx, parts, need);
        if (!pl.ok) throw abort(pl.why);
        if (C.schedArchBytes(pl.hot) > C.SCHED_ARCH_MAX * 0.9) throw abort('ふだんの入れ物がいっぱいで戻せません');
        return pl;
      };
      const pre = await db.runTransaction(async tx => plan(tx));
      if (!pre) { console.log('  頼まれた日は、箱にありません（何もしません）。'); process.exit(0); }
      console.log('  【' + NAME[st] + '】戻す日 ' + pre.days + '日・' + pre.moved + '件　→ ふだんの入れ物 ' + pct(pre.hot));
      if (!WRITE) { console.log(''); console.log('  下見なので、何も書いていません。実際に戻すには --write を付けてください。'); process.exit(0); }
      backupFirst();
      await db.runTransaction(async tx => { const pl = await plan(tx); if (!pl) return; pl.write.forEach(w => tx.set(ref(C.schedArchName(st, w[0], w[1])), { v: JSON.stringify(w[2]), u: ts() })); tx.set(ref(C.schedArchIndexName(st)), { v: JSON.stringify(pl.idx), u: ts() }); if (pl.moved) tx.set(ref(st + '-sched'), { v: JSON.stringify(pl.hot), u: ts() }); });
      console.log(''); console.log('  ✔ 戻しました。'); await status(st); process.exit(0);
    }

    // ── 移す ──
    const plan = async (tx, st) => {
      const hs = await tx.get(ref(st + '-sched')); if (!hs.exists) return null;
      const hot = strict(hs, 'ふだんの入れ物'), bands = [];
      for (const k of ['honten-lres', 'sanda-lres', 'rres']) { const lr = strict(await tx.get(ref(k)), k, true); Object.keys(lr).forEach(c => { const b = lr[c]; if (b && typeof b === 'object') Object.keys(b).forEach(x => { if (b[x] && typeof b[x] === 'object') bands.push(b[x]); }); }); }
      const sp = C.schedArchSplit(hot, cutoff, C.schedArchOpenDays(hot, bands, cutoff));
      const idx = C.schedArchIdx(strict(await tx.get(ref(C.schedArchIndexName(st))), '索引')), parts = {};
      for (const ym of Object.keys(sp.move)) parts[ym] = await readMonth(tx, st, ym, Number(idx.months[ym]) || 0);
      const pl = C.schedArchApplyMove(sp, idx, parts);
      if (!pl.ok) throw abort(pl.why);
      return { hot, sp, pl, oldParts: parts };
    };
    const show = (st, r) => {
      if (!r) { console.log('  【' + NAME[st] + '】ふだんの入れ物がまだありません。'); return; }
      console.log('  【' + NAME[st] + '】いま ' + Object.keys(r.hot).length + '日・' + cnt(r.hot) + '件・' + kb(r.hot) + '（' + pct(r.hot) + '）');
      console.log('      移す　' + r.sp.days + '日・' + r.sp.slots + '件　／　古い日だが「まだ終わっていない」ので残す ' + r.sp.held + '日');
      console.log('      移した後のふだんの入れ物　' + Object.keys(r.pl.keep).length + '日・' + cnt(r.pl.keep) + '件・' + kb(r.pl.keep) + '（' + pct(r.pl.keep) + '）');
      r.pl.write.forEach(w => console.log('      書く箱 ' + C.schedArchName(st, w[0], w[1]).padEnd(30) + Object.keys(w[2]).length + '日・' + cnt(w[2]) + '件・' + kb(w[2]) + '（' + pct(w[2]) + '）'));
      // 1件も失わないか（重ね直すと、移す前とまったく同じ）
      const flat = {}; Object.keys(r.pl.parts).forEach(ym => r.pl.parts[ym].forEach(p => Object.keys(p).forEach(dk => { flat[dk] = C.schedArchMergeDay(flat[dk], p[dk]); })));
      const oldFlat = {}; Object.keys(r.oldParts).forEach(ym => r.oldParts[ym].forEach(p => Object.keys(p).forEach(dk => { oldFlat[dk] = C.schedArchMergeDay(oldFlat[dk], p[dk]); })));
      const same = C.schedArchCanon(C.schedArchView(r.pl.keep, flat)) === C.schedArchCanon(C.schedArchView(r.hot, oldFlat));
      console.log('      ' + (same ? '✔' : '✖') + ' 重ね直すと、移す前とまったく同じ（1件も失わない）');
      return same;
    };
    let allOk = true, any = 0;
    for (const st of stores) { const r = await db.runTransaction(async tx => plan(tx, st)); const ok = show(st, r); if (r) { any += r.sp.days; if (ok === false) allOk = false; } }
    if (!allOk) throw new Error('確かめに合わない所があります。移しません。');
    if (!any) { console.log(''); console.log('  移す日はありません。'); process.exit(0); }
    if (!WRITE) { console.log(''); console.log('  下見なので、何も書いていません。実際に移すには --write を付けてください' + (PROD ? '（本番なので --prod-yes も）' : '') + '。'); process.exit(0); }
    backupFirst();
    console.log(''); console.log('── 移します ──');
    for (const st of stores) {
      let done = null;
      await db.runTransaction(async tx => {
        done = null; const r = await plan(tx, st); if (!r || !r.sp.days) return;
        r.pl.write.forEach(w => tx.set(ref(C.schedArchName(st, w[0], w[1])), { v: JSON.stringify(w[2]), u: ts() }));
        tx.set(ref(C.schedArchIndexName(st)), { v: JSON.stringify(r.pl.idx), u: ts() });
        tx.set(ref(st + '-sched'), { v: JSON.stringify(r.pl.keep), u: ts() });
        done = r;
      });
      if (!done) { console.log('  【' + NAME[st] + '】移す日はありませんでした。'); continue; }
      // 読み返して確かめる
      const back = await status(st);
      const want = C.schedArchCanon(C.schedArchView(done.hot, (() => { const o = {}; Object.keys(done.oldParts).forEach(ym => done.oldParts[ym].forEach(p => Object.keys(p).forEach(dk => { o[dk] = C.schedArchMergeDay(o[dk], p[dk]); }))); return o; })()));
      const got = C.schedArchCanon(C.schedArchView(back.hot, back.all));
      // ほかの月の箱（今回は触っていない月）も back.all に入るので、比べるのは「移す前にあった日」だけにする
      const wantObj = JSON.parse(want), gotObj = JSON.parse(got);
      const same = Object.keys(wantObj).every(dk => C.schedArchCanon(wantObj[dk]) === C.schedArchCanon(gotObj[dk]));
      console.log('      ' + (same && back.ok ? '✔ 読み返して確かめました：移す前の ' + Object.keys(wantObj).length + '日ぶんが、1件も欠けずにそろっています' : '✖ 読み返したら合いません。控えから戻すことを考えてください'));
      if (!same || !back.ok) allOk = false;
    }
    process.exit(allOk ? 0 : 1);
  } catch (e) {
    console.error(''); console.error('✖ ' + String((e && e.message) || e));
    process.exit(1);
  }
})();

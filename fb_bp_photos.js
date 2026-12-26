// fb_bp_photos.js ── 鈑金の管理表の「事故の写真」の控え（v3.181.0・2026-12-26）
//   写真（kv の {接頭辞}vehdoc-bp<番号>-index ／ -chunk-0）は、毎日の控え（hub-backup-*.json）にも、Hub の中の時点保存にも入れない。
//   （どちらも毎回まるごと写すので、写真を入れると増え方が何十倍になる。写真は1回保存したら変わらない）
//   代わりに、ここで【まだ控えていない写真だけ】を1枚ずつファイルに保存する。
//
//   置き場所：<控えの置き場所>/photos-prod（テスト版は photos-dev）
//     <番号>.json … 戻す時に使う（索引と写真の、保存してあるままの字）
//     <番号>.jpg  … 人が見るための写真（同じ中身）
//     <番号>.gone … 控える前に Hub で外された写真の印（毎回 読みに行かないため）
//   ★Hub で外した写真も、控えのファイルは消さない（控えは残す）。
//
//   使い方：
//     fb_backup.js が毎回 自動で呼ぶ（backupPhotos）
//     node fb_bp_photos.js [--dev]            … 手で控えを取る（Firestore は読むだけ）
//     node fb_bp_photos.js --status [--dev]   … 数を見るだけ（ファイルは書かない）
//     node fb_bp_photos.js --restore [--dev]  … 下見：控えにあって Hub に無い写真を数える（読むだけ）
//     node fb_bp_photos.js --restore --write --dev            … テスト版へ書き戻す
//     node fb_bp_photos.js --restore --write --prod-yes       … 本番へ書き戻す（★承認をもらってから）
//       ・書き戻すのは「Hub に無い写真」だけ。今ある写真は上書きしない。予約の行（どの車の写真か）には触らない。
const fs = require('fs'), path = require('path');

const pidOf = (id, prefix) => { const m = /^vehdoc-bp(p[0-9a-z]{6,24})-(index|chunk-0)$/.exec(String(id).slice(prefix.length)); return (String(id).indexOf(prefix) === 0 && m) ? [m[1], m[2]] : null; };
const isJpeg = v => { try { const s = JSON.parse(v); return typeof s === 'string' && s.indexOf('data:image/jpeg;base64,') === 0 ? s : ''; } catch (e) { return ''; } };
const live = v => typeof v === 'string' && v && v !== 'null';

// 写真のキーの名前だけを読む（中身は下ろさない）。返す：{ 番号: {index:true, chunk:true} }
const listPhotos = async (admin, db, prefix) => {
  const FP = admin.firestore.FieldPath.documentId(), lo = prefix + 'vehdoc-bp';
  const q = await db.collection('kv').where(FP, '>=', lo).where(FP, '<', lo + '\uf8ff').select().get();
  const by = {}; let docs = 0;
  q.forEach(d => { docs++; const p = pidOf(d.id, prefix); if (!p) return; (by[p[0]] = by[p[0]] || {})[p[1] === 'index' ? 'index' : 'chunk'] = true; });
  return { by, docs };
};
const readPhoto = async (db, prefix, pid) => {
  const [a, b] = await db.getAll(db.collection('kv').doc(prefix + 'vehdoc-bp' + pid + '-index'), db.collection('kv').doc(prefix + 'vehdoc-bp' + pid + '-chunk-0'));
  const v = s => (s && s.exists) ? (s.data() || {}).v : undefined;
  return { index: v(a), chunk: v(b) };
};

// まだ控えていない写真だけを保存する。Firestore には書かない
//   opt：{ prefix, dir（置き場所）, mirror（写し先・空なら写さない）, dry }
const backupPhotos = async (admin, db, opt) => {
  const prefix = opt.prefix, dir = opt.dir, res = { ok: false, 写真: 0, 新しく控えた: 0, 控え済み: 0, 外した印: 0, 途中: 0, 失敗: 0, バイト: 0, 写し: '', error: '' };
  try {
    const { by, docs } = await listPhotos(admin, db, prefix);
    res.キーの数 = docs;
    const pids = Object.keys(by).sort();
    if (!opt.dry && pids.length) fs.mkdirSync(dir, { recursive: true });
    const has = f => { try { return fs.existsSync(path.join(dir, f)); } catch (e) { return false; } };
    for (const pid of pids) {
      if (has(pid + '.json')) { res.控え済み++; res.写真++; continue; }
      if (has(pid + '.gone')) { res.外した印++; continue; }
      let got; try { got = await readPhoto(db, prefix, pid); } catch (e) { res.失敗++; res.error = String((e && e.message) || e); continue; }
      const okI = live(got.index), okC = live(got.chunk);
      if (!okI && !okC) { res.外した印++; if (!opt.dry) { try { fs.writeFileSync(path.join(dir, pid + '.gone'), ''); } catch (e) {} } continue; }
      if (!okI || !okC) { res.途中++; continue; }                       // 保存の途中（片方だけ）＝次の回にもう一度見る
      const pic = isJpeg(got.chunk);
      if (!pic) { res.失敗++; res.error = '写真の形でない：' + pid; continue; }
      res.写真++;
      if (opt.dry) { res.新しく控えた++; continue; }
      try {
        const body = JSON.stringify({ これは何: 'Hub 鈑金の管理表の事故の写真（1枚）。戻す時は node fb_bp_photos.js --restore', 接頭辞: prefix, 番号: pid, 控えた日時: new Date().toISOString(), index: got.index, chunk: got.chunk });
        const f = path.join(dir, pid + '.json'), tmp = f + '.tmp';
        fs.writeFileSync(tmp, body); fs.renameSync(tmp, f);
        const back = JSON.parse(fs.readFileSync(f, 'utf8'));              // 書けたものを読み直して確かめる
        if (back.chunk !== got.chunk || back.index !== got.index) throw new Error('書いた控えを読み直したら中身が合いません');
        try { fs.writeFileSync(path.join(dir, pid + '.jpg'), Buffer.from(pic.slice(pic.indexOf(',') + 1), 'base64')); } catch (e) {}
        res.新しく控えた++;
      } catch (e) { res.失敗++; res.error = String((e && e.message) || e); }
    }
    // 置き場所の大きさ（戻す時に使う .json の合計）
    try { if (fs.existsSync(dir)) fs.readdirSync(dir).forEach(f => { if (/\.json$/.test(f)) res.バイト += fs.statSync(path.join(dir, f)).size; }); } catch (e) {}
    // 写し（Google ドライブ）：まだ無いファイルだけ写す
    if (opt.mirror && !opt.dry && fs.existsSync(dir)) {
      try {
        const md = path.join(opt.mirror, path.basename(dir)); fs.mkdirSync(md, { recursive: true });
        let n = 0;
        fs.readdirSync(dir).forEach(f => { if (!/\.(json|jpg|gone)$/.test(f)) return; const to = path.join(md, f); if (fs.existsSync(to)) return;
          const t2 = to + '.tmp'; fs.copyFileSync(path.join(dir, f), t2); fs.renameSync(t2, to); n++; });
        res.写し = 'OK' + (n ? '（' + n + '個）' : '');
      } catch (e) { res.写し = 'NG ' + String((e && e.message) || e); }
    }
    res.ok = res.失敗 === 0;
  } catch (e) { res.error = String((e && e.message) || e); }
  return res;
};
const line = r => '写真:' + (r.ok ? 'OK' : 'NG') + ' ' + r.写真 + '枚' + (r.新しく控えた ? '（新しく ' + r.新しく控えた + '枚）' : '') + (r.途中 ? '・途中 ' + r.途中 : '') + (r.失敗 ? '・失敗 ' + r.失敗 + ' ' + r.error : (r.error ? ' ' + r.error : '')) + (r.写し && r.写し.indexOf('NG') === 0 ? '・写し ' + r.写し : '');

module.exports = { backupPhotos, listPhotos, pidOf, line };

// ── 手で動かす時 ──
if (require.main === module) {
  const has = n => process.argv.indexOf(n) >= 0;
  const arg = (name, def) => { const i = process.argv.indexOf(name); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : def; };
  const DEV = has('--dev'), STATUS = has('--status'), RESTORE = has('--restore'), WRITE = has('--write'), PROD_YES = has('--prod-yes');
  const PREFIX = DEV ? 'hub-v8-dev-' : 'hub-v8-', ENVNAME = DEV ? 'テスト版' : '本番';
  const OUT_DIR = arg('--out', 'C:/Users/A/Documents/Hub重要書類/hub-backup'), DIR = path.join(OUT_DIR, 'photos-' + (DEV ? 'dev' : 'prod'));
  const KEY_FILE = process.env.HUB_FB_KEY || 'C:/Users/A/Documents/Hub重要書類/firebase-admin.json';
  const MOD = [process.env.HUB_FB_MOD, path.join(__dirname, 'node_modules'), path.join(__dirname, '..', '復旧道具', 'node_modules'),
    'C:/Users/A/Documents/Hub重要書類/復旧道具/node_modules', path.join(process.env.LOCALAPPDATA || '', 'Temp', 'hub-verify', 'node_modules')]
    .filter(Boolean).find(c => { try { return fs.existsSync(path.join(c, 'firebase-admin')); } catch (e) { return false; } });
  if (!MOD) { console.error('✖ 復旧の部品（firebase-admin）が見つかりません。'); process.exit(1); }
  const admin = require(path.join(MOD, 'firebase-admin'));
  const mb = n => (n / 1024 / 1024).toFixed(2) + 'MB';
  (async () => {
    admin.initializeApp({ credential: admin.credential.cert(JSON.parse(fs.readFileSync(KEY_FILE, 'utf8'))) });
    const db = admin.firestore();
    if (!RESTORE) {
      // 控えを取る／数を見る＝読むだけ。書き込みの入口を塞いでおく
      for (const m of ['set', 'update', 'delete', 'create']) admin.firestore.DocumentReference.prototype[m] = function () { throw new Error('この道具は読むだけです（' + m + ' は使えません）'); };
      console.log('── ' + ENVNAME + ' の事故の写真の控え' + (STATUS ? '（数を見るだけ）' : '') + ' ──');
      const r = await backupPhotos(admin, db, { prefix: PREFIX, dir: DIR, dry: STATUS });
      console.log('  写真　' + r.写真 + ' 枚（Hub のキー ' + (r.キーの数 || 0) + ' 個）');
      console.log('  ' + (STATUS ? 'まだ控えていない' : '新しく控えた') + '　' + r.新しく控えた + ' 枚 ／ 控え済み ' + r.控え済み + ' 枚 ／ 外した印 ' + r.外した印 + ' ／ 保存の途中 ' + r.途中 + ' ／ 失敗 ' + r.失敗);
      console.log('  置き場所　' + DIR + '（' + mb(r.バイト) + '）');
      if (r.error) console.log('  ⚠ ' + r.error);
      process.exit(r.ok ? 0 : 1);
    }
    // ── 戻す ──
    console.log('── ' + ENVNAME + ' へ、控えの写真を戻します' + (WRITE ? '' : '（下見・書きません）') + ' ──');
    if (WRITE && !DEV && !PROD_YES) { console.error('✖ 本番へ書く時は --prod-yes も付けてください（承認をもらってから）。'); process.exit(1); }
    const files = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter(f => /^p[0-9a-z]{6,24}\.json$/.test(f)).sort() : [];
    let miss = 0, same = 0, wrote = 0, bad = 0;
    for (const f of files) {
      let j; try { j = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); } catch (e) { bad++; continue; }
      const pid = f.replace(/\.json$/, '');
      if (j.接頭辞 !== PREFIX || j.番号 !== pid || !live(j.index) || !isJpeg(j.chunk)) { bad++; continue; }
      const ri = db.collection('kv').doc(PREFIX + 'vehdoc-bp' + pid + '-index'), rc = db.collection('kv').doc(PREFIX + 'vehdoc-bp' + pid + '-chunk-0');
      const [a, b] = await db.getAll(ri, rc);
      const va = a.exists ? (a.data() || {}).v : undefined, vb = b.exists ? (b.data() || {}).v : undefined;
      if (live(va) && live(vb)) { same++; continue; }                    // Hub にある＝上書きしない
      miss++;
      if (!WRITE) continue;
      const u = admin.firestore.FieldValue.serverTimestamp(), bt = db.batch();
      bt.set(rc, { v: j.chunk, u }); bt.set(ri, { v: j.index, u }); await bt.commit();
      const [a2, b2] = await db.getAll(ri, rc);
      if ((a2.data() || {}).v === j.index && (b2.data() || {}).v === j.chunk) wrote++; else { bad++; console.log('  ✖ 読み返しが合いません：' + pid); }
    }
    console.log('  控えの写真　' + files.length + ' 枚 ／ Hub にある ' + same + ' 枚 ／ Hub に無い ' + miss + ' 枚' + (WRITE ? ' → 戻した ' + wrote + ' 枚' : '') + (bad ? ' ／ 読めない控え ' + bad : ''));
    if (!WRITE && miss) console.log('  ※外した写真も「Hub に無い」に数えます。戻した写真が管理表に出るのは、予約の行にその番号が残っている車だけです。');
    process.exit(bad ? 1 : 0);
  })().catch(e => { console.error('✖ ' + ((e && e.message) || e)); process.exit(1); });
}

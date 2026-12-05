// Phase 14 (pièces jointes) : réception en flux sur un vrai serveur HTTP (sans base) — type réel, contrat, plafonds, nettoyage des fichiers refusés.
const assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), A = require('../server/services/attachments'), Ft = require('../server/services/features');
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const SLUG = 'testslug' + crypto.randomBytes(3).toString('hex'), DIR = path.join(A.UP, 'messaging', SLUG);
const files = () => { const out = []; const walk = (d) => { if (!fs.existsSync(d)) return; for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(path.join(d, e.name)) : out.push(path.join(d, e.name)); }; walk(DIR); return out; };
const png = (n) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(n)]), mp4 = (n) => Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom', 'latin1'), Buffer.alloc(n)]);
const server = http.createServer(async (req, res) => { try { const f = Ft.resolve(JSON.parse(req.headers['x-features'] || '{}')); const m = await A.storeUpload(req, { slug: SLUG, features: f, name: decodeURIComponent(req.headers['x-file-name'] || '') }); res.end(JSON.stringify(m)); } catch (e) { res.setHeader('Connection', 'close'); res.statusCode = e.status || 500; res.end(JSON.stringify({ error: e.message, code: e.code })); } });
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`;
  const up = async (body, name, features = {}) => { const r = await fetch(base, { method: 'POST', headers: { 'x-file-name': encodeURIComponent(name), 'x-features': JSON.stringify(features), 'content-type': 'application/octet-stream' }, body }); return { status: r.status, body: await r.json() }; };
  try {
    await T('photo : enregistrée sous un nom aléatoire, type détecté, empreinte exacte, droits restreints', async () => {
      const b = png(5000), r = await up(b, 'Ma photo é.png'); assert.strictEqual(r.status, 200, JSON.stringify(r.body)); assert.strictEqual(r.body.kind, 'image'); assert.strictEqual(r.body.mime, 'image/png'); assert.strictEqual(r.body.size, b.length); assert.strictEqual(r.body.name, 'Ma photo é.png');
      assert.strictEqual(r.body.sha256, crypto.createHash('sha256').update(b).digest('hex')); assert.ok(/^messaging[\\/]/.test(r.body.path) && /[0-9a-f]{32}\.png$/.test(r.body.path), 'nom aléatoire, jamais le nom envoyé'); assert.ok(fs.readFileSync(A.absPath(r.body.path)).equals(b));
    });
    await T('le navigateur ment : un exécutable nommé .jpg ou .exe est refusé et rien n\'est écrit', async () => {
      const before = files().length; const a = await up(Buffer.concat([Buffer.from('MZ'), Buffer.alloc(100)]), 'photo.jpg'), b = await up(png(100), 'setup.exe'), c = await up(Buffer.from('<svg onload=alert(1)/>'), 'logo.svg');
      for (const r of [a, b, c]) assert.strictEqual(r.status, 400, JSON.stringify(r.body)); assert.strictEqual(files().length, before, 'aucun fichier résiduel');
    });
    await T('contrat : vidéo désactivée -> 403 « video_desactivee » sans écriture ; activée -> acceptée ; pièces jointes désactivées -> 403', async () => {
      const before = files().length, v = mp4(3000), off = await up(v, 'cours.mp4'); assert.strictEqual(off.status, 403); assert.strictEqual(off.body.code, 'video_desactivee'); assert.strictEqual(files().length, before);
      const on = await up(v, 'cours.mp4', { messaging_video: true }); assert.strictEqual(on.status, 200, JSON.stringify(on.body)); assert.strictEqual(on.body.kind, 'video'); assert.strictEqual(on.body.mime, 'video/mp4');
      const none = await up(png(100), 'a.png', { messaging_attachments: false }); assert.strictEqual(none.status, 403); assert.strictEqual(none.body.code, 'pieces_jointes_desactivees');
    });
    await T('plafonds : photo > 10 Mo et vidéo > limite du contrat refusées en cours de réception, fichier partiel supprimé', async () => {
      const before = files().length; const big = await up(png(10 * 1048576 + 10), 'grosse.png'); assert.strictEqual(big.status, 413, JSON.stringify(big.body));
      const vid = await up(mp4(2 * 1048576), 'film.mp4', { messaging_video: true, messaging_video_max_mb: 1 }); assert.strictEqual(vid.status, 413); assert.strictEqual(files().length, before, 'aucun fichier partiel conservé');
      const okv = await up(mp4(900 * 1024), 'court.mp4', { messaging_video: true, messaging_video_max_mb: 1 }); assert.strictEqual(okv.status, 200);
    });
    await T('envoi par morceaux : fichier de plusieurs mégaoctets reçu intact (flux, tampon mémoire non nécessaire)', async () => {
      const b = png(6 * 1048576), r = await up(b, 'poster.png'); assert.strictEqual(r.status, 200); assert.strictEqual(r.body.size, b.length); assert.strictEqual(r.body.sha256, crypto.createHash('sha256').update(b).digest('hex'));
    });
    await T('cas limites : fichier vide, trop court, nom malveillant neutralisé, chemin enregistré toujours dans le dossier d\'envois', async () => {
      assert.strictEqual((await up(Buffer.alloc(0), 'vide.png')).status, 400); assert.strictEqual((await up(Buffer.from([1, 2]), 'x.png')).status, 400);
      const r = await up(png(100), '../../../etc/passwd.png'); assert.strictEqual(r.status, 200); assert.strictEqual(r.body.name, 'passwd.png'); assert.ok(A.absPath(r.body.path).startsWith(A.UP + path.sep));
      assert.throws(() => A.absPath('../../etc/passwd'), /Chemin invalide/); assert.throws(() => A.absPath('..'), /Chemin invalide/);
    });
    await T('en-tête Content-Length supérieur au maximum du contrat refusé immédiatement (413)', async () => {
      const r = await new Promise((res) => { const q = http.request(base, { method: 'POST', headers: { 'content-length': String(300 * 1048576), 'x-file-name': 'x.png', 'x-features': '{}' } }, (rs) => { let d = ''; rs.on('data', (c) => (d += c)); rs.on('end', () => res({ status: rs.statusCode, body: JSON.parse(d) })); }); q.on('error', () => res({ status: 'coupé' })); q.write(Buffer.alloc(10)); q.end(); setTimeout(() => { q.destroy(); }, 1500); });
      assert.ok(r.status === 413 || r.status === 'coupé', String(r.status));
    });
  } finally { server.closeAllConnections?.(); server.close(); fs.rmSync(DIR, { recursive: true, force: true }); }
  console.log(`\n${ok} réussis, ${ko} échoués`); process.exit(ko ? 1 : 0);
})();

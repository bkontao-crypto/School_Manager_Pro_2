// Phase 14 (pièces jointes) : détection réelle du type, limites, contrats (vidéo désactivée), noms sûrs, liens signés, fonctionnalités par contrat. Sans base.
const assert = require('assert'), F = require('../server/services/files-calc'), Ft = require('../server/services/features');
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const buf = (...parts) => Buffer.concat(parts.map((p) => (Buffer.isBuffer(p) ? p : Buffer.from(p, 'latin1'))));
const ftyp = (brand) => buf(Buffer.from([0, 0, 0, 0x18]), 'ftyp', brand, Buffer.alloc(12));
const png = buf(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)), jpg = buf(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(20));
(async () => {
  await T('images : JPEG, PNG, GIF, WebP reconnus par le contenu', () => {
    assert.deepStrictEqual(F.sniff(jpg, 'a.jpg'), { kind: 'image', mime: 'image/jpeg', ext: 'jpg' }); assert.strictEqual(F.sniff(png, 'x.bin').mime, 'image/png'); assert.strictEqual(F.sniff(buf('GIF89a', Buffer.alloc(10)), 'a.gif').mime, 'image/gif'); assert.strictEqual(F.sniff(buf('RIFF', Buffer.alloc(4), 'WEBP', Buffer.alloc(8)), 'a.webp').mime, 'image/webp');
  });
  await T('vidéos : MP4, MOV, WebM reconnus ; HEIC refusé avec un message clair ; audio traité comme document', () => {
    assert.strictEqual(F.sniff(ftyp('isom'), 'v.mp4').kind, 'video'); assert.strictEqual(F.sniff(ftyp('mp42'), 'v.mp4').mime, 'video/mp4'); assert.strictEqual(F.sniff(ftyp('qt  '), 'v.mov').mime, 'video/quicktime'); assert.strictEqual(F.sniff(buf(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(10)), 'v.webm').mime, 'video/webm');
    assert.throws(() => F.sniff(ftyp('heic'), 'p.heic'), /HEIC/); assert.strictEqual(F.sniff(ftyp('M4A '), 'a.m4a').kind, 'file');
  });
  await T('documents : PDF, Office (zip + extension), ancien Office, texte, zip', () => {
    assert.strictEqual(F.sniff(buf('%PDF-1.7', Buffer.alloc(8)), 'c.pdf').mime, 'application/pdf'); const zip = buf(Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(20));
    assert.strictEqual(F.sniff(zip, 'note.docx').ext, 'docx'); assert.strictEqual(F.sniff(zip, 'a.zip').mime, 'application/zip'); assert.throws(() => F.sniff(zip, 'inconnu.bin'), /non reconnu/);
    assert.strictEqual(F.sniff(buf(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]), Buffer.alloc(20)), 'old.xls').mime, 'application/vnd.ms-excel'); assert.strictEqual(F.sniff(Buffer.from('Nom;Note\nA;12\n'), 'notes.csv').mime, 'text/csv'); assert.throws(() => F.sniff(Buffer.from([65, 0, 66, 0, 67, 0]), 'x.txt'), /texte invalide/);
  });
  await T('sécurité : exécutables, HTML, SVG refusés ; faux .jpg qui est un exécutable refusé ; contenu inconnu refusé', () => {
    for (const n of ['virus.exe', 'page.html', 'logo.svg', 'run.sh', 'x.js', 'a.PHP']) assert.throws(() => F.sniff(png, n), /non autorisé/, n);
    assert.throws(() => F.sniff(buf('MZ', Buffer.alloc(30)), 'photo.jpg'), /non autorisé/, 'contenu exécutable déguisé'); assert.throws(() => F.sniff(Buffer.from([1, 2]), 'a.jpg'), /vide/);
    assert.strictEqual(F.sniff(buf('<script>alert(1)</script>'), 'note.txt').mime, 'text/plain', 'du texte reste du texte : servi en text/plain, nosniff, en téléchargement');
  });
  await T('noms : chemins, caractères de contrôle et longueur neutralisés, extension conservée', () => {
    assert.strictEqual(F.safeName('../../etc/passwd'), 'passwd'); assert.strictEqual(F.safeName('C:\\Users\\x\\Bulletin 6e.pdf'), 'Bulletin 6e.pdf'); assert.strictEqual(F.safeName('a\u0000b\nc.png'), 'abc.png'); assert.strictEqual(F.safeName('   '), 'fichier'); assert.strictEqual(F.safeName('..'), 'fichier');
    const long = F.safeName('x'.repeat(300) + '.pdf'); assert.strictEqual(long.length, 120); assert.ok(long.endsWith('.pdf'));
  });
  await T('contrat : vidéo désactivée -> 403 « video_desactivee » ; pièces jointes désactivées -> 403 ; autorisées sinon', () => {
    const on = Ft.resolve({ messaging_video: true }), off = Ft.resolve({}), none = Ft.resolve({ messaging_attachments: false });
    assert.throws(() => F.checkAllowed('video', 1000, off), (e) => e.status === 403 && e.code === 'video_desactivee'); assert.doesNotThrow(() => F.checkAllowed('video', 1000, on)); assert.doesNotThrow(() => F.checkAllowed('image', 1000, off));
    assert.throws(() => F.checkAllowed('image', 1000, none), (e) => e.status === 403 && e.code === 'pieces_jointes_desactivees'); assert.throws(() => F.checkAllowed('file', 1000, none), (e) => e.code === 'pieces_jointes_desactivees');
  });
  await T('limites : 10 Mo photo, 20 Mo document, vidéo selon le contrat (défaut 50 Mo), 413 au-delà', () => {
    const f = Ft.resolve({ messaging_video: true, messaging_video_max_mb: 5 }); assert.strictEqual(F.maxBytes('image', f), 10 * 1048576); assert.strictEqual(F.maxBytes('file', f), 20 * 1048576); assert.strictEqual(F.maxBytes('video', f), 5 * 1048576);
    assert.doesNotThrow(() => F.checkAllowed('video', 5 * 1048576, f)); assert.throws(() => F.checkAllowed('video', 5 * 1048576 + 1, f), (e) => e.status === 413); assert.throws(() => F.checkAllowed('image', 10 * 1048576 + 1, f), (e) => e.status === 413); assert.strictEqual(F.maxBytes('video', Ft.resolve({ messaging_video: true })), 50 * 1048576);
  });
  await T('liens signés : valides, expirés, falsifiés (autre pièce, autre établissement, autre échéance)', () => {
    const exp = Math.floor(Date.now() / 1000) + 3600, s = F.signLink('secret', 'ecole1', 42, exp);
    assert.ok(F.verifyLink('secret', 'ecole1', 42, exp, s)); assert.ok(!F.verifyLink('secret', 'ecole1', 43, exp, s), 'autre pièce'); assert.ok(!F.verifyLink('secret', 'ecole2', 42, exp, s), 'autre établissement'); assert.ok(!F.verifyLink('secret', 'ecole1', 42, exp + 1, s), 'échéance modifiée');
    assert.ok(!F.verifyLink('autre', 'ecole1', 42, exp, s), 'autre secret'); const past = Math.floor(Date.now() / 1000) - 5; assert.ok(!F.verifyLink('secret', 'ecole1', 42, past, F.signLink('secret', 'ecole1', 42, past)), 'expiré'); assert.ok(!F.verifyLink('secret', 'ecole1', 42, 'x', 'y')); assert.ok(!F.verifyLink('secret', 'ecole1', 42, exp, ''));
  });
  await T('fonctionnalités du contrat : défauts (vidéo désactivée), validation, cohérence vidéo/pièces jointes, installation unique', () => {
    assert.deepStrictEqual(Ft.resolve(undefined), { messaging_attachments: true, messaging_video: false, messaging_video_max_mb: 50, ai_assistant: false }); assert.strictEqual(Ft.resolve(undefined).ai_assistant, false, 'IA externe désactivée par défaut (art. 8, 40, 74)'); assert.deepStrictEqual(Ft.normalize({ messaging_video: true, messaging_video_max_mb: 100 }), { messaging_video: true, messaging_video_max_mb: 100 }); assert.deepStrictEqual(Ft.normalize(undefined), {});
    for (const bad of [{ inconnue: true }, { messaging_video: 'oui' }, { messaging_video_max_mb: 0 }, { messaging_video_max_mb: 201 }, { messaging_video_max_mb: 1.5 }, [], 'x', { messaging_attachments: false, messaging_video: true }]) assert.throws(() => Ft.normalize(bad), (e) => e.status === 400, JSON.stringify(bad));
    assert.strictEqual(Ft.resolve({ messaging_video: 'corrompu', messaging_video_max_mb: -5 }).messaging_video, false, 'valeur stockée invalide ignorée'); assert.strictEqual(Ft.single({}).messaging_video, true); assert.strictEqual(Ft.single({ FEATURE_MESSAGING_VIDEO: '0' }).messaging_video, false);
  });
  console.log(`\n${ok} réussis, ${ko} échoués`); process.exit(ko ? 1 : 0);
})();

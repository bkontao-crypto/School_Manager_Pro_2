// Bannière : routes via le harnais (fichiers dans un dossier temporaire, aucune base).
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'smp-banner-')); process.env.SMP_UPLOADS_DIR = tmp;
const H = require('./helpers/route-harness'); const settings = require('../server/routes/settings');
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (e) { ko++; console.log('  KO  ' + n + ' — ' + (e.message || e)); } };
const rows = (r) => ({ rows: r, rowCount: r.length }), P = new Proxy(new Set(), { get: (t, k) => (k === 'has' ? () => true : t[k]) }), admin = { id: 1, role: 'administrateur', scope: 'all', perms: P }, noPerm = { ...admin, perms: { has: () => false } };
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]), JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 2)]);
const has = (log, re) => log.some((l) => re.test(l[0]));
(async () => {
  await T('droits : seul users.manage modifie la bannière, son image et le logo ; la lecture est ouverte à tout compte connecté', async () => {
    H.setup([]); for (const [m, u, b] of [['put', '/banner', { title: 'x' }], ['put', '/banner-image', PNG], ['delete', '/banner-image'], ['put', '/logo', JPG], ['put', '/', { school_name: 'x' }]]) assert.strictEqual((await H.call(settings, m, u, { body: b, user: noPerm })).status, 403, m + ' ' + u);
    H.setup([[/FROM settings$/, rows([{ key: 'school_name', value: 'École X' }, { key: 'banner_title', value: 'Bienvenue' }])]]); const r = await H.call(settings, 'get', '/', { user: noPerm }); assert.strictEqual(r.status, 200); assert.strictEqual(r.body.banner.title, 'Bienvenue'); assert.strictEqual(r.body.banner.overlay, 35); assert.strictEqual(r.body.school_name, 'École X');
  });
  await T('réglages : enregistrés par clé « banner_* » dans une transaction auditée ; renvoie la bannière complète', async () => {
    const log = H.setup([[/FROM settings WHERE key LIKE/, rows([{ key: 'banner_title', value: 'Station Halimatou' }, { key: 'banner_cta_label', value: 'Accéder aux ventes' }, { key: 'banner_cta_link', value: '#/finance' }])]]);
    const r = await H.call(settings, 'put', '/banner', { body: { title: ' Station Halimatou ', cta_label: 'Accéder aux ventes', cta_link: '#/finance', overlay: 50 }, user: admin }); assert.strictEqual(r.status, 200); assert.strictEqual(r.body.cta_link, '#/finance');
    assert.deepStrictEqual(log.filter((l) => /INSERT INTO settings/.test(l[0])).map((l) => l[1]), [['banner_title', 'Station Halimatou'], ['banner_cta_label', 'Accéder aux ventes'], ['banner_cta_link', '#/finance'], ['banner_overlay', '50']]); assert.ok(log.some((l) => l[0] === 'COMMIT') && has(log, /INTO audit_logs/));
    for (const b of [{}, { cta_link: 'javascript:alert(1)', cta_label: 'x' }, { overlay: 200 }, { pirate: 1 }]) { H.setup([]); assert.strictEqual((await H.call(settings, 'put', '/banner', { body: b, user: admin })).status, 400, JSON.stringify(b)); }
  });
  await T('image : PNG enregistré (type réel vérifié), ancienne image d\'un autre format supprimée, version enregistrée, audit sans contenu', async () => {
    let log = H.setup([]); let r = await H.call(settings, 'put', '/banner-image', { body: JPG, user: admin }); assert.strictEqual(r.status, 200); assert.ok(fs.existsSync(path.join(tmp, 'school/banner.jpg')));
    log = H.setup([]); r = await H.call(settings, 'put', '/banner-image', { body: PNG, user: admin }); assert.strictEqual(r.status, 200); assert.strictEqual(r.body.image.ext, 'png'); assert.ok(fs.existsSync(path.join(tmp, 'school/banner.png')) && !fs.existsSync(path.join(tmp, 'school/banner.jpg')), 'une seule image à la fois');
    assert.deepStrictEqual(log.filter((l) => /INSERT INTO settings/.test(l[0])).map((l) => l[1][0]), ['banner_image_ext', 'banner_image_v']); assert.ok(!JSON.stringify(log.filter((l) => /audit_logs/.test(l[0]))).includes('\u0001\u0001'));
    assert.ok(fs.readdirSync(path.join(tmp, 'school')).every((f) => !f.endsWith('.tmp')), 'aucun fichier temporaire');
  });
  await T('image refusée : SVG (script), GIF, texte, vide, trop lourde (413) ; rien n\'est écrit', async () => {
    const before = fs.readdirSync(path.join(tmp, 'school')).sort().join(); for (const [b, code] of [[Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), 400], [Buffer.from('GIF89a' + 'x'.repeat(40)), 400], [Buffer.from('juste du texte, pas une image'), 400], [Buffer.alloc(0), 400], [Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]), 413]]) { H.setup([]); assert.strictEqual((await H.call(settings, 'put', '/banner-image', { body: b, user: admin })).status, code); }
    assert.strictEqual(fs.readdirSync(path.join(tmp, 'school')).sort().join(), before);
  });
  await T('lecture de l\'image : bon type, protections de navigation, 404 sans image ou si le type stocké est exotique', async () => {
    H.setup([[/key='banner_image_ext'/, rows([{ value: 'png' }])]]); const r = await H.call(settings, 'get', '/banner-image', { user: noPerm }); assert.strictEqual(r.status, 200); assert.ok(Buffer.isBuffer(r.body) && r.body.equals(PNG));
    H.setup([[/key='banner_image_ext'/, rows([])]]); assert.strictEqual((await H.call(settings, 'get', '/banner-image', { user: noPerm })).status, 404); H.setup([[/key='banner_image_ext'/, rows([{ value: '../../etc/passwd' }])]]); assert.strictEqual((await H.call(settings, 'get', '/banner-image', { user: noPerm })).status, 404);
    H.setup([[/key='banner_image_ext'/, rows([{ value: 'webp' }])]]); assert.strictEqual((await H.call(settings, 'get', '/banner-image', { user: noPerm })).status, 404, 'fichier absent');
  });
  await T('suppression : fichier et réglages retirés, audit', async () => { const log = H.setup([]); assert.strictEqual((await H.call(settings, 'delete', '/banner-image', { user: admin })).status, 200); assert.ok(!fs.existsSync(path.join(tmp, 'school/banner.png')) && has(log, /DELETE FROM settings WHERE key IN/) && has(log, /INTO audit_logs/)); });
  await T('logo : toujours JPEG seulement (comportement conservé) ; lecture authentifiée', async () => {
    H.setup([]); assert.strictEqual((await H.call(settings, 'put', '/logo', { body: PNG, user: admin })).status, 400); assert.strictEqual((await H.call(settings, 'get', '/logo', { user: noPerm })).status, 404); assert.strictEqual((await H.call(settings, 'put', '/logo', { body: JPG, user: admin })).status, 200); const r = await H.call(settings, 'get', '/logo', { user: noPerm }); assert.strictEqual(r.status, 200); assert.ok(r.body.equals(JPG));
  });
  H.restore(); fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(path.join(__dirname, '../database/.secret'), { force: true });
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();

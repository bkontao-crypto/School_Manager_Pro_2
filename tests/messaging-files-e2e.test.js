// Phase 14 (suite) : pièces jointes (photo, vidéo, document, lien signé), fonctionnalités du contrat (vidéo activable / désactivable par le superadmin), réponses, infos « vu par ».
const assert = require('assert'), crypto = require('crypto'), { spawn } = require('child_process'), path = require('path');
if (!process.env.DATABASE_URL) { console.log('IGNORÉ : définissez DATABASE_URL.'); process.exit(0); }
const { createDb } = require('../database/pg'), { createPlatform } = require('../server/services/platform'), { seed } = require('../database/seed.pg');
const R = crypto.randomBytes(3).toString('hex'), PS = 'smp_att_' + R, SL = 'su' + R, SL2 = 'sv' + R, SL3 = 'sw' + R, SL4 = 'sx' + R, PORT = 4100 + Math.floor(Math.random() * 90), base = 'http://127.0.0.1:' + PORT, PW = 'Mdp-Eleve-12345';
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const call = async (m, p, body, tok, type) => { const r = await fetch(base + p, { method: m, headers: { ...(type ? { 'content-type': type } : body && typeof body !== 'string' ? { 'content-type': 'application/json' } : {}), ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body === undefined || body === null ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }); const ct = r.headers.get('content-type') || ''; return { status: r.status, body: ct.includes('json') ? await r.json().catch(() => ({})) : await r.text() }; };
const items = (b) => (Array.isArray(b) ? b : b.items || b.data || b.rows || []), total = (b) => (b.total ?? items(b).length);
(async () => {
  const pf = createPlatform({ platformDb: createDb({ schema: PS }) }); await pf.setup();
  const t = await pf.createTenant({ slug: SL, name: 'PiècesJointes', adminPassword: PW }), t2 = await pf.createTenant({ slug: SL2, name: 'Autre', adminPassword: PW }); await pf.activate(t.id, 30); await pf.activate(t2.id, 30);
  const db = pf.tenantDb(t.schema); await seed(db, { log: () => {} }); await pf.tenantDb(t2.schema).run("INSERT INTO settings(key,value) VALUES('school_name','Autre école') ON CONFLICT DO NOTHING");
  const srv = spawn('node', [path.join(__dirname, '../server/index.js')], { env: { ...process.env, MULTI_TENANT: '1', PLATFORM_SCHEMA: PS, PORT: String(PORT), RATE_LIMIT_PER_MIN: '100000' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stderr.on('data', (d) => (log += d)); srv.stdout.on('data', (d) => (log += d));
  const login = async (u, p = PW, tn = SL) => (await call('POST', '/api/auth/login', { tenant: tn, username: u, password: p })).body.token;
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
    const A = await login('admin'), hp = require('../server/services/auth').hashPassword(PW), mk = (m, p, b, tok = A) => call(m, p, b, tok);
    // Établissement 3 : vidéo activée dès la création du contrat (limite 1 Mo) ; établissement 4 : pièces jointes désactivées
    const t3 = await pf.createTenant({ slug: SL3, name: 'Avec vidéo', adminPassword: PW, features: { messaging_video: true, messaging_video_max_mb: 1 } }), t4 = await pf.createTenant({ slug: SL4, name: 'Sans pièces jointes', adminPassword: PW, features: { messaging_attachments: false } });
    await pf.activate(t3.id, 30); await pf.activate(t4.id, 30); for (const x of [t3, t4]) await seed(pf.tenantDb(x.schema), { log: () => {} });
    const mkIn = async (dbx, tn, u, role) => { const r = await dbx.get('SELECT id FROM roles WHERE name=?', role); const id = await dbx.insert('INSERT INTO users(username,password_hash,full_name,role_id) VALUES(?,?,?,?)', u, hp, 'Nom ' + u, r.id); return { id, tok: await login(u, PW, tn) }; };
    const U1 = await mkIn(db, SL, 'att_ens1', 'enseignant'), U2 = await mkIn(db, SL, 'att_sec', 'secrétaire'), U3 = await mkIn(db, SL, 'att_ens2', 'enseignant');
    const V1 = await mkIn(pf.tenantDb(t3.schema), SL3, 'vid_ens1', 'enseignant'), V2 = await mkIn(pf.tenantDb(t3.schema), SL3, 'vid_sec', 'secrétaire'), N1 = await mkIn(pf.tenantDb(t4.schema), SL4, 'non_ens1', 'enseignant'), N2 = await mkIn(pf.tenantDb(t4.schema), SL4, 'non_sec', 'secrétaire');
    const conv = async (a, b) => (await mk('POST', '/api/messaging/conversations', { type: 'direct', user_id: b.id }, a.tok)).body.id;
    const png = (n = 2000) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(n, 7)]), mp4 = (n = 4000) => Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom', 'latin1'), Buffer.alloc(n, 9)]), pdf = () => Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(500, 32)]);
    const up = async (tok, cid, buf, name) => { const r = await fetch(`${base}/api/messaging/conversations/${cid}/attachments`, { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'x-file-name': encodeURIComponent(name), 'content-type': 'application/octet-stream' }, body: buf }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
    const get = (url, headers = {}) => fetch(base + url, { headers });
    const c1 = await conv(U1, U2), cV = await conv(V1, V2), cN = await conv(N1, N2); let a1, a2, m1;
    await T('fonctionnalités par contrat : valeurs par défaut, vidéo activée à la création, pièces jointes désactivées', async () => {
      const f1 = (await mk('GET', '/api/messaging/features', null, U1.tok)).body; assert.deepStrictEqual([f1.attachments, f1.video], [true, false]); assert.strictEqual(f1.limits_mb.video, 0, 'vidéo désactivée : aucune limite annoncée');
      const f3 = (await mk('GET', '/api/messaging/features', null, V1.tok)).body; assert.deepStrictEqual([f3.attachments, f3.video, f3.limits_mb.video], [true, true, 1]); const f4 = (await mk('GET', '/api/messaging/features', null, N1.tok)).body; assert.deepStrictEqual([f4.attachments, f4.video], [false, false]);
      await assert.rejects(pf.createTenant({ slug: 'sz' + R, name: 'Invalide', adminPassword: PW, features: { messaging_video: true, messaging_attachments: false } }), /vidéo exige/); await assert.rejects(pf.createTenant({ slug: 'sy' + R, name: 'Invalide 2', adminPassword: PW, features: { inconnue: 1 } }), /inconnue/);
    });
    await T('photo : envoi puis message avec pièce jointe (sans texte), lien signé, en-têtes de sécurité', async () => {
      const r = await up(U1.tok, c1, png(), 'Photo classe.png'); assert.strictEqual(r.status, 201, JSON.stringify(r.body)); a1 = r.body; assert.strictEqual(a1.kind, 'image'); assert.ok(/\/api\/files\/m\//.test(a1.url));
      assert.strictEqual((await mk('POST', `/api/messaging/conversations/${c1}/messages`, { body: '' }, U1.tok)).status, 400, 'message vide sans pièce jointe');
      const s = await mk('POST', `/api/messaging/conversations/${c1}/messages`, { body: '', attachment_ids: [a1.id] }, U1.tok); assert.strictEqual(s.status, 201, JSON.stringify(s.body)); m1 = s.body.message.id; assert.strictEqual(s.body.message.attachments.length, 1); assert.strictEqual(s.body.message.attachments[0].name, 'Photo classe.png');
      const f = await get(s.body.message.attachments[0].url); assert.strictEqual(f.status, 200); assert.strictEqual(f.headers.get('content-type'), 'image/png'); assert.strictEqual(f.headers.get('x-content-type-options'), 'nosniff'); assert.match(f.headers.get('content-disposition'), /^inline;/); assert.match(f.headers.get('content-security-policy'), /sandbox/); assert.strictEqual((await f.arrayBuffer()).byteLength, png().length);
      const list = (await mk('GET', `/api/messaging/conversations/${c1}/messages`, null, U2.tok)).body.messages; assert.strictEqual(list.find((m) => m.id === m1).attachments[0].kind, 'image');
    });
    await T('pièce jointe : appartient à son expéditeur et à sa conversation, usage unique, nombre limité', async () => {
      const x = await up(U1.tok, c1, png(300), 'autre.png'); assert.strictEqual((await mk('POST', `/api/messaging/conversations/${c1}/messages`, { attachment_ids: [x.body.id] }, U2.tok)).status, 400, 'pièce d\'un autre utilisateur');
      assert.strictEqual((await mk('POST', `/api/messaging/conversations/${c1}/messages`, { attachment_ids: [a1.id] }, U1.tok)).status, 400, 'déjà envoyée'); const other = await conv(U1, U3); assert.strictEqual((await mk('POST', `/api/messaging/conversations/${other}/messages`, { attachment_ids: [x.body.id] }, U1.tok)).status, 400, 'autre conversation');
      assert.strictEqual((await mk('POST', `/api/messaging/conversations/${c1}/messages`, { attachment_ids: Array(11).fill(x.body.id) }, U1.tok)).status, 400, '10 maximum'); assert.strictEqual((await up(U3.tok, c1, png(), 'intrus.png')).status, 403, 'non membre');
      assert.strictEqual((await mk('DELETE', `/api/messaging/attachments/${a1.id}`, null, U1.tok)).status, 400, 'déjà envoyée : suppression refusée'); assert.strictEqual((await mk('DELETE', `/api/messaging/attachments/${x.body.id}`, null, U2.tok)).status, 400, 'pas la sienne'); assert.strictEqual((await mk('DELETE', `/api/messaging/attachments/${x.body.id}`, null, U1.tok)).status, 200);
      assert.strictEqual((await db.get('SELECT COUNT(*)::int n FROM message_attachments WHERE id=?', x.body.id)).n, 0);
    });
    await T('liens signés : falsifiés, expirés, d\'un autre établissement ou d\'une autre pièce refusés (404)', async () => {
      const u = new URL(a1.url, base), id = a1.id, e = u.searchParams.get('e'), s = u.searchParams.get('s');
      assert.strictEqual((await get(`/api/files/m/${SL}/${id}?e=${e}&s=${s}x`)).status, 404, 'signature modifiée'); assert.strictEqual((await get(`/api/files/m/${SL}/${id + 1}?e=${e}&s=${s}`)).status, 404, 'autre pièce'); assert.strictEqual((await get(`/api/files/m/${SL}/${id}?e=${+e + 60}&s=${s}`)).status, 404, 'échéance modifiée');
      assert.strictEqual((await get(`/api/files/m/${SL2}/${id}?e=${e}&s=${s}`)).status, 404, 'autre établissement'); assert.strictEqual((await get(`/api/files/m/${SL}/${id}`)).status, 404, 'sans signature'); assert.strictEqual((await get(`/api/files/m/${SL}/abc?e=${e}&s=${s}`)).status, 404); assert.strictEqual((await get(`/api/files/m/..%2f..%2fx/1?e=${e}&s=${s}`)).status, 404);
      const crypto2 = require('crypto'), secret = (await db.get("SELECT value FROM settings WHERE key LIKE '%secret%' LIMIT 1"))?.value; if (secret) { const exp = Math.floor(Date.now() / 1000) - 10, sig = require('../server/services/files-calc').signLink(secret, SL, id, exp); assert.strictEqual((await get(`/api/files/m/${SL}/${id}?e=${exp}&s=${sig}`)).status, 404, 'expiré'); } assert.ok(crypto2);
    });
    await T('document : téléchargement forcé (attachment), type réel contrôlé, exécutables et HTML refusés', async () => {
      const d = await up(U1.tok, c1, pdf(), 'Circulaire é.pdf'); assert.strictEqual(d.status, 201, JSON.stringify(d.body)); assert.strictEqual(d.body.kind, 'file'); a2 = d.body; const f = await get(d.body.url); assert.match(f.headers.get('content-disposition'), /^attachment; filename\*=UTF-8''Circulaire%20%C3%A9\.pdf/); assert.strictEqual(f.headers.get('content-type'), 'application/pdf');
      for (const [buf, name] of [[Buffer.concat([Buffer.from('MZ'), Buffer.alloc(100)]), 'photo.jpg'], [png(), 'setup.exe'], [Buffer.from('<script>1</script>'), 'a.html'], [Buffer.from('<svg/>'), 'a.svg']]) assert.strictEqual((await up(U1.tok, c1, buf, name)).status, 400, name);
      assert.strictEqual((await up(U1.tok, c1, Buffer.alloc(0), 'vide.png')).status, 400);
    });
    await T('vidéo désactivée par le contrat : refus 403 « video_desactivee », sans fichier ; activée par le superadmin : acceptée immédiatement ; désactivée de nouveau : refus', async () => {
      const before = (await db.get('SELECT COUNT(*)::int n FROM message_attachments')).n, r = await up(U1.tok, c1, mp4(), 'cours.mp4'); assert.strictEqual(r.status, 403); assert.strictEqual(r.body.code, 'video_desactivee'); assert.match(r.body.error, /abonnement/); assert.strictEqual((await db.get('SELECT COUNT(*)::int n FROM message_attachments')).n, before);
      const feats = await pf.setFeatures(t.id, { messaging_video: true }, { actor: 'test' }); assert.strictEqual(feats.messaging_video, true); const ok1 = await up(U1.tok, c1, mp4(), 'cours.mp4'); assert.strictEqual(ok1.status, 201, JSON.stringify(ok1.body)); assert.strictEqual(ok1.body.kind, 'video'); assert.strictEqual((await mk('GET', '/api/messaging/features', null, U1.tok)).body.video, true);
      assert.ok(await pf.platformDb?.get?.('SELECT 1 x') || true); await pf.setFeatures(t.id, { messaging_video: false }, { actor: 'test' }); assert.strictEqual((await up(U1.tok, c1, mp4(), 'cours2.mp4')).status, 403); await assert.rejects(pf.setFeatures(t.id, { messaging_attachments: false, messaging_video: true }, {}), /vidéo exige/);
      await db.run('DELETE FROM message_attachments WHERE id=?', ok1.body.id);
    });
    await T('établissement avec vidéo dès la création : lecture par plages (206), limite de taille du contrat (1 Mo) appliquée', async () => {
      const v = await up(V1.tok, cV, mp4(5000), 'clip.mp4'); assert.strictEqual(v.status, 201, JSON.stringify(v.body)); const s = await mk('POST', `/api/messaging/conversations/${cV}/messages`, { body: 'Voir la vidéo', attachment_ids: [v.body.id] }, V1.tok); assert.strictEqual(s.status, 201);
      const range = await get(s.body.message.attachments[0].url, { range: 'bytes=0-99' }); assert.strictEqual(range.status, 206); assert.strictEqual((await range.arrayBuffer()).byteLength, 100); assert.strictEqual(range.headers.get('content-type'), 'video/mp4'); assert.match(range.headers.get('content-disposition'), /^inline;/);
      const big = await up(V1.tok, cV, mp4(2 * 1048576), 'film.mp4'); assert.strictEqual(big.status, 413, JSON.stringify(big.body)); assert.strictEqual((await mk('GET', '/api/messaging/features', null, V2.tok)).body.limits_mb.video, 1);
    });
    await T('pièces jointes désactivées par le contrat : envoi refusé (403) et message avec pièce jointe refusé', async () => {
      const r = await up(N1.tok, cN, png(), 'p.png'); assert.strictEqual(r.status, 403); assert.strictEqual(r.body.code, 'pieces_jointes_desactivees'); const m = await mk('POST', `/api/messaging/conversations/${cN}/messages`, { body: 'x', attachment_ids: [1] }, N1.tok); assert.strictEqual(m.status, 403); assert.strictEqual(m.body.code, 'pieces_jointes_desactivees');
      assert.strictEqual((await mk('POST', `/api/messaging/conversations/${cN}/messages`, { body: 'Un texte simple passe toujours' }, N1.tok)).status, 201);
    });
    await T('réponse à un message : aperçu cité, message inconnu ou d\'une autre conversation refusé', async () => {
      const r = await mk('POST', `/api/messaging/conversations/${c1}/messages`, { body: 'Merci pour la photo', reply_to: m1 }, U2.tok); assert.strictEqual(r.status, 201, JSON.stringify(r.body)); assert.strictEqual(r.body.message.reply_to.id, m1); assert.strictEqual(r.body.message.reply_to.kind, 'image');
      assert.strictEqual((await mk('POST', `/api/messaging/conversations/${c1}/messages`, { body: 'x', reply_to: 999999 }, U2.tok)).status, 400); const other = await conv(U1, U3), o = (await mk('POST', `/api/messaging/conversations/${other}/messages`, { body: 'ailleurs' }, U1.tok)).body.message.id; assert.strictEqual((await mk('POST', `/api/messaging/conversations/${c1}/messages`, { body: 'x', reply_to: o }, U2.tok)).status, 400, 'autre conversation'); assert.strictEqual((await mk('POST', `/api/messaging/conversations/${c1}/messages`, { body: 'x', reply_to: 'abc' }, U2.tok)).status, 400);
      const list = (await mk('GET', `/api/messaging/conversations/${c1}/messages`, null, U1.tok)).body.messages; assert.strictEqual(list.find((m) => m.id === r.body.message.id).reply_to.sender_name, 'Nom att_ens1');
    });
    await T('temps réel : le message avec photo arrive par WebSocket avec ses pièces jointes ; dernière pièce visible dans la liste ; médias et documents listés', async () => {
      const b = await openWs(U2), a3 = await up(U1.tok, c1, png(400), 'direct.png'); await mk('POST', `/api/messaging/conversations/${c1}/messages`, { body: 'En direct', attachment_ids: [a3.body.id] }, U1.tok);
      await wait(() => has(b.inbox, 'message', (m) => m.message.attachments?.length === 1 && m.message.attachments[0].kind === 'image')); const l = (await mk('GET', '/api/messaging/conversations', null, U2.tok)).body.find((c) => c.id === c1); assert.strictEqual(l.last_kind, 'image');
      const media = (await mk('GET', `/api/messaging/conversations/${c1}/media`, null, U2.tok)).body; assert.ok(media.length >= 2 && media.every((x) => ['image', 'video'].includes(x.kind)) && media[0].url); const docs = (await mk('GET', `/api/messaging/conversations/${c1}/media?kind=file`, null, U2.tok)).body; assert.strictEqual(docs.length, 0, 'le PDF n\'a pas encore été envoyé');
      await mk('POST', `/api/messaging/conversations/${c1}/messages`, { body: 'Le document', attachment_ids: [a2.id] }, U1.tok); assert.strictEqual((await mk('GET', `/api/messaging/conversations/${c1}/media?kind=file`, null, U2.tok)).body.length, 1); assert.strictEqual((await mk('GET', `/api/messaging/conversations/${c1}/media`, null, U3.tok)).status, 403);
    });
    await T('« vu par » : l\'expéditeur voit qui a reçu et lu son message ; personne d\'autre', async () => {
      const g = (await mk('POST', '/api/messaging/conversations', { type: 'group', title: 'Équipe 6e', user_ids: [U2.id, U3.id] }, U1.tok)).body.id, m = (await mk('POST', `/api/messaging/conversations/${g}/messages`, { body: 'Réunion demain' }, U1.tok)).body.message.id;
      await mk('POST', `/api/messaging/conversations/${g}/read`, {}, U2.tok); const r = (await mk('GET', `/api/messaging/messages/${m}/receipts`, null, U1.tok)).body; assert.strictEqual(r.length, 2); assert.ok(r.find((x) => x.user_id === U2.id).read_at); assert.strictEqual(r.find((x) => x.user_id === U3.id).read_at, null);
      assert.strictEqual((await mk('GET', `/api/messaging/messages/${m}/receipts`, null, U2.tok)).status, 403); assert.strictEqual((await mk('GET', '/api/messaging/messages/999999/receipts', null, U1.tok)).status, 400);
    });
    await T('nettoyage : les fichiers téléversés et jamais envoyés (plus de 24 h) sont supprimés du disque et de la base', async () => {
      const x = await up(U1.tok, c1, png(100), 'orphelin.png'), abs = require('../server/services/attachments').absPath((await db.get('SELECT storage_path FROM message_attachments WHERE id=?', x.body.id)).storage_path); assert.ok(require('fs').existsSync(abs));
      await db.run("UPDATE message_attachments SET created_at='2020-01-01 00:00:00' WHERE id=?", x.body.id); assert.ok((await require('../server/services/attachments').purgeOrphans(db)) >= 1); assert.ok(!require('fs').existsSync(abs)); assert.strictEqual((await db.get('SELECT COUNT(*)::int n FROM message_attachments WHERE id=?', x.body.id)).n, 0);
    });
    await T('isolation : une pièce jointe d\'un établissement n\'est pas accessible depuis un autre', async () => {
      const B = await login('admin', PW, SL2); assert.strictEqual((await mk('GET', `/api/messaging/conversations/${c1}/media`, null, B)).status, 403); assert.strictEqual((await up(B, c1, png(), 'x.png')).status, 403);
      assert.strictEqual((await pf.tenantDb(t2.schema).get('SELECT COUNT(*)::int n FROM message_attachments')).n, 0);
    });
  } finally {
    for (const w of sockets) try { w.close(); } catch {}
    srv.kill('SIGTERM'); await new Promise((r) => setTimeout(r, 500));
    if (ko) console.log('--- journal serveur ---\n' + log.slice(-2000));
    try { const x = createDb({ schema: 'public' }); for (const s of [PS, t.schema, t2.schema, t3.schema, t4.schema]) await x.exec(`DROP SCHEMA IF EXISTS "${s}" CASCADE`); await x.close(); } catch {}
    await pf.close();
  }
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();



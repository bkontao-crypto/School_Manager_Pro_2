// Test sur un VRAI PostgreSQL : couche plateforme, licences (AC-1), sessions, verrouillage, isolation entre clients (Art. 52, 66).
// Usage : DATABASE_URL=postgresql://... npm run test:platform   (travaille dans des schémas temporaires supprimés à la fin)
const assert = require('assert'), crypto = require('crypto');
if (!process.env.DATABASE_URL) { console.log('IGNORÉ : définissez DATABASE_URL.'); process.exit(0); }
const { createDb } = require('../database/pg'), { createPlatform } = require('../server/services/platform'), L = require('../server/services/licence');
const { verifyPassword } = require('../server/services/auth');
const R = crypto.randomBytes(3).toString('hex'), PS = 'smp_plat_' + R, A = 'ecolea' + R, B = 'ecoleb' + R;
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (e) { ko++; console.log('  KO  ' + n + ' — ' + (e.message || e)); } };
const rej = async (p, status, code) => { try { await p; } catch (e) { assert.strictEqual(e.status, status, `statut ${e.status} (${e.message})`); if (code) assert.strictEqual(e.code, code); return; } assert.fail('rejet attendu'); };
(async () => {
  const pf = createPlatform({ platformDb: createDb({ schema: PS }) });
  const created = [];
  try {
    await T('migrations plateforme appliquées puis idempotentes', async () => {
      const r1 = await pf.setup(); assert.deepStrictEqual(r1.applied, [1, 2]);
      const r2 = await pf.setup(); assert.deepStrictEqual(r2.applied, []);
    });
    await T('journal d\'audit plateforme en ajout seul (UPDATE, DELETE, TRUNCATE refusés)', async () => {
      await pf.db.run("INSERT INTO platform_audit(action) VALUES('t')");
      for (const q of ["UPDATE platform_audit SET action='x'", 'DELETE FROM platform_audit', 'TRUNCATE platform_audit']) await assert.rejects(pf.db.exec(q), /ajout seul/);
    });
    await T('superadmin : mot de passe trop court refusé, création, connexion, jeton opaque haché en base', async () => {
      await assert.rejects(pf.createSuperadmin({ email: 'a@x.ml', full_name: 'A', password: 'court' }), /12 caractères/);
      await pf.createSuperadmin({ email: 'Root@x.ml', full_name: 'Root', password: 'MotDePasse-Solide-1' });
      const s = await pf.login('root@x.ml', 'MotDePasse-Solide-1', '1.1.1.1');
      assert.ok(s.token.length >= 43);
      const row = await pf.db.get('SELECT token_hash FROM platform_sessions');
      assert.notStrictEqual(row.token_hash, s.token); assert.strictEqual(row.token_hash.length, 64);
      assert.strictEqual((await pf.authenticate(s.token)).email, 'root@x.ml');
      assert.strictEqual(await pf.authenticate('faux'), null);
      assert.strictEqual(await pf.logout(s.token), 1); assert.strictEqual(await pf.authenticate(s.token), null);
    });
    await T('verrouillage après 5 échecs ; message identique (A8) ; bon mot de passe refusé pendant le verrou', async () => {
      const msgs = new Set();
      for (let i = 0; i < 5; i++) try { await pf.login('root@x.ml', 'mauvais', '2.2.2.2'); } catch (e) { msgs.add(e.message); }
      try { await pf.login('root@x.ml', 'MotDePasse-Solide-1'); assert.fail('verrou attendu'); } catch (e) { msgs.add(e.message); assert.strictEqual(e.status, 401); }
      try { await pf.login('inconnu@x.ml', 'x'); } catch (e) { msgs.add(e.message); }
      assert.strictEqual(msgs.size, 1, 'les messages doivent être identiques : ' + [...msgs]);
      assert.ok((await pf.db.get("SELECT 1 x FROM platform_audit WHERE action='compte verrouillé'")));
      await pf.db.run("UPDATE superadmins SET locked_until=now()-interval '1 second'");
      assert.ok((await pf.login('root@x.ml', 'MotDePasse-Solide-1')).token);
    });
    await T('session expirée refusée', async () => {
      const s = await pf.login('root@x.ml', 'MotDePasse-Solide-1');
      await pf.db.run("UPDATE platform_sessions SET expires_at=now()-interval '1 second'");
      assert.strictEqual(await pf.authenticate(s.token), null);
    });
    let a, b;
    await T('création de deux clients : schémas distincts, administrateur provisoire, licence « preparation »', async () => {
      a = await pf.createTenant({ slug: A, name: 'École A', adminPassword: 'Provisoire-A-123', actor: 'root' });
      b = await pf.createTenant({ slug: B, name: 'École B', actor: 'root' }); created.push(a.schema, b.schema);
      assert.notStrictEqual(a.schema, b.schema); assert.ok(b.adminPassword.length >= 12);
      const u = await pf.tenantDb(a.schema).get("SELECT password_hash FROM users WHERE username='admin'");
      assert.ok(verifyPassword('Provisoire-A-123', u.password_hash));
      assert.strictEqual((await pf.db.get('SELECT status FROM licences WHERE tenant_id=?', a.id)).status, 'preparation');
      await rej(pf.createTenant({ slug: A, name: 'doublon' }), 409);
      await rej(pf.createTenant({ slug: 'Bad;drop', name: 'x' }), 400);
    });
    await T('accès bloqué tant que la licence est « preparation »', async () => rej(pf.tenantAccess(A), 403, 'licence_bloquee'));
    await T('activation : expiration à 23:59:59 du Nème jour (D3)', async () => {
      const start = new Date('2026-10-04T09:00:00Z'), exp = await pf.activate(a.id, 30, { actor: 'root', now: start });
      assert.strictEqual(exp.toISOString(), '2026-11-03T23:59:59.000Z');
      await pf.activate(b.id, 30, { actor: 'root' });
      assert.strictEqual((await pf.tenantAccess(B, { write: true })).level, 'complet');
    });
    await T('transitions interdites rejetées (preparation→suspendu impossible ; résilié final)', async () => {
      await rej(pf.setStatus(a.id, 'preparation'), 409);
      const c = await pf.createTenant({ slug: 'tmp' + R, name: 'tmp' }); created.push(c.schema);
      await rej(pf.setStatus(c.id, 'suspendu'), 409);
      await pf.setStatus(c.id, 'resilie'); await rej(pf.setStatus(c.id, 'actif'), 409); await rej(pf.renew(c.id, 30), 409);
    });
    await T('licence expirée : lecture seule, écriture refusée, aucune donnée supprimée', async () => {
      await pf.db.run("UPDATE licences SET expires_at=now()-interval '1 hour' WHERE tenant_id=?", a.id);
      assert.strictEqual((await pf.tenantAccess(A)).level, 'limite');
      await rej(pf.tenantAccess(A, { write: true }), 403, 'licence_expiree');
      assert.ok((await pf.tenantDb(a.schema).get('SELECT COUNT(*) n FROM roles')).n > 0);
    });
    await T('renouvellement d\'une licence expirée : à partir de la date de renouvellement ; option « sans interruption »', async () => {
      const now = new Date('2026-11-10T10:00:00Z');
      await pf.db.run("UPDATE licences SET expires_at='2026-11-03T23:59:59Z' WHERE tenant_id=?", a.id);
      assert.strictEqual((await pf.renew(a.id, 30, { now })).toISOString(), '2026-12-10T23:59:59.000Z');
      await pf.db.run("UPDATE licences SET status='actif',expires_at='2026-11-03T23:59:59Z' WHERE tenant_id=?", a.id);
      assert.strictEqual((await pf.renew(a.id, 30, { now, continuous: true })).toISOString(), '2026-12-03T23:59:59.000Z');
    });
    await T('prolongation d\'une licence active : échéance actuelle + durée (D4)', async () => {
      const now = new Date('2026-11-05T10:00:00Z');
      await pf.db.run("UPDATE licences SET status='actif',expires_at='2026-11-30T23:59:59Z' WHERE tenant_id=?", a.id);
      assert.strictEqual((await pf.renew(a.id, 10, { now })).toISOString(), '2026-12-10T23:59:59.000Z');
    });
    await T('suspension : accès bloqué ; réactivation possible', async () => {
      await pf.db.run("UPDATE licences SET expires_at=now()+interval '5 days' WHERE tenant_id=?", b.id);
      await pf.setStatus(b.id, 'suspendu', { actor: 'root', reason: 'impayé' });
      await rej(pf.tenantAccess(B), 403, 'licence_bloquee');
      await pf.setStatus(b.id, 'actif'); assert.strictEqual((await pf.tenantAccess(B)).level, 'complet');
      assert.ok((await pf.db.get("SELECT 1 x FROM licence_events WHERE action='changement de statut' AND to_status='suspendu'")));
    });
    await T('pack : attribution sans rétroactivité (modifier le pack ne change pas la licence)', async () => {
      const pid = await pf.createPack({ code: 'p' + R, name: 'Pack test', modules: ['eleves', 'notes'], quotas: { eleves: 100 } });
      await pf.assignPack(a.id, pid, 'root');
      await pf.db.run("UPDATE packs SET quotas='{\"eleves\":999}'::jsonb,modules='[\"tout\"]'::jsonb WHERE id=?", pid);
      const l = await pf.db.get('SELECT modules,quotas FROM licences WHERE tenant_id=?', a.id);
      assert.deepStrictEqual(l.quotas, { eleves: 100 }); assert.deepStrictEqual(l.modules, ['eleves', 'notes']);
      await rej(pf.assignPack(a.id, 999999), 404);
    });
    await T('ISOLATION : une écriture dans le client A est invisible du client B (et inversement)', async () => {
      const da = pf.tenantDb(a.schema), dbb = pf.tenantDb(b.schema);
      await da.insert("INSERT INTO parents(last_name,first_name) VALUES('SECRET_A','x')");
      assert.strictEqual((await da.get("SELECT COUNT(*) n FROM parents WHERE last_name='SECRET_A'")).n, 1);
      assert.strictEqual((await dbb.get("SELECT COUNT(*) n FROM parents WHERE last_name='SECRET_A'")).n, 0);
      await dbb.insert("INSERT INTO parents(last_name,first_name) VALUES('SECRET_B','x')");
      assert.strictEqual((await da.get("SELECT COUNT(*) n FROM parents WHERE last_name='SECRET_B'")).n, 0);
    });
    await T('ISOLATION : une requête du client A ne voit ni le schéma B ni la plateforme sans les nommer ; search_path limité à son schéma', async () => {
      const da = pf.tenantDb(a.schema);
      assert.strictEqual((await da.get('SHOW search_path')).search_path, a.schema);
      await assert.rejects(da.get('SELECT * FROM tenants'), /does not exist|n'existe pas/); // les tables plateforme ne sont pas dans le search_path d'un client
      const users = (await da.all('SELECT username FROM users')).map((r) => r.username);
      assert.deepStrictEqual(users, ['admin']);
    });
    await T('ISOLATION : même nom d\'utilisateur « admin » dans A et B, mots de passe indépendants', async () => {
      const ua = await pf.tenantDb(a.schema).get("SELECT password_hash h FROM users WHERE username='admin'"), ub = await pf.tenantDb(b.schema).get("SELECT password_hash h FROM users WHERE username='admin'");
      assert.ok(verifyPassword('Provisoire-A-123', ua.h)); assert.ok(!verifyPassword('Provisoire-A-123', ub.h)); assert.ok(verifyPassword(b.adminPassword, ub.h));
    });
    await T('règles pures : table de transitions et niveaux d\'accès', async () => {
      assert.strictEqual(L.accessLevel({ status: 'resilie' }), 'bloque'); assert.strictEqual(L.accessLevel({ status: 'en_cours' }), 'bloque');
      assert.strictEqual(L.accessLevel({ status: 'actif', expires_at: new Date(Date.now() + 1e6) }), 'complet');
      assert.strictEqual(L.accessLevel({ status: 'actif', expires_at: new Date(Date.now() - 1) }), 'limite');
      assert.strictEqual(L.endOfLocalDay(new Date('2026-10-04T09:00:00Z'), 30, 'Europe/Paris').toISOString(), '2026-11-03T22:59:59.000Z');
    });
  } finally {
    try {
      const admin = createDb({ schema: 'public' });
      for (const s of [PS, ...created]) await admin.exec(`DROP SCHEMA IF EXISTS "${s}" CASCADE`);
      await admin.close();
    } catch (e) { console.log('nettoyage : ' + e.message); }
    await pf.close();
  }
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();

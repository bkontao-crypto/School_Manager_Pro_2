// Test sur un VRAI serveur PostgreSQL 18 (Phase 0 bis, P1 à P3) : valide schema.pg.sql, la couche d'accès, les migrations et init.pg.js.
// Usage :  DATABASE_URL=postgresql://utilisateur:motdepasse@localhost:5432/ma_base  npm run test:pg
// Le test travaille dans un schéma temporaire (smp_test_xxxx) supprimé à la fin : vos données ne sont jamais touchées.
// Sans DATABASE_URL, le test est ignoré (code de sortie 0) pour ne pas bloquer `npm run verify`.
const fs = require('fs'), path = require('path'), assert = require('assert'), crypto = require('crypto');
if (!process.env.DATABASE_URL) { console.log('IGNORÉ : définissez DATABASE_URL pour tester sur PostgreSQL (voir en-tête de ce fichier).'); process.exit(0); }
try { require.resolve('pg'); } catch { console.error('Le paquet « pg » est absent : lancez d\'abord `npm install`.'); process.exit(1); }
const { createDb, isConstraint } = require('../database/pg');
const { seed } = require('../database/seed.pg'), { seedLarge } = require('../database/seed-large.pg');
const migrate = require('../database/migrate.pg'), { init } = require('../database/init.pg'), D = require('../database/defaults');
const S1 = 'smp_test_' + crypto.randomBytes(4).toString('hex'), S2 = S1 + '_b';
let ok = 0, ko = 0; const T = async (name, fn) => { try { await fn(); ok++; console.log('  OK  ' + name); } catch (e) { ko++; console.log('  KO  ' + name + ' — ' + (e.message || e)); } };
const rejectsWith = async (p, code, msg) => { try { await p; } catch (e) { assert.strictEqual(e.code, code, `code ${e.code} au lieu de ${code} (${e.message})`); assert.ok(isConstraint(e) === (code.startsWith('23')), 'isConstraint'); if (msg) assert.ok(String(e.message).includes(msg), e.message); return; } assert.fail('aucune erreur levée'); };

(async () => {
  const db = createDb({ schema: S1 }), db2 = createDb({ schema: S2 });
  try {
    await T('connexion et version (PostgreSQL 18 attendu)', async () => { const v = (await db.get('SHOW server_version')).server_version; console.log('        serveur : ' + v); assert.ok(db.health && await db.health()); if (!/^18/.test(v)) console.log('        ⚠ version ≠ 18 : le portage vise PostgreSQL 18'); });
    await db.ensureSchema();
    const schemaSql = fs.readFileSync(path.join(__dirname, '../database/schema.pg.sql'), 'utf8');
    await T('P1 : schema.pg.sql s\'exécute sans erreur, 28 tables', async () => {
      await db.exec(schemaSql);
      const n = (await db.get("SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema=current_schema() AND table_type='BASE TABLE'")).n;
      assert.strictEqual(n, 28, `${n} tables au lieu de 28`);
    });
    await T('P1 : schema.pg.sql est rejouable (idempotent)', async () => { await db.exec(schemaSql); });
    await T('ROUND(double precision, n) fonctionne sur PostgreSQL avec le type numérique attendu', async () => { const r = await db.get('SELECT ROUND(10.0::float8/3, 2) AS a, ROUND(AVG(x)::float8, 2) AS b FROM (VALUES (1.0::float8),(2.0::float8),(2.0::float8)) v(x)'); assert.strictEqual(r.a, 3.33); assert.strictEqual(r.b, 1.67); });
    await T('COUNT(*) est renvoyé comme nombre (pas comme texte)', async () => assert.strictEqual(typeof (await db.get('SELECT COUNT(*) AS n FROM roles')).n, 'number'));
    await T('insert() renvoie l\'identifiant ; identifiants consécutifs', async () => { const a = await db.insert('INSERT INTO roles(name) VALUES(?)', 'r1'), b = await db.insert('INSERT INTO roles(name) VALUES(?)', 'r2'); assert.ok(Number.isInteger(a) && b === a + 1); });
    await T('doublon -> 23505 reconnu par isConstraint', () => rejectsWith(db.run('INSERT INTO roles(name) VALUES(?)', 'r1'), '23505'));
    await T('CHECK (sexe) -> 23514', () => rejectsWith(db.run("INSERT INTO students(matricule,last_name,first_name,sex) VALUES('M1','A','B','X')"), '23514'));
    await T('clé étrangère -> 23503', () => rejectsWith(db.run("INSERT INTO users(username,password_hash,full_name,role_id) VALUES('u','h','n',999999)"), '23503'));
    await T('NOT NULL -> 23502', () => rejectsWith(db.run("INSERT INTO roles(name) VALUES(NULL)"), '23502'));
    await T('dates par défaut au format ISO texte', async () => {
      const id = await db.insert("INSERT INTO students(matricule,last_name,first_name,sex) VALUES('M2','A','B','M')"), s = await db.get('SELECT registered_at,created_at FROM students WHERE id=?', id);
      assert.match(s.registered_at, /^\d{4}-\d\d-\d\d$/); assert.match(s.created_at, /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/);
      assert.strictEqual(s.registered_at, new Date().toISOString().slice(0, 10), 'CURRENT_DATE doit être la date UTC (session en UTC)');
    });
    await T('journal d\'audit en lecture seule (UPDATE et DELETE refusés)', async () => {
      const id = await db.insert("INSERT INTO audit_logs(action,module) VALUES('création','test')");
      await assert.rejects(() => db.run("UPDATE audit_logs SET action='x' WHERE id=?", id), /lecture seule/); await assert.rejects(() => db.run('DELETE FROM audit_logs WHERE id=?', id), /lecture seule/);
    });
    await T('transaction : COMMIT conserve, erreur annule tout', async () => {
      await db.tx(async (t) => { await t.run("INSERT INTO payment_methods(name) VALUES('tx-ok')"); });
      await assert.rejects(() => db.tx(async (t) => { await t.run("INSERT INTO payment_methods(name) VALUES('tx-ko')"); throw new Error('annulé'); }), /annulé/);
      assert.ok(await db.get("SELECT 1 AS x FROM payment_methods WHERE name='tx-ok'")); assert.ok(!(await db.get("SELECT 1 AS x FROM payment_methods WHERE name='tx-ko'")));
    });
    await T('transaction : erreur SQL puis attrapée dans un SAVEPOINT, la transaction continue', async () => {
      await db.tx(async (t) => { await t.run("INSERT INTO payment_methods(name) VALUES('sp-1')"); await assert.rejects(() => t.tx((u) => u.run("INSERT INTO payment_methods(name) VALUES('sp-1')")), (e) => e.code === '23505'); await t.run("INSERT INTO payment_methods(name) VALUES('sp-2')"); });
      assert.strictEqual((await db.get("SELECT COUNT(*) AS n FROM payment_methods WHERE name IN('sp-1','sp-2')")).n, 2);
    });
    await T('séquences : après insertion à identifiant explicite, resyncSequences évite la collision', async () => {
      await db.run('INSERT INTO subjects(id,code,name) VALUES(5000,?,?)', 'S5000', 'x'); assert.ok((await db.resyncSequences()) >= 20);
      assert.strictEqual(await db.insert('INSERT INTO subjects(code,name) VALUES(?,?)', 'S5001', 'y'), 5001);
    });
    await T('verrou consultatif : deux exécutions concurrentes se succèdent (jamais en même temps)', async () => {
      const ev = []; const job = (n) => db.withLock('t', async () => { ev.push('début' + n); await new Promise((r) => setTimeout(r, 150)); ev.push('fin' + n); });
      await Promise.all([job(1), job(2)]); assert.ok(ev[1].startsWith('fin') && ev[3].startsWith('fin'), ev.join(','));
    });
    await T('P2 : migrations réelles (001 à 012) appliquées puis idempotentes', async () => {
      const r = await migrate.run(db, { log: () => {} }); assert.deepStrictEqual(r.applied, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]); assert.deepStrictEqual((await migrate.run(db, { log: () => {} })).applied, []);
      assert.strictEqual((await db.get('SELECT version FROM schema_migrations')).version, 1);
    });
    await T('P3 : init() sur un second schéma crée rôles, moyens de paiement, permissions et le compte admin', async () => {
      process.env.ADMIN_PASSWORD = 'Live-Test-Pw-1'; const r = await init(db2, { log: () => {} }); assert.strictEqual(r.adminPassword, 'Live-Test-Pw-1');
      const c = async (t) => (await db2.get(`SELECT COUNT(*) AS n FROM ${t}`)).n;
      assert.strictEqual(await c('roles'), D.ROLES.length); assert.strictEqual(await c('payment_methods'), 5); assert.strictEqual(await c('permissions'), D.PERMS.length); assert.strictEqual(await c('users'), 1);
      const expected = D.PERMS.reduce((n, p) => n + Object.values(D.ROLE_PERMS).filter((cs) => cs.includes(p)).length, 0); assert.strictEqual(await c('role_permissions'), expected);
    });
    await T('P3 : init() rejoué ne change rien (idempotent, pas de second compte)', async () => {
      const r = await init(db2, { log: () => {} }); assert.strictEqual(r.adminPassword, null);
      assert.strictEqual((await db2.get('SELECT COUNT(*) AS n FROM users')).n, 1); assert.strictEqual((await db2.get('SELECT COUNT(*) AS n FROM permissions')).n, D.PERMS.length);
    });
    await T('P3 : seed (démonstration) s\'exécute sur PostgreSQL : 100 élèves, notes, présences, paiements, reçus', async () => {
      assert.strictEqual(await seed(db2, { log: () => {} }), true); const c = async (t) => (await db2.get(`SELECT COUNT(*) AS n FROM ${t}`)).n;
      assert.strictEqual(await c('students'), 100); assert.ok(await c('grades') > 1000 && await c('attendance') > 500 && await c('payments') > 0); assert.strictEqual(await c('receipts'), await c('payments'));
      assert.strictEqual(await seed(db2, { log: () => {} }), false);
    });
    await T('P3 : seed-large (100 élèves) s\'exécute sur PostgreSQL', async () => { await seedLarge(db2, 100, { log: () => {} }); assert.strictEqual((await db2.get("SELECT COUNT(*) AS n FROM students WHERE matricule LIKE 'LRG-%'")).n, 100); });
    await T('isolation : les données d\'un schéma ne sont pas visibles depuis l\'autre', async () => {
      assert.ok(!(await db2.get("SELECT 1 AS x FROM payment_methods WHERE name='tx-ok'"))); assert.ok(!(await db.get("SELECT 1 AS x FROM users WHERE username='admin'")));
    });
  } finally {
    for (const [d, s] of [[db, S1], [db2, S2]]) { try { await d.exec(`DROP SCHEMA IF EXISTS "${s}" CASCADE`); } catch (e) { console.log('  (nettoyage ' + s + ' : ' + e.message + ')'); } await d.close(); }
  }
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})().catch((e) => { console.error('Erreur fatale :', e.message); process.exit(1); });

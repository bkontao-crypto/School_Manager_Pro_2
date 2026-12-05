// Test de l'exécuteur de migrations PostgreSQL (database/migrate.pg.js). Autonome : la LOGIQUE de l'exécuteur
// (ordre, contiguïté, sommes de contrôle, annulation, verrou, instantané) est testée sur un adaptateur asynchrone
// à l'interface de database/pg.js, posé sur un adaptateur local Node.js (Node 22+). Le comportement sur un vrai serveur est vérifié par tests/pg-live.test.js.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { DatabaseSync } = require('node:sqlite');
const migrate = require('../database/migrate.pg');

function adapter(file) {
  const d = new DatabaseSync(file);
  const ex = (x) => ({
    get: async (s, ...a) => d.prepare(s).get(...a), all: async (s, ...a) => d.prepare(s).all(...a),
    run: async (s, ...a) => ({ changes: d.prepare(s).run(...a).changes }), exec: async (s) => d.exec(s),
  });
  const db = { ...ex(), locks: [], close: () => d.close(),
    tx: async (fn) => { d.exec('BEGIN'); try { const r = await fn(ex()); d.exec('COMMIT'); return r; } catch (e) { d.exec('ROLLBACK'); throw e; } },
    withLock: async (name, fn) => { db.locks.push('lock:' + name); try { return await fn(); } finally { db.locks.push('unlock:' + name); } } };
  return db;
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'smp-migpg-')), mdir = path.join(tmp, 'migrations');
fs.mkdirSync(mdir);
const mk = (n, body) => fs.writeFileSync(path.join(mdir, n), body);
let ok = 0, ko = 0; const T = async (name, fn) => { try { await fn(); ok++; console.log('  OK  ' + name); } catch (e) { ko++; console.log('  KO  ' + name + ' — ' + e.message); } };
const snaps = [], quiet = { log: () => {}, dir: mdir, snapshot: async ({ version }) => { snaps.push(version); return `snap-${version}`; } };

(async () => {
  mk('001_baseline.js', 'exports.up=()=>{};');
  mk('002_add_col.js', "exports.up=async db=>{await db.exec('ALTER TABLE users ADD COLUMN org_id INTEGER');};");
  const db = adapter(path.join(tmp, 't.db'));
  await db.exec('CREATE TABLE users(id INTEGER PRIMARY KEY,name TEXT)');

  await T('base vierge : migrations appliquées dans l\'ordre, sous verrou', async () => {
    const r = await migrate.run(db, quiet); assert.deepStrictEqual(r.applied, [1, 2]); assert.strictEqual(r.current, 2);
    await db.all('SELECT org_id FROM users'); assert.deepStrictEqual(db.locks, ['lock:migrate', 'unlock:migrate']);
  });
  await T('rejouer ne fait rien (idempotent)', async () => assert.deepStrictEqual((await migrate.run(db, quiet)).applied, []));
  await T('aucun instantané tant qu\'il n\'y a pas d\'utilisateur', () => assert.deepStrictEqual(snaps, []));
  await T('instantané appelé avant la migration si des données existent', async () => {
    await db.run("INSERT INTO users(name) VALUES('a')");
    mk('003_add_flag.js', "exports.up=async db=>{await db.exec('ALTER TABLE users ADD COLUMN flag INTEGER DEFAULT 0');};");
    const r = await migrate.run(db, quiet); assert.deepStrictEqual(r.applied, [3]); assert.strictEqual(r.snapshot, 'snap-3'); assert.deepStrictEqual(snaps, [3]);
  });
  await T('une migration en échec est annulée entièrement et rien n\'est enregistré', async () => {
    mk('004_broken.js', "exports.up=async db=>{await db.exec('ALTER TABLE users ADD COLUMN half INTEGER');throw new Error('boom');};");
    await assert.rejects(() => migrate.run(db, quiet), /boom/);
    await assert.rejects(() => db.all('SELECT half FROM users'), /half/);
    assert.strictEqual((await migrate.status(db, mdir)).current, 3); assert.strictEqual(db.locks[db.locks.length - 1], 'unlock:migrate');
    fs.unlinkSync(path.join(mdir, '004_broken.js'));
  });
  await T('une migration modifiée après application est refusée', async () => {
    const orig = fs.readFileSync(path.join(mdir, '002_add_col.js')); mk('002_add_col.js', 'exports.up=()=>{};');
    await assert.rejects(() => migrate.run(db, quiet), /modifiée après son application/); fs.writeFileSync(path.join(mdir, '002_add_col.js'), orig);
  });
  await T('un fichier appliqué puis supprimé est détecté', async () => {
    const f = path.join(mdir, '003_add_flag.js'), c = fs.readFileSync(f); fs.unlinkSync(f);
    await assert.rejects(() => migrate.run(db, quiet), /absent|contiguës/); fs.writeFileSync(f, c);
  });
  await T('numéros non contigus refusés', async () => { mk('005_gap.js', 'exports.up=()=>{};'); await assert.rejects(() => migrate.run(db, quiet), /contiguës/); fs.unlinkSync(path.join(mdir, '005_gap.js')); });
  await T('la migration réelle 001_baseline du projet est reconnue', async () => assert.ok((await migrate.status(db, path.join(__dirname, '../database/migrations'))).latest >= 1));
  db.close(); fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();

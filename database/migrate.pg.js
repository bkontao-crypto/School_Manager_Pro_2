// Migrations versionnées pour PostgreSQL (Phase 0 bis, étape P2). Règles des migrations PostgreSQL :
// fichiers database/migrations/NNN_nom.js exportant { up(db) } (up peut être asynchrone), numéros contigus,
// somme de contrôle SHA-256, jamais modifiés après livraison. Chaque migration s'exécute dans UNE transaction
// (le DDL de PostgreSQL est transactionnel : un échec ne laisse rien derrière lui) ; `db` reçu par up() est l'exécuteur
// de cette transaction (db.exec / db.run / db.get / db.all). Un verrou consultatif empêche deux processus de migrer en même temps.
// Point d’entrée officiel des migrations PostgreSQL.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const DIR = path.join(__dirname, 'migrations');
const FILE = /^(\d{3})_([\w-]+)\.js$/;
const pad = (v) => String(v).padStart(3, '0');

const files = (dir = DIR) => {
  const list = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => FILE.test(f)).sort() : [];
  const out = list.map((f) => {
    const [, v, name] = f.match(FILE);
    return { version: +v, name, file: path.join(dir, f), checksum: crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, f))).digest('hex') };
  });
  out.forEach((m, i) => { if (m.version !== i + 1) throw new Error(`Migrations non contiguës : attendu ${pad(i + 1)}, trouvé ${pad(m.version)}_${m.name}`); });
  return out;
};

// DDL volontairement portable (applied_at renseigné par le code) pour pouvoir tester l'exécuteur hors PostgreSQL.
const ensure = (db) => db.exec('CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY,name TEXT NOT NULL,checksum TEXT NOT NULL,applied_at TEXT NOT NULL)');

exports.status = async (db, dir = DIR) => {
  await ensure(db);
  const applied = await db.all('SELECT version,name,checksum,applied_at FROM schema_migrations ORDER BY version');
  const all = files(dir), done = new Set(applied.map((a) => a.version));
  return { applied, pending: all.filter((m) => !done.has(m.version)), current: applied.length ? applied[applied.length - 1].version : 0, latest: all.length };
};

// `snapshot` : fonction asynchrone optionnelle ({ version }) => nom de l'instantané (pg_dump, branchée à l'étape P5).
// Elle n'est appelée que si la base contient déjà des utilisateurs, si la base contient déjà des utilisateurs.
exports.run = async (db, { log = console.log, dir = DIR, snapshot = null } = {}) => {
  const work = async () => {
    const st = await exports.status(db, dir), all = files(dir);
    for (const a of st.applied) {
      const m = all.find((x) => x.version === a.version);
      if (!m) throw new Error(`La migration ${a.version} (${a.name}) est appliquée en base mais son fichier est absent`);
      if (m.checksum !== a.checksum) throw new Error(`La migration ${a.version} (${a.name}) a été modifiée après son application`);
    }
    if (!st.pending.length) return { applied: [], current: st.current };
    let snap = null;
    if (snapshot) {
      let hasUsers = false;
      try { hasUsers = !!(await db.get('SELECT 1 AS x FROM users LIMIT 1')); } catch { hasUsers = false; }
      if (hasUsers) { snap = await snapshot({ version: st.pending[0].version }); if (snap) log(`Instantané avant migration : ${snap}`); }
    }
    const applied = [];
    for (const m of st.pending) {
      const mod = require(m.file);
      await db.tx(async (t) => {
        await mod.up(t);
        await t.run('INSERT INTO schema_migrations(version,name,checksum,applied_at) VALUES(?,?,?,?)', m.version, m.name, m.checksum, new Date().toISOString().replace('T', ' ').slice(0, 19));
      });
      log(`Migration ${pad(m.version)}_${m.name} appliquée`);
      applied.push(m.version);
    }
    return { applied, current: applied[applied.length - 1], snapshot: snap };
  };
  return db.withLock ? db.withLock('migrate', work) : work();
};

if (require.main === module) {
  const db = require('./pg');
  (async () => {
    await db.ensureSchema();
    const r = await exports.run(db);
    console.log(r.applied.length ? `Base migrée à la version ${r.current}.` : `Base déjà à jour (version ${r.current}).`);
    await db.close();
  })().catch((e) => { console.error('Migration en échec :', e.message); process.exit(1); });
}

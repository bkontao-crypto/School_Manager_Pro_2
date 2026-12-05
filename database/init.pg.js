// Initialisation PostgreSQL (Phase 0 bis, étape P3) — initialisation officielle PostgreSQL. Idempotente.
//   node database/init.pg.js           (variables : DATABASE_URL, PGSCHEMA, ADMIN_PASSWORD — voir .env.example)
// Ordre : schéma PostgreSQL -> migrations versionnées -> rôles / moyens de paiement / permissions -> compte « admin » si aucun utilisateur.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { PERMS, PROFILES, METHODS, ROLE_PERMS } = require('./defaults');
const migrate = require('./migrate.pg');

exports.init = async (db = require('./pg'), { log = console.log, snapshot = null, adminPassword: givenPassword = null } = {}) => {
  await db.ensureSchema();
  await db.withLock('init', async () => {
    await db.exec(fs.readFileSync(path.join(__dirname, 'schema.pg.sql'), 'utf8'));
    await migrate.run(db, { log, snapshot });
  });
  let adminPassword = null;
  await db.tx(async (t) => {
    const newRoles = new Set(), newPerms = new Set();
    for (const p of PROFILES) {
      if ((await t.run('INSERT INTO roles(name,scope,label) VALUES(?,?,?) ON CONFLICT DO NOTHING', p.name, p.scope, p.label)).changes) newRoles.add(p.name);
      else await t.run('UPDATE roles SET label=COALESCE(label,?) WHERE name=?', p.label, p.name); // le périmètre d'un rôle existant n'est jamais écrasé
    }
    for (const m of METHODS) await t.run('INSERT INTO payment_methods(name) VALUES(?) ON CONFLICT DO NOTHING', m);
    for (const c of PERMS) if ((await t.run('INSERT INTO permissions(code,label) VALUES(?,?) ON CONFLICT DO NOTHING', c, c)).changes) newPerms.add(c);
    // une permission ou un profil nouvellement créé reçoit sa matrice par défaut ; les réglages existants ne sont jamais écrasés ni retirés
    for (const [r, cs] of Object.entries(ROLE_PERMS))
      for (const c of cs) if (newRoles.has(r) || newPerms.has(c))
        await t.run('INSERT INTO role_permissions(role_id,permission_id) SELECT r.id,p.id FROM roles r,permissions p WHERE r.name=? AND p.code=? ON CONFLICT DO NOTHING', r, c);
    if (!(await t.get('SELECT 1 AS x FROM users LIMIT 1'))) {
      const pw = givenPassword || process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
      await t.run("INSERT INTO users(username,password_hash,full_name,role_id) SELECT 'admin',?::text,'Administrateur',id FROM roles WHERE name='administrateur'", require('../server/services/auth').hashPassword(pw));
      adminPassword = pw;
      log('Compte créé -> identifiant: admin | mot de passe: ' + pw + ' (notez-le, changez-le après connexion)');
    }
  });
  log('Base initialisée.');
  return { adminPassword };
};

if (require.main === module) {
  const db = require('./pg');
  exports.init(db).then(() => db.close()).catch((e) => { console.error('Initialisation en échec :', e.message); process.exit(1); });
}

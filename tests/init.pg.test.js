// Tests de database/init.pg.js sans serveur PostgreSQL : base simulée qui enregistre les requêtes.
const assert = require('assert');
const D = require('../database/defaults');
const { init } = require('../database/init.pg');
let ok = 0, ko = 0; const T = async (name, fn) => { try { await fn(); ok++; console.log('  OK  ' + name); } catch (e) { ko++; console.log('  KO  ' + name + ' — ' + e.message); } };

function fakeDb({ users = false, newPerms = true } = {}) {
  const calls = [];
  const ex = () => ({
    get: async (s) => { calls.push(['get', s]); return /FROM users/.test(s) && users ? { x: 1 } : undefined; },
    all: async (s) => { calls.push(['all', s]); return []; },
    run: async (s, ...a) => { calls.push(['run', s, a]); return { changes: /INTO (permissions|roles)/.test(s) && !newPerms ? 0 : 1 }; },
    exec: async (s) => { calls.push(['exec', s]); },
  });
  return { calls, ...ex(), ensureSchema: async () => calls.push(['ensureSchema']), withLock: async (n, fn) => { calls.push(['lock', n]); return fn(); }, tx: async (fn) => { calls.push(['BEGIN']); const r = await fn(ex()); calls.push(['COMMIT']); return r; } };
}

(async () => {
  await T('définitions PostgreSQL cohérentes : rôles, permissions et moyens de paiement', () => {
    assert.ok(D.PERMS.length > 0); assert.ok(D.ROLES.includes('administrateur')); assert.ok(D.METHODS.includes('espèces'));
    assert.ok(D.ROLE_PERMS.administrateur.includes('finance.read'));
  });

  const expectedRP = D.PERMS.reduce((n, c) => n + Object.values(D.ROLE_PERMS).filter((cs) => cs.includes(c)).length, 0);
  await T('première initialisation : schéma, migrations, données de référence et compte admin dans une transaction', async () => {
    process.env.ADMIN_PASSWORD = 'Test-Pw-123'; const msgs = [], db = fakeDb();
    const r = await init(db, { log: (m) => msgs.push(m) });
    const c = db.calls, ops = c.map((x) => x[0]);
    assert.deepStrictEqual(ops.slice(0, 2), ['ensureSchema', 'lock']); assert.ok(c.some((x) => x[0] === 'exec' && /CREATE TABLE IF NOT EXISTS roles/.test(x[1])), 'schema.pg.sql non exécuté');
    assert.ok(c.some((x) => x[0] === 'run' && /INTO schema_migrations/.test(x[1])), 'migration 001 non enregistrée');
    const runs = c.filter((x) => x[0] === 'run').map((x) => x[1]);
    assert.strictEqual(runs.filter((s) => /INTO roles/.test(s)).length, D.ROLES.length); assert.strictEqual(runs.filter((s) => /INTO payment_methods/.test(s)).length, 5);
    assert.strictEqual(runs.filter((s) => /INTO permissions/.test(s)).length, D.PERMS.length); assert.strictEqual(runs.filter((s) => /INTO role_permissions/.test(s)).length, expectedRP);
    const adm = c.find((x) => x[0] === 'run' && /INTO users/.test(x[1])); assert.ok(adm && adm[1].includes('?::text') && adm[2].length === 1 && adm[2][0] !== 'Test-Pw-123' && /^\S+:\S+$|\$|\./.test(String(adm[2][0])), 'hash du mot de passe attendu, jamais le mot de passe en clair');
    assert.strictEqual(r.adminPassword, 'Test-Pw-123'); assert.ok(msgs.includes('Base initialisée.')); assert.ok(msgs.some((m) => m.startsWith('Compte créé')));
    assert.strictEqual(ops.filter((o) => o === 'BEGIN').length >= 2 && ops.lastIndexOf('COMMIT') === ops.length - 1, true);
  });
  await T('base déjà peuplée : aucun compte créé, aucune permission rattachée en double', async () => {
    const msgs = [], db = fakeDb({ users: true, newPerms: false });
    const r = await init(db, { log: (m) => msgs.push(m) });
    assert.strictEqual(r.adminPassword, null); assert.ok(!db.calls.some((x) => x[0] === 'run' && /INTO (users|role_permissions)/.test(x[1]))); assert.ok(!msgs.some((m) => m.startsWith('Compte créé')));
  });
  delete process.env.ADMIN_PASSWORD;
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();

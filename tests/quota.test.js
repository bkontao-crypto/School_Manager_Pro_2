// Quotas du contrat : middleware d'application (sans PostgreSQL : base simulée du harnais). Le comptage réel n'est pas vérifié sur PostgreSQL.
const assert = require('assert'), H = require('./helpers/route-harness'), { enforceQuota } = require('../server/middleware/quota');
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (e) { ko++; console.log('  KO  ' + n + ' — ' + (e.message || e)); } };
const run = (key, tenant) => new Promise((resolve) => { let status = 200, body, nexted = false; const res = { status(c) { status = c; return this; }, json(b) { body = b; resolve({ status, body, nexted }); } }; enforceQuota(key)({ tenant }, res, (e) => { nexted = true; resolve({ status, body, nexted, err: e }); }); });
(async () => {
  await T('plafond atteint : création refusée 409 (quota_atteint), message avec consommation', async () => {
    H.setup([[/FROM students WHERE status NOT IN/, { rows: [{ n: 5 }], rowCount: 1 }]]); const r = await run('students', { quotas: { students: 5 } });
    assert.strictEqual(r.status, 409); assert.strictEqual(r.body.code, 'quota_atteint'); assert.ok(/5\/5/.test(r.body.error)); assert.ok(!r.nexted);
  });
  await T('sous le plafond : requête acceptée ; mêmes règles pour utilisateurs et classes', async () => {
    H.setup([[/FROM students/, { rows: [{ n: 4 }], rowCount: 1 }], [/FROM users/, { rows: [{ n: 9 }], rowCount: 1 }], [/FROM classes/, { rows: [{ n: 10 }], rowCount: 1 }]]);
    assert.ok((await run('students', { quotas: { students: 5 } })).nexted); assert.ok((await run('users', { quotas: { users: 10 } })).nexted); assert.strictEqual((await run('classes', { quotas: { classes: 10 } })).status, 409);
  });
  await T('sans plafond, quota null, mode mono-client ou clé absente : aucune requête SQL et passage direct', async () => {
    const log = H.setup([]);
    for (const t of [undefined, {}, { quotas: {} }, { quotas: { students: null } }, { quotas: { users: 3 } }]) assert.ok((await run('students', t)).nexted);
    assert.strictEqual(log.length, 0);
  });
  await T('erreur de comptage transmise au gestionnaire d\'erreurs (pas de création silencieuse)', async () => {
    H.setup([[/FROM students/, H.pgError('XX000', 'base indisponible')]]); const r = await run('students', { quotas: { students: 5 } }); assert.ok(r.nexted && r.err && /indisponible/.test(r.err.message));
  });
  console.log(`\n${ok} réussis, ${ko} échoué(s)`); process.exit(ko ? 1 : 0);
})();

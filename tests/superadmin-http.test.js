// Test HTTP réel (serveur Express + PostgreSQL) de l'API Superadmin et du blocage par licence.
const assert = require('assert'), crypto = require('crypto'), http = require('http'), express = require('express');
if (!process.env.DATABASE_URL) { console.log('IGNORÉ : définissez DATABASE_URL.'); process.exit(0); }
const { createDb } = require('../database/pg'), { createPlatform } = require('../server/services/platform'), e = require('../server/middleware/errors');
const R = crypto.randomBytes(3).toString('hex'), PS = 'smp_http_' + R, slug = 'h' + R;
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
(async () => {
  const pf = createPlatform({ platformDb: createDb({ schema: PS }) }); await pf.setup();
  await pf.createSuperadmin({ email: 'boss@x.ml', full_name: 'Boss', password: 'Un-Tres-Bon-Mdp-42' });
  const app = express(); app.use(express.json());
  app.use('/api/superadmin', require('../server/routes/superadmin').build(async () => pf));
  app.use(e.notFound); app.use(e.handler);
  const srv = http.createServer(app); await new Promise((r) => srv.listen(0, r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const call = async (m, p, body, tok) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  let tok, tid;
  try {
    await T('sans jeton : 401 ; mauvais mot de passe : 401', async () => { assert.strictEqual((await call('GET', '/api/superadmin/tenants')).status, 401); assert.strictEqual((await call('POST', '/api/superadmin/login', { email: 'boss@x.ml', password: 'non' })).status, 401); });
    await T('connexion puis /me', async () => { const r = await call('POST', '/api/superadmin/login', { email: 'boss@x.ml', password: 'Un-Tres-Bon-Mdp-42' }); assert.strictEqual(r.status, 200); tok = r.body.token; assert.strictEqual((await call('GET', '/api/superadmin/me', null, tok)).body.email, 'boss@x.ml'); });
    await T('création de client (201, mot de passe provisoire renvoyé), doublon 409, identifiant invalide 400', async () => {
      const r = await call('POST', '/api/superadmin/tenants', { slug, name: 'École HTTP' }, tok); assert.strictEqual(r.status, 201); assert.ok(r.body.admin_password_provisoire); tid = r.body.id;
      assert.strictEqual((await call('POST', '/api/superadmin/tenants', { slug, name: 'x' }, tok)).status, 409);
      assert.strictEqual((await call('POST', '/api/superadmin/tenants', { slug: 'A B', name: 'x' }, tok)).status, 400);
    });
    await T('activation 30 j, durée invalide 400, suspension, transition interdite 409', async () => {
      assert.strictEqual((await call('POST', `/api/superadmin/tenants/${tid}/activate`, { days: 0 }, tok)).status, 400);
      assert.strictEqual((await call('POST', `/api/superadmin/tenants/${tid}/activate`, { days: 30 }, tok)).status, 200);
      assert.strictEqual((await call('POST', `/api/superadmin/tenants/${tid}/status`, { status: 'suspendu', reason: 'test' }, tok)).status, 200);
      assert.strictEqual((await call('POST', `/api/superadmin/tenants/${tid}/status`, { status: 'suspendu' }, tok)).status, 409);
      assert.strictEqual((await call('POST', `/api/superadmin/tenants/${tid}/status`, { status: 'nimporte' }, tok)).status, 400);
      assert.strictEqual((await call('GET', '/api/superadmin/tenants', null, tok)).body.find((t) => t.id === tid).status, 'suspendu');
    });
    await T('injection dans l\'identifiant de route : 400', async () => assert.strictEqual((await call('POST', `/api/superadmin/tenants/1;drop/activate`, { days: 5 }, tok)).status, 400));
    await T('audit consultable ; déconnexion révoque le jeton', async () => {
      assert.ok((await call('GET', '/api/superadmin/audit', null, tok)).body.some((a) => a.action === 'client créé'));
      assert.strictEqual((await call('POST', '/api/superadmin/logout', null, tok)).status, 200); assert.strictEqual((await call('GET', '/api/superadmin/me', null, tok)).status, 401);
    });
  } finally {
    srv.close(); try { const a = createDb({ schema: 'public' }); for (const s of [PS, 't_' + slug]) await a.exec(`DROP SCHEMA IF EXISTS "${s}" CASCADE`); await a.close(); } catch (x) { console.log('nettoyage : ' + x.message); }
    await pf.close();
  }
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();

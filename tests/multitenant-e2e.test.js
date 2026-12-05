// Test de bout en bout : VRAI serveur (server/index.js, MULTI_TENANT=1) + VRAI PostgreSQL, requêtes HTTP.
// Couvre : connexion par client, jeton opaque, isolation des données via l'API, licence (bloqué / lecture seule), verrouillage, cache, déconnexion.
const assert = require('assert'), crypto = require('crypto'), { spawn } = require('child_process'), path = require('path');
if (!process.env.DATABASE_URL) { console.log('IGNORÉ : définissez DATABASE_URL.'); process.exit(0); }
const { createDb } = require('../database/pg'), { createPlatform } = require('../server/services/platform');
const R = crypto.randomBytes(3).toString('hex'), PS = 'smp_e2e_' + R, A = 'ea' + R, B = 'eb' + R, PORT = 3900 + Math.floor(Math.random() * 90), base = 'http://127.0.0.1:' + PORT;
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const call = async (m, p, body, tok) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
const login = (tenant, username = 'admin', password) => call('POST', '/api/auth/login', { tenant, username, password });
(async () => {
  const pf = createPlatform({ platformDb: createDb({ schema: PS }) }); await pf.setup();
  const a = await pf.createTenant({ slug: A, name: 'A', adminPassword: 'Mdp-Client-A-1' }), b = await pf.createTenant({ slug: B, name: 'B', adminPassword: 'Mdp-Client-B-1' });
  const srv = spawn('node', [path.join(__dirname, '../server/index.js')], { env: { ...process.env, MULTI_TENANT: '1', PLATFORM_SCHEMA: PS, PORT: String(PORT), NODE_ENV: 'development' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', (d) => (log += d)); srv.stderr.on('data', (d) => (log += d));
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
    await T('/api/health répond (A5 : démarrage réel du serveur)', async () => assert.strictEqual((await call('GET', '/api/health')).body.ok, true));
    await T('connexion : client manquant 400 ; client inconnu 401 ; mauvais mot de passe 401', async () => {
      assert.strictEqual((await login(undefined, 'admin', 'x')).status, 400);
      assert.strictEqual((await login('inconnu', 'admin', 'x')).status, 401);
      assert.strictEqual((await login(A, 'admin', 'faux')).status, 401);
    });
    await T('licence « preparation » : connexion refusée 403 licence_bloquee', async () => { const r = await login(A, 'admin', 'Mdp-Client-A-1'); assert.strictEqual(r.status, 403); assert.strictEqual(r.body.code, 'licence_bloquee'); });
    await pf.activate(a.id, 30); await pf.activate(b.id, 30);
    let ta, tb;
    await T('connexion A et B après activation ; jetons opaques (pas de HMAC) ', async () => {
      const ra = await login(A, 'admin', 'Mdp-Client-A-1'), rb = await login(B, 'admin', 'Mdp-Client-B-1');
      assert.strictEqual(ra.status, 200); assert.strictEqual(rb.status, 200); ta = ra.body.token; tb = rb.body.token; assert.ok(!ta.includes('.'));
      assert.strictEqual((await call('GET', '/api/auth/me', null, ta)).body.username, 'admin');
    });
    await T('mot de passe de A refusé chez B (comptes « admin » indépendants)', async () => assert.strictEqual((await login(B, 'admin', 'Mdp-Client-A-1')).status, 401));
    await T('jeton falsifié / ancien format HMAC refusé 401', async () => {
      assert.strictEqual((await call('GET', '/api/students', null, 'abc.def')).status, 401);
      assert.strictEqual((await call('GET', '/api/students')).status, 401);
    });
    await T('ISOLATION HTTP : élève créé chez A invisible chez B ; tableau de bord (cache) distinct', async () => {
      const dashB0 = (await call('GET', '/api/dashboard', null, tb)).body, dashA0 = (await call('GET', '/api/dashboard', null, ta)).body;
      const c = await call('POST', '/api/students', { last_name: 'SECRETA', first_name: 'Awa', sex: 'F' }, ta); assert.strictEqual(c.status, 201, JSON.stringify(c.body));
      const la = await call('GET', '/api/students?q=secreta', null, ta), lb = await call('GET', '/api/students?q=secreta', null, tb);
      assert.strictEqual(la.status, 200); assert.ok(JSON.stringify(la.body).includes('SECRETA')); assert.ok(!JSON.stringify(lb.body).includes('SECRETA'));
      const dA = (await call('GET', '/api/dashboard', null, ta)).body, dB = (await call('GET', '/api/dashboard', null, tb)).body;
      assert.strictEqual(JSON.stringify(dB), JSON.stringify(dashB0), 'le tableau de bord de B ne doit pas bouger');
      assert.notStrictEqual(JSON.stringify(dA), JSON.stringify(dashA0));
    });
    await T('le jeton de A ne peut pas viser B (en-tête X-Tenant ignoré)', async () => {
      const r = await fetch(base + '/api/students?q=secreta', { headers: { authorization: 'Bearer ' + ta, 'x-tenant': B } }); assert.ok(JSON.stringify(await r.json()).includes('SECRETA'));
    });
    await T('licence expirée : lecture 200, écriture 403 licence_expiree', async () => {
      await pf.db.run("UPDATE licences SET expires_at=now()-interval '1 hour' WHERE tenant_id=?", a.id);
      assert.strictEqual((await call('GET', '/api/students', null, ta)).status, 200);
      const w = await call('POST', '/api/students', { last_name: 'X', first_name: 'Y', sex: 'M' }, ta); assert.strictEqual(w.status, 403); assert.strictEqual(w.body.code, 'licence_expiree');
      assert.strictEqual((await call('GET', '/api/students', null, tb)).status, 200); // B non affecté
    });
    await T('suspension : tout est bloqué immédiatement avec le même jeton ; réactivation rétablit', async () => {
      await pf.renew(a.id, 30); await pf.setStatus(a.id, 'suspendu', { reason: 'test' });
      assert.strictEqual((await call('GET', '/api/students', null, ta)).status, 403);
      assert.strictEqual((await login(A, 'admin', 'Mdp-Client-A-1')).status, 403);
      await pf.setStatus(a.id, 'actif'); assert.strictEqual((await call('GET', '/api/students', null, ta)).status, 200);
    });
    await T('verrouillage : 5 mauvais mots de passe puis le bon est refusé ; autre client non touché', async () => {
      for (let i = 0; i < 5; i++) await login(B, 'admin', 'mauvais');
      assert.strictEqual((await login(B, 'admin', 'Mdp-Client-B-1')).status, 401);
      assert.strictEqual((await login(A, 'admin', 'Mdp-Client-A-1')).status, 200);
    });
    await T('déconnexion : le jeton est révoqué', async () => {
      assert.strictEqual((await call('POST', '/api/auth/logout', null, ta)).status, 200);
      assert.strictEqual((await call('GET', '/api/students', null, ta)).status, 401);
    });
    await T('/api/superadmin reste accessible indépendamment (401 sans jeton superadmin)', async () => assert.strictEqual((await call('GET', '/api/superadmin/tenants')).status, 401));
  } finally {
    srv.kill('SIGTERM'); await new Promise((r) => setTimeout(r, 500));
    if (ko) console.log('--- journal serveur ---\n' + log.slice(-1500));
    try { const x = createDb({ schema: 'public' }); for (const s of [PS, a.schema, b.schema]) await x.exec(`DROP SCHEMA IF EXISTS "${s}" CASCADE`); await x.close(); } catch (e) { console.log('nettoyage : ' + e.message); }
    await pf.close();
  }
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();

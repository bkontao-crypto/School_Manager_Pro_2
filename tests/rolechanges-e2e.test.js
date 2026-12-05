// Double validation des élargissements de droits (A16) : serveur réel + PostgreSQL.
const assert = require('assert'), crypto = require('crypto'), { spawn } = require('child_process'), path = require('path');
if (!process.env.DATABASE_URL) { console.log('IGNORÉ : définissez DATABASE_URL.'); process.exit(0); }
const { createDb } = require('../database/pg'), { createPlatform } = require('../server/services/platform'), { hashPassword } = require('../server/services/auth');
const R = crypto.randomBytes(3).toString('hex'), PS = 'smp_rc_' + R, SL = 'rc' + R, PORT = 3500 + Math.floor(Math.random() * 90), base = 'http://127.0.0.1:' + PORT, PW = 'Mdp-Droits-12345';
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const call = async (m, p, body, tok) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
(async () => {
  const pf = createPlatform({ platformDb: createDb({ schema: PS }) }); await pf.setup();
  const t = await pf.createTenant({ slug: SL, name: 'Droits', adminPassword: PW }); await pf.activate(t.id, 30); const db = pf.tenantDb(t.schema);
  const srv = spawn('node', [path.join(__dirname, '../server/index.js')], { env: { ...process.env, MULTI_TENANT: '1', PLATFORM_SCHEMA: PS, PORT: String(PORT), RATE_LIMIT_PER_MIN: '100000' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stderr.on('data', (d) => (log += d)); srv.stdout.on('data', (d) => (log += d));
  const login = async (u) => (await call('POST', '/api/auth/login', { tenant: SL, username: u, password: PW })).body.token;
  const perms = async (name) => (await db.all('SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id JOIN roles r ON r.id=rp.role_id WHERE r.name=?', name)).map((x) => x.code);
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
    const A1 = await login('admin'); const caissier = (await call('GET', '/api/roles', null, A1)).body.find((r) => r.name === 'caissier');
    await T('un seul administrateur : l\'élargissement s\'applique, signalé « sans second validateur » au journal', async () => {
      const r = await call('PUT', `/api/roles/${caissier.id}/permissions`, { permissions: [...caissier.perms, 'students.create'] }, A1); assert.strictEqual(r.status, 200); assert.strictEqual(r.body.second_validator, false);
      assert.ok((await perms('caissier')).includes('students.create'));
      assert.ok(await db.get("SELECT 1 x FROM audit_logs WHERE action='changement de permission (sans second validateur)'"));
    });
    const adminRole = await db.get("SELECT id FROM roles WHERE name='administrateur'");
    await db.run('INSERT INTO users(username,password_hash,full_name,role_id) VALUES(?,?,?,?)', 'admin2', hashPassword(PW), 'Admin Deux', adminRole.id); const A2 = await login('admin2');
    let pid, cur;
    await T('deux administrateurs : réduction immédiate ; élargissement en attente (202), droits inchangés', async () => {
      cur = await perms('caissier'); const red = await call('PUT', `/api/roles/${caissier.id}/permissions`, { permissions: cur.filter((c) => c !== 'students.create') }, A1); assert.strictEqual(red.status, 200); assert.ok(!(await perms('caissier')).includes('students.create'));
      const r = await call('PUT', `/api/roles/${caissier.id}/permissions`, { permissions: [...(await perms('caissier')), 'grades.read'] }, A1); assert.strictEqual(r.status, 202); pid = r.body.pending_id; assert.deepStrictEqual(r.body.added, ['grades.read']);
      assert.ok(!(await perms('caissier')).includes('grades.read'));
    });
    await T('le demandeur ne peut pas approuver sa propre demande (403)', async () => assert.strictEqual((await call('POST', `/api/role-changes/${pid}/approve`, null, A1)).status, 403));
    await T('un autre administrateur approuve : les droits s\'appliquent ; demande déjà traitée refusée', async () => {
      assert.strictEqual((await call('POST', `/api/role-changes/${pid}/approve`, null, A2)).status, 200); assert.ok((await perms('caissier')).includes('grades.read'));
      assert.strictEqual((await call('POST', `/api/role-changes/${pid}/approve`, null, A2)).status, 400);
      assert.strictEqual((await call('GET', '/api/role-changes', null, A1)).body[0].status, 'approuve');
    });
    await T('refus : droits inchangés ; permission inconnue 400 ; profil administrateur intouchable', async () => {
      const r = await call('PUT', `/api/roles/${caissier.id}/permissions`, { permissions: [...(await perms('caissier')), 'budgets.read'] }, A2); const id = r.body.pending_id; assert.strictEqual(r.status, 202);
      assert.strictEqual((await call('POST', `/api/role-changes/${id}/reject`, null, A1)).status, 200); assert.ok(!(await perms('caissier')).includes('budgets.read'));
      assert.strictEqual((await call('PUT', `/api/roles/${caissier.id}/permissions`, { permissions: ['nimporte.quoi'] }, A1)).status, 400);
      assert.strictEqual((await call('PUT', `/api/roles/${adminRole.id}/permissions`, { permissions: [] }, A1)).status, 400);
    });
    await T('un profil sans users.manage ne peut ni demander ni approuver (403)', async () => {
      const role = await db.get("SELECT id FROM roles WHERE name='directeur'"); await db.run('INSERT INTO users(username,password_hash,full_name,role_id) VALUES(?,?,?,?)', 'dir', hashPassword(PW), 'Dir', role.id); const D = await login('dir');
      assert.strictEqual((await call('PUT', `/api/roles/${caissier.id}/permissions`, { permissions: [] }, D)).status, 403); assert.strictEqual((await call('POST', `/api/role-changes/${pid}/approve`, null, D)).status, 403);
    });
  } finally {
    srv.kill('SIGTERM'); await new Promise((r) => setTimeout(r, 500));
    if (ko) console.log('--- journal serveur ---\n' + log.slice(-1800));
    try { const x = createDb({ schema: 'public' }); for (const s of [PS, t.schema]) await x.exec(`DROP SCHEMA IF EXISTS "${s}" CASCADE`); await x.close(); } catch {}
    await pf.close();
  }
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();

// Périmètres de données et droits des profils, sur le vrai serveur + PostgreSQL + données de démonstration.
const assert = require('assert'), crypto = require('crypto'), { spawn } = require('child_process'), path = require('path');
if (!process.env.DATABASE_URL) { console.log('IGNORÉ : définissez DATABASE_URL.'); process.exit(0); }
const { createDb } = require('../database/pg'), { createPlatform } = require('../server/services/platform'), { seed } = require('../database/seed.pg'), { hashPassword } = require('../server/services/auth');
const R = crypto.randomBytes(3).toString('hex'), PS = 'smp_pro_' + R, SL = 'pr' + R, PORT = 3700 + Math.floor(Math.random() * 90), base = 'http://127.0.0.1:' + PORT, PW = 'Mdp-Profil-12345';
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const call = async (m, p, body, tok) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
const items = (b) => (Array.isArray(b) ? b : b.items || b.data || b.rows || []), total = (b) => (b.total ?? items(b).length);
(async () => {
  const pf = createPlatform({ platformDb: createDb({ schema: PS }) }); await pf.setup();
  const t = await pf.createTenant({ slug: SL, name: 'Profils', adminPassword: PW }); await pf.activate(t.id, 30);
  const db = pf.tenantDb(t.schema); await seed(db, { log: () => {} });
  // utilisateurs de test : un par profil, rattachés à un enseignant / un parent de la démonstration
  const CLS = '(SELECT id FROM classes WHERE main_teacher_id=? UNION SELECT class_id FROM class_subjects WHERE teacher_id=?)'; // classes d'un enseignant : titulaire OU intervenant
  const teacher = await db.get(`SELECT * FROM (SELECT t.id,(SELECT COUNT(DISTINCT e.student_id) FROM enrollments e WHERE e.active=1 AND e.class_id IN (SELECT id FROM classes WHERE main_teacher_id=t.id UNION SELECT class_id FROM class_subjects WHERE teacher_id=t.id)) n FROM teachers t) x WHERE n>0 ORDER BY n ASC,id LIMIT 1`);
  const parent = await db.get('SELECT sp.parent_id id,COUNT(*) n FROM student_parent sp GROUP BY sp.parent_id ORDER BY n ASC LIMIT 1');
  for (const r of await db.all('SELECT id,name FROM roles WHERE name<>?', 'administrateur'))
    await db.run('INSERT INTO users(username,password_hash,full_name,role_id,teacher_id,parent_id) VALUES(?,?,?,?,?,?)', 'u_' + r.name, hashPassword(PW), r.name, r.id, teacher.id, parent.id);
  const srv = spawn('node', [path.join(__dirname, '../server/index.js')], { env: { ...process.env, MULTI_TENANT: '1', PLATFORM_SCHEMA: PS, PORT: String(PORT), RATE_LIMIT_PER_MIN: '100000' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stderr.on('data', (d) => (log += d)); srv.stdout.on('data', (d) => (log += d));
  const tok = {}; const as = async (name) => tok[name] || (tok[name] = (await call('POST', '/api/auth/login', { tenant: SL, username: name === 'admin' ? 'admin' : 'u_' + name, password: PW })).body.token);
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
    await T('19 profils créés dans le client, avec leur périmètre', async () => {
      const r = await db.all('SELECT name,scope FROM roles'); assert.strictEqual(r.length, 19); const m = Object.fromEntries(r.map((x) => [x.name, x.scope]));
      assert.deepStrictEqual([m.parent, m.enseignant, m.professeur_principal, m.eleve, m.directeur], ['parent', 'teacher', 'teacher', 'self', 'all']);
      assert.ok((await db.get('SELECT COUNT(*) n FROM role_permissions')).n > 500);
    });
    let all;
    await T('administrateur voit tous les élèves ; directeur et auditeur aussi', async () => {
      all = total((await call('GET', '/api/students?size=100', null, await as('admin'))).body); assert.ok(all >= 50);
      for (const r of ['directeur', 'auditeur', 'surveillant_general']) assert.strictEqual(total((await call('GET', '/api/students?size=100', null, await as(r))).body), all, r);
    });
    await T('enseignant et professeur principal : uniquement les élèves de leurs classes', async () => {
      const exp = teacher.n; assert.ok(exp < all, 'jeu de données : ' + exp + ' vs ' + all);
      for (const r of ['enseignant', 'professeur_principal']) assert.strictEqual(total((await call('GET', '/api/students?size=100', null, await as(r))).body), exp, r);
    });
    await T('parent : uniquement ses enfants', async () => assert.strictEqual(total((await call('GET', '/api/students?size=100', null, await as('parent'))).body), parent.n));
    await T('élève sans rattachement : aucune donnée ; routes de classes, finances, tableau de bord : 403 ; notifications accessibles', async () => {
      const e = await as('eleve'); assert.strictEqual(total((await call('GET', '/api/students?size=100', null, e)).body), 0);
      for (const p of ['/api/grades/assessments?class_id=1', '/api/payments', '/api/classes', '/api/dashboard']) assert.strictEqual((await call('GET', p, null, e)).status, 403, p);
      assert.strictEqual((await call('GET', '/api/notifications', null, e)).status, 200);
    });
    await T('auditeur : lecture oui, écriture 403', async () => {
      const a = await as('auditeur'); assert.strictEqual((await call('GET', '/api/students', null, a)).status, 200);
      assert.strictEqual((await call('POST', '/api/students', { last_name: 'X', first_name: 'Y', sex: 'M' }, a)).status, 403);
    });
    await T('caissier : pas de création d\'élève ; comptable : pas de notes ; enseignant : pas de finances', async () => {
      assert.strictEqual((await call('POST', '/api/students', { last_name: 'X', first_name: 'Y', sex: 'M' }, await as('caissier'))).status, 403);
      assert.strictEqual((await call('GET', '/api/payments', null, await as('enseignant'))).status, 403);
      assert.strictEqual((await call('GET', '/api/payments', null, await as('comptable'))).status, 200);
      assert.strictEqual((await call('GET', '/api/grades/assessments', null, await as('caissier'))).status, 403);
    });
    await T('secrétaire crée un élève (201) ; seul l\'administrateur accède à la gestion des utilisateurs', async () => {
      assert.strictEqual((await call('POST', '/api/students', { last_name: 'NOUVEAU', first_name: 'Test', sex: 'M' }, await as('secrétaire'))).status, 201);
      assert.strictEqual((await call('GET', '/api/users', null, await as('informaticien'))).status, 403);
      assert.strictEqual((await call('GET', '/api/users', null, await as('admin'))).status, 200);
    });
    await T('accès direct à une fiche élève hors périmètre : 403/404 pour l\'enseignant, parent et élève', async () => {
      const outside = (await db.get('SELECT s.id FROM students s WHERE s.id NOT IN (SELECT e.student_id FROM enrollments e WHERE e.active=1 AND e.class_id IN ' + CLS + ') AND s.id NOT IN (SELECT student_id FROM student_parent WHERE parent_id=?) LIMIT 1', teacher.id, teacher.id, parent.id)).id;
      for (const r of ['enseignant', 'parent', 'eleve']) { const s = (await call('GET', '/api/students/' + outside, null, await as(r))).status; assert.ok([403, 404].includes(s), r + ' -> ' + s); }
      assert.strictEqual((await call('GET', '/api/students/' + outside, null, await as('admin'))).status, 200);
    });
  } finally {
    srv.kill('SIGTERM'); await new Promise((r) => setTimeout(r, 500));
    if (ko) console.log('--- journal serveur ---\n' + log.slice(-1500));
    try { const x = createDb({ schema: 'public' }); for (const s of [PS, t.schema]) await x.exec(`DROP SCHEMA IF EXISTS "${s}" CASCADE`); await x.close(); } catch {}
    await pf.close();
  }
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();

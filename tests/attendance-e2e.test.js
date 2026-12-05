// Phase 10 : appel numérique par séance, consolidation journalière, alertes sans doublon avec état d'envoi, justificatifs et validation.
const assert = require('assert'), crypto = require('crypto'), { spawn } = require('child_process'), path = require('path');
if (!process.env.DATABASE_URL) { console.log('IGNORÉ : définissez DATABASE_URL.'); process.exit(0); }
const { createDb } = require('../database/pg'), { createPlatform } = require('../server/services/platform'), { seed } = require('../database/seed.pg');
const R = crypto.randomBytes(3).toString('hex'), PS = 'smp_att_' + R, SL = 'su' + R, SL2 = 'sv' + R, PORT = 3600 + Math.floor(Math.random() * 90), base = 'http://127.0.0.1:' + PORT, PW = 'Mdp-Eleve-12345';
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const call = async (m, p, body, tok, type) => { const r = await fetch(base + p, { method: m, headers: { ...(type ? { 'content-type': type } : body && typeof body !== 'string' ? { 'content-type': 'application/json' } : {}), ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body === undefined || body === null ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }); const ct = r.headers.get('content-type') || ''; return { status: r.status, body: ct.includes('json') ? await r.json().catch(() => ({})) : await r.text() }; };
const items = (b) => (Array.isArray(b) ? b : b.items || b.data || b.rows || []), total = (b) => (b.total ?? items(b).length);
(async () => {
  const pf = createPlatform({ platformDb: createDb({ schema: PS }) }); await pf.setup();
  const t = await pf.createTenant({ slug: SL, name: 'Présences', adminPassword: PW }), t2 = await pf.createTenant({ slug: SL2, name: 'Autre', adminPassword: PW }); await pf.activate(t.id, 30); await pf.activate(t2.id, 30);
  const db = pf.tenantDb(t.schema); await seed(db, { log: () => {} }); await pf.tenantDb(t2.schema).run("INSERT INTO settings(key,value) VALUES('school_name','Autre école') ON CONFLICT DO NOTHING");
  const srv = spawn('node', [path.join(__dirname, '../server/index.js')], { env: { ...process.env, MULTI_TENANT: '1', PLATFORM_SCHEMA: PS, PORT: String(PORT), RATE_LIMIT_PER_MIN: '100000' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stderr.on('data', (d) => (log += d)); srv.stdout.on('data', (d) => (log += d));
  const login = async (u, p = PW, tn = SL) => (await call('POST', '/api/auth/login', { tenant: tn, username: u, password: p })).body.token;
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
    const A = await login('admin'), hp = require('../server/services/auth').hashPassword(PW), mk = (m, p, b, tok = A) => call(m, p, b, tok);
    const mkUser = async (u, role, tid) => { const r = await db.get('SELECT id FROM roles WHERE name=?', role); await db.run('INSERT INTO users(username,password_hash,full_name,role_id,teacher_id) VALUES(?,?,?,?,?)', u, hp, u, r.id, tid ?? null); return login(u); };
    const cl = await db.get('SELECT e.class_id FROM enrollments e WHERE e.active=1 AND EXISTS(SELECT 1 FROM class_subjects cs WHERE cs.class_id=e.class_id AND cs.teacher_id IS NOT NULL) GROUP BY e.class_id HAVING COUNT(*)>=3 ORDER BY e.class_id LIMIT 1');
    const cid = cl.class_id, studs = (await db.all('SELECT student_id FROM enrollments WHERE class_id=? AND active=1 ORDER BY student_id LIMIT 3', cid)).map((x) => x.student_id), [s1, s2, s3] = studs;
    const cs = await db.get('SELECT subject_id,teacher_id FROM class_subjects WHERE class_id=? AND teacher_id IS NOT NULL ORDER BY id LIMIT 1', cid), other = await db.get('SELECT id FROM teachers WHERE id<>? ORDER BY id LIMIT 1', cs.teacher_id);
    const dayAgo = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10), D0 = dayAgo(1), call1 = (entries, st = '08:00', date = D0, tok = A, sid = cs.subject_id) => mk('PUT', '/api/attendance/session', { class_id: cid, subject_id: sid, date, start_time: st, entries }, tok);
    const notifs = async () => (await db.get("SELECT COUNT(*) n FROM notifications WHERE title='Alerte assiduité'")).n;
    await T('appel par séance : saisie, relecture, relance identique sans modification', async () => {
      const r = await call1([{ student_id: s1, status: 'présent' }, { student_id: s2, status: 'retard', minutes_late: 10 }, { student_id: s3, status: 'absent' }]); assert.strictEqual(r.status, 200, JSON.stringify(r.body)); assert.strictEqual(r.body.changed, 3);
      const g = (await mk('GET', `/api/attendance/session?class_id=${cid}&subject_id=${cs.subject_id}&date=${D0}&start_time=08:00`)).body; assert.strictEqual(g.students.find((s) => s.id === s2).status, 'retard'); assert.strictEqual(g.students.find((s) => s.id === s2).minutes_late, 10);
      assert.strictEqual((await call1([{ student_id: s1, status: 'présent' }, { student_id: s2, status: 'retard', minutes_late: 10 }, { student_id: s3, status: 'absent' }])).body.changed, 0);
    });
    await T('appel par séance : validations (hors classe, statut, motif, futur, matière, heure)', async () => {
      assert.strictEqual((await call1([{ student_id: 999999, status: 'absent' }])).status, 400); assert.strictEqual((await call1([{ student_id: s1, status: 'dormi' }])).status, 400);
      assert.strictEqual((await call1([{ student_id: s1, status: 'absence justifiée' }])).status, 400); assert.strictEqual((await call1([{ student_id: s1, status: 'retard', minutes_late: -3 }])).status, 400);
      assert.strictEqual((await call1([{ student_id: s1, status: 'absent' }], '08:00', dayAgo(-3))).status, 400); assert.strictEqual((await call1([{ student_id: s1, status: 'absent' }], '8h')).status, 400);
      assert.strictEqual((await call1([{ student_id: s1, status: 'absent' }], '08:00', D0, A, 999999)).status, 400);
    });
    await T('appel par séance : un enseignant ne fait l\'appel que de ses matières', async () => {
      const own = await mkUser('ens_own', 'enseignant', cs.teacher_id), foreign = await mkUser('ens_other', 'enseignant', other.id);
      assert.strictEqual((await call1([{ student_id: s1, status: 'présent' }], '09:00', D0, foreign)).status, 403); assert.strictEqual((await call1([{ student_id: s1, status: 'présent' }], '09:00', D0, own)).status, 200);
    });
    await T('consolidation : absent à toutes les séances du jour => absence journalière ; une présence l\'empêche', async () => {
      const d = dayAgo(2); await call1([{ student_id: s1, status: 'absent' }, { student_id: s2, status: 'absent' }], '08:00', d); await call1([{ student_id: s1, status: 'absent' }, { student_id: s2, status: 'présent' }], '09:00', d);
      assert.ok(await db.get("SELECT 1 x FROM attendance WHERE student_id=? AND date=? AND status='absent'", s1, d)); assert.ok(!await db.get('SELECT 1 x FROM attendance WHERE student_id=? AND date=?', s2, d), 's2 était présent à une séance');
    });
    await T('alertes : créées une seule fois par situation, envoyées, état conservé, relance sans doublon', async () => {
      for (const n of [10, 9, 8, 7, 6]) await db.run("INSERT INTO attendance(student_id,class_id,date,status) VALUES(?,?,?,'absent') ON CONFLICT DO NOTHING", s3, cid, dayAgo(n));
      const n0 = await notifs(); const r = await call1([{ student_id: s3, status: 'absent' }], '10:00', D0); assert.strictEqual(r.status, 200); assert.ok(r.body.alerts_created >= 1, JSON.stringify(r.body));
      const rows = (await mk('GET', `/api/attendance/alerts?student_id=${s3}`)).body, abs = rows.filter((a) => a.rule === 'absences_30j'); assert.strictEqual(abs.length, 1); assert.strictEqual(abs[0].status, 'envoyée'); assert.ok(abs[0].sent_at); assert.strictEqual(abs[0].attempts, 1);
      const n1 = await notifs(); assert.ok(n1 > n0);
      await call1([{ student_id: s3, status: 'absent' }], '11:00', D0); await call1([{ student_id: s3, status: 'absent' }], '08:00', D0);
      assert.strictEqual((await mk('GET', `/api/attendance/alerts?student_id=${s3}`)).body.filter((a) => a.rule === 'absences_30j').length, 1, 'aucun doublon'); assert.strictEqual(await notifs(), n1, 'aucune notification en double');
    });
    await T('alertes : relance des échecs par /alerts/dispatch, droits (périmètre) respectés', async () => {
      const a = await db.get("SELECT id FROM attendance_alerts WHERE student_id=? AND rule='absences_30j'", s3); await db.run("UPDATE attendance_alerts SET status='échec',last_error='simulé' WHERE id=?", a.id);
      const r = await mk('POST', '/api/attendance/alerts/dispatch', {}); assert.strictEqual(r.status, 200); assert.ok(r.body.sent >= 1); const now = await db.get('SELECT status,attempts,last_error FROM attendance_alerts WHERE id=?', a.id); assert.strictEqual(now.status, 'envoyée'); assert.strictEqual(now.attempts, 2); assert.strictEqual(now.last_error, null);
      const E = await login('ens_own'); assert.strictEqual((await mk('GET', '/api/attendance/alerts', null, E)).status, 403); assert.strictEqual((await mk('POST', '/api/attendance/alerts/dispatch', {}, E)).status, 403);
    });
    await T('appel journalier existant : mêmes alertes sans doublon (plus de notification isolée à 5 absences)', async () => {
      const before = (await db.get('SELECT COUNT(*) n FROM attendance_alerts WHERE student_id=?', s3)).n; const r = await mk('PUT', '/api/attendance/class/' + cid, { date: D0, entries: [{ student_id: s3, status: 'absent' }, { student_id: s1, status: 'présent' }] }); assert.strictEqual(r.status, 200, JSON.stringify(r.body));
      assert.strictEqual((await db.get('SELECT COUNT(*) n FROM attendance_alerts WHERE student_id=?', s3)).n, before);
    });
    let jid;
    await T('justificatif : dépôt, périodes invalides, chevauchement refusé, droits', async () => {
      const S = await mkUser('sec10', 'secrétaire', null), body = { student_id: s3, from_date: dayAgo(10), to_date: dayAgo(6), reason: 'Paludisme', document_ref: 'Certificat Dr X n°123' };
      const r = await mk('POST', '/api/attendance/justifications', body, S); assert.strictEqual(r.status, 201, JSON.stringify(r.body)); jid = r.body.id;
      assert.strictEqual((await mk('POST', '/api/attendance/justifications', { ...body, from_date: dayAgo(7), to_date: dayAgo(5) }, S)).status, 400, 'chevauchement');
      assert.strictEqual((await mk('POST', '/api/attendance/justifications', { ...body, from_date: dayAgo(1), to_date: dayAgo(3) }, S)).status, 400); assert.strictEqual((await mk('POST', '/api/attendance/justifications', { ...body, reason: ' ', from_date: dayAgo(30), to_date: dayAgo(29) }, S)).status, 400);
      assert.strictEqual((await mk('POST', '/api/attendance/justifications', { ...body, from_date: dayAgo(200), to_date: dayAgo(100) }, S)).status, 400, '60 jours max');
      const P = await mkUser('par10', 'parent', null); assert.strictEqual((await mk('POST', '/api/attendance/justifications', body, P)).status, 403);
    });
    await T('justificatif : validation (hiérarchie), conversion des absences de la période, double décision et refus motivé', async () => {
      const S = await login('sec10'); assert.strictEqual((await mk('POST', `/api/attendance/justifications/${jid}/decision`, { decision: 'validé' }, S)).status, 403, 'secrétaire ne valide pas');
      const D = await mkUser('dir10', 'directeur', null); assert.strictEqual((await mk('POST', `/api/attendance/justifications/${jid}/decision`, { decision: 'peut-être' }, D)).status, 400);
      const v = await mk('POST', `/api/attendance/justifications/${jid}/decision`, { decision: 'validé' }, D); assert.strictEqual(v.status, 200, JSON.stringify(v.body)); assert.ok(v.body.days_updated >= 3);
      assert.ok(!await db.get("SELECT 1 x FROM attendance WHERE student_id=? AND date BETWEEN ? AND ? AND status='absent'", s3, dayAgo(10), dayAgo(6))); assert.ok(await db.get("SELECT 1 x FROM attendance WHERE student_id=? AND date=? AND status='absence justifiée'", s3, dayAgo(8)));
      assert.ok(await db.get("SELECT 1 x FROM attendance WHERE student_id=? AND date=? AND status='absent'", s3, D0), 'hors période : inchangé');
      assert.strictEqual((await mk('POST', `/api/attendance/justifications/${jid}/decision`, { decision: 'refusé', note: 'x' }, D)).status, 400, 'déjà traité');
      const j2 = (await mk('POST', '/api/attendance/justifications', { student_id: s2, from_date: dayAgo(40), to_date: dayAgo(39), reason: 'Famille' }, S)).body.id;
      assert.strictEqual((await mk('POST', `/api/attendance/justifications/${j2}/decision`, { decision: 'refusé' }, D)).status, 400, 'motif du refus requis'); assert.strictEqual((await mk('POST', `/api/attendance/justifications/${j2}/decision`, { decision: 'refusé', note: 'Pièce illisible' }, D)).status, 200);
      assert.strictEqual((await mk('GET', '/api/attendance/justifications?status=refusé', null, D)).body.length, 1);
    });
    await T('justificatif : le déposant ne valide pas son propre justificatif', async () => {
      const j = (await mk('POST', '/api/attendance/justifications', { student_id: s1, from_date: dayAgo(50), to_date: dayAgo(49), reason: 'Test' })).body.id;
      const r = await mk('POST', `/api/attendance/justifications/${j}/decision`, { decision: 'validé' }); assert.strictEqual(r.status, 400); assert.ok(/propre/.test(r.body.error));
    });
    await T('isolation : un autre établissement ne voit ni alertes ni justificatifs', async () => {
      const B = await login('admin', PW, SL2); assert.strictEqual((await mk('GET', '/api/attendance/alerts', null, B)).body.length, 0); assert.strictEqual((await mk('GET', '/api/attendance/justifications', null, B)).body.length, 0);
    });
  } finally {
    srv.kill('SIGTERM'); await new Promise((r) => setTimeout(r, 500));
    if (ko) console.log('--- journal serveur ---\n' + log.slice(-2000));
    try { const x = createDb({ schema: 'public' }); for (const s of [PS, t.schema, t2.schema]) await x.exec(`DROP SCHEMA IF EXISTS "${s}" CASCADE`); await x.close(); } catch {}
    await pf.close();
  }
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();



// Phase 15 : LMS sur PostgreSQL réel et serveur HTTP réel — cours, publication ciblée, devoirs, quiz, progression, isolation.
// À lancer : DATABASE_URL=… node tests/lms-e2e.test.js (écrit à la suite des Phases 9 à 14 ; JAMAIS exécuté dans l'environnement de développement sans PostgreSQL).
const assert = require('assert'), crypto = require('crypto'), { spawn } = require('child_process'), path = require('path');
if (!process.env.DATABASE_URL) { console.log('IGNORÉ : définissez DATABASE_URL.'); process.exit(0); }
const { createDb } = require('../database/pg'), { createPlatform } = require('../server/services/platform'), { seed } = require('../database/seed.pg');
const R = crypto.randomBytes(3).toString('hex'), PS = 'smp_lms_' + R, SL = 'su' + R, SL2 = 'sv' + R, PORT = 3800 + Math.floor(Math.random() * 90), base = 'http://127.0.0.1:' + PORT, PW = 'Mdp-Eleve-12345';
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const call = async (m, p, body, tok, type) => { const r = await fetch(base + p, { method: m, headers: { ...(type ? { 'content-type': type } : body && typeof body !== 'string' ? { 'content-type': 'application/json' } : {}), ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body === undefined || body === null ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }); const ct = r.headers.get('content-type') || ''; return { status: r.status, body: ct.includes('json') ? await r.json().catch(() => ({})) : await r.text() }; };
const items = (b) => (Array.isArray(b) ? b : b.items || b.data || b.rows || []), total = (b) => (b.total ?? items(b).length);
(async () => {
  const pf = createPlatform({ platformDb: createDb({ schema: PS }) }); await pf.setup();
  const t = await pf.createTenant({ slug: SL, name: 'Ecole LMS', adminPassword: PW }), t2 = await pf.createTenant({ slug: SL2, name: 'Autre', adminPassword: PW }); await pf.activate(t.id, 30); await pf.activate(t2.id, 30);
  const db = pf.tenantDb(t.schema); await seed(db, { log: () => {} }); await pf.tenantDb(t2.schema).run("INSERT INTO settings(key,value) VALUES('school_name','Autre école') ON CONFLICT DO NOTHING");
  const srv = spawn('node', [path.join(__dirname, '../server/index.js')], { env: { ...process.env, MULTI_TENANT: '1', PLATFORM_SCHEMA: PS, PORT: String(PORT), RATE_LIMIT_PER_MIN: '100000' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stderr.on('data', (d) => (log += d)); srv.stdout.on('data', (d) => (log += d));

  const login = async (u, p = PW, tn = SL) => (await call('POST', '/api/auth/login', { tenant: tn, username: u, password: p })).body.token;
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
    const A = await login('admin'), hp = require('../server/services/auth').hashPassword(PW), mk = (m, p, b, tok = A) => call(m, p, b, tok);
    const mkU = async (u, role, extra = {}) => { const r = await db.get('SELECT id FROM roles WHERE name=?', role); const id = await db.insert('INSERT INTO users(username,password_hash,full_name,role_id,teacher_id,student_id,parent_id) VALUES(?,?,?,?,?,?,?)', u, hp, u, r.id, extra.teacher ?? null, extra.student ?? null, extra.parent ?? null); return { id, tok: await login(u) }; };
    // Décision D-H en attente : le profil « élève » n'a pas de droits LMS par défaut ; on les accorde ici, sur la base de test seulement.
    for (const code of ['lms_courses.read', 'lms_assignments.read', 'lms_assignments.create', 'lms_quizzes.read', 'lms_quizzes.create']) await db.run("INSERT INTO role_permissions(role_id,permission_id) SELECT r.id,p.id FROM roles r,permissions p WHERE r.name='eleve' AND p.code=? ON CONFLICT DO NOTHING", code);
    const cs = await db.get('SELECT cs.class_id,cs.subject_id,cs.teacher_id FROM class_subjects cs WHERE cs.teacher_id IS NOT NULL ORDER BY cs.id LIMIT 1'), kids = (await db.all('SELECT student_id FROM enrollments WHERE class_id=? AND active=1 ORDER BY student_id LIMIT 3', cs.class_id)).map((x) => x.student_id), [s1, s2, s3] = kids;
    const par = await db.get('SELECT parent_id FROM student_parent WHERE student_id=? LIMIT 1', s1), other = await db.get('SELECT cs.teacher_id FROM class_subjects cs WHERE cs.teacher_id<>? LIMIT 1', cs.teacher_id);
    const TEA = await mkU('prof15', 'enseignant', { teacher: cs.teacher_id }), TEO = await mkU('prof15b', 'enseignant', { teacher: other.teacher_id }), ST1 = await mkU('el15a', 'eleve', { student: s1 }), ST2 = await mkU('el15b', 'eleve', { student: s2 }), PAR = await mkU('par15', 'parent', { parent: par.parent_id });
    const iso = (min) => new Date(Date.now() + min * 60000).toISOString().slice(0, 19), notifs = async (uid) => (await db.get("SELECT COUNT(*) n FROM notifications WHERE user_id=? AND category='cours'", uid)).n;
    let course, item1, item2, asg, quiz;
    await T('cours : création par le titulaire, refus pour un autre enseignant et pour un élève, doublon', async () => {
      let r = await mk('POST', '/api/lms/courses', { class_id: cs.class_id, subject_id: cs.subject_id, title: 'Algèbre T1' }, TEA.tok); assert.strictEqual(r.status, 201, JSON.stringify(r.body)); course = r.body.id;
      assert.strictEqual((await mk('POST', '/api/lms/courses', { class_id: cs.class_id, subject_id: cs.subject_id, title: 'Algèbre T1' }, TEA.tok)).status, 400); assert.strictEqual((await mk('POST', '/api/lms/courses', { class_id: cs.class_id, subject_id: cs.subject_id, title: 'Pirate' }, TEO.tok)).status, 403); assert.strictEqual((await mk('POST', '/api/lms/courses', { class_id: cs.class_id, subject_id: cs.subject_id, title: 'Élève' }, ST1.tok)).status, 403);
      assert.strictEqual((await mk('GET', '/api/lms/courses/' + course, null, ST1.tok)).status, 404, 'brouillon invisible pour l\'élève'); assert.strictEqual((await mk('GET', '/api/lms/courses/' + course, null, TEO.tok)).status, 404, 'autre enseignant : introuvable');
      assert.strictEqual((await mk('PUT', `/api/lms/courses/${course}/status`, { status: 'publié' }, TEA.tok)).status, 200);
    });
    await T('publication ciblée : un contenu pour toute la classe, un autre pour un seul élève ; fenêtre de disponibilité', async () => {
      item1 = (await mk('POST', `/api/lms/courses/${course}/items`, { kind: 'texte', title: 'Chapitre 1', body: 'Les équations', publish: true }, TEA.tok)).body.id;
      item2 = (await mk('POST', `/api/lms/courses/${course}/items`, { kind: 'lien', title: 'Soutien', url: 'https://exemple.org/soutien', audience: 'élèves', student_ids: [s2], publish: true }, TEA.tok)).body.id; assert.ok(item1 && item2);
      await mk('POST', `/api/lms/courses/${course}/items`, { kind: 'texte', title: 'Plus tard', body: 'x', publish: true, available_from: iso(600) }, TEA.tok); await mk('POST', `/api/lms/courses/${course}/items`, { kind: 'texte', title: 'Brouillon', body: 'x' }, TEA.tok);
      const v1 = (await mk('GET', '/api/lms/courses/' + course, null, ST1.tok)).body, v2 = (await mk('GET', '/api/lms/courses/' + course, null, ST2.tok)).body;
      assert.deepStrictEqual(v1.items.map((x) => x.title), ['Chapitre 1']); assert.deepStrictEqual(v2.items.map((x) => x.title).sort(), ['Chapitre 1', 'Soutien']); assert.ok(!/targets/.test(JSON.stringify(v1)));
      assert.strictEqual((await mk('POST', `/api/lms/items/${item2}/done`, null, ST1.tok)).status, 404, 'contenu ciblé pour un autre élève'); assert.strictEqual((await mk('POST', `/api/lms/items/${item1}/done`, null, ST1.tok)).status, 200);
      assert.strictEqual((await mk('POST', `/api/lms/courses/${course}/items`, { kind: 'lien', title: 'X', url: 'javascript:alert(1)' }, TEA.tok)).status, 400);
    });
    await T('devoir : publication notifie les élèves ; remise à l\'heure, remplacement, correction, figée après correction', async () => {
      asg = (await mk('POST', `/api/lms/courses/${course}/assignments`, { title: 'Devoir 1', instructions: 'Résolvez', due_at: iso(120), max_score: 20 }, TEA.tok)).body.id; assert.ok(asg);
      assert.strictEqual((await mk('GET', '/api/lms/assignments/' + asg, null, ST1.tok)).status, 404, 'brouillon'); const before = await notifs(ST1.id);
      assert.strictEqual((await mk('PUT', `/api/lms/assignments/${asg}/status`, { status: 'publié' }, TEA.tok)).status, 200); assert.strictEqual(await notifs(ST1.id), before + 1, 'élève prévenu'); assert.ok((await notifs(ST2.id)) >= 1);
      let r = await mk('POST', `/api/lms/assignments/${asg}/submit`, { body: 'Ma réponse' }, ST1.tok); assert.deepStrictEqual([r.status, r.body.late, r.body.version], [201, false, 1]); r = await mk('POST', `/api/lms/assignments/${asg}/submit`, { body: 'Version 2' }, ST1.tok); assert.deepStrictEqual([r.status, r.body.version], [200, 2]);
      assert.strictEqual((await mk('POST', `/api/lms/assignments/${asg}/submit`, { body: 'x' }, PAR.tok)).status, 403, 'un parent ne rend pas de devoir'); const list = (await mk('GET', `/api/lms/assignments/${asg}/submissions`, null, TEA.tok)).body; assert.strictEqual(list.find((x) => x.student_id === s1).status, 'rendu'); assert.strictEqual(list.find((x) => x.student_id === s2).status, 'non rendu');
      const sub = list.find((x) => x.student_id === s1).submission_id; assert.strictEqual((await mk('PUT', `/api/lms/submissions/${sub}/grade`, { score: 25 }, TEA.tok)).status, 400); assert.strictEqual((await mk('PUT', `/api/lms/submissions/${sub}/grade`, { score: 16, feedback: 'Bien' }, TEO.tok)).status, 404);
      assert.strictEqual((await mk('PUT', `/api/lms/submissions/${sub}/grade`, { score: 16, feedback: 'Bien' }, TEA.tok)).status, 200); assert.strictEqual((await mk('POST', `/api/lms/assignments/${asg}/submit`, { body: 'Trop tard' }, ST1.tok)).status, 409, 'remise corrigée figée');
      const mine = (await mk('GET', '/api/lms/assignments/' + asg, null, ST1.tok)).body; assert.strictEqual(mine.submissions[0].score, 16);
    });
    await T('devoir en retard : refusé par défaut, accepté et marqué si autorisé', async () => {
      const a2 = (await mk('POST', `/api/lms/courses/${course}/assignments`, { title: 'Devoir 2', due_at: iso(60), allow_late: 0 }, TEA.tok)).body.id; await mk('PUT', `/api/lms/assignments/${a2}/status`, { status: 'publié' }, TEA.tok);
      await db.run("UPDATE lms_assignments SET due_at=to_char((now() at time zone 'utc') - interval '1 hour','YYYY-MM-DD HH24:MI:SS') WHERE id=?", a2); assert.strictEqual((await mk('POST', `/api/lms/assignments/${a2}/submit`, { body: 'x' }, ST2.tok)).status, 409);
      await mk('PUT', `/api/lms/assignments/${a2}`, { allow_late: 1 }, TEA.tok); const r = await mk('POST', `/api/lms/assignments/${a2}/submit`, { body: 'x' }, ST2.tok); assert.deepStrictEqual([r.status, r.body.late], [201, true]);
    });
    await T('quiz : création, publication, tentative sans réponses exposées, correction automatique, plafond de tentatives', async () => {
      const Q = [{ kind: 'unique', text: '2+2 ?', options: ['3', '4'], answer: 1, points: 2 }, { kind: 'multiple', text: 'Pairs', options: ['1', '2', '4'], answer: [1, 2] }, { kind: 'vrai_faux', text: 'Le soleil est une étoile', answer: true }, { kind: 'courte', text: 'Capitale du Mali', answer: ['Bamako'] }];
      let r = await mk('POST', `/api/lms/courses/${course}/quizzes`, { title: 'Quiz 1', max_attempts: 1, time_limit_min: 30, questions: Q }, TEA.tok); assert.strictEqual(r.status, 201, JSON.stringify(r.body)); quiz = r.body.id;
      assert.strictEqual((await mk('POST', `/api/lms/quizzes/${quiz}/attempts`, null, ST1.tok)).status, 404, 'brouillon'); assert.strictEqual((await mk('PUT', `/api/lms/quizzes/${quiz}/status`, { status: 'publié' }, TEA.tok)).status, 200);
      const staff = (await mk('GET', '/api/lms/quizzes/' + quiz, null, TEA.tok)).body; assert.strictEqual(staff.questions[0].answer, 1); assert.ok(!/answer|"questions"/.test(JSON.stringify((await mk('GET', '/api/lms/quizzes/' + quiz, null, ST1.tok)).body)));
      r = await mk('POST', `/api/lms/quizzes/${quiz}/attempts`, null, ST1.tok); assert.strictEqual(r.status, 201); assert.ok(!/"answer"/.test(JSON.stringify(r.body)), 'aucune réponse envoyée à l\'élève'); const ids = r.body.questions.map((q) => q.id), att = r.body.attempt.id;
      assert.strictEqual((await mk('PUT', '/api/lms/attempts/' + att, { answers: {} }, ST2.tok)).status, 404, 'tentative d\'autrui');
      r = await mk('PUT', '/api/lms/attempts/' + att, { answers: { [ids[0]]: 1, [ids[1]]: [1, 2], [ids[2]]: false, [ids[3]]: ' bamako ' } }, ST1.tok); assert.deepStrictEqual([r.status, r.body.score, r.body.max, r.body.late], [200, 4, 5, false]); assert.ok(!/"answer"/.test(JSON.stringify(r.body)));
      assert.strictEqual((await mk('PUT', '/api/lms/attempts/' + att, { answers: {} }, ST1.tok)).status, 409, 'double envoi'); assert.strictEqual((await mk('POST', `/api/lms/quizzes/${quiz}/attempts`, null, ST1.tok)).status, 409, 'plafond atteint'); assert.strictEqual((await mk('PUT', `/api/lms/quizzes/${quiz}`, { questions: Q }, TEA.tok)).status, 409, 'questions figées');
      const res = (await mk('GET', `/api/lms/quizzes/${quiz}/results`, null, TEA.tok)).body; assert.strictEqual(res.students.find((s) => s.student_id === s1).retained.score, 4); assert.strictEqual((await mk('GET', `/api/lms/quizzes/${quiz}/results`, null, ST1.tok)).status, 403);
    });
    await T('quiz : deux départs simultanés = une seule tentative ouverte (index unique partiel)', async () => {
      await db.run('UPDATE lms_quizzes SET max_attempts=3 WHERE id=?', quiz); const rs = await Promise.all([mk('POST', `/api/lms/quizzes/${quiz}/attempts`, null, ST2.tok), mk('POST', `/api/lms/quizzes/${quiz}/attempts`, null, ST2.tok), mk('POST', `/api/lms/quizzes/${quiz}/attempts`, null, ST2.tok)]);
      assert.ok(rs.every((x) => [200, 201, 409].includes(x.status)), rs.map((x) => x.status).join()); assert.strictEqual((await db.get('SELECT COUNT(*) n FROM lms_attempts WHERE quiz_id=? AND student_id=? AND submitted_at IS NULL', quiz, s2)).n, 1);
    });
    await T('quiz chronométré : tentative expirée = rendue en retard et notée 0', async () => {
      const open = await db.get('SELECT id FROM lms_attempts WHERE quiz_id=? AND student_id=? AND submitted_at IS NULL', quiz, s2); await db.run("UPDATE lms_attempts SET deadline_at=to_char((now() at time zone 'utc') - interval '5 minutes','YYYY-MM-DD HH24:MI:SS') WHERE id=?", open.id);
      const r = await mk('PUT', '/api/lms/attempts/' + open.id, { answers: {} }, ST2.tok); assert.deepStrictEqual([r.status, r.body.late, r.body.score], [200, true, 0]);
    });
    await T('parent : lecture seule du cours de son enfant ; ni remise, ni tentative, ni détail de quiz', async () => {
      assert.strictEqual((await mk('GET', '/api/lms/courses/' + course, null, PAR.tok)).status, 200); assert.strictEqual((await mk('POST', `/api/lms/quizzes/${quiz}/attempts`, null, PAR.tok)).status, 403); assert.strictEqual((await mk('GET', '/api/lms/quizzes/' + quiz, null, PAR.tok)).status, 403);
      assert.strictEqual((await mk('POST', `/api/lms/courses/${course}/items`, { kind: 'texte', title: 'x', body: 'x' }, PAR.tok)).status, 403); assert.strictEqual((await mk('PUT', `/api/lms/courses/${course}/status`, { status: 'archivé' }, PAR.tok)).status, 403);
    });
    await T('progression : tableau de la classe pour l\'enseignant, ses propres chiffres pour l\'élève', async () => {
      const m = (await mk('GET', `/api/lms/courses/${course}/progress`, null, TEA.tok)).body, row = m.students.find((s) => s.student_id === s1); assert.ok(row.items.done >= 1 && row.assignments.submitted === 1 && row.assignments.graded === 1 && row.quizzes.attempted === 1 && row.overall_pct > 0);
      const own = (await mk('GET', `/api/lms/courses/${course}/progress`, null, ST1.tok)).body; assert.deepStrictEqual(own.students.map((s) => s.student_id), [s1]); assert.strictEqual(own.summary, undefined);
    });
    await T('isolation entre établissements : le cours n\'existe pas chez l\'autre client', async () => {
      const A2 = await login('admin', PW, SL2); assert.strictEqual((await mk('GET', '/api/lms/courses/' + course, null, A2)).status, 404); assert.deepStrictEqual((await mk('GET', '/api/lms/courses', null, A2)).body, []);
    });
  } finally {
    srv.kill('SIGTERM'); await new Promise((r) => setTimeout(r, 500));
    if (ko) console.log('--- journal serveur ---\n' + log.slice(-2000));
    try { const x = createDb({ schema: 'public' }); for (const s of [PS, t.schema, t2.schema]) await x.exec(`DROP SCHEMA IF EXISTS "${s}" CASCADE`); await x.close(); } catch {}
    await pf.close();
  }
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();




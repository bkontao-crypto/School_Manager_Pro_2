// Routes et services convertis à PostgreSQL (P4), module par module : années scolaires, matières, inscriptions, notifications, affectations, services notify / access / family. Sans Express ni serveur (voir tests/helpers/route-harness.js).
const assert = require('assert'); const H = require('./helpers/route-harness');
let ok = 0, ko = 0; const T = async (name, fn) => { try { await fn(); ok++; console.log('  OK  ' + name); } catch (e) { ko++; console.log('  KO  ' + name + ' — ' + e.message); } };
const rows = (r) => ({ rows: r, rowCount: r.length }), auditIn = (log) => log.filter((l) => /INTO audit_logs/.test(l[0]));

(async () => {
  const years = require('../server/routes/years'), subjects = require('../server/routes/subjects');
  await T('années : GET liste', async () => { H.setup([[/FROM school_years ORDER BY label DESC/, rows([{ id: 1, label: '2026-2027' }])]]); const r = await H.call(years, 'get', '/'); assert.deepStrictEqual(r, { status: 200, body: [{ id: 1, label: '2026-2027' }] }); });
  await T('années : validations (libellé, mode, dates) -> 400', async () => {
    H.setup([]); for (const [b, m] of [[{ label: '2026' }, /AAAA-AAAA/], [{ label: '2026-2027', period_mode: 'x' }, /Mode de période/], [{ label: '2026-2027', start_date: '2027-01-01', end_date: '2026-01-01' }, /précéder/]]) { const r = await H.call(years, 'post', '/', { body: b }); assert.strictEqual(r.status, 400); assert.match(r.body.error, m); }
  });
  await T('années : création -> 201 + identifiant + audit', async () => { const log = H.setup([[/INSERT INTO school_years/, rows([{ id: 7 }])]]); const r = await H.call(years, 'post', '/', { body: { label: '2027-2028' } }); assert.deepStrictEqual(r, { status: 201, body: { id: 7 } }); assert.strictEqual(auditIn(log).length, 1); assert.deepStrictEqual(log[0][1], ['2027-2028', null, null, 'trimestre']); });
  await T('années : doublon (23505) -> 400 « existe déjà »', async () => { H.setup([[/INSERT INTO school_years/, H.pgError('23505')]]); const r = await H.call(years, 'post', '/', { body: { label: '2027-2028' } }); assert.strictEqual(r.status, 400); assert.match(r.body.error, /existe déjà/); });
  await T('années : erreur inattendue -> 500 « Erreur serveur » (sans fuite de détails)', async () => { const e = console.error; console.error = () => {}; H.setup([[/INSERT INTO school_years/, H.pgError('42P01', 'relation absente')]]); const r = await H.call(years, 'post', '/', { body: { label: '2027-2028' } }); console.error = e; assert.deepStrictEqual(r, { status: 500, body: { error: 'Erreur serveur' } }); });
  await T('années : année en cours = une transaction (UPDATE, UPDATE, audit)', async () => {
    const log = H.setup([[/SELECT 1 AS x FROM school_years/, rows([{ x: 1 }])]]); const r = await H.call(years, 'put', '/3/current'); assert.deepStrictEqual(r, { status: 200, body: { ok: true } });
    assert.deepStrictEqual(log.slice(1).map((l) => l[0].split(' ').slice(0, 3).join(' ')), ['BEGIN', 'UPDATE school_years SET', 'UPDATE school_years SET', 'INSERT INTO audit_logs(user_id,action,module,entity_id,old_value,new_value,ip)'.split(' ').slice(0, 3).join(' '), 'COMMIT']);
  });
  await T('années : identifiant inconnu -> 400 ; identifiant illisible (22P02) -> 400 « Paramètre invalide »', async () => {
    H.setup([]); let r = await H.call(years, 'put', '/99/current'); assert.strictEqual(r.status, 400); assert.match(r.body.error, /introuvable/);
    H.setup([[/SELECT 1 AS x FROM school_years/, H.pgError('22P02')]]); r = await H.call(years, 'put', '/abc/current'); assert.deepStrictEqual(r, { status: 400, body: { error: 'Paramètre invalide' } });
  });
  await T('années : l\'audit échoue -> la transaction est annulée (ROLLBACK, jamais COMMIT)', async () => {
    const e = console.error; console.error = () => {}; const log = H.setup([[/SELECT 1 AS x FROM school_years/, rows([{ x: 1 }])], [/INTO audit_logs/, H.pgError('23503')]]); const r = await H.call(years, 'put', '/3/current'); console.error = e;
    assert.strictEqual(r.status, 409); const ops = log.map((l) => l[0]); assert.ok(ops.includes('ROLLBACK') && !ops.includes('COMMIT'));
  });
  await T('matières : liste (non archivées par défaut, ?archived=1 pour tout)', async () => {
    let log = H.setup([[/FROM subjects s/, rows([{ id: 1, name: 'Maths' }])]]); let r = await H.call(subjects, 'get', '/'); assert.strictEqual(r.status, 200); assert.deepStrictEqual(log[0][1], ['0']); assert.ok(/\$1::text='1'/.test(log[0][0]));
    log = H.setup([[/FROM subjects s/, rows([])]]); await H.call(subjects, 'get', '/', { query: { archived: '1' } }); assert.deepStrictEqual(log[0][1], ['1']);
  });
  await T('matières : détail 404 / avec affectations', async () => {
    H.setup([]); assert.strictEqual((await H.call(subjects, 'get', '/5')).status, 404);
    H.setup([[/FROM subjects WHERE id/, rows([{ id: 5, code: 'MATH' }])], [/FROM class_subjects cs/, rows([{ id: 1, class: 'C1' }])]]); const r = await H.call(subjects, 'get', '/5'); assert.deepStrictEqual(r.body, { id: 5, code: 'MATH', assignments: [{ id: 1, class: 'C1' }] });
  });
  await T('matières : création normalise le code, valide, détecte le doublon', async () => {
    const log = H.setup([[/INSERT INTO subjects/, rows([{ id: 9 }])]]); let r = await H.call(subjects, 'post', '/', { body: { code: ' math ', name: ' Maths ', coefficient: '3', weekly_hours: '' } });
    assert.deepStrictEqual(r, { status: 201, body: { id: 9 } }); assert.deepStrictEqual(log[0][1], ['MATH', 'Maths', 3, null, null]);
    for (const [b, m] of [[{ code: '', name: 'x' }, /Code et nom/], [{ code: 'A', name: 'x', coefficient: 0 }, /Coefficient/], [{ code: 'A', name: 'x', weekly_hours: -1 }, /horaire/]]) { r = await H.call(subjects, 'post', '/', { body: b }); assert.strictEqual(r.status, 400); assert.match(r.body.error, m); }
    H.setup([[/INSERT INTO subjects/, H.pgError('23505')]]); r = await H.call(subjects, 'post', '/', { body: { code: 'MATH', name: 'Maths' } }); assert.strictEqual(r.status, 400); assert.match(r.body.error, /code de matière existe déjà/);
  });
  await T('matières : modification fusionne l\'existant et auditionne ; 400 si absente', async () => {
    const log = H.setup([[/SELECT \* FROM subjects WHERE id/, rows([{ id: 5, code: 'MATH', name: 'Maths', coefficient: 3, level: null, weekly_hours: null, status: 'actif' }])]]);
    const r = await H.call(subjects, 'put', '/5', { body: { name: 'Mathématiques' } }); assert.deepStrictEqual(r.body, { ok: true }); const u = log.find((l) => /^UPDATE subjects/.test(l[0])); assert.deepStrictEqual(u[1], ['MATH', 'Mathématiques', 3, null, null, 'actif', 5]); assert.strictEqual(auditIn(log).length, 1);
    H.setup([]); assert.strictEqual((await H.call(subjects, 'put', '/5', { body: {} })).status, 400);
  });
  await T('matières : suppression = archivage', async () => { const log = H.setup([[/SELECT \* FROM subjects WHERE id/, rows([{ id: 5, code: 'MATH' }])]]); const r = await H.call(subjects, 'delete', '/5'); assert.deepStrictEqual(r.body, { ok: true }); assert.ok(log.some((l) => /status='archivé'/.test(l[0]))); });
  // ---- P4 (lot 2) : inscriptions, notifications, affectations, services notify / access / family
  const enrollments = require('../server/routes/enrollments'), notifications = require('../server/routes/notifications'), assignments = require('../server/routes/assignments');
  const { enroll } = require('../server/services/enrollment'), family = require('../server/services/family'), { notifyRoles } = require('../server/services/notify'), access = require('../server/services/access'), pgdb = require('../database/pg');
  const REQ = { user: { id: 1 }, ip: '127.0.0.1' }, ops = (log) => log.map((l) => l[0].split(' ').slice(0, 2).join(' '));
  const enrAnswers = (o = {}) => [[/FROM students WHERE id=\$1 FOR UPDATE/, rows([{ id: 5, status: 'actif', ...o.student }])], [/FROM classes WHERE id=\$1 AND archived=0 FOR UPDATE/, rows([{ id: 2, name: '6A', school_year_id: 1, capacity: 30, ...o.cls }])],
    [/SELECT 1 AS x FROM enrollments/, rows(o.already ? [{ x: 1 }] : [])], [/COUNT\(\*\) n FROM enrollments/, rows([{ n: o.count ?? 10 }])], [/FROM enrollments e JOIN classes/, rows(o.prev === false ? [] : [{ id: 4, name: '6B' }])]];
  await T('inscriptions : succès -> 201, élève et classe verrouillés (dans cet ordre), une seule transaction, audit', async () => {
    const log = H.setup(enrAnswers()); const r = await H.call(enrollments, 'post', '/', { body: { student_id: 5, class_id: 2 } }); assert.deepStrictEqual(r, { status: 201, body: { student_id: 5, class: '6A' } });
    const t = log.map((l) => l[0]); assert.ok(t.findIndex((s) => /FROM students WHERE id=\$1 FOR UPDATE/.test(s)) < t.findIndex((s) => /FROM classes WHERE id=\$1 AND archived=0 FOR UPDATE/.test(s)));
    assert.deepStrictEqual(ops(log).filter((o) => /^(BEGIN|COMMIT|ROLLBACK)/.test(o)), ['BEGIN', 'COMMIT']); assert.ok(t.some((s) => /^UPDATE enrollments SET active=0/.test(s))); assert.ok(t.some((s) => /ON CONFLICT\(student_id,school_year_id,class_id\)/.test(s)));
    const mv = log.find((l) => /INTO student_movements/.test(l[0])); assert.deepStrictEqual(mv[1], [5, 'inscription', '6B', '6A', null, 1]); assert.strictEqual(auditIn(log).length, 1);
  });
  await T('inscriptions : réinscription avec décision -> mouvement « redoublement » / « passage en classe supérieure »', async () => {
    for (const [d, m] of [['redoublement', 'redoublement'], ['passage', 'passage en classe supérieure']]) { const log = H.setup(enrAnswers({ prev: false })); await H.call(enrollments, 'post', '/', { body: { student_id: 5, class_id: 2, type: 'réinscription', decision: d } }); assert.strictEqual(log.find((l) => /INTO student_movements/.test(l[0]))[1][1], m); assert.ok(!log.some((l) => /^UPDATE enrollments SET active=0/.test(l[0]))); }
  });
  await T('inscriptions : refus (type, décision, élève/classe inconnus, non actif, déjà inscrit, classe pleine) -> 400 et ROLLBACK', async () => {
    const cases = [[{ body: { student_id: 5, class_id: 2, type: 'x' } }, {}, /Type invalide/], [{ body: { student_id: 5, class_id: 2, decision: 'x' } }, {}, /Décision invalide/], [{ body: { student_id: 5, class_id: 2 } }, { student: { status: 'archivé' } }, /Élève non actif/],
      [{ body: { student_id: 5, class_id: 2 } }, { already: true }, /déjà inscrit/], [{ body: { student_id: 5, class_id: 2 } }, { count: 30 }, /Classe pleine \(6A\)/]];
    for (const [req, o, m] of cases) { const log = H.setup(enrAnswers(o)); const r = await H.call(enrollments, 'post', '/', req); assert.strictEqual(r.status, 400, m); assert.match(r.body.error, m); assert.ok(ops(log).includes('ROLLBACK') && !ops(log).includes('COMMIT')); }
    let log = H.setup([]); let r = await H.call(enrollments, 'post', '/', { body: { student_id: 9, class_id: 2 } }); assert.match(r.body.error, /Élève introuvable/);
    H.setup([[/FROM students WHERE id/, rows([{ id: 5, status: 'actif' }])]]); r = await H.call(enrollments, 'post', '/', { body: { student_id: 5, class_id: 9 } }); assert.match(r.body.error, /Classe introuvable/);
  });
  await T('inscriptions : appelée dans une transaction (réinscription en lot) -> point de sauvegarde, l\'échec n\'annule que cette inscription', async () => {
    const log = H.setup(enrAnswers({ count: 30 })); const res = await pgdb.tx(async (t) => { const out = []; try { await enroll(t, REQ, { student_id: 5, class_id: 2 }); } catch (e) { out.push(e.message); } await t.run('SELECT 1 AS ok'); return out; });
    assert.deepStrictEqual(res, ['Classe pleine (6A)']); const o = ops(log); assert.ok(o.includes('SAVEPOINT smp_sp_1') && o.includes('ROLLBACK TO') && o.includes('COMMIT') && !o.includes('ROLLBACK'));
  });
  await T('notifications : lecture (non lus + 30 dernières, par utilisateur OU rôle, état lu par utilisateur) et « tout lire »', async () => {
    const U = { user: { id: 1, role: 'x', role_id: 7, perms: new Set() } }; let log = H.setup([[/COUNT\(\*\) n FROM notifications/, rows([{ n: 3 }])], [/FROM notifications WHERE .* ORDER BY id DESC LIMIT 30/, rows([{ id: 8, title: 'T', is_read: 0 }])]]);
    let r = await H.call(notifications, 'get', '/', U); assert.deepStrictEqual(r, { status: 200, body: { unread: 3, rows: [{ id: 8, title: 'T', is_read: 0 }] } }); assert.deepStrictEqual(log.map((l) => l[1]), [[1, 7, 1], [1, 1, 7]]);
    log = H.setup([]); r = await H.call(notifications, 'put', '/read-all', U); assert.deepStrictEqual(r.body, { ok: true }); assert.deepStrictEqual(log[0][1], [1, 1, 7]); assert.ok(/INSERT INTO notification_reads\(notification_id,user_id\) SELECT id,\$1 FROM notifications WHERE is_read=0 AND \(user_id=\$2 OR role_id=\$3\)/.test(log[0][0]));
  });
  const asg = (o = {}) => [[/FROM classes WHERE id=\$1 AND archived=0/, rows(o.noClass ? [] : [{ id: 1, name: '6A' }])], [/FROM subjects WHERE id=\$1 AND status='actif'/, rows([{ id: 2, name: 'Maths' }])], [/FROM teachers WHERE id=\$1 AND archived=0/, rows([{ id: 3, last_name: 'Diop', first_name: 'A' }])],
    [/SELECT 1 AS x FROM class_subjects/, rows(o.dup ? [{ x: 1 }] : [])], [/COUNT\(\*\) n FROM class_subjects/, rows([{ n: o.others ?? 0 }])], [/INSERT INTO class_subjects/, rows([{ id: 11 }])]];
  await T('affectations : création -> 201 + identifiant, insertion et audit dans une même transaction', async () => {
    const log = H.setup(asg()); const r = await H.call(assignments, 'post', '/', { body: { class_id: 1, subject_id: 2, teacher_id: 3, coefficient: '2' } }); assert.deepStrictEqual(r, { status: 201, body: { id: 11 } });
    assert.deepStrictEqual(ops(log).filter((o) => /^(BEGIN|COMMIT|ROLLBACK)/.test(o)), ['BEGIN', 'COMMIT']); assert.deepStrictEqual(log.find((l) => /INSERT INTO class_subjects/.test(l[0]))[1], [1, 2, 3, '2']); assert.strictEqual(auditIn(log).length, 1);
  });
  await T('affectations : refus (classe absente, doublon, 2e enseignant sans justification, coefficient) -> 400 ; avec justification -> 201', async () => {
    const B = { class_id: 1, subject_id: 2, teacher_id: 3 };
    for (const [o, b, m] of [[{ noClass: true }, B, /Classe introuvable/], [{ dup: true }, B, /déjà affecté/], [{ others: 1 }, B, /justification/], [{}, { ...B, coefficient: 0 }, /Coefficient invalide/]]) { H.setup(asg(o)); const r = await H.call(assignments, 'post', '/', { body: b }); assert.strictEqual(r.status, 400, String(m)); assert.match(r.body.error, m); }
    H.setup(asg({ others: 1 })); assert.strictEqual((await H.call(assignments, 'post', '/', { body: { ...B, justification: 'Co-enseignement' } })).status, 201);
  });
  await T('affectations : doublon concurrent (23505 à l\'insertion) -> 409, ROLLBACK', async () => {
    const e = console.error; console.error = () => {}; const a = asg(); a[5] = [/INSERT INTO class_subjects/, H.pgError('23505')]; const log = H.setup(a); const r = await H.call(assignments, 'post', '/', { body: { class_id: 1, subject_id: 2, teacher_id: 3 } }); console.error = e; assert.strictEqual(r.status, 409); assert.ok(ops(log).includes('ROLLBACK'));
  });
  await T('affectations : retrait (404-like 400, bloqué par des évaluations, succès atomique)', async () => {
    H.setup([]); let r = await H.call(assignments, 'delete', '/4'); assert.strictEqual(r.status, 400); assert.match(r.body.error, /Affectation introuvable/);
    const row = rows([{ id: 4, class_id: 1, subject_id: 2, teacher_id: 3, class: '6A', subject: 'Maths' }]);
    H.setup([[/FROM class_subjects cs JOIN classes/, row], [/SELECT 1 AS x FROM assessments/, rows([{ x: 1 }])]]); r = await H.call(assignments, 'delete', '/4'); assert.strictEqual(r.status, 400); assert.match(r.body.error, /évaluations existent/);
    const log = H.setup([[/FROM class_subjects cs JOIN classes/, row]]); r = await H.call(assignments, 'delete', '/4'); assert.deepStrictEqual(r.body, { ok: true }); assert.deepStrictEqual(ops(log).filter((o) => /^(BEGIN|COMMIT)/.test(o)), ['BEGIN', 'COMMIT']); assert.ok(log.some((l) => /^DELETE FROM class_subjects/.test(l[0])));
  });
  await T('services notify : une insertion par rôle existant, rôle inconnu ignoré', async () => {
    const log = H.setup([[/FROM roles WHERE name/, (t, v) => rows(v[0] === 'directeur' ? [{ id: 4 }] : [])]]); await notifyRoles(pgdb, ['directeur', 'inconnu'], 'T', undefined);
    const ins = log.filter((l) => /INTO notifications/.test(l[0])); assert.strictEqual(ins.length, 1); assert.deepStrictEqual(ins[0][1], [4, 'T', null]);
  });
  await T('services access : canSeeClass (parent refusé, direction autorisée, enseignant selon la base, ?1/?2 réutilisés)', async () => {
    H.setup([]); assert.strictEqual(await access.canSeeClass({ role: 'parent' }, 1), false); assert.strictEqual(await access.canSeeClass({ role: 'directeur' }, 1), true);
    let log = H.setup([[/FROM classes WHERE id=\$1 AND main_teacher_id=\$2 UNION/, rows([{ x: 1 }])]]); assert.strictEqual(await access.canSeeClass({ role: 'enseignant', teacher_id: 8 }, 3), true); assert.deepStrictEqual(log[0][1], [3, 8]); assert.ok(/class_id=\$1 AND teacher_id=\$2/.test(log[0][0]));
    H.setup([]); assert.strictEqual(await access.canSeeClass({ role: 'enseignant', teacher_id: 8 }, 3), false);
    assert.strictEqual(access.validDate('2026-10-27'), true); assert.strictEqual(access.validDate('2999-01-01'), false); assert.strictEqual(access.validDate('2999-01-01', { future: true }), true);
  });
  await T('services family : lien parent-enfant (succès atomique, doublon, père déjà enregistré, parent absent)', async () => {
    const base = [[/SELECT id FROM students WHERE id=\$1/, rows([{ id: 1 }])], [/SELECT id FROM parents WHERE id=\$1/, rows([{ id: 2 }])]];
    let log = H.setup(base); await family.link(pgdb, REQ, 1, 2, 'père'); assert.deepStrictEqual(ops(log).filter((o) => /^(BEGIN|COMMIT)/.test(o)), ['BEGIN', 'COMMIT']); assert.deepStrictEqual(log.find((l) => /INTO student_parent/.test(l[0]))[1], [1, 2, 'père', 1]); assert.strictEqual(auditIn(log).length, 1);
    const fail = async (answers, args, m) => { const lg = H.setup(answers); await assert.rejects(() => family.link(pgdb, REQ, ...args), (e) => e.status === 400 && m.test(e.message)); assert.ok(ops(lg).includes('ROLLBACK')); };
    await fail([...base, [/SELECT 1 AS x FROM student_parent WHERE student_id=\$1 AND parent_id=\$2/, rows([{ x: 1 }])]], [1, 2], /déjà lié/);
    await fail([...base, [/AND relation=\$2/, rows([{ x: 1 }])]], [1, 2, 'mère'], /déjà un\(e\) mère/); await fail([base[0]], [1, 2], /Parent introuvable/); await fail(base, [1, 2, 'cousin'], /Lien invalide/);
  });
  await T('services family : retrait du lien (dernier responsable légal protégé)', async () => {
    const link = [[/SELECT \* FROM student_parent/, rows([{ student_id: 1, parent_id: 2, relation: 'père', is_legal_guardian: 1 }])]];
    let lg = H.setup(link); await assert.rejects(() => family.unlink(pgdb, REQ, 1, 2), (e) => e.status === 400 && /seul responsable légal/.test(e.message)); assert.ok(!lg.some((l) => /^DELETE/.test(l[0])));
    lg = H.setup([...link, [/parent_id!=\$2 AND is_legal_guardian=1/, rows([{ x: 1 }])]]); await family.unlink(pgdb, REQ, 1, 2); assert.ok(lg.some((l) => /^DELETE FROM student_parent/.test(l[0]))); assert.strictEqual(auditIn(lg).length, 1);
    H.setup([]); await assert.rejects(() => family.unlink(pgdb, REQ, 1, 2), /Lien introuvable/);
  });
  // ---- P4 (lot 3) : enseignants
  const teachers = require('../server/routes/teachers');
  await T('enseignants : liste paginée, recherche et options', async () => {
    let log = H.setup([[/COUNT\(\*\) n FROM teachers/, rows([{ n: 2 }])], [/FROM teachers t .*LIMIT/, rows([{ id: 3, last_name: 'Diallo', classes_count: 1 }])]]);
    let r = await H.call(teachers, 'get', '/', { query: { page: '2', size: '10', q: 'DIAL' } });
    assert.strictEqual(r.body.total, 2); assert.strictEqual(r.body.page, 2); assert.deepStrictEqual(log[0][1], ['%dial%']); assert.deepStrictEqual(log[1][1], ['%dial%', 10, 10]);
    log = H.setup([[/FROM teachers WHERE archived=0/, rows([{ id: 3, matricule: 'ENS-003' }])]]); r = await H.call(teachers, 'get', '/options'); assert.strictEqual(r.body[0].matricule, 'ENS-003');
  });
  await T('enseignants : validation et création atomique, matricule généré sous verrou, audit', async () => {
    H.setup([]); let r = await H.call(teachers, 'post', '/', { body: { first_name: 'Awa' } }); assert.strictEqual(r.status, 400); assert.match(r.body.error, /Nom et prénom requis/);
    const log = H.setup([[/MAX\(id\),0\)\+1 AS n FROM teachers/, rows([{ n: 8 }])], [/INSERT INTO teachers/, rows([{ id: 8 }])]]);
    r = await H.call(teachers, 'post', '/', { body: { last_name: 'Traoré', first_name: 'Awa', email: 'awa@example.org' } });
    assert.deepStrictEqual(r, { status: 201, body: { id: 8 } }); assert.ok(log.some(l => /pg_advisory_xact_lock/.test(l[0]))); assert.deepStrictEqual(log.filter(l => /^(BEGIN|COMMIT|ROLLBACK)/.test(l[0])).map(l => l[0]), ['BEGIN', 'COMMIT']); assert.strictEqual(auditIn(log).length, 1);
    const ins = log.find(l => /INSERT INTO teachers/.test(l[0])); assert.strictEqual(ins[1][0], 'ENS-008');
  });
  await T('enseignants : doublon de matricule -> erreur fonctionnelle 400 et rollback', async () => {
    const log = H.setup([[/MAX\(id\),0\)\+1 AS n FROM teachers/, rows([{ n: 2 }])], [/INSERT INTO teachers/, H.pgError('23505')]]);
    const r = await H.call(teachers, 'post', '/', { body: { last_name: 'Keita', first_name: 'Moussa' } }); assert.strictEqual(r.status, 400); assert.match(r.body.error, /Matricule déjà utilisé/); assert.ok(log.some(l => l[0] === 'ROLLBACK'));
  });
  await T('enseignants : détail avec expérience, affectations, classes principales et performances', async () => {
    const log = H.setup([[/SELECT \* FROM teachers WHERE id/, rows([{ id: 4, last_name: 'Keita' }])], [/FROM teacher_experience/, rows([{ years: 2 }, { years: '3' }])], [/AS class,y.label AS year/, rows([])], [/AS year FROM classes c JOIN school_years/, rows([])], [/AS avg,COUNT\(g.id\) AS grades/, rows([])]]);
    const r = await H.call(teachers, 'get', '/4'); assert.strictEqual(r.body.years_experience, 5); assert.deepStrictEqual(r.body.assignments, []); assert.ok(log.some(l => /GROUP BY a.class_id,a.subject_id,c.name,sb.name/.test(l[0])));
    H.setup([]); assert.strictEqual((await H.call(teachers, 'get', '/99')).status, 404);
  });
  await T('enseignants : archivage bloqué si encore affecté, sinon transaction et audit', async () => {
    H.setup([[/SELECT \* FROM teachers WHERE id/, rows([{ id: 4, matricule: 'ENS-004' }])], [/SELECT COUNT\(\*\) n FROM classes/, rows([{ n: 1 }])], [/SELECT COUNT\(\*\) n FROM class_subjects/, rows([{ n: 0 }])]]);
    let r = await H.call(teachers, 'delete', '/4'); assert.strictEqual(r.status, 400); assert.match(r.body.error, /enseignant principal de 1 classe/);
    const log = H.setup([[/SELECT \* FROM teachers WHERE id/, rows([{ id: 4, matricule: 'ENS-004' }])], [/SELECT COUNT\(\*\) n FROM classes/, rows([{ n: 0 }])], [/SELECT COUNT\(\*\) n FROM class_subjects/, rows([{ n: 0 }])]]);
    r = await H.call(teachers, 'delete', '/4'); assert.deepStrictEqual(r.body, { ok: true }); assert.ok(log.some(l => /SET archived=1,status='archivé'/.test(l[0]))); assert.deepStrictEqual(log.filter(l => /^(BEGIN|COMMIT|ROLLBACK)/.test(l[0])).map(l => l[0]), ['BEGIN', 'COMMIT']); assert.strictEqual(auditIn(log).length, 1);
  });
  await T('enseignants : parcours professionnel créé avec audit, validations et suppression ciblée', async () => {
    let log = H.setup([[/SELECT 1 AS x FROM teachers/, rows([{ x: 1 }])], [/INSERT INTO teacher_experience/, rows([{ id: 9 }])]]);
    let r = await H.call(teachers, 'post', '/4/experience', { body: { school: 'École A', years: 3 } }); assert.deepStrictEqual(r, { status: 201, body: { id: 9 } }); assert.strictEqual(auditIn(log).length, 1);
    H.setup([[/SELECT 1 AS x FROM teachers/, rows([{ x: 1 }])]]); r = await H.call(teachers, 'post', '/4/experience', { body: { years: -1 } }); assert.strictEqual(r.status, 400);
    const del = H.setup([[/DELETE FROM teacher_experience/, (sql, vals) => ({ rows: [], rowCount: vals[0] === '9' && vals[1] === '4' ? 1 : 0 })]]); r = await H.call(teachers, 'delete', '/4/experience/9'); assert.deepStrictEqual(r.body, { ok: true }); assert.strictEqual(auditIn(del).length, 1);
  });
  // ---- P4 (lot 4) : classes
  const classes = require('../server/routes/classes');
  await T('classes : liste par année courante ou toutes les années', async () => {
    let log = H.setup([[/SELECT id FROM school_years WHERE is_current=1/, rows([{ id: 6 }])], [/FROM classes c JOIN school_years/, rows([{ id: 2, name: '6A', effectif: 20 }])]]);
    let r = await H.call(classes, 'get', '/'); assert.strictEqual(r.body[0].effectif, 20); assert.deepStrictEqual(log[1][1], [6]);
    log = H.setup([[/FROM classes c JOIN school_years/, rows([])]]); r = await H.call(classes, 'get', '/', { query: { year_id: 'all' } }); assert.deepStrictEqual(r.body, []); assert.deepStrictEqual(log[0][1], []);
  });
  await T('classes : détail, listes liées et contrôle d’accès enseignant asynchrone', async () => {
    const answers = [[/FROM classes c JOIN school_years/, rows([{ id: 2, name: '6A' }])], [/FROM classes WHERE id=\$1 AND main_teacher_id=\$2 UNION/, rows([])], [/FROM enrollments e JOIN students/, rows([])], [/FROM class_subjects cs JOIN subjects/, rows([])]];
    H.setup(answers); let r = await H.call(classes, 'get', '/2', { user: { id: 2, role: 'enseignant', teacher_id: 8, perms: new Set(['classes.read']) } }); assert.strictEqual(r.status, 403); assert.match(r.body.error, /Accès refusé/);
    const okAnswers = [[/FROM classes c JOIN school_years/, rows([{ id: 2, name: '6A' }])], [/FROM classes WHERE id=\$1 AND main_teacher_id=\$2 UNION/, rows([{ x: 1 }])], [/FROM enrollments e JOIN students/, rows([])], [/FROM class_subjects cs JOIN subjects/, rows([])]];
    H.setup(okAnswers); r = await H.call(classes, 'get', '/2', { user: { id: 2, role: 'enseignant', teacher_id: 8, perms: new Set(['classes.read']) } }); assert.strictEqual(r.status, 200); assert.deepStrictEqual(r.body.students, []); assert.deepStrictEqual(r.body.history, []);
  });
  await T('classes : création validée, audit transactionnel et doublon traduit', async () => {
    H.setup([]); let r = await H.call(classes, 'post', '/', { body: { name: '6A', level: 'collège' } }); assert.strictEqual(r.status, 400); assert.match(r.body.error, /Année scolaire invalide/);
    const log = H.setup([[/SELECT id FROM school_years WHERE is_current=1/, rows([{ id: 6 }])], [/SELECT 1 AS x FROM school_years WHERE id=/, rows([{ x: 1 }])], [/INSERT INTO classes/, rows([{ id: 12 }])]]);
    r = await H.call(classes, 'post', '/', { body: { name: '6A', level: 'collège' } }); assert.deepStrictEqual(r, { status: 201, body: { id: 12 } }); assert.strictEqual(auditIn(log).length, 1); assert.deepStrictEqual(log.filter(l => /^(BEGIN|COMMIT|ROLLBACK)/.test(l[0])).map(l => l[0]), ['BEGIN', 'COMMIT']);
    H.setup([[/SELECT id FROM school_years WHERE is_current=1/, rows([{ id: 6 }])], [/SELECT 1 AS x FROM school_years WHERE id=/, rows([{ x: 1 }])], [/INSERT INTO classes/, H.pgError('23505')]]);
    r = await H.call(classes, 'post', '/', { body: { name: '6A', level: 'collège' } }); assert.strictEqual(r.status, 400); assert.match(r.body.error, /portant ce nom existe déjà/);
  });
  await T('classes : capacité protégée par effectif et archivage refusé si la classe n’est pas vide', async () => {
    H.setup([[/SELECT \* FROM classes WHERE id=/, rows([{ id: 2, name: '6A', level: 'collège', capacity: 30, status: 'actif' }])], [/SELECT COUNT\(\*\) n FROM enrollments/, rows([{ n: 12 }])]]);
    let r = await H.call(classes, 'put', '/2', { body: { capacity: 10 } }); assert.strictEqual(r.status, 400); assert.match(r.body.error, /Capacité inférieure/);
    H.setup([[/SELECT \* FROM classes WHERE id=/, rows([{ id: 2, name: '6A' }])], [/SELECT COUNT\(\*\) n FROM enrollments/, rows([{ n: 2 }])]]);
    r = await H.call(classes, 'delete', '/2'); assert.strictEqual(r.status, 400); assert.match(r.body.error, /2 élève\(s\) inscrit/);
  });
  // ---- P4 (lot 5) : parents
  const parents = require('../server/routes/parents');
  await T('parents : liste paginée et recherche paramétrée', async () => {
    const log = H.setup([[/COUNT\(\*\) n FROM parents/, rows([{ n: 4 }])], [/FROM parents p WHERE/, rows([{ id: 2, last_name: 'Traoré', children_count: 1 }])]]);
    const r = await H.call(parents, 'get', '/', { query: { page: '2', size: '10', q: 'Tra' } });
    assert.deepStrictEqual(r.body, { page: 2, size: 10, total: 4, rows: [{ id: 2, last_name: 'Traoré', children_count: 1 }] });
    assert.deepStrictEqual(log[1][1], ['%tra%', 10, 10]);
  });
  await T('parents : création valide -> 201 et audit dans la même transaction', async () => {
    const log = H.setup([[/INSERT INTO parents/, rows([{ id: 13 }])]]);
    const r = await H.call(parents, 'post', '/', { body: { last_name: 'Traoré', first_name: 'Awa', phone: '+223 70000000' } });
    assert.deepStrictEqual(r, { status: 201, body: { id: 13 } });
    assert.deepStrictEqual(log.filter(l => /^(BEGIN|COMMIT|ROLLBACK)/.test(l[0])).map(l => l[0]), ['BEGIN', 'COMMIT']); assert.strictEqual(auditIn(log).length, 1);
    const invalid = await H.call(parents, 'post', '/', { body: { last_name: '', first_name: 'Awa' } }); assert.strictEqual(invalid.status, 400);
  });
  await T('parents : modification fusionne les champs existants et journalise dans la transaction', async () => {
    const log = H.setup([[/SELECT \* FROM parents WHERE id/, rows([{ id: 3, last_name: 'Diallo', first_name: 'Mariam', phone: null, phone2: null, email: null, address: null, profession: null }])]]);
    const r = await H.call(parents, 'put', '/3', { body: { phone: '70000000' } });
    assert.deepStrictEqual(r.body, { ok: true }); assert.ok(log.some(l => /^UPDATE parents SET/.test(l[0]))); assert.strictEqual(auditIn(log).length, 1); assert.deepStrictEqual(log.filter(l => /^(BEGIN|COMMIT|ROLLBACK)/.test(l[0])).map(l => l[0]), ['BEGIN', 'COMMIT']);
  });
  await T('parents : archivage interdit si des enfants restent liés', async () => {
    H.setup([[/SELECT \* FROM parents WHERE id/, rows([{ id: 3, last_name: 'Diallo' }])], [/COUNT\(\*\) n FROM student_parent/, rows([{ n: 2 }])]]);
    const r = await H.call(parents, 'delete', '/3'); assert.strictEqual(r.status, 400); assert.match(r.body.error, /2 enfant/);
  });
  await T('parents : liaison enfant passe par le service transactionnel', async () => {
    const log = H.setup([[/FROM students WHERE id/, rows([{ id: 8 }])], [/FROM parents WHERE id/, rows([{ id: 3 }])], [/SELECT 1 AS x FROM student_parent/, rows([])]]);
    const r = await H.call(parents, 'post', '/3/children', { body: { student_id: 8, relation: 'mère', is_legal_guardian: 1 } });
    assert.deepStrictEqual(r, { status: 201, body: { ok: true } }); assert.ok(log.some(l => /INSERT INTO student_parent/.test(l[0]))); assert.strictEqual(auditIn(log).length, 1);
  });
  // ---- P4 (lot 6) : élèves — routes et transactions PostgreSQL asynchrones
  const students = require('../server/routes/students');
  await T('élèves : liste paginée, recherche et périmètre de classe paramétrés', async () => {
    const log = H.setup([[/SELECT COUNT\(\*\)::int n FROM students/, rows([{ n: 3 }])], [/SELECT s\.\*,c\.name class_name FROM students/, rows([{ id: 5, last_name: 'Traoré', class_name: '6A' }])]]);
    const r = await H.call(students, 'get', '/', { query: { page: '2', size: '10', q: 'Tra', class_id: '4' } });
    assert.deepStrictEqual(r.body, { page: 2, size: 10, total: 3, rows: [{ id: 5, last_name: 'Traoré', class_name: '6A' }] });
    assert.deepStrictEqual(log[0][1], ['%tra%', 4]); assert.deepStrictEqual(log[1][1], ['%tra%', 4, 10, 10]);
  });
  await T('élèves : détail refuse l’accès hors périmètre avant de lire la fiche', async () => {
    const user = { id: 2, role: 'parent', parent_id: 9, perms: new Set(['students.read']) };
    H.setup([[/FROM student_parent WHERE student_id/, rows([])]]); const r = await H.call(students, 'get', '/5', { user });
    assert.strictEqual(r.status, 403);
  });
  await T('élèves : détail introuvable -> 404 après contrôle d’accès', async () => {
    H.setup([[/SELECT \* FROM students WHERE id/, rows([])]]); const r = await H.call(students, 'get', '/999'); assert.strictEqual(r.status, 404);
  });
  await T('élèves : création valide -> matricule verrouillé, transaction et audit atomiques', async () => {
    const log = H.setup([[/COALESCE\(MAX\(id\),0\)\+1 n FROM students/, rows([{ n: 42 }])], [/INSERT INTO students\(/, rows([{ id: 42 }])]]);
    const r = await H.call(students, 'post', '/', { body: { last_name: 'Traoré', first_name: 'Awa', sex: 'F' } });
    assert.deepStrictEqual(r, { status: 201, body: { id: 42 } }); assert.ok(log.some(l => /pg_advisory_xact_lock/.test(l[0])));
    assert.deepStrictEqual(log.filter(l => /^(BEGIN|COMMIT|ROLLBACK)/.test(l[0])).map(l => l[0]), ['BEGIN', 'COMMIT']); assert.strictEqual(auditIn(log).length, 1);
    const ins = log.find(l => /INSERT INTO students\(/.test(l[0])); assert.deepStrictEqual(ins[1].slice(0, 4), ['MAT-2026-0042', 'Traoré', 'Awa', 'F']);
  });
  await T('élèves : validation création -> 400 sans écriture', async () => {
    H.setup([]); const r = await H.call(students, 'post', '/', { body: { last_name: '', first_name: 'Awa', sex: 'X' } }); assert.strictEqual(r.status, 400);
  });
  await T('élèves : matricule en doublon -> erreur fonctionnelle et rollback', async () => {
    H.setup([[/COALESCE\(MAX\(id\),0\)\+1 n FROM students/, rows([{ n: 42 }])], [/INSERT INTO students\(/, H.pgError('23505')]]);
    const r = await H.call(students, 'post', '/', { body: { last_name: 'Traoré', first_name: 'Awa', sex: 'F', matricule: 'MAT-X' } }); assert.strictEqual(r.status, 400); assert.deepStrictEqual(r.body, { error: 'Matricule déjà utilisé' });
  });
  await T('élèves : modification fusionne les champs, valide le statut et audite dans la transaction', async () => {
    const log = H.setup([[/SELECT \* FROM students WHERE id/, rows([{ id: 5, last_name: 'Diallo', first_name: 'Mariam', sex: 'F', status: 'actif', birth_date: null, birth_place: null, nationality: null, address: null, phone: null, previous_school: null, previous_class: null }])]]);
    const r = await H.call(students, 'put', '/5', { body: { phone: '70000000' } }); assert.deepStrictEqual(r.body, { ok: true }); assert.ok(log.some(l => /^UPDATE students SET/.test(l[0]))); assert.strictEqual(auditIn(log).length, 1);
    const badStatus = await H.call(students, 'put', '/5', { body: { status: 'inconnu' } }); assert.strictEqual(badStatus.status, 400);
  });
  await T('élèves : archivage enregistre le mouvement et l’audit dans une transaction', async () => {
    const log = H.setup([[/SELECT status FROM students WHERE id/, rows([{ status: 'actif' }])]]); const r = await H.call(students, 'delete', '/5');
    assert.deepStrictEqual(r.body, { ok: true }); assert.ok(log.some(l => /SET status='archivé'/.test(l[0]))); assert.ok(log.some(l => /INTO student_movements/.test(l[0]))); assert.strictEqual(auditIn(log).length, 1);
  });
  await T('élèves : lien parent-enfant délègue au service familial asynchrone', async () => {
    const log = H.setup([[/FROM students WHERE id/, rows([{ id: 5 }])], [/FROM parents WHERE id/, rows([{ id: 3 }])], [/SELECT 1 AS x FROM student_parent/, rows([])]]);
    const r = await H.call(students, 'post', '/5/parents', { body: { parent_id: 3, relation: 'mère' } }); assert.strictEqual(r.status, 201); assert.ok(log.some(l => /INSERT INTO student_parent/.test(l[0]))); assert.strictEqual(auditIn(log).length, 1);
  });
  // ---- P4 (lot 7 / P4f) : notes et résultats
  const grades = require('../server/routes/grades');
  await T('notes : liste des évaluations par classe, matière et période', async () => {
    const log = H.setup([[/FROM assessments a JOIN subjects sb/, rows([{ id: 7, subject: 'Mathématiques', grades_count: 12 }])]]);
    const r = await H.call(grades, 'get', '/assessments', { query: { class_id: '3', subject_id: '4', period: '2' } });
    assert.strictEqual(r.status, 200); assert.strictEqual(r.body[0].grades_count, 12); assert.deepStrictEqual(log[0][1], [3, 4, 2]);
  });
  await T('notes : création validée, audit et transaction atomiques', async () => {
    const log = H.setup([[/FROM classes WHERE id=\$1 AND archived=0/, rows([{ id: 3, school_year_id: 2 }])], [/SELECT 1 FROM subjects/, rows([{ x: 1 }])], [/SELECT y.period_mode AS m/, rows([{ m: 'trimestre' }])], [/INSERT INTO assessments/, rows([{ id: 17 }])]]);
    const r = await H.call(grades, 'post', '/assessments', { body: { class_id: 3, subject_id: 4, type: 'devoir', period: 1, title: 'Devoir 1' } });
    assert.deepStrictEqual(r, { status: 201, body: { id: 17 } }); assert.deepStrictEqual(log.filter(l => /^(BEGIN|COMMIT|ROLLBACK)/.test(l[0])).map(l => l[0]), ['BEGIN', 'COMMIT']); assert.strictEqual(auditIn(log).length, 1);
  });
  await T('notes : saisie en lot valide toutes les notes avant écriture et audite dans la transaction', async () => {
    const log = H.setup([[/SELECT \* FROM assessments WHERE id=/, rows([{ id: 17, class_id: 3, subject_id: 4, scale: 20, status: 'ouverte', period: 1 }])], [/SELECT student_id FROM enrollments/, rows([{ student_id: 8 }])], [/SELECT \* FROM grades WHERE assessment_id=.*FOR UPDATE/, rows([])], [/INSERT INTO grades/, rows([{ id: 29 }])]]);
    const r = await H.call(grades, 'put', '/assessments/17/grades', { body: { grades: [{ student_id: 8, score: 15, observation: 'Bien' }] } });
    assert.deepStrictEqual(r.body, { ok: true, changed: 1 }); assert.strictEqual(auditIn(log).length, 1); assert.deepStrictEqual(log.filter(l => /^(BEGIN|COMMIT|ROLLBACK)/.test(l[0])).map(l => l[0]), ['BEGIN', 'COMMIT']);
    const bad = await H.call(grades, 'put', '/assessments/17/grades', { body: { grades: [{ student_id: 8, score: 25 }] } }); assert.strictEqual(bad.status, 400);
  });
  await T('résultats : accès classe vérifié et calcul asynchrone', async () => {
    const log = H.setup([[/FROM classes WHERE id=\$1 AND main_teacher_id=\$2 UNION/, rows([{ x: 1 }])], [/SELECT y.period_mode AS m/, rows([{ m: 'trimestre' }])], [/SELECT s.id,s.name,COALESCE/, rows([{ id: 4, name: 'Maths', coef: 2 }])], [/FROM enrollments e JOIN students s/, rows([{ id: 8, matricule: 'MAT-8', last_name: 'Keita', first_name: 'Awa' }])], [/FROM grades g JOIN assessments a/, rows([{ student_id: 8, subject_id: 4, score: 15, scale: 20, coefficient: 1 }])]]);
    const r = await H.call(grades, 'get', '/class/3/results', { query: { period: '1' } }); assert.strictEqual(r.status, 200); assert.strictEqual(r.body.students[0].average, 15); assert.strictEqual(r.body.stats.class_average, 15);
  });
  // ---- P4 (lot 8 / P4g) : bulletins PostgreSQL
  const bulletins = require('../server/routes/bulletins');
  await T('bulletins : liste de classe utilise les résultats PostgreSQL et les appréciations archivées', async () => {
    const log = H.setup([[/FROM classes WHERE id=\$1 AND main_teacher_id=\$2 UNION/, rows([{ x: 1 }])], [/SELECT y.period_mode AS m/, rows([{ m: 'trimestre' }])], [/SELECT s.id,s.name,COALESCE/, rows([{ id: 4, name: 'Maths', coef: 2 }])], [/FROM enrollments e JOIN students s/, rows([{ id: 8, matricule: 'MAT-8', last_name: 'Keita', first_name: 'Awa' }])], [/FROM grades g JOIN assessments a/, rows([{ student_id: 8, subject_id: 4, score: 15, scale: 20, coefficient: 1 }])], [/SELECT \* FROM report_cards WHERE class_id=/, rows([{ student_id: 8, conduct: 'Bonne', appreciation: 'Bien', period: 1 }])]]);
    const r = await H.call(bulletins, 'get', '/class/3/list', { query: { period: '1' } });
    assert.strictEqual(r.status, 200); assert.strictEqual(r.body.students[0].average, 15); assert.strictEqual(r.body.students[0].appreciation, 'Bien');
    assert.ok(log.some(l => /FROM report_cards WHERE class_id/.test(l[0])));
  });
  await T('bulletins : appréciations validées et mises à jour avec audit transactionnel', async () => {
    const log = H.setup([[/SELECT class_id AS c FROM enrollments/, rows([{ c: 3 }])], [/SELECT 1 AS x FROM classes WHERE id=\$1 AND main_teacher_id/, rows([{ x: 1 }])], [/SELECT conduct,appreciation,council_decision FROM report_cards/, rows([{ conduct: null, appreciation: null, council_decision: null }])]]);
    const r = await H.call(bulletins, 'put', '/student/8', { body: { period: 'all', conduct: 'Bonne', appreciation: 'Très bien', council_decision: 'Admis' } });
    assert.deepStrictEqual(r, { status: 200, body: { ok: true } }); assert.ok(log.some(l => /INSERT INTO report_cards/.test(l[0]))); assert.strictEqual(auditIn(log).length, 1); assert.deepStrictEqual(log.filter(l => /^(BEGIN|COMMIT|ROLLBACK)/.test(l[0])).map(l => l[0]), ['BEGIN', 'COMMIT']);
    const invalid = await H.call(bulletins, 'put', '/student/8', { body: { conduct: 'x'.repeat(501) } }); assert.strictEqual(invalid.status, 400);
  });
  await T('bulletins : archive exige un identifiant élève et respecte le périmètre parent', async () => {
    H.setup([]); const missing = await H.call(bulletins, 'get', '/archive', { query: {} }); assert.strictEqual(missing.status, 400);
    const user = { id: 2, role: 'parent', parent_id: 9, perms: new Set(['grades.read']) };
    H.setup([[/SELECT 1 AS x FROM student_parent WHERE student_id=/, rows([])]]); const denied = await H.call(bulletins, 'get', '/archive', { query: { student_id: '8' }, user }); assert.strictEqual(denied.status, 403);
  });
  // ---- P4 (lot 9 / P4h) : présences et discipline PostgreSQL
  const attendance = require('../server/routes/attendance'), discipline = require('../server/routes/discipline');
  await T('présences : liste de classe vérifie le périmètre asynchrone et lit les élèves inscrits', async () => {
    const log = H.setup([[/FROM classes WHERE id=\$1 AND main_teacher_id/, rows([{ x: 1 }])], [/FROM enrollments e JOIN students s/, rows([{ id: 8, status: 'présent' }])]]);
    const user = { id: 1, role: 'enseignant', teacher_id: 4, perms: new Set(['attendance.read']) };
    const r = await H.call(attendance, 'get', '/class/3', { query: { date: '2026-10-20' }, user });
    assert.strictEqual(r.status, 200); assert.strictEqual(r.body.students[0].id, 8); assert.ok(log.some(l => /LEFT JOIN attendance/.test(l[0])));
  });
  await T('présences : validation avant écriture et saisie atomique avec audit', async () => {
    H.setup([[/SELECT student_id FROM enrollments/, rows([{ student_id: 8 }])]]); let r = await H.call(attendance, 'put', '/class/3', { body: { date: '2026-10-20', entries: [{ student_id: 8, status: 'absence justifiée' }] } });
    assert.strictEqual(r.status, 400); assert.match(r.body.error, /Motif requis/);
    const log = H.setup([[/SELECT student_id FROM enrollments/, rows([{ student_id: 8 }])], [/SELECT \* FROM attendance/, rows([])]]);
    r = await H.call(attendance, 'put', '/class/3', { body: { date: '2026-10-20', entries: [{ student_id: 8, status: 'présent' }] } });
    assert.deepStrictEqual(r, { status: 200, body: { ok: true, changed: 1 } }); assert.strictEqual(auditIn(log).length, 1);
    assert.deepStrictEqual(log.filter(l => /^(BEGIN|COMMIT|ROLLBACK)/.test(l[0])).map(l => l[0]), ['BEGIN', 'COMMIT']);
  });
  await T('présences : historique élève protégé par le contrôle d’accès asynchrone', async () => {
    const user = { id: 2, role: 'parent', parent_id: 9, perms: new Set(['attendance.read']) };
    H.setup([[/SELECT 1 AS x FROM student_parent/, rows([])]]);
    const r = await H.call(attendance, 'get', '/student/8', { user }); assert.strictEqual(r.status, 403);
  });
  await T('discipline : création d’incident, suspension éventuelle, notification et audit dans la même transaction', async () => {
    const log = H.setup([[/SELECT \* FROM students WHERE id=/, rows([{ id: 8, status: 'actif', last_name: 'Keita', first_name: 'Awa' }])], [/INSERT INTO discipline/, rows([{ id: 21 }])], [/SELECT id FROM roles WHERE name=/, rows([{ id: 3 }])]]);
    const r = await H.call(discipline, 'post', '/', { body: { student_id: 8, type: 'exclusion temporaire', description: 'Incident grave' } });
    assert.deepStrictEqual(r, { status: 201, body: { id: 21 } }); assert.ok(log.some(l => /UPDATE students SET status='suspendu'/.test(l[0]))); assert.ok(log.some(l => /INTO notifications/.test(l[0]))); assert.strictEqual(auditIn(log).length, 1);
    assert.deepStrictEqual(log.filter(l => /^(BEGIN|COMMIT|ROLLBACK)/.test(l[0])).map(l => l[0]), ['BEGIN', 'COMMIT']);
  });
  await T('discipline : validation des types et des descriptions avant insertion', async () => {
    H.setup([[/SELECT \* FROM students WHERE id=/, rows([{ id: 8, status: 'actif' }])]]);
    let r = await H.call(discipline, 'post', '/', { body: { student_id: 8, type: 'type inconnu', description: 'Incident' } }); assert.strictEqual(r.status, 400);
    r = await H.call(discipline, 'post', '/', { body: { student_id: 8, type: 'incident', description: 'x' } }); assert.strictEqual(r.status, 400); assert.match(r.body.error, /Description requise/);
  });
  // ---- P4 (lot 10 / P4i) : paiements et frais de scolarité PostgreSQL
  const payments = require('../server/routes/payments'), finance = require('../server/routes/finance');
  await T('paiements : modes de paiement chargés via PostgreSQL', async () => {
    H.setup([[/FROM payment_methods ORDER BY id/, rows([{ id: 1, name: 'Espèces' }])]]);
    const r = await H.call(payments, 'get', '/methods'); assert.deepStrictEqual(r.body, [{ id: 1, name: 'Espèces' }]);
  });
  await T('paiements : validation montant avant toute requête', async () => {
    const log = H.setup([]); const r = await H.call(payments, 'post', '/', { body: { amount: 0 } });
    assert.strictEqual(r.status, 400); assert.match(r.body.error, /Montant invalide/); assert.strictEqual(log.length, 0);
  });
  await T('paiements : création atomique du paiement, reçu, audit et notifications', async () => {
    const log = H.setup([[/SELECT \* FROM students WHERE id=\$1/, rows([{ id: 8, last_name: 'Diallo', first_name: 'Awa' }])], [/SELECT 1 FROM payment_methods/, rows([{ '?column?': 1 }])], [/SELECT id FROM students WHERE id=\$1 FOR UPDATE/, rows([{ id: 8 }])], [/SELECT COALESCE\(\(SELECT SUM\(amount-discount\)/, rows([{ b: 100000 }])], [/SELECT name FROM payment_methods/, rows([{ name: 'virement' }])], [/INSERT INTO receipt_counters/, rows([{ last: 41 }])], [/INSERT INTO payments/, rows([{ id: 41 }])], [/INSERT INTO receipts/, rows([{ id: 3 }])], [/SELECT id FROM roles WHERE name=\$1/, rows([{ id: 2 }])]]);
    const r = await H.call(payments, 'post', '/', { body: { student_id: 8, amount: 25000, method_id: 1 } });
    assert.deepStrictEqual(r, { status: 201, body: { id: 41, receipt: `REC-${new Date().getFullYear()}-000041`, new_balance: 75000 } });
    assert.strictEqual(auditIn(log).length, 1); assert.ok(log.some(l => /INSERT INTO receipts/.test(l[0]))); assert.ok(log.some(l => /INSERT INTO notifications/.test(l[0])));
    assert.deepStrictEqual(log.filter(l => /^(BEGIN|COMMIT|ROLLBACK)/.test(l[0])).map(l => l[0]), ['BEGIN', 'COMMIT']);
  });
  await T('paiements : annulation exige un motif avant ouverture de transaction', async () => {
    const log = H.setup([]); const r = await H.call(payments, 'put', '/12/cancel', { body: { reason: ' ' } });
    assert.strictEqual(r.status, 400); assert.match(r.body.error, /Motif d'annulation requis/); assert.strictEqual(log.length, 0);
  });
  await T('frais : création refuse un élève absent et valide le libellé/montant', async () => {
    H.setup([]); let r = await H.call(finance, 'post', '/student/9/fees', { body: { label: 'Scolarité', amount: 100 } });
    assert.strictEqual(r.status, 400); assert.match(r.body.error, /Élève introuvable/);
    H.setup([[/SELECT 1 FROM students WHERE id=\$1/, rows([{ '?column?': 1 }])]]);
    r = await H.call(finance, 'post', '/student/9/fees', { body: { label: ' ', amount: 100 } }); assert.strictEqual(r.status, 400); assert.match(r.body.error, /Libellé requis/);
  });
  // ---- P4 (lot 11 / P4j) : tableau de bord PostgreSQL
  const dashboard = require('../server/routes/dashboard');
  await T('tableau de bord : requêtes PostgreSQL et accès finance conditionnel', async () => {
    const log = H.setup([[/FROM school_years WHERE is_current=1/, rows([{ id: 2 }])], [/^SELECT COUNT\(\*\) total/, rows([{ total: 12, boys: 7, girls: 5, new_students: 2 }])], [/FROM attendance WHERE date=to_char/, rows([{ present: 9, absent: 2, late: 1 }])], [/SELECT AVG\(avg\)/, rows([{ mean: 13.25, n: 8, ok: 6 }])], [/COUNT\(\*\) n FROM classes/, rows([{ n: 3 }])], [/COUNT\(\*\) n FROM teachers/, rows([{ n: 4 }])], [/COUNT\(\*\) n FROM parents/, rows([{ n: 10 }])]]);
    const r = await H.call(dashboard, 'get', '/', { user: { id: 1, perms: new Set(['dashboard.read']) } });
    assert.strictEqual(r.status, 200); assert.strictEqual(r.body.stats.students, 12); assert.strictEqual(r.body.stats.boys, 7); assert.strictEqual(r.body.stats.average, 13.25); assert.strictEqual(r.body.body, undefined);
    assert.ok(log.every(([sql]) => !/strftime\(|date\('now'/.test(sql))); assert.ok(!log.some(([sql]) => /FROM payments WHERE cancelled=0/.test(sql)));
  });
  // ---- P4 (lot 12 / P4k) : administration, rôles, journal d'audit et paramètres
  const admin = require('../server/routes/admin'), settings = require('../server/routes/settings');
  await T('administration : liste des utilisateurs via PostgreSQL', async () => {
    H.setup([[/FROM users u JOIN roles r/, rows([{ id: 2, username: 'directeur', role: 'directeur' }])]]);
    const r = await H.call(admin, 'get', '/users'); assert.strictEqual(r.status, 200); assert.strictEqual(r.body[0].username, 'directeur');
  });
  await T('administration : création utilisateur avec vérification du rôle, transaction et audit', async () => {
    const log = H.setup([[/SELECT 1 AS x FROM roles WHERE id/, rows([{ x: 1 }])], [/INSERT INTO users\(/, rows([{ id: 19 }])]]);
    const r = await H.call(admin, 'post', '/users', { body: { username: 'awa', full_name: 'Awa Traoré', password: 'secret123', role_id: 3 } });
    assert.deepStrictEqual(r, { status: 201, body: { id: 19 } }); assert.deepStrictEqual(log.filter(l => /^(BEGIN|COMMIT|ROLLBACK)/.test(l[0])).map(l => l[0]), ['BEGIN', 'COMMIT']); assert.strictEqual(auditIn(log).length, 1);
  });
  await T('administration : refuse mot de passe faible ou rôle inconnu avant insertion', async () => {
    let log = H.setup([]), r = await H.call(admin, 'post', '/users', { body: { username: 'awa', full_name: 'Awa', password: '123' } }); assert.strictEqual(r.status, 400); assert.strictEqual(log.length, 0);
    log = H.setup([[/SELECT 1 AS x FROM roles WHERE id/, rows([])]]); r = await H.call(admin, 'post', '/users', { body: { username: 'awa', full_name: 'Awa', password: 'secret123', role_id: 99 } }); assert.strictEqual(r.status, 400); assert.match(r.body.error, /Rôle inconnu/); assert.ok(!log.some(l => /INSERT INTO users/.test(l[0])));
  });
  await T('administration : rôles et permissions agrégés au format PostgreSQL', async () => {
    const log = H.setup([[/string_agg\(p.code/, rows([{ id: 1, name: 'enseignant', perms: 'grades.read,students.read' }])]]);
    const r = await H.call(admin, 'get', '/roles'); assert.deepStrictEqual(r.body[0].perms, ['grades.read', 'students.read']); assert.ok(/string_agg/.test(log[0][0]));
  });
  await T('administration : métadonnées du journal d’audit via PostgreSQL', async () => {
    H.setup([[/SELECT DISTINCT module x FROM audit_logs/, rows([{ x: 'students' }])], [/SELECT DISTINCT action x FROM audit_logs/, rows([{ x: 'création' }])], [/SELECT id,username FROM users/, rows([{ id: 1, username: 'admin' }])]]);
    const r = await H.call(admin, 'get', '/audit/meta'); assert.deepStrictEqual(r.body.modules, ['students']); assert.deepStrictEqual(r.body.users[0].username, 'admin');
  });
  await T('paramètres : lecture PostgreSQL et indicateur logo', async () => {
    H.setup([[/SELECT key,value FROM settings/, rows([{ key: 'school_name', value: 'École test' }])]]);
    const r = await H.call(settings, 'get', '/'); assert.strictEqual(r.body.school_name, 'École test'); assert.strictEqual(typeof r.body.has_logo, 'boolean');
  });
  await T('paramètres : modification atomique et audit ; nom vide refusé', async () => {
    let log = H.setup([]), r = await H.call(settings, 'put', '/', { body: { school_name: '   ' } }); assert.strictEqual(r.status, 400); assert.strictEqual(log.length, 0);
    log = H.setup([]); r = await H.call(settings, 'put', '/', { body: { school_name: 'École de test', phone: '+223 70 00 00 00' } }); assert.deepStrictEqual(r.body, { ok: true });
    assert.deepStrictEqual(log.filter(l => /^(BEGIN|COMMIT|ROLLBACK)/.test(l[0])).map(l => l[0]), ['BEGIN', 'COMMIT']); assert.strictEqual(auditIn(log).length, 1); assert.strictEqual(log.filter(l => /INSERT INTO settings/.test(l[0])).length, 2);
  });
  // ---- P4 (lot 13 / P4l) : rapports asynchrones PostgreSQL et exports
  const reports = require('../server/routes/reports');
  await T('rapports : catalogue PostgreSQL filtré par permissions', async () => {
    const r = await H.call(reports, 'get', '/');
    assert.strictEqual(r.status, 200); assert.ok(r.body.some(x => x.id === 'students_list')); assert.ok(r.body.some(x => x.id === 'results_by_class'));
  });
  await T('rapports : liste des élèves exécutée via PostgreSQL et journalisée', async () => {
    const log = H.setup([[/SELECT id FROM school_years WHERE is_current=1/, rows([{ id: 2 }])], [/FROM enrollments e JOIN students s ON s.id=e.student_id JOIN classes c/, rows([{ matricule: 'E001', last_name: 'Keita', first_name: 'Awa', class_name: '6A' }])]]);
    const r = await H.call(reports, 'get', '/students_list');
    assert.strictEqual(r.status, 200); assert.strictEqual(r.body.rows[0].matricule, 'E001'); assert.strictEqual(r.body.count, 1); assert.ok(auditIn(log).length === 1);
    assert.ok(log.every(([sql]) => !/strftime\(|group_concat\(|date\('now'/.test(sql)));
  });
  await T('rapports : format d’export invalide refusé avant génération', async () => {
    H.setup([]); const r = await H.call(reports, 'get', '/students_list/export', { query: { format: 'doc' } });
    assert.strictEqual(r.status, 400); assert.match(r.body.error, /Format invalide/);
  });
  // ---- P4m : authentification PostgreSQL
  const authRoutes = require('../server/routes/auth'), authSvc = require('../server/services/auth');
  await T('auth : identifiants manquants refusés sans requête', async () => {
    const log = H.setup([]); const r = await H.call(authRoutes, 'post', '/login', { body: {} });
    assert.strictEqual(r.status, 400); assert.strictEqual(log.length, 0);
  });
  await T('auth : connexion réussie via PostgreSQL, token et audit', async () => {
    const user = { id: 21, username: 'awa', full_name: 'Awa Traoré', password_hash: authSvc.hashPassword('Secret123!'), active: 1 };
    const log = H.setup([[/FROM users WHERE lower\(username\)=lower\(\$1\) AND active=1/, rows([user])], [/INTO audit_logs/, rows([])]]);
    const r = await H.call(authRoutes, 'post', '/login', { body: { username: 'AWA', password: 'Secret123!' }, ip: '127.0.0.1' });
    assert.strictEqual(r.status, 200); assert.strictEqual(r.body.user.id, 21); assert.ok(authSvc.verifyToken(r.body.token));
    assert.ok(log.every(([sql]) => !/COLLATE NOCASE|database\/db/.test(sql))); assert.strictEqual(auditIn(log).length, 1);
  });
  await T('auth : mauvais mot de passe retourne 401 et journalise l’échec', async () => {
    const user = { id: 22, username: 'awa', full_name: 'Awa', password_hash: authSvc.hashPassword('Secret123!'), active: 1 };
    const log = H.setup([[/FROM users WHERE lower\(username\)=lower\(\$1\) AND active=1/, rows([user])], [/INTO audit_logs/, rows([])]]);
    const r = await H.call(authRoutes, 'post', '/login', { body: { username: 'awa', password: 'incorrect' }, ip: '192.0.2.1' });
    assert.strictEqual(r.status, 401); assert.strictEqual(r.body.error, 'Identifiants invalides'); assert.strictEqual(auditIn(log).length, 1);
  });
  await T('auth : vérification syntaxique du changement de mot de passe sans écriture invalide', async () => {
    const log = H.setup([]); const r = await H.call(authRoutes, 'put', '/password', { user: { id: 1, username: 'admin', perms: new Set() }, body: { current: '', password: 'short' } });
    // Sans jeton, le middleware d’authentification doit refuser l’appel avant toute écriture.
    assert.ok([400, 401].includes(r.status)); assert.ok(!log.some(([sql]) => /UPDATE users/.test(sql)));
  });
  H.restore(); require('fs').rmSync(require('path').join(__dirname, '../database/.secret'), { force: true });
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();

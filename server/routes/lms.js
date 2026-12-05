// Phase 15 — LMS : espaces de cours, contenus à publication ciblée, devoirs et remises, quiz à correction automatique, progression.
// Accès : personnel « all » = tout ; enseignant = ses couples classe/matière (ou cours créés par lui) ; élève (scope self) = cours publiés de sa classe ;
// parent = cours publiés de la classe de ses enfants, en lecture. La réponse correcte d'une question n'est JAMAIS envoyée à un élève.
const r = require('../services/router')(), db = require('../../database/pg'), { isConstraint } = db, audit = require('../services/audit'), { bad } = require('../middleware/errors'), { can, scopeOf } = require('../middleware/auth'), L = require('../services/lms-calc');
const err = (s, m) => Object.assign(new Error(m), { status: s });
const int = (v, label = 'Identifiant') => { const n = +v; if (!Number.isInteger(n) || n <= 0) throw bad(label + ' invalide'); return n; };
const text = (v, label, max, { req = false } = {}) => { const s = v == null ? '' : String(v).trim(); if (req && !s) throw bad(label + ' requis'); if (s.length > max) throw bad(`${label} : ${max} caractères au plus`); return s || null; };
const flag = (v, d = 0) => (v == null ? d : v === true || v === 1 || v === '1' ? 1 : v === false || v === 0 || v === '0' ? 0 : (() => { throw bad('Valeur oui/non invalide'); })());
const teaches = async (u, classId, subjectId) => !!(await db.get('SELECT 1 AS x FROM class_subjects WHERE class_id=? AND subject_id=? AND teacher_id=?', classId, subjectId, u.teacher_id ?? -1));
const learnerIds = async (u) => { const sc = scopeOf(u); if (sc === 'self') return u.student_id != null ? [u.student_id] : []; if (sc === 'parent') return (await db.all('SELECT student_id FROM student_parent WHERE parent_id=?', u.parent_id ?? -1)).map((x) => x.student_id); return null; };
const enrolled = async (classId, ids) => ids.length ? (await db.all('SELECT student_id FROM enrollments WHERE class_id=? AND active=1 AND student_id=ANY(?)', classId, ids)).map((x) => x.student_id) : [];

// Charge un cours et le rôle de l'appelant : 'manager' (personnel autorisé) ou 'learner' (élève/parent, cours publié de sa classe, `kids` = ses élèves inscrits).
const load = async (req, courseId, { write = false } = {}) => {
  const c = await db.get('SELECT c.*,cl.name AS class_name,s.name AS subject_name FROM lms_courses c JOIN classes cl ON cl.id=c.class_id JOIN subjects s ON s.id=c.subject_id WHERE c.id=?', courseId); if (!c) throw err(404, 'Cours introuvable');
  const u = req.user, sc = scopeOf(u);
  if (sc === 'all') return { c, role: 'manager' };
  if (sc === 'teacher') { if (c.created_by === u.id || await teaches(u, c.class_id, c.subject_id)) return { c, role: 'manager' }; throw err(404, 'Cours introuvable'); }
  const ids = await learnerIds(u); if (!ids) throw err(404, 'Cours introuvable');
  const kids = c.status === 'publié' ? await enrolled(c.class_id, ids) : [];
  if (!kids.length) throw err(404, 'Cours introuvable'); if (write) throw err(403, 'Lecture seule'); return { c, role: 'learner', kids };
};
const targetsOf = async (table, fk, ids) => { const m = new Map(); if (!ids.length) return m; for (const t of await db.all(`SELECT ${fk} AS k,student_id FROM ${table} WHERE ${fk}=ANY(?)`, [ids])) m.set(t.k, [...(m.get(t.k) || []), t.student_id]); return m; };
const setTargets = async (t, table, fk, id, audience) => { await t.run(`DELETE FROM ${table} WHERE ${fk}=?`, id); for (const s of audience.ids) await t.run(`INSERT INTO ${table}(${fk},student_id) VALUES(?,?)`, id, s); };
const checkTargets = async (c, aud) => { if (aud.audience === 'élèves') { const ok = await enrolled(c.class_id, aud.ids); if (ok.length !== aud.ids.length) throw bad('Un ou plusieurs élèves ne sont pas inscrits dans la classe de ce cours'); } };
// Avertit élèves et parents concernés (compte actif) ; borné.
const notifyAudience = async (t, c, aud, title, body) => {
  const sids = aud.audience === 'classe' ? (await t.all('SELECT student_id FROM enrollments WHERE class_id=? AND active=1', c.class_id)).map((x) => x.student_id) : aud.ids; if (!sids.length) return;
  const us = (await t.all('SELECT id FROM users WHERE active=1 AND (student_id=ANY(?1) OR parent_id IN (SELECT parent_id FROM student_parent WHERE student_id=ANY(?1))) LIMIT 2000', [sids])).map((x) => x.id); if (!us.length) return;
  await t.run("INSERT INTO notifications(user_id,title,body,category,link) SELECT u,?::text,?::text,'cours',?::text FROM unnest(?::int[]) AS u", title, body, '#/cours/' + c.id, us);
};
const needTeacherOrAll = (req) => { if (!['all', 'teacher'].includes(scopeOf(req.user))) throw err(403, 'Accès refusé'); };
const ITEM_KINDS = ['texte', 'lien', 'document'];

// ================= COURS =================
r.get('/courses', can('lms_courses.read'), async (req, res) => {
  const sc = scopeOf(req.user), q = req.query, p = [], w = [];
  if (sc === 'teacher') { w.push('(c.created_by=? OR EXISTS(SELECT 1 FROM class_subjects cs WHERE cs.class_id=c.class_id AND cs.subject_id=c.subject_id AND cs.teacher_id=?))'); p.push(req.user.id, req.user.teacher_id ?? -1); }
  else if (sc !== 'all') { const ids = await learnerIds(req.user); if (!ids || !ids.length) return res.json([]); w.push("c.status='publié' AND EXISTS(SELECT 1 FROM enrollments e WHERE e.class_id=c.class_id AND e.active=1 AND e.student_id=ANY(?))"); p.push(ids); }
  if (q.class_id) { w.push('c.class_id=?'); p.push(int(q.class_id, 'Classe')); } if (q.status) { if (!['brouillon', 'publié', 'archivé'].includes(q.status)) throw bad('Statut inconnu'); w.push('c.status=?'); p.push(q.status); }
  const mgr = ['all', 'teacher'].includes(sc);
  res.json(await db.all(`SELECT c.id,c.title,c.description,c.status,c.class_id,cl.name AS class_name,c.subject_id,s.name AS subject_name,c.published_at${mgr ? ",(SELECT COUNT(*) FROM lms_items i WHERE i.course_id=c.id AND i.status='publié') AS items,(SELECT COUNT(*) FROM lms_assignments a WHERE a.course_id=c.id AND a.status<>'brouillon') AS assignments,(SELECT COUNT(*) FROM lms_quizzes z WHERE z.course_id=c.id AND z.status<>'brouillon') AS quizzes" : ''} FROM lms_courses c JOIN classes cl ON cl.id=c.class_id JOIN subjects s ON s.id=c.subject_id ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY cl.name,s.name,c.title LIMIT 300`, p));
});
r.post('/courses', can('lms_courses.create'), async (req, res) => {
  needTeacherOrAll(req); const b = req.body || {}, classId = int(b.class_id, 'Classe'), subjectId = int(b.subject_id, 'Matière'), title = text(b.title, 'Titre', 120, { req: true }), description = text(b.description, 'Description', 2000);
  const cs = await db.get('SELECT teacher_id FROM class_subjects WHERE class_id=? AND subject_id=? ORDER BY (teacher_id=?) DESC NULLS LAST,id LIMIT 1', classId, subjectId, req.user.teacher_id ?? -1);
  if (!cs) throw bad('Cette matière n\'est pas enseignée dans cette classe');
  if (scopeOf(req.user) === 'teacher' && !(await teaches(req.user, classId, subjectId))) throw err(403, 'Vous n\'enseignez pas cette matière dans cette classe');
  try { const id = await db.insert('INSERT INTO lms_courses(class_id,subject_id,teacher_id,title,description,created_by) VALUES(?,?,?,?,?,?)', classId, subjectId, scopeOf(req.user) === 'teacher' ? req.user.teacher_id : cs.teacher_id, title, description, req.user.id); await audit(db, req, 'création', 'lms_courses', id, null, { class_id: classId, subject_id: subjectId, title }); res.status(201).json({ id }); }
  catch (e) { if (isConstraint(e)) throw bad('Un cours de ce titre existe déjà pour cette classe et cette matière'); throw e; }
});
r.put('/courses/:id', can('lms_courses.update'), async (req, res) => {
  const { c, role } = await load(req, int(req.params.id, 'Cours'), { write: true }); const b = req.body || {};
  try { await db.run('UPDATE lms_courses SET title=?,description=? WHERE id=?', b.title === undefined ? c.title : text(b.title, 'Titre', 120, { req: true }), b.description === undefined ? c.description : text(b.description, 'Description', 2000), c.id); }
  catch (e) { if (isConstraint(e)) throw bad('Un cours de ce titre existe déjà pour cette classe et cette matière'); throw e; }
  await audit(db, req, 'modification', 'lms_courses', c.id, { title: c.title }, { title: b.title ?? c.title }); res.json({ ok: true });
});
r.put('/courses/:id/status', can('lms_courses.update'), async (req, res) => {
  const { c } = await load(req, int(req.params.id, 'Cours'), { write: true }), s = req.body?.status; if (!['brouillon', 'publié', 'archivé'].includes(s)) throw bad('Statut inconnu');
  await db.run("UPDATE lms_courses SET status=?,published_at=CASE WHEN ?::text='publié' AND published_at IS NULL THEN ?::text ELSE published_at END WHERE id=?", s, s, L.nowStr(), c.id);
  await audit(db, req, 'statut', 'lms_courses', c.id, { status: c.status }, { status: s }); res.json({ ok: true });
});

// Vue d'un cours : le personnel voit tout ; un élève / parent voit ce qui est publié, dans sa fenêtre et ciblé pour lui.
r.get('/courses/:id', can('lms_courses.read'), async (req, res) => {
  const { c, role, kids } = await load(req, int(req.params.id, 'Cours')), now = L.nowStr(), P = req.user.perms;
  const items = await db.all('SELECT * FROM lms_items WHERE course_id=? ORDER BY position,id', c.id), asg = (role === 'manager' || P.has('lms_assignments.read')) ? await db.all('SELECT * FROM lms_assignments WHERE course_id=? ORDER BY due_at,id', c.id) : [], qz = (role === 'manager' || P.has('lms_quizzes.read')) ? await db.all('SELECT id,course_id,title,instructions,open_at,close_at,time_limit_min,max_attempts,show_results,scoring,status,audience,published_at FROM lms_quizzes WHERE course_id=? ORDER BY id', c.id) : [];
  const [ti, ta, tq] = await Promise.all([targetsOf('lms_item_targets', 'item_id', items.map((x) => x.id)), targetsOf('lms_assignment_targets', 'assignment_id', asg.map((x) => x.id)), targetsOf('lms_quiz_targets', 'quiz_id', qz.map((x) => x.id))]);
  if (role === 'manager') return res.json({ ...c, role, items: items.map((x) => ({ ...x, targets: ti.get(x.id) || [] })), assignments: asg.map((x) => ({ ...x, targets: ta.get(x.id) || [] })), quizzes: qz.map((x) => ({ ...x, targets: tq.get(x.id) || [], state: L.quizState(x, now) })) });
  const vis = (fn) => (x, tg) => kids.some((k) => fn(x, tg.get(x.id) || [], k)), done = await db.all('SELECT item_id,student_id FROM lms_progress WHERE student_id=ANY(?)', [kids]);
  const vi = items.filter((x) => vis((a, t, k) => L.itemVisible(a, t, k, now))(x, ti)), va = asg.filter((x) => vis((a, t, k) => L.activityVisible(a, t, k))(x, ta)), vq = qz.filter((x) => vis((a, t, k) => L.activityVisible(a, t, k))(x, tq));
  const strip = ({ course_id, ...x }) => x;
  res.json({ id: c.id, title: c.title, description: c.description, class_name: c.class_name, subject_name: c.subject_name, status: c.status, role, kids,
    items: vi.map((x) => ({ ...strip(x), done: done.some((d) => d.item_id === x.id) })), assignments: va.map(strip), quizzes: vq.map((x) => ({ ...strip(x), state: L.quizState(x, now) })) });
});

// ================= CONTENUS =================
const itemFields = (b, old = {}) => {
  const kind = b.kind ?? old.kind; if (!ITEM_KINDS.includes(kind)) throw bad('Type de contenu inconnu (texte, lien ou document)');
  const body = b.body === undefined ? old.body ?? null : text(b.body, 'Contenu', 20000), url = b.url === undefined ? old.url ?? null : L.cleanUrl(b.url), title = b.title === undefined ? old.title : text(b.title, 'Titre', 160, { req: true });
  if (kind === 'texte' && !body) throw bad('Un contenu texte a besoin d\'un corps'); if (kind !== 'texte' && !url) throw bad('Un lien ou un document a besoin d\'une adresse web');
  const from = b.available_from === undefined ? old.available_from ?? null : L.instant(b.available_from, 'Début de disponibilité'), until = b.available_until === undefined ? old.available_until ?? null : L.instant(b.available_until, 'Fin de disponibilité');
  if (from && until && from >= until) throw bad('La fin de disponibilité doit suivre le début');
  const position = b.position === undefined ? old.position ?? 0 : (Number.isInteger(+b.position) && +b.position >= 0 && +b.position <= 10000 ? +b.position : (() => { throw bad('Position invalide'); })());
  return { kind, title, body, url, from, until, position };
};
r.post('/courses/:id/items', can('lms_courses.update'), async (req, res) => {
  const { c } = await load(req, int(req.params.id, 'Cours'), { write: true }), b = req.body || {}, f = itemFields(b), aud = L.cleanAudience(b.audience, b.student_ids); await checkTargets(c, aud);
  const id = await db.tx(async (t) => { const id = await t.insert("INSERT INTO lms_items(course_id,kind,title,body,url,position,status,available_from,available_until,audience) VALUES(?,?,?,?,?,?,?,?,?,?)", c.id, f.kind, f.title, f.body, f.url, f.position, b.publish ? 'publié' : 'brouillon', f.from, f.until, aud.audience); await setTargets(t, 'lms_item_targets', 'item_id', id, aud); await audit(t, req, 'création', 'lms_items', id, null, { course: c.id, title: f.title }); return id; });
  res.status(201).json({ id });
});
const loadItem = async (req, id, write) => { const it = await db.get('SELECT * FROM lms_items WHERE id=?', id); if (!it) throw err(404, 'Contenu introuvable'); return { it, ...(await load(req, it.course_id, { write })) }; };
r.put('/items/:id', can('lms_courses.update'), async (req, res) => {
  const { it, c } = await loadItem(req, int(req.params.id, 'Contenu'), true), b = req.body || {}, f = itemFields(b, it), aud = b.audience === undefined && b.student_ids === undefined ? null : L.cleanAudience(b.audience ?? it.audience, b.student_ids); if (aud) await checkTargets(c, aud);
  await db.tx(async (t) => { await t.run('UPDATE lms_items SET kind=?,title=?,body=?,url=?,position=?,available_from=?,available_until=?,audience=COALESCE(?,audience) WHERE id=?', f.kind, f.title, f.body, f.url, f.position, f.from, f.until, aud ? aud.audience : null, it.id); if (aud) await setTargets(t, 'lms_item_targets', 'item_id', it.id, aud); await audit(t, req, 'modification', 'lms_items', it.id, null, { title: f.title }); }); res.json({ ok: true });
});
r.put('/items/:id/status', can('lms_courses.update'), async (req, res) => { const { it } = await loadItem(req, int(req.params.id, 'Contenu'), true), s = req.body?.status; if (!['brouillon', 'publié'].includes(s)) throw bad('Statut inconnu'); await db.run('UPDATE lms_items SET status=? WHERE id=?', s, it.id); await audit(db, req, 'statut', 'lms_items', it.id, { status: it.status }, { status: s }); res.json({ ok: true }); });
r.delete('/items/:id', can('lms_courses.update'), async (req, res) => { const { it } = await loadItem(req, int(req.params.id, 'Contenu'), true); await db.run('DELETE FROM lms_items WHERE id=?', it.id); await audit(db, req, 'suppression', 'lms_items', it.id, { title: it.title }); res.json({ ok: true }); });
// Progression : l'élève marque un contenu comme terminé (ou annule) ; seul son propre compte (scope self) agit.
const asStudent = async (req, c) => { if (scopeOf(req.user) !== 'self' || req.user.student_id == null) throw err(403, 'Réservé à l\'élève'); if (!(await enrolled(c.class_id, [req.user.student_id])).length) throw err(404, 'Cours introuvable'); return req.user.student_id; };
r.post('/items/:id/done', can('lms_courses.read'), async (req, res) => {
  const { it, c } = await loadItem(req, int(req.params.id, 'Contenu'), false), sid = await asStudent(req, c), tg = (await targetsOf('lms_item_targets', 'item_id', [it.id])).get(it.id) || [];
  if (!L.itemVisible(it, tg, sid, L.nowStr())) throw err(404, 'Contenu introuvable'); await db.run('INSERT INTO lms_progress(item_id,student_id) VALUES(?,?) ON CONFLICT DO NOTHING', it.id, sid); res.json({ ok: true });
});
r.delete('/items/:id/done', can('lms_courses.read'), async (req, res) => { const { it, c } = await loadItem(req, int(req.params.id, 'Contenu'), false), sid = await asStudent(req, c); await db.run('DELETE FROM lms_progress WHERE item_id=? AND student_id=?', it.id, sid); res.json({ ok: true }); });

// ================= DEVOIRS =================
const asgFields = (b, old = {}) => {
  const due = b.due_at === undefined ? old.due_at : L.instant(b.due_at, 'Date limite'); if (!due) throw bad('Date limite requise');
  const max = b.max_score === undefined ? old.max_score ?? 20 : Number(b.max_score); if (!(max > 0 && max <= 1000)) throw bad('Barème invalide (0 à 1000)');
  return { title: b.title === undefined ? old.title : text(b.title, 'Titre', 160, { req: true }), instructions: b.instructions === undefined ? old.instructions ?? null : text(b.instructions, 'Consignes', 20000), due, max, late: b.allow_late === undefined ? old.allow_late ?? 0 : flag(b.allow_late), resub: b.allow_resubmit === undefined ? old.allow_resubmit ?? 1 : flag(b.allow_resubmit, 1) };
};
r.post('/courses/:id/assignments', can('lms_assignments.create'), async (req, res) => {
  const { c } = await load(req, int(req.params.id, 'Cours'), { write: true }), b = req.body || {}, f = asgFields(b), aud = L.cleanAudience(b.audience, b.student_ids); await checkTargets(c, aud);
  const id = await db.tx(async (t) => { const id = await t.insert('INSERT INTO lms_assignments(course_id,title,instructions,due_at,max_score,allow_late,allow_resubmit,audience) VALUES(?,?,?,?,?,?,?,?)', c.id, f.title, f.instructions, f.due, f.max, f.late, f.resub, aud.audience); await setTargets(t, 'lms_assignment_targets', 'assignment_id', id, aud); await audit(t, req, 'création', 'lms_assignments', id, null, { course: c.id, title: f.title }); return id; });
  res.status(201).json({ id });
});
const loadAsg = async (req, id, write) => { const a = await db.get('SELECT * FROM lms_assignments WHERE id=?', id); if (!a) throw err(404, 'Devoir introuvable'); return { a, ...(await load(req, a.course_id, { write })) }; };
r.put('/assignments/:id', can('lms_assignments.update'), async (req, res) => {
  const { a, c } = await loadAsg(req, int(req.params.id, 'Devoir'), true), b = req.body || {}, f = asgFields(b, a), aud = b.audience === undefined && b.student_ids === undefined ? null : L.cleanAudience(b.audience ?? a.audience, b.student_ids); if (aud) await checkTargets(c, aud);
  await db.tx(async (t) => { await t.run('UPDATE lms_assignments SET title=?,instructions=?,due_at=?,max_score=?,allow_late=?,allow_resubmit=?,audience=COALESCE(?,audience) WHERE id=?', f.title, f.instructions, f.due, f.max, f.late, f.resub, aud ? aud.audience : null, a.id); if (aud) await setTargets(t, 'lms_assignment_targets', 'assignment_id', a.id, aud); await audit(t, req, 'modification', 'lms_assignments', a.id, { due_at: a.due_at }, { due_at: f.due }); }); res.json({ ok: true });
});
r.put('/assignments/:id/status', can('lms_assignments.update'), async (req, res) => {
  const { a, c } = await loadAsg(req, int(req.params.id, 'Devoir'), true), s = req.body?.status, now = L.nowStr(); if (!['brouillon', 'publié', 'clos'].includes(s)) throw bad('Statut inconnu');
  if (s === 'publié' && !a.published_at && a.due_at <= now) throw bad('La date limite est déjà passée : modifiez-la avant de publier');
  if (s === 'brouillon' && (await db.get('SELECT 1 AS x FROM lms_submissions WHERE assignment_id=?', a.id))) throw err(409, 'Des remises existent : le devoir ne peut plus repasser en brouillon');
  await db.tx(async (t) => { await t.run('UPDATE lms_assignments SET status=?,published_at=COALESCE(published_at,CASE WHEN ?::text=\'publié\' THEN ?::text END) WHERE id=?', s, s, now, a.id);
    if (s === 'publié' && !a.published_at) { const tg = (await targetsOf('lms_assignment_targets', 'assignment_id', [a.id])).get(a.id) || []; await notifyAudience(t, c, { audience: a.audience, ids: tg }, 'Nouveau devoir : ' + a.title, `${c.subject_name} — à rendre avant le ${a.due_at} (UTC)`); }
    await audit(t, req, 'statut', 'lms_assignments', a.id, { status: a.status }, { status: s }); }); res.json({ ok: true });
});
r.get('/assignments/:id', can('lms_assignments.read'), async (req, res) => {
  const { a, c, role, kids } = await loadAsg(req, int(req.params.id, 'Devoir'), false), tg = (await targetsOf('lms_assignment_targets', 'assignment_id', [a.id])).get(a.id) || [];
  if (role === 'manager') { const st = await db.get("SELECT COUNT(*) AS submitted,COUNT(graded_at) AS graded,COALESCE(SUM(late),0) AS late FROM lms_submissions WHERE assignment_id=?", a.id); return res.json({ ...a, targets: tg, course: c.title, stats: st }); }
  const mine = kids.filter((k) => L.activityVisible(a, tg, k)); if (!mine.length) throw err(404, 'Devoir introuvable');
  res.json({ ...a, course_id: undefined, targets: undefined, course: c.title, submissions: await db.all('SELECT id,student_id,body,link,submitted_at,late,version,score,feedback,graded_at FROM lms_submissions WHERE assignment_id=? AND student_id=ANY(?)', a.id, mine) });
});
r.post('/assignments/:id/submit', can('lms_assignments.create'), async (req, res) => {
  const { a, c } = await loadAsg(req, int(req.params.id, 'Devoir'), false), sid = await asStudent(req, c), tg = (await targetsOf('lms_assignment_targets', 'assignment_id', [a.id])).get(a.id) || []; if (!L.activityVisible(a, tg, sid)) throw err(404, 'Devoir introuvable');
  const b = req.body || {}, body = text(b.body, 'Réponse', 20000), link = L.cleanUrl(b.link); if (!body && !link) throw bad('Rédigez une réponse ou joignez un lien');
  const ex = await db.get('SELECT id,graded_at FROM lms_submissions WHERE assignment_id=? AND student_id=?', a.id, sid), now = L.nowStr(), ok = L.canSubmit(a, ex, now); if (!ok.ok) throw err(409, ok.reason);
  const row = await db.get('INSERT INTO lms_submissions(assignment_id,student_id,body,link,submitted_at,late) VALUES(?,?,?,?,?,?) ON CONFLICT(assignment_id,student_id) DO UPDATE SET body=EXCLUDED.body,link=EXCLUDED.link,submitted_at=EXCLUDED.submitted_at,late=EXCLUDED.late,version=lms_submissions.version+1 WHERE lms_submissions.graded_at IS NULL RETURNING id,version,late', a.id, sid, body, link, now, ok.late ? 1 : 0);
  if (!row) throw err(409, 'Votre remise vient d\'être corrigée'); res.status(ex ? 200 : 201).json({ id: row.id, version: row.version, late: !!row.late });
});
r.get('/assignments/:id/submissions', can('lms_assignments.read'), async (req, res) => {
  const { a, role } = await loadAsg(req, int(req.params.id, 'Devoir'), false); if (role !== 'manager') throw err(403, 'Accès refusé');
  const rows = await db.all(`SELECT st.id AS student_id,st.last_name,st.first_name,sb.id AS submission_id,sb.body,sb.link,sb.submitted_at,sb.late,sb.version,sb.score,sb.feedback,sb.graded_at FROM students st JOIN enrollments e ON e.student_id=st.id AND e.class_id=?1 AND e.active=1 LEFT JOIN lms_submissions sb ON sb.assignment_id=?2 AND sb.student_id=st.id WHERE ?3::text='classe' OR st.id IN(SELECT student_id FROM lms_assignment_targets WHERE assignment_id=?2) ORDER BY st.last_name,st.first_name`, (await db.get('SELECT class_id FROM lms_courses WHERE id=?', a.course_id)).class_id, a.id, a.audience);
  res.json(rows.map((x) => ({ ...x, status: !x.submission_id ? 'non rendu' : x.graded_at ? 'corrigé' : x.late ? 'en retard' : 'rendu' })));
});
r.put('/submissions/:id/grade', can('lms_assignments.update'), async (req, res) => {
  const s = await db.get('SELECT * FROM lms_submissions WHERE id=?', int(req.params.id, 'Remise')); if (!s) throw err(404, 'Remise introuvable'); const { a, c } = await loadAsg(req, s.assignment_id, true);
  const score = L.cleanScore(req.body?.score, a.max_score), fb = text(req.body?.feedback, 'Commentaire', 2000);
  await db.tx(async (t) => { await t.run('UPDATE lms_submissions SET score=?,feedback=?,graded_by=?,graded_at=? WHERE id=?', score, fb, req.user.id, L.nowStr(), s.id); await notifyAudience(t, c, { audience: 'élèves', ids: [s.student_id] }, 'Devoir corrigé : ' + a.title, `Note : ${score} / ${a.max_score}`); await audit(t, req, 'correction', 'lms_submissions', s.id, { score: s.score }, { score }); });
  res.json({ ok: true, score });
});

// ================= QUIZ =================
const quizFields = (b, old = {}) => {
  const open = b.open_at === undefined ? old.open_at ?? null : L.instant(b.open_at, 'Ouverture'), close = b.close_at === undefined ? old.close_at ?? null : L.instant(b.close_at, 'Clôture'); if (open && close && open >= close) throw bad('La clôture doit suivre l\'ouverture');
  const tl = b.time_limit_min === undefined ? old.time_limit_min ?? null : (b.time_limit_min === null || b.time_limit_min === '' ? null : +b.time_limit_min), ma = b.max_attempts === undefined ? old.max_attempts ?? 1 : +b.max_attempts;
  if (tl !== null && !(Number.isInteger(tl) && tl >= 1 && tl <= 300)) throw bad('Durée limitée : 1 à 300 minutes'); if (!(Number.isInteger(ma) && ma >= 1 && ma <= 10)) throw bad('Tentatives : 1 à 10');
  const sr = b.show_results ?? old.show_results ?? 'immédiat', sc = b.scoring ?? old.scoring ?? 'meilleure'; if (!['immédiat', 'après clôture', 'jamais'].includes(sr)) throw bad('Affichage des résultats inconnu'); if (!['meilleure', 'dernière'].includes(sc)) throw bad('Mode de notation inconnu');
  return { title: b.title === undefined ? old.title : text(b.title, 'Titre', 160, { req: true }), instructions: b.instructions === undefined ? old.instructions ?? null : text(b.instructions, 'Consignes', 5000), open, close, tl, ma, sr, sc };
};
const storeQuestions = async (t, quizId, qs) => { await t.run('DELETE FROM lms_questions WHERE quiz_id=?', quizId); for (const [i, q] of qs.entries()) await t.run('INSERT INTO lms_questions(quiz_id,position,kind,text,points,options,answer) VALUES(?,?,?,?,?,?,?)', quizId, i + 1, q.kind, q.text, q.points, q.options ? JSON.stringify(q.options) : null, JSON.stringify(q.answer)); };
const readQuestions = async (quizId) => (await db.all('SELECT * FROM lms_questions WHERE quiz_id=? ORDER BY position', quizId)).map((q) => ({ ...q, options: q.options ? JSON.parse(q.options) : null, answer: JSON.parse(q.answer) }));
const loadQuiz = async (req, id, write) => { const q = await db.get('SELECT * FROM lms_quizzes WHERE id=?', id); if (!q) throw err(404, 'Quiz introuvable'); return { q, ...(await load(req, q.course_id, { write })) }; };
r.post('/courses/:id/quizzes', can('lms_quizzes.create'), async (req, res) => {
  const { c } = await load(req, int(req.params.id, 'Cours'), { write: true }), b = req.body || {}, f = quizFields(b), qs = L.cleanQuestions(b.questions), aud = L.cleanAudience(b.audience, b.student_ids); await checkTargets(c, aud);
  const id = await db.tx(async (t) => { const id = await t.insert('INSERT INTO lms_quizzes(course_id,title,instructions,open_at,close_at,time_limit_min,max_attempts,show_results,scoring,audience) VALUES(?,?,?,?,?,?,?,?,?,?)', c.id, f.title, f.instructions, f.open, f.close, f.tl, f.ma, f.sr, f.sc, aud.audience); await storeQuestions(t, id, qs); await setTargets(t, 'lms_quiz_targets', 'quiz_id', id, aud); await audit(t, req, 'création', 'lms_quizzes', id, null, { course: c.id, title: f.title, questions: qs.length }); return id; });
  res.status(201).json({ id });
});
r.put('/quizzes/:id', can('lms_quizzes.update'), async (req, res) => {
  const { q, c } = await loadQuiz(req, int(req.params.id, 'Quiz'), true), b = req.body || {}, f = quizFields(b, q), aud = b.audience === undefined && b.student_ids === undefined ? null : L.cleanAudience(b.audience ?? q.audience, b.student_ids); if (aud) await checkTargets(c, aud);
  const qs = b.questions === undefined ? null : L.cleanQuestions(b.questions); if (qs && (await db.get('SELECT 1 AS x FROM lms_attempts WHERE quiz_id=?', q.id))) throw err(409, 'Des tentatives existent : les questions ne peuvent plus être modifiées');
  await db.tx(async (t) => { await t.run('UPDATE lms_quizzes SET title=?,instructions=?,open_at=?,close_at=?,time_limit_min=?,max_attempts=?,show_results=?,scoring=?,audience=COALESCE(?,audience) WHERE id=?', f.title, f.instructions, f.open, f.close, f.tl, f.ma, f.sr, f.sc, aud ? aud.audience : null, q.id); if (qs) await storeQuestions(t, q.id, qs); if (aud) await setTargets(t, 'lms_quiz_targets', 'quiz_id', q.id, aud); await audit(t, req, 'modification', 'lms_quizzes', q.id, null, { title: f.title }); }); res.json({ ok: true });
});
r.put('/quizzes/:id/status', can('lms_quizzes.update'), async (req, res) => {
  const { q, c } = await loadQuiz(req, int(req.params.id, 'Quiz'), true), s = req.body?.status, now = L.nowStr(); if (!['brouillon', 'publié', 'clos'].includes(s)) throw bad('Statut inconnu');
  if (s === 'publié') { if (!(await db.get('SELECT 1 AS x FROM lms_questions WHERE quiz_id=?', q.id))) throw bad('Ajoutez au moins une question avant de publier'); if (q.close_at && q.close_at <= now) throw bad('La clôture est déjà passée : modifiez-la avant de publier'); }
  if (s === 'brouillon' && (await db.get('SELECT 1 AS x FROM lms_attempts WHERE quiz_id=?', q.id))) throw err(409, 'Des tentatives existent : le quiz ne peut plus repasser en brouillon');
  await db.tx(async (t) => { await t.run('UPDATE lms_quizzes SET status=?,published_at=COALESCE(published_at,CASE WHEN ?::text=\'publié\' THEN ?::text END) WHERE id=?', s, s, now, q.id);
    if (s === 'publié' && !q.published_at) { const tg = (await targetsOf('lms_quiz_targets', 'quiz_id', [q.id])).get(q.id) || []; await notifyAudience(t, c, { audience: q.audience, ids: tg }, 'Nouveau quiz : ' + q.title, `${c.subject_name}${q.close_at ? ' — jusqu\'au ' + q.close_at + ' (UTC)' : ''}`); }
    await audit(t, req, 'statut', 'lms_quizzes', q.id, { status: q.status }, { status: s }); }); res.json({ ok: true });
});
r.get('/quizzes/:id', can('lms_quizzes.read'), async (req, res) => {
  const { q, role, kids } = await loadQuiz(req, int(req.params.id, 'Quiz'), false), now = L.nowStr(), tg = (await targetsOf('lms_quiz_targets', 'quiz_id', [q.id])).get(q.id) || [];
  if (role === 'manager') return res.json({ ...q, targets: tg, state: L.quizState(q, now), questions: await readQuestions(q.id) });   // le personnel voit les bonnes réponses
  const mine = kids.filter((k) => L.activityVisible(q, tg, k)); if (!mine.length) throw err(404, 'Quiz introuvable');
  const attempts = await db.all('SELECT id,student_id,attempt_no,started_at,deadline_at,submitted_at,score,max_score,late FROM lms_attempts WHERE quiz_id=? AND student_id=ANY(?) ORDER BY student_id,attempt_no', q.id, mine), show = L.resultsVisible(q, now);
  res.json({ id: q.id, title: q.title, instructions: q.instructions, open_at: q.open_at, close_at: q.close_at, time_limit_min: q.time_limit_min, max_attempts: q.max_attempts, show_results: q.show_results, state: L.quizState(q, now), question_count: (await db.get('SELECT COUNT(*) AS n FROM lms_questions WHERE quiz_id=?', q.id)).n,
    attempts: attempts.map((t) => ({ id: t.id, student_id: t.student_id, attempt_no: t.attempt_no, started_at: t.started_at, submitted_at: t.submitted_at, late: !!t.late, ...(t.submitted_at && show ? { score: t.score, max: t.max_score } : {}) })), retained: show && mine.length === 1 ? L.retained(attempts, q.scoring) : undefined });
});
// Départ (ou reprise) d'une tentative : les questions sont envoyées SANS réponses ; le chrono commence ici et est contrôlé côté serveur.
r.post('/quizzes/:id/attempts', can('lms_quizzes.create'), async (req, res) => {
  const { q, c } = await loadQuiz(req, int(req.params.id, 'Quiz'), false), sid = await asStudent(req, c), tg = (await targetsOf('lms_quiz_targets', 'quiz_id', [q.id])).get(q.id) || []; if (!L.activityVisible(q, tg, sid)) throw err(404, 'Quiz introuvable');
  const now = L.nowStr(); let attempts = await db.all('SELECT * FROM lms_attempts WHERE quiz_id=? AND student_id=? ORDER BY attempt_no', q.id, sid);
  const open = attempts.find((t) => !t.submitted_at);
  if (open && L.attemptTiming(open, now).late) { await db.run('UPDATE lms_attempts SET submitted_at=?,score=0,max_score=(SELECT COALESCE(SUM(points),0) FROM lms_questions WHERE quiz_id=?),late=1 WHERE id=? AND submitted_at IS NULL', now, q.id, open.id); attempts = await db.all('SELECT * FROM lms_attempts WHERE quiz_id=? AND student_id=? ORDER BY attempt_no', q.id, sid); }
  else if (open && L.quizState(q, now) === 'ouvert') return res.json({ resumed: true, attempt: { id: open.id, attempt_no: open.attempt_no, started_at: open.started_at, deadline_at: open.deadline_at }, questions: (await readQuestions(q.id)).map(L.publicQuestion) });
  const ok = L.canStartAttempt(q, attempts, now); if (!ok.ok) throw err(409, ok.reason);
  try { const a = await db.get('INSERT INTO lms_attempts(quiz_id,student_id,attempt_no,started_at,deadline_at) VALUES(?,?,?,?,?) RETURNING id', q.id, sid, attempts.length + 1, now, L.attemptDeadline(q, now));
    res.status(201).json({ resumed: false, attempt: { id: a.id, attempt_no: attempts.length + 1, started_at: now, deadline_at: L.attemptDeadline(q, now) }, questions: (await readQuestions(q.id)).map(L.publicQuestion) }); }
  catch (e) { if (isConstraint(e)) throw err(409, 'Une tentative est déjà en cours'); throw e; }
});
r.put('/attempts/:id', can('lms_quizzes.create'), async (req, res) => {
  const t = await db.get('SELECT * FROM lms_attempts WHERE id=?', int(req.params.id, 'Tentative')); if (!t) throw err(404, 'Tentative introuvable'); const { q, c } = await loadQuiz(req, t.quiz_id, false), sid = await asStudent(req, c);
  if (t.student_id !== sid) throw err(404, 'Tentative introuvable'); if (t.submitted_at) throw err(409, 'Cette tentative est déjà rendue');
  const qs = await readQuestions(q.id), answers = L.cleanAnswers(req.body?.answers, qs), now = L.nowStr(), late = L.attemptTiming(t, now).late, g = late ? { score: 0, max: qs.reduce((s, x) => s + x.points, 0), detail: [] } : L.gradeAttempt(qs, answers);
  const row = await db.get('UPDATE lms_attempts SET submitted_at=?,answers=?,score=?,max_score=?,late=? WHERE id=? AND submitted_at IS NULL RETURNING id', now, JSON.stringify(answers), g.score, g.max, late ? 1 : 0, t.id); if (!row) throw err(409, 'Cette tentative est déjà rendue');
  const show = L.resultsVisible(q, now); res.json({ submitted: true, late, ...(show ? { score: g.score, max: g.max, detail: g.detail.map(({ question_id, points, max, state }) => ({ question_id, points, max, state })) } : {}) });   // jamais la bonne réponse
});
r.get('/quizzes/:id/results', can('lms_quizzes.read'), async (req, res) => {
  const { q, c, role } = await loadQuiz(req, int(req.params.id, 'Quiz'), false); if (role !== 'manager') throw err(403, 'Accès refusé');
  const roster = await db.all(`SELECT st.id,st.last_name,st.first_name FROM students st JOIN enrollments e ON e.student_id=st.id AND e.class_id=?1 AND e.active=1 WHERE ?3::text='classe' OR st.id IN(SELECT student_id FROM lms_quiz_targets WHERE quiz_id=?2) ORDER BY st.last_name,st.first_name`, c.class_id, q.id, q.audience), at = await db.all('SELECT student_id,attempt_no,submitted_at,score,max_score,late FROM lms_attempts WHERE quiz_id=?', q.id);
  const rows = roster.map((s) => { const mine = at.filter((t) => t.student_id === s.id); return { student_id: s.id, last_name: s.last_name, first_name: s.first_name, attempts: mine.length, in_progress: mine.some((t) => !t.submitted_at), retained: L.retained(mine, q.scoring), late: mine.some((t) => t.late) }; });
  const done = rows.filter((x) => x.retained), avg = done.length ? Math.round(done.reduce((s, x) => s + (x.retained.max ? x.retained.score / x.retained.max : 0), 0) / done.length * 1000) / 10 : null; res.json({ students: rows, summary: { total: rows.length, attempted: done.length, average_pct: avg } });
});

// ================= PROGRESSION =================
r.get('/courses/:id/progress', can('lms_courses.read'), async (req, res) => {
  const { c, role, kids } = await load(req, int(req.params.id, 'Cours')), now = L.nowStr();
  const items = await db.all("SELECT id,status,available_from,available_until,audience FROM lms_items WHERE course_id=? AND status='publié'", c.id), asg = await db.all("SELECT id,status,audience FROM lms_assignments WHERE course_id=? AND status<>'brouillon'", c.id), qz = await db.all("SELECT id,status,audience FROM lms_quizzes WHERE course_id=? AND status<>'brouillon'", c.id);
  const [ti, ta, tq] = await Promise.all([targetsOf('lms_item_targets', 'item_id', items.map((x) => x.id)), targetsOf('lms_assignment_targets', 'assignment_id', asg.map((x) => x.id)), targetsOf('lms_quiz_targets', 'quiz_id', qz.map((x) => x.id))]);
  const roster = role === 'manager' ? await db.all('SELECT st.id,st.last_name,st.first_name FROM students st JOIN enrollments e ON e.student_id=st.id AND e.class_id=? AND e.active=1 ORDER BY st.last_name,st.first_name', c.class_id) : (await db.all('SELECT id,last_name,first_name FROM students WHERE id=ANY(?) ORDER BY last_name,first_name', [kids]));
  const ids = roster.map((s) => s.id), done = ids.length ? await db.all('SELECT p.item_id,p.student_id FROM lms_progress p JOIN lms_items i ON i.id=p.item_id WHERE i.course_id=? AND p.student_id=ANY(?)', c.id, ids) : [], subs = ids.length ? await db.all('SELECT s.assignment_id,s.student_id,s.graded_at,s.late FROM lms_submissions s JOIN lms_assignments a ON a.id=s.assignment_id WHERE a.course_id=? AND s.student_id=ANY(?)', c.id, ids) : [], att = ids.length ? await db.all('SELECT a.quiz_id,a.student_id,a.submitted_at FROM lms_attempts a JOIN lms_quizzes z ON z.id=a.quiz_id WHERE z.course_id=? AND a.student_id=ANY(?)', c.id, ids) : [];
  const out = roster.map((s) => ({ student_id: s.id, last_name: s.last_name, first_name: s.first_name, ...L.courseProgress({ items: items.filter((x) => L.itemVisible(x, ti.get(x.id) || [], s.id, now)), done: done.filter((d) => d.student_id === s.id).map((d) => d.item_id), assignments: asg.filter((x) => L.activityVisible(x, ta.get(x.id) || [], s.id)), submissions: subs.filter((x) => x.student_id === s.id), quizzes: qz.filter((x) => L.activityVisible(x, tq.get(x.id) || [], s.id)), attempts: att.filter((x) => x.student_id === s.id) }) }));
  res.json(role === 'manager' ? { students: out, summary: { total: out.length, average_pct: out.filter((x) => x.overall_pct != null).length ? Math.round(out.filter((x) => x.overall_pct != null).reduce((a, x) => a + x.overall_pct, 0) / out.filter((x) => x.overall_pct != null).length) : null } } : { students: out });
});
module.exports = r;

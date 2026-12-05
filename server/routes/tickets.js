// Phase 16 — Tickets d'assistance (demandes au service informatique/assistance). Droits : tickets.create (ouvrir), tickets.validate (traiter, assigner, clore).
// On suppose que « tickets » de la matrice désigne l'assistance (A79) : un demandeur ne voit que SES tickets, jamais les notes internes.
const r = require('../services/router')(), db = require('../../database/pg'), audit = require('../services/audit'), { bad } = require('../middleware/errors'), { can } = require('../middleware/auth'), S = require('../services/services-calc'), { nowStr } = require('../services/lms-calc');
const err = (s, m) => Object.assign(new Error(m), { status: s });
const int = (v, l = 'Identifiant') => { const n = +v; if (!Number.isInteger(n) || n <= 0) throw bad(l + ' invalide'); return n; };
const isHandler = (req) => req.user.perms.has('tickets.validate');
const notify = (x, uid, title, body, id) => x.run("INSERT INTO notifications(user_id,title,body,category,link) VALUES(?,?,?,'tickets',?)", uid, title, body, '#/tickets/' + id);
const load = async (req, id) => { const t = await db.get('SELECT t.*,u.full_name AS requester,a.full_name AS assignee FROM support_tickets t JOIN users u ON u.id=t.requester_id LEFT JOIN users a ON a.id=t.assignee_id WHERE t.id=?', id); if (!t || (!isHandler(req) && t.requester_id !== req.user.id)) throw err(404, 'Ticket introuvable'); return t; };
r.post('/', can('tickets.create'), async (req, res) => {
  const b = req.body || {}, title = String(b.title ?? '').trim(), body = String(b.body ?? '').trim(), cat = b.category ?? 'autre', pr = b.priority ?? 'normale'; if (!title || title.length > 160) throw bad('Titre : 1 à 160 caractères'); if (!body || body.length > 5000) throw bad('Description : 1 à 5000 caractères');
  if (!['technique', 'compte', 'données', 'autre'].includes(cat)) throw bad('Catégorie inconnue'); if (!S.SLA_HOURS[pr]) throw bad('Priorité inconnue'); const now = nowStr();
  const id = await db.tx(async (t) => { const id = await t.insert('INSERT INTO support_tickets(title,body,category,priority,requester_id,due_at) VALUES(?,?,?,?,?,?)', title, body, cat, pr, req.user.id, S.dueAt(now, pr)); await audit(t, req, 'création', 'support_tickets', id, null, { category: cat, priority: pr }); return id; }); res.status(201).json({ id });
});
r.get('/', can('tickets.read'), async (req, res) => {
  const w = [], p = [], now = nowStr(); if (!isHandler(req)) { w.push('t.requester_id=?'); p.push(req.user.id); }
  if (req.query.status) { if (!['ouvert', 'en_cours', 'résolu', 'clos'].includes(req.query.status)) throw bad('Statut inconnu'); w.push('t.status=?'); p.push(req.query.status); } if (req.query.priority) { if (!S.SLA_HOURS[req.query.priority]) throw bad('Priorité inconnue'); w.push('t.priority=?'); p.push(req.query.priority); }
  if (req.query.assignee_id && isHandler(req)) { w.push('t.assignee_id=?'); p.push(int(req.query.assignee_id, 'Responsable')); }
  const rows = await db.all(`SELECT t.id,t.title,t.category,t.priority,t.status,t.due_at,t.created_at,t.updated_at,t.requester_id,u.full_name AS requester,t.assignee_id FROM support_tickets t JOIN users u ON u.id=t.requester_id ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY t.id DESC LIMIT 300`, p);
  const out = rows.map((t) => ({ ...t, overdue: S.isOverdue(t, now) })); res.json(req.query.overdue ? out.filter((t) => t.overdue) : out);
});
r.get('/:id', can('tickets.read'), async (req, res) => { const t = await load(req, int(req.params.id, 'Ticket')), h = isHandler(req); res.json({ ...t, overdue: S.isOverdue(t, nowStr()), comments: await db.all(`SELECT c.id,c.author_id,u.full_name AS author,c.body,c.internal,c.created_at FROM support_comments c JOIN users u ON u.id=c.author_id WHERE c.ticket_id=? ${h ? '' : 'AND c.internal=0'} ORDER BY c.id`, t.id) }); });
r.post('/:id/comments', can('tickets.create'), async (req, res) => {
  const t = await load(req, int(req.params.id, 'Ticket')), body = String(req.body?.body ?? '').trim(); if (!body || body.length > 5000) throw bad('Commentaire : 1 à 5000 caractères'); if (t.status === 'clos') throw err(409, 'Ce ticket est clos'); const internal = req.body?.internal ? 1 : 0; if (internal && !isHandler(req)) throw err(403, 'Les notes internes sont réservées au service d\'assistance');
  const id = await db.tx(async (x) => { const id = await x.insert('INSERT INTO support_comments(ticket_id,author_id,body,internal) VALUES(?,?,?,?)', t.id, req.user.id, body, internal); await x.run('UPDATE support_tickets SET updated_at=? WHERE id=?', nowStr(), t.id); if (!internal && isHandler(req) && t.requester_id !== req.user.id) await notify(x, t.requester_id, 'Réponse à votre demande : ' + t.title, body.slice(0, 200), t.id); return id; }); res.status(201).json({ id });
});
r.put('/:id/status', can('tickets.create'), async (req, res) => {
  const t = await load(req, int(req.params.id, 'Ticket')), to = req.body?.status, ok = S.canTransition(t.status, to, isHandler(req) ? 'handler' : 'requester'); if (!ok.ok) throw err(isHandler(req) || t.requester_id === req.user.id ? 409 : 403, ok.reason); const now = nowStr();
  await db.tx(async (x) => { await x.run("UPDATE support_tickets SET status=?,updated_at=?,resolved_at=CASE WHEN ?::text='résolu' THEN ?::text WHEN ?::text='ouvert' THEN NULL ELSE resolved_at END,closed_at=CASE WHEN ?::text='clos' THEN ?::text ELSE NULL END WHERE id=?", to, now, to, now, to, to, now, t.id);
    if (to === 'résolu' && t.requester_id !== req.user.id) await notify(x, t.requester_id, 'Demande résolue : ' + t.title, 'Vous pouvez la rouvrir si le problème persiste.', t.id); await audit(x, req, 'statut', 'support_tickets', t.id, { status: t.status }, { status: to }); }); res.json({ ok: true });
});
r.put('/:id/assign', can('tickets.validate'), async (req, res) => { const t = await load(req, int(req.params.id, 'Ticket')), a = req.body?.assignee_id == null ? null : int(req.body.assignee_id, 'Responsable'); if (a && !(await db.get('SELECT 1 AS x FROM users WHERE id=? AND active=1', a))) throw err(404, 'Responsable introuvable'); if (t.status === 'clos') throw err(409, 'Ce ticket est clos');
  await db.run("UPDATE support_tickets SET assignee_id=?,updated_at=?,status=CASE WHEN status='ouvert' AND ?::int IS NOT NULL THEN 'en_cours' ELSE status END WHERE id=?", a, nowStr(), a, t.id); await audit(db, req, 'assignation', 'support_tickets', t.id, null, { assignee: a }); res.json({ ok: true }); });
module.exports = r;

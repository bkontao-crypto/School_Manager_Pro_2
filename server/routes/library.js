// Phase 16 — Bibliothèque : catalogue, exemplaires, prêts (élèves et enseignants), retours, prolongations, réservations (file FIFO avec retenue), pénalités.
// Le prêt est enregistré par le bibliothécaire : le profil bibliothécaire a library.RCUDEP ; l'annulation d'une pénalité exige library.validate ; les réglages library.manage.
const r = require('../services/router')(), db = require('../../database/pg'), { isConstraint } = db, audit = require('../services/audit'), { bad } = require('../middleware/errors'), { can } = require('../middleware/auth'), C = require('../services/library-calc'), { nowStr } = require('../services/lms-calc');
const err = (s, m) => Object.assign(new Error(m), { status: s });
const int = (v, label = 'Identifiant') => { const n = +v; if (!Number.isInteger(n) || n <= 0) throw bad(label + ' invalide'); return n; };
const txt = (v, label, max, req = false) => { const s = v == null ? '' : String(v).trim(); if (req && !s) throw bad(label + ' requis'); if (s.length > max) throw bad(`${label} : ${max} caractères au plus`); return s || null; };
const ACC_FROM = 'àáâãäåçèéêëìíîïñòóôõöùúûüýÿ', ACC_TO = 'aaaaaaceeeeiiiinooooouuuuyy';
const cfgOf = async (x = db) => C.readSettings(await x.all("SELECT key,value FROM settings WHERE key LIKE 'library\\_%'"));
// Emprunteur : exactement un élève actif OU un enseignant ; clé « s:ID » / « t:ID ».
const who = async (x, b) => {
  const s = b.student_id == null ? null : int(b.student_id, 'Élève'), t = b.teacher_id == null ? null : int(b.teacher_id, 'Enseignant'); if ((s == null) === (t == null)) throw bad('Indiquez un élève OU un enseignant');
  if (s) { const o = await x.get("SELECT id,last_name,first_name FROM students WHERE id=? AND status='actif'", s); if (!o) throw err(404, 'Élève introuvable ou inactif'); return { kind: 'student', key: 's:' + s, student_id: s, teacher_id: null, name: `${o.last_name} ${o.first_name}` }; }
  const o = await x.get('SELECT id,last_name,first_name FROM teachers WHERE id=?', t); if (!o) throw err(404, 'Enseignant introuvable'); return { kind: 'staff', key: 't:' + t, student_id: null, teacher_id: t, name: `${o.last_name} ${o.first_name}` };
};
const keyOf = (row) => (row.student_id ? 's:' + row.student_id : 't:' + row.teacher_id);
const notifyBorrower = async (t, row, title, body) => { const us = await t.all('SELECT id FROM users WHERE active=1 AND ((?::int IS NOT NULL AND student_id=?::int) OR (?::int IS NOT NULL AND teacher_id=?::int))', row.student_id, row.student_id, row.teacher_id, row.teacher_id); for (const u of us) await t.run("INSERT INTO notifications(user_id,title,body,category,link) VALUES(?,?,?,'bibliotheque','#/bibliotheque')", u.id, title, body); };
// Un exemplaire vient de se libérer : expirer les retenues périmées, puis réserver l'exemplaire pour la plus ancienne réservation active du titre.
const promote = async (t, bookId, copyId, now, cfg) => {
  await t.run("UPDATE library_reservations SET status='expirée' WHERE book_id=? AND status='prête' AND expires_at<?", bookId, now);
  const next = C.nextReservation(await t.all("SELECT id,student_id,teacher_id,status,created_at FROM library_reservations WHERE book_id=? AND status='active' ORDER BY created_at,id", bookId)); if (!next) return null;
  const until = C.holdUntil(now, cfg.hold_days); await t.run("UPDATE library_reservations SET status='prête',copy_id=?,ready_at=?,expires_at=? WHERE id=?", copyId, now, until, next.id);
  const bk = await t.get('SELECT title FROM library_books WHERE id=?', bookId); await notifyBorrower(t, next, 'Livre disponible : ' + bk.title, `Votre réservation est prête, à retirer avant le ${until.slice(0, 10)}.`); return { reservation_id: next.id, until };
};

// ================= CATALOGUE =================
r.get('/books', can('library.read'), async (req, res) => {
  const words = String(req.query.q || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/\s+/).filter(Boolean).slice(0, 4).map((w) => '%' + w.replace(/[\\%_]/g, '\\$&') + '%'), p = [], w = [req.query.archived ? '1=1' : 'b.archived_at IS NULL'];
  for (const k of words) { w.push("translate(lower(b.title||' '||COALESCE(b.author,'')||' '||COALESCE(b.isbn,'')||' '||COALESCE(b.category,'')),?,?) LIKE ?"); p.push(ACC_FROM, ACC_TO, k); }
  if (req.query.category) { w.push('b.category=?'); p.push(String(req.query.category)); }
  if (req.query.available) w.push("EXISTS(SELECT 1 FROM library_copies c WHERE c.book_id=b.id AND c.status='en_rayon' AND NOT EXISTS(SELECT 1 FROM library_loans l WHERE l.copy_id=c.id AND l.returned_at IS NULL))");
  const lim = Math.min(Math.max(+req.query.limit || 50, 1), 100), off = Math.max(+req.query.offset || 0, 0);
  const rows = await db.all(`SELECT b.id,b.isbn,b.title,b.author,b.publisher,b.year,b.category,b.language,b.archived_at,(SELECT COUNT(*) FROM library_copies c WHERE c.book_id=b.id AND c.status='en_rayon') AS copies,(SELECT COUNT(*) FROM library_copies c WHERE c.book_id=b.id AND c.status='en_rayon' AND NOT EXISTS(SELECT 1 FROM library_loans l WHERE l.copy_id=c.id AND l.returned_at IS NULL)) AS available FROM library_books b WHERE ${w.join(' AND ')} ORDER BY b.title,b.id LIMIT ${lim} OFFSET ${off}`, p);
  res.json(rows);
});
r.get('/books/:id', can('library.read'), async (req, res) => {
  const b = await db.get('SELECT * FROM library_books WHERE id=?', int(req.params.id, 'Livre')); if (!b) throw err(404, 'Livre introuvable');
  const copies = await db.all("SELECT c.id,c.barcode,c.status,c.price,l.id AS loan_id,l.due_at,COALESCE(s.last_name||' '||s.first_name,t.last_name||' '||t.first_name) AS borrower FROM library_copies c LEFT JOIN library_loans l ON l.copy_id=c.id AND l.returned_at IS NULL LEFT JOIN students s ON s.id=l.student_id LEFT JOIN teachers t ON t.id=l.teacher_id WHERE c.book_id=? ORDER BY c.barcode", b.id);
  res.json({ ...b, copies, reservations: (await db.get("SELECT COUNT(*) AS n FROM library_reservations WHERE book_id=? AND status IN('active','prête')", b.id)).n });
});
const bookFields = (b, old = {}) => { const y = b.year === undefined ? old.year ?? null : (b.year === null || b.year === '' ? null : +b.year); if (y !== null && !(Number.isInteger(y) && y >= 1000 && y <= 2100)) throw bad('Année invalide');
  return { isbn: b.isbn === undefined ? old.isbn ?? null : C.cleanIsbn(b.isbn), title: b.title === undefined ? old.title : txt(b.title, 'Titre', 200, true), author: b.author === undefined ? old.author ?? null : txt(b.author, 'Auteur', 200), publisher: b.publisher === undefined ? old.publisher ?? null : txt(b.publisher, 'Éditeur', 200), year: y, category: b.category === undefined ? old.category ?? null : txt(b.category, 'Catégorie', 80), language: b.language === undefined ? old.language ?? null : txt(b.language, 'Langue', 40), description: b.description === undefined ? old.description ?? null : txt(b.description, 'Description', 4000) }; };
const addCopies = async (t, bookId, n, price) => { const ids = []; for (let i = 0; i < n; i++) { const id = await t.insert("INSERT INTO library_copies(book_id,barcode,price) VALUES(?,'NEW-'||gen_random_uuid()::text,?)", bookId, price); await t.run('UPDATE library_copies SET barcode=? WHERE id=?', C.autoBarcode(id), id); ids.push(id); } return ids; };
const price = (v) => { if (v == null || v === '') return null; const n = Number(v); if (!(Number.isFinite(n) && n >= 0 && n <= 10000000)) throw bad('Prix invalide'); return n; };
r.post('/books', can('library.create'), async (req, res) => {
  const b = req.body || {}, f = bookFields(b), n = b.copies == null ? 0 : +b.copies; if (!Number.isInteger(n) || n < 0 || n > 50) throw bad('Nombre d\'exemplaires : 0 à 50');
  try { const out = await db.tx(async (t) => { const id = await t.insert('INSERT INTO library_books(isbn,title,author,publisher,year,category,language,description) VALUES(?,?,?,?,?,?,?,?)', f.isbn, f.title, f.author, f.publisher, f.year, f.category, f.language, f.description); const copies = await addCopies(t, id, n, price(b.price)); await audit(t, req, 'création', 'library_books', id, null, { title: f.title, copies: n }); return { id, copies }; }); res.status(201).json(out); }
  catch (e) { if (isConstraint(e)) throw bad('Cet ISBN existe déjà au catalogue'); throw e; }
});
r.put('/books/:id', can('library.update'), async (req, res) => {
  const o = await db.get('SELECT * FROM library_books WHERE id=?', int(req.params.id, 'Livre')); if (!o) throw err(404, 'Livre introuvable'); const f = bookFields(req.body || {}, o);
  try { await db.run('UPDATE library_books SET isbn=?,title=?,author=?,publisher=?,year=?,category=?,language=?,description=? WHERE id=?', f.isbn, f.title, f.author, f.publisher, f.year, f.category, f.language, f.description, o.id); } catch (e) { if (isConstraint(e)) throw bad('Cet ISBN existe déjà au catalogue'); throw e; }
  await audit(db, req, 'modification', 'library_books', o.id, { title: o.title }, { title: f.title }); res.json({ ok: true });
});
r.delete('/books/:id', can('library.delete'), async (req, res) => {
  const o = await db.get('SELECT * FROM library_books WHERE id=?', int(req.params.id, 'Livre')); if (!o) throw err(404, 'Livre introuvable');
  await db.tx(async (t) => { if (await t.get('SELECT 1 AS x FROM library_loans l JOIN library_copies c ON c.id=l.copy_id WHERE c.book_id=? AND l.returned_at IS NULL', o.id)) throw err(409, 'Des exemplaires sont encore prêtés'); await t.run("UPDATE library_books SET archived_at=? WHERE id=?", nowStr(), o.id); await t.run("UPDATE library_copies SET status='retiré' WHERE book_id=? AND status='en_rayon'", o.id); await t.run("UPDATE library_reservations SET status='annulée' WHERE book_id=? AND status IN('active','prête')", o.id); await audit(t, req, 'archivage', 'library_books', o.id, { title: o.title }); }); res.json({ ok: true });
});
r.post('/books/:id/copies', can('library.create'), async (req, res) => {
  const b = await db.get('SELECT id FROM library_books WHERE id=? AND archived_at IS NULL', int(req.params.id, 'Livre')); if (!b) throw err(404, 'Livre introuvable'); const body = req.body || {}, pr = price(body.price);
  try { const ids = await db.tx(async (t) => { let ids; if (body.barcode != null && body.barcode !== '') ids = [await t.insert('INSERT INTO library_copies(book_id,barcode,price) VALUES(?,?,?)', b.id, C.cleanBarcode(body.barcode), pr)]; else { const n = body.count == null ? 1 : +body.count; if (!Number.isInteger(n) || n < 1 || n > 50) throw bad('Nombre d\'exemplaires : 1 à 50'); ids = await addCopies(t, b.id, n, pr); } await audit(t, req, 'ajout d\'exemplaires', 'library_books', b.id, null, { copies: ids.length }); return ids; }); res.status(201).json({ ids }); }
  catch (e) { if (isConstraint(e)) throw bad('Ce code-barres existe déjà'); throw e; }
});
r.put('/copies/:id', can('library.update'), async (req, res) => {
  const c = await db.get('SELECT * FROM library_copies WHERE id=?', int(req.params.id, 'Exemplaire')); if (!c) throw err(404, 'Exemplaire introuvable'); const s = req.body?.status; if (!['en_rayon', 'perdu', 'retiré'].includes(s)) throw bad('Statut inconnu');
  if (await db.get('SELECT 1 AS x FROM library_loans WHERE copy_id=? AND returned_at IS NULL', c.id)) throw err(409, 'Exemplaire prêté : enregistrez d\'abord le retour ou la perte'); await db.run('UPDATE library_copies SET status=? WHERE id=?', s, c.id); await audit(db, req, 'statut', 'library_copies', c.id, { status: c.status }, { status: s }); res.json({ ok: true });
});

// ================= PRÊTS =================
r.post('/loans', can('library.create'), async (req, res) => {
  const b = req.body || {}, code = C.cleanBarcode(b.barcode);
  try { const out = await db.tx(async (t) => {
    const me = await who(t, b), copy = await t.get('SELECT c.*,bk.title,bk.archived_at FROM library_copies c JOIN library_books bk ON bk.id=c.book_id WHERE c.barcode=? FOR UPDATE OF c', code); if (!copy) throw err(404, 'Exemplaire introuvable');
    const now = nowStr(), cfg = await cfgOf(t), open = await t.get('SELECT id FROM library_loans WHERE copy_id=? AND returned_at IS NULL', copy.id), held = await t.get("SELECT id,student_id,teacher_id FROM library_reservations WHERE copy_id=? AND status='prête' AND expires_at>=?", copy.id, now);
    const lend = C.copyLendable(copy, open, held ? { key: keyOf(held) } : null, me.key); if (!lend.ok) throw err(409, lend.reason);
    const st = await t.get(`SELECT COUNT(*) AS open,COALESCE(SUM(CASE WHEN due_at<?1 THEN 1 ELSE 0 END),0) AS overdue,(SELECT COALESCE(SUM(amount),0) FROM library_penalties p WHERE p.status='due' AND ((?2::int IS NOT NULL AND p.student_id=?2::int) OR (?3::int IS NOT NULL AND p.teacher_id=?3::int))) AS unpaid FROM library_loans WHERE returned_at IS NULL AND ((?2::int IS NOT NULL AND student_id=?2::int) OR (?3::int IS NOT NULL AND teacher_id=?3::int))`, now, me.student_id, me.teacher_id);
    const ok = C.canBorrow(me.kind, { open: st.open, overdue: st.overdue, unpaid: st.unpaid }, cfg); if (!ok.ok) throw err(409, ok.reason);
    const due = C.dueAt(now, cfg.loan_days), id = await t.insert('INSERT INTO library_loans(copy_id,student_id,teacher_id,loaned_at,due_at,loaned_by) VALUES(?,?,?,?,?,?)', copy.id, me.student_id, me.teacher_id, now, due, req.user.id);
    // la réservation de l'emprunteur pour ce titre (retenue ou en file) est honorée
    await t.run("UPDATE library_reservations SET status='honorée' WHERE book_id=? AND status IN('active','prête') AND ((?::int IS NOT NULL AND student_id=?::int) OR (?::int IS NOT NULL AND teacher_id=?::int))", copy.book_id, me.student_id, me.student_id, me.teacher_id, me.teacher_id);
    await audit(t, req, 'prêt', 'library_loans', id, null, { copy: copy.id, borrower: me.key }); return { id, due_at: due, title: copy.title, borrower: me.name }; });
    res.status(201).json(out); } catch (e) { if (isConstraint(e)) throw err(409, 'Exemplaire déjà prêté'); throw e; }
});
r.get('/loans', can('library.read'), async (req, res) => {
  const now = nowStr(), w = [], p = [], s = req.query.status || 'open';
  if (s === 'open') w.push('l.returned_at IS NULL'); else if (s === 'overdue') { w.push('l.returned_at IS NULL AND l.due_at<?'); p.push(now); } else if (s === 'returned') w.push('l.returned_at IS NOT NULL'); else if (s !== 'all') throw bad('Statut inconnu');
  if (req.query.student_id) { w.push('l.student_id=?'); p.push(int(req.query.student_id, 'Élève')); } if (req.query.teacher_id) { w.push('l.teacher_id=?'); p.push(int(req.query.teacher_id, 'Enseignant')); }
  const rows = await db.all(`SELECT l.id,l.loaned_at,l.due_at,l.returned_at,l.renewals,l.lost,c.barcode,bk.id AS book_id,bk.title,l.student_id,l.teacher_id,COALESCE(s.last_name||' '||s.first_name,t.last_name||' '||t.first_name) AS borrower FROM library_loans l JOIN library_copies c ON c.id=l.copy_id JOIN library_books bk ON bk.id=c.book_id LEFT JOIN students s ON s.id=l.student_id LEFT JOIN teachers t ON t.id=l.teacher_id ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY l.due_at,l.id LIMIT 300`, p);
  res.json(rows.map((l) => ({ ...l, overdue: C.isOverdue(l, now), days_late: l.returned_at ? 0 : C.daysLate(l.due_at, now) })));
});
const loanFor = async (t, id) => { const l = await t.get('SELECT l.*,c.book_id,c.price,c.status AS copy_status FROM library_loans l JOIN library_copies c ON c.id=l.copy_id WHERE l.id=? FOR UPDATE OF l', id); if (!l) throw err(404, 'Prêt introuvable'); return l; };
r.post('/loans/:id/return', can('library.update'), async (req, res) => {
  const out = await db.tx(async (t) => {
    const l = await loanFor(t, int(req.params.id, 'Prêt')); if (l.returned_at) throw err(409, 'Ce prêt est déjà rendu'); const now = nowStr(), cfg = await cfgOf(t), late = C.isOverdue(l, now) ? C.daysLate(l.due_at, now) : 0, amount = C.fine(late, cfg.fine_per_day, cfg.fine_cap);
    await t.run('UPDATE library_loans SET returned_at=?,returned_by=? WHERE id=?', now, req.user.id, l.id);
    let pen = null; if (amount > 0) { pen = await t.get("INSERT INTO library_penalties(loan_id,student_id,teacher_id,kind,days_late,amount) VALUES(?,?,?,'retard',?,?) ON CONFLICT(loan_id,kind) DO NOTHING RETURNING id,amount", l.id, l.student_id, l.teacher_id, late, amount); }
    const hold = await promote(t, l.book_id, l.copy_id, now, cfg); await audit(t, req, 'retour', 'library_loans', l.id, null, { days_late: late, penalty: amount }); return { returned_at: now, days_late: late, penalty: pen ? { id: pen.id, amount: pen.amount } : null, reserved_for_next: !!hold }; });
  res.json(out);
});
r.post('/loans/:id/renew', can('library.update'), async (req, res) => {
  const out = await db.tx(async (t) => { const l = await loanFor(t, int(req.params.id, 'Prêt')), cfg = await cfgOf(t), now = nowStr(), waiting = (await t.get("SELECT COUNT(*) AS n FROM library_reservations WHERE book_id=? AND status IN('active','prête') AND NOT ((?::int IS NOT NULL AND student_id=?::int) OR (?::int IS NOT NULL AND teacher_id=?::int))", l.book_id, l.student_id, l.student_id, l.teacher_id, l.teacher_id)).n;
    const ok = C.canRenew(l, waiting, cfg, now); if (!ok.ok) throw err(409, ok.reason); await t.run('UPDATE library_loans SET due_at=?,renewals=renewals+1 WHERE id=?', ok.due_at, l.id); await audit(t, req, 'prolongation', 'library_loans', l.id, { due_at: l.due_at }, { due_at: ok.due_at }); return { due_at: ok.due_at, renewals: l.renewals + 1 }; });
  res.json(out);
});
r.post('/loans/:id/lost', can('library.update'), async (req, res) => {
  const amountIn = req.body?.amount; const out = await db.tx(async (t) => { const l = await loanFor(t, int(req.params.id, 'Prêt')); if (l.returned_at) throw err(409, 'Ce prêt est déjà clos');
    const amount = amountIn == null || amountIn === '' ? (l.price ?? 0) : Number(amountIn); if (!(Number.isFinite(amount) && amount >= 0 && amount <= 10000000)) throw bad('Montant invalide'); const now = nowStr();
    await t.run('UPDATE library_loans SET returned_at=?,returned_by=?,lost=1 WHERE id=?', now, req.user.id, l.id); await t.run("UPDATE library_copies SET status='perdu' WHERE id=?", l.copy_id);
    const pen = await t.get("INSERT INTO library_penalties(loan_id,student_id,teacher_id,kind,amount) VALUES(?,?,?,'perte',?) ON CONFLICT(loan_id,kind) DO NOTHING RETURNING id,amount", l.id, l.student_id, l.teacher_id, amount); await audit(t, req, 'perte', 'library_loans', l.id, null, { amount }); return { penalty: pen }; });
  res.json(out);
});

// ================= RÉSERVATIONS =================
r.post('/reservations', can('library.create'), async (req, res) => {
  const b = req.body || {}, bookId = int(b.book_id, 'Livre');
  try { const out = await db.tx(async (t) => { const bk = await t.get('SELECT id,title FROM library_books WHERE id=? AND archived_at IS NULL', bookId); if (!bk) throw err(404, 'Livre introuvable'); const me = await who(t, b), now = nowStr();
    const free = await t.get("SELECT 1 AS x FROM library_copies c WHERE c.book_id=? AND c.status='en_rayon' AND NOT EXISTS(SELECT 1 FROM library_loans l WHERE l.copy_id=c.id AND l.returned_at IS NULL) AND NOT EXISTS(SELECT 1 FROM library_reservations r WHERE r.copy_id=c.id AND r.status='prête' AND r.expires_at>=?) LIMIT 1", bookId, now); if (free) throw err(409, 'Un exemplaire est disponible : empruntez-le directement');
    if (await t.get('SELECT 1 AS x FROM library_loans l JOIN library_copies c ON c.id=l.copy_id WHERE c.book_id=? AND l.returned_at IS NULL AND ((?::int IS NOT NULL AND l.student_id=?::int) OR (?::int IS NOT NULL AND l.teacher_id=?::int))', bookId, me.student_id, me.student_id, me.teacher_id, me.teacher_id)) throw err(409, 'Cet emprunteur a déjà ce titre en prêt');
    const id = await t.insert('INSERT INTO library_reservations(book_id,student_id,teacher_id) VALUES(?,?,?)', bookId, me.student_id, me.teacher_id); await audit(t, req, 'réservation', 'library_reservations', id, null, { book: bookId, borrower: me.key }); return { id }; }); res.status(201).json(out); }
  catch (e) { if (isConstraint(e)) throw err(409, 'Une réservation est déjà en cours pour ce titre'); throw e; }
});
r.get('/reservations', can('library.read'), async (req, res) => {
  const s = req.query.status || 'open', w = s === 'open' ? "r.status IN('active','prête')" : ['active', 'prête', 'honorée', 'annulée', 'expirée'].includes(s) ? 'r.status=?' : (() => { throw bad('Statut inconnu'); })();
  res.json(await db.all(`SELECT r.id,r.status,r.created_at,r.ready_at,r.expires_at,bk.id AS book_id,bk.title,r.student_id,r.teacher_id,COALESCE(s.last_name||' '||s.first_name,t.last_name||' '||t.first_name) AS borrower FROM library_reservations r JOIN library_books bk ON bk.id=r.book_id LEFT JOIN students s ON s.id=r.student_id LEFT JOIN teachers t ON t.id=r.teacher_id WHERE ${w} ORDER BY r.created_at,r.id LIMIT 300`, s === 'open' ? [] : [s]));
});
r.delete('/reservations/:id', can('library.update'), async (req, res) => {
  await db.tx(async (t) => { const o = await t.get('SELECT * FROM library_reservations WHERE id=? FOR UPDATE', int(req.params.id, 'Réservation')); if (!o) throw err(404, 'Réservation introuvable'); if (!['active', 'prête'].includes(o.status)) throw err(409, 'Cette réservation n\'est plus en cours');
    await t.run("UPDATE library_reservations SET status='annulée' WHERE id=?", o.id); if (o.status === 'prête' && o.copy_id) await promote(t, o.book_id, o.copy_id, nowStr(), await cfgOf(t)); await audit(t, req, 'annulation', 'library_reservations', o.id, { status: o.status }, { status: 'annulée' }); }); res.json({ ok: true });
});

// ================= PÉNALITÉS, EMPRUNTEUR, STATISTIQUES, RÉGLAGES =================
r.get('/penalties', can('library.read'), async (req, res) => {
  const s = req.query.status || 'due'; if (!['due', 'payée', 'annulée', 'all'].includes(s)) throw bad('Statut inconnu');
  res.json(await db.all(`SELECT p.id,p.loan_id,p.kind,p.days_late,p.amount,p.status,p.created_at,p.paid_at,p.note,bk.title,COALESCE(s.last_name||' '||s.first_name,t.last_name||' '||t.first_name) AS borrower,p.student_id,p.teacher_id FROM library_penalties p JOIN library_loans l ON l.id=p.loan_id JOIN library_copies c ON c.id=l.copy_id JOIN library_books bk ON bk.id=c.book_id LEFT JOIN students s ON s.id=p.student_id LEFT JOIN teachers t ON t.id=p.teacher_id ${s === 'all' ? '' : 'WHERE p.status=?'} ORDER BY p.created_at DESC,p.id DESC LIMIT 300`, s === 'all' ? [] : [s]));
});
const resolvePenalty = (status, perm) => [can(perm), async (req, res) => {
  const id = int(req.params.id, 'Pénalité'), note = status === 'annulée' ? txt(req.body?.note, 'Motif', 500, true) : txt(req.body?.note, 'Note', 500);
  const o = await db.get("UPDATE library_penalties SET status=?,paid_at=CASE WHEN ?::text='payée' THEN ?::text END,resolved_by=?,note=COALESCE(?,note) WHERE id=? AND status='due' RETURNING id,amount", status, status, nowStr(), req.user.id, note, id);
  if (!o) { if (!(await db.get('SELECT 1 AS x FROM library_penalties WHERE id=?', id))) throw err(404, 'Pénalité introuvable'); throw err(409, 'Cette pénalité est déjà réglée ou annulée'); } await audit(db, req, status === 'payée' ? 'paiement' : 'annulation', 'library_penalties', id, { status: 'due' }, { status, amount: o.amount }); res.json({ ok: true });
}];
r.put('/penalties/:id/pay', ...resolvePenalty('payée', 'library.update'));
r.put('/penalties/:id/waive', ...resolvePenalty('annulée', 'library.validate'));
r.get('/borrowers/:kind/:id', can('library.read'), async (req, res) => {
  const k = req.params.kind; if (!['student', 'teacher'].includes(k)) throw bad('Type d\'emprunteur inconnu'); const me = await who(db, k === 'student' ? { student_id: req.params.id } : { teacher_id: req.params.id }), now = nowStr(), col = k === 'student' ? 'student_id' : 'teacher_id', cfg = await cfgOf();
  const loans = await db.all(`SELECT l.id,l.loaned_at,l.due_at,l.renewals,bk.title,c.barcode FROM library_loans l JOIN library_copies c ON c.id=l.copy_id JOIN library_books bk ON bk.id=c.book_id WHERE l.${col}=? AND l.returned_at IS NULL ORDER BY l.due_at`, me[col]);
  const unpaid = (await db.get(`SELECT COALESCE(SUM(amount),0) AS n FROM library_penalties WHERE ${col}=? AND status='due'`, me[col])).n, reservations = await db.all(`SELECT r.id,r.status,r.expires_at,bk.title FROM library_reservations r JOIN library_books bk ON bk.id=r.book_id WHERE r.${col}=? AND r.status IN('active','prête')`, me[col]);
  const stats = { open: loans.length, overdue: loans.filter((l) => C.isOverdue({ ...l, returned_at: null }, now)).length, unpaid }; res.json({ borrower: me.name, kind: me.kind, loans: loans.map((l) => ({ ...l, overdue: C.isOverdue({ ...l, returned_at: null }, now) })), reservations, unpaid, can_borrow: C.canBorrow(me.kind, stats, cfg) });
});
r.get('/stats', can('library.read'), async (req, res) => {
  const now = nowStr(), n = await db.get("SELECT (SELECT COUNT(*) FROM library_books WHERE archived_at IS NULL) AS books,(SELECT COUNT(*) FROM library_copies WHERE status='en_rayon') AS copies,(SELECT COUNT(*) FROM library_loans WHERE returned_at IS NULL) AS open_loans,(SELECT COUNT(*) FROM library_loans WHERE returned_at IS NULL AND due_at<?) AS overdue,(SELECT COUNT(*) FROM library_reservations WHERE status IN('active','prête')) AS reservations,(SELECT COALESCE(SUM(amount),0) FROM library_penalties WHERE status='due') AS unpaid", now);
  res.json({ ...n, top: await db.all('SELECT bk.id,bk.title,COUNT(*) AS loans FROM library_loans l JOIN library_copies c ON c.id=l.copy_id JOIN library_books bk ON bk.id=c.book_id GROUP BY bk.id,bk.title ORDER BY COUNT(*) DESC,bk.title LIMIT 10') });
});
r.get('/settings', can('library.read'), async (req, res) => res.json(await cfgOf()));
r.put('/settings', can('library.manage'), async (req, res) => {
  const v = C.cleanSettings(req.body); if (!Object.keys(v).length) throw bad('Aucun réglage fourni');
  await db.tx(async (t) => { for (const [k, x] of Object.entries(v)) await t.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value', 'library_' + k, String(x)); await audit(t, req, 'modification', 'library_settings', null, null, v); }); res.json(await cfgOf());
});
module.exports = r;

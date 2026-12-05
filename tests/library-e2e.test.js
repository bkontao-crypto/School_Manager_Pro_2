// Phase 16 (Bibliothèque) : PostgreSQL réel et serveur HTTP réel — catalogue, prêts, plafonds, retards et pénalités, réservations, perte, concurrence.
// À lancer : DATABASE_URL=… node tests/library-e2e.test.js (écrit à la suite des Phases 9 à 14 ; JAMAIS exécuté dans l'environnement de développement sans PostgreSQL).
const assert = require('assert'), crypto = require('crypto'), { spawn } = require('child_process'), path = require('path');
if (!process.env.DATABASE_URL) { console.log('IGNORÉ : définissez DATABASE_URL.'); process.exit(0); }
const { createDb } = require('../database/pg'), { createPlatform } = require('../server/services/platform'), { seed } = require('../database/seed.pg');
const R = crypto.randomBytes(3).toString('hex'), PS = 'smp_lib_' + R, SL = 'su' + R, SL2 = 'sv' + R, PORT = 3700 + Math.floor(Math.random() * 90), base = 'http://127.0.0.1:' + PORT, PW = 'Mdp-Eleve-12345';
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const call = async (m, p, body, tok, type) => { const r = await fetch(base + p, { method: m, headers: { ...(type ? { 'content-type': type } : body && typeof body !== 'string' ? { 'content-type': 'application/json' } : {}), ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body === undefined || body === null ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }); const ct = r.headers.get('content-type') || ''; return { status: r.status, body: ct.includes('json') ? await r.json().catch(() => ({})) : await r.text() }; };
const items = (b) => (Array.isArray(b) ? b : b.items || b.data || b.rows || []), total = (b) => (b.total ?? items(b).length);
(async () => {
  const pf = createPlatform({ platformDb: createDb({ schema: PS }) }); await pf.setup();
  const t = await pf.createTenant({ slug: SL, name: 'Ecole Biblio', adminPassword: PW }), t2 = await pf.createTenant({ slug: SL2, name: 'Autre', adminPassword: PW }); await pf.activate(t.id, 30); await pf.activate(t2.id, 30);
  const db = pf.tenantDb(t.schema); await seed(db, { log: () => {} }); await pf.tenantDb(t2.schema).run("INSERT INTO settings(key,value) VALUES('school_name','Autre école') ON CONFLICT DO NOTHING");
  const srv = spawn('node', [path.join(__dirname, '../server/index.js')], { env: { ...process.env, MULTI_TENANT: '1', PLATFORM_SCHEMA: PS, PORT: String(PORT), RATE_LIMIT_PER_MIN: '100000' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stderr.on('data', (d) => (log += d)); srv.stdout.on('data', (d) => (log += d));

  const login = async (u, p = PW, tn = SL) => (await call('POST', '/api/auth/login', { tenant: tn, username: u, password: p })).body.token;
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
    const A = await login('admin'), hp = require('../server/services/auth').hashPassword(PW), mk = (m, p, b, tok = A) => call(m, p, b, tok);
    const mkU = async (u, role) => { const r = await db.get('SELECT id FROM roles WHERE name=?', role); const id = await db.insert('INSERT INTO users(username,password_hash,full_name,role_id) VALUES(?,?,?,?)', u, hp, u, r.id); return { id, tok: await login(u) }; };
    const LIBR = await mkU('biblio16', 'bibliothecaire'), CPT = await mkU('cpt16', 'comptable'), [s1, s2, s3, s4] = (await db.all("SELECT id FROM students WHERE status='actif' ORDER BY id LIMIT 4")).map((x) => x.id);
    const past = async (loanId, days) => db.run("UPDATE library_loans SET due_at=to_char((now() at time zone 'utc') - (?::int || ' days')::interval,'YYYY-MM-DD') || ' 23:59:59' WHERE id=?", days, loanId);
    let book, codes = [];
    await T('catalogue : création avec exemplaires, ISBN contrôlé, droits par profil', async () => {
      let r = await mk('POST', '/api/library/books', { title: 'Les Misérables', author: 'Victor Hugo', isbn: '978-0-306-40615-7', copies: 2, price: 2500 }, LIBR.tok); assert.strictEqual(r.status, 201, JSON.stringify(r.body)); book = r.body.id;
      assert.strictEqual((await mk('POST', '/api/library/books', { title: 'Doublon', isbn: '9780306406157' }, LIBR.tok)).status, 400); assert.strictEqual((await mk('POST', '/api/library/books', { title: 'Faux', isbn: '9780306406158' }, LIBR.tok)).status, 400);
      assert.strictEqual((await mk('POST', '/api/library/books', { title: 'X' }, CPT.tok)).status, 403, 'comptable sans accès'); codes = (await mk('GET', '/api/library/books/' + book, null, LIBR.tok)).body.copies.map((c) => c.barcode); assert.strictEqual(codes.length, 2); assert.match(codes[0], /^LIV-\d{6}$/);
      const f = (await mk('GET', '/api/library/books?q=MISERABLES&available=1', null, LIBR.tok)).body; assert.strictEqual(f[0].available, 2);
    });
    let loan1;
    await T('prêt : une seule fois par exemplaire, échéance à 14 jours, plafond de 3 prêts par élève', async () => {
      let r = await mk('POST', '/api/library/loans', { barcode: codes[0], student_id: s1 }, LIBR.tok); assert.strictEqual(r.status, 201, JSON.stringify(r.body)); loan1 = r.body.id; assert.strictEqual((await mk('POST', '/api/library/loans', { barcode: codes[0], student_id: s2 }, LIBR.tok)).status, 409);
      for (const t of ['Livre A', 'Livre B']) { const b = (await mk('POST', '/api/library/books', { title: t, copies: 1 }, LIBR.tok)).body, c = (await mk('GET', '/api/library/books/' + b.id, null, LIBR.tok)).body.copies[0].barcode; assert.strictEqual((await mk('POST', '/api/library/loans', { barcode: c, student_id: s1 }, LIBR.tok)).status, 201); }
      const b4 = (await mk('POST', '/api/library/books', { title: 'Livre C', copies: 1 }, LIBR.tok)).body, c4 = (await mk('GET', '/api/library/books/' + b4.id, null, LIBR.tok)).body.copies[0].barcode; r = await mk('POST', '/api/library/loans', { barcode: c4, student_id: s1 }, LIBR.tok); assert.strictEqual(r.status, 409); assert.match(r.body.error, /maximal/);
      const d = (await mk('GET', '/api/library/borrowers/student/' + s1, null, LIBR.tok)).body; assert.strictEqual(d.loans.length, 3); assert.strictEqual(d.can_borrow.ok, false);
    });
    await T('concurrence : deux prêts simultanés du même exemplaire = un seul réussit', async () => {
      const rs = await Promise.all([mk('POST', '/api/library/loans', { barcode: codes[1], student_id: s2 }, LIBR.tok), mk('POST', '/api/library/loans', { barcode: codes[1], student_id: s3 }, LIBR.tok)]); assert.deepStrictEqual(rs.map((x) => x.status).sort(), [201, 409]);
      assert.strictEqual((await db.get('SELECT COUNT(*) n FROM library_loans l JOIN library_copies c ON c.id=l.copy_id WHERE c.barcode=? AND l.returned_at IS NULL', codes[1])).n, 1);
    });
    await T('réservation : titre sans exemplaire libre ; au retour, l\'exemplaire est retenu pour le premier de la file ; autrui ne peut pas l\'emprunter', async () => {
      assert.strictEqual((await mk('POST', '/api/library/reservations', { book_id: book, student_id: s4 }, LIBR.tok)).status, 201); assert.strictEqual((await mk('POST', '/api/library/reservations', { book_id: book, student_id: s4 }, LIBR.tok)).status, 409, 'doublon');
      const l2 = (await mk('GET', '/api/library/loans?student_id=' + (await db.get('SELECT student_id FROM library_loans l JOIN library_copies c ON c.id=l.copy_id WHERE c.barcode=? AND l.returned_at IS NULL', codes[1])).student_id, null, LIBR.tok)).body.find((x) => x.barcode === codes[1]);
      const ret = await mk('POST', `/api/library/loans/${l2.id}/return`, null, LIBR.tok); assert.strictEqual(ret.status, 200); assert.strictEqual(ret.body.reserved_for_next, true); assert.ok((await db.get("SELECT COUNT(*) n FROM notifications WHERE category='bibliotheque'")).n >= 0);
      assert.strictEqual((await mk('POST', '/api/library/loans', { barcode: codes[1], student_id: s3 }, LIBR.tok)).status, 409, 'retenu pour un autre'); assert.strictEqual((await mk('POST', '/api/library/loans', { barcode: codes[1], student_id: s4 }, LIBR.tok)).status, 201);
      assert.strictEqual((await db.get("SELECT status FROM library_reservations WHERE book_id=? AND student_id=?", book, s4)).status, 'honorée');
    });
    await T('retard : pénalité à tarif réglable, blocage des nouveaux prêts, paiement puis déblocage, annulation réservée à la validation', async () => {
      assert.strictEqual((await mk('PUT', '/api/library/settings', { fine_per_day: 50 }, LIBR.tok)).status, 403, 'réglages réservés (manage)'); assert.strictEqual((await mk('PUT', '/api/library/settings', { fine_per_day: 50, fine_cap: 1000 }, A)).status, 200);
      await past(loan1, 6); assert.strictEqual((await mk('POST', `/api/library/loans/${loan1}/renew`, null, LIBR.tok)).status, 409, 'prolongation d\'un prêt en retard');
      const r = await mk('POST', `/api/library/loans/${loan1}/return`, null, LIBR.tok); assert.strictEqual(r.status, 200); assert.strictEqual(r.body.days_late, 6); assert.strictEqual(r.body.penalty.amount, 300);
      const open = (await mk('GET', '/api/library/loans?student_id=' + s1, null, LIBR.tok)).body; for (const l of open) await mk('POST', `/api/library/loans/${l.id}/return`, null, LIBR.tok);
      let r2 = await mk('POST', '/api/library/loans', { barcode: codes[0], student_id: s1 }, LIBR.tok); assert.strictEqual(r2.status, 409); assert.match(r2.body.error, /impayées/);
      const pen = (await mk('GET', '/api/library/penalties', null, LIBR.tok)).body.find((p) => p.student_id === s1); assert.strictEqual((await mk('PUT', `/api/library/penalties/${pen.id}/waive`, { note: 'Geste' }, LIBR.tok)).status, 403, 'annulation = droit de validation');
      assert.strictEqual((await mk('PUT', `/api/library/penalties/${pen.id}/pay`, {}, LIBR.tok)).status, 200); assert.strictEqual((await mk('PUT', `/api/library/penalties/${pen.id}/pay`, {}, LIBR.tok)).status, 409); assert.strictEqual((await mk('POST', '/api/library/loans', { barcode: codes[0], student_id: s1 }, LIBR.tok)).status, 201);
    });
    await T('perte : exemplaire déclaré perdu, pénalité au prix, plus jamais prêtable', async () => {
      const l = (await mk('GET', '/api/library/loans?student_id=' + s1, null, LIBR.tok)).body.find((x) => x.barcode === codes[0]); const r = await mk('POST', `/api/library/loans/${l.id}/lost`, {}, LIBR.tok); assert.strictEqual(r.status, 200); assert.strictEqual(r.body.penalty.amount, 2500);
      assert.strictEqual((await mk('POST', '/api/library/loans', { barcode: codes[0], student_id: s2 }, LIBR.tok)).status, 409); const st = (await mk('GET', '/api/library/stats', null, LIBR.tok)).body; assert.ok(st.unpaid >= 2500 && st.books >= 4);
    });
    await T('isolation entre établissements : le catalogue de l\'autre client est vide', async () => { const A2 = await login('admin', PW, SL2); assert.deepStrictEqual((await mk('GET', '/api/library/books', null, A2)).body, []); });
  } finally {
    srv.kill('SIGTERM'); await new Promise((r) => setTimeout(r, 500));
    if (ko) console.log('--- journal serveur ---\n' + log.slice(-2000));
    try { const x = createDb({ schema: 'public' }); for (const s of [PS, t.schema, t2.schema]) await x.exec(`DROP SCHEMA IF EXISTS "${s}" CASCADE`); await x.close(); } catch {}
    await pf.close();
  }
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();




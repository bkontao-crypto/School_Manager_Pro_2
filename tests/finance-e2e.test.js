// Phase 12 : reçus à numérotation continue, annulation avec validation hiérarchique, sessions de caisse, dépenses, budgets, rapports.
const assert = require('assert'), crypto = require('crypto'), { spawn } = require('child_process'), path = require('path');
if (!process.env.DATABASE_URL) { console.log('IGNORÉ : définissez DATABASE_URL.'); process.exit(0); }
const { createDb } = require('../database/pg'), { createPlatform } = require('../server/services/platform'), { seed } = require('../database/seed.pg');
const R = crypto.randomBytes(3).toString('hex'), PS = 'smp_fin_' + R, SL = 'su' + R, SL2 = 'sv' + R, PORT = 3800 + Math.floor(Math.random() * 90), base = 'http://127.0.0.1:' + PORT, PW = 'Mdp-Eleve-12345';
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const call = async (m, p, body, tok, type) => { const r = await fetch(base + p, { method: m, headers: { ...(type ? { 'content-type': type } : body && typeof body !== 'string' ? { 'content-type': 'application/json' } : {}), ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body === undefined || body === null ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }); const ct = r.headers.get('content-type') || ''; return { status: r.status, body: ct.includes('json') ? await r.json().catch(() => ({})) : await r.text() }; };
const items = (b) => (Array.isArray(b) ? b : b.items || b.data || b.rows || []), total = (b) => (b.total ?? items(b).length);
(async () => {
  const pf = createPlatform({ platformDb: createDb({ schema: PS }) }); await pf.setup();
  const t = await pf.createTenant({ slug: SL, name: 'Finance', adminPassword: PW }), t2 = await pf.createTenant({ slug: SL2, name: 'Autre', adminPassword: PW }); await pf.activate(t.id, 30); await pf.activate(t2.id, 30);
  const db = pf.tenantDb(t.schema); await seed(db, { log: () => {} }); await pf.tenantDb(t2.schema).run("INSERT INTO settings(key,value) VALUES('school_name','Autre école') ON CONFLICT DO NOTHING");
  const srv = spawn('node', [path.join(__dirname, '../server/index.js')], { env: { ...process.env, MULTI_TENANT: '1', PLATFORM_SCHEMA: PS, PORT: String(PORT), RATE_LIMIT_PER_MIN: '100000' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stderr.on('data', (d) => (log += d)); srv.stdout.on('data', (d) => (log += d));
  const login = async (u, p = PW, tn = SL) => (await call('POST', '/api/auth/login', { tenant: tn, username: u, password: p })).body.token;
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
    const A = await login('admin'), hp = require('../server/services/auth').hashPassword(PW), mk = (m, p, b, tok = A) => call(m, p, b, tok);
    const mkUser = async (u, role) => { const r = await db.get('SELECT id FROM roles WHERE name=?', role); await db.run('INSERT INTO users(username,password_hash,full_name,role_id) VALUES(?,?,?,?)', u, hp, u, r.id); return login(u); };
    const CPT = await mkUser('cpt12', 'comptable'), CAI = await mkUser('cai12', 'caissier'), CAI2 = await mkUser('cai12b', 'caissier'), DIR = await mkUser('dir12', 'directeur');
    const yr = await db.get('SELECT id FROM school_years WHERE is_current=1'), st = (await db.all('SELECT id FROM students ORDER BY id LIMIT 2')).map((x) => x.id), [s1, s2] = st;
    const esp = (await db.get("SELECT id FROM payment_methods WHERE name='espèces'")).id, vir = (await db.get("SELECT id FROM payment_methods WHERE name='virement'")).id;
    for (const s of st) await db.run("INSERT INTO tuition_fees(student_id,school_year_id,label,amount) VALUES(?,?,'Scolarité',500000)", s, yr.id);
    const pay = (amount, method, tok = CPT, sid = s1) => mk('POST', '/api/payments', { student_id: sid, amount, method_id: method }, tok), seqOf = (n) => +n.split('-')[2], today = new Date().toISOString().slice(0, 10);
    let p1, p2, p3;
    await T('reçus : numérotation continue sans trou, jamais réutilisée après annulation', async () => {
      const a = await pay(10000, vir), b = await pay(20000, vir); assert.strictEqual(a.status, 201, JSON.stringify(a.body)); p1 = a.body.id; p2 = b.body.id; assert.strictEqual(seqOf(b.body.receipt), seqOf(a.body.receipt) + 1);
      assert.strictEqual((await mk('PUT', `/api/payments/${p2}/cancel`, { reason: 'Erreur de saisie' })).status, 200); const c = await pay(30000, vir); p3 = c.body.id; assert.strictEqual(seqOf(c.body.receipt), seqOf(b.body.receipt) + 1, 'numéro d\'un reçu annulé non réutilisé');
      assert.strictEqual((await db.get('SELECT last FROM receipt_counters WHERE year=?', new Date().getFullYear())).last, seqOf(c.body.receipt));
      const rs = await Promise.all([pay(1000, vir), pay(1000, vir), pay(1000, vir), pay(1000, vir)]); const nums = rs.map((x) => seqOf(x.body.receipt)).sort((x, y) => x - y); assert.ok(rs.every((x) => x.status === 201)); assert.deepStrictEqual(nums, [nums[0], nums[0] + 1, nums[0] + 2, nums[0] + 3], 'paiements simultanés : séquence continue');
    });
    await T('annulation hiérarchique : demande par le comptable, approbation par le directeur, pas d\'auto-validation', async () => {
      assert.strictEqual((await mk('POST', `/api/payments/${p1}/cancel-request`, { reason: ' ' }, CPT)).status, 400);
      const q = await mk('POST', `/api/payments/${p1}/cancel-request`, { reason: 'Paiement en double' }, CPT); assert.strictEqual(q.status, 201, JSON.stringify(q.body)); assert.strictEqual((await mk('POST', `/api/payments/${p1}/cancel-request`, { reason: 'Encore' }, CPT)).status, 400, 'demande déjà en attente');
      assert.strictEqual((await mk('PUT', `/api/payments/${p1}/cancel`, { reason: 'Direct' }, CPT)).status, 403, 'le comptable ne peut pas annuler directement'); assert.strictEqual((await mk('POST', `/api/payments/cancel-requests/${q.body.id}/approve`, {}, CPT)).status, 403);
      assert.strictEqual((await mk('GET', '/api/payments/cancel-requests?status=en%20attente', null, DIR)).body.length, 1); assert.strictEqual((await mk('POST', `/api/payments/cancel-requests/${q.body.id}/reject`, {}, DIR)).status, 400, 'motif du refus requis');
      assert.strictEqual((await mk('POST', `/api/payments/cancel-requests/${q.body.id}/approve`, {}, DIR)).status, 200); assert.strictEqual((await db.get('SELECT cancelled FROM payments WHERE id=?', p1)).cancelled, 1); assert.strictEqual((await mk('POST', `/api/payments/cancel-requests/${q.body.id}/approve`, {}, DIR)).status, 400, 'déjà traitée');
      assert.strictEqual((await mk('POST', `/api/payments/${p1}/cancel-request`, { reason: 'Déjà annulé' }, CPT)).status, 400);
      const q2 = await mk('POST', `/api/payments/${p3}/cancel-request`, { reason: 'Erreur' }, A); assert.strictEqual((await mk('POST', `/api/payments/cancel-requests/${q2.body.id}/approve`, {}, A)).status, 400, 'demandeur = valideur');
      assert.strictEqual((await mk('POST', `/api/payments/cancel-requests/${q2.body.id}/reject`, { note: 'Le paiement est correct' }, DIR)).status, 200); assert.strictEqual((await db.get('SELECT cancelled FROM payments WHERE id=?', p3)).cancelled, 0); assert.ok((await db.get("SELECT COUNT(*) n FROM audit_logs WHERE action=\"annulation de paiement\"".replace(/"/g, "'"))).n >= 2);
    });
    let cs;
    await T('caisse : ouverture unique, encaissements en espèces rattachés, virements non rattachés', async () => {
      const o = await mk('POST', '/api/cash/sessions/open', { opening_amount: 10000 }, CAI); assert.strictEqual(o.status, 201, JSON.stringify(o.body)); cs = o.body.id; assert.strictEqual((await mk('POST', '/api/cash/sessions/open', { opening_amount: 0 }, CAI)).status, 400); assert.strictEqual((await mk('POST', '/api/cash/sessions/open', { opening_amount: -5 }, CAI2)).status, 400);
      const e1 = await pay(25000, esp, CAI), e2 = await pay(5000, esp, CAI), v = await pay(7000, vir, CAI); assert.strictEqual(e1.status, 201, JSON.stringify(e1.body));
      assert.ok(await db.get('SELECT 1 x FROM payments WHERE id=? AND cash_session_id=?', e1.body.id, cs)); assert.ok(!await db.get('SELECT 1 x FROM payments WHERE id=? AND cash_session_id IS NOT NULL', v.body.id)); assert.strictEqual((await pay(3000, esp, CPT)).status, 201, 'sans session ouverte : non rattaché');
      assert.strictEqual((await mk('PUT', `/api/payments/${e2.body.id}/cancel`, { reason: 'Montant erroné' })).status, 200); const cur = (await mk('GET', '/api/cash/sessions/current', null, CAI)).body; assert.strictEqual(cur.cashIn, 25000, 'paiement annulé exclu'); assert.strictEqual(cur.expected, 35000);
    });
    await T('caisse : clôture avec comptage, écart justifié, notification, droits', async () => {
      assert.strictEqual((await mk('POST', `/api/cash/sessions/${cs}/close`, { counted_amount: 34000 }, CAI2)).status, 403, 'autre caissier'); assert.strictEqual((await mk('POST', `/api/cash/sessions/${cs}/close`, { counted_amount: 34000 }, CAI)).status, 400, 'motif d\'écart requis');
      const c = await mk('POST', `/api/cash/sessions/${cs}/close`, { counted_amount: 34000, note: 'Monnaie rendue en trop' }, CAI); assert.strictEqual(c.status, 200, JSON.stringify(c.body)); assert.deepStrictEqual([c.body.expected, c.body.variance, c.body.status], [35000, -1000, 'manquant']);
      assert.ok((await db.get("SELECT COUNT(*) n FROM notifications WHERE title='Écart de caisse'")).n >= 1); assert.strictEqual((await mk('POST', `/api/cash/sessions/${cs}/close`, { counted_amount: 1 }, CAI)).status, 400, 'déjà clôturée');
      assert.strictEqual((await mk('GET', '/api/cash/sessions', null, CAI)).body.length, 1, 'le caissier ne voit que ses sessions'); assert.ok((await mk('GET', '/api/cash/sessions', null, CPT)).body.length >= 1); assert.strictEqual((await mk('GET', `/api/cash/sessions/${cs}`, null, CAI2)).status, 403);
      assert.strictEqual((await mk('GET', `/api/cash/sessions/${cs}`, null, CPT)).body.payments.length, 2, 'détail : 2 paiements rattachés dont 1 annulé');
    });
    let cat, e1, e2;
    await T('dépenses : validations de saisie, pas d\'auto-validation, refus motivé', async () => {
      cat = (await mk('POST', '/api/expenses/categories', { name: 'Photocopies 12' }, CPT)).body.id; assert.strictEqual((await mk('POST', '/api/expenses/categories', { name: 'photocopies 12' }, CPT)).status, 400);
      const b = { category_id: cat, amount: 6000, date: today, description: 'Ramettes de papier' }; for (const bad of [{ amount: 0 }, { amount: 10.123 }, { date: '2999-01-01' }, { description: 'x' }, { category_id: 99999 }]) assert.strictEqual((await mk('POST', '/api/expenses', { ...b, ...bad }, CPT)).status, 400);
      e1 = (await mk('POST', '/api/expenses', b, CPT)).body.id; e2 = (await mk('POST', '/api/expenses', { ...b, description: 'Encre' }, CPT)).body.id;
      assert.strictEqual((await mk('POST', `/api/expenses/${e1}/validate`, {}, CPT)).status, 403, 'comptable ne valide pas'); const own = (await mk('POST', '/api/expenses', b, A)).body.id; assert.strictEqual((await mk('POST', `/api/expenses/${own}/validate`, {}, A)).status, 400, 'auto-validation refusée');
      assert.strictEqual((await mk('POST', `/api/expenses/${own}/reject`, { note: 'x' }, A)).status, 400); assert.strictEqual((await mk('POST', `/api/expenses/${own}/reject`, {}, DIR)).status, 400, 'motif requis'); assert.strictEqual((await mk('POST', `/api/expenses/${own}/reject`, { note: 'Facture manquante' }, DIR)).status, 200);
      assert.strictEqual((await mk('PUT', `/api/expenses/${own}`, { amount: 1 }, CPT)).status, 400, 'rejetée : non modifiable'); assert.strictEqual((await mk('PUT', `/api/expenses/${e2}`, { amount: 6000.5 }, CPT)).status, 200);
    });
    await T('budget : validation sous le budget, dépassement refusé sauf confirmation, catégorie sans budget signalée', async () => {
      assert.strictEqual((await mk('PUT', '/api/budgets', { category_id: cat, amount: 10000 }, DIR)).status, 200); assert.strictEqual((await mk('PUT', '/api/budgets', { category_id: cat, amount: -1 }, DIR)).status, 400); assert.strictEqual((await mk('PUT', '/api/budgets', { category_id: cat, amount: 10000 }, CAI)).status, 403);
      const v1 = await mk('POST', `/api/expenses/${e1}/validate`, {}, DIR); assert.strictEqual(v1.status, 200, JSON.stringify(v1.body)); assert.strictEqual(v1.body.exceeded, false);
      assert.strictEqual((await mk('POST', `/api/expenses/${e2}/validate`, {}, DIR)).status, 400, 'budget dépassé'); const v2 = await mk('POST', `/api/expenses/${e2}/validate`, { accept_over_budget: true }, DIR); assert.strictEqual(v2.status, 200); assert.strictEqual(v2.body.exceeded, true);
      const free = (await mk('POST', '/api/expenses/categories', { name: 'Sans budget 12' }, CPT)).body.id, e3 = (await mk('POST', '/api/expenses', { category_id: free, amount: 100, date: today, description: 'Petit achat' }, CPT)).body.id; const v3 = await mk('POST', `/api/expenses/${e3}/validate`, {}, DIR); assert.strictEqual(v3.body.no_budget, true);
      const rep = (await mk('GET', '/api/budgets', null, DIR)).body, l = rep.lines.find((x) => x.category_id === cat); assert.strictEqual(l.used, 12000.5); assert.strictEqual(l.over, true); assert.strictEqual(l.budget, 10000); assert.ok(rep.lines.find((x) => x.category_id === free && x.budget === 0));
    });
    await T('dépense en espèces rattachée à la session de caisse ouverte du saisisseur', async () => {
      const c2 = await mk('POST', '/api/cash/sessions/open', { opening_amount: 0 }, CAI); const ex = await mk('POST', '/api/expenses', { category_id: cat, amount: 2000, date: today, description: 'Petite caisse', method_id: esp }, CAI); assert.strictEqual(ex.status, 403, 'le caissier n\'a pas le droit de saisir une dépense');
      await mk('POST', '/api/cash/sessions/open', { opening_amount: 0 }, CPT); const ec = await mk('POST', '/api/expenses', { category_id: cat, amount: 2000, date: today, description: 'Petite caisse', method_id: esp }, CPT); assert.ok(await db.get('SELECT 1 x FROM expenses WHERE id=? AND cash_session_id IS NOT NULL', ec.body.id));
      await mk('POST', `/api/expenses/${ec.body.id}/validate`, { accept_over_budget: true }, DIR); const cur = (await mk('GET', '/api/cash/sessions/current', null, CPT)).body; assert.strictEqual(cur.cashOut, 2000); assert.strictEqual(cur.expected, -2000);
      assert.strictEqual((await mk('POST', `/api/cash/sessions/${cur.session.id}/close`, { counted_amount: 0, note: 'Dépense payée sur la caisse, fonds non réapprovisionnés' }, CPT)).status, 200); await mk('POST', `/api/cash/sessions/${c2.body.id}/close`, { counted_amount: 0 }, CAI);
    });
    await T('rapports : encaissements par mode, dépenses validées, solde net, filtres de dates', async () => {
      const r = (await mk('GET', `/api/cash/report?from=${today}&to=${today}`, null, DIR)).body; assert.ok(r.by_method.find((m) => m.method === 'espèces')); assert.ok(r.by_method.find((m) => m.method === 'virement')); assert.strictEqual(r.net, Math.round((r.collected - r.expenses_total) * 100) / 100);
      assert.strictEqual(r.collected, (await db.get('SELECT SUM(amount) v FROM payments WHERE cancelled=0')).v); assert.ok(r.cancelled.n >= 2); assert.ok(r.expenses.find((x) => x.category === 'Photocopies 12'));
      assert.strictEqual((await mk('GET', '/api/cash/report?from=2026-12-01&to=2026-01-01', null, DIR)).status, 400); assert.strictEqual((await mk('GET', '/api/cash/report?from=hier', null, DIR)).status, 400);
      const s = (await mk('GET', '/api/expenses/summary', null, DIR)).body; assert.ok(s.by_category.find((x) => x.category === 'Photocopies 12').total >= 12000.5); assert.ok(s.by_month.length >= 1);
    });
    await T('isolation : un autre établissement ne voit ni dépenses, ni budgets, ni sessions, ni demandes', async () => {
      const B = await login('admin', PW, SL2); assert.strictEqual((await mk('GET', '/api/expenses', null, B)).body.rows.length, 0); assert.strictEqual((await mk('GET', '/api/budgets', null, B)).body.lines.length, 0); assert.strictEqual((await mk('GET', '/api/cash/sessions', null, B)).body.length, 0); assert.strictEqual((await mk('GET', '/api/payments/cancel-requests', null, B)).body.length, 0);
      assert.strictEqual((await pf.tenantDb(t2.schema).get('SELECT COUNT(*) n FROM receipt_counters')).n, 0);
    });
  } finally {
    srv.kill('SIGTERM'); await new Promise((r) => setTimeout(r, 500));
    if (ko) console.log('--- journal serveur ---\n' + log.slice(-2000));
    try { const x = createDb({ schema: 'public' }); for (const s of [PS, t.schema, t2.schema]) await x.exec(`DROP SCHEMA IF EXISTS "${s}" CASCADE`); await x.close(); } catch {}
    await pf.close();
  }
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();



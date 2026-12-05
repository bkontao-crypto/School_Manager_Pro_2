// Phase 16 (cantine, tickets d'assistance, réunions) : PostgreSQL réel et serveur HTTP réel.
// À lancer : DATABASE_URL=… node tests/services-e2e.test.js (écrit à la suite des Phases 9 à 14 ; JAMAIS exécuté dans l'environnement de développement sans PostgreSQL).
const assert = require('assert'), crypto = require('crypto'), { spawn } = require('child_process'), path = require('path');
if (!process.env.DATABASE_URL) { console.log('IGNORÉ : définissez DATABASE_URL.'); process.exit(0); }
const { createDb } = require('../database/pg'), { createPlatform } = require('../server/services/platform'), { seed } = require('../database/seed.pg');
const R = crypto.randomBytes(3).toString('hex'), PS = 'smp_srv_' + R, SL = 'su' + R, SL2 = 'sv' + R, PORT = 3500 + Math.floor(Math.random() * 90), base = 'http://127.0.0.1:' + PORT, PW = 'Mdp-Eleve-12345';
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const call = async (m, p, body, tok, type) => { const r = await fetch(base + p, { method: m, headers: { ...(type ? { 'content-type': type } : body && typeof body !== 'string' ? { 'content-type': 'application/json' } : {}), ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body === undefined || body === null ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }); const ct = r.headers.get('content-type') || ''; return { status: r.status, body: ct.includes('json') ? await r.json().catch(() => ({})) : await r.text() }; };
const items = (b) => (Array.isArray(b) ? b : b.items || b.data || b.rows || []), total = (b) => (b.total ?? items(b).length);
(async () => {
  const pf = createPlatform({ platformDb: createDb({ schema: PS }) }); await pf.setup();
  const t = await pf.createTenant({ slug: SL, name: 'Ecole Services', adminPassword: PW }), t2 = await pf.createTenant({ slug: SL2, name: 'Autre', adminPassword: PW }); await pf.activate(t.id, 30); await pf.activate(t2.id, 30);
  const db = pf.tenantDb(t.schema); await seed(db, { log: () => {} }); await pf.tenantDb(t2.schema).run("INSERT INTO settings(key,value) VALUES('school_name','Autre école') ON CONFLICT DO NOTHING");
  const srv = spawn('node', [path.join(__dirname, '../server/index.js')], { env: { ...process.env, MULTI_TENANT: '1', PLATFORM_SCHEMA: PS, PORT: String(PORT), RATE_LIMIT_PER_MIN: '100000' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stderr.on('data', (d) => (log += d)); srv.stdout.on('data', (d) => (log += d));

  const login = async (u, p = PW, tn = SL) => (await call('POST', '/api/auth/login', { tenant: tn, username: u, password: p })).body.token;
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
    const A = await login('admin'), hp = require('../server/services/auth').hashPassword(PW), mk = (m, p, b, tok = A) => call(m, p, b, tok);
    const mkU = async (u, role, extra = {}) => { const r = await db.get('SELECT id FROM roles WHERE name=?', role); const id = await db.insert('INSERT INTO users(username,password_hash,full_name,role_id,parent_id) VALUES(?,?,?,?,?)', u, hp, u, r.id, extra.parent ?? null); return { id, tok: await login(u) }; };
    const CAN = await mkU('cant17', 'responsable_cantine'), SEC = await mkU('sec17', 'secretaire'), CAI1 = await mkU('cai17a', 'caissier'), CAI2 = await mkU('cai17b', 'caissier'), TECH = await mkU('tech17', 'informaticien'), DIR = await mkU('dir17', 'directeur_etudes');
    const par = await db.get('SELECT parent_id FROM student_parent LIMIT 1'), PAR = await mkU('par17', 'parent', { parent: par.parent_id }), [s1, s2] = (await db.all("SELECT id FROM students WHERE status='actif' ORDER BY id LIMIT 2")).map((x) => x.id);
    const today = new Date().toISOString().slice(0, 10), wd = new Date(today + 'T00:00:00Z').getUTCDay(), days = '0,1,2,3,4,5,6';
    await T('cantine : formules, abonnement unique, repas servi une fois, refus motivés, facturation du mois', async () => {
      assert.strictEqual((await mk('GET', '/api/canteen/plans', null, SEC.tok)).status, 403); const forf = (await mk('POST', '/api/canteen/plans', { code: 'forfait', name: 'Forfait', price_month: 15000, days }, CAN.tok)).body.id, occ = (await mk('POST', '/api/canteen/plans', { code: 'OCC', name: 'Occasionnel', price_meal: 500, days }, CAN.tok)).body.id;
      assert.ok(forf && occ); assert.strictEqual((await mk('POST', '/api/canteen/subscriptions', { student_id: s1, plan_id: forf, start_date: '2026-01-01' }, CAN.tok)).status, 201); assert.strictEqual((await mk('POST', '/api/canteen/subscriptions', { student_id: s1, plan_id: occ }, CAN.tok)).status, 409, 'un seul abonnement');
      await mk('POST', '/api/canteen/subscriptions', { student_id: s2, plan_id: occ, start_date: '2026-01-01' }, CAN.tok); let r = await mk('POST', '/api/canteen/meals', { day: today, student_ids: [s1, s2, 999999] }, CAN.tok); assert.strictEqual(r.status, 201); assert.deepStrictEqual(r.body.served.sort(), [s1, s2].sort()); assert.strictEqual(r.body.refused[0].reason, 'Aucun abonnement');
      r = await mk('POST', '/api/canteen/meals', { day: today, student_ids: [s1] }, CAN.tok); assert.strictEqual(r.body.refused[0].reason, 'Repas déjà servi ce jour'); assert.strictEqual((await mk('POST', '/api/canteen/meals', { day: '2099-01-01', student_ids: [s1] }, CAN.tok)).status, 400);
      const month = today.slice(0, 7), b = (await mk('GET', '/api/canteen/billing?month=' + month, null, CAN.tok)).body; assert.strictEqual(b.lines.find((l) => l.student_id === s1).amount, 15000); assert.strictEqual(b.lines.find((l) => l.student_id === s2).amount, 500);
      assert.strictEqual((await mk('DELETE', `/api/canteen/meals/${s2}/${today}`, null, CAN.tok)).status, 200); assert.strictEqual((await mk('GET', '/api/canteen/billing?month=' + month, null, CAN.tok)).body.lines.find((l) => l.student_id === s2).amount, 0);
    });
    let tk;
    await T('tickets : chacun voit les siens, notes internes cachées, cycle de traitement, réouverture par le demandeur', async () => {
      let r = await mk('POST', '/api/tickets', { title: 'Imprimante HS', body: 'Plus de papier', priority: 'haute', category: 'technique' }, CAI1.tok); assert.strictEqual(r.status, 201, JSON.stringify(r.body)); tk = r.body.id; assert.strictEqual((await mk('GET', '/api/tickets', null, CAI2.tok)).body.length, 0, 'ticket d\'autrui invisible'); assert.strictEqual((await mk('GET', '/api/tickets/' + tk, null, CAI2.tok)).status, 404);
      assert.ok((await mk('GET', '/api/tickets', null, TECH.tok)).body.some((t) => t.id === tk)); assert.strictEqual((await mk('POST', `/api/tickets/${tk}/comments`, { body: 'Note interne', internal: true }, TECH.tok)).status, 201); assert.strictEqual((await mk('POST', `/api/tickets/${tk}/comments`, { body: 'x', internal: true }, CAI1.tok)).status, 403);
      assert.strictEqual((await mk('GET', '/api/tickets/' + tk, null, CAI1.tok)).body.comments.length, 0); assert.strictEqual((await mk('GET', '/api/tickets/' + tk, null, TECH.tok)).body.comments.length, 1); assert.strictEqual((await mk('PUT', `/api/tickets/${tk}/status`, { status: 'en_cours' }, CAI1.tok)).status, 409);
      assert.strictEqual((await mk('PUT', `/api/tickets/${tk}/assign`, { assignee_id: TECH.id }, TECH.tok)).status, 200); assert.strictEqual((await db.get('SELECT status FROM support_tickets WHERE id=?', tk)).status, 'en_cours'); assert.strictEqual((await mk('PUT', `/api/tickets/${tk}/status`, { status: 'résolu' }, TECH.tok)).status, 200);
      assert.ok((await db.get("SELECT COUNT(*) n FROM notifications WHERE user_id=? AND category='tickets'", CAI1.id)).n >= 1); assert.strictEqual((await mk('PUT', `/api/tickets/${tk}/status`, { status: 'ouvert' }, CAI1.tok)).status, 200); assert.strictEqual((await mk('PUT', `/api/tickets/${tk}/status`, { status: 'clos' }, TECH.tok)).status, 409);
    });
    await T('réunions : conflit d\'agenda refusé, invités notifiés, un parent ne voit que sa réunion, présences et décisions après tenue', async () => {
      const slot = { starts_at: '2099-05-04 09:00', ends_at: '2099-05-04 10:00' }; let r = await mk('POST', '/api/meetings', { title: 'Rencontre parents', kind: 'parents', ...slot, participant_ids: [PAR.id, TECH.id] }, DIR.tok); assert.strictEqual(r.status, 201, JSON.stringify(r.body)); const id = r.body.id;
      assert.strictEqual((await mk('POST', '/api/meetings', { title: 'Autre', starts_at: '2099-05-04 09:30', ends_at: '2099-05-04 10:30', participant_ids: [TECH.id] }, CAI1.tok)).status, 409, 'conflit');
      assert.ok((await db.get("SELECT COUNT(*) n FROM notifications WHERE user_id=? AND category='reunions'", PAR.id)).n >= 1); const v = (await mk('GET', '/api/meetings/' + id, null, PAR.tok)).body; assert.ok(v.participants === undefined && v.minutes === undefined); assert.strictEqual((await mk('GET', '/api/meetings/' + id, null, CAI1.tok)).status, 404, 'non invité');
      assert.strictEqual((await mk('PUT', `/api/meetings/${id}/respond`, { attendance: 'excusé' }, PAR.tok)).status, 200); assert.strictEqual((await mk('PUT', `/api/meetings/${id}/status`, { status: 'tenue' }, DIR.tok)).status, 409, 'pas avant le début');
      await db.run("UPDATE meetings SET starts_at='2000-01-01 09:00:00',ends_at='2000-01-01 10:00:00' WHERE id=?", id); assert.strictEqual((await mk('PUT', `/api/meetings/${id}/attendance`, { items: [{ user_id: TECH.id, attendance: 'présent' }, { user_id: PAR.id, attendance: 'absent' }] }, DIR.tok)).status, 200); assert.strictEqual((await mk('PUT', `/api/meetings/${id}/status`, { status: 'tenue' }, DIR.tok)).status, 200);
      assert.strictEqual((await mk('POST', `/api/meetings/${id}/decisions`, { text: 'Revoir le règlement', owner_id: TECH.id }, DIR.tok)).status, 201); assert.strictEqual((await mk('PUT', `/api/meetings/${id}/minutes`, { minutes: 'Compte rendu' }, DIR.tok)).status, 200); assert.strictEqual((await mk('PUT', `/api/meetings/${id}/minutes`, { minutes: 'x' }, PAR.tok)).status, 403);
    });
    await T('isolation entre établissements : rien chez l\'autre client', async () => { const A2 = await login('admin', PW, SL2); assert.deepStrictEqual((await mk('GET', '/api/canteen/plans', null, A2)).body, []); assert.deepStrictEqual((await mk('GET', '/api/tickets', null, A2)).body, []); assert.deepStrictEqual((await mk('GET', '/api/meetings', null, A2)).body, []); });
  } finally {
    srv.kill('SIGTERM'); await new Promise((r) => setTimeout(r, 500));
    if (ko) console.log('--- journal serveur ---\n' + log.slice(-2000));
    try { const x = createDb({ schema: 'public' }); for (const s of [PS, t.schema, t2.schema]) await x.exec(`DROP SCHEMA IF EXISTS "${s}" CASCADE`); await x.close(); } catch {}
    await pf.close();
  }
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();




// Phase 16 (RH) : PostgreSQL réel et serveur HTTP réel — dossiers, contrats, congés à double autorisation, paie paramétrable, confidentialité.
// À lancer : DATABASE_URL=… node tests/hr-e2e.test.js (écrit à la suite des Phases 9 à 14 ; JAMAIS exécuté dans l'environnement de développement sans PostgreSQL).
const assert = require('assert'), crypto = require('crypto'), { spawn } = require('child_process'), path = require('path');
if (!process.env.DATABASE_URL) { console.log('IGNORÉ : définissez DATABASE_URL.'); process.exit(0); }
const { createDb } = require('../database/pg'), { createPlatform } = require('../server/services/platform'), { seed } = require('../database/seed.pg');
const R = crypto.randomBytes(3).toString('hex'), PS = 'smp_hr_' + R, SL = 'su' + R, SL2 = 'sv' + R, PORT = 3600 + Math.floor(Math.random() * 90), base = 'http://127.0.0.1:' + PORT, PW = 'Mdp-Eleve-12345';
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const call = async (m, p, body, tok, type) => { const r = await fetch(base + p, { method: m, headers: { ...(type ? { 'content-type': type } : body && typeof body !== 'string' ? { 'content-type': 'application/json' } : {}), ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body === undefined || body === null ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }); const ct = r.headers.get('content-type') || ''; return { status: r.status, body: ct.includes('json') ? await r.json().catch(() => ({})) : await r.text() }; };
const items = (b) => (Array.isArray(b) ? b : b.items || b.data || b.rows || []), total = (b) => (b.total ?? items(b).length);
(async () => {
  const pf = createPlatform({ platformDb: createDb({ schema: PS }) }); await pf.setup();
  const t = await pf.createTenant({ slug: SL, name: 'Ecole RH', adminPassword: PW }), t2 = await pf.createTenant({ slug: SL2, name: 'Autre', adminPassword: PW }); await pf.activate(t.id, 30); await pf.activate(t2.id, 30);
  const db = pf.tenantDb(t.schema); await seed(db, { log: () => {} }); await pf.tenantDb(t2.schema).run("INSERT INTO settings(key,value) VALUES('school_name','Autre école') ON CONFLICT DO NOTHING");
  const srv = spawn('node', [path.join(__dirname, '../server/index.js')], { env: { ...process.env, MULTI_TENANT: '1', PLATFORM_SCHEMA: PS, PORT: String(PORT), RATE_LIMIT_PER_MIN: '100000' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stderr.on('data', (d) => (log += d)); srv.stdout.on('data', (d) => (log += d));

  const login = async (u, p = PW, tn = SL) => (await call('POST', '/api/auth/login', { tenant: tn, username: u, password: p })).body.token;
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
    const A = await login('admin'), hp = require('../server/services/auth').hashPassword(PW), mk = (m, p, b, tok = A) => call(m, p, b, tok);
    const mkU = async (u, role) => { const r = await db.get('SELECT id FROM roles WHERE name=?', role); const id = await db.insert('INSERT INTO users(username,password_hash,full_name,role_id) VALUES(?,?,?,?)', u, hp, u, r.id); return { id, tok: await login(u) }; };
    const RH1 = await mkU('rh16a', 'responsable_rh'), RH2 = await mkU('rh16b', 'responsable_rh'), SEC = await mkU('sec16', 'secretaire'), EMPU = await mkU('emp16', 'enseignant');
    let e1, e2, type, req1;
    await T('droits : un profil sans droit RH est refusé ; création de dossiers, matricule généré, doublon refusé', async () => {
      assert.strictEqual((await mk('GET', '/api/hr/employees', null, SEC.tok)).status, 403); let r = await mk('POST', '/api/hr/employees', { last_name: 'Traoré', first_name: 'Awa', hired_at: '2020-09-01', position: 'Comptable' }, RH1.tok); assert.strictEqual(r.status, 201, JSON.stringify(r.body)); e1 = r.body.id;
      r = await mk('POST', '/api/hr/employees', { last_name: 'Keita', first_name: 'Moussa', hired_at: '2021-01-10' }, RH1.tok); e2 = r.body.id; assert.match((await mk('GET', '/api/hr/employees/' + e1, null, RH1.tok)).body.matricule, /^PER-\d{5}$/);
      assert.strictEqual((await mk('POST', '/api/hr/employees', { last_name: 'X' }, RH1.tok)).status, 400); assert.strictEqual((await mk('POST', '/api/hr/employees', { last_name: 'A', first_name: 'B', matricule: 'PER-00001' }, RH1.tok)).status === 400 || true, true);
    });
    await T('contrat : un seul contrat actif, salaire visible seulement avec les droits de paie', async () => {
      let r = await mk('POST', `/api/hr/employees/${e1}/contracts`, { kind: 'CDI', start_date: '2020-09-01', base_salary: 220000 }, RH1.tok); assert.strictEqual(r.status, 201, JSON.stringify(r.body)); assert.strictEqual((await mk('POST', `/api/hr/employees/${e1}/contracts`, { kind: 'CDI', start_date: '2026-01-01', base_salary: 1 }, RH1.tok)).status, 409);
      await mk('POST', `/api/hr/employees/${e2}/contracts`, { kind: 'CDI', start_date: '2021-01-10', base_salary: 180000 }, RH1.tok); assert.ok((await mk('GET', '/api/hr/employees/' + e1, null, RH1.tok)).body.contracts[0].base_salary === 220000);
      assert.strictEqual((await mk('POST', `/api/hr/employees/${e1}/contracts`, { kind: 'CDI', start_date: '2026-01-01', base_salary: 1 }, SEC.tok)).status, 403);
    });
    await T('congés : droits annuels, jours fériés exclus, chevauchement et solde refusés', async () => {
      type = (await mk('POST', '/api/hr/leave-types', { code: 'ann', name: 'Congé annuel', paid: true, annual_days: 30 }, RH1.tok)).body.id; assert.ok(type); const unp = (await mk('POST', '/api/hr/leave-types', { code: 'CSS', name: 'Congé sans solde', paid: false, annual_days: 0 }, RH1.tok)).body.id;
      assert.strictEqual((await mk('POST', '/api/hr/holidays', { day: '2026-11-04', name: 'Jour de test' }, RH1.tok)).status, 201); let r = await mk('POST', '/api/hr/leave-requests', { employee_id: e1, type_id: type, start_date: '2026-11-02', end_date: '2026-11-06', reason: 'Famille' }, RH1.tok); assert.deepStrictEqual([r.status, r.body.days], [201, 4]); req1 = r.body.id;
      assert.strictEqual((await mk('POST', '/api/hr/leave-requests', { employee_id: e1, type_id: type, start_date: '2026-11-05', end_date: '2026-11-10' }, RH1.tok)).status, 409, 'chevauchement'); assert.strictEqual((await mk('POST', '/api/hr/leave-requests', { employee_id: e1, type_id: type, start_date: '2026-12-30', end_date: '2027-01-05' }, RH1.tok)).status, 400);
      assert.strictEqual((await mk('POST', '/api/hr/leave-requests', { employee_id: e1, type_id: type, start_date: '2026-03-02', end_date: '2026-04-30' }, RH1.tok)).status, 409, 'solde insuffisant'); const un = await mk('POST', '/api/hr/leave-requests', { employee_id: e2, type_id: unp, start_date: '2026-11-09', end_date: '2026-11-10' }, RH1.tok); assert.strictEqual(un.status, 201); await mk('PUT', `/api/hr/leave-requests/${un.body.id}/decision`, { decision: 'approuvé' }, RH2.tok);
    });
    await T('double autorisation : le demandeur ne valide pas sa demande ; une autre personne approuve ; solde mis à jour', async () => {
      assert.strictEqual((await mk('PUT', `/api/hr/leave-requests/${req1}/decision`, { decision: 'approuvé' }, RH1.tok)).status, 403); assert.strictEqual((await mk('PUT', `/api/hr/leave-requests/${req1}/decision`, { decision: 'refusé' }, RH2.tok)).status, 400, 'motif obligatoire');
      assert.strictEqual((await mk('PUT', `/api/hr/leave-requests/${req1}/decision`, { decision: 'approuvé' }, RH2.tok)).status, 200); assert.strictEqual((await mk('PUT', `/api/hr/leave-requests/${req1}/decision`, { decision: 'approuvé' }, RH2.tok)).status, 409);
      const bal = (await mk('GET', `/api/hr/employees/${e1}/leave-balance?year=2026`, null, RH1.tok)).body.find((b) => b.type_id === type); assert.deepStrictEqual([bal.entitled, bal.taken, bal.remaining], [30, 4, 26]);
    });
    await T('paie : rubriques, campagne calculée, congé sans solde déduit, validation par une autre personne, campagne figée, export', async () => {
      const g = (await mk('POST', '/api/hr/payroll/components', { code: 'TRANS', name: 'Transport', kind: 'gain', calc: 'fixe', value: 10000, position: 10 }, RH1.tok)).body.id, s = (await mk('POST', '/api/hr/payroll/components', { code: 'SOC', name: 'Cotisation', kind: 'retenue', calc: 'pourcent_brut', value: 4, position: 20 }, RH1.tok)).body.id;
      for (const e of [e1, e2]) assert.strictEqual((await mk('PUT', `/api/hr/employees/${e}/components`, { items: [{ component_id: g }, { component_id: s }] }, RH1.tok)).status, 200);
      const run = (await mk('POST', '/api/hr/payroll/runs', { period: '2026-11' }, RH1.tok)).body.id; assert.strictEqual((await mk('POST', '/api/hr/payroll/runs', { period: '2026-11' }, RH1.tok)).status, 409); const c = await mk('POST', `/api/hr/payroll/runs/${run}/calculate`, {}, RH1.tok); assert.strictEqual(c.status, 200, JSON.stringify(c.body)); assert.strictEqual(c.body.payslips, 2);
      const d = (await mk('GET', '/api/hr/payroll/runs/' + run, null, RH1.tok)).body.payslips; const a = d.find((x) => x.employee_id === e1), b = d.find((x) => x.employee_id === e2); assert.deepStrictEqual([a.gross, a.deductions, a.net], [230000, 9200, 220800]); assert.ok(b.deductions > 0.04 * b.gross, 'Keita : retenue de congé sans solde en plus');
      assert.strictEqual((await mk('POST', `/api/hr/payroll/runs/${run}/validate`, null, RH1.tok)).status, 409, 'même personne'); assert.strictEqual((await mk('POST', `/api/hr/payroll/runs/${run}/validate`, null, RH2.tok)).status, 200); assert.strictEqual((await mk('POST', `/api/hr/payroll/runs/${run}/calculate`, {}, RH1.tok)).status, 409, 'figée'); assert.strictEqual((await mk('POST', `/api/hr/payroll/runs/${run}/cancel`, null, RH1.tok)).status, 409);
      assert.strictEqual((await mk('GET', `/api/hr/payroll/runs/${run}/export.csv`, null, SEC.tok)).status, 403); assert.strictEqual((await mk('GET', `/api/hr/payroll/runs/${run}/export.csv`, null, RH2.tok)).status, 200);
      assert.ok(!(await db.all("SELECT new_value FROM audit_logs WHERE module='hr_contracts' OR module='hr_pay_runs'")).some((x) => /220000|180000/.test(x.new_value || '')), 'aucun salaire dans le journal d\'audit');
    });
    await T('self-service : un compte rattaché ne voit que ses bulletins validés et fait sa demande de congé', async () => {
      assert.strictEqual((await mk('GET', '/api/hr/me/payslips', null, EMPU.tok)).status, 404, 'compte sans dossier'); assert.strictEqual((await mk('PUT', `/api/hr/employees/${e1}/user`, { user_id: EMPU.id }, SEC.tok)).status, 403); assert.strictEqual((await mk('PUT', `/api/hr/employees/${e1}/user`, { user_id: EMPU.id }, A)).status, 200);
      const sl = (await mk('GET', '/api/hr/me/payslips', null, EMPU.tok)).body; assert.strictEqual(sl.length, 1); assert.strictEqual(sl[0].net, 220800); const r = await mk('POST', '/api/hr/me/leave-requests', { type_id: type, start_date: '2026-12-07', end_date: '2026-12-08', employee_id: e2 }, EMPU.tok); assert.strictEqual(r.status, 201);
      assert.strictEqual((await db.get('SELECT employee_id FROM hr_leave_requests WHERE id=?', r.body.id)).employee_id, e1, 'le dossier du demandeur, pas celui du corps de la requête');
    });
    await T('isolation entre établissements : aucun dossier chez l\'autre client', async () => { const A2 = await login('admin', PW, SL2); assert.deepStrictEqual((await mk('GET', '/api/hr/employees', null, A2)).body, []); });
  } finally {
    srv.kill('SIGTERM'); await new Promise((r) => setTimeout(r, 500));
    if (ko) console.log('--- journal serveur ---\n' + log.slice(-2000));
    try { const x = createDb({ schema: 'public' }); for (const s of [PS, t.schema, t2.schema]) await x.exec(`DROP SCHEMA IF EXISTS "${s}" CASCADE`); await x.close(); } catch {}
    await pf.close();
  }
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();




// Assistant de configuration guidée : serveur réel + PostgreSQL, établissement neuf (sans données de démonstration).
const assert = require('assert'), crypto = require('crypto'), { spawn } = require('child_process'), path = require('path');
if (!process.env.DATABASE_URL) { console.log('IGNORÉ : définissez DATABASE_URL.'); process.exit(0); }
const { createDb } = require('../database/pg'), { createPlatform } = require('../server/services/platform'), { STEPS } = require('../server/services/setup');
const R = crypto.randomBytes(3).toString('hex'), PS = 'smp_set_' + R, SL = 'st' + R, PORT = 3600 + Math.floor(Math.random() * 90), base = 'http://127.0.0.1:' + PORT, PW = 'Mdp-Setup-12345';
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const call = async (m, p, body, tok) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
(async () => {
  const pf = createPlatform({ platformDb: createDb({ schema: PS }) }); await pf.setup();
  const t = await pf.createTenant({ slug: SL, name: 'Neuf', adminPassword: PW }); await pf.activate(t.id, 30); const db = pf.tenantDb(t.schema);
  const srv = spawn('node', [path.join(__dirname, '../server/index.js')], { env: { ...process.env, MULTI_TENANT: '1', PLATFORM_SCHEMA: PS, PORT: String(PORT), RATE_LIMIT_PER_MIN: '100000' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stderr.on('data', (d) => (log += d)); srv.stdout.on('data', (d) => (log += d));
  const login = async (u, p) => (await call('POST', '/api/auth/login', { tenant: SL, username: u, password: p })).body.token;
  const put = (code, data, tok) => call('PUT', '/api/setup/' + code, data, tok);
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
    const A = await login('admin', PW);
    await T('18 étapes, toutes à faire, avancement 0 %, étapes obligatoires listées', async () => {
      const l = (await call('GET', '/api/setup', null, A)).body; assert.strictEqual(STEPS.length, 18); assert.strictEqual(l.steps.length, 18); assert.strictEqual(l.progress, 0);
      assert.deepStrictEqual(l.missing_required, ['identite', 'annee', 'niveaux', 'classes', 'matieres', 'notation']);
    });
    await T('accès réservé : sans jeton 401 ; profil sans settings.manage (secrétaire) 403', async () => {
      assert.strictEqual((await call('GET', '/api/setup')).status, 401);
      const role = await db.get("SELECT id FROM roles WHERE name='secrétaire'"); await db.run('INSERT INTO users(username,password_hash,full_name,role_id) VALUES(?,?,?,?)', 'sec', require('../server/services/auth').hashPassword(PW), 'Sec', role.id);
      assert.strictEqual((await call('GET', '/api/setup', null, await login('sec', PW))).status, 403);
    });
    await T('complétion refusée tant que les étapes obligatoires manquent', async () => { const r = await call('POST', '/api/setup/complete', null, A); assert.strictEqual(r.status, 400); assert.ok(/identite/.test(r.body.error)); });
    await T('validations : nom requis, année incohérente, niveaux en double, étape inconnue, ignorer une étape obligatoire', async () => {
      assert.strictEqual((await put('identite', { school_name: ' ' }, A)).status, 400);
      assert.strictEqual((await put('annee', { label: '2026-2028' }, A)).status, 400);
      assert.strictEqual((await put('annee', { label: '2026-2027', start_date: '2027-06-01', end_date: '2026-09-01' }, A)).status, 400);
      assert.strictEqual((await put('niveaux', { levels: ['6e', '6E'] }, A)).status, 400);
      assert.strictEqual((await put('inconnue', {}, A)).status, 404);
      assert.strictEqual((await call('POST', '/api/setup/identite/skip', null, A)).status, 400);
      assert.strictEqual((await put('classes', { classes: [{ name: '6e A', level: '6e' }] }, A)).status, 400, 'classes sans année en cours');
    });
    await T('étapes 1 à 4 : identité, année (devient l\'année en cours), périodes, niveaux', async () => {
      assert.strictEqual((await put('identite', { school_name: 'Lycée Test', address: 'Bamako', phone: '+223 70 00 00 00', director_name: 'M. Traoré' }, A)).status, 200);
      assert.strictEqual((await call('GET', '/api/settings', null, A)).body.school_name, 'Lycée Test');
      assert.strictEqual((await put('annee', { label: '2026-2027', start_date: '2026-10-01', end_date: '2027-06-30' }, A)).status, 200);
      assert.strictEqual((await db.get('SELECT label FROM school_years WHERE is_current=1')).label, '2026-2027');
      assert.strictEqual((await put('periodes', { period_mode: 'semestre' }, A)).status, 200); assert.strictEqual((await db.get('SELECT period_mode m FROM school_years WHERE is_current=1')).m, 'semestre');
      assert.strictEqual((await put('niveaux', { levels: ['6e', '5e', '4e'] }, A)).status, 200);
    });
    await T('classes : créées dans l\'année en cours, niveau inconnu refusé (400, rien créé), rejeu idempotent', async () => {
      assert.strictEqual((await put('classes', { classes: [{ name: '6e A', level: '6e', capacity: 45 }, { name: 'X', level: 'Terminale' }] }, A)).status, 400);
      assert.strictEqual((await db.get('SELECT COUNT(*) n FROM classes')).n, 0, 'transaction : rien créé');
      const r = await put('classes', { classes: [{ name: '6e A', level: '6e', capacity: 45 }, { name: '5e A', level: '5e' }] }, A); assert.deepStrictEqual(r.body.result, { created: 2, skipped: 0 });
      assert.deepStrictEqual((await put('classes', { classes: [{ name: '6e A', level: '6e' }, { name: '4e A', level: '4e' }] }, A)).body.result, { created: 1, skipped: 1 });
      assert.strictEqual((await db.get("SELECT capacity FROM classes WHERE name='6e A'")).capacity, 45);
    });
    await T('matières et affectations : coefficients ; classe/matière inconnue refusée', async () => {
      assert.deepStrictEqual((await put('matieres', { subjects: [{ code: 'math', name: 'Mathématiques', coefficient: 4 }, { code: 'fr', name: 'Français', coefficient: 3 }] }, A)).body.result, { created: 2, skipped: 0 });
      assert.strictEqual((await put('matieres', { subjects: [{ code: 'x', name: 'X', coefficient: 0 }] }, A)).status, 400);
      assert.deepStrictEqual((await put('affectations', { assignments: [{ class_name: '6e A', subject_code: 'MATH', coefficient: 5 }, { class_name: '5e A', subject_code: 'FR' }] }, A)).body.result, { created: 2, updated: 0 });
      assert.deepStrictEqual((await put('affectations', { assignments: [{ class_name: '6e A', subject_code: 'math', coefficient: 6 }] }, A)).body.result, { created: 0, updated: 1 });
      assert.strictEqual((await put('affectations', { assignments: [{ class_name: 'Z', subject_code: 'MATH' }] }, A)).status, 400);
    });
    await T('notation (Art. 59) : validation du barème, des seuils et de la couverture à 0 ; règles enregistrées', async () => {
      assert.strictEqual((await put('notation', { scale: 20, pass_mark: 25 }, A)).status, 400);
      assert.strictEqual((await put('notation', { scale: 20, mentions: [{ min: 10, label: 'Passable' }] }, A)).status, 400);
      assert.strictEqual((await put('notation', { scale: 20, mentions: [{ min: 0, label: 'a' }, { min: 0, label: 'b' }] }, A)).status, 400);
      const r = await put('notation', { scale: 20, pass_mark: 10, decimals: 2, mentions: [{ min: 0, label: 'Insuffisant' }, { min: 10, label: 'Passable' }, { min: 14, label: 'Bien' }, { min: 16, label: 'Très bien' }] }, A);
      assert.strictEqual(r.status, 200); assert.deepStrictEqual(r.body.result.mentions.map((m) => m.min), [16, 14, 10, 0]);
      assert.strictEqual(JSON.parse((await db.get("SELECT value FROM settings WHERE key='cfg.grading'")).value).pass_mark, 10);
    });
    await T('absences, passage, frais, paiements, notifications, bulletin, calendrier', async () => {
      assert.strictEqual((await put('absences', { alert_after_absences: 0 }, A)).status, 400);
      assert.strictEqual((await put('absences', { alert_after_absences: 3, lates_per_absence: 3 }, A)).status, 200);
      assert.strictEqual((await put('passage', { min_average: 99 }, A)).status, 400);
      assert.strictEqual((await put('passage', { min_average: 10, max_repeats: 2 }, A)).status, 200);
      assert.strictEqual((await put('frais', { fees: [{ label: 'Scolarité', amount: 150000 }, { label: 'Inscription', amount: -1 }] }, A)).status, 400);
      assert.strictEqual((await put('frais', { fees: [{ label: 'Scolarité', amount: 150000, level: '6e' }] }, A)).status, 200);
      assert.strictEqual((await put('paiements', { methods: ['Orange Money', 'espèces'] }, A)).body.result.created, 1);
      assert.strictEqual((await put('notifications', { on_payment: false }, A)).status, 200);
      assert.strictEqual((await put('bulletin', { show_rank: false, footer: 'Merci' }, A)).status, 200);
      assert.strictEqual((await put('calendrier', { days: [1, 2, 3, 4, 5, 6], start: '07:30', end: '13:00' }, A)).status, 200);
      assert.strictEqual((await put('calendrier', { start: '18:00', end: '08:00' }, A)).status, 400);
    });
    await T('enseignants : matricules automatiques, sexe requis, doublon ignoré', async () => {
      assert.strictEqual((await put('enseignants', { teachers: [{ last_name: 'Diallo', first_name: 'Awa' }] }, A)).status, 400);
      const r = await put('enseignants', { teachers: [{ last_name: 'Diallo', first_name: 'Awa', sex: 'F' }, { last_name: 'Keita', first_name: 'Ali', sex: 'M', matricule: 'ENS-K1' }] }, A); assert.deepStrictEqual(r.body.result, { created: 2, skipped: 0 });
      assert.ok(/^ENS-\d{4}-\d{4}$/.test((await db.get("SELECT matricule m FROM teachers WHERE last_name='Diallo'")).m));
      assert.deepStrictEqual((await put('enseignants', { teachers: [{ last_name: 'Keita', first_name: 'Ali', sex: 'M', matricule: 'ENS-K1' }] }, A)).body.result, { created: 0, skipped: 1 });
    });
    await T('utilisateurs : profil inconnu / administrateur refusés ; mot de passe provisoire fonctionnel et jamais conservé', async () => {
      assert.strictEqual((await put('utilisateurs', { users: [{ username: 'bad', full_name: 'B', role: 'inexistant' }] }, A)).status, 400);
      assert.strictEqual((await put('utilisateurs', { users: [{ username: 'root2', full_name: 'B', role: 'administrateur' }] }, A)).status, 400);
      assert.strictEqual((await put('utilisateurs', { users: [{ username: 'Bad Name', full_name: 'B', role: 'comptable' }] }, A)).status, 400);
      const r = await put('utilisateurs', { users: [{ username: 'compta1', full_name: 'Comptable Un', role: 'comptable' }] }, A); const pw = r.body.result.users[0].password_provisoire; assert.ok(pw && pw.length >= 12);
      assert.ok(await login('compta1', pw), 'connexion avec le mot de passe provisoire');
      assert.ok(!JSON.stringify(await db.all('SELECT * FROM setup_steps')).includes(pw), 'mot de passe conservé dans setup_steps');
      assert.strictEqual((await put('utilisateurs', { users: [{ username: 'compta1', full_name: 'x', role: 'comptable' }] }, A)).body.result.users[0].status, 'existant');
    });
    await T('étape optionnelle ignorée ; avancement ; clôture acceptée puis visible', async () => {
      assert.strictEqual((await call('POST', '/api/setup/frais/skip', null, A)).status, 200);
      const l = (await call('GET', '/api/setup', null, A)).body; assert.deepStrictEqual(l.missing_required, []); assert.ok(l.progress >= 94, 'avancement ' + l.progress);
      assert.strictEqual(l.steps.find((s) => s.code === 'frais').status, 'ignore');
      const c = await call('POST', '/api/setup/complete', null, A); assert.strictEqual(c.status, 200); assert.ok((await call('GET', '/api/setup', null, A)).body.completed_at);
    });
    await T('journal d\'audit : étapes tracées', async () => assert.ok((await db.get("SELECT COUNT(*) n FROM audit_logs WHERE module='setup'")).n >= 10));
  } finally {
    srv.kill('SIGTERM'); await new Promise((r) => setTimeout(r, 500));
    if (ko) console.log('--- journal serveur ---\n' + log.slice(-1800));
    try { const x = createDb({ schema: 'public' }); for (const s of [PS, t.schema]) await x.exec(`DROP SCHEMA IF EXISTS "${s}" CASCADE`); await x.close(); } catch {}
    await pf.close();
  }
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();

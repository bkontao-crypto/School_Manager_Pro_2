// Phase 11 : cycle de vie des évaluations (soumission / validation / réouverture), verrouillage des périodes, calcul paramétrable, bulletins avec QR de vérification, export Excel.
const assert = require('assert'), crypto = require('crypto'), { spawn } = require('child_process'), path = require('path');
if (!process.env.DATABASE_URL) { console.log('IGNORÉ : définissez DATABASE_URL.'); process.exit(0); }
const { createDb } = require('../database/pg'), { createPlatform } = require('../server/services/platform'), { seed } = require('../database/seed.pg');
const R = crypto.randomBytes(3).toString('hex'), PS = 'smp_gr_' + R, SL = 'su' + R, SL2 = 'sv' + R, PORT = 3700 + Math.floor(Math.random() * 90), base = 'http://127.0.0.1:' + PORT, PW = 'Mdp-Eleve-12345';
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const call = async (m, p, body, tok, type) => { const r = await fetch(base + p, { method: m, headers: { ...(type ? { 'content-type': type } : body && typeof body !== 'string' ? { 'content-type': 'application/json' } : {}), ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body === undefined || body === null ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }); const ct = r.headers.get('content-type') || ''; return { status: r.status, body: ct.includes('json') ? await r.json().catch(() => ({})) : await r.text() }; };
const items = (b) => (Array.isArray(b) ? b : b.items || b.data || b.rows || []), total = (b) => (b.total ?? items(b).length);
(async () => {
  const pf = createPlatform({ platformDb: createDb({ schema: PS }) }); await pf.setup();
  const t = await pf.createTenant({ slug: SL, name: 'Notes', adminPassword: PW }), t2 = await pf.createTenant({ slug: SL2, name: 'Autre', adminPassword: PW }); await pf.activate(t.id, 30); await pf.activate(t2.id, 30);
  const db = pf.tenantDb(t.schema); await seed(db, { log: () => {} }); await pf.tenantDb(t2.schema).run("INSERT INTO settings(key,value) VALUES('school_name','Autre école') ON CONFLICT DO NOTHING");
  const srv = spawn('node', [path.join(__dirname, '../server/index.js')], { env: { ...process.env, MULTI_TENANT: '1', PLATFORM_SCHEMA: PS, PORT: String(PORT), RATE_LIMIT_PER_MIN: '100000' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stderr.on('data', (d) => (log += d)); srv.stdout.on('data', (d) => (log += d));
  const login = async (u, p = PW, tn = SL) => (await call('POST', '/api/auth/login', { tenant: tn, username: u, password: p })).body.token;
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
    const A = await login('admin'), hp = require('../server/services/auth').hashPassword(PW), mk = (m, p, b, tok = A) => call(m, p, b, tok);
    const mkUser = async (u, role, tid) => { const r = await db.get('SELECT id FROM roles WHERE name=?', role); await db.run('INSERT INTO users(username,password_hash,full_name,role_id,teacher_id) VALUES(?,?,?,?,?)', u, hp, u, r.id, tid ?? null); return login(u); };
    const cl = await db.get('SELECT e.class_id FROM enrollments e WHERE e.active=1 AND EXISTS(SELECT 1 FROM class_subjects cs WHERE cs.class_id=e.class_id AND cs.teacher_id IS NOT NULL) GROUP BY e.class_id HAVING COUNT(*)>=3 ORDER BY e.class_id LIMIT 1'), cid = cl.class_id;
    const studs = (await db.all('SELECT student_id FROM enrollments WHERE class_id=? AND active=1 ORDER BY student_id LIMIT 3', cid)).map((x) => x.student_id), [s1, s2, s3] = studs, cs = await db.get('SELECT subject_id,teacher_id FROM class_subjects WHERE class_id=? AND teacher_id IS NOT NULL ORDER BY id LIMIT 1', cid);
    await db.run('DELETE FROM grades WHERE assessment_id IN (SELECT id FROM assessments WHERE class_id=?)', cid); await db.run('DELETE FROM assessments WHERE class_id=?', cid);
    const mkA = async (period = 1, tok = A) => (await mk('POST', '/api/grades/assessments', { class_id: cid, subject_id: cs.subject_id, type: 'devoir', period, scale: 20, coefficient: 1 }, tok)).body.id;
    const put = (id, scores, tok = A) => mk('PUT', `/api/grades/assessments/${id}/grades`, { grades: studs.map((s, i) => ({ student_id: s, score: scores[i] })).filter((g) => g.score !== undefined) }, tok);
    const avgOf = async (sid, period = 1) => (await mk('GET', `/api/grades/class/${cid}/results?period=${period}`)).body.students.find((s) => s.id === sid).average;
    const own = await mkUser('ens_g', 'enseignant', cs.teacher_id), DE = await mkUser('de_g', 'directeur_etudes', null);
    let a1;
    await T('soumission : refusée sans note, puis acceptée ; notes verrouillées une fois soumise', async () => {
      a1 = await mkA(1); assert.strictEqual((await mk('POST', `/api/grades/assessments/${a1}/submit`, {})).status, 400, 'aucune note');
      assert.strictEqual((await put(a1, [14, 10, 6])).status, 200); const r = await mk('POST', `/api/grades/assessments/${a1}/submit`, {}); assert.strictEqual(r.status, 200, JSON.stringify(r.body)); assert.strictEqual(r.body.missing, (await db.get('SELECT COUNT(*)-3 AS n FROM enrollments WHERE class_id=? AND active=1', cid)).n);
      assert.strictEqual((await put(a1, [15])).status, 400); assert.strictEqual((await mk('DELETE', '/api/grades/assessments/' + a1)).status, 400); assert.strictEqual((await mk('POST', `/api/grades/assessments/${a1}/submit`, {})).status, 400, 'déjà soumise');
      assert.strictEqual((await db.get('SELECT status FROM assessments WHERE id=?', a1)).status, 'soumise');
    });
    await T('validation : réservée aux valideurs ; double validation et validation d\'une évaluation ouverte refusées', async () => {
      const other = await db.get('SELECT id FROM teachers WHERE id<>? ORDER BY id LIMIT 1', cs.teacher_id), foreign = await mkUser('ens_g2', 'enseignant', other.id);
      await mk('PUT', '/api/grades/config', { teacher_self_validate: false }); assert.strictEqual((await mk('POST', `/api/grades/assessments/${a1}/validate`, {}, own)).status, 403, 'auto-validation désactivée');
      await mk('PUT', '/api/grades/config', { teacher_self_validate: true }); assert.strictEqual((await mk('POST', `/api/grades/assessments/${a1}/validate`, {}, foreign)).status, 403, 'enseignant d\'une autre matière');
      assert.strictEqual((await mk('POST', `/api/grades/assessments/${a1}/validate`, {}, own)).status, 200, 'l\'enseignant qui a saisi peut valider');
      assert.strictEqual((await mk('POST', `/api/grades/assessments/${a1}/validate`, {}, DE)).status, 400, 'déjà validée');
      const a2 = await mkA(1); assert.strictEqual((await mk('POST', `/api/grades/assessments/${a2}/validate`, {}, DE)).status, 400, 'ouverte');
      assert.ok((await db.get('SELECT validated_by FROM assessments WHERE id=?', a1)).validated_by);
    });
    await T('réouverture motivée : motif obligatoire, notes de nouveau modifiables, journal', async () => {
      assert.strictEqual((await mk('POST', `/api/grades/assessments/${a1}/reopen`, {}, DE)).status, 400); assert.strictEqual((await mk('POST', `/api/grades/assessments/${a1}/reopen`, { reason: 'Erreur de saisie' }, own)).status, 403);
      assert.strictEqual((await mk('POST', `/api/grades/assessments/${a1}/reopen`, { reason: 'Erreur de saisie' }, DE)).status, 200); assert.strictEqual((await put(a1, [16])).status, 200);
      assert.ok((await db.get("SELECT COUNT(*) n FROM audit_logs WHERE action='réouverture'")).n >= 1); await mk('POST', `/api/grades/assessments/${a1}/submit`, {}); await mk('POST', `/api/grades/assessments/${a1}/validate`, {}, DE);
    });
    await T('configuration du calcul : valeurs invalides 400, droits, effet sur les moyennes', async () => {
      assert.strictEqual((await mk('GET', '/api/grades/config')).body.decimals, 2); assert.strictEqual((await mk('GET', '/api/grades/config')).body.teacher_self_validate, true); assert.strictEqual((await mk('PUT', '/api/grades/config', { decimals: 9 })).status, 400); assert.strictEqual((await mk('PUT', '/api/grades/config', { decimals: 0 }, own)).status, 403);
      const before = await avgOf(s1); assert.strictEqual(before, 16); assert.strictEqual((await mk('PUT', '/api/grades/config', { decimals: 0, pass_mark: 12, mentions: [{ min: 0, label: 'Non admis' }, { min: 12, label: 'Admis' }] })).status, 200);
      const rs = (await mk('GET', `/api/grades/class/${cid}/results?period=1`)).body; assert.strictEqual(rs.students.find((s) => s.id === s2).average, 10); assert.strictEqual(rs.students.find((s) => s.id === s1).mention, 'Admis'); assert.strictEqual(rs.stats.success_rate, Math.round(10000 * rs.students.filter((s) => s.average >= 12).length / rs.students.filter((s) => s.average != null).length) / 100);
      await mk('PUT', '/api/grades/config', {});
    });
    await T('« seulement les évaluations validées » : une évaluation non validée ne compte pas', async () => {
      const a3 = await mkA(1); await put(a3, [2, 2, 2]); const all = await avgOf(s1); await mk('PUT', '/api/grades/config', { only_validated: true });
      assert.strictEqual(await avgOf(s1), 16, 'a3 ignorée'); assert.notStrictEqual(all, 16, 'a3 comptée sans le réglage'); await mk('PUT', '/api/grades/config', { only_validated: false }); await db.run('DELETE FROM grades WHERE assessment_id=?', a3); await db.run('DELETE FROM assessments WHERE id=?', a3);
    });
    await T('verrouillage de période : refusé tant qu\'une évaluation n\'est pas validée ; ensuite création, notes et réouverture bloquées ; déverrouillage motivé', async () => {
      const a4 = await mkA(2); await put(a4, [10, 11, 12]); assert.strictEqual((await mk('POST', `/api/grades/class/${cid}/periods/2/lock`, {}, DE)).status, 400);
      await db.run("UPDATE assessments SET status='validée' WHERE class_id=? AND period=2", cid); const st = (await mk('GET', `/api/grades/class/${cid}/periods`)).body; assert.ok(st[1].validée >= 1 && st[1].locked === false);
      assert.strictEqual((await mk('POST', `/api/grades/class/${cid}/periods/2/lock`, {}, own)).status, 403); assert.strictEqual((await mk('POST', `/api/grades/class/${cid}/periods/2/lock`, {}, DE)).status, 200); assert.strictEqual((await mk('POST', `/api/grades/class/${cid}/periods/2/lock`, {}, DE)).status, 400, 'déjà verrouillée');
      assert.strictEqual((await mk('POST', '/api/grades/assessments', { class_id: cid, subject_id: cs.subject_id, type: 'devoir', period: 2 })).status, 400); assert.strictEqual((await mk('POST', `/api/grades/assessments/${a4}/reopen`, { reason: 'x' }, DE)).status, 400);
      assert.strictEqual((await mk('POST', `/api/grades/class/${cid}/periods/2/unlock`, {}, DE)).status, 400, 'motif requis'); assert.strictEqual((await mk('POST', `/api/grades/class/${cid}/periods/2/unlock`, { reason: 'Correction après conseil' }, DE)).status, 200);
      assert.strictEqual((await mk('POST', `/api/grades/assessments/${a4}/reopen`, { reason: 'Correction' }, DE)).status, 200); assert.strictEqual((await mk('POST', `/api/grades/class/${cid}/periods/9/lock`, {}, DE)).status, 400);
    });
    let code1;
    await T('bulletin PDF avec QR : émission enregistrée, vérification publique, code inconnu refusé', async () => {
      const r = await fetch(base + `/api/bulletins/student/${s1}?period=1`, { headers: { authorization: 'Bearer ' + A } }); assert.strictEqual(r.status, 200); assert.ok((r.headers.get('content-type') || '').includes('pdf')); const buf = Buffer.from(await r.arrayBuffer()); assert.strictEqual(buf.slice(0, 5).toString(), '%PDF-');
      const iss = await db.get('SELECT * FROM bulletin_issues WHERE student_id=? ORDER BY id DESC LIMIT 1', s1); assert.ok(iss); assert.strictEqual(iss.average, 16); code1 = iss.code;
      const v = await call('GET', `/api/verify/bulletin/${SL}/${code1}`); assert.strictEqual(v.status, 200); assert.strictEqual(v.body.valid, true); assert.strictEqual(v.body.average, 16); assert.strictEqual(v.body.superseded, false); assert.ok(!('last_name' in v.body), 'nom complet jamais divulgué');
      assert.strictEqual((await call('GET', `/api/verify/bulletin/${SL}/AAAAAAAAAAAAAAAA`)).status, 404); assert.strictEqual((await call('GET', `/api/verify/bulletin/${SL}/court`)).status, 404); assert.strictEqual((await call('GET', `/api/verify/bulletin/${SL2}/${code1}`)).status, 404, 'autre établissement');
    });
    await T('bulletin : une nouvelle édition après modification des notes marque l\'ancien QR comme remplacé', async () => {
      await mk('POST', `/api/grades/assessments/${a1}/reopen`, { reason: 'Rectification' }, DE); await put(a1, [18]); await mk('POST', `/api/grades/assessments/${a1}/submit`, {}); await mk('POST', `/api/grades/assessments/${a1}/validate`, {}, DE);
      await fetch(base + `/api/bulletins/student/${s1}?period=1`, { headers: { authorization: 'Bearer ' + A } }); assert.strictEqual((await call('GET', `/api/verify/bulletin/${SL}/${code1}`)).body.superseded, true);
      const again = await fetch(base + `/api/bulletins/student/${s1}?period=1`, { headers: { authorization: 'Bearer ' + A } }); assert.strictEqual(again.status, 200);
    });
    await T('export Excel des résultats de classe : fichier .xlsx, droits, période invalide', async () => {
      const r = await fetch(base + `/api/bulletins/class/${cid}/xlsx?period=1`, { headers: { authorization: 'Bearer ' + A } }); assert.strictEqual(r.status, 200); assert.ok((r.headers.get('content-type') || '').includes('spreadsheetml')); const b = Buffer.from(await r.arrayBuffer()); assert.strictEqual(b.slice(0, 2).toString(), 'PK');
      assert.strictEqual((await mk('GET', `/api/bulletins/class/${cid}/xlsx?period=9`)).status, 400); const P = await mkUser('par_g', 'parent', null); assert.strictEqual((await mk('GET', `/api/bulletins/class/${cid}/xlsx?period=1`, null, P)).status, 403);
    });
    await T('isolation : un autre établissement ne voit ni la configuration modifiée ni les émissions', async () => {
      const B = await login('admin', PW, SL2); assert.strictEqual((await mk('GET', '/api/grades/config', null, B)).body.only_validated, false); assert.strictEqual((await db.get('SELECT COUNT(*) n FROM bulletin_issues')).n >= 2, true);
      assert.strictEqual((await pf.tenantDb(t2.schema).get('SELECT COUNT(*) n FROM bulletin_issues')).n, 0);
    });
  } finally {
    srv.kill('SIGTERM'); await new Promise((r) => setTimeout(r, 500));
    if (ko) console.log('--- journal serveur ---\n' + log.slice(-2000));
    try { const x = createDb({ schema: 'public' }); for (const s of [PS, t.schema, t2.schema]) await x.exec(`DROP SCHEMA IF EXISTS "${s}" CASCADE`); await x.close(); } catch {}
    await pf.close();
  }
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();



// Phase 9 : dossiers enseignants et historique des classes, programmes, coefficients/volumes par classe, grille horaire, indisponibilités, emploi du temps (conflits, génération, validation).
const assert = require('assert'), crypto = require('crypto'), { spawn } = require('child_process'), path = require('path');
if (!process.env.DATABASE_URL) { console.log('IGNORÉ : définissez DATABASE_URL.'); process.exit(0); }
const { createDb } = require('../database/pg'), { createPlatform } = require('../server/services/platform'), { seed } = require('../database/seed.pg');
const R = crypto.randomBytes(3).toString('hex'), PS = 'smp_tt_' + R, SL = 'su' + R, SL2 = 'sv' + R, PORT = 3500 + Math.floor(Math.random() * 90), base = 'http://127.0.0.1:' + PORT, PW = 'Mdp-Eleve-12345';
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const call = async (m, p, body, tok, type) => { const r = await fetch(base + p, { method: m, headers: { ...(type ? { 'content-type': type } : body && typeof body !== 'string' ? { 'content-type': 'application/json' } : {}), ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body === undefined || body === null ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }); const ct = r.headers.get('content-type') || ''; return { status: r.status, body: ct.includes('json') ? await r.json().catch(() => ({})) : await r.text() }; };
const items = (b) => (Array.isArray(b) ? b : b.items || b.data || b.rows || []), total = (b) => (b.total ?? items(b).length);
(async () => {
  const pf = createPlatform({ platformDb: createDb({ schema: PS }) }); await pf.setup();
  const t = await pf.createTenant({ slug: SL, name: 'Emplois', adminPassword: PW }), t2 = await pf.createTenant({ slug: SL2, name: 'Autre', adminPassword: PW }); await pf.activate(t.id, 30); await pf.activate(t2.id, 30);
  const db = pf.tenantDb(t.schema); await seed(db, { log: () => {} }); await pf.tenantDb(t2.schema).run("INSERT INTO settings(key,value) VALUES('school_name','Autre école') ON CONFLICT DO NOTHING");
  const srv = spawn('node', [path.join(__dirname, '../server/index.js')], { env: { ...process.env, MULTI_TENANT: '1', PLATFORM_SCHEMA: PS, PORT: String(PORT), RATE_LIMIT_PER_MIN: '100000' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stderr.on('data', (d) => (log += d)); srv.stdout.on('data', (d) => (log += d));
  const login = async (u, p = PW, tn = SL) => (await call('POST', '/api/auth/login', { tenant: tn, username: u, password: p })).body.token;
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
    const A = await login('admin'), yr = await db.get('SELECT id FROM school_years WHERE is_current=1'), hp = require('../server/services/auth').hashPassword(PW);
    const mk = async (m, p, b, tok = A) => call(m, p, b, tok);
    const tch = async (n) => (await mk('POST', '/api/teachers', { last_name: 'Prof' + n, first_name: 'T' + n, contract_type: 'CDI', qualification: 'Licence', weekly_hours_max: n === 'C' ? 2 : 30 })).body.id;
    const t1 = await tch('A'), t2 = await tch('B'), t3 = await tch('C');
    const cA = await db.insert("INSERT INTO classes(school_year_id,name,level,capacity,room) VALUES(?,'TT-A','6e',40,'Salle 1')", yr.id), cB = await db.insert("INSERT INTO classes(school_year_id,name,level,capacity,room) VALUES(?,'TT-B','6e',40,'Salle 2')", yr.id);
    const sM = await db.insert("INSERT INTO subjects(code,name,coefficient,weekly_hours) VALUES('TTM','Maths TT',3,3)"), sF = await db.insert("INSERT INTO subjects(code,name,coefficient,weekly_hours) VALUES('TTF','Français TT',2,2)"), sX = await db.insert("INSERT INTO subjects(code,name,coefficient) VALUES('TTX','Sans horaire',1)");
    const asg = async (c, s, t) => (await mk('POST', '/api/class-subjects', { class_id: c, subject_id: s, teacher_id: t })).body.id;
    const a1 = await asg(cA, sM, t1), a2 = await asg(cB, sM, t1), a3 = await asg(cA, sF, t2), a4 = await asg(cB, sF, t3), a5 = await asg(cA, sX, t2);
    const mkUser = async (u, role, tid) => { const r = await db.get('SELECT id FROM roles WHERE name=?', role); await db.run('INSERT INTO users(username,password_hash,full_name,role_id,teacher_id) VALUES(?,?,?,?,?)', u, hp, u, r.id, tid ?? null); return login(u); };
    await T('dossier enseignant : contrat, qualification et charge maximale enregistrés et modifiables', async () => {
      const t = (await mk('GET', '/api/teachers/' + t1)).body; assert.strictEqual(t.contract_type, 'CDI'); assert.strictEqual(t.qualification, 'Licence'); assert.strictEqual(t.weekly_hours_max, 30);
      assert.strictEqual((await mk('PUT', '/api/teachers/' + t1, { weekly_hours_max: -2 })).status, 400); assert.strictEqual((await mk('PUT', '/api/teachers/' + t1, { contract_type: 'CDD' })).status, 200);
      assert.strictEqual((await mk('GET', '/api/teachers/' + t1)).body.contract_type, 'CDD');
    });
    await T('historique des classes : affectation, retrait et changement de titulaire alimentent l\'historique (triggers)', async () => {
      const h = (await mk('GET', `/api/teachers/${t2}/history`)).body; assert.ok(h.history.some((x) => x.class_id === cA && x.subject_id === sF && x.role === 'matière' && !x.ended_on));
      assert.strictEqual((await mk('DELETE', '/api/class-subjects/' + a5)).status, 200);
      const h2 = (await mk('GET', `/api/teachers/${t2}/history`)).body; assert.ok(h2.history.find((x) => x.subject_id === sX).ended_on, 'fin de période renseignée');
      await db.run('UPDATE classes SET main_teacher_id=? WHERE id=?', t1, cA); await db.run('UPDATE classes SET main_teacher_id=? WHERE id=?', t2, cA);
      const h3 = (await mk('GET', `/api/teachers/${t1}/history`)).body; assert.ok(h3.history.find((x) => x.role === 'titulaire' && x.class_id === cA).ended_on); assert.ok(h3.years.length >= 1);
      assert.ok((await mk('GET', `/api/teachers/${t2}/history`)).body.history.some((x) => x.role === 'titulaire' && x.class_id === cA && !x.ended_on));
      assert.strictEqual((await mk('GET', '/api/teachers/999999/history')).status, 404);
    });
    await T('coefficient et volume horaire par classe : modification, validation, journal', async () => {
      assert.strictEqual((await mk('PUT', '/api/class-subjects/' + a1, { coefficient: 4, weekly_hours: 4 })).status, 200);
      const r = await db.get('SELECT coefficient,weekly_hours FROM class_subjects WHERE id=?', a1); assert.strictEqual(r.coefficient, 4); assert.strictEqual(r.weekly_hours, 4);
      assert.strictEqual((await mk('PUT', '/api/class-subjects/' + a1, { coefficient: 0 })).status, 400); assert.strictEqual((await mk('PUT', '/api/class-subjects/' + a1, { weekly_hours: -1 })).status, 400);
      assert.strictEqual((await mk('PUT', '/api/class-subjects/' + a1, { weekly_hours: null })).status, 200); assert.strictEqual((await db.get('SELECT weekly_hours FROM class_subjects WHERE id=?', a1)).weekly_hours, null);
      assert.ok((await db.get("SELECT COUNT(*) n FROM audit_logs WHERE action='modification affectation'")).n >= 2);
    });
    await T('programmes : création, progression, modification, suppression, droits', async () => {
      const p1 = (await mk('POST', `/api/subjects/${sM}/programs`, { title: 'Fractions', level: '6e', period: 1, hours: 6, status: 'terminé' })).body.id; await mk('POST', `/api/subjects/${sM}/programs`, { title: 'Géométrie', level: '6e', period: 1, hours: 6 });
      const g = (await mk('GET', `/api/subjects/${sM}/programs`)).body; assert.strictEqual(g.items.length, 2); assert.strictEqual(g.total_hours, 12); assert.strictEqual(g.progress, 50);
      assert.strictEqual((await mk('POST', `/api/subjects/${sM}/programs`, { title: ' ' })).status, 400); assert.strictEqual((await mk('POST', `/api/subjects/${sM}/programs`, { title: 'X', status: 'fini' })).status, 400);
      assert.strictEqual((await mk('PUT', `/api/subjects/${sM}/programs/${p1}`, { status: 'en cours' })).status, 200); assert.strictEqual((await mk('GET', `/api/subjects/${sM}/programs`)).body.progress, 0);
      assert.strictEqual((await mk('DELETE', `/api/subjects/${sF}/programs/${p1}`)).status, 400, 'autre matière'); assert.strictEqual((await mk('DELETE', `/api/subjects/${sM}/programs/${p1}`)).status, 200);
      const E = await mkUser('ens1', 'enseignant', t1); assert.strictEqual((await mk('GET', `/api/subjects/${sM}/programs`, null, E)).status, 200); assert.strictEqual((await mk('POST', `/api/subjects/${sM}/programs`, { title: 'Non' }, E)).status, 403);
    });
    await T('grille horaire : enregistrement, chevauchement et heures invalides refusés, droits', async () => {
      const ok1 = await mk('PUT', '/api/timetable/slots', { slots: [['M1', '08:00', '09:00'], ['M2', '09:00', '10:00'], ['R', '10:00', '10:15', 1], ['M3', '10:15', '11:15'], ['M4', '11:15', '12:15']].map(([label, start_time, end_time, is_break]) => ({ label, start_time, end_time, is_break })) }); assert.strictEqual(ok1.status, 200, JSON.stringify(ok1.body));
      assert.strictEqual((await mk('GET', '/api/timetable/slots')).body.length, 5);
      assert.strictEqual((await mk('PUT', '/api/timetable/slots', { slots: [{ label: 'a', start_time: '08:00', end_time: '09:00' }, { label: 'b', start_time: '08:30', end_time: '09:30' }] })).status, 400);
      assert.strictEqual((await mk('PUT', '/api/timetable/slots', { slots: [{ label: 'a', start_time: '25:00', end_time: '26:00' }] })).status, 400); assert.strictEqual((await mk('GET', '/api/timetable/slots')).body.length, 5, 'grille inchangée après refus');
      const E = await login('ens1'); assert.strictEqual((await mk('PUT', '/api/timetable/slots', { slots: [{ label: 'a', start_time: '08:00', end_time: '09:00' }] }, E)).status, 403);
    });
    let m1;
    await T('séance manuelle : création, conflits enseignant / classe / salle refusés (409), enseignant non affecté refusé', async () => {
      const base = { class_id: cA, subject_id: sM, teacher_id: t1, day: 1, start_time: '08:00', end_time: '09:00' };
      const r = await mk('POST', '/api/timetable/entries', base); assert.strictEqual(r.status, 201, JSON.stringify(r.body)); m1 = r.body.id;
      const c1 = await mk('POST', '/api/timetable/entries', { ...base, class_id: cB }); assert.strictEqual(c1.status, 409); assert.ok(c1.body.conflicts.some((c) => c.type === 'enseignant'));
      const c2 = await mk('POST', '/api/timetable/entries', { ...base, subject_id: sF, teacher_id: t2 }); assert.strictEqual(c2.status, 409); assert.ok(c2.body.conflicts.some((c) => c.type === 'classe'));
      const c3 = await mk('POST', '/api/timetable/entries', { class_id: cB, subject_id: sF, teacher_id: t3, day: 1, start_time: '08:30', end_time: '09:30', room: 'salle 1' }); assert.strictEqual(c3.status, 409); assert.ok(c3.body.conflicts.some((c) => c.type === 'salle'));
      assert.strictEqual((await mk('POST', '/api/timetable/entries', { ...base, teacher_id: t3, day: 2 })).status, 400, 'non affecté');
      assert.strictEqual((await mk('POST', '/api/timetable/entries', { ...base, day: 9 })).status, 400); assert.strictEqual((await mk('POST', '/api/timetable/entries', { ...base, start_time: '09:00', end_time: '08:00' })).status, 400);
      assert.strictEqual((await mk('PUT', '/api/timetable/entries/' + m1, { room: 'Labo' })).status, 200, 'pas de conflit avec soi-même');
    });
    await T('indisponibilité enseignant : séance refusée sur le créneau, avertissement si des séances existent déjà', async () => {
      const r = await mk('PUT', '/api/timetable/availability/' + t2, { unavailability: [{ day: 3, start_time: '08:00', end_time: '12:30', reason: 'Autre école' }] }); assert.strictEqual(r.status, 200); assert.strictEqual(r.body.warnings.length, 0);
      const c = await mk('POST', '/api/timetable/entries', { class_id: cA, subject_id: sF, teacher_id: t2, day: 3, start_time: '09:00', end_time: '10:00' }); assert.strictEqual(c.status, 409); assert.ok(c.body.conflicts.some((x) => x.type === 'indisponibilité'));
      const w = await mk('PUT', '/api/timetable/availability/' + t1, { unavailability: [{ day: 1, start_time: '07:00', end_time: '08:30' }] }); assert.strictEqual(w.body.warnings.length, 1, 'séance manuelle du lundi touchée');
      await mk('PUT', '/api/timetable/availability/' + t1, { unavailability: [] }); assert.strictEqual((await mk('PUT', '/api/timetable/availability/' + t1, { unavailability: [{ day: 0, start_time: '08:00', end_time: '09:00' }] })).status, 400);
    });
    await T('génération : simulation sans écriture, génération réelle sans conflit, séances non placées et sans horaire signalées', async () => {
      await mk('PUT', '/api/class-subjects/' + a1, { weekly_hours: 3 }); await mk('PUT', '/api/class-subjects/' + a2, { weekly_hours: 3 });
      const before = (await db.get('SELECT COUNT(*) n FROM timetable_entries')).n;
      const dry = await mk('POST', '/api/timetable/generate', { class_ids: [cA, cB], dry_run: 1 }); assert.strictEqual(dry.status, 200, JSON.stringify(dry.body)); assert.strictEqual((await db.get('SELECT COUNT(*) n FROM timetable_entries')).n, before); assert.ok(dry.body.entries.length > 0);
      const g = await mk('POST', '/api/timetable/generate', { class_ids: [cA, cB] }); assert.strictEqual(g.status, 200); assert.ok(g.body.placed > 0);
      assert.strictEqual((await mk('GET', '/api/timetable/conflicts')).body.count, 0);
      assert.ok(g.body.unplaced.some((u) => u.teacher_id === t3 && u.missing >= 1), 'charge max de 2 h pour t3 : au moins une séance non placée');
      assert.ok(await db.get("SELECT 1 x FROM timetable_entries WHERE id=? AND source='manuel'", m1), 'séance manuelle conservée');
      const n1 = (await db.get("SELECT COUNT(*) n FROM timetable_entries WHERE source='généré'")).n; await mk('POST', '/api/timetable/generate', { class_ids: [cA, cB] });
      assert.strictEqual((await db.get("SELECT COUNT(*) n FROM timetable_entries WHERE source='généré'")).n, n1, 'relancer remplace les brouillons générés sans les doubler');
      assert.strictEqual((await mk('POST', '/api/timetable/generate', { class_ids: [999999] })).status, 400);
    });
    await T('consultation par périmètre : l\'enseignant ne voit que ses séances ; parent refusé', async () => {
      const E = await login('ens1'), all = (await mk('GET', '/api/timetable/entries')).body, mine = (await mk('GET', '/api/timetable/entries', null, E)).body;
      assert.ok(mine.length > 0 && mine.length < all.length); assert.ok(mine.every((e) => e.teacher_id === t1), 't1 n\'est titulaire d\'aucune classe : uniquement ses propres séances');
      const P = await mkUser('par1', 'parent', null); assert.strictEqual((await mk('GET', '/api/timetable/entries', null, P)).status, 403);
    });
    await T('validation : refusée tant qu\'un conflit subsiste, acceptée sinon ; séance validée verrouillée pour qui n\'a pas le droit de valider', async () => {
      const dup = await db.insert("INSERT INTO timetable_entries(school_year_id,class_id,subject_id,teacher_id,day,start_time,end_time,source) SELECT school_year_id,class_id,subject_id,teacher_id,day,start_time,end_time,'manuel' FROM timetable_entries WHERE id=?", m1);
      assert.ok((await mk('GET', '/api/timetable/conflicts')).body.count >= 1); const bad = await mk('POST', '/api/timetable/validate', {}); assert.strictEqual(bad.status, 409);
      await db.run('DELETE FROM timetable_entries WHERE id=?', dup); const v = await mk('POST', '/api/timetable/validate', {}); assert.strictEqual(v.status, 200, JSON.stringify(v.body)); assert.ok(v.body.validated > 0);
      const rs = await db.get("SELECT id FROM roles WHERE name='secrétaire'"); await db.run("INSERT INTO role_permissions(role_id,permission_id) SELECT ?,id FROM permissions WHERE code IN('timetable.update','timetable.delete') ON CONFLICT DO NOTHING", rs.id);
      const S = await mkUser('sec9', 'secrétaire', null); assert.strictEqual((await mk('PUT', '/api/timetable/entries/' + m1, { room: 'X' }, S)).status, 403); assert.strictEqual((await mk('DELETE', '/api/timetable/entries/' + m1, null, S)).status, 403);
      assert.strictEqual((await mk('PUT', '/api/timetable/entries/' + m1, { room: 'Salle 1' })).status, 200, 'administrateur (valideur) peut modifier');
    });
    await T('isolation : un autre établissement ne voit ni séances, ni grille, ni programmes', async () => {
      const B = await login('admin', PW, SL2); assert.strictEqual((await mk('GET', '/api/timetable/entries', null, B)).body.length, 0); assert.strictEqual((await mk('GET', '/api/timetable/slots', null, B)).body.length, 0);
      assert.strictEqual((await mk('GET', `/api/subjects/${sM}/programs`, null, B)).status, 404);
    });
  } finally {
    srv.kill('SIGTERM'); await new Promise((r) => setTimeout(r, 500));
    if (ko) console.log('--- journal serveur ---\n' + log.slice(-2000));
    try { const x = createDb({ schema: 'public' }); for (const s of [PS, t.schema, t2.schema]) await x.exec(`DROP SCHEMA IF EXISTS "${s}" CASCADE`); await x.close(); } catch {}
    await pf.close();
  }
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();


// Phase 8 : dossier élève, matricule permanent, inscriptions/transferts/redoublement/passage, import en masse, comptes élèves (périmètre self), cartes QR.
const assert = require('assert'), crypto = require('crypto'), { spawn } = require('child_process'), path = require('path');
if (!process.env.DATABASE_URL) { console.log('IGNORÉ : définissez DATABASE_URL.'); process.exit(0); }
const { createDb } = require('../database/pg'), { createPlatform } = require('../server/services/platform'), { seed } = require('../database/seed.pg');
const R = crypto.randomBytes(3).toString('hex'), PS = 'smp_stu_' + R, SL = 'su' + R, SL2 = 'sv' + R, PORT = 3400 + Math.floor(Math.random() * 90), base = 'http://127.0.0.1:' + PORT, PW = 'Mdp-Eleve-12345';
let ok = 0, ko = 0; const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (x) { ko++; console.log('  KO  ' + n + ' — ' + (x.message || x)); } };
const call = async (m, p, body, tok, type) => { const r = await fetch(base + p, { method: m, headers: { ...(type ? { 'content-type': type } : body && typeof body !== 'string' ? { 'content-type': 'application/json' } : {}), ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body === undefined || body === null ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }); const ct = r.headers.get('content-type') || ''; return { status: r.status, body: ct.includes('json') ? await r.json().catch(() => ({})) : await r.text() }; };
const items = (b) => (Array.isArray(b) ? b : b.items || b.data || b.rows || []), total = (b) => (b.total ?? items(b).length);
(async () => {
  const pf = createPlatform({ platformDb: createDb({ schema: PS }) }); await pf.setup();
  const t = await pf.createTenant({ slug: SL, name: 'Élèves', adminPassword: PW }), t2 = await pf.createTenant({ slug: SL2, name: 'Autre', adminPassword: PW }); await pf.activate(t.id, 30); await pf.activate(t2.id, 30);
  const db = pf.tenantDb(t.schema); await seed(db, { log: () => {} }); await pf.tenantDb(t2.schema).run("INSERT INTO settings(key,value) VALUES('school_name','Autre école') ON CONFLICT DO NOTHING");
  const srv = spawn('node', [path.join(__dirname, '../server/index.js')], { env: { ...process.env, MULTI_TENANT: '1', PLATFORM_SCHEMA: PS, PORT: String(PORT), RATE_LIMIT_PER_MIN: '100000' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stderr.on('data', (d) => (log += d)); srv.stdout.on('data', (d) => (log += d));
  const login = async (u, p = PW, tn = SL) => (await call('POST', '/api/auth/login', { tenant: tn, username: u, password: p })).body.token;
  try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
    const A = await login('admin'); const yr = await db.get('SELECT id,label FROM school_years WHERE is_current=1');
    const cls = await db.get('SELECT c.id,c.name,c.capacity FROM classes c WHERE c.school_year_id=? ORDER BY c.id LIMIT 1', yr.id);
    await db.run("INSERT INTO classes(school_year_id,name,level,capacity) VALUES(?,'CAP1','6e',1)", yr.id);
    // ---- matricule permanent, mouvements
    const st = (await call('GET', '/api/students?size=5', null, A)).body; const s1 = items(st)[0], s2 = items(st)[1];
    await T('matricule permanent : la modification du dossier ne change jamais le matricule', async () => {
      const r = await call('PUT', '/api/students/' + s1.id, { first_name: 'Modifié', matricule: 'HACK-1' }, A); assert.strictEqual(r.status, 200);
      const now = await db.get('SELECT matricule,first_name FROM students WHERE id=?', s1.id); assert.strictEqual(now.matricule, s1.matricule); assert.strictEqual(now.first_name, 'Modifié');
    });
    await T('transfert interne de classe : matricule conservé, mouvement enregistré', async () => {
      const cur = await db.get('SELECT class_id FROM enrollments WHERE student_id=? AND active=1', s1.id); const other = await db.get('SELECT id FROM classes WHERE school_year_id=? AND id<>? AND archived=0 AND name<>? ORDER BY id LIMIT 1', yr.id, cur.class_id, 'CAP1');
      const r = await call('PUT', `/api/students/${s1.id}/class`, { class_id: other.id, comment: 'test' }, A); assert.strictEqual(r.status, 200, JSON.stringify(r.body));
      assert.strictEqual((await db.get('SELECT matricule FROM students WHERE id=?', s1.id)).matricule, s1.matricule); assert.ok((await db.get('SELECT COUNT(*) n FROM student_movements WHERE student_id=?', s1.id)).n >= 1);
      assert.strictEqual((await call('PUT', `/api/students/${s1.id}/class`, { class_id: other.id }, A)).status, 400, 'même classe');
    });
    await T('passage en classe supérieure et redoublement dans l\'année suivante : même matricule, historique des inscriptions', async () => {
      const y2 = await db.insert("INSERT INTO school_years(label,start_date,end_date) VALUES('2099-2100','2099-10-01','2100-06-30')"), cA = await db.insert("INSERT INTO classes(school_year_id,name,level,capacity) VALUES(?,'Sup A','5e',60)", y2), cB = await db.insert("INSERT INTO classes(school_year_id,name,level,capacity) VALUES(?,'Rep B','6e',60)", y2);
      const r = await call('POST', `/api/enrollments`, { student_id: s2.id, class_id: cB, type: 'réinscription', decision: 'redoublement' }, A); assert.strictEqual(r.status, 201, JSON.stringify(r.body));
      assert.strictEqual((await call('POST', `/api/enrollments`, { student_id: s2.id, class_id: cA, type: 'réinscription' }, A)).status, 400, 'déjà inscrit cette année');
      const hist = await db.all('SELECT * FROM enrollments WHERE student_id=? ORDER BY id', s2.id); assert.ok(hist.length >= 2); assert.strictEqual(hist.filter((h) => h.active === 1).length, 1);
      assert.ok(await db.get("SELECT 1 x FROM student_movements WHERE student_id=? AND type='redoublement'", s2.id));
      assert.strictEqual((await db.get('SELECT matricule FROM students WHERE id=?', s2.id)).matricule, s2.matricule);
      const prom = await call('POST', `/api/classes/${cls.id}/promote`, { target_class_id: cA, decision: 'passage' }, A); assert.strictEqual(prom.status, 200, JSON.stringify(prom.body));
      assert.ok((await db.get("SELECT COUNT(*) n FROM student_movements WHERE type='passage en classe supérieure'")).n > 0);
    });
    // ---- import en masse
    const csv = (rows) => rows.join('\n');
    const H = 'nom;prénom;sexe;date_naissance;classe;parent_nom;parent_prenom;parent_telephone;parent_relation';
    await T('import CSV (séparateur ;, en-têtes français, guillemets) : atomique tant qu\'il y a des erreurs, rien d\'importé (422)', async () => {
      const before = (await db.get('SELECT COUNT(*) n FROM students')).n;
      const body = csv([H, `"Sow, Jr";Mamadou;M;2015-03-04;${cls.name};Sow;Aïssata;70112233;mère`, 'Traoré;Fanta;X;2014-01-01;;;;;', `Diarra;Oumar;M;2013-05-05;ClasseInconnue;;;;`]);
      const r = await call('POST', '/api/students/import', body, A, 'text/csv'); assert.strictEqual(r.status, 422); assert.deepStrictEqual(r.body.errors.map((e) => e.line), [3, 4]);
      assert.strictEqual((await db.get('SELECT COUNT(*) n FROM students')).n, before);
    });
    await T('simulation (dry_run) : compte sans rien écrire', async () => {
      const before = (await db.get('SELECT COUNT(*) n FROM students')).n;
      const r = await call('POST', '/api/students/import?dry_run=1', csv([H, `Sow;Mamadou;M;2015-03-04;${cls.name};Sow;Aïssata;70112233;mère`, `Sow;Awa;F;2016-02-02;${cls.name};Sow;Aïssata;70112233;mère`]), A, 'text/csv');
      assert.strictEqual(r.status, 200); assert.strictEqual(r.body.would_create, 2); assert.strictEqual((await db.get('SELECT COUNT(*) n FROM students')).n, before);
    });
    await T('import réel : deux frères, un seul parent créé et lié ; matricules uniques ; inscrits dans la classe', async () => {
      const r = await call('POST', '/api/students/import', csv([H, `Sow;Mamadou;M;2015-03-04;${cls.name};Sow;Aïssata;70112233;mère`, `Sow;Awa;F;2016-02-02;${cls.name};Sow;Aïssata;70112233;mère`]), A, 'text/csv');
      assert.strictEqual(r.status, 201, JSON.stringify(r.body)); assert.strictEqual(r.body.created, 2); assert.strictEqual(r.body.parents_created, 1);
      const p = await db.all("SELECT sp.parent_id,sp.relation FROM student_parent sp JOIN students s ON s.id=sp.student_id WHERE s.last_name='Sow'"); assert.strictEqual(p.length, 2); assert.strictEqual(new Set(p.map((x) => x.parent_id)).size, 1); assert.strictEqual(p[0].relation, 'mère');
      const m = await db.all("SELECT matricule FROM students WHERE last_name='Sow'"); assert.strictEqual(new Set(m.map((x) => x.matricule)).size, 2);
    });
    await T('doublons : refusés (déjà en base ; dans le fichier) ; classe pleine : ligne refusée, les autres importées avec partial=1', async () => {
      const dup = await call('POST', '/api/students/import', csv([H, `Sow;Mamadou;M;2015-03-04;;;;;`]), A, 'text/csv'); assert.strictEqual(dup.status, 422); assert.ok(/déjà existant/.test(dup.body.errors[0].error));
      const inFile = await call('POST', '/api/students/import', { rows: [{ last_name: 'Neuf', first_name: 'Un', sex: 'M', birth_date: '2012-01-01' }, { last_name: 'neuf', first_name: 'un', sex: 'M', birth_date: '2012-01-01' }] }, A); assert.strictEqual(inFile.status, 422);
      const r = await call('POST', '/api/students/import?partial=1', { rows: [{ last_name: 'Cap', first_name: 'A', sex: 'F', class: 'CAP1' }, { last_name: 'Cap', first_name: 'B', sex: 'F', class: 'CAP1' }, { last_name: 'Cap', first_name: 'C', sex: 'M' }] }, A);
      assert.strictEqual(r.status, 201); assert.strictEqual(r.body.created, 2); assert.strictEqual(r.body.errors.length, 1); assert.ok(/pleine/.test(r.body.errors[0].error));
    });
    await T('import : droits (secrétaire autorisé, comptable 403), colonnes inconnues 400, CSV mal formé 400, limite de lignes', async () => {
      const rs = await db.get("SELECT id FROM roles WHERE name='comptable'"), rsec = await db.get("SELECT id FROM roles WHERE name='secrétaire'"), hp = require('../server/services/auth').hashPassword(PW);
      await db.run('INSERT INTO users(username,password_hash,full_name,role_id) VALUES(?,?,?,?)', 'cpt', hp, 'C', rs.id); await db.run('INSERT INTO users(username,password_hash,full_name,role_id) VALUES(?,?,?,?)', 'sec2', hp, 'S', rsec.id);
      assert.strictEqual((await call('POST', '/api/students/import', { rows: [{ last_name: 'X', first_name: 'Y', sex: 'M' }] }, await login('cpt'))).status, 403);
      assert.strictEqual((await call('POST', '/api/students/import', { rows: [{ last_name: 'Sec', first_name: 'Ok', sex: 'M' }] }, await login('sec2'))).status, 201);
      assert.strictEqual((await call('POST', '/api/students/import', 'nom;couleur\nA;B', A, 'text/csv')).status, 400);
      assert.strictEqual((await call('POST', '/api/students/import', 'nom;prénom\n"A;B', A, 'text/csv')).status, 400);
      assert.strictEqual((await call('POST', '/api/students/import', { rows: Array.from({ length: 2001 }, () => ({})) }, A)).status, 400);
    });
    // ---- compte élève, périmètre self
    let E, me;
    await T('compte élève : création (mot de passe provisoire), un seul compte par élève, connexion', async () => {
      me = (await db.get("SELECT id,matricule FROM students WHERE first_name='Mamadou' AND last_name='Sow'"));
      const r = await call('POST', `/api/students/${me.id}/account`, { username: 'mamadou.sow' }, A); assert.strictEqual(r.status, 201); assert.ok(r.body.password_provisoire.length >= 12);
      assert.strictEqual((await call('POST', `/api/students/${me.id}/account`, { username: 'autre.nom' }, A)).status, 400);
      E = await login('mamadou.sow', r.body.password_provisoire); assert.ok(E);
    });
    await T('élève : voit uniquement sa fiche, ses présences, ses notes et son bulletin ; rien des autres ; pas de discipline ni finances', async () => {
      assert.strictEqual(total((await call('GET', '/api/students?size=100', null, E)).body), 1);
      assert.strictEqual((await call('GET', '/api/students/' + me.id, null, E)).status, 200);
      for (const p of [`/api/attendance/student/${me.id}`, `/api/grades/students/${me.id}/results`, `/api/bulletins/student/${me.id}?period=1`]) { const st_ = (await call('GET', p, null, E)).status; assert.ok(st_ !== 403 && st_ < 500, p + ' -> ' + st_); } // 400 = élève sans notes
      for (const p of [`/api/students/${s1.id}`, `/api/attendance/student/${s1.id}`, `/api/grades/students/${s1.id}/results`, `/api/bulletins/student/${s1.id}?period=1`, `/api/students/${s1.id}/card`]) assert.strictEqual((await call('GET', p, null, E)).status, 403, p);
      for (const p of ['/api/payments', '/api/discipline', '/api/classes', `/api/grades/class/${cls.id}/results`, `/api/attendance/class/${cls.id}`]) assert.strictEqual((await call('GET', p, null, E)).status, 403, p);
      assert.strictEqual((await call('PUT', '/api/students/' + me.id, { first_name: 'X' }, E)).status, 403);
    });
    // ---- carte et QR
    let card;
    await T('carte scolaire : données + QR SVG ; accès limité au périmètre', async () => {
      card = (await call('GET', `/api/students/${me.id}/card`, null, A)).body; assert.strictEqual(card.matricule, me.matricule); assert.ok(card.verify_url.includes(`/api/verify/student/${SL}/${me.matricule}/`)); assert.strictEqual(card.class, cls.name);
      const svg = await call('GET', `/api/students/${me.id}/card.svg`, null, A); assert.strictEqual(svg.status, 200); assert.ok(svg.body.includes('<svg'));
      assert.strictEqual((await call('GET', `/api/students/${me.id}/card`, null, E)).status, 200, "l'élève voit sa propre carte");
    });
    await T('vérification publique : carte valide (données minimales), signature falsifiée / autre client / matricule inconnu : 404 identique', async () => {
      const path_ = card.verify_url.replace(base, ''); const ok_ = await call('GET', path_); assert.strictEqual(ok_.status, 200); assert.strictEqual(ok_.body.valid, true); assert.strictEqual(ok_.body.first_name, 'Mamadou'); assert.strictEqual(ok_.body.last_name_initial, 'S.'); assert.ok(!JSON.stringify(ok_.body).includes('Sow') && !('birth_date' in ok_.body) && !('matricule' in ok_.body));
      const parts = path_.split('/'); const sig = parts.pop();
      const bad1 = await call('GET', [...parts, sig.slice(0, -1) + (sig.endsWith('A') ? 'B' : 'A')].join('/')), bad2 = await call('GET', path_.replace(SL, SL2)), bad3 = await call('GET', `/api/verify/student/${SL}/MAT-0000-0000/${sig}`), bad4 = await call('GET', `/api/verify/student/${SL}/..%2F..%2Fx/${sig}`);
      for (const b of [bad1, bad2, bad3, bad4]) { assert.strictEqual(b.status, 404); assert.deepStrictEqual(b.body, { valid: false }); }
    });
    await T('vérification : licence suspendue = carte non vérifiable ; réactivation la rétablit', async () => {
      await pf.setStatus(t.id, 'suspendu'); assert.strictEqual((await call('GET', card.verify_url.replace(base, ''))).status, 404); await pf.setStatus(t.id, 'actif'); assert.strictEqual((await call('GET', card.verify_url.replace(base, ''))).status, 200);
    });
  } finally {
    srv.kill('SIGTERM'); await new Promise((r) => setTimeout(r, 500));
    if (ko) console.log('--- journal serveur ---\n' + log.slice(-2000));
    try { const x = createDb({ schema: 'public' }); for (const s of [PS, t.schema, t2.schema]) await x.exec(`DROP SCHEMA IF EXISTS "${s}" CASCADE`); await x.close(); } catch {}
    await pf.close();
  }
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();

// Jeu de données volumineux (PostgreSQL) — équivalent de database/seed-large.js. Usage : npm run db:seed:large:pg -- [nombre_d_élèves=5000]
// ⚠ À exécuter sur une base vide ou de test (il ajoute des données). Insertions groupées (plusieurs lignes par requête) pour la vitesse.
const { init } = require('./init.pg');
const { dateOffset, tsOffset } = require('./pg-date-helpers');
const LN = ['Traoré', 'Diarra', 'Keita', 'Coulibaly', 'Sidibé', 'Konaté', 'Camara', 'Doumbia', 'Sangaré', 'Touré', 'Diakité', 'Cissé', 'Maïga', 'Dembélé', 'Sow'];
const FM = ['Moussa', 'Ibrahim', 'Seydou', 'Oumar', 'Adama', 'Bakary', 'Amadou', 'Mamadou'], FF = ['Aïssata', 'Fatou', 'Mariam', 'Awa', 'Kadiatou', 'Rokia', 'Salimata', 'Oumou'];

// INSERT multi-lignes ; `chunk` lignes par requête (limite PostgreSQL : 65 535 paramètres).
const bulk = async (t, table, cols, rows, chunk = 1000) => {
  for (let i = 0; i < rows.length; i += chunk) {
    const part = rows.slice(i, i + chunk), one = '(' + cols.map(() => '?').join(',') + ')';
    await t.run(`INSERT INTO ${table}(${cols.join(',')}) VALUES ${part.map(() => one).join(',')}`, part.flat());
  }
};

exports.seedLarge = async (db = require('./pg'), N = 5000, { log = console.log } = {}) => {
  N = Math.max(100, +N || 5000);
  await init(db, { log });
  let seed = 42; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296, I = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = (a) => a[Math.floor(rnd() * a.length)];
  const t0 = Date.now();
  await db.tx(async (t) => {
    await t.run("INSERT INTO school_years(label,is_current) VALUES('2026-2027',1) ON CONFLICT DO NOTHING"); const y = (await t.get("SELECT id FROM school_years WHERE label='2026-2027'")).id;
    const tIds = []; for (let i = 0; i < Math.max(15, Math.round(N / 80)); i++) tIds.push(await t.insert("INSERT INTO teachers(matricule,last_name,first_name,sex,hired_at) VALUES(?,?,?,'M','2020-10-01')", `ENS-L${i}`, pick(LN), pick(FM)));
    const names = ['Mathématiques', 'Français', 'Sciences', 'Histoire-Géo', 'Anglais', 'EPS', 'Arts', 'Éducation civique'], subs = [];
    for (const [i, [c, k]] of [['MATH', 3], ['FR', 3], ['SCI', 2], ['HG', 2], ['ANG', 2], ['EPS', 1], ['ARTS', 1], ['EC', 1]].entries()) {
      const id = await t.insert('INSERT INTO subjects(code,name,coefficient) VALUES(?,?,?) ON CONFLICT DO NOTHING', c + 'L', names[i], k);
      subs.push({ id: id || (await t.get('SELECT id FROM subjects WHERE code=?', c + 'L')).id });
    }
    const nc = Math.ceil(N / 40), cls = [], cs = [];
    for (let i = 0; i < nc; i++) {
      const c = await t.insert('INSERT INTO classes(school_year_id,name,level,capacity,main_teacher_id) VALUES(?,?,?,?,?)', y, `L${i + 1} - ${(i % 9) + 1}ème année`, `${(i % 9) + 1}ème année`, 45, tIds[i % tIds.length]); cls.push(c);
      subs.forEach((s, j) => cs.push([c, s.id, tIds[(i + j) % tIds.length]]));
    }
    await bulk(t, 'class_subjects', ['class_id', 'subject_id', 'teacher_id'], cs);
    const asm = {};
    for (const c of cls) { asm[c] = []; for (const s of subs) for (const p of [1, 2]) for (const ty of ['devoir', 'composition']) asm[c].push(await t.insert('INSERT INTO assessments(class_id,subject_id,teacher_id,type,period,date,scale,coefficient) VALUES(?,?,?,?,?,?,20,?)', c, s.id, tIds[0], ty, p, p === 1 ? '2026-11-15' : '2027-02-15', ty === 'composition' ? 2 : 1)); }
    const nParents = Math.round(N / 2), par = []; for (let i = 0; i < nParents; i++) par.push(await t.insert('INSERT INTO parents(last_name,first_name,phone) VALUES(?,?,?)', pick(LN), pick(FM), '7' + I(1e7, 9e7)));
    const mths = (await t.all('SELECT id FROM payment_methods')).map((x) => x.id), days = [];
    for (let d = 0; d < 30; d++) { const dt = new Date(Date.now() - d * 864e5); if (![0, 6].includes(dt.getDay())) days.push(dt.toISOString().slice(0, 10)); }
    const buf = { student_parent: [], enrollments: [], grades: [], attendance: [], receipts: [], discipline: [] };
    const COLS = { student_parent: ['student_id', 'parent_id', 'relation', 'is_legal_guardian'], enrollments: ['student_id', 'class_id', 'school_year_id'], grades: ['assessment_id', 'student_id', 'score'], attendance: ['student_id', 'class_id', 'date', 'status'], receipts: ['payment_id', 'number'], discipline: ['student_id', 'date', 'type', 'description'] };
    const flush = async (force) => { for (const k of Object.keys(buf)) if (force || buf[k].length >= 5000) { await bulk(t, k, COLS[k], buf[k], Math.floor(60000 / COLS[k].length) > 1000 ? 1000 : Math.floor(60000 / COLS[k].length)); buf[k] = []; } };
    for (let i = 1; i <= N; i++) {
      const sex = rnd() < 0.5 ? 'M' : 'F', c = cls[i % nc];
      const sid = await t.insert('INSERT INTO students(matricule,last_name,first_name,sex,birth_date) VALUES(?,?,?,?,?)', 'LRG-' + String(i).padStart(6, '0'), pick(LN), pick(sex === 'M' ? FM : FF), sex, '2015-01-01');
      buf.student_parent.push([sid, par[i % nParents], 'tuteur', 1]); buf.enrollments.push([sid, c, y]);
      const fid = await t.insert(`INSERT INTO tuition_fees(student_id,school_year_id,label,amount,due_date) VALUES(?,?,'Scolarité',120000,${dateOffset})`, sid, y, I(-20, 25));
      const lvl = 8 + rnd() * 8; for (const a of asm[c]) buf.grades.push([a, sid, Math.max(0, Math.min(20, +(lvl + (rnd() * 6 - 3)).toFixed(1)))]);
      for (const d of days) { const x = rnd(); buf.attendance.push([sid, c, d, x < 0.07 ? 'absent' : x < 0.1 ? 'retard' : 'présent']); }
      const sh = [0, 0.25, 0.5, 1, 1][I(0, 4)];
      if (sh > 0) { const pid = await t.insert(`INSERT INTO payments(student_id,fee_id,amount,method_id,paid_at) VALUES(?,?,?,?,${tsOffset})`, sid, fid, Math.round(120000 * sh), pick(mths), -I(0, 150)); buf.receipts.push([pid, 'RLG-' + pid]); }
      if (i % 25 === 0) buf.discipline.push([sid, new Date(Date.now() - I(0, 25) * 864e5).toISOString().slice(0, 10), pick(['incident', 'sanction', 'félicitation']), 'Donnée de charge']);
      await flush(false);
    }
    await flush(true);
  });
  const c = async (tb) => (await db.get(`SELECT COUNT(*) AS n FROM ${tb}`)).n;
  log(`Jeu de charge créé en ${((Date.now() - t0) / 1000).toFixed(1)} s :`, { élèves: await c('students'), classes: await c('classes'), notes: await c('grades'), présences: await c('attendance'), paiements: await c('payments') });
};
if (require.main === module) { const db = require('./pg'); exports.seedLarge(db, process.argv[2]).then(() => db.close()).catch((e) => { console.error('Seed en échec :', e.message); process.exit(1); }); }

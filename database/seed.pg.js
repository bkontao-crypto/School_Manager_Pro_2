// Données de démonstration (PostgreSQL) — jeu de données de démonstration. Usage : npm run db:seed
const { init } = require('./init.pg');
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const LN = ['Traoré', 'Diarra', 'Keita', 'Coulibaly', 'Sidibé', 'Konaté', 'Camara', 'Doumbia', 'Sangaré', 'Touré'];
const FM = ['Moussa', 'Ibrahim', 'Seydou', 'Oumar', 'Adama'], FF = ['Aïssata', 'Fatou', 'Mariam', 'Awa', 'Kadiatou'];

exports.seed = async (db = require('./pg'), { log = console.log } = {}) => {
  await init(db, { log });
  if ((await db.get('SELECT COUNT(*) AS n FROM students')).n > 0) { log('La base contient déjà des élèves : seed ignoré.'); return false; }
  await db.tx(async (t) => {
    await t.run("INSERT INTO school_years(label,is_current) VALUES('2026-2027',1) ON CONFLICT DO NOTHING");
    const yid = (await t.get("SELECT id FROM school_years WHERE label='2026-2027'")).id;
    const teachers = [];
    for (let i = 1; i <= 15; i++) {
      const m = 'ENS-' + String(i).padStart(3, '0');
      await t.run("INSERT INTO teachers(matricule,last_name,first_name,sex,hired_at) VALUES(?,?,?,'M','2020-10-01') ON CONFLICT DO NOTHING", m, pick(LN), pick(FM));
      teachers.push((await t.get('SELECT id FROM teachers WHERE matricule=?', m)).id);
    }
    for (const s of [['MATH', 'Mathématiques', 3], ['FR', 'Français', 3], ['SCI', 'Sciences', 2], ['HG', 'Histoire-Géo', 2]])
      await t.run('INSERT INTO subjects(code,name,coefficient) VALUES(?,?,?) ON CONFLICT DO NOTHING', ...s);
    const classes = [];
    for (const [i, n] of ['1ère année', '2ème année', '3ème année', '4ème année', '5ème année'].entries()) {
      await t.run('INSERT INTO classes(school_year_id,name,level,capacity,main_teacher_id) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING', yid, n, n, 40, teachers[i]);
      classes.push((await t.get('SELECT id FROM classes WHERE school_year_id=? AND name=?', yid, n)).id);
    }
    const parents = [];
    for (let i = 0; i < 50; i++) parents.push(await t.insert('INSERT INTO parents(last_name,first_name,phone) VALUES(?,?,?)', pick(LN), pick(FM), '7' + Math.floor(1e7 + Math.random() * 9e7)));
    for (let i = 1; i <= 100; i++) {
      const sex = Math.random() < 0.5 ? 'M' : 'F';
      const sid = await t.insert('INSERT INTO students(matricule,last_name,first_name,sex,birth_date) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING', 'MAT-2026-' + String(i).padStart(4, '0'), pick(LN), pick(sex === 'M' ? FM : FF), sex, '2015-01-01');
      if (!sid) continue; // matricule déjà présent (équivalent de INSERT OR IGNORE + changes = 0)
      await t.run("INSERT INTO student_parent VALUES(?,?,'tuteur',1)", sid, parents[i % 50]);
      await t.run('INSERT INTO enrollments(student_id,class_id,school_year_id) VALUES(?,?,?)', sid, classes[i % 5], yid);
      await t.run("INSERT INTO tuition_fees(student_id,school_year_id,label,amount) VALUES(?,?,'Scolarité',120000)", sid, yid);
    }
  });
  log('Données de démonstration créées.');
  await require('./seed_activity.pg').seedActivity(db, { log });
  return true;
};
if (require.main === module) { const db = require('./pg'); exports.seed(db).then(() => db.close()).catch((e) => { console.error('Seed en échec :', e.message); process.exit(1); }); }

// Activité de démonstration (notes, présences, paiements, discipline) — équivalent de database/seed_activity.js.
const { dateOffset, tsOffset } = require('./pg-date-helpers');
const R = (a, b) => a + Math.random() * (b - a), I = (a, b) => Math.floor(R(a, b + 1));

exports.seedActivity = async (db = require('./pg'), { log = console.log } = {}) => {
  await db.tx(async (t) => {
    const y = (await t.get('SELECT id FROM school_years WHERE is_current=1')).id;
    const classes = await t.all('SELECT * FROM classes WHERE school_year_id=?', y), subs = await t.all('SELECT * FROM subjects');
    const T = (await t.all('SELECT id FROM teachers')).map((x) => x.id);
    for (const c of classes) {
      const studs = (await t.all('SELECT student_id FROM enrollments WHERE class_id=? AND active=1', c.id)).map((x) => x.student_id);
      const level = {}; studs.forEach((s) => { level[s] = R(8, 16); });
      for (const [i, s] of subs.entries()) {
        const teacher = T[(c.id + i) % T.length];
        await t.run('INSERT INTO class_subjects(class_id,subject_id,teacher_id) VALUES(?,?,?) ON CONFLICT DO NOTHING', c.id, s.id, teacher);
        for (const period of [1, 2]) for (const type of ['devoir', 'composition']) {
          const a = await t.insert('INSERT INTO assessments(class_id,subject_id,teacher_id,type,period,date,scale,coefficient,title) VALUES(?,?,?,?,?,?,20,?,?)', c.id, s.id, teacher, type, period, period === 1 ? '2026-11-15' : '2027-02-15', type === 'composition' ? 2 : 1, type + ' T' + period);
          for (const st of studs) await t.run('INSERT INTO grades(assessment_id,student_id,score) VALUES(?,?,?)', a, st, +Math.min(20, Math.max(0, level[st] + R(-3, 3) - (period === 2 && st % 7 === 0 ? 3 : 0))).toFixed(1));
        }
      }
      for (let d = 0; d < 25; d++) {
        const day = new Date(Date.now() - d * 864e5); if ([0, 6].includes(day.getDay())) continue; const ds = day.toISOString().slice(0, 10);
        for (const st of studs) { const x = Math.random(), status = x < 0.08 ? 'absent' : x < 0.12 ? 'retard' : x < 0.14 ? 'absence justifiée' : 'présent'; await t.run('INSERT INTO attendance(student_id,class_id,date,status) VALUES(?,?,?,?) ON CONFLICT DO NOTHING', st, c.id, ds, status); }
      }
    }
    const m = (await t.all('SELECT id FROM payment_methods')).map((x) => x.id);
    for (const f of await t.all('SELECT * FROM tuition_fees')) {
      const share = [0, 0.25, 0.5, 1, 1][I(0, 4)], net = f.amount - f.discount; let left = net * share;
      await t.run(`UPDATE tuition_fees SET due_date=${dateOffset} WHERE id=?`, I(-20, 25), f.id);
      while (left > 0) {
        const amt = Math.min(left, Math.max(5000, Math.round(net / 4 / 1000) * 1000));
        const id = await t.insert(`INSERT INTO payments(student_id,fee_id,amount,method_id,paid_at) VALUES(?,?,?,?,${tsOffset})`, f.student_id, f.id, amt, m[I(0, m.length - 1)], -I(0, 150));
        await t.run('INSERT INTO receipts(payment_id,number) VALUES(?,?)', id, 'REC-2026-' + String(id).padStart(6, '0')); left -= amt;
      }
    }
    const st = (await t.all('SELECT id FROM students')).map((x) => x.id);
    for (let i = 0; i < 12; i++) await t.run(`INSERT INTO discipline(student_id,date,type,description) VALUES(?,${dateOffset},?,?)`, st[I(0, st.length - 1)], -I(0, 25), ['incident', 'sanction', 'félicitation', 'avertissement'][I(0, 3)], 'Donnée de démonstration');
    await t.run("INSERT INTO school_years(label,period_mode) VALUES('2027-2028','trimestre') ON CONFLICT DO NOTHING");
    const y2 = (await t.get("SELECT id FROM school_years WHERE label='2027-2028'")).id;
    for (const c of classes) await t.run('INSERT INTO classes(school_year_id,name,level,capacity) VALUES(?,?,?,?) ON CONFLICT DO NOTHING', y2, c.name, c.level, 40);
    for (const tid of T) await t.run('INSERT INTO teacher_experience(teacher_id,school,position,class_taught,years,diplomas,specialties) VALUES(?,?,?,?,?,?,?)', tid, 'École ' + ['X', 'Y', 'Z'][I(0, 2)], 'Maître', ['1ère année', '3ème année', '5ème année'][I(0, 2)], I(2, 10), 'CAP / DEF', 'Enseignement fondamental');
  });
  log('Activité de démonstration créée (notes, présences, paiements, discipline).');
};
if (require.main === module) { const db = require('./pg'); exports.seedActivity(db).then(() => db.close()).catch((e) => { console.error('Seed en échec :', e.message); process.exit(1); }); }

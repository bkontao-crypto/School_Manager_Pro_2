// Test des jeux de données PostgreSQL (P3) sans serveur : un faux pool répond aux SELECT et compte les INSERT par table.
// Il passe par la vraie couche database/pg.js : nombre de paramètres et conversion des `?` sont donc réellement contrôlés.
const assert = require('assert');
const { createDb } = require('../database/pg');
const { seed } = require('../database/seed.pg'), { seedLarge } = require('../database/seed-large.pg');
let ok = 0, ko = 0; const T = async (name, fn) => { try { await fn(); ok++; console.log('  OK  ' + name); } catch (e) { ko++; console.log('  KO  ' + name + ' — ' + e.message); } };

function fakePool() {
  const rows = {}, seq = {}, nextId = (t) => (seq[t] = (seq[t] || 0) + 1);
  const count = (t) => rows[t] || 0;
  const answer = async (text, values) => {
    if (/^(BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE)/.test(text)) return { rows: [], rowCount: 0 };
    let m = /^INSERT INTO (\w+)\(?[^)]*\)?\s*VALUES\s*(.*?)(?: ON CONFLICT DO NOTHING)?(?: RETURNING id)?$/s.exec(text);
    if (/^INSERT INTO (\w+)/.test(text)) {
      const t = /^INSERT INTO (\w+)/.exec(text)[1], n = (text.match(/\([^()]*\$\d+[^()]*(\([^()]*\)[^()]*)*\)/g) || []).length || 1;
      const multi = /VALUES\s*\(.*\)\s*,\s*\(/s.test(text) ? (text.match(/\),\s*\(/g) || []).length + 1 : 1;
      rows[t] = count(t) + multi; return /RETURNING id/.test(text) ? { rows: [{ id: nextId(t) }], rowCount: 1 } : { rows: [], rowCount: multi };
    }
    if (/^UPDATE/.test(text)) return { rows: [], rowCount: 1 };
    if (/COUNT\(\*\) AS n FROM students/.test(text)) return { rows: [{ n: rows.students || 0 }], rowCount: 1 };
    if (/COUNT\(\*\)/.test(text)) return { rows: [{ n: 1 }], rowCount: 1 };
    if (/SELECT id FROM school_years/.test(text)) return { rows: [{ id: 1 }], rowCount: 1 };
    if (/SELECT id FROM (teachers|classes|subjects) WHERE/.test(text)) return { rows: [{ id: 3 }], rowCount: 1 };
    if (/SELECT \* FROM classes/.test(text)) return { rows: [1, 2, 3].map((id) => ({ id, name: 'C' + id, level: 'L' })), rowCount: 3 };
    if (/SELECT \* FROM subjects/.test(text)) return { rows: [1, 2, 3, 4].map((id) => ({ id })), rowCount: 4 };
    if (/SELECT id FROM (teachers|payment_methods|students)$/.test(text)) return { rows: [1, 2, 3, 4, 5].map((id) => ({ id })), rowCount: 5 };
    if (/FROM enrollments WHERE class_id/.test(text)) return { rows: [11, 12, 13, 14, 15].map((student_id) => ({ student_id })), rowCount: 5 };
    if (/SELECT \* FROM tuition_fees/.test(text)) return { rows: [1, 2, 3].map((id) => ({ id, student_id: id, amount: 120000, discount: 0 })), rowCount: 3 };
    if (/FROM users LIMIT 1/.test(text)) return { rows: [{ x: 1 }], rowCount: 1 };
    return { rows: [], rowCount: 0 };
  };
  const client = { query: answer, release() {} };
  return { rows, pool: { query: answer, connect: async () => client, end: async () => {} } };
}

(async () => {
  await T('seed : crée années, enseignants, matières, classes, parents, élèves, puis l\'activité', async () => {
    const f = fakePool(), db = createDb({ pool: f.pool }), msgs = [];
    assert.strictEqual(await seed(db, { log: (m) => msgs.push(m) }), true);
    assert.strictEqual(f.rows.parents, 50); assert.strictEqual(f.rows.students, 100); assert.strictEqual(f.rows.enrollments, 100 + 0); assert.ok(f.rows.tuition_fees === 100);
    assert.strictEqual(f.rows.grades, 3 * 4 * 4 * 5); assert.ok(f.rows.attendance > 0 && f.rows.payments > 0 && f.rows.receipts === f.rows.payments); assert.strictEqual(f.rows.discipline, 12); assert.strictEqual(f.rows.teacher_experience, 5);
    assert.ok(msgs.includes('Données de démonstration créées.') && msgs.some((m) => m.startsWith('Activité de démonstration')));
  });
  await T('seed : base déjà peuplée -> ignoré, rien n\'est inséré', async () => {
    const f = fakePool(); f.rows.students = 7; const msgs = [];
    assert.strictEqual(await seed(createDb({ pool: f.pool }), { log: (m) => msgs.push(m) }), false); assert.strictEqual(f.rows.parents, undefined); assert.ok(msgs.includes('La base contient déjà des élèves : seed ignoré.'));
  });
  await T('seed-large (100 élèves) : insertions groupées, mêmes proportions que la v1.0', async () => {
    const f = fakePool(), db = createDb({ pool: f.pool });
    await seedLarge(db, 100, { log: () => {} });
    assert.strictEqual(f.rows.students, 100); assert.strictEqual(f.rows.enrollments, 100); assert.strictEqual(f.rows.student_parent, 100); assert.strictEqual(f.rows.classes, 3);
    assert.strictEqual(f.rows.assessments, 3 * 8 * 2 * 2); assert.strictEqual(f.rows.grades, 100 * 32); assert.strictEqual(f.rows.class_subjects, 3 * 8); assert.strictEqual(f.rows.receipts, f.rows.payments); assert.strictEqual(f.rows.discipline, 4);
    assert.ok(f.rows.attendance >= 100 * 20);
  });
  console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
})();

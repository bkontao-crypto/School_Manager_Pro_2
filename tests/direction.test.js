// Indicateurs de direction (tableau de bord) : calculs vérifiés sans PostgreSQL, avec la base simulée du harnais de routes.
const assert = require('assert'), H = require('./helpers/route-harness');
const rows = (r) => ({ rows: r, rowCount: r.length });
const iso = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
let ok = 0, ko = 0;
const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (e) { ko++; console.log('  KO  ' + n + ' — ' + e.message); } };
const answers = [
  [/FROM school_years WHERE id=/, rows([{ id: 2, label: '2026-2027', start_date: '2026-09-01' }])],
  [/FROM school_years WHERE start_date</, rows([{ id: 1, label: '2025-2026' }])],
  [/COUNT\(DISTINCT student_id\)/, (t, v) => rows([{ n: v[0] === 2 ? 110 : 100 }])],
  [/substring\(registered_at/, rows([{ month: '2026-10', n: 5 }, { month: '2026-09', n: 20 }])],
  [/FROM students WHERE registered_at</, rows([{ n: 80 }])],
  [/SUM\(CASE WHEN avg>=10/, rows([{ ok: 70, mid: 20, low: 10 }])],
  [/GROUP BY c.id,c.name/, rows([{ id: 1, name: '3e A', total: 50, pres: 42 }])],
  [/FROM tuition_fees WHERE due_date IS NOT NULL/, rows([{ n: 12, amt: 900000 }])],
  [/FROM stock_items/, rows([{ name: 'Craie', unit: 'u', quantity: 0, min_threshold: 5, unit_cost: 100 }, { name: 'Papier', unit: 'rame', quantity: 3, min_threshold: 5, unit_cost: 2000 }, { name: 'Stylos', unit: 'u', quantity: 50, min_threshold: 10, unit_cost: null }])],
  [/FROM vehicles/, rows([{ label: 'Bus S-04', plate: 'A1', capacity: 30, status: 'actif', insurance_expiry: iso(-5), inspection_expiry: iso(10) }])],
  [/FROM transport_assignments/, rows([{ n: 24 }])],
  [/HAVING COUNT\(\*\)>=5\) x/, rows([{ n: 17 }])],
  [/HAVING COUNT\(\*\)>=3/, rows([{ student_id: 7 }, { student_id: 8 }])],
  [/WITH pp AS/, rows([{ id: 7 }, { id: 9 }])]];
(async () => {
  const { build } = require('../server/services/direction');
  const stats = { present: 90, absent: 10, late: 4, success_rate: 70, collected: 600, remaining: 200, debt: 250 }, AC = { class_performance: [{ name: '5e B', avg: 8.7 }] };
  await T('profil complet : académique, finance, stock, transport, alertes et priorités', async () => {
    H.setup(answers);
    const P = new Set(['finance.read', 'stock.read', 'transport.read']);
    const D = await build({ user: { perms: P }, yr: 2, stats, charts: { payments: [] }, AC });
    assert.strictEqual(D.academic.growth.pct, 10); assert.deepStrictEqual(D.academic.enroll_series.map((x) => x.total), [100, 105]);
    assert.deepStrictEqual(D.academic.results, { ok: 70, mid: 20, low: 10 });
    assert.deepStrictEqual(D.academic.watch_classes.map((c) => c.name), ['3e A', '5e B']);
    assert.strictEqual(D.finance.recovery, 75); assert.strictEqual(D.finance.overdue, 12);
    assert.deepStrictEqual([D.stock.normal, D.stock.low, D.stock.rupture, D.stock.availability], [1, 1, 1, 33.3]);
    assert.strictEqual(D.transport.docs_expired, 1); assert.strictEqual(D.transport.occupancy, 80);
    assert.deepStrictEqual(D.alerts, { absences5: 17, dropout: 1, overdue: 12, restock: 2 });
    assert.strictEqual(D.priorities[0].level, 'urgent'); assert.ok(D.health.score > 0);
  });
  await T('sans droits logistique ni finance : ces blocs sont absents et aucune requête les concernant n’est émise', async () => {
    const log = H.setup(answers);
    const D = await build({ user: { perms: new Set(['dashboard.read']) }, yr: 2, stats: { ...stats, collected: undefined }, charts: {}, AC });
    for (const k of ['finance', 'stock', 'equipment', 'transport', 'hr']) assert.strictEqual(D[k], undefined, k);
    assert.ok(!log.some(([s]) => /stock_items|vehicles|tuition_fees|payments/.test(s)));
    assert.strictEqual(D.alerts.overdue, null);
  });
  await T('une erreur sur un bloc n’empêche pas les autres', async () => {
    H.setup([[/FROM stock_items/, H.pgError('42P01', 'relation absente')], ...answers]);
    const D = await build({ user: { perms: new Set(['stock.read']) }, yr: 2, stats, charts: {}, AC });
    assert.strictEqual(D.stock, null); assert.ok(D.academic);
  });
  console.log(`\n${ok} réussis, ${ko} échoué(s)`); process.exit(ko ? 1 : 0);
})();

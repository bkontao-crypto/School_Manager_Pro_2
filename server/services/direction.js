// Indicateurs de direction : consolidation académique, financière et opérationnelle pour le tableau de bord (« Centre de pilotage »).
// Chaque bloc est facultatif : il n'est calculé que si le profil possède le droit de lecture du module concerné,
// et une erreur sur un bloc (table absente sur une ancienne base, par exemple) n'empêche pas les autres.
// Aucune valeur n'est inventée : un indicateur sans donnée est renvoyé à null et l'écran l'affiche comme « — ».
const db = require('../../database/pg'), { memo } = require('./cache'), L = require('./logistics-calc');

const AVG = `SELECT g.student_id,SUM(g.score*1.0/a.scale*20*a.coefficient*s.coefficient)/NULLIF(SUM(a.coefficient*s.coefficient),0) avg FROM grades g JOIN assessments a ON a.id=g.assessment_id JOIN subjects s ON s.id=a.subject_id GROUP BY g.student_id`;
const PAID = `SELECT student_id,SUM(amount) paid FROM payments WHERE cancelled=0 GROUP BY student_id`;
const DROP_ALL = `WITH pp AS (SELECT g.student_id,a.period,AVG(g.score*20.0/a.scale) avg FROM grades g JOIN assessments a ON a.id=g.assessment_id GROUP BY g.student_id,a.period)
 SELECT s.id FROM pp p2 JOIN pp p1 ON p1.student_id=p2.student_id AND p1.period=p2.period-1 JOIN students s ON s.id=p2.student_id
 WHERE p2.period=(SELECT MAX(period) FROM pp WHERE student_id=p2.student_id) AND p1.avg-p2.avg>=2`;
const LAST30 = `a.date::date>=CURRENT_DATE-INTERVAL '30 days'`;

const num = (v) => +v || 0;
const r1 = (v) => Math.round(num(v) * 10) / 10;
const pct = (a, b) => (num(b) > 0 ? r1((100 * num(a)) / num(b)) : null);
const pl = (n, s, p = s + 's') => `${n} ${n > 1 ? p : s}`;
const today = () => new Date().toISOString().slice(0, 10);
const safe = async (fn) => { try { return await fn(); } catch (e) { console.error('[direction]', e.message); return null; } };
const ORDER = { urgent: 0, todo: 1, planned: 2, info: 3 };

// ---------- académique ----------
async function academic(yr, AC) {
  const y = await db.get('SELECT id,label,start_date FROM school_years WHERE id=?', yr);
  const prev = y && y.start_date ? await db.get('SELECT id,label FROM school_years WHERE start_date<? ORDER BY start_date DESC LIMIT 1', y.start_date) : null;
  const cnt = async (id) => num((await db.get('SELECT COUNT(DISTINCT student_id) n FROM enrollments WHERE school_year_id=?', id))?.n);
  const current = await cnt(yr), previous = prev ? await cnt(prev.id) : 0;
  const growth = prev && previous > 0 ? { pct: r1((100 * (current - previous)) / previous), previous_label: prev.label, current, previous } : null;

  const months = (await db.all('SELECT substring(registered_at,1,7) AS month,COUNT(*) n FROM students GROUP BY month ORDER BY month DESC LIMIT 12')).reverse();
  let acc = months.length ? num((await db.get('SELECT COUNT(*) n FROM students WHERE registered_at<?', months[0].month + '-01'))?.n) : 0;
  const series = months.map((m) => ({ month: m.month, n: num(m.n), total: (acc += num(m.n)) }));

  const rs = (await memo('acad', 'dir-results|' + yr, () => db.get(`SELECT COALESCE(SUM(CASE WHEN avg>=10 THEN 1 ELSE 0 END),0) ok,COALESCE(SUM(CASE WHEN avg>=8 AND avg<10 THEN 1 ELSE 0 END),0) mid,COALESCE(SUM(CASE WHEN avg<8 THEN 1 ELSE 0 END),0) low FROM (${AVG}) v WHERE student_id IN (SELECT id FROM students WHERE status='actif')`))) || {};
  const results = { ok: num(rs.ok), mid: num(rs.mid), low: num(rs.low) };

  const levels = (await db.all(`SELECT c.level,COUNT(*) total,SUM(CASE WHEN a.status IN('présent','retard') THEN 1 ELSE 0 END) pres FROM attendance a JOIN enrollments e ON e.student_id=a.student_id AND e.active=1 JOIN classes c ON c.id=e.class_id AND c.school_year_id=? WHERE ${LAST30} GROUP BY c.level ORDER BY c.level`, yr))
    .map((l) => ({ level: l.level, rate: pct(l.pres, l.total), marks: num(l.total) }));

  const ca = await db.all(`SELECT c.id,c.name,COUNT(*) total,SUM(CASE WHEN a.status IN('présent','retard') THEN 1 ELSE 0 END) pres FROM attendance a JOIN enrollments e ON e.student_id=a.student_id AND e.active=1 JOIN classes c ON c.id=e.class_id AND c.school_year_id=? AND c.archived=0 WHERE ${LAST30} GROUP BY c.id,c.name HAVING COUNT(*)>=10`, yr);
  const watch = [];
  for (const c of ca) { const rate = pct(c.pres, c.total); if (rate != null && rate < 90) watch.push({ name: c.name, kind: 'assiduité', value: rate + ' %', pct: rate, level: rate < 85 ? 'red' : 'orange' }); }
  for (const c of (AC && AC.class_performance) || []) { const a = c.avg == null ? null : num(c.avg); if (a != null && a < 10) watch.push({ name: c.name, kind: 'moyenne', value: a + ' / 20', pct: Math.round((a / 20) * 100), level: a < 8 ? 'red' : 'orange' }); }
  watch.sort((a, b) => (a.level === b.level ? a.pct - b.pct : a.level === 'red' ? -1 : 1));
  return { year: y ? { id: y.id, label: y.label } : null, growth, enroll_series: series, results, attendance_levels: levels, watch_classes: watch.slice(0, 5), watch_total: watch.length };
}

// ---------- ressources humaines ----------
async function hr() {
  const t = await db.all("SELECT COALESCE(NULLIF(contract_type,''),'Non renseigné') k,COUNT(*) n FROM teachers WHERE archived=0 GROUP BY 1 ORDER BY 2 DESC");
  const staff = num((await db.get('SELECT COUNT(*) n FROM users WHERE active=1 AND teacher_id IS NULL AND parent_id IS NULL AND student_id IS NULL'))?.n);
  const teachers = t.reduce((a, x) => a + num(x.n), 0);
  return { teachers, staff_accounts: staff, total: teachers + staff, contracts: t.map((x) => ({ name: x.k, n: num(x.n) })) };
}

// ---------- finance ----------
async function finance(user, yr, stats, charts) {
  const billed = num(stats.collected) + num(stats.remaining);
  const od = await db.get(`SELECT COUNT(*) n,COALESCE(SUM(rem),0) amt FROM (SELECT t.due_total-COALESCE(p.paid,0) rem FROM (SELECT student_id,SUM(amount-discount) due_total FROM tuition_fees WHERE due_date IS NOT NULL AND due_date::date<=CURRENT_DATE-INTERVAL '30 days' GROUP BY student_id) t LEFT JOIN (${PAID}) p ON p.student_id=t.student_id) x WHERE rem>0`);
  const out = { billed, collected: num(stats.collected), remaining: num(stats.debt), recovery: pct(stats.collected, billed), overdue: num(od?.n), overdue_amount: num(od?.amt), cashflow: null, budget_total: null, expenses_total: null, expenses_pending: null };
  const exp = user.perms.has('expenses.read') ? await db.all("SELECT substring(date,1,7) AS month,SUM(amount) total FROM expenses WHERE status='validée' AND school_year_id=? GROUP BY month ORDER BY month DESC LIMIT 12", yr) : null;
  const pay = (charts && charts.payments) || [], em = new Map((exp || []).map((e) => [e.month, num(e.total)]));
  const months = [...new Set([...pay.map((p) => p.month), ...em.keys()])].sort().slice(-6);
  if (months.length) { const pm = new Map(pay.map((p) => [p.month, num(p.total)])); out.cashflow = months.map((m) => ({ month: m, in: pm.get(m) || 0, out: em.get(m) || 0 })); out.cashflow_has_expenses = !!exp; }
  if (user.perms.has('expenses.read')) {
    out.expenses_total = num((await db.get("SELECT COALESCE(SUM(amount),0) n FROM expenses WHERE status='validée' AND school_year_id=?", yr))?.n);
    out.expenses_pending = num((await db.get("SELECT COUNT(*) n FROM expenses WHERE status='en attente' AND school_year_id=?", yr))?.n);
  }
  if (user.perms.has('budgets.read')) out.budget_total = num((await db.get('SELECT COALESCE(SUM(amount),0) n FROM budgets WHERE school_year_id=?', yr))?.n);
  return out;
}

// ---------- stock ----------
async function stock() {
  const it = await db.all('SELECT name,unit,quantity,min_threshold,unit_cost FROM stock_items WHERE active=1');
  const q = (i) => num(i.quantity), m = (i) => num(i.min_threshold);
  const rupture = it.filter((i) => q(i) <= 0), low = it.filter((i) => q(i) > 0 && q(i) <= m(i));
  const normal = it.length - rupture.length - low.length;
  const critical = [...rupture, ...low].slice(0, 5).map((i) => ({ name: i.name, unit: i.unit, quantity: q(i), min_threshold: m(i) }));
  return { total: it.length, normal, low: low.length, rupture: rupture.length, availability: pct(normal, it.length), value: L.valuation(it.map((i) => ({ unit_cost: i.unit_cost == null ? null : num(i.unit_cost), quantity: q(i) }))), critical };
}

// ---------- équipements ----------
async function equipment(user) {
  const eq = await db.all("SELECT status,maintenance_interval_days,last_maintenance_on FROM equipment WHERE status<>'réformé'");
  const t = today(), by = (s) => eq.filter((e) => e.status === s).length;
  const overdue = eq.filter((e) => e.status === 'en service' && L.dueStatus(L.nextDue(e.last_maintenance_on, e.maintenance_interval_days && num(e.maintenance_interval_days)), t) === 'en retard').length;
  const out = { total: eq.length, operational: by('en service'), maintenance: by('en maintenance'), broken: by('en panne'), maintenance_overdue: overdue, open_orders: null };
  if (user.perms.has('maintenance.read')) out.open_orders = num((await db.get("SELECT COUNT(*) n FROM maintenance_orders WHERE status IN('ouverte','en cours')"))?.n);
  return out;
}

// ---------- transport ----------
async function transport() {
  const v = await db.all('SELECT label,plate,capacity,status,insurance_expiry,inspection_expiry FROM vehicles');
  const drv = await db.all('SELECT full_name,license_expiry FROM drivers WHERE active=1');
  const routes = num((await db.get('SELECT COUNT(*) n FROM transport_routes WHERE active=1'))?.n);
  const assigned = num((await db.get('SELECT COUNT(*) n FROM transport_assignments WHERE active=1'))?.n);
  const t = today(), docs = [];
  const chk = (who, what, date, fem = true) => { const s = L.expiryStatus(date, t, 30); if (s === 'expiré' || s === 'bientôt') docs.push({ text: `${who} · ${what} ${s === 'expiré' ? (fem ? 'expirée' : 'expiré') : 'à renouveler'}`, expired: s === 'expiré' }); };
  for (const x of v) { chk(x.label || x.plate, 'assurance', x.insurance_expiry); chk(x.label || x.plate, 'visite technique', x.inspection_expiry); }
  for (const d of drv) chk(d.full_name, 'permis', d.license_expiry, false);
  const active = v.filter((x) => x.status === 'actif');
  const capacity = active.reduce((a, x) => a + num(x.capacity), 0);
  return { vehicles: v.length, active: active.length, maintenance: v.filter((x) => x.status === 'en maintenance').length, out_of_service: v.filter((x) => x.status === 'hors service').length, routes, students: assigned, capacity, occupancy: pct(assigned, capacity), docs_expired: docs.filter((d) => d.expired).length, docs_soon: docs.filter((d) => !d.expired).length, docs: docs.slice(0, 4) };
}

// ---------- alertes, priorités et indice ----------
async function risks() {
  const abs5 = num((await db.get(`SELECT COUNT(*) n FROM (SELECT a.student_id FROM attendance a JOIN students s ON s.id=a.student_id WHERE a.status='absent' AND ${LAST30} GROUP BY a.student_id HAVING COUNT(*)>=5) x`))?.n);
  const abs3 = new Set((await db.all(`SELECT a.student_id FROM attendance a WHERE a.status='absent' AND ${LAST30} GROUP BY a.student_id HAVING COUNT(*)>=3`)).map((x) => x.student_id));
  const dropAll = await memo('acad', 'dir-dropall', () => db.all(DROP_ALL));
  return { absences5: abs5, dropout: (dropAll || []).filter((d) => abs3.has(d.id)).length };
}

function priorities(D) {
  const P = [], f = D.finance, s = D.stock, e = D.equipment, t = D.transport, a = D.alerts || {};
  if (f && f.overdue > 0) P.push({ title: 'Relance des impayés', detail: `${pl(f.overdue, 'dossier échu', 'dossiers échus')} depuis plus de 30 jours`, owner: 'Comptabilité', delay: 'Cette semaine', level: 'urgent' });
  if (f && f.expenses_pending > 0) P.push({ title: 'Valider les dépenses en attente', detail: `${pl(f.expenses_pending, 'dépense')} à décider`, owner: 'Direction', delay: 'Cette semaine', level: 'todo' });
  if (s && (s.rupture > 0 || s.low > 0)) P.push({ title: 'Réapprovisionner le stock', detail: `${pl(s.rupture, 'référence')} en rupture · ${s.low} sous le seuil`, owner: 'Économat / Magasin', delay: s.rupture > 0 ? 'Sous 3 jours' : 'Sous 7 jours', level: s.rupture > 0 ? 'urgent' : 'todo' });
  for (const c of (D.academic?.watch_classes || []).slice(0, 2)) P.push({ title: `Accompagnement ${c.name}`, detail: `${c.kind === 'moyenne' ? 'Moyenne de classe' : 'Assiduité (30 j)'} : ${c.value}`, owner: 'Direction des études', delay: 'Sous 7 jours', level: c.level === 'red' ? 'urgent' : 'todo' });
  if (a.dropout > 0) P.push({ title: 'Plan anti-décrochage', detail: `${pl(a.dropout, 'élève')} cumulant baisse de résultats et absences`, owner: 'Direction des études', delay: 'Sous 7 jours', level: 'todo' });
  if (a.absences5 > 0) P.push({ title: 'Suivi des absences répétées', detail: `${pl(a.absences5, 'élève')} avec 5 absences ou plus (30 j)`, owner: 'Vie scolaire', delay: 'Cette semaine', level: 'todo' });
  if (e && e.maintenance_overdue > 0) P.push({ title: 'Maintenance préventive en retard', detail: `${pl(e.maintenance_overdue, 'équipement')} à entretenir`, owner: 'Maintenance', delay: 'Sous 7 jours', level: 'todo' });
  if (t && t.docs_expired > 0) P.push({ title: 'Documents de transport expirés', detail: t.docs.filter((d) => d.expired)[0]?.text || pl(t.docs_expired, 'document'), owner: 'Logistique', delay: 'Immédiat', level: 'urgent' });
  else if (t && t.docs_soon > 0) P.push({ title: 'Renouveler les documents de transport', detail: `${pl(t.docs_soon, 'échéance')} dans les 30 jours`, owner: 'Logistique', delay: 'Ce mois-ci', level: 'planned' });
  return P.sort((x, y) => ORDER[x.level] - ORDER[y.level]).slice(0, 7);
}

// Indice global : moyenne simple des indicateurs disponibles, tous exprimés de 0 à 100.
function health(stats, D) {
  const marked = num(stats.present) + num(stats.absent), c = [];
  if (marked > 0) c.push({ key: 'presence', label: 'Présence du jour', value: pct(stats.present, marked) });
  if (stats.success_rate != null) c.push({ key: 'success', label: 'Réussite académique', value: num(stats.success_rate) });
  if (D.finance && D.finance.recovery != null) c.push({ key: 'recovery', label: 'Recouvrement', value: D.finance.recovery });
  if (D.stock && D.stock.availability != null) c.push({ key: 'stock', label: 'Disponibilité du stock', value: D.stock.availability });
  if (D.equipment && D.equipment.total > 0) c.push({ key: 'equipment', label: 'Équipements opérationnels', value: pct(D.equipment.operational, D.equipment.total) });
  return c.length ? { score: r1(c.reduce((a, x) => a + x.value, 0) / c.length), components: c } : null;
}

exports.build = ({ user, yr, stats, charts, AC }) => {
  const P = user.perms, flags = ['finance.read', 'expenses.read', 'budgets.read', 'teachers.read', 'stock.read', 'equipment.read', 'maintenance.read', 'transport.read'].map((c) => (P.has(c) ? 1 : 0)).join('');
  return memo('all', `direction|${yr}|${today()}|${flags}`, async () => {
    const D = {};
    D.academic = await safe(() => academic(yr, AC));
    D.alerts = await safe(risks);
    if (P.has('teachers.read')) D.hr = await safe(hr);
    if (P.has('finance.read') && stats.collected != null) D.finance = await safe(() => finance(user, yr, stats, charts));
    if (P.has('stock.read')) D.stock = await safe(stock);
    if (P.has('equipment.read')) D.equipment = await safe(() => equipment(user));
    if (P.has('transport.read')) D.transport = await safe(transport);
    if (D.alerts) { D.alerts.overdue = D.finance ? D.finance.overdue : null; D.alerts.restock = D.stock ? D.stock.low + D.stock.rupture : null; }
    D.priorities = priorities(D);
    D.health = health(stats, D);
    return D;
  });
};

// Phase 16 — règles pures : cantine (éligibilité, facturation), tickets d'assistance (états, échéances), réunions (conflits, présences).
const E = (status, message) => Object.assign(new Error(message), { status });
const ms = (d) => Date.parse(String(d).slice(0, 10) + 'T00:00:00Z');
exports.weekday = (day) => new Date(ms(day)).getUTCDay();
exports.cleanDays = (v) => { const a = (Array.isArray(v) ? v : String(v ?? '').split(',')).map((x) => (x === '' || x === null ? NaN : +x)); if (!a.length || a.some((x) => !Number.isInteger(x) || x < 0 || x > 6) || new Set(a).size !== a.length) throw E(400, 'Jours invalides (0 = dimanche … 6 = samedi)'); return a.sort(); };
// ---- cantine
// Un repas peut être servi si : abonnement actif, jour dans la période, jour de la semaine prévu par la formule ; pas déjà servi ce jour-là.
exports.canServe = (sub, plan, day, already) => {
  if (!sub) return { ok: false, reason: 'Aucun abonnement' }; if (sub.status !== 'actif') return { ok: false, reason: 'Abonnement suspendu ou terminé'};
  if (day < sub.start_date || (sub.end_date && day > sub.end_date)) return { ok: false, reason: 'Hors de la période d\'abonnement' };
  if (!plan.days.split(',').map(Number).includes(exports.weekday(day))) return { ok: false, reason: 'Jour non prévu par la formule' }; if (already) return { ok: false, reason: 'Repas déjà servi ce jour' }; return { ok: true };
};
// Facture du mois : forfait mensuel si > 0, sinon repas servis × prix du repas.
exports.billing = (plan, meals) => { const m = plan.price_month > 0 ? plan.price_month : 0, p = m > 0 ? 0 : meals * plan.price_meal; return { meals, amount: Math.round(m + p), basis: m > 0 ? 'forfait' : 'repas' }; };
exports.cleanPlan = (b) => { const code = String(b.code ?? '').trim().toUpperCase(), name = String(b.name ?? '').trim(), pm = Number(b.price_month ?? 0), pp = Number(b.price_meal ?? 0);
  if (!/^[A-Z][A-Z0-9_]{1,14}$/.test(code)) throw E(400, 'Code : 2 à 15 caractères (lettres, chiffres, _)'); if (!name || name.length > 80) throw E(400, 'Libellé : 1 à 80 caractères');
  if (!(Number.isFinite(pm) && pm >= 0 && pm <= 1e9) || !(Number.isFinite(pp) && pp >= 0 && pp <= 1e9)) throw E(400, 'Prix invalide'); if (pm === 0 && pp === 0) throw E(400, 'Indiquez un forfait mensuel ou un prix par repas');
  return { code, name, price_month: pm, price_meal: pp, days: exports.cleanDays(b.days ?? '1,2,3,4,5').join(',') }; };
// ---- tickets d'assistance : états, qui peut faire quoi, échéance selon la priorité
exports.SLA_HOURS = { urgente: 4, haute: 24, normale: 72, basse: 168 };
exports.dueAt = (createdAt, priority) => new Date(Date.parse(createdAt.replace(' ', 'T') + 'Z') + exports.SLA_HOURS[priority] * 36e5).toISOString().slice(0, 19).replace('T', ' ');
const NEXT = { ouvert: ['en_cours', 'résolu'], en_cours: ['résolu', 'ouvert'], résolu: ['clos', 'ouvert'], clos: [] };
// `actor` : 'handler' (droit de validation : traite et clôt) ou 'requester' (rouvre un ticket résolu ; ne clôt qu'après résolution).
exports.canTransition = (from, to, actor) => {
  if (!NEXT[from] || !NEXT[from].includes(to)) return { ok: false, reason: `Passage impossible de « ${from} » à « ${to} »` };
  if (actor === 'handler') return { ok: true }; if (from === 'résolu' && (to === 'ouvert' || to === 'clos')) return { ok: true };
  return { ok: false, reason: 'Réservé au service d\'assistance' };
};
exports.isOverdue = (t, now) => t.status !== 'résolu' && t.status !== 'clos' && String(now) > String(t.due_at);
// ---- réunions
exports.overlap = (a, b) => a.starts_at < b.ends_at && b.starts_at < a.ends_at;
exports.cleanSlot = (s, e) => { const f = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/; if (!f.test(String(s)) || !f.test(String(e))) throw E(400, 'Horaires invalides (AAAA-MM-JJ HH:MM)'); const n = (x) => { const t = String(x).replace('T', ' '); return (t.length === 16 ? t + ':00' : t); }; const a = n(s), b = n(e); if (isNaN(Date.parse(a.replace(' ', 'T') + 'Z')) || isNaN(Date.parse(b.replace(' ', 'T') + 'Z'))) throw E(400, 'Horaires invalides'); if (b <= a) throw E(400, 'La fin doit suivre le début'); if (Date.parse(b.replace(' ', 'T') + 'Z') - Date.parse(a.replace(' ', 'T') + 'Z') > 12 * 36e5) throw E(400, 'Une réunion dure 12 heures au plus'); return { starts_at: a, ends_at: b }; };
exports.attendanceStats = (rows) => { const c = { invité: 0, présent: 0, excusé: 0, absent: 0 }; for (const r of rows) c[r.attendance]++; const answered = c.présent + c.excusé + c.absent; return { ...c, total: rows.length, rate: answered ? Math.round(c.présent / answered * 100) : null }; };

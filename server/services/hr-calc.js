// Phase 16 (RH) — règles pures : jours ouvrés, congés (droits, soldes, chevauchements), paie paramétrable. Sans base, sans horloge implicite.
const E = (status, message) => Object.assign(new Error(message), { status });
const DAY = 864e5, ms = (d) => Date.parse(d + 'T00:00:00Z');
exports.isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s)) && new Date(String(s) + 'T00:00:00Z').toISOString().slice(0, 10) === String(s);
exports.cleanDate = (v, label = 'Date') => { if (!exports.isDate(v)) throw E(400, `${label} invalide (AAAA-MM-JJ)`); return String(v); };
exports.cleanWorkDays = (v) => { const a = (Array.isArray(v) ? v : String(v ?? '').split(',')).map((x) => (x === '' || x === null || (typeof x === 'string' && x.trim() === '') ? NaN : +x)); if (!a.length || a.some((x) => !Number.isInteger(x) || x < 0 || x > 6) || new Set(a).size !== a.length) throw E(400, 'Jours ouvrés invalides (0 = dimanche … 6 = samedi)'); return a.sort(); };
// Jours ouvrés d'une période (bornes incluses) : jours de travail de la semaine, hors jours fériés (`holidays` : Set « AAAA-MM-JJ »).
exports.workingDays = (start, end, workDays, holidays = new Set()) => { let n = 0; for (let t = ms(start); t <= ms(end); t += DAY) { const d = new Date(t); if (workDays.includes(d.getUTCDay()) && !holidays.has(d.toISOString().slice(0, 10))) n++; } return n; };
// Période de congé : bornes cohérentes, dans une même année civile, durée ouvrée > 0 (une demande à cheval sur deux années se scinde).
exports.leaveDays = (start, end, workDays, holidays) => {
  exports.cleanDate(start, 'Début'); exports.cleanDate(end, 'Fin'); if (end < start) throw E(400, 'La fin précède le début'); if (start.slice(0, 4) !== end.slice(0, 4)) throw E(400, 'Une demande ne peut pas chevaucher deux années : scindez-la');
  const n = exports.workingDays(start, end, workDays, holidays); if (n <= 0) throw E(400, 'Cette période ne contient aucun jour ouvré'); return n;
};
exports.overlaps = (a, b) => a.start_date <= b.end_date && b.start_date <= a.end_date;
// Droit annuel proratisé l'année d'embauche : mois entiers à partir du mois d'embauche inclus, arrondi au demi-jour ; départ en cours d'année non proratisé (à confirmer).
exports.entitlement = (annual, hiredAt, year) => { if (!hiredAt || +hiredAt.slice(0, 4) < year) return annual; if (+hiredAt.slice(0, 4) > year) return 0; return Math.round((annual * (13 - +hiredAt.slice(5, 7)) / 12) * 2) / 2; };
exports.balance = (entitled, approved, pending) => ({ entitled, taken: approved, pending, remaining: Math.round((entitled - approved) * 100) / 100, available: Math.round((entitled - approved - pending) * 100) / 100 });
// Double autorisation : celui qui valide n'est ni le demandeur ni (pour la paie) celui qui a calculé.
exports.canDecide = (deciderId, requestedBy) => (requestedBy != null && deciderId === requestedBy ? { ok: false, reason: 'Vous ne pouvez pas valider votre propre demande' } : { ok: true });
exports.canValidateRun = (run, userId) => run.status !== 'calculé' ? { ok: false, reason: 'Seule une campagne calculée peut être validée' } : run.calculated_by === userId ? { ok: false, reason: 'La validation doit être faite par une autre personne que celle qui a calculé la paie' } : { ok: true };

// ---- paie paramétrable : rubriques (gain / retenue ; fixe, % du salaire de base, % du brut), ordre de calcul, arrondi.
exports.cleanComponent = (b) => {
  const code = String(b.code ?? '').trim().toUpperCase(), name = String(b.name ?? '').trim(), value = Number(b.value), position = b.position == null ? 100 : Number(b.position);
  if (!/^[A-Z][A-Z0-9_]{1,19}$/.test(code)) throw E(400, 'Code : 2 à 20 caractères (lettres, chiffres, _), commençant par une lettre'); if (!name || name.length > 80) throw E(400, 'Libellé : 1 à 80 caractères');
  if (!['gain', 'retenue'].includes(b.kind)) throw E(400, 'Nature : gain ou retenue'); if (!['fixe', 'pourcent_base', 'pourcent_brut'].includes(b.calc)) throw E(400, 'Mode de calcul inconnu');
  if (b.kind === 'gain' && b.calc === 'pourcent_brut') throw E(400, 'Un gain ne peut pas être un pourcentage du brut'); if (!(Number.isFinite(value) && value >= 0 && value <= 1e9) || (b.calc !== 'fixe' && value > 100)) throw E(400, 'Valeur invalide (pourcentage : 0 à 100)');
  if (!Number.isInteger(position) || position < 0 || position > 9999) throw E(400, 'Ordre invalide'); return { code, name, kind: b.kind, calc: b.calc, value, position };
};
const round = (x, d) => { const f = 10 ** d; return Math.round((x + Number.EPSILON) * f) / f; };
// Déduction automatique d'un congé sans solde : jours non payés × (base ÷ jours ouvrés du mois).
exports.unpaidDeduction = (base, unpaidDays, workDaysInMonth) => (unpaidDays > 0 && workDaysInMonth > 0 ? base * Math.min(unpaidDays, workDaysInMonth) / workDaysInMonth : 0);
// Bulletin : base + gains = brut ; retenues (fixes, % de la base, % du brut) ; net = brut − retenues. `components` : rubriques actives affectées à l'employé (valeur individuelle déjà appliquée).
exports.computeSlip = ({ base, components, unpaidDays = 0, workDaysInMonth = 0, decimals = 0 }) => {
  const lines = [], warnings = [], sorted = [...components].sort((a, b) => a.position - b.position || String(a.code).localeCompare(b.code));
  lines.push({ code: 'BASE', name: 'Salaire de base', kind: 'base', amount: round(base, decimals) });
  let gross = round(base, decimals);
  for (const c of sorted.filter((x) => x.kind === 'gain')) { const a = round(c.calc === 'fixe' ? c.value : base * c.value / 100, decimals); lines.push({ code: c.code, name: c.name, kind: 'gain', amount: a }); gross = round(gross + a, decimals); }
  let ded = 0;
  const un = round(exports.unpaidDeduction(base, unpaidDays, workDaysInMonth), decimals); if (un > 0) { lines.push({ code: 'CSS', name: `Congé sans solde (${unpaidDays} j)`, kind: 'retenue', amount: un }); ded = round(ded + un, decimals); }
  for (const c of sorted.filter((x) => x.kind === 'retenue')) { const a = round(c.calc === 'fixe' ? c.value : (c.calc === 'pourcent_base' ? base : gross) * c.value / 100, decimals); lines.push({ code: c.code, name: c.name, kind: 'retenue', amount: a }); ded = round(ded + a, decimals); }
  let net = round(gross - ded, decimals); if (net < 0) { warnings.push('Net négatif : les retenues dépassent le brut'); net = 0; } if (base === 0) warnings.push('Salaire de base nul');
  return { base: round(base, decimals), gross, deductions: round(Math.min(ded, gross), decimals), net, lines, warnings };
};
// Base d'un salarié payé à l'heure : taux horaire (stocké dans base_salary) × heures du mois.
exports.hourlyBase = (rate, hours) => { const h = Number(hours); if (!(Number.isFinite(h) && h >= 0 && h <= 744)) throw E(400, 'Heures invalides (0 à 744)'); return rate * h; };
exports.cleanPeriod = (p) => { if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(p))) throw E(400, 'Période invalide (AAAA-MM)'); return String(p); };
exports.monthBounds = (period) => { const [y, m] = period.split('-').map(Number); return { start: `${period}-01`, end: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) }; };
exports.contractCovers = (c, period) => { const { start, end } = exports.monthBounds(period); return c.status === 'actif' && c.start_date <= end && (!c.end_date || c.end_date >= start); };

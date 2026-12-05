// Règles d'alerte d'assiduité : fonctions PURES (aucune base requise). Un enregistrement : { date:'AAAA-MM-JJ', status }.
// Une alerte est identifiée par (élève, règle, clé de période) : la même situation ne produit jamais deux alertes.
const DAY = 864e5, ts = (d) => Date.parse(d + 'T00:00:00Z'), iso = (t) => new Date(t).toISOString().slice(0, 10);
exports.addDays = (d, n) => iso(ts(d) + n * DAY);
exports.DEFAULTS = { absences: 5, retards: 4, consecutives: 3, window: 30, closedDays: [0] }; // dimanche fermé

// Jour d'école suivant (les jours fermés sont sautés)
const nextSchoolDay = (d, closed) => { let n = exports.addDays(d, 1); while (closed.includes(new Date(ts(n)).getUTCDay())) n = exports.addDays(n, 1); return n; };

exports.evaluate = (records, date, opts = {}) => {
  const o = { ...exports.DEFAULTS, ...opts }, from = exports.addDays(date, -(o.window - 1)), out = [];
  const inWin = records.filter((r) => r.date >= from && r.date <= date);
  const abs = new Set(inWin.filter((r) => r.status === 'absent').map((r) => r.date)), late = new Set(inWin.filter((r) => r.status === 'retard').map((r) => r.date));
  if (abs.size >= o.absences) out.push({ rule: 'absences_30j', period_key: date.slice(0, 7), count: abs.size, message: `${abs.size} absences non justifiées sur ${o.window} jours.` });
  if (late.size >= o.retards) out.push({ rule: 'retards_30j', period_key: date.slice(0, 7), count: late.size, message: `${late.size} retards sur ${o.window} jours.` });
  // plus longue série de jours d'école consécutifs d'absence non justifiée se terminant dans la fenêtre
  const days = [...abs].sort(); let best = null, start = null, len = 0, prev = null;
  for (const d of days) { if (prev && nextSchoolDay(prev, o.closedDays) === d) len++; else { start = d; len = 1; } prev = d; if (len >= o.consecutives && (!best || len > best.count || start === best.period_key)) best = { rule: 'absences_consecutives', period_key: start, count: len, message: `${len} jours d'école consécutifs d'absence non justifiée depuis le ${start}.` }; }
  if (best) out.push(best);
  return out;
};

// Statut journalier déduit des appels par séance : absent seulement si TOUTES les séances du jour sont des absences.
exports.dayStatusFromSessions = (statuses) => (statuses.length && statuses.every((s) => s === 'absent') ? 'absent' : null);
// Recouvrement de périodes de justificatifs (bornes incluses)
exports.rangesOverlap = (a, b) => a.from_date <= b.to_date && b.from_date <= a.to_date;

// Calculs financiers : fonctions PURES (aucune base requise). Les montants sont arrondis au centime pour éviter les écarts de virgule flottante.
const r2 = (x) => Math.round((Number(x) + Number.EPSILON) * 100) / 100;
exports.r2 = r2;
exports.receiptNumber = (year, seq) => { if (!Number.isInteger(year) || !Number.isInteger(seq) || seq < 1) throw new Error('Numéro de reçu invalide'); return `REC-${year}-${String(seq).padStart(6, '0')}`; };
// Clôture de caisse : attendu = fond de caisse + encaissements en espèces - dépenses payées en espèces ; écart = compté - attendu.
exports.cashClose = ({ opening = 0, cashIn = 0, cashOut = 0, counted }) => {
  const expected = r2(opening + cashIn - cashOut), c = r2(counted), variance = r2(c - expected);
  return { expected, counted: c, variance, status: variance === 0 ? 'conforme' : variance > 0 ? 'excédent' : 'manquant' };
};
// Lignes de budget : réalisé = dépenses validées ; engagé = dépenses en attente ; une catégorie sans budget apparaît avec budget 0.
exports.budgetLines = (budgets, expenses) => {
  const by = new Map();
  const line = (id, name) => { if (!by.has(id)) by.set(id, { category_id: id, name, budget: 0, used: 0, pending: 0 }); return by.get(id); };
  for (const b of budgets) line(b.category_id, b.name).budget = r2(b.amount);
  for (const e of expenses) { const l = line(e.category_id, e.name ?? '?'); if (e.status === 'validée') l.used = r2(l.used + e.amount); else if (e.status === 'en attente') l.pending = r2(l.pending + e.amount); }
  const lines = [...by.values()].map((l) => ({ ...l, remaining: r2(l.budget - l.used), percent: l.budget > 0 ? Math.round(1000 * l.used / l.budget) / 10 : null, over: l.used > l.budget }));
  const t = lines.reduce((a, l) => ({ budget: r2(a.budget + l.budget), used: r2(a.used + l.used), pending: r2(a.pending + l.pending) }), { budget: 0, used: 0, pending: 0 });
  return { lines, totals: { ...t, remaining: r2(t.budget - t.used), percent: t.budget > 0 ? Math.round(1000 * t.used / t.budget) / 10 : null } };
};
exports.wouldExceed = (budget, used, amount) => r2(used + amount) > r2(budget);

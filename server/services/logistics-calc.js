// Calculs de logistique : stock, maintenance, transport. Fonctions PURES (aucune base requise).
const { addDays } = require('./attendance-alerts');
const r3 = (x) => Math.round((Number(x) + Number.EPSILON) * 1000) / 1000;
const err = (m) => Object.assign(new Error(m), { status: 400 });
exports.addDays = addDays;

// ---- stock : un mouvement ne peut jamais rendre le stock négatif
exports.applyMovement = (current, { type, quantity, delta }) => {
  let d;
  if (type === 'entrée' || type === 'sortie') { const q = Number(quantity); if (!Number.isFinite(q) || q <= 0) throw err('Quantité invalide (doit être > 0)'); d = type === 'entrée' ? q : -q; }
  else if (type === 'ajustement') { d = Number(delta); if (!Number.isFinite(d) || d === 0) throw err("Écart d'ajustement invalide (non nul)"); }
  else throw err('Type de mouvement invalide (entrée, sortie ou ajustement)');
  if (Math.round(Math.abs(d) * 1000) !== Math.abs(d) * 1000) throw err('Quantité : 3 décimales maximum');
  const after = r3(current + d); if (after < 0) throw err(`Stock insuffisant : ${r3(current)} disponible, ${r3(-d)} demandé`);
  return { delta: r3(d), after };
};
exports.crossedThreshold = (before, after, min) => before > min && after <= min; // alerte une seule fois, au franchissement
exports.lowStock = (items) => items.filter((i) => i.active && i.quantity <= i.min_threshold);
exports.inventoryDelta = (current, counted) => r3(counted - current);
exports.valuation = (items) => r3(items.reduce((a, i) => a + (i.unit_cost ?? 0) * i.quantity, 0));

// ---- maintenance : échéances et cycle de vie des ordres
exports.nextDue = (last, interval) => (last && interval ? addDays(last, interval) : null);
exports.dueStatus = (next, today, warnDays = 15) => (!next ? 'non planifiée' : next < today ? 'en retard' : next <= addDays(today, warnDays) ? 'bientôt' : 'ok');
exports.ORDER_FLOW = { 'ouverte': ['en cours', 'annulée'], 'en cours': ['terminée', 'annulée'], 'terminée': [], 'annulée': [] };
exports.canTransition = (from, to) => (exports.ORDER_FLOW[from] || []).includes(to);

// ---- transport : documents à échéance, capacité, conflits de tournées
exports.expiryStatus = (date, today, warnDays = 30) => (!date ? 'non renseigné' : date < today ? 'expiré' : date <= addDays(today, warnDays) ? 'bientôt' : 'valide');
exports.capacityLeft = (capacity, assigned) => capacity - assigned;
// Deux tournées actives ne peuvent partager le même véhicule ou le même chauffeur à la même heure de départ.
exports.routeConflict = (a, b) => !!(a.departure_time && a.departure_time === b.departure_time && ((a.vehicle_id && a.vehicle_id === b.vehicle_id) || (a.driver_id && a.driver_id === b.driver_id)));

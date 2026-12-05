// Phase 16 — règles pures de la bibliothèque (sans base, sans horloge implicite). Dates « AAAA-MM-JJ », instants « AAAA-MM-JJ HH:MM:SS » en UTC.
const E = (status, message) => Object.assign(new Error(message), { status });
const DAY = 864e5, day = (s) => Date.parse(String(s).slice(0, 10) + 'T00:00:00Z');
exports.DEFAULTS = { loan_days: 14, max_loans_student: 3, max_loans_staff: 5, renewals: 1, fine_per_day: 0, fine_cap: 0, hold_days: 3, block_unpaid: 1 };
const RANGES = { loan_days: [1, 120], max_loans_student: [1, 20], max_loans_staff: [1, 50], renewals: [0, 10], fine_per_day: [0, 100000], fine_cap: [0, 10000000], hold_days: [1, 30], block_unpaid: [0, 1] };
exports.cleanSettings = (b) => { const out = {}; for (const [k, v] of Object.entries(b || {})) { if (!(k in RANGES)) throw E(400, `Réglage inconnu : ${k}`); const n = Number(v), [lo, hi] = RANGES[k]; if (v === '' || v == null || !Number.isFinite(n) || n < lo || n > hi || (k !== 'fine_per_day' && k !== 'fine_cap' && !Number.isInteger(n))) throw E(400, `${k} : valeur entre ${lo} et ${hi}`); out[k] = n; } return out; };
exports.readSettings = (rows) => { const o = { ...exports.DEFAULTS }; for (const r of rows) { const k = String(r.key).replace(/^library_/, ''); if (k in o && Number.isFinite(Number(r.value))) o[k] = Number(r.value); } return o; };

// ISBN : 10 ou 13 chiffres (tirets et espaces ignorés), clé de contrôle vérifiée ; renvoie la forme normalisée sans tirets, ou null si vide.
exports.cleanIsbn = (v) => {
  if (v == null || String(v).trim() === '') return null; const s = String(v).replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{9}[\dX]$/.test(s)) { const sum = [...s].reduce((a, c, i) => a + (c === 'X' ? 10 : +c) * (10 - i), 0); if (sum % 11) throw E(400, 'ISBN-10 invalide (clé de contrôle)'); return s; }
  if (/^\d{13}$/.test(s)) { const sum = [...s].reduce((a, c, i) => a + +c * (i % 2 ? 3 : 1), 0); if (sum % 10) throw E(400, 'ISBN-13 invalide (clé de contrôle)'); return s; }
  throw E(400, 'ISBN invalide (10 ou 13 chiffres)');
};
exports.cleanBarcode = (v) => { const s = String(v ?? '').trim().toUpperCase(); if (!/^[A-Z0-9][A-Z0-9._-]{2,39}$/.test(s)) throw E(400, 'Code-barres invalide (3 à 40 caractères : lettres, chiffres, . _ -)'); return s; };
exports.autoBarcode = (n) => 'LIV-' + String(n).padStart(6, '0');

exports.dueAt = (loanedAt, days) => new Date(day(loanedAt) + days * DAY).toISOString().slice(0, 10) + ' 23:59:59';   // rendu au plus tard le soir du jour d'échéance
exports.daysLate = (dueAt, now) => Math.max(0, Math.round((day(now) - day(dueAt)) / DAY));
exports.isOverdue = (loan, now) => !loan.returned_at && exports.daysLate(loan.due_at, now) > 0 && String(now) > String(loan.due_at);
// Pénalité de retard : jours × tarif, plafonnée (plafond 0 = sans plafond), arrondie à l'unité monétaire entière.
exports.fine = (days, perDay, cap) => { if (!(days > 0) || !(perDay > 0)) return 0; const raw = days * perDay; return Math.round(cap > 0 ? Math.min(raw, cap) : raw); };

// Peut-on prêter ? `st` = { open (nombre de prêts en cours), overdue (nombre en retard), unpaid (montant de pénalités dues) }.
exports.canBorrow = (kind, st, cfg) => {
  const max = kind === 'staff' ? cfg.max_loans_staff : cfg.max_loans_student;
  if (st.overdue > 0) return { ok: false, reason: 'Un prêt en retard doit d\'abord être rendu' };
  if (cfg.block_unpaid && st.unpaid > 0) return { ok: false, reason: 'Des pénalités impayées bloquent les nouveaux prêts' };
  if (st.open >= max) return { ok: false, reason: `Nombre maximal de prêts atteint (${max})` };
  return { ok: true };
};
// Prolongation : pas en retard, plafond de prolongations, pas de réservation en attente sur ce titre. Nouvelle échéance = ancienne + durée standard.
exports.canRenew = (loan, waiting, cfg, now) => {
  if (loan.returned_at) return { ok: false, reason: 'Ce prêt est déjà rendu' }; if (exports.isOverdue(loan, now)) return { ok: false, reason: 'Un prêt en retard ne peut pas être prolongé' };
  if (loan.renewals >= cfg.renewals) return { ok: false, reason: `Nombre maximal de prolongations atteint (${cfg.renewals})` }; if (waiting > 0) return { ok: false, reason: 'Une réservation attend ce titre' };
  return { ok: true, due_at: exports.dueAt(loan.due_at, cfg.loan_days) };
};
// File d'attente : la plus ancienne réservation active d'abord (à égalité, le plus petit identifiant).
exports.nextReservation = (list) => list.filter((r) => r.status === 'active').sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)) || a.id - b.id)[0] || null;
exports.holdUntil = (readyAt, days) => new Date(day(readyAt) + days * DAY).toISOString().slice(0, 10) + ' 23:59:59';
exports.holdExpired = (r, now) => r.status === 'prête' && String(now) > String(r.expires_at);
// Exemplaire prêtable : en rayon, sans prêt ouvert, et — s'il est retenu pour une réservation — seulement pour son bénéficiaire.
exports.copyLendable = (copy, openLoan, hold, borrowerKey) => {
  if (copy.status !== 'en_rayon') return { ok: false, reason: copy.status === 'perdu' ? 'Exemplaire déclaré perdu' : 'Exemplaire retiré du fonds' };
  if (openLoan) return { ok: false, reason: 'Exemplaire déjà prêté' };
  if (hold && hold.key !== borrowerKey) return { ok: false, reason: 'Exemplaire retenu pour une réservation' }; return { ok: true };
};

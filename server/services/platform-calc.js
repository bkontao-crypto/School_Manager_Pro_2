// Phase 5 (Superadmin) — règles pures (sans base) : validation des packs, quotas, annonces, assistance, incidents, accès support, filtres d'audit.
const { bad } = require('../middleware/errors'), F = require('./features');
const QUOTA_KEYS = ['users', 'students', 'classes', 'schools'];
const str = (v, n, min, max) => { const s = String(v ?? '').trim(); if (s.length < min || s.length > max) throw bad(`${n} : ${min} à ${max} caractères`); return s; };
const opt = (v, n, max) => (v == null || v === '' ? null : str(v, n, 1, max));
const oneOf = (v, n, list, def) => { const x = v == null ? def : v; if (!list.includes(x)) throw bad(`${n} invalide (${list.join(', ')})`); return x; };
const isoDate = (v, n) => { if (v == null || v === '') return null; const d = new Date(v); if (Number.isNaN(d.getTime())) throw bad(`${n} : date invalide`); return d.toISOString(); };

// ---- quotas : { users, students, classes, schools } ; entier ≥ 0, ou null = illimité ----
const normalizeQuotas = (q) => {
  if (q == null) return {};
  if (typeof q !== 'object' || Array.isArray(q)) throw bad('Quotas : objet attendu');
  const out = {};
  for (const [k, v] of Object.entries(q)) {
    if (!QUOTA_KEYS.includes(k)) throw bad(`Quota inconnu : ${k}`);
    if (v !== null && (!Number.isInteger(v) || v < 0 || v > 10000000)) throw bad(`Quota ${k} : entier de 0 à 10 000 000 ou null (illimité)`);
    out[k] = v;
  }
  return out;
};
// Ajout de `adding` unités : refusé si le plafond serait dépassé. Pas de plafond (absent/null) = illimité.
const checkQuota = (quotas, usage, key, adding = 1) => {
  const limit = quotas?.[key] ?? null, used = Number(usage?.[key] ?? 0);
  if (limit === null) return { allowed: true, limit: null, used, remaining: null };
  return { allowed: used + adding <= limit, limit, used, remaining: Math.max(0, limit - used) };
};
const quotaReport = (quotas, usage) => QUOTA_KEYS.map((key) => {
  const limit = quotas?.[key] ?? null, used = Number(usage?.[key] ?? 0);
  const percent = limit === null ? null : (limit === 0 ? (used > 0 ? 100 : 0) : Math.round((used / limit) * 100));
  return { key, limit, used, percent, state: limit === null ? 'illimite' : used > limit ? 'depasse' : percent >= 90 ? 'proche' : 'ok' };
});

// ---- packs (art. 7) ----
const PACK_FIELDS = ['code', 'name', 'description', 'modules', 'quotas', 'price_monthly', 'duration_days', 'features'];
const validatePack = (b = {}, { partial = false } = {}) => {
  const out = {}, has = (k) => b[k] !== undefined;
  if (!partial || has('code')) { out.code = String(b.code ?? '').trim().toLowerCase(); if (!/^[a-z0-9_-]{2,40}$/.test(out.code)) throw bad('Code de pack : 2 à 40 caractères (a-z, 0-9, _ ou -)'); }
  if (!partial || has('name')) out.name = str(b.name, 'Nom du pack', 2, 80);
  if (has('description')) out.description = opt(b.description, 'Description', 500);
  if (has('modules')) { if (!Array.isArray(b.modules) || b.modules.some((m) => typeof m !== 'string' || !/^[a-z0-9_.-]{1,50}$/.test(m))) throw bad('Modules : liste de codes (a-z, 0-9, _ . -)'); out.modules = [...new Set(b.modules)]; }
  if (has('quotas')) out.quotas = normalizeQuotas(b.quotas);
  if (has('price_monthly')) { if (b.price_monthly !== null && (typeof b.price_monthly !== 'number' || !(b.price_monthly >= 0))) throw bad('Tarif : nombre ≥ 0 ou null'); out.price_monthly = b.price_monthly; }
  if (has('duration_days')) { if (b.duration_days !== null && (!Number.isInteger(b.duration_days) || b.duration_days < 1 || b.duration_days > 3660)) throw bad('Durée : 1 à 3660 jours ou null'); out.duration_days = b.duration_days; }
  if (has('features')) out.features = F.normalize(b.features);
  if (partial && !Object.keys(out).length) throw bad('Aucune modification fournie');
  return out;
};
const duplicatePack = (pack, { code, name } = {}) => validatePack({
  code, name: name || `${pack.name} (copie)`, description: pack.description ?? null, modules: pack.modules || [], quotas: pack.quotas || {},
  price_monthly: pack.price_monthly ?? null, duration_days: pack.duration_days ?? null, features: pack.features || {},
});

// ---- annonces de plateforme (art. 5) ----
const validateAnnouncement = (b = {}) => {
  const ids = b.tenant_ids == null ? [] : b.tenant_ids;
  if (!Array.isArray(ids) || ids.some((i) => !Number.isInteger(i) || i < 1)) throw bad('tenant_ids : liste d\'identifiants (vide = tous les clients)');
  const starts = isoDate(b.starts_at, 'Début'), ends = isoDate(b.ends_at, 'Fin');
  if (starts && ends && new Date(ends) <= new Date(starts)) throw bad('La fin doit suivre le début');
  return { title: str(b.title, 'Titre', 3, 120), body: str(b.body, 'Message', 3, 4000), severity: oneOf(b.severity, 'Gravité', ['info', 'important', 'critique'], 'info'), tenant_ids: [...new Set(ids)], starts_at: starts, ends_at: ends };
};

// ---- assistance (art. 5, 34) ----
const SUPPORT_STATUS = ['ouvert', 'en_cours', 'en_attente', 'resolu', 'clos'];
const SUPPORT_NEXT = { ouvert: ['en_cours', 'en_attente', 'resolu', 'clos'], en_cours: ['en_attente', 'resolu', 'clos'], en_attente: ['en_cours', 'resolu', 'clos'], resolu: ['en_cours', 'clos'], clos: [] };
const validateSupportRequest = (b = {}) => {
  const t = b.tenant_id == null ? null : b.tenant_id; if (t !== null && (!Number.isInteger(t) || t < 1)) throw bad('Client invalide');
  return { tenant_id: t, subject: str(b.subject, 'Sujet', 3, 150), body: str(b.body, 'Description', 3, 4000), priority: oneOf(b.priority, 'Priorité', ['basse', 'normale', 'haute', 'urgente'], 'normale') };
};
const validateSupportUpdate = (b = {}, current) => {
  const out = {};
  if (b.status !== undefined) { oneOf(b.status, 'Statut', SUPPORT_STATUS); if (b.status !== current.status && !SUPPORT_NEXT[current.status].includes(b.status)) { const e = bad(`Transition ${current.status} → ${b.status} interdite`); e.status = 409; throw e; } out.status = b.status; }
  if (b.priority !== undefined) out.priority = oneOf(b.priority, 'Priorité', ['basse', 'normale', 'haute', 'urgente']);
  if (b.assignee !== undefined) out.assignee = opt(b.assignee, 'Responsable', 120);
  if (!Object.keys(out).length) throw bad('Aucune modification fournie');
  return out;
};

// ---- incidents techniques ----
const INCIDENT_NEXT = { ouvert: ['en_cours', 'resolu'], en_cours: ['resolu'], resolu: ['en_cours'] };
const validateIncident = (b = {}) => {
  const t = b.tenant_id == null ? null : b.tenant_id; if (t !== null && (!Number.isInteger(t) || t < 1)) throw bad('Client invalide');
  return { tenant_id: t, title: str(b.title, 'Titre', 3, 150), description: opt(b.description, 'Description', 4000), severity: oneOf(b.severity, 'Gravité', ['mineur', 'majeur', 'critique'], 'mineur') };
};
const validateIncidentUpdate = (b = {}, current) => {
  const out = {};
  if (b.status !== undefined) { oneOf(b.status, 'Statut', ['ouvert', 'en_cours', 'resolu']); if (b.status !== current.status && !INCIDENT_NEXT[current.status].includes(b.status)) { const e = bad(`Transition ${current.status} → ${b.status} interdite`); e.status = 409; throw e; } out.status = b.status; }
  if (b.severity !== undefined) out.severity = oneOf(b.severity, 'Gravité', ['mineur', 'majeur', 'critique']);
  if (!Object.keys(out).length) throw bad('Aucune modification fournie');
  return out;
};

// ---- accès support aux données d'un client : motif obligatoire, durée limitée, journalisé (art. 5) ----
const validateSupportAccess = (b = {}) => {
  const minutes = b.minutes == null ? 30 : b.minutes;
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 120) throw bad('Durée : 5 à 120 minutes');
  return { reason: str(b.reason, 'Motif', 10, 500), scope: oneOf(b.scope, 'Portée', ['lecture', 'diagnostic'], 'lecture'), minutes };
};

// ---- recherche dans le journal d'audit (filtres paramétrés, jamais de SQL concaténé avec des valeurs) ----
const auditQuery = (q = {}) => {
  const w = [], v = []; let limit = q.limit == null || q.limit === '' ? 100 : Number(q.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw bad('limit : 1 à 500');
  if (q.actor) { w.push('actor=?'); v.push(String(q.actor).slice(0, 200)); }
  if (q.target) { w.push('target=?'); v.push(String(q.target).slice(0, 200)); }
  if (q.action) { w.push('action ILIKE ?'); v.push('%' + String(q.action).slice(0, 100).replace(/[\\%_]/g, '\\$&') + '%'); }
  const from = isoDate(q.from, 'from'), to = isoDate(q.to, 'to');
  if (from) { w.push('created_at>=?'); v.push(from); } if (to) { w.push('created_at<?'); v.push(to); }
  if (q.before_id != null && q.before_id !== '') { const b = Number(q.before_id); if (!Number.isInteger(b) || b < 1) throw bad('before_id invalide'); w.push('id<?'); v.push(b); }
  return { sql: `SELECT * FROM platform_audit${w.length ? ' WHERE ' + w.join(' AND ') : ''} ORDER BY id DESC LIMIT ${limit}`, values: v };
};
module.exports = { QUOTA_KEYS, PACK_FIELDS, normalizeQuotas, checkQuota, quotaReport, validatePack, duplicatePack, validateAnnouncement, validateSupportRequest, validateSupportUpdate, validateIncident, validateIncidentUpdate, validateSupportAccess, auditQuery, SUPPORT_NEXT, INCIDENT_NEXT };

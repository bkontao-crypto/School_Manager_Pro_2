// Règles de licence — acquis AC-1 / décision D-E (logique pure, sans base).
// Statuts : preparation | essai | actif | attente_renouvellement | expire | suspendu | resilie.
// (v0.69 : essai et attente_renouvellement AJOUTÉS, accès complet jusqu'à l'échéance — à valider par le commanditaire ; comportements AC-1 inchangés.)
//  - expire   = accès LIMITÉ (lecture seule), aucune donnée supprimée
//  - preparation, suspendu, resilie = accès BLOQUÉ ; resilie est final
const TRANSITIONS = {
  preparation: ['actif', 'resilie', 'essai'],
  essai: ['actif', 'expire', 'suspendu', 'resilie'],
  actif: ['expire', 'suspendu', 'resilie', 'attente_renouvellement'],
  attente_renouvellement: ['actif', 'expire', 'suspendu', 'resilie'],
  expire: ['actif', 'suspendu', 'resilie'],
  suspendu: ['actif', 'resilie'],
  resilie: [],
};
const canTransition = (from, to) => (TRANSITIONS[from] || []).includes(to);

// Statut effectif : une licence « actif » dont la date est dépassée est « expire » (D3 : expiration à la fin du jour local).
const TIMED = ['actif', 'essai', 'attente_renouvellement'];
const effectiveStatus = (lic, now = new Date()) =>
  TIMED.includes(lic.status) && lic.expires_at && new Date(lic.expires_at) <= now ? 'expire' : lic.status;

const accessLevel = (lic, now = new Date()) => {
  const s = effectiveStatus(lic, now);
  return TIMED.includes(s) ? 'complet' : s === 'expire' ? 'limite' : 'bloque';
};

// Fin du Nème jour à 23:59:59 dans le fuseau donné (D3). Retourne un Date (instant UTC).
const endOfLocalDay = (start, days, tz = 'Africa/Bamako') => {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const local = (d) => { const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second); };
  const p0 = Object.fromEntries(fmt.formatToParts(start).map((x) => [x.type, +x.value]));
  const wall = Date.UTC(p0.year, p0.month - 1, p0.day + days, 23, 59, 59); // heure « murale » visée
  let guess = wall - (local(start) - start.getTime());
  guess = wall - (local(new Date(guess)) - guess); // second passage : décalage au moment visé (changements d'heure)
  return new Date(guess);
};

// D4 : prolongation d'une licence active = échéance actuelle + durée ; renouvellement d'une licence expirée = à partir de la date du renouvellement
// (ou de l'ancienne échéance avec l'option « sans interruption contractuelle »).
const renewedExpiry = (lic, days, { now = new Date(), continuous = false, tz } = {}) => {
  const s = effectiveStatus(lic, now);
  const base = s === 'actif' || (continuous && lic.expires_at) ? new Date(lic.expires_at) : now;
  return endOfLocalDay(base, days, tz);
};
module.exports = { TRANSITIONS, canTransition, effectiveStatus, accessLevel, endOfLocalDay, renewedExpiry };

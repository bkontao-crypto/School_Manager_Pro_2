// Fonctionnalités activables par contrat (licence) : fonctions PURES (aucune base requise).
// Le superadmin les choisit à la création du client et peut les modifier ensuite ; la licence en conserve une copie.
const err = (m) => Object.assign(new Error(m), { status: 400 });
exports.DEFAULTS = { messaging_attachments: true, messaging_video: false, messaging_video_max_mb: 50, ai_assistant: false };
exports.LABELS = { messaging_attachments: 'Messagerie : photos, documents et liens', messaging_video: 'Messagerie : pièces jointes vidéo', messaging_video_max_mb: 'Messagerie : taille maximale d\'une vidéo (Mo)', ai_assistant: 'Assistant IA scolaire (analyses et suggestions)' };
// Valide une saisie du superadmin ; lève une erreur 400 lisible (clé inconnue, type ou valeur invalide, vidéo sans pièces jointes).
exports.normalize = (input) => {
  if (input == null) return {};
  if (typeof input !== 'object' || Array.isArray(input)) throw err('Fonctionnalités invalides (objet attendu)');
  const out = {};
  for (const [k, v] of Object.entries(input)) {
    if (!(k in exports.DEFAULTS)) throw err(`Fonctionnalité inconnue : ${k}`);
    if (typeof exports.DEFAULTS[k] === 'boolean') { if (typeof v !== 'boolean') throw err(`${k} : vrai ou faux attendu`); out[k] = v; }
    else { if (!Number.isInteger(v) || v < 1 || v > 200) throw err(`${k} : entier de 1 à 200 attendu`); out[k] = v; }
  }
  if (exports.resolve(out).messaging_video && !exports.resolve(out).messaging_attachments) throw err('La vidéo exige que les pièces jointes soient activées');
  return out;
};
// Valeurs effectives : défauts + valeurs enregistrées (les valeurs invalides stockées sont ignorées).
exports.resolve = (stored) => { const o = { ...exports.DEFAULTS }; if (stored && typeof stored === 'object') for (const k of Object.keys(o)) if (typeof stored[k] === typeof o[k] && (typeof o[k] !== 'number' || (Number.isInteger(stored[k]) && stored[k] >= 1 && stored[k] <= 200))) o[k] = stored[k]; return o; };
// Installation à un seul établissement (sans superadmin ni contrat) : tout est actif sauf si FEATURE_MESSAGING_VIDEO=0 ou FEATURE_AI_ASSISTANT=0.
exports.single = (env = process.env) => ({ ...exports.DEFAULTS, messaging_video: env.FEATURE_MESSAGING_VIDEO !== '0', messaging_attachments: env.FEATURE_MESSAGING_ATTACHMENTS !== '0', ai_assistant: env.FEATURE_AI_ASSISTANT !== '0' });

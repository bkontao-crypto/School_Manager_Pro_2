// Bannière personnalisable de l'établissement : valeurs par défaut, validation des réglages, reconnaissance des images (sans dépendance).
const E = (status, message) => Object.assign(new Error(message), { status });
exports.DEFAULTS = { enabled: 1, title: '', subtitle: '', cta_label: '', cta_link: '', overlay: 35, text: 'light', height: 'normal', show_logo: 1 };
const ENUMS = { text: ['light', 'dark'], height: ['compact', 'normal', 'large'] };
exports.MAX_IMAGE = 2 * 1024 * 1024;
const clip = (v, label, max) => { const s = String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim(); if ([...s].length > max) throw E(400, `${label} : ${max} caractères au plus`); return s; };
// Lien du bouton : page interne (« #/chemin ») ou adresse https ; jamais javascript:, data:, http clair ni chemin exotique.
exports.cleanLink = (v) => {
  const s = String(v ?? '').trim(); if (!s) return '';
  if (/^#\/[A-Za-z0-9/_-]{0,80}$/.test(s)) return s;
  try { const u = new URL(s); if (u.protocol !== 'https:' || s.length > 300 || u.username || u.password) throw 0; return u.toString(); } catch { throw E(400, 'Lien invalide : page interne (#/…) ou adresse https'); }
};
const flag = (v, label) => { if (v === true || v === 1 || v === '1') return 1; if (v === false || v === 0 || v === '0') return 0; throw E(400, `${label} : oui ou non`); };
// Ne garde que les champs fournis, validés ; `cta_label` et `cta_link` vont ensemble (un bouton sans lien n'a pas de sens).
exports.cleanBanner = (b) => {
  const o = {}, src = b || {};
  for (const k of Object.keys(src)) if (!(k in exports.DEFAULTS)) throw E(400, `Réglage inconnu : ${k}`);
  if (src.enabled !== undefined) o.enabled = flag(src.enabled, 'Affichage'); if (src.show_logo !== undefined) o.show_logo = flag(src.show_logo, 'Logo');
  if (src.title !== undefined) o.title = clip(src.title, 'Titre', 60); if (src.subtitle !== undefined) o.subtitle = clip(src.subtitle, 'Sous-titre', 100);
  if (src.cta_label !== undefined) o.cta_label = clip(src.cta_label, 'Texte du bouton', 30); if (src.cta_link !== undefined) o.cta_link = exports.cleanLink(src.cta_link);
  if (src.overlay !== undefined) { const n = Number(src.overlay); if (src.overlay === '' || !Number.isInteger(n) || n < 0 || n > 80) throw E(400, 'Assombrissement : entier de 0 à 80'); o.overlay = n; }
  for (const k of ['text', 'height']) if (src[k] !== undefined) { if (!ENUMS[k].includes(src[k])) throw E(400, `${k === 'text' ? 'Couleur du texte' : 'Hauteur'} : ${ENUMS[k].join(', ')}`); o[k] = src[k]; }
  if ((o.cta_label && o.cta_link === '') || (o.cta_link && o.cta_label === '')) throw E(400, 'Le bouton a besoin d\'un texte ET d\'un lien');
  return o;
};
// Réglages stockés (clés « banner_* » de la table settings) -> objet complet avec valeurs par défaut ; une valeur illisible retombe sur le défaut.
exports.readBanner = (rows) => {
  const out = { ...exports.DEFAULTS }, m = Object.fromEntries(rows.filter((r) => String(r.key).startsWith('banner_')).map((r) => [String(r.key).slice(7), r.value]));
  for (const k of ['enabled', 'show_logo']) if (m[k] === '0' || m[k] === '1') out[k] = +m[k];
  for (const k of ['title', 'subtitle', 'cta_label']) if (typeof m[k] === 'string') out[k] = m[k];
  if (typeof m.cta_link === 'string') { try { out.cta_link = exports.cleanLink(m.cta_link); } catch { out.cta_link = ''; } }
  if (/^\d+$/.test(m.overlay ?? '') && +m.overlay <= 80) out.overlay = +m.overlay; for (const k of ['text', 'height']) if (ENUMS[k].includes(m[k])) out[k] = m[k];
  if (!out.cta_label || !out.cta_link) { out.cta_label = ''; out.cta_link = ''; }
  return { ...out, image: /^(jpg|png|webp)$/.test(m.image_ext ?? '') ? { ext: m.image_ext, v: /^\d{1,13}$/.test(m.image_v ?? '') ? m.image_v : '0' } : null };
};
// Type réel d'une image d'après ses premiers octets (le type annoncé par le navigateur n'est jamais cru) ; PNG, JPEG, WebP ; taille bornée.
exports.detectImage = (buf) => {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null; if (buf.length > exports.MAX_IMAGE) throw E(413, 'Image trop lourde (2 Mo au plus)');
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', mime: 'image/png' };
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return { ext: 'webp', mime: 'image/webp' };
  return null;
};
exports.MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

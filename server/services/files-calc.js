// Pièces jointes : détection du vrai type par le contenu, limites de taille, noms sûrs, liens signés. Fonctions PURES (aucune base requise).
// Le type annoncé par le navigateur et l'extension ne sont jamais crus seuls : le contenu décide.
const crypto = require('crypto');
const err = (m, status = 400, code) => Object.assign(new Error(m), { status, code });
const MB = 1024 * 1024;
exports.LIMITS_MB = { image: 10, file: 20 }; // la vidéo dépend du contrat (messaging_video_max_mb)
const BLOCKED = new Set(['exe', 'bat', 'cmd', 'com', 'scr', 'msi', 'dll', 'js', 'mjs', 'vbs', 'ps1', 'sh', 'jar', 'apk', 'php', 'html', 'htm', 'svg', 'xml', 'hta', 'lnk', 'reg', 'iso']);
const OFFICE = { docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet', odp: 'application/vnd.oasis.opendocument.presentation' };
const LEGACY = { doc: 'application/msword', xls: 'application/vnd.ms-excel', ppt: 'application/vnd.ms-powerpoint' };
exports.extOf = (name) => { const m = /\.([A-Za-z0-9]{1,8})$/.exec(String(name || '')); return m ? m[1].toLowerCase() : ''; };
// Nom d'affichage sûr : sans chemin ni caractères de contrôle, 120 caractères au plus, extension conservée.
exports.safeName = (name) => {
  let n = String(name ?? '').split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '').trim();
  if (!n || /^\.+$/.test(n)) n = 'fichier';
  if (n.length > 120) { const e = exports.extOf(n), base = n.slice(0, n.length - (e ? e.length + 1 : 0)); n = base.slice(0, 120 - (e ? e.length + 1 : 0)) + (e ? '.' + e : ''); }
  return n;
};
const startsWith = (b, bytes, off = 0) => bytes.every((v, i) => b[off + i] === v);
const ascii = (b, s, off = 0) => b.length >= off + s.length && b.toString('latin1', off, off + s.length) === s;
// Détecte le type réel : { kind: 'image'|'video'|'file', mime, ext } ou lève 400 (type non autorisé / contenu incohérent).
exports.sniff = (buf, originalName) => {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf), ext = exports.extOf(originalName);
  if (b.length < 4) throw err('Fichier vide ou illisible');
  if (BLOCKED.has(ext)) throw err('Type de fichier non autorisé');
  if (startsWith(b, [0xff, 0xd8, 0xff])) return { kind: 'image', mime: 'image/jpeg', ext: 'jpg' };
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { kind: 'image', mime: 'image/png', ext: 'png' };
  if (ascii(b, 'GIF87a') || ascii(b, 'GIF89a')) return { kind: 'image', mime: 'image/gif', ext: 'gif' };
  if (ascii(b, 'RIFF') && ascii(b, 'WEBP', 8)) return { kind: 'image', mime: 'image/webp', ext: 'webp' };
  if (startsWith(b, [0x1a, 0x45, 0xdf, 0xa3])) return { kind: 'video', mime: 'video/webm', ext: 'webm' };
  if (ascii(b, 'ftyp', 4)) {
    const brand = b.toString('latin1', 8, 12);
    if (/^(heic|heix|hevc|mif1|msf1|avif)/.test(brand)) throw err('Format image non pris en charge (HEIC/AVIF) : envoyez un JPEG ou un PNG');
    if (brand === 'qt  ') return { kind: 'video', mime: 'video/quicktime', ext: 'mov' };
    if (/^M4A/.test(brand)) return { kind: 'file', mime: 'audio/mp4', ext: 'm4a' };
    return { kind: 'video', mime: 'video/mp4', ext: 'mp4' };
  }
  if (ascii(b, '%PDF-')) return { kind: 'file', mime: 'application/pdf', ext: 'pdf' };
  if (startsWith(b, [0x50, 0x4b, 0x03, 0x04])) { if (OFFICE[ext]) return { kind: 'file', mime: OFFICE[ext], ext }; if (ext === 'zip') return { kind: 'file', mime: 'application/zip', ext }; throw err('Archive ou document non reconnu'); }
  if (startsWith(b, [0xd0, 0xcf, 0x11, 0xe0])) { if (LEGACY[ext]) return { kind: 'file', mime: LEGACY[ext], ext }; throw err('Document non reconnu'); }
  if (['txt', 'csv'].includes(ext)) { const head = b.subarray(0, Math.min(b.length, 8192)); if (head.includes(0)) throw err('Fichier texte invalide'); return { kind: 'file', mime: ext === 'csv' ? 'text/csv' : 'text/plain', ext }; }
  throw err('Type de fichier non autorisé (photos, vidéos, PDF, Office, texte, zip)');
};
// Taille maximale en octets selon le type et les fonctionnalités du contrat.
exports.maxBytes = (kind, features) => (kind === 'video' ? features.messaging_video_max_mb : exports.LIMITS_MB[kind]) * MB;
// Refus avant tout enregistrement : pièces jointes ou vidéo désactivées par le contrat, ou fichier trop volumineux.
exports.checkAllowed = (kind, size, features) => {
  if (!features.messaging_attachments) throw err("Les pièces jointes ne sont pas incluses dans l'abonnement de cet établissement", 403, 'pieces_jointes_desactivees');
  if (kind === 'video' && !features.messaging_video) throw err("L'envoi de vidéos n'est pas inclus dans l'abonnement de cet établissement", 403, 'video_desactivee');
  const max = exports.maxBytes(kind, features); if (size > max) throw err(`Fichier trop volumineux : ${Math.round(max / MB)} Mo maximum pour ${kind === 'video' ? 'une vidéo' : kind === 'image' ? 'une photo' : 'un document'}`, 413);
};
// Lien signé à durée limitée pour afficher une pièce jointe dans <img>/<video> (qui ne peuvent pas envoyer l'en-tête d'authentification).
exports.signLink = (secret, slug, id, exp) => crypto.createHmac('sha256', secret).update(`att:${slug}:${id}:${exp}`).digest('base64url').slice(0, 32);
exports.verifyLink = (secret, slug, id, exp, sig, now = Date.now()) => { if (!Number.isInteger(+exp) || +exp < Math.floor(now / 1000)) return false; const a = Buffer.from(exports.signLink(secret, slug, id, +exp)), c = Buffer.from(String(sig || '')); return a.length === c.length && crypto.timingSafeEqual(a, c); };

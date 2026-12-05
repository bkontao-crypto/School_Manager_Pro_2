// Cartes scolaires et vérification par QR code (Phase 8). Le QR contient une adresse publique signée (HMAC par établissement) :
// la vérification ne révèle que le prénom, l'initiale du nom, la classe et la situation (jamais de photo ni de contact).
const crypto = require('crypto'), QR = require('qrcode');
const secretOf = async (db) => {
  await db.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO NOTHING', 'cfg.card_secret', crypto.randomBytes(32).toString('hex'));
  return (await db.get('SELECT value FROM settings WHERE key=?', 'cfg.card_secret')).value;
};
exports.sign = async (db, matricule) => crypto.createHmac('sha256', await secretOf(db)).update('student:' + matricule).digest('base64url').slice(0, 22);
exports.check = async (db, matricule, sig) => { const a = Buffer.from(await exports.sign(db, matricule)), b = Buffer.from(String(sig || '')); return a.length === b.length && crypto.timingSafeEqual(a, b); };
exports.verifyUrl = async (db, origin, slug, matricule) => `${origin}/api/verify/student/${encodeURIComponent(slug)}/${encodeURIComponent(matricule)}/${await exports.sign(db, matricule)}`;
exports.qrSvg = (text) => QR.toString(text, { type: 'svg', errorCorrectionLevel: 'M', margin: 1 });

// Matrice de modules d'un QR code, pour le dessiner directement dans un PDF (voir services/qrpdf.js).
exports.qrMatrix = (text) => { const q = QR.create(text, { errorCorrectionLevel: 'M' }); return { size: q.modules.size, get: (r, c) => !!q.modules.get(r, c) }; };
exports.secretOf = secretOf;

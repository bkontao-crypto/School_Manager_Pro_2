// Réception des pièces jointes en flux (sans dépendance) : le type réel est détecté sur les premiers octets AVANT d'écrire quoi que ce soit,
// la taille est plafonnée pendant la réception, un fichier incomplet ou refusé est supprimé.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { once } = require('events'), F = require('./files-calc');
const UP = path.join(__dirname, '../../uploads');
exports.UP = UP;
const err = (m, status = 400, code) => Object.assign(new Error(m), { status, code });
// Chemin absolu d'un fichier enregistré, toujours à l'intérieur du dossier d'envois (aucune traversée possible)
exports.absPath = (rel) => { const a = path.resolve(UP, String(rel)); if (!a.startsWith(UP + path.sep)) throw err('Chemin invalide'); return a; };
exports.storeUpload = async (req, { slug, features, name }) => {
  const cl = Number(req.headers['content-length'] || 0), overall = Math.max(F.maxBytes('file', features), F.maxBytes('image', features), features.messaging_video ? F.maxBytes('video', features) : 0);
  if (cl > overall) throw err('Fichier trop volumineux', 413);
  const safe = F.safeName(name), hash = crypto.createHash('sha256'); let head = Buffer.alloc(0), meta = null, out = null, size = 0, max = 0, tmp = null, rel = null;
  const write = async (chunk) => { size += chunk.length; if (size > max) throw err(`Fichier trop volumineux : ${Math.round(max / 1048576)} Mo maximum`, 413); hash.update(chunk); if (!out.write(chunk)) await once(out, 'drain'); };
  const begin = async (buf) => {
    meta = F.sniff(buf, safe); F.checkAllowed(meta.kind, Math.max(cl, buf.length), features); max = F.maxBytes(meta.kind, features);
    const d = new Date(), dir = path.join('messaging', slug.replace(/[^a-z0-9_-]/gi, '_'), `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
    await fs.promises.mkdir(path.join(UP, dir), { recursive: true }); rel = path.join(dir, crypto.randomBytes(16).toString('hex') + '.' + meta.ext); tmp = exports.absPath(rel);
    out = fs.createWriteStream(tmp, { flags: 'wx', mode: 0o640 }); await write(buf);
  };
  try {
    for await (const chunk of req) { if (!meta) { head = Buffer.concat([head, chunk]); if (head.length >= 8192) await begin(head); } else await write(chunk); }
    if (!meta) { if (!head.length) throw err('Fichier vide'); await begin(head); }
    await new Promise((res, rej) => { out.on('error', rej); out.end(res); });
  } catch (e) { if (out) out.destroy(); if (tmp) await fs.promises.unlink(tmp).catch(() => {}); throw e; }
  if (!size) { await fs.promises.unlink(tmp).catch(() => {}); throw err('Fichier vide'); }
  return { ...meta, size, path: rel, sha256: hash.digest('hex'), name: safe };
};
// Supprime les fichiers téléversés mais jamais envoyés depuis plus de 24 h
exports.purgeOrphans = async (x) => {
  const old = await x.all("SELECT id,storage_path FROM message_attachments WHERE message_id IS NULL AND created_at < to_char((now() at time zone 'utc')-interval '24 hours','YYYY-MM-DD HH24:MI:SS') ORDER BY id LIMIT 50");
  for (const o of old) { try { await fs.promises.unlink(exports.absPath(o.storage_path)); } catch {} await x.run('DELETE FROM message_attachments WHERE id=?', o.id); }
  return old.length;
};

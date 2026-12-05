// Règles de messagerie : fonctions PURES (aucune base requise).
exports.MAX_BODY = 4000;
// Clé d'une conversation directe : la même paire d'utilisateurs donne toujours la même clé.
exports.directKey = (a, b) => { const x = Number(a), y = Number(b); if (!Number.isInteger(x) || !Number.isInteger(y) || x < 1 || y < 1 || x === y) throw Object.assign(new Error('Destinataire invalide'), { status: 400 }); return `${Math.min(x, y)}:${Math.max(x, y)}`; };
exports.cleanBody = (b, { allowEmpty = false } = {}) => { const s = String(b ?? '').replace(/\r\n/g, '\n').trim(); if (!s && allowEmpty) return ''; if (!s) throw Object.assign(new Error('Message vide'), { status: 400 }); if (s.length > exports.MAX_BODY) throw Object.assign(new Error(`Message trop long (${exports.MAX_BODY} caractères maximum)`), { status: 400 }); return s; };
// Coches : « envoyé » (enregistré), « délivré » (tous les destinataires l'ont reçu), « lu » (tous l'ont lu). Les compteurs servent aux groupes.
exports.messageStatus = (receipts) => {
  const total = receipts.length, delivered = receipts.filter((r) => r.delivered_at || r.read_at).length, read = receipts.filter((r) => r.read_at).length;
  return { status: total && read === total ? 'lu' : total && delivered === total ? 'délivré' : 'envoyé', delivered, read, total };
};
exports.canChat = (senderRole, targetRole) => !(senderRole === 'parent' && ['parent', 'eleve'].includes(targetRole)) && senderRole !== 'eleve';
// Centre de notifications : fusionne tâches, messages et notifications ; urgent > important > info, puis volume.
const ORDER = { urgent: 0, important: 1, info: 2 };
exports.buildCenter = ({ tasks = [], messages = [], notifications = [] }) => {
  const items = [...tasks.map((t) => ({ kind: 'tâche', level: 'important', ...t })), ...messages.map((m) => ({ kind: 'message', level: 'info', ...m })), ...notifications.map((n) => ({ kind: 'notification', level: 'info', count: 1, ...n }))].filter((i) => i.count > 0);
  items.sort((a, b) => (ORDER[a.level] ?? 3) - (ORDER[b.level] ?? 3) || b.count - a.count);
  const total = items.reduce((a, i) => a + i.count, 0);
  return { total, badge: total > 99 ? '99+' : String(total), items };
};

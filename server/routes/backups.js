'use strict';
const r = require('../services/router')();
const backups = require('../services/backup.pg');
const db = require('../../database/pg');
const audit = require('../services/audit');
const { can } = require('../middleware/auth');
const { bad } = require('../middleware/errors');
r.use(can('backup.manage'));
r.get('/', async (req, res) => res.json({ backups: backups.list() }));
r.post('/', async (req, res) => {
  let item;
  try { item = await backups.create(); }
  catch (e) { console.error('Échec sauvegarde PostgreSQL :', e.message); throw bad('La sauvegarde PostgreSQL a échoué. Vérifiez pg_dump et la configuration du serveur.'); }
  await audit(db, req, 'création', 'postgres_backup', null, null, { id: item.id, size: item.size });
  res.status(201).json(item);
});
r.get('/:id/download', async (req, res) => {
  const file = backups.get(req.params.id);
  if (!file) return res.status(404).json({ error: 'Sauvegarde introuvable' });
  res.download(file, req.params.id);
});
r.post('/:id/restore', async (req, res) => {
  try {
    const result = await backups.restore(req.params.id, req.body?.confirm_database);
    await audit(db, req, 'restauration', 'postgres_backup', null, null, { id: req.params.id, database: result.database });
    res.json(result);
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error('Échec restauration PostgreSQL :', e.message);
    res.status(500).json({ error: 'La restauration PostgreSQL a échoué. Consultez les journaux du serveur.' });
  }
});
module.exports = r;

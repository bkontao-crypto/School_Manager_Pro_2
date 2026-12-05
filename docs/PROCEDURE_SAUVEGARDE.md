# Procédure de sauvegarde et restauration vérifiée

## Création d’une sauvegarde
1. Se connecter avec un compte ayant le droit `backup.manage`.
2. Aller dans Sauvegardes (interface) ou appeler :
   `POST /api/backups`
3. Le fichier `.dump` est généré dans le répertoire configuré (`PG_BACKUP_DIR`).
4. Télécharger via l’interface ou `GET /api/backups/:id/download`.

## Restauration (sur base de test uniquement)
1. Arrêter l’application.
2. Créer une base de test vide.
3. Utiliser `pg_restore` ou l’endpoint :
   `POST /api/backups/:id/restore` avec confirmation du nom de base.
4. Vérifier l’intégrité (nombre d’élèves, dernières notes, etc.).
5. Ne jamais restaurer directement sur la base de production sans validation.

## Tests automatisés
- `tests/backup.pg.test.js` vérifie la liste, la protection des chemins et les noms de fichiers.
- Une restauration réelle doit être testée manuellement sur une base jetable avant le pilote.

## Bonnes pratiques
- Sauvegardes quotidiennes automatisées (cron + script).
- Conserver au moins 7 sauvegardes.
- Tester une restauration au moins une fois par trimestre.
- Les fichiers d’uploads (photos, pièces jointes) doivent être sauvegardés séparément (volume Docker ou rsync).

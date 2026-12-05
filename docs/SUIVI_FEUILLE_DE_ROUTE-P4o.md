# Feuille de route — P4o

- [x] Retirer `better-sqlite3` des dépendances de production.
- [x] Supprimer les modules SQLite d’accès et les services synchrones hérités.
- [x] Faire pointer les scripts d’initialisation, migration et seed vers PostgreSQL.
- [x] Mettre à jour les scripts de démarrage Linux et Windows.
- [x] Mettre à jour Docker et Docker Compose pour PostgreSQL 18.
- [x] Mettre à jour le contrôle de configuration/connexion.
- [x] Désactiver l’interface d’import/restauration de fichiers de base hérités.
- [x] Ajouter une garde statique contre la réintroduction des chemins SQLite.
- [x] Vérifier les tests unitaires PostgreSQL et la cartographie des routes.
- [ ] Exécuter la recette avec un serveur PostgreSQL 18 réel.
- [ ] Implémenter les sauvegardes/restaurations intégrées avec `pg_dump` / `pg_restore`.
- [ ] Faire une recette complète des exports PDF/XLSX/CSV et des rapports financiers.

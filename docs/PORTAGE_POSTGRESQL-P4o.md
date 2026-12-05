# P4o — Nettoyage des chemins SQLite et verrouillage PostgreSQL

## Objectif
Retirer les voies d’exécution héritées qui pouvaient faire démarrer ou modifier une base SQLite alors que le serveur applicatif est configuré pour PostgreSQL 18.

## Changements
- Suppression du pilote `better-sqlite3` des dépendances de production.
- Suppression des anciens fichiers d’accès, schéma, initialisation, migration et données de démonstration SQLite.
- Suppression des anciens services synchrones de résultats, rapports, bulletins et sauvegardes ; les routes actives utilisent les services `.pg.js`.
- Migration des scripts `db:init`, `db:migrate`, `db:seed` et `db:seed:large` vers PostgreSQL.
- Mise à jour des lanceurs Linux/Windows et de Docker vers `database/init.pg.js`.
- Docker Compose lance PostgreSQL 18 et attend son état prêt avant de démarrer l’application.
- Mise à jour du contrôle d’installation pour vérifier la connexion PostgreSQL.
- Suppression de l’ancien test d’acceptation qui attendait un fichier de sauvegarde SQLite.
- L’interface de sauvegarde ne propose plus d’import de fichiers de base ; les sauvegardes intégrées restent désactivées jusqu’à l’implémentation `pg_dump` / `pg_restore`.
- Ajout d’un test statique empêchant le retour des fichiers ou dépendances SQLite dans les chemins de production.

## Vérifications
- `npm run test:pg-unit` : 125 contrôles réussis, 0 échec.
- `npm run routes:check` : 100 routes recensées, 0 à examiner manuellement.
- Vérification syntaxique des fichiers modifiés réussie.
- Aucun serveur PostgreSQL 18 réel n’était configuré pour cette exécution ; la validation d’intégration reste à faire.

## Limites restantes
- Les tests de migrations utilisent encore `node:sqlite` comme adaptateur de test local ; ce module n’est pas une dépendance de production et n’est pas utilisé par le serveur.
- Les sauvegardes/restaurations PostgreSQL intégrées ne sont pas encore disponibles.
- Les tests de routes sont simulés ; exécuter `npm run test:pg` contre une base PostgreSQL 18 dédiée avant mise en production.

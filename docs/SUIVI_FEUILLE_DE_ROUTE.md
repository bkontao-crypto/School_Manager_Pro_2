# Suivi de la feuille de route — School Manager Pro 2.0

Mis à jour le 27/10/2026 (4e mise à jour).

**Environnement de l'utilisateur :** PostgreSQL 18, Node.js ; pas de GitHub ni de Render ; projet en localhost pour le moment.
 Légende : ✅ fait · 🟡 fait, en attente de votre validation ou de votre exécution · ⏳ à faire (phase en cours) · ⬜ à suivre

## Phase 0 — Stabiliser et préparer (novembre 2026, 2 semaines) — EN COURS

| Étape | État | Détail |
|---|---|---|
| 1. `npm install`, `build`, `check`, recette sur machine propre | 🟡 | Non exécutable dans mon environnement (dépendances et réseau absents). Script prêt : `npm run verify` (multiplateforme, 7 contrôles, mesure de durée). **À lancer par vous** et me transmettre le résultat. |
| 2. Figer v1.0, branche de développement, intégration continue | ✅ | Étiquette `v1.0.0` (commit d'origine), branches `main` et `develop` en Git local. Pas de GitHub : l'intégration continue est remplacée par `npm run verify`, à lancer avant chaque livraison. |
| 3. Cartographie route API → permission → module → action | ✅ | `docs/CARTOGRAPHIE_ROUTES.md` : 108 routes, 4 « authentifié seul » justifiées, 3 contrôlées par périmètre. Contrôle : `npm run routes:check`. |
| 4. Décisions d'architecture confirmées par écrit | ✅ | `docs/DECISIONS_ARCHITECTURE.md` : D1 à D5 validées par vous le 26/10/2026 (D1 : PostgreSQL 18, un schéma par client ; D2, D3, D4 validées). |
| 5. Migrations versionnées | ✅ | `database/migrate.pg.js` et `database/migrations/` ; exécution transactionnelle PostgreSQL, contrôle d’intégrité et tests `npm run test:migrations`. |

Critère d'acceptation de la phase : recette 71/71 sur machine propre, construction et démarrage en moins de 15 minutes.
**Reste pour clôturer la phase 0 : étape 1 seulement (`npm run verify` à lancer par vous).**
**Prochaine action côté Phase 0 bis (vous) :** `npm install` puis `DATABASE_URL=postgresql://… npm run test:pg` ; transmettez-moi la sortie. P4 (services et routes) ne démarre qu'après ce retour : c'est le premier moment où `schema.pg.sql` s'exécute pour de vrai.

## Phase 0 bis — Portage PostgreSQL 18 (ajoutée suite à votre décision D1) — ⏳ EN COURS
Détail : `docs/PORTAGE_POSTGRESQL.md`. Estimation 3 à 4 semaines (à recaler après P2). Phase 1 décalée d'autant.

| Étape | État |
|---|---|
| Inventaire du portage (288 requêtes, 19 transactions, 29 `lastInsertRowid`, etc.) | ✅ |
| P1 Schéma PostgreSQL `database/schema.pg.sql` | 🟡 écrit, à exécuter par vous : `npm run test:pg` (l'exécute dans un schéma temporaire et le contrôle) |
| P2 Couche d'accès asynchrone + migrations PostgreSQL | 🟡 écrit et testé sans serveur (50 tests, `npm run test:pg-unit`) ; validation sur votre PostgreSQL attendue |
| P3 `init.js` et jeux de données | 🟡 `init.pg.js` et les 3 jeux de données (`seed*.pg.js`) écrits, testés sans serveur ; validation sur votre PostgreSQL attendue |
| P4 Services (12) puis routes (21), recette après chaque module | 🟡 en cours sur la branche `feature/postgres` : infrastructure commune + modules convertis : années scolaires, matières, inscriptions, notifications, affectations, accès aux classes, liens parent-élève, enseignants, classes, parents, élèves, notes et résultats ; 54 tests de routes/services et 91 tests unitaires sans serveur ; détails dans `docs/PORTAGE_POSTGRESQL.md` §7 |
| P5 Sauvegarde/restauration `pg_dump` / `pg_restore` | ⬜ |
| P6 Recette 71/71 sur PostgreSQL + test de charge | ⬜ |
| P7 Retrait des dépendances SQLite de production et scripts PostgreSQL | ✅ |

## Phase 1 — Licences, clients et permissions (8 semaines, début décalé après la Phase 0 bis ; prévu initialement le 16/11/2026) — ⬜ à suivre
1. Semaines 1-2, noyau : tables de licences, service de calcul, tests de dates
2. Semaines 3-4, sécurité : chaîne de middleware, 25 permissions → module/action, limite d'utilisateurs
3. Semaines 5-6, interfaces : console principale, page « Licence expirée », bannières, matrice de permissions
4. Semaine 7, isolation et mode local : une base par client, fichier signé, horloge monotone, migration vers un client par défaut
5. Semaine 8, recette : 16 scénarios de la rubrique 25 + essai d'intrusion → **livrable v1.5**

## Phase 2 — Finance moderne et communication (mi-janvier → mi-mars 2027) — ⬜ → livrable v1.7
Passerelles SMS/WhatsApp/e-mail · échéanciers, remises, bourses · mobile money · relances · caisse, dépenses · assistant de démarrage et import Excel · double authentification

## Phase 3 — Académique, vie scolaire et portails (mi-mars → fin mai 2027) — ⬜ → livrable v2.0 bêta
Emploi du temps, cahier de textes · portail parents/élèves PWA · application enseignant hors ligne · appel par QR · bulletins avancés · messagerie, admission en ligne, santé · paie

## Phase 4 — Analyse, intelligence et intégrations (juin → mi-juillet 2027, à recaler) — ⬜ → livrable v2.0 candidate
Tableaux de direction · élèves à risque, prévision de recouvrement · assistant d'appréciations · API publique, webhooks, export comptable · (évaluation PostgreSQL : sans objet, remplacée par la Phase 0 bis)

## Phase 5 — Marché, pilotes et lancement (parallèle, janvier → août 2027) — ⬜
Offres et prix · 3 à 5 écoles pilotes · formation et support · bêta fermée · lancement commercial

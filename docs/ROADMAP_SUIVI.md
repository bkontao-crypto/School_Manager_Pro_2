# SCHOOL MANAGER PRO — ROADMAP ET SUIVI D'EXÉCUTION

**Fichier :** `docs/ROADMAP_SUIVI.md` (Avenant n°1, art. 70 bis)  
**Date d'établissement :** 22 novembre 2026 ; mis à jour le 23 novembre 2026 (lot Superadmin v0.69.0)  
**Version du suivi :** 0.24.0 (statuts inchangés depuis le 6 novembre 2026)  
**Référence du ZIP :** `school-manager-pro_v0.69.0_2026-11-23_phase05.zip` (code 0.69.0) ; dépôt Git propre `School_Manager_Pro_2.bundle` (basé sur v0.24.0)  
**Source :** `ROADMAP_SUIVI_SCHOOL_MANAGER_PRO_v0_24_0.md` (transcription du classeur Excel du 6 novembre 2026)

> **Règle de fidélité :** aucun statut, preuve, remarque, acquis ni anomalie du classeur n'a été modifié. Les pourcentages sont recalculés à partir des statuts (les formules Excel ne sont plus recopiées). Seules les sections 6 à 9 sont nouvelles. Aucun test n'a été exécuté pour établir ce document.

## 1. Échelle des statuts et pondération

| Statut | Poids | Signification |
|---|---|---|
| À faire | 0 | Tâche non commencée |
| En cours | 0.1 | Développement en cours |
| Développé | 0.25 | Code écrit, non relié aux données |
| Connecté à la base | 0.5 | Lit et écrit réellement dans PostgreSQL |
| Testé | 0.75 | Tests exécutés, résultats documentés |
| Validé | 1 | Confirmé par le commanditaire ou les critères d'acceptation : devient un acquis confirmé |
| Bloqué | 0 | Dépend d'une décision, d'un service ou d'une correction |
| Reporté | — | Différé par décision documentée (exclu du calcul) |

*Les poids sont une convention de l'agent, non imposée par l'ordonnance. Avancement = moyenne des poids des tâches, hors « Reporté ».*

## 2. Synthèse par phase

| Phase | Intitulé | Tâches | Validées | Testées | Bloquées | Avancement | État |
|---|---|---|---|---|---|---|---|
| 1 | Audit des exigences, règles métier, architecture générale | 4 | 0 | 0 | 0 | 25 % | En cours |
| 2 | Maquettes fonctionnelles, identité visuelle, UX | 4 | 0 | 0 | 0 | 3 % | En cours |
| 3 | Modèle relationnel PostgreSQL, dictionnaire, migrations | 5 | 0 | 1 | 0 | 29 % | En cours |
| 4 | Backend, API, authentification, sécurité fondamentale | 6 | 0 | 5 | 0 | 63 % | En cours |
| 5 | Superadmin, tenants, licences, contrats, packs | 14 | 1 | 3 | 1 | 36 % | En cours |
| 6 | Utilisateurs, profils, permissions, isolation multi-tenant | 6 | 1 | 3 | 0 | 58 % | En cours |
| 7 | Paramétrage des établissements, niveaux, classes, années | 4 | 0 | 1 | 0 | 56 % | En cours |
| 8 | Élèves, inscriptions, parents, dossiers numériques | 4 | 0 | 4 | 0 | 75 % | En cours |
| 9 | Enseignants, personnel, matières, emplois du temps | 3 | 0 | 0 | 0 | 33 % | En cours |
| 10 | Présences, retards, absences, alertes automatiques | 3 | 0 | 0 | 0 | 25 % | En cours |
| 11 | Examens, notes, calculs, délibérations, bulletins | 3 | 0 | 0 | 0 | 25 % | En cours |
| 12 | Finances, paiements, dépenses, comptabilité | 3 | 0 | 0 | 0 | 25 % | En cours |
| 13 | Stocks, achats, équipements, logistique | 3 | 0 | 0 | 0 | 25 % | En cours |
| 14 | Messagerie interne, statuts, accusés de lecture, notifications | 3 | 0 | 0 | 0 | 25 % | En cours |
| 15 | LMS, cours, documents, devoirs, évaluations en ligne | 2 | 0 | 0 | 0 | 25 % | En cours |
| 16 | RH, bibliothèque, cantine, transport, services complémentaires | 3 | 0 | 0 | 0 | 20 % | En cours |
| 17 | Statistiques avancées, tableaux de bord, intelligence artificielle | 3 | 0 | 0 | 0 | 25 % | En cours |
| 18 | PWA, hors ligne, sécurité renforcée, audits | 3 | 0 | 0 | 0 | 25 % | En cours |
| 19 | Tests finaux, corrections, documentation, pilote local | 3 | 0 | 0 | 0 | 25 % | En cours |
| **Global** | Moyenne sur toutes les tâches | **79** | **2** | **17** | **1** | **36 %** | |

*Ces pourcentages ne sont pas un taux d'achèvement : seules 2 tâches sont « Validées », et certains statuts « Testé » reposent sur des tests non rejoués sur votre PostgreSQL (voir §5 et §8).*

### Répartition par statut

| Statut | Nombre |
|---|---|
| À faire | 6 |
| En cours | 7 |
| Développé | 41 |
| Connecté à la base | 5 |
| Testé | 17 |
| Validé | 2 |
| Bloqué | 1 |
| Reporté | 0 |
| **Total** | **79** |

## 3. Tâches par phase

### Phase 1 — Audit des exigences, règles métier, architecture générale (25 %, En cours)

| Tâche | Statut | Preuve de test / référence | Remarque | Acquis confirmé |
|---|---|---|---|---|
| Relecture de l'ordonnance et de la directive | Développé | Documents lus ; rapport de préparation | Attente validation commanditaire ; Documents v0.7.0 non présents dans le ZIP v1.0 ; DECISIONS_ARCHITECTURE.md fait foi | Non |
| Analyse des règles métier, inventaire, dépendances, risques | Développé | docs/ARCHITECTURE.md | Documents v0.7.0 non présents dans le ZIP v1.0 ; DECISIONS_ARCHITECTURE.md fait foi | Non |
| Architecture générale | Développé | docs/ARCHITECTURE.md (isolation par schéma client) | Documents v0.7.0 non présents dans le ZIP v1.0 ; DECISIONS_ARCHITECTURE.md fait foi | Non |
| Roadmap détaillée et plan de tests | Développé | docs/ROADMAP_SUIVI.md, docs/PLAN_TESTS.md | Documents v0.7.0 non présents dans le ZIP v1.0 ; DECISIONS_ARCHITECTURE.md fait foi | Non |

### Phase 2 — Maquettes fonctionnelles, identité visuelle, UX (3 %, En cours)

| Tâche | Statut | Preuve de test / référence | Remarque | Acquis confirmé |
|---|---|---|---|---|
| Identité visuelle de base (bleu, blanc, gris) | En cours | frontend/styles/main.css ; docs/BANNIERE.md ; tests/banner-routes.test.js | Le ZIP v1.0 contient son propre client React/Tailwind (client/src) ; frontend/styles v0.7.0 non repris \| Ajout 06/11/2026 : bannière du haut personnalisable depuis Paramètres & sécurité (titre, sous-titre, bouton, image, assombrissement, couleur, hauteur, logo) avec aperçu en direct — docs/BANNIERE.md ; tests/branding-calc.test.js 5/5, tests/banner-routes.test.js 7/7, rendu vérifié dans Chromium. Statut inchangé (En cours). | Non |
| Page d'accueil minimale | À faire | frontend/index.html | Code v0.7.0 absent du ZIP fourni ; non repris | Non |
| Maquettes des tableaux de bord par profil | À faire | — | — | Non |
| Maquette de la messagerie (type WhatsApp) | À faire | — | — | Non |

### Phase 3 — Modèle relationnel PostgreSQL, dictionnaire, migrations (29 %, En cours)

| Tâche | Statut | Preuve de test / référence | Remarque | Acquis confirmé |
|---|---|---|---|---|
| Migrations plateforme 001 à 004 (public) | Connecté à la base | database/platform_migrations/001_platform.js ; tests/platform-live.test.js (PostgreSQL 16 réel) | 001 reconstruite sur le ZIP v1.0 et exécutée (appliquée puis idempotente) ; 002-004 de v0.7.0 non reconstruites (correctifs e-mail/superadmins couverts directement dans 001) | Non |
| Migrations client T001, T002 et seed S001 | Testé | database/schema.pg.sql + 001_baseline ; tests/pg-live.test.js 22/22 (PostgreSQL 16) | Schéma client du ZIP v1.0 (28 tables) créé dans un schéma isolé par client ; T001/T002/S001 de v0.7.0 non repris | Non |
| Dictionnaire de données | En cours | docs/DATA_DICTIONARY.md (partiel) | Domaines élèves, finances, etc. à concevoir | Non |
| Diagramme relationnel | À faire | — | — | Non |
| Migrations appliquées sur base réelle + test de retour arrière | En cours | pg-live 22/22 et platform-live 18/18 sur PostgreSQL 16.15 | Application réelle OK ; PostgreSQL 18 visé non disponible ici ; test de retour arrière non fait (migrations en avant seulement) | Non |

### Phase 4 — Backend, API, authentification, sécurité fondamentale (63 %, En cours)

| Tâche | Statut | Preuve de test / référence | Remarque | Acquis confirmé |
|---|---|---|---|---|
| Mots de passe (scrypt), jetons de session hachés | Testé | tests/platform-live.test.js ; tests/multitenant-e2e.test.js (serveur réel) | Superadmin ET utilisateurs des clients : jetons opaques hachés (8 h) en mode MULTI_TENANT=1 ; l'ancien jeton HMAC est refusé dans ce mode | Non |
| Verrouillage des tentatives de connexion | Testé | tests/platform-live.test.js ; tests/multitenant-e2e.test.js | Superadmin et clients : état en base, 5 échecs -> 15 min, par client et par compte | Non |
| Service de connexion/déconnexion | Testé | tests/multitenant-e2e.test.js (HTTP réel : connexion, /me, déconnexion révoque le jeton) | Mode un seul client (v1.0, HMAC) conservé quand MULTI_TENANT n'est pas à 1 | Non |
| Middlewares authentification et permissions | Testé | server/middleware/tenant.js ; tests/multitenant-e2e.test.js ; tests/smoke-get.test.js | Contexte client par requête (AsyncLocalStorage), licence contrôlée à chaque appel ; permissions du ZIP v1.0 (6 rôles/24 permissions) | Non |
| Routes HTTP /api/auth et accès PostgreSQL (pg) | Testé | tests/multitenant-e2e.test.js 13/13 ; tests/smoke-get.test.js (35 GET sur serveur réel) | Serveur réel + PostgreSQL 16 : /api/auth, /api/students, /api/dashboard, bulletins, etc. Fumée GET : 0 erreur 5xx après correction de 3 bugs v1.0 (A12) | Non |
| Limitation de débit, CSRF, validation des entrées, en-têtes | À faire | — | — | Non |

### Phase 5 — Superadmin, tenants, licences, contrats, packs (36 %, En cours)

| Tâche | Statut | Preuve de test / référence | Remarque | Acquis confirmé |
|---|---|---|---|---|
| Règles de licence (statuts, transitions, accès) — AC-1 | Validé | server/services/licence.js ; tests/platform-live.test.js ; décision D-E | Mêmes règles que l'acquis AC-1, RÉIMPLÉMENTÉES sur le ZIP v1.0 (18/18 sur base réelle) : relecture de la réimplémentation à confirmer | Oui |
| Services création client, statut, renouvellement, support | Testé | tests/platform-live.test.js (activation, prolongation, renouvellement, suspension, résiliation, transitions interdites) | Sur PostgreSQL réel ; « support » (accès support 30 min, D-F) non implémenté | Non |
| Quotas et attribution de pack sans rétroactivité | Testé | tests/platform-live.test.js | Attribution/non-rétroactivité testées ; modules du pack non encore appliqués aux routes ; quotas non appliqués lors des créations | Non |
| Contenu des 6 packs (modules, tarifs, quotas) | Bloqué | — | Décision D-C : contenu à fournir | Non |
| API Superadmin + tableau de bord Superadmin | En cours | server/routes/superadmin.js ; tests/superadmin-http.test.js | API testée ; blocage par licence branché sur les routes client (tests e2e) ; il manque l'interface du tableau de bord Superadmin | Non |
| Annonces générales, assistance, statistiques d'usage | À faire | — | — | Non |
| Packs : modification, duplication, archivage (art. 7) | Développé | server/services/platform.js ; server/routes/superadmin.js ; `tests/platform-calc.test.js` 12/12 ; `tests/superadmin-ext.test.js` 12/12 (base simulée) | Modification sans effet rétroactif sur les licences existantes. SQL enregistré par le harnais mais jamais exécuté sur PostgreSQL ; aucun écran | Non |
| Quotas du contrat : définition, consommation réelle, refus à la création (art. 5, 6) | Développé | server/middleware/quota.js (branché sur POST /students, /classes, /users) ; `tests/quota.test.js` 4/4 ; `tests/platform-calc.test.js` 12/12 ; `tests/superadmin-ext.test.js` 12/12 (base simulée) | Actif seulement en multi-client (MULTI_TENANT=1) ; comptage non vérifié sur PostgreSQL ; aucun écran | Non |
| Statuts de licence « essai » et « attente de renouvellement » (art. 6) | Développé | server/services/licence.js ; migration 004 ; `tests/platform-calc.test.js` | Ajout seulement : transitions et accès de l'acquis AC-1 inchangés (testés). Sémantique à valider (décision h) ; migration non exécutée | Non |
| Annonces de plateforme, demandes d'assistance, incidents techniques (art. 5) | Développé | routes /announcements, /support-requests, /incidents ; migration 004 ; `tests/platform-calc.test.js` 12/12 ; `tests/superadmin-ext.test.js` 12/12 (base simulée) | Annonces non affichées côté établissement ; aucun écran Superadmin pour ces modules | Non |
| Accès support justifié (motif, durée, journal) et recherche dans le journal d'audit (art. 5, 55) | Développé | routes /tenants/:id/support-access et /audit ; `tests/platform-calc.test.js` 12/12 ; `tests/superadmin-ext.test.js` 12/12 (base simulée) | L'autorisation est tracée ; aucun accès réel aux données client n'en dépend encore ; SQL non exécuté sur PostgreSQL | Non |
| Statistiques d'utilisation et historique des licences (art. 5, 6) | Développé | routes /stats, /tenants/:id/usage, /tenants/:id/history ; `tests/platform-calc.test.js` 12/12 ; `tests/superadmin-ext.test.js` 12/12 (base simulée) | Statistiques simples (licences par statut, échéances à 30 jours, assistance, incidents) ; SQL non exécuté sur PostgreSQL | Non |
| Migration plateforme 004 (additive) : statuts, code de licence, packs, annonces, assistance, incidents, accès support | Développé | database/platform_migrations/004_superadmin_ext.js | Jamais exécutée sur PostgreSQL ; élargit la contrainte de statut (anciennes valeurs conservées) ; code de licence généré pour les licences existantes | Non |
| Lanceur de tests honnête `npm test` (réussis / échoués / ignorés / non exécutables) | Testé | scripts/run-tests.js exécuté : 31 réussis, 0 échoué, 19 ignorés, 2 non exécutables sur 52 | Corrige l'absence de script `test` ; `--require-db` échoue si un test est ignoré | Non |

### Phase 6 — Utilisateurs, profils, permissions, isolation multi-tenant (58 %, En cours)

| Tâche | Statut | Preuve de test / référence | Remarque | Acquis confirmé |
|---|---|---|---|---|
| 19 profils par défaut et matrice de droits (proposition D-G) | Validé | database/defaults.js ; tests/profiles.test.js 12/12 ; tests/profiles-e2e.test.js 9/9 | Matrice validée par le commanditaire le 2026-11-02 (« Oui à toutes tes réponses »). 19 profils, 420 permissions | Oui |
| Seed SQL des rôles et permissions (350 permissions) | Testé | database/init.pg.js ; tests/pg-live.test.js 22/22 ; tests/profiles-e2e.test.js | Initialisation (et non seed SQL) : 19 rôles + 420 permissions créés dans chaque client ; un nouveau profil ou une nouvelle permission reçoit sa matrice sans écraser les réglages existants | Non |
| Validation hiérarchique des actions sensibles | Testé | server/routes/admin.js ; tests/rolechanges-e2e.test.js 6/6 (serveur réel) | Double validation des élargissements de droits (demandeur ≠ approbateur, refus, journal) ; réduction immédiate ; sans second administrateur : appliqué et signalé au journal. Autres actions sensibles (annulation de paiement, etc.) : Phase 12 | Non |
| Gestion des utilisateurs et profils personnalisés (API) | En cours | server/routes/admin.js ; tests/rolechanges-e2e.test.js ; tests/setup-e2e.test.js | Création de comptes par l'assistant (mot de passe provisoire) et API v1.0 ; profils personnalisés (création d'un nouveau profil) et interface à faire | Non |
| Droits par classe/niveau/période (évaluation sur données) | En cours | server/middleware/auth.js (scopeSql, canAccessStudent) ; tests/profiles-e2e.test.js | Périmètre par profil (all/teacher/parent/none) testé sur données réelles : enseignant = classes titulaires + intervenues, parent = ses enfants, élève = aucune donnée. Niveau/période et filtrage « données propres » de l'élève : Phase 8 | Non |
| Test d'isolation entre clients sur base réelle (Art. 52, 66) | Testé | tests/platform-live.test.js (3) ; tests/multitenant-e2e.test.js (isolation par l'API, cache, X-Tenant ignoré) | Isolation vérifiée en SQL et par HTTP, y compris la vérification publique d'une carte (un QR d'un client n'est pas valable chez un autre). Limite : même rôle PostgreSQL pour tous les schémas (A10) | Non |

### Phase 7 — Paramétrage des établissements, niveaux, classes, années (56 %, En cours)

| Tâche | Statut | Preuve de test / référence | Remarque | Acquis confirmé |
|---|---|---|---|---|
| Assistant de configuration guidée (18 étapes, Art. 58) | Testé | server/services/setup.js ; server/routes/setup.js ; tests/setup-e2e.test.js 13/13 (serveur réel, établissement neuf) | 18 étapes proposées par moi (la liste d'Art. 58 n'est pas dans le ZIP) : validation, transaction, idempotence, journal, clôture bloquée sans les 6 étapes obligatoires ; interface (écrans) non faite | Non |
| Niveaux, classes, sections, effectifs maximaux | Connecté à la base | server/services/setup.js (étapes niveaux, classes) ; tests/setup-e2e.test.js | Niveaux enregistrés comme liste de paramètres (pas de table dédiée) ; classes avec effectif maximal et série ; sections/filières à préciser | Non |
| Années scolaires et historisation | Connecté à la base | server/services/setup.js (étape annee) ; routes/years.js ; tests/setup-e2e.test.js | Création, année en cours, mode trimestre/semestre testés ; historisation (clôture d'année, archivage) à faire | Non |
| Système de notation et règles métier paramétrables (Art. 59) | Connecté à la base | server/services/setup.js (notation, absences, passage) ; tests/setup-e2e.test.js | Règles (barème, moyenne de passage, mentions, absences, redoublement) validées et enregistrées en base ; le calcul des bulletins ne les lit pas encore (Phase 11) | Non |

### Phase 8 — Élèves, inscriptions, parents, dossiers numériques (75 %, En cours)

| Tâche | Statut | Preuve de test / référence | Remarque | Acquis confirmé |
|---|---|---|---|---|
| Dossier élève, matricule permanent | Testé | tests/students-e2e.test.js 13/13 (serveur réel + PostgreSQL 16) | Matricule généré à la création, jamais modifiable (PUT ignoré), conservé lors des transferts, passages et redoublements. Dossier numérique : pièces jointes (table documents) non rejouées en test | Non |
| Inscriptions, transferts, redoublement, passage | Testé | tests/students-e2e.test.js ; routes enrollments/classes (v1.0) | Transfert interne, réinscription avec redoublement, passage en lot vers l'année suivante, capacité de classe, une seule inscription active par année, historique des mouvements. Transfert vers un autre établissement : statut « transféré » seulement | Non |
| Parents/tuteurs et accès différenciés | Testé | tests/profiles-e2e.test.js ; tests/students-e2e.test.js | Parent = ses enfants ; élève = lui seul (périmètre self, compte rattaché) ; l'élève est refusé partout ailleurs (discipline, finances, classes, autres élèves). Droits distincts père/mère/tuteur légal (is_legal_guardian) enregistrés mais non différenciés dans les droits d'accès | Non |
| Import en masse, cartes scolaires, QR Code | Testé | server/routes/student-extras.js ; server/routes/verify.js ; tests/students-e2e.test.js | Import CSV/JSON (≤ 2000 lignes, atomique, simulation, partial=1, doublons, parents liés sans doublon) ; carte avec QR signé (HMAC par établissement) et vérification publique minimale ; impression de la carte (mise en page PDF/photo) non faite | Non |

### Phase 9 — Enseignants, personnel, matières, emplois du temps (33 %, En cours)

| Tâche | Statut | Preuve de test / référence | Remarque | Acquis confirmé |
|---|---|---|---|---|
| Dossiers enseignants et historique des classes | Développé | server/routes/teachers.js (/:id/history, contrat, qualification, charge max) ; migration 006 (teacher_class_history + triggers) ; tests/timetable-e2e.test.js (écrit, NON exécuté : pas de PostgreSQL ici) | Historique alimenté par triggers sur affectations et titulariats (rétro-rempli à la date de la migration : dates antérieures inconnues) ; pièces jointes du dossier et écran non faits | Non |
| Matières, coefficients, programmes | Connecté à la base | server/routes/subjects.js (programmes) ; server/routes/assignments.js (PUT coefficient/volume par classe) ; tests/timetable-e2e.test.js (écrit, NON exécuté) | Coefficients par matière/classe déjà testés (Phase 7) ; programmes et volume horaire par classe : code écrit en Phase 9, à rejouer sur PostgreSQL avant passage à « Testé » | Non |
| Générateur d'emplois du temps et détection de conflits | Développé | server/services/timetable.js ; tests/timetable-engine.test.js 10/10 (moteur seul, sans base) ; server/routes/timetable.js + tests/timetable-e2e.test.js écrits, NON exécutés | Conflits enseignant/classe/salle/indisponibilité, génération gloutonne déterministe (1 créneau = 1 séance, durée médiane de la grille), séances non placées signalées, validation bloquée par les conflits ; pas d'optimisation des trous ni de contrainte de salles partagées ; aucun écran | Non |

### Phase 10 — Présences, retards, absences, alertes automatiques (25 %, En cours)

| Tâche | Statut | Preuve de test / référence | Remarque | Acquis confirmé |
|---|---|---|---|---|
| Appel numérique par classe/matière/séance | Développé | server/routes/attendance-extras.js (/session) ; migration 007 (session_attendance) ; tests/attendance-e2e.test.js (écrit, NON exécuté) | Appel par classe/matière/créneau lié à l'emploi du temps ; contrôle enseignant = ses matières ; consolidation en absence journalière si absent à toutes les séances ; aucun écran | Non |
| Alertes sans doublon, état d'envoi | Développé | server/services/attendance-alerts.js + tests/attendance-alerts.test.js 8/8 (règles, sans base) ; attendance_alerts UNIQUE(élève, règle, période) ; e2e écrit, NON exécuté | Seuils 5 absences / 4 retards sur 30 j, 3 jours consécutifs : choisis par moi, à valider. État d'envoi = notification interne (en attente / envoyée / échec, essais, erreur) ; pas de SMS ni courriel | Non |
| Justificatifs et validation | Développé | server/routes/attendance-extras.js (/justifications) ; migration 007 ; tests/attendance-e2e.test.js (écrit, NON exécuté) | Dépôt, chevauchement refusé, validation par un autre utilisateur, conversion des absences de la période ; pièce = référence texte (pas de fichier joint) ; le parent ne peut pas déposer (pas de droit justifications) | Non |

### Phase 11 — Examens, notes, calculs, délibérations, bulletins (25 %, En cours)

| Tâche | Statut | Preuve de test / référence | Remarque | Acquis confirmé |
|---|---|---|---|---|
| Saisie, validation, verrouillage des notes | Développé | server/routes/grades.js (submit / validate / reopen / lock) ; migration 008 ; tests/grades-e2e.test.js (écrit, NON exécuté) | Évaluation ouverte -> soumise -> validée ; réouverture motivée ; verrouillage de période par classe (exige toutes les évaluations validées) ; professeur principal valide sa classe ; pas de séparation déposant/valideur ; aucun écran | Non |
| Calcul paramétrable des moyennes et classements | Développé | server/services/grading.js + tests/grading.test.js 8/8 (moteur seul, sans base) ; branché dans results.pg.js, e2e écrit, NON exécuté | Paramètres : décimales, moyenne de passage, notes manquantes, mode de classement, mentions, seulement les évaluations validées. Défauts = ancien calcul (testé). Pas de moyenne par domaine ni de note éliminatoire | Non |
| Bulletins PDF/Excel avec QR de vérification | Développé | server/routes/bulletins.js (QR, émissions, xlsx) ; server/routes/verify.js ; server/services/qrpdf.js (dessin QR testé) ; e2e écrit, NON exécuté | PDF individuel/classe avec QR vers /api/verify/bulletin ; Excel = résultats de classe (pas de bulletin individuel Excel) ; le rendu PDF complet n'a pas tourné ici (modules pg et qrcode absents) | Non |

### Phase 12 — Finances, paiements, dépenses, comptabilité (25 %, En cours)

| Tâche | Statut | Preuve de test / référence | Remarque | Acquis confirmé |
|---|---|---|---|---|
| Frais, échéances, paiements partiels, reçus numérotés | Développé | server/routes/payments.js (compteur de reçus, rattachement caisse) ; migration 009 ; tests/finance-calc.test.js 5/5 (pur) ; tests/finance-e2e.test.js (écrit, NON exécuté) | Barème, échéances et paiements partiels existaient déjà ; ajouts : numérotation continue par année civile (sans trou, concurrence couverte par un test e2e non exécuté), anciens reçus conservés | Non |
| Annulation avec motif et validation hiérarchique | Développé | server/routes/payment-cancellations.js ; tests/finance-e2e.test.js (écrit, NON exécuté) | Demande par le comptable/caissier, approbation par un détenteur de finance.cancel (directeur), refus motivé, demandeur ≠ valideur ; annulation directe conservée pour finance.cancel ; aucun écran | Non |
| Caisses, dépenses, budgets, rapports | Développé | server/routes/cash.js, expenses.js, budgets.js ; server/services/finance-calc.js ; migration 009 ; tests e2e écrits, NON exécutés | Sessions de caisse avec écart justifié, dépenses validées (≠ saisisseur), budgets par catégorie avec contrôle de dépassement, rapports en JSON ; pas d'export PDF/Excel des rapports financiers ; aucun écran | Non |

### Phase 13 — Stocks, achats, équipements, logistique (25 %, En cours)

| Tâche | Statut | Preuve de test / référence | Remarque | Acquis confirmé |
|---|---|---|---|---|
| Articles, mouvements, inventaires, seuils | Développé | server/routes/stock.js ; migration 010 ; tests/logistics.test.js 8/8 (règles de stock, sans base) ; tests/logistics-e2e.test.js (écrit, NON exécuté) | Mouvements sans stock négatif (verrou d'article, course à 5 sorties couverte par un test e2e non exécuté), motif obligatoire, alerte de seuil au franchissement, inventaire avec régularisation, valorisation ; pas de bons de commande ni fournisseurs ; aucun écran | Non |
| Fiches d'équipement et maintenance | Développé | server/routes/equipment.js ; migration 010 ; tests/logistics.test.js (échéances et cycle des ordres) ; e2e écrit, NON exécuté | Fiches, périodicité préventive, panne -> ordre correctif -> démarrage -> clôture -> remise en service, réforme motivée ; pas d'amortissement ni de pièces consommées liées au stock ; aucun écran | Non |
| Véhicules et transport scolaire | Développé | server/routes/transport.js ; migration 010 ; tests/logistics.test.js (échéances, conflits, capacité) ; e2e écrit, NON exécuté | Véhicules, chauffeurs, tournées avec arrêts, affectation avec contrôle de capacité (course testée en e2e non exécuté), manifeste, alertes d'échéances ; pas de suivi GPS, de présence à bord ni de notification aux parents ; écran de consultation des véhicules et tournées ajouté (22/11/2026) | Non |

### Phase 14 — Messagerie interne, statuts, accusés de lecture, notifications (25 %, En cours)

| Tâche | Statut | Preuve de test / référence | Remarque | Acquis confirmé |
|---|---|---|---|---|
| Conversations, groupes, WebSocket | Développé | server/routes/messaging.js ; server/services/ws.js (WebSocket RFC 6455 sans dépendance) ; server/services/realtime.js ; migration 011 ; tests/realtime.test.js 14/14 EXÉCUTÉS (vrais WebSocket sur serveur HTTP local) ; tests/messaging-e2e.test.js écrit, NON exécuté ; Messagerie type WhatsApp : client Messages.tsx (typage strict vérifié avec déclarations React minimales, build Vite NON exécuté) ; pièces jointes tests/files.test.js 9/9 et tests/attachments-upload.test.js 7/7 EXÉCUTÉS, tests/messaging-files-e2e.test.js écrit NON exécuté | Conversations directes (idempotentes) et groupes (admin, ajout, départ, promotion) ; WebSocket testé pour de vrai ici (poignée de main, trames, ping/pong, limites) ; la persistance et les droits n'ont pas tourné sur PostgreSQL ; aucun écran ; ajouts : photos, vidéos (option du contrat), documents, liens, réponse, vu par, médias | Non |
| Coches envoyé/délivré/lu, présence en ligne | Développé | server/services/messaging.js + messaging-calc.js ; tests/realtime.test.js (règles de coches, présence) exécutés ; e2e écrit, NON exécuté | Coches envoyé/délivré/lu agrégées pour un groupe ; délivré à la connexion du destinataire ; lu par API ou WebSocket ; présence en ligne/hors ligne avec dernière connexion, limitée aux interlocuteurs ; présence et tickets en mémoire (un seul processus) ; « vu » = coches bleues, « vu à HH:MM » (dernière connexion), « écrit… » côté client | Non |
| Centre de notifications unifié | Développé | server/routes/notifications.js (/center, lu par utilisateur) ; migration 011 ; tests/realtime.test.js (fusion et badge) exécuté ; routes.pg.test.js adapté sans exécution ; e2e écrit, NON exécuté | Fusion tâches (selon les droits), messages non lus et notifications ; l'état lu devient par utilisateur (avant : partagé par rôle) ; pas de poussée temps réel des notifications ; cloche du client inchangée et compatible ; aucun écran du centre | Non |

### Phase 15 — LMS, cours, documents, devoirs, évaluations en ligne (25 %, En cours)

| Tâche | Statut | Preuve de test / référence | Remarque | Acquis confirmé |
|---|---|---|---|---|
| Espaces de cours et publication ciblée | Développé | server/routes/lms.js (cours, contenus, publication ciblée, accès par rôle) ; server/services/lms-calc.js ; migration 013 ; tests/lms-calc.test.js 16/16 et tests/lms-routes.test.js 17/17 (base simulée, exécutés) ; tests/lms-e2e.test.js (écrit, NON exécuté) ; docs/PHASE15_LMS.md | Cours par classe/matière (enseignant = ses couples, parent/élève = cours publiés de la classe), contenus texte/lien, fenêtre de disponibilité, audience classe ou élèves ciblés, notifications. Droits LMS de l'élève en attente (D-H) ; pas de dépôt de fichiers ni de classes virtuelles ; aucun écran ; migration 013 jamais exécutée sur PostgreSQL | Non |
| Devoirs, quiz, suivi de progression | Développé | server/routes/lms.js (devoirs, remises, correction, quiz, tentatives, résultats, progression) ; lms-calc.js ; tests/lms-calc.test.js ; tests/lms-routes.test.js (réponse jamais envoyée à l'élève, retard, tentative expirée, plafond, double envoi) ; tests/lms-e2e.test.js (11 tests, NON exécuté) | Devoirs avec remise (retard, remplacement, correction figée), quiz unique/multiple/vrai-faux/réponse courte, correction automatique, chronomètre contrôlé côté serveur (tolérance 30 s), une seule tentative ouverte (index unique), progression par élève et par classe ; notes non transférées aux bulletins ; aucun écran | Non |

### Phase 16 — RH, bibliothèque, cantine, transport, services complémentaires (20 %, En cours)

| Tâche | Statut | Preuve de test / référence | Remarque | Acquis confirmé |
|---|---|---|---|---|
| RH : dossiers, congés, paie paramétrable | Développé | server/routes/hr.js (dossiers, contrats, congés, paie, self-service) ; server/services/hr-calc.js ; migration 015 ; tests/hr-calc.test.js 12/12 et tests/hr-routes.test.js 16/16 (base simulée, exécutés) ; tests/hr-e2e.test.js (7 tests, écrit, NON exécuté) ; docs/PHASE16_RH.md | Dossiers et contrats (un seul actif), congés (jours ouvrés, fériés, soldes, validation par une autre personne), rubriques de paie paramétrables, campagnes mensuelles calculées puis validées par une autre personne et figées, export CSV sécurisé ; salaires cachés sans payroll.read et absents de l'audit. Moteur générique SANS barème légal ; présences/planning/évaluations/sanctions du personnel non faits ; aucun écran ; migration 015 jamais exécutée sur PostgreSQL | Non |
| Bibliothèque | Développé | server/routes/library.js (catalogue, exemplaires, prêts, retours, prolongations, perte, réservations, pénalités, réglages) ; server/services/library-calc.js ; migration 014 ; tests/library-calc.test.js 9/9 et tests/library-routes.test.js 12/12 (base simulée, exécutés) ; tests/library-e2e.test.js (7 tests, écrit, NON exécuté) ; docs/PHASE16_BIBLIOTHEQUE.md | Prêts élèves et enseignants (plafonds, échéance, prolongation), file de réservations FIFO avec retenue de 3 jours, pénalités de retard (tarif 0 par défaut) et de perte, blocage si retard ou impayés, ISBN contrôlé. Aucun écran ; élèves et parents sans accès au catalogue (D-I) ; pénalités non liées au module Finance ; migration 014 jamais exécutée sur PostgreSQL | Non |
| Cantine, extrascolaire, tickets, réunions | En cours | server/routes/canteen.js, tickets.js, meetings.js ; server/services/services-calc.js ; migration 016 ; tests/services-calc.test.js 8/8 et tests/services-routes.test.js 14/14 (base simulée, exécutés) ; tests/services-e2e.test.js (4 tests, écrit, NON exécuté) ; docs/PHASE16_SERVICES.md | FAIT (code, non exécuté sur PostgreSQL) : cantine (formules, abonnements, menus, repas servis, facturation du mois), tickets d'assistance (échéances, notes internes, cycle de traitement), réunions (conflits d'agenda, présences, procès-verbal, décisions). NON FAIT : extrascolaire (aucun module de droits dans la matrice, D-K). Aucun écran ; cantine non reliée à Finance | Non |

### Phase 17 — Statistiques avancées, tableaux de bord, intelligence artificielle (25 %, En cours)

| Tâche | Statut | Preuve de test / référence | Remarque | Acquis confirmé |
|---|---|---|---|---|
| Tableaux de bord par profil | Développé | server/services/direction.js ; tests/direction.test.js 3/3 ; client/src/pages/Dashboard.tsx | Centre de pilotage avec blocs selon droits ; indicateurs null si pas de données | Non |
| Alertes intelligentes et analyses (désactivables) | Développé | server/services/ai-assistant.js ; tests/ai-assistant.test.js 4/4 ; réglage alerts_intelligent_enabled | Analyses déterministes désactivables ; intégrées au dashboard | Non |
| Assistant IA scolaire soumis à contrat | Développé | server/routes/ai.js ; features.ai_assistant ; tests/ai-assistant.test.js | Activé uniquement si contrat (défaut false) ; suggestions par mots-clés | Non |

### Phase 18 — PWA, hors ligne, sécurité renforcée, audits (25 %, En cours)

| Tâche | Statut | Preuve de test / référence | Remarque | Acquis confirmé |
|---|---|---|---|---|
| PWA : manifest, icônes, service worker minimal | Développé | client/public/manifest.webmanifest ; client/public/sw.js ; client/index.html | Manifest + SW minimal + enregistrement ; icônes placeholder | Non |
| Mode hors ligne et synchronisation avec conflits | Développé | client/public/sw.js (cache-first assets, network-first API) | Coquille hors ligne + cache API ; pas de file de synchro avancée ni conflits | Non |
| Audits de sécurité complets | Développé | server/index.js (CSP + Permissions-Policy) ; docs/PHASE18_PWA_SECURITE.md | En-têtes renforcés + checklist d'audit minimale ; audit formel externe restant | Non |

### Phase 19 — Tests finaux, corrections, documentation, pilote local (25 %, En cours)

| Tâche | Statut | Preuve de test / référence | Remarque | Acquis confirmé |
|---|---|---|---|---|
| Tests de résistance, sauvegarde/restauration vérifiée | Développé | tests/backup.pg.test.js ; docs/PROCEDURE_SAUVEGARDE.md ; scripts/load-test-note.md | Sauvegarde testée ; procédure de restauration documentée ; note de charge | Non |
| Documentation et guides (21 livrables, Art. 69) | Développé | docs/GUIDE_UTILISATEUR.md ; docs/PILOTE_LOCAL.md ; docs/PHASE*.md ; docs/DEPLOIEMENT.md | Guides utilisateur, pilote, phases et déploiement consolidés | Non |
| Pilote local et préparation au déploiement | Développé | docs/PILOTE_LOCAL.md | Checklist complète de pilote local ; déploiement distant soumis à autorisation expresse | Non |

## 4. Registre des acquis confirmés (cumulatif)

| N° | Acquis | Portée exacte | Preuve | Version | Validation |
|---|---|---|---|---|---|
| AC-1 | Règles de licence : transitions, expiration = accès limité sans suppression, suspendu/résilié/en préparation = bloqué, résilié final (D-E) | Logique applicative seule ; ni base réelle ni HTTP | tests/services.test.js (tests 10-13) ; 36/36 réussis | 0.5.0 (inchangé en 0.7.0) | 2026-11-01 (« Oui » du commanditaire) |

*Un acquis ne peut être retiré ou modifié qu'avec une mention explicite, un motif et la version concernée (art. 70 bis).*

## 5. Anomalies et décisions (reprises du classeur : 81 références, dont 65 ouvertes ou rouvertes)

| Réf. | Description | État |
|---|---|---|
| A1 | Isolation « un schéma par client » appliquée par défaut (déjà validée le 26/10) ; archives précédentes absentes de ce ZIP | Résolue le 2026-11-01 : base de travail = ZIP v1.0 fourni, v0.7.0 reconstruit dessus (choix du commanditaire) |
| A2 | Plateforme : e-mails uniques (superadmins), audit en ajout seul (UPDATE/DELETE/TRUNCATE refusés) — SQL exécuté sur PostgreSQL 16 | Résolue côté plateforme (testée sur base réelle) ; audit des clients : triggers v1.0 testés (22/22) |
| A3 | PWA : icônes, service worker, manifest servi ; non testé au navigateur | Rouverte : code PWA v0.7.0 absent du ZIP, tâche remise à « À faire » |
| A5 | Serveur réel démarré (Node 22), /api/health et 35 requêtes GET vérifiés sur PostgreSQL 16 ; npm install effectué ici | Résolue (sur PostgreSQL 16) |
| A6 | SQL (schema.pg.sql, migrations, init, seed, plateforme) exécuté sur PostgreSQL 16.15 réel, tous tests verts. Reste à rejouer sur PostgreSQL 18 (cible) | Partiellement résolue — à confirmer sur PG 18 |
| A7 | En MULTI_TENANT=1 tous les jetons sont opaques (HMAC refusé). JWT_SECRET et database/.secret ne servent plus qu'en mode un seul client | Résolue en multi-client — à retirer après confirmation D-D |
| A8 | Message unique côté Superadmin et clients (« Identifiants invalides ») ; l'état de licence n'est révélé qu'après authentification réussie | Corrigée — compromis à confirmer |
| A4 | Statut « Exécuté » absent de l'échelle de l'Avenant 1 | Résolue en 0.3.0 |
| A9 | Reconstruit : cœur plateforme, 19 profils et matrice de droits. NON repris de v0.7.0 : seeds S001, PWA, documents v0.7.0, validation hiérarchique (workflow) | Partiellement résolue |
| A10 | Un seul rôle PostgreSQL accède à tous les schémas : l'isolation repose sur search_path côté application. Un rôle par client (GRANT limité) est à définir en Phase 4 | Ouverte — à décider |
| A11 | Blocage par licence (bloqué / lecture seule) branché sur toutes les routes /api via server/middleware/tenant.js, réévalué à chaque requête | Résolue (testée par HTTP réel) |
| A12 | Bugs de la v1.0 sous PostgreSQL trouvés par le test de bout en bout et corrigés : alias SQL sans AS (month ×3 dans dashboard, year dans fiche élève) -> erreurs 500 ; fonction safe() absente (bulletins) -> erreur 500, désormais sans remontée de répertoire | Résolue |
| A13 | Chaque client ouvre son propre pool (10 connexions) ; verrou consultatif des matricules partagé par tous les schémas (contention seulement) ; nombre de clients simultanés à borner | Ouverte — à dimensionner |
| A14 | Aucun test de charge ni de bascule PostgreSQL 18 ; recette PDF/XLSX/CSV et rapports financiers (P4o) toujours à faire | Ouverte |
| A15 | Informaticien et directeur n'ont pas users.manage (administrateur seul) pour éviter l'auto-élévation de privilèges ; à confirmer. Le profil « élève » n'a aucun droit de données tant que le filtrage propriétaire n'existe pas (Phase 8) | Confirmée le 2026-11-02 |
| A16 | Double validation des élargissements de droits implémentée et testée (le demandeur ne peut pas approuver). Sans second administrateur actif, la modification s'applique et le journal l'indique | Résolue (testée) |
| A17 | Étapes de l'assistant (18) définies par moi en l'absence de la liste d'Art. 58 : à comparer avec votre texte ; les règles de notation sont stockées mais pas encore utilisées par le calcul des bulletins (Phase 11) | Ouverte — à relire |
| A18 | Aucune interface (écran) pour l'assistant, la double validation ni le tableau de bord Superadmin : API seulement | Partiellement résolue (22/11/2026) : écran Superadmin (`#/superadmin`) avec tenants, création, statut, fonctionnalités, packs et journal d'audit. |
| A19 | Le QR de la carte pointe vers /api/verify/... de ce serveur : l'adresse publique réelle (nom de domaine) doit être configurée au déploiement ; la vérification ne montre que prénom, initiale, classe, situation | Ouverte — à régler au déploiement |
| A20 | Le profil élève lit ses notes, présences et bulletins mais n'a pas encore d'écran ; bulletin d'un élève sans notes renvoie 400 (comportement v1.0) | Ouverte |
| A21 | Phase 9 : migration 006 (triggers plpgsql, 6 tables), routes /api/timetable, historique enseignant, programmes : code écrit et syntaxe vérifiée ; le moteur pur est testé (10/10) mais la migration et tests/timetable-e2e.test.js (11 tests) n'ont jamais été exécutés sur PostgreSQL | Ouverte — à rejouer (npm run test:pg puis test:platform) |
| A22 | Aucun écran pour la Phase 9 (grille horaire, emploi du temps, indisponibilités, programmes, historique) : API seulement | Partiellement résolue (22/11/2026) : écran de visualisation de l’emploi du temps ajouté. |
| A23 | Génération d'emploi du temps : heuristique gloutonne (30 essais, graine fixe). Elle ne garantit pas l'optimum et signale les séances non placées ; 1 séance = 1 créneau, volume converti selon la durée médiane des créneaux ; salle = salle de la classe | Ouverte — à relire avec un exemple réel d'établissement |
| A24 | Permission timetable.update sans timetable.validate : ne peut pas modifier une séance validée (par défaut seuls administrateur, directeur et directeur des études valident) ; à confirmer | Ouverte — à confirmer |
| A25 | Phase 10 : migration 007, routes /api/attendance (session, alertes, justificatifs) : syntaxe vérifiée, règles d'alerte testées (8/8) ; migration et tests/attendance-e2e.test.js (10 tests) jamais exécutés sur PostgreSQL. Même constat pour la Phase 9 (A21) | Ouverte — à rejouer (npm run test:pg puis test:platform) |
| A26 | Aucun écran pour la Phase 10 (appel, alertes, justificatifs) : API seulement | Ouverte |
| A27 | Seuils d'alerte (5 absences, 4 retards, 3 jours consécutifs, fenêtre 30 jours, dimanche fermé) définis par moi ; une alerte = une notification interne aux rôles directeur, surveillant général, administrateur | Ouverte — à valider |
| A28 | Justificatifs : référence texte seulement (pas de pièce jointe) ; parents et élèves n'ont pas de droit de dépôt (matrice D-G) ; le déposant ne peut pas valider son propre justificatif | Ouverte — à confirmer |
| A29 | Changement de comportement : l'ancienne notification « Absence importante » (exactement 5 absences) est remplacée par les alertes dédupliquées, y compris dans l'appel journalier | Ouverte — à confirmer |
| A30 | Phase 11 : migration 008, workflow des notes, configuration de calcul, QR de bulletin, export Excel : syntaxe vérifiée, moteur de calcul et dessin du QR testés (8/8) ; migration, routes et tests/grades-e2e.test.js (10 tests) jamais exécutés sur PostgreSQL. Même constat Phases 9 et 10 (A21, A25) | Ouverte — à rejouer (npm run test:pg puis test:platform) |
| A31 | Rendu PDF du bulletin avec QR (modules pg et qrcode requis) non exécuté ici ; seul le dessin du QR à partir d'une matrice factice est testé. Vérifier visuellement un bulletin et scanner le QR | Ouverte — recette visuelle |
| A32 | Aucun écran pour la Phase 11 (saisie/validation, verrouillage, configuration, bulletins) : API seulement | Ouverte |
| A33 | Vérification publique du bulletin : divulgue prénom, initiale du nom, classe, période, moyenne et rang à toute personne qui détient le QR ; à valider au regard de la protection des données des mineurs. Les anciens bulletins archivés n'ont pas de QR | Ouverte — à valider |
| A34 | Valideurs : administrateur, directeur, directeur des études (toutes classes) et professeur principal (sa classe). Rien n'empêche la même personne de soumettre puis valider ; évaluations existantes restent « ouvertes » (modifiables) tant qu'on ne les soumet pas | Ouverte — à confirmer |
| A35 | « Bulletins PDF/Excel » : Excel limité aux résultats de classe ; pas de bulletin individuel en Excel. Choix de calcul à confirmer (note manquante, classement ex æquo, mentions par défaut 16/14/12/10) | Ouverte — à confirmer |
| A36 | Phase 12 : migration 009, routes finance, caisse, dépenses, budgets : syntaxe vérifiée, calculs purs testés (5/5) ; migration et tests/finance-e2e.test.js (9 tests) jamais exécutés sur PostgreSQL ; tests/routes.pg.test.js adapté au compteur de reçus sans exécution. Même constat Phases 9 à 11 (A21, A25, A30) | Ouverte — à rejouer (npm run test:pg, test:pg-unit puis test:platform) |
| A37 | Aucun écran pour la Phase 12 (caisse, dépenses, budgets, demandes d'annulation, rapports) : API seulement ; rapports en JSON, sans export PDF/Excel | Ouverte |
| A38 | Séparation des tâches financière définie par moi : le demandeur d'annulation ne l'approuve pas ; le saisisseur d'une dépense ne la valide ni ne la rejette. Une école à un seul administrateur ne peut donc pas valider ses propres dépenses (le directeur doit le faire) | Ouverte — à confirmer |
| A39 | Caisse : un paiement en espèces est rattaché à la session ouverte de l'encaisseur ; sans session ouverte il est accepté mais non rattaché (non bloquant). Une dépense validée après la clôture ne modifie pas l'écart déjà clôturé | Ouverte — faut-il imposer une session ouverte pour encaisser en espèces ? |
| A40 | Budgets : un dépassement bloque la validation sauf confirmation explicite (accept_over_budget, tracée) ; une catégorie sans budget n'est pas bloquante ; 6 catégories de dépense par défaut créées par la migration | Ouverte — à confirmer |
| A41 | Reçus : compteur par année civile (REC-AAAA-NNNNNN), initialisé à partir des reçus existants ; le numéro d'un reçu annulé n'est jamais réutilisé ; format inchangé pour les anciens reçus | Ouverte — à confirmer (année civile ou scolaire) |
| A42 | Phase 13 : migration 010 et routes stock, équipements, transport : syntaxe vérifiée, règles pures testées (8/8) ; migration et tests/logistics-e2e.test.js (14 tests dont courses de concurrence) jamais exécutés sur PostgreSQL. Même constat Phases 9 à 12 (A21, A25, A30, A36) | Ouverte — à rejouer (npm run test:pg puis test:platform) |
| A43 | Aucun écran pour la Phase 13 (stock, inventaires, équipements, maintenance, tournées, affectations, alertes) : API seulement | Partiellement résolue (22/11/2026) : écran de consultation et mouvements de stock ajouté. |
| A44 | Stock : sortie et ajustement exigent un motif ; l'ajustement manuel exige le droit de modification ; à la clôture d'un inventaire l'écart est calculé par rapport au stock actuel (pas au stock du début d'inventaire) ; une seule alerte « Stock bas » (économe et directeur) à chaque franchissement du seuil | Ouverte — à confirmer |
| A45 | Maintenance : toute fin d'ordre (préventive ou corrective) met à jour la date de dernière maintenance ; l'annulation d'un ordre remet l'équipement en service s'il ne reste aucun ordre actif ; la panne est signalée par le droit « maintenance : créer » (économe, responsable transport) | Ouverte — à confirmer |
| A46 | Transport : un élève n'a qu'une seule affectation active (pas de tournée matin et soir distinctes) ; conflit véhicule/chauffeur comparé à heure de départ identique seulement ; chauffeurs indépendants des comptes utilisateurs et des RH ; échéances signalées à 30 jours | Ouverte — à confirmer |
| A47 | Hors périmètre de la Phase 13 tel que défini : bons de commande/fournisseurs (module achats), amortissement des équipements, suivi GPS, notification des parents | Ouverte — à planifier si souhaité |
| A48 | Base de travail : le projet fourni le 03/11/2026 (design « Centre de pilotage », direction.js, tests/direction.test.js 3/3 exécuté) contenait déjà les Phases 9 à 13 ; comparaison fichier par fichier : seuls le client (Layout, ui, index.css, Dashboard, Tailwind), dashboard.js, direction.js et package.json (start:prod Windows) différaient. Il sert désormais de référence ; rien de leur design n'a été modifié | Décision appliquée |
| A49 | Phase 14 : migration 011, routes messagerie et centre de notifications : syntaxe vérifiée, WebSocket et règles testés pour de vrai (14/14) ; migration, droits, persistance et tests/messaging-e2e.test.js (10 tests) jamais exécutés sur PostgreSQL. Même constat Phases 9 à 13 (A21, A25, A30, A36, A42) | Ouverte — à rejouer (npm run test:pg, test:pg-unit puis test:platform) |
| A50 | Aucun écran pour les Phases 9 à 14 dans le nouveau design : le menu latéral et les pages (messages, centre de notifications, emplois du temps, stock, transport…) restent à créer côté client ; le tableau de bord Centre de pilotage lit déjà les données de finance, stock, équipements et transport | Ouverte — à planifier |
| A51 | Déploiement WebSocket : un reverse proxy (nginx, Caddy…) doit transmettre l'en-tête Upgrade pour /ws ; tickets et présence sont en mémoire donc un seul processus serveur (plusieurs instances exigeraient un stockage partagé, par exemple Redis) | Ouverte — à documenter selon votre hébergement |
| A52 | Règles de messagerie définies par moi : parent -> personnel seulement et pas de création de groupe ; élève n'écrit pas ; un membre ajouté à un groupe voit l'historique ; pas de modification, suppression, pièce jointe ni message supprimé pour tous ; limite 4 000 caractères et 100 membres | Ouverte — à confirmer |
| A53 | Notifications : l'état « lu » passe de partagé par rôle à par utilisateur (les notifications déjà lues avant la mise à jour restent lues pour tous) ; pas de poussée temps réel des notifications, seulement des messages | Ouverte — à confirmer |
| A54 | Messagerie type WhatsApp (client) : écrite dans votre design ; contrôle de types TypeScript strict réussi mais avec des déclarations React minimales (react et vite non installés ici) ; npm run build, rendu visuel et essai sur téléphone jamais faits : à vérifier (mise en page mobile, visionneuse, lecteur vidéo) | Ouverte — recette visuelle |
| A55 | Vidéo par contrat : choisie par le superadmin à la création du client (features dans POST /api/superadmin/tenants) ou modifiée ensuite ; vidéo désactivée par défaut pour un nouveau contrat ; installation à un seul établissement : active sauf FEATURE_MESSAGING_VIDEO=0 ; limite 1 à 200 Mo par contrat. Aucun écran superadmin n'existe dans le projet (API seulement) | Ouverte — à confirmer (défaut désactivé ? écran superadmin ?) |
| A56 | Stockage des pièces jointes : dossier uploads (volume Docker), non inclus dans les sauvegardes de la base ; pas de quota par établissement ; pas d'analyse antivirus ; liens d'affichage signés valables 1 h ; HEIC/AVIF refusés avec message clair | Ouverte — à décider (sauvegarde des fichiers, quotas) |
| A57 | Déploiement : le reverse proxy doit transmettre Upgrade pour /ws et autoriser des corps volumineux (nginx : client_max_body_size) ; documenté dans docs/MESSAGERIE.md | Ouverte — à appliquer selon votre hébergement |
| A58 | Liens : cliquables (http/https seulement) avec puce du domaine ; aucun aperçu riche (le serveur ne fait aucune requête vers des sites externes : risque SSRF et vie privée) | Décision appliquée — à confirmer |
| A59 | Phase 14 (suite) : migration 012, migration plateforme 003, routes de pièces jointes, tests/messaging-files-e2e.test.js (13 tests) jamais exécutés sur PostgreSQL. Même constat Phases 9 à 14 (A21, A25, A30, A36, A42, A49) | Ouverte — à rejouer (npm run test:pg, test:pg-unit puis test:platform) |
| A60 | Base de travail : v0.19.0 fournie le 03/11/2026 (Phase 14 déjà réalisée). Mon implémentation parallèle de la Phase 14, bâtie sur v0.17.0 avant réception de cette version, est abandonnée et non livrée ; la Phase 15 est développée sur v0.19.0 | Décision appliquée |
| A61 | Phase 15 : migration 013, routes /api/lms et tests/lms-e2e.test.js (11 tests) jamais exécutés sur PostgreSQL ; règles pures (16/16) et routes (17/17) testées pour de vrai sur base simulée. Même constat Phases 9 à 14 (A21, A25, A30, A36, A42, A49, A59) | Ouverte — à rejouer (npm run test:pg, test:pg-unit, test:platform puis node tests/lms-e2e.test.js) |
| A62 | Droits LMS : dans la matrice validée D-G, le profil élève n'a AUCUN droit lms_* (il ne peut donc rien consulter ni rendre) et le parent n'a que lms_courses en lecture (il ne voit ni devoirs ni quiz). defaults.js est resté inchangé ; la proposition D-H ci-dessous est à valider avant de l'appliquer | Ouverte — décision D-H |
| A63 | Règles pédagogiques choisies par moi : date limite incluse, retard seulement si autorisé, remplacement avant correction, correction = remise figée ; quiz : tolérance 30 s, tentative en retard notée 0, note retenue meilleure ou dernière, choix multiple = (bonnes − mauvaises) / nombre de bonnes avec plancher 0, réponse courte sans accents ni casse, résultats immédiat / après clôture / jamais, questions figées dès la première tentative ; progression = activités terminées / activités visibles | Ouverte — à confirmer |
| A64 | Contenus de cours limités au texte et aux liens http(s) : pas de dépôt de fichiers ni de vidéos par l'enseignant, pas de remise de fichier par l'élève (le service de pièces jointes de la messagerie n'est pas branché), pas de classes virtuelles, pas de banque de questions ni de mélange | Ouverte — à planifier si souhaité |
| A65 | Les notes de devoirs et de quiz ne sont PAS transférées au carnet de notes ni aux bulletins (aucun lien avec les évaluations de la Phase 11). Les dates sont en UTC : une date limite saisie sans fuseau est lue comme UTC ; l'interface devra convertir selon le fuseau de l'établissement (non enregistré en base) | Ouverte — à décider |
| A66 | Aucun écran LMS (cours, devoirs, quiz, progression) : API seulement, comme A50. Les notifications de catégorie « cours » pointent vers #/cours/<id>, route client inexistante | Partiellement résolue (22/11/2026) : écran de consultation des cours et contenus ajouté (`#/lms`). |
| A67 | Cas limites à trancher : un quiz passé manuellement à « clos » pendant qu'une tentative est ouverte accepte quand même sa remise (seule l'échéance de la tentative la borne) ; un parent de plusieurs enfants de la même classe ne reçoit pas de note retenue unique | Ouverte — à confirmer |
| A68 | tests/routes.pg.test.js « notes : saisie en lot » échouait déjà dans la v0.19.0 (test non mis à jour après le verrouillage des notes de la Phase 11) : corrigé. Les tests qui chargent le module qrcode n'ont pas pu être rejoués ici (npm install non fait) | Résolue pour le test ; npm install et npm run verify à rejouer chez vous |
| A69 | Phase 16 (Bibliothèque) : migration 014, routes /api/library et tests/library-e2e.test.js (7 tests) jamais exécutés sur PostgreSQL ; règles pures (9/9) et routes (12/12) testées sur base simulée. Même constat Phases 9 à 15 (A61) | Ouverte — à rejouer (node tests/library-e2e.test.js ou npm run test:platform) |
| A70 | Règles de bibliothèque choisies par moi, à confirmer : prêt de 14 jours (fin du jour d'échéance, jours calendaires sans calendrier scolaire), 3 prêts élève / 5 enseignant, 1 prolongation, retenue de réservation 3 jours, pénalité de retard 0 par défaut (aucune pénalité tant qu'un tarif n'est pas réglé), blocage des nouveaux prêts si prêt en retard ou pénalités impayées. Les pénalités sont enregistrées dans la bibliothèque seulement : pas de reçu ni d'écriture de caisse dans le module Finance | Ouverte — à confirmer |
| A71 | Bibliothèque : pas d'écrans, pas d'import Excel/CSV du fonds, pas d'étiquettes ni de lecteur de codes-barres, pas de flux « exemplaire retrouvé après perte », pas de rappels automatiques de retard (à rattacher aux alertes de la Phase 17) ; seul le personnel enregistre prêts et réservations | Partiellement résolue (22/11/2026) : écran de consultation du catalogue et des prêts actifs ajouté. |
| A72 | Phase 16 (RH) : migration 015, routes /api/hr et tests/hr-e2e.test.js (7 tests) jamais exécutés sur PostgreSQL ; règles pures (12/12) et routes (16/16) testées sur base simulée. Même constat Phases 9 à 16 (A61, A69) | Ouverte — à rejouer (node tests/hr-e2e.test.js ou npm run test:platform) |
| A73 | Règles RH choisies par moi, à confirmer : jours ouvrés lundi–vendredi (réglable), jours fériés saisis à la main, droit annuel par type de congé (aucun type créé par défaut), prorata l'année d'embauche en mois entiers, sans report de solde d'une année à l'autre, demande limitée à une année civile, congé sans solde déduit au prorata base ÷ jours ouvrés du mois, salarié suspendu non payé, un seul contrat actif par employé | Ouverte — à confirmer |
| A74 | Paie : moteur générique (base, gains, retenues fixes ou en % de la base ou du brut, ordre de calcul, arrondi) SANS barème légal : pas de cotisations ni d'impôt propres à un pays, ancienneté automatique, heures supplémentaires ni plafonds. Net négatif ramené à 0 avec avertissement. Heures des salariés horaires saisies à la main au calcul. Vérification juridique et fiscale indispensable avant toute mise en production (ordonnance §12) | Ouverte — à cadrer avec vous (règles du pays) |
| A75 | Module RH incomplet par rapport à l'ordonnance : présences, absences et retards du personnel, planning, évaluations professionnelles, sanctions administratives, documents administratifs, qualifications structurées, historique professionnel détaillé, bulletins de salaire imprimables (PDF), paiement des salaires et lien avec Finance/comptabilité, écrans | Ouverte — à planifier |
| A76 | La double autorisation (congé, paie) exige deux comptes distincts : un établissement avec un seul compte RH ne pourra pas valider sa paie. C'est voulu (séparation des droits) mais à confirmer pour les petites écoles | Ouverte — à confirmer |
| A77 | Phase 16 (cantine, tickets, réunions) : migration 016, routes /api/canteen, /api/tickets, /api/meetings et tests/services-e2e.test.js (4 tests) jamais exécutés sur PostgreSQL ; règles pures (8/8) et routes (14/14) testées sur base simulée. Même constat Phases 9 à 16 (A61, A69, A72) | Ouverte — à rejouer (node tests/services-e2e.test.js ou npm run test:platform) |
| A78 | Cantine : la facturation du mois est un calcul (forfait mensuel, sinon repas servis × prix) sans lien avec le module Finance : pas de frais ajoutés à la scolarité, pas de reçu ni d'écriture de caisse. Repas limités à 7 jours de correction, aucune allergie d'élève stockée (donnée de santé), menus avec allergènes du plat seulement | Ouverte — à décider (intégration Finance) |
| A79 | « tickets » de la matrice (caissier RCU, informaticien RCUV) interprété par moi comme DEMANDES D'ASSISTANCE (échéances 4 h / 24 h / 72 h / 168 h selon la priorité, demandeur ne voit que les siens). Si le besoin réel est autre (tickets de cantine, billets de paiement…), ce module est à refaire. Réunions : un invité ne voit que ses réunions, un parent ni participants ni procès-verbal ; créneau limité à 12 h | Ouverte — à confirmer |
| A80 | Bannière personnalisable : interface compilée avec esbuild et contrôlée dans Chromium (bureau, téléphone, enregistrement, refus de fichier non image), mais `tsc` / `vite build` du projet complet et l'essai contre le vrai serveur ne sont pas rejoués ici. Rendu photographié avec le moteur Tailwind 4 de mon banc d'essai (le projet utilise Tailwind 3) : de petites différences de couleur de bordure sont possibles | Ouverte — à rejouer (npm run build puis essai sur http://localhost) |
| A81 | Bannière : visible une fois connecté seulement (pas sur la page de connexion) ; image non analysée au-delà du type (pas de recadrage ni de retrait des métadonnées EXIF) ; une seule bannière par établissement (pas de bannière par profil) ; le titre par défaut est le nom de l'établissement. Le logo reste en JPEG 1 Mo | Ouverte — à confirmer |

## 6. Constats du 22/11/2026 (ajouts, non issus du classeur)

Constats faits en lisant le ZIP v0.24.0. Aucune correction n'est appliquée sans votre autorisation.

| Réf. | Description | État |
|---|---|---|
| N1 | Le fichier `.env` était présent dans `school_manager_pro.zip`, contraire à l'art. 70 bis (aucun secret dans l'archive). Valeurs non lues. Exclu du dépôt Git propre ; `.env.example` ajouté. | Corrigée dans le ZIP v0.68.0 (`.env` absent, constaté le 23/11) — changer tout secret réel de l'ancienne archive |
| N2 | Fichier vide `npm` à la racine du ZIP, probablement une redirection shell accidentelle. Exclu du dépôt Git propre, non supprimé du ZIP d'origine. | Ouverte — fichier encore présent en v0.69.0 ; décision a |
| N3 | `package.json` indique la version 1.0.0 alors que le suivi est en 0.24.0 ; le nom des ZIP (art. 70 bis) dépend d'une version fiable. | Corrigée (`package.json` aligné sur la version du ZIP depuis v0.68.0) |
| N4 | Trois sources de suivi coexistent : `docs/SUIVI_FEUILLE_DE_ROUTE.md`, `docs/SUIVI_FEUILLE_DE_ROUTE-P4o.md` et la feuille v0.24.0 hors ZIP. | Ouverte — décision c |
| N5 | Les fichiers de référence du guide d'optimisation (`ETAT_ACTUEL.md`, `SUIVI_EXECUTION.md`, `ARCHITECTURE_TECHNIQUE.md`, `CAHIER_DES_CHARGES.md`) n'existent pas. | Ouverte — en attente d'autorisation |
| N6 | Nom de base différent entre `install.bat` (`school_manager_pro2`) et `.env.example` (`school_manager_pro`). | Ouverte — décision f |
| N7 | Superadmin : API testée mais aucun écran (voir A18) ; le suivi ne détaille pas, ligne par ligne, plusieurs fonctions de l'art. 5 (suspension, réactivation, renouvellement, annonces de plateforme, assistance, journaux de support). | Ouverte — audit de `server/routes/superadmin.js` proposé |
| N8 | v0.68.0 : sur 49 fichiers de tests exécutés sans PostgreSQL, 19 affichent « IGNORÉ » (DATABASE_URL absent) et sortent en succès sans rien tester (attendance-e2e, finance-e2e, grades-e2e, hr-e2e, library-e2e, lms-e2e, logistics-e2e, messaging-e2e, messaging-files-e2e, multitenant-e2e, pg-live, platform-live, profiles-e2e, rolechanges-e2e, services-e2e, setup-e2e, smoke-get, students-e2e, timetable-e2e) ; 2 à 3 ne s'exécutent pas ici (modules manquants : banner-routes, routes.pg, superadmin-http). Un « succès » de ces tests n'est pas une preuve. | Ouverte — à exécuter avec DATABASE_URL (`npm test` les distingue désormais) |
| N9 | v0.68.0 : `tests/files.test.js` échouait (8 réussis, 1 échoué) : test périmé, le défaut `ai_assistant: false` ajouté en phase 17 n'était pas attendu. | Corrigée en v0.68.1 : 9/9 réussis hors PostgreSQL |
| N10 | Phase 19 : la tâche de tests de résistance est au statut Développé alors que `scripts/load-test-note.md` est une note de recommandations (k6, autocannon), sans test de charge exécuté ; la restauration n'est testée que par les contrôles de `backup.pg.test.js`. Statut à confirmer. | Ouverte — décision g |
| N11 | Phase 18 : la synchronisation avec gestion des conflits (art. 57) n'est pas faite (« pas de file de synchro avancée ni conflits ») ; icônes placeholder ; nom de cache du service worker `smp-v0.28.0` non aligné sur la version. | Ouverte |
| N12 | Phase 19 : `GUIDE_UTILISATEUR.md` (1,6 Ko) et `PILOTE_LOCAL.md` (2,3 Ko) existent mais leur contenu n'a pas été relu ; les 21 livrables de l'art. 69 ne sont pas tous inventoriés. | Ouverte — relecture à faire |
| N13 | Des lots de v0.47 à v0.68 ajoutent surtout des boutons d'interface ; les statuts des phases 1 à 16 sont inchangés depuis v0.24.0 alors que les fondations (migrations 006 à 016 et tests e2e sur PostgreSQL, quotas, fonctions Superadmin de l'art. 5) restaient à faire (art. 72). | Ouverte |
| N14 | `7-tests.bat` appelait `npm test` alors que `package.json` n'avait aucun script `test` : le lancement documenté échouait. | Corrigée en v0.69.0 (`scripts/run-tests.js`) |
| N15 | v0.69.0 : les nouvelles fonctions Superadmin (packs, quotas, essai, annonces, assistance, incidents, accès support, statistiques) et la migration 004 n'ont été vérifiées qu'avec une base SIMULÉE : leur SQL n'a jamais été exécuté sur PostgreSQL ; aucun écran associé. | Ouverte — à tester avec DATABASE_URL |
| N16 | Les annonces de plateforme ne sont pas affichées côté établissement ; l'autorisation d'accès support n'est pas encore exigée par un accès réel aux données d'un client. | Ouverte |
| N17 | Le suivi livré le 23/11 après v0.68.1 avait perdu par erreur les anomalies N8 à N13 et la décision g (version d'un fichier écrasée) ; rétablies dans cette version. | Corrigée |

## 7. Décisions en attente

| Réf. | Décision demandée | Statut |
|---|---|---|
| a | Autoriser : retirer `.env` du ZIP, supprimer le fichier vide `npm`, aligner la version `package.json` | En attente |
| b | Valider le format allégé de la feuille de suivi à chaque réponse (tableau de synthèse complet, détail des seules lignes modifiées) | En attente |
| c | Archiver ou conserver les deux anciens `SUIVI_FEUILLE_DE_ROUTE*.md` | En attente |
| d | Confirmer le compromis du message de connexion unique (A8) | En attente |
| e | GitHub : dépôt privé recommandé ; push à faire avec le bundle (réseau du shell indisponible, envoi par recopie jugé non fiable) | En attente de votre push |
| f | Choisir le nom de base `school_manager_pro` ou `school_manager_pro2` (N6) | En attente |
| g | Confirmer ou rétrograder le statut « Développé » de la tâche de tests de résistance (phase 19, N10) | En attente |
| h | Valider la sémantique des nouveaux statuts de licence : « essai » et « attente de renouvellement » = accès complet jusqu'à l'échéance, puis « expiré » (ajout à l'acquis AC-1, comportements existants inchangés) | En attente |

## 8. Risques identifiés

- Migrations 006 à 016 et tests e2e jamais exécutés sur votre PostgreSQL : non vérifié.
- Secrets potentiellement exposés dans l'ancienne archive (N1).
- Aucun écran Superadmin : la phase 5 ne peut pas être déclarée terminée (A18).
- Dépôt GitHub public non autorisé : l'art. 75 réserve toute mise en ligne à votre autorisation expresse.
- Seules 2 tâches sont « Validées » : aucun avancement ne doit être présenté comme un achèvement.

## 9. Taux d'exécution constaté le 23/11/2026 (v0.69.0)

| Mesure | Valeur |
|---|---|
| Avancement par statuts | 35.7 % sur 79 tâches (36,2 % sur 71 en v0.68.0 : l'ajout de 8 tâches absentes du plan, dont 7 « Développé », abaisse la moyenne) |
| Phase 5 (Superadmin) | 36 % sur 14 tâches |
| Tâches validées | 2 sur 79 |
| Tests réellement exécutés et réussis (sans PostgreSQL) | 31 sur 52 fichiers (`npm test`) |
| Tests ignorés (DATABASE_URL absent) | 19 |
| Tests non exécutables (module manquant) | 2 |
| Tests sur PostgreSQL | aucun exécuté par l'agent |

## 10. Prochaine étape

Vos réponses aux décisions a à f, puis audit ciblé de `server/routes/superadmin.js` et écran Superadmin (A18). Aucune phase n'est déclarée terminée.

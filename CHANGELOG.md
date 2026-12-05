## [0.69.0] — Lot Superadmin, phase 5 (23/11/2026)
- Packs : modification, duplication, archivage (sans effet rétroactif sur les licences).
- Licences : statuts « essai » et « attente de renouvellement » (ajout ; comportements AC-1 inchangés), période d'essai.
- Quotas du contrat : définition, consommation réelle, refus à la création d'élèves, de classes et d'utilisateurs (multi-client).
- Annonces de plateforme, demandes d'assistance, incidents techniques, accès support justifié, statistiques, historique de licence, journal d'audit filtrable.
- Migration plateforme 004 (additive, non exécutée sur PostgreSQL).
- `npm test` : lanceur honnête (`scripts/run-tests.js`) distinguant réussis, échoués, ignorés et non exécutables ; `npm run test:superadmin`.
- Tests : `platform-calc` 12, `superadmin-ext` 12, `quota` 4 (base simulée).
- Suivi : retour des anomalies N8 à N13 perdues par erreur dans la version précédente du suivi.

## [0.68.1] — Correction du test des fonctionnalités du contrat (23/11/2026)
- `tests/files.test.js` : le défaut attendu inclut désormais `ai_assistant: false` (ajouté en phase 17) et le test vérifie que l'IA est désactivée par défaut. Aucun code applicatif modifié. Résultat : 9/9 réussis hors PostgreSQL.
## [Non publié] — Lot d’enrichissements (Superadmin, Compte, Profils), v0.68.0 de la feuille de suivi (23/11/2026)
- Superadmin et Compte : boutons d’action.
- Profils (classe, enseignant, parent) : boutons d’actualisation.
- Priorité métier : administration et consultation des profils.
## [Non publié] — Lot d’enrichissements (Finances, Discipline, Notes, Présences), v0.65.0 de la feuille de suivi (23/11/2026)
- Finances : bouton d’encaissement dans `Finance.tsx` et `StudentFinance.tsx`.
- Discipline : bouton de nouvel incident dans `Discipline.tsx`.
- Notes : bouton de nouvelle évaluation dans `Grades.tsx`.
- Présences : bouton d’appel par séance dans `Attendance.tsx`.
- Priorité métier : cœurs métier académique et financier.
## [Non publié] — Lot d’enrichissements (Élèves, Enseignants, Parents, Audit), v0.58.0 de la feuille de suivi (23/11/2026)
- Élèves : bouton de création dans `Students.tsx`.
- Enseignants : bouton de création dans `Teachers.tsx`.
- Parents : bouton de création dans `Parents.tsx`.
- Journal d’audit : bouton d’actualisation dans `Audit.tsx`.
- Priorité métier : gestion des acteurs principaux de l’établissement.
## [Non publié] — Lot d’enrichissements (Sauvegardes, Matières, Classes, Messages), v0.55.0 de la feuille de suivi (23/11/2026)
- Sauvegardes : bouton de création dans `Backups.tsx`.
- Matières : bouton de création dans `Subjects.tsx`.
- Classes : bouton de création dans `Classes.tsx`.
- Messages : bouton de nouveau message dans `Messages.tsx`.
- Priorité métier : actions administratives et de communication de base.
## [Non publié] — Lot d’enrichissements (Bulletins, Paramètres, Dashboard, Rapports), v0.52.0 de la feuille de suivi (23/11/2026)
- Bulletins : bouton de génération dans `Bulletins.tsx`.
- Paramètres : bouton d’enregistrement dans `Settings.tsx`.
- Dashboard et Rapports : boutons d’actualisation.
- Priorité métier : outils de pilotage et d’administration.
## [Non publié] — Lot d’enrichissements (Stocks valorisation + Emploi du temps génération), v0.50.0 de la feuille de suivi (23/11/2026)
- Stocks : affichage de la valorisation totale dans `Stock.tsx` (appel `/stock/valuation`).
- Emploi du temps : bouton de génération automatique dans `Timetable.tsx` → `POST /api/timetable/generate`.
- Priorité métier : outils de pilotage et d’automatisation.
## [Non publié] — Lot d’enrichissements (RH congés + Bibliothèque retours), v0.49.0 de la feuille de suivi (23/11/2026)
- RH : formulaire de demande de congé dans `Hr.tsx` → `POST /api/hr/leave-requests`.
- Bibliothèque : action de retour de prêt dans `Library.tsx` → `POST /api/library/loans/:id/return`.
- Priorité métier : actions opérationnelles quotidiennes.
## [Non publié] — Lot d’enrichissements (Cantine abonnements + Transport tournées), v0.48.0 de la feuille de suivi (23/11/2026)
- Cantine : formulaire de création d’abonnement (élève + formule) dans `Canteen.tsx`.
- Transport : formulaire de création de tournée (nom + heure de départ) dans `Transport.tsx`.
- Priorité métier : accélérer les actions de création sur les services opérationnels.
## [Non publié] — Écran Équipements + intégration, v0.47.0 de la feuille de suivi (23/11/2026)
- Ajout : `client/src/pages/Equipment.tsx` — liste et création d’équipements (code, nom, localisation).
- Intégration dans le menu et le routeur (droit `equipment.read`).
- Priorité métier : suivi des équipements et maintenance de base.
## [Non publié] — Lot d’enrichissements opérationnels, v0.46.0 de la feuille de suivi (23/11/2026)
- Réunions : formulaire de création (titre, type, horaires, lieu) dans `Meetings.tsx`.
- Bibliothèque : formulaire d’ajout d’ouvrage (titre, auteur, ISBN) dans `Library.tsx`.
- LMS : ajout de contenu texte à un cours sélectionné dans `Lms.tsx`.
- Priorité métier : accélérer la couverture des actions de création sur les modules quotidiens.
## [Non publié] — Enrichissement Transport (création de véhicule), v0.45.0 de la feuille de suivi (23/11/2026)
- Ajout dans `client/src/pages/Transport.tsx` : formulaire de création d’un véhicule (immatriculation, désignation, capacité).
- Appel à `POST /api/transport/vehicles`.
- Priorité métier : permettre la gestion des véhicules de transport scolaire.
## [Non publié] — Enrichissement Cantine (création de formule), v0.44.0 de la feuille de suivi (23/11/2026)
- Ajout dans `client/src/pages/Canteen.tsx` : formulaire de création d’une formule (code, nom, prix mensuel, prix repas).
- Appel à `POST /api/canteen/plans`.
- Priorité métier : permettre la configuration des formules de cantine.
## [Non publié] — Enrichissement RH (création de dossier), v0.43.0 de la feuille de suivi (22/11/2026)
- Ajout dans `client/src/pages/Hr.tsx` : formulaire de création d’un dossier personnel (nom, prénom, fonction, service, date d’embauche).
- Appel à `POST /api/hr/employees`.
- Priorité métier : permettre la création de dossiers RH sans passer par l’API.
## [Non publié] — Enrichissement Bibliothèque (enregistrement de prêt), v0.42.0 de la feuille de suivi (22/11/2026)
- Ajout dans `client/src/pages/Library.tsx` : formulaire d’enregistrement d’un prêt (ouvrage + élève ou enseignant).
- Appel à `POST /api/library/loans`.
- Priorité métier : permettre au personnel de la bibliothèque d’enregistrer des prêts.
## [Non publié] — Enrichissement LMS (création de cours), v0.41.0 de la feuille de suivi (22/11/2026)
- Ajout dans `client/src/pages/Lms.tsx` : formulaire de création d’un cours (titre, classe, matière, description).
- Appel à `POST /api/lms/courses`.
- Priorité métier : permettre aux enseignants de créer des espaces de cours.
## [Non publié] — Enrichissement Stocks (création d’article), v0.40.0 de la feuille de suivi (22/11/2026)
- Ajout dans `client/src/pages/Stock.tsx` : formulaire de création d’un article (code, nom, unité, seuil, catégorie).
- Appel à `POST /api/stock/items`.
- Priorité métier : permettre à l’économe de créer des références sans passer par l’API.
## [Non publié] — Enrichissement Emploi du temps (création de séance), v0.39.0 de la feuille de suivi (22/11/2026)
- Ajout dans `client/src/pages/Timetable.tsx` : formulaire de création d’une séance (classe, matière, enseignant, jour, horaires, salle).
- Appel à `POST /api/timetable/entries` avec gestion des conflits côté serveur.
- Priorité métier : permettre la saisie manuelle de l’emploi du temps.
- Limites : pas de génération automatique ni de détection visuelle des conflits dans l’écran.
## [Non publié] — Écran Réunions (priorité métier Phase 16), v0.38.0 de la feuille de suivi (22/11/2026)
- Ajout : `client/src/pages/Meetings.tsx` — liste des réunions (titre, type, horaires, statut, lieu).
- Intégration dans le menu et le routeur (droit `meetings.read`).
- Priorité métier : organisation des réunions pédagogiques et administratives.
- Limites : planification, invitations et procès-verbal via API.
## [Non publié] — Écran Tickets d’assistance (priorité métier Phase 16), v0.37.0 de la feuille de suivi (22/11/2026)
- Ajout : `client/src/pages/Tickets.tsx` — liste des tickets et création (titre, description, catégorie, priorité).
- Intégration dans le menu et le routeur (droit `tickets.read`).
- Priorité métier : support interne.
- Limites : traitement (assignation, clôture, notes internes) via API.
## [Non publié] — Écran Cantine (priorité métier Phase 16), v0.36.0 de la feuille de suivi (22/11/2026)
- Ajout : `client/src/pages/Canteen.tsx` — formules et abonnements.
- Intégration dans le menu et le routeur (droit `canteen.read`).
- Priorité métier : service de restauration scolaire.
- Limites : pas de menus ni de facturation dans cet écran (via API, non relié à Finance).
## [Non publié] — Écran Ressources humaines (priorité métier Phase 16), v0.35.0 de la feuille de suivi (22/11/2026)
- Ajout : `client/src/pages/Hr.tsx` — liste des dossiers du personnel avec recherche et filtre de statut.
- Intégration dans le menu et le routeur (droit `hr.read`).
- Priorité métier : gestion du personnel.
- Limites : pas de contrats, congés ni paie dans cet écran (données sensibles, via API).
## [Non publié] — Écran Transport scolaire (priorité métier Phase 13), v0.34.0 de la feuille de suivi (22/11/2026)
- Ajout : `client/src/pages/Transport.tsx` — liste des véhicules et des tournées.
- Intégration dans le menu et le routeur (droit `transport.read`).
- Priorité métier : suivi logistique du transport scolaire.
- Limites : pas d’affectation d’élèves ni de gestion des alertes d’échéances dans cet écran (via API).
## [Non publié] — Écran Bibliothèque (priorité métier Phase 16), v0.33.0 de la feuille de suivi (22/11/2026)
- Ajout : `client/src/pages/Library.tsx` — catalogue des ouvrages et liste des prêts actifs.
- Intégration dans le menu et le routeur (droit `library.read`).
- Priorité métier : gestion documentaire de l’établissement.
- Limites : pas d’enregistrement de prêts/retours dans cet écran (via API).
## [Non publié] — Écran LMS / Cours (priorité métier Phase 15), v0.32.0 de la feuille de suivi (22/11/2026)
- Ajout : `client/src/pages/Lms.tsx` — liste des cours et consultation des contenus.
- Intégration dans le menu et le routeur (droit `lms_courses.read`).
- Priorité métier : espaces de cours pour enseignants, élèves et parents.
- Limites : pas de création de cours, de devoirs ni de quiz dans cet écran (via API).
## [Non publié] — Écran Stocks (priorité métier Phase 13), v0.31.0 de la feuille de suivi (22/11/2026)
- Ajout : `client/src/pages/Stock.tsx` — liste des articles, alertes de seuil, mouvements rapides (entrée/sortie/ajustement).
- Intégration dans le menu et le routeur (droit `stock.read`).
- Priorité métier : gestion des stocks pour l’économe et la direction.
- Limites : pas d’inventaire complet ni de création d’article dans cet écran (via API pour l’instant).
## [Non publié] — Écran Emploi du temps (priorité métier Phase 9), v0.30.0 de la feuille de suivi (22/11/2026)
- Ajout : `client/src/pages/Timetable.tsx` — visualisation par jour des séances (classe, matière, enseignant, salle).
- Intégration dans le menu latéral et dans `App.tsx` (droit `timetable.read`).
- Priorité métier : l’emploi du temps est un outil quotidien pour enseignants et direction.
- Limites : lecture seule pour l’instant (génération et édition avancées via API).
## [Non publié] — Phase 19 : Tests finaux, documentation, pilote local, v0.29.0 de la feuille de suivi (22/11/2026)
- Ajout : `docs/PILOTE_LOCAL.md` (checklist complète de pilote local).
- Ajout : `docs/GUIDE_UTILISATEUR.md` (synthèse par profil).
- Ajout : `docs/PROCEDURE_SAUVEGARDE.md` (procédure vérifiée de sauvegarde/restauration).
- Ajout : `scripts/load-test-note.md` (recommandations de tests de résistance).
- Consolidation des guides existants (déploiement, phases, architecture).
- Limites : les 21 livrables de l’Art. 69 ne sont pas tous rédigés en version finale ; tests de charge réels non exécutés ici ; déploiement distant non autorisé.
## [Non publié] — Phase 18 : PWA, hors ligne, sécurité renforcée, v0.28.0 de la feuille de suivi (22/11/2026)
- Ajout : PWA minimale (`client/public/manifest.webmanifest`, `sw.js`, enregistrement dans `index.html`, icônes placeholder).
- Service Worker : cache-first pour les assets, network-first pour l'API, fallback hors ligne vers la coquille.
- Sécurité : en-têtes renforcés (Content-Security-Policy, Permissions-Policy) dans `server/index.js`.
- Documentation : `docs/PHASE18_PWA_SECURITE.md` avec checklist d'audit.
- Limites : pas de synchronisation offline avancée avec résolution de conflits ; icônes à remplacer ; non recetté en navigateur réel ici.
## [Non publié] — Écran Superadmin enrichi (packs + audit), v0.27.0 de la feuille de suivi (22/11/2026)
- Ajout dans `client/src/pages/Superadmin.tsx` : liste et création de packs, affichage du journal plateforme récent (200 dernières entrées).
- L'écran couvre désormais tenants, création, statut, fonctionnalités contrat, packs et audit.
- A18 davantage résolue (interface de base opérationnelle pour les opérations courantes de la plateforme).
## [Non publié] — Écran Superadmin (A18), v0.26.0 de la feuille de suivi (22/11/2026)
- Ajout : interface Superadmin complète dans `client/src/pages/Superadmin.tsx`, accessible via `#/superadmin`.
- Fonctions : connexion plateforme, liste des établissements, création (avec mot de passe provisoire affiché une seule fois), activation/suspension/résiliation, activation des fonctionnalités contrat (Assistant IA, messagerie vidéo).
- Intégration dans `App.tsx` : détection du hash `#/superadmin` avec authentification séparée (jeton `sa_token`).
- Limites : packs, audit complet, renouvellement avancé et statistiques d'usage restent à enrichir ; non testé visuellement dans Chromium ici.
## [Non publié] — Phase 17 : Statistiques avancées, tableaux de bord, intelligence artificielle, v0.25.0 de la feuille de suivi (22/11/2026)
- Ajout : formalisation de l’assistant IA scolaire (règles déterministes) dans `server/services/ai-assistant.js` et routes `/api/ai` ; insights et suggestions désactivables ; soumis au contrat via `features.ai_assistant`.
- Ajout : documentation `docs/PHASE17_STATISTIQUES.md` ; tests `tests/ai-assistant.test.js` (4/4 exécutés).
- Existant consolidé : Centre de pilotage (`direction.js` + `Dashboard.tsx`) avec blocs selon droits.
- Tests : direction 3/3 et AI 4/4 exécutés.
- Limites : pas de modèle de langage externe ; écran Superadmin pour activer la fonctionnalité toujours manquant (A18) ; non rejoué sur PostgreSQL réel.

# Journal des modifications

## [Non publié] — Bannière personnalisable, v0.24.0 de la feuille de suivi (06/11/2026)
- Ajout : bannière en haut des pages réglable depuis les paramètres (titre, sous-titre, bouton, image de fond, assombrissement, couleur du texte, hauteur, logo) avec aperçu en direct ; `server/services/branding-calc.js` ; routes `/api/settings/banner`, `/api/settings/banner-image`, `/api/settings/logo` (lecture) ; composant `Banner.tsx` ; documentation `docs/BANNIERE.md`.
- Sécurité : réglage réservé à `users.manage` ; image identifiée par ses octets (SVG et GIF refusés), 2 Mo, écriture atomique, `nosniff` ; liens limités à `#/…` et `https` ; actions auditées.
- Modification : le téléversement du logo lit son corps lui-même (même limite de 1 Mo, JPEG seulement) au lieu de `express.raw`.
- Tests : `tests/branding-calc.test.js` (5) et `tests/banner-routes.test.js` (7) exécutés ; interface vérifiée dans Chromium.
- Limites : `tsc` / `vite build` du projet complet non rejoués ici ; la bannière n'apparaît qu'une fois connecté (pas sur la page de connexion).

## [Non publié] — Phase 16 (cantine, tickets, réunions — extrascolaire non fait), v0.23.0 de la feuille de suivi (06/11/2026)
- Ajout : migration client 016 (formules, abonnements, menus, repas ; tickets et commentaires ; réunions, participants, décisions) ; `server/services/services-calc.js` ; routes `/api/canteen`, `/api/tickets`, `/api/meetings` ; documentation `docs/PHASE16_SERVICES.md`.
- Sécurité : un demandeur ne voit que ses tickets et jamais les notes internes ; un invité ne voit que ses réunions, un parent ni participants ni procès-verbal ; aucune allergie d'élève stockée ; conflits d'agenda sans noms ; actions auditées.
- Tests : `tests/services-calc.test.js` (8) et `tests/services-routes.test.js` (14) exécutés ; `tests/services-e2e.test.js` (4, PostgreSQL) écrit, NON exécuté.
- Limites : extrascolaire absent (pas de module de droits, D-K) ; « tickets » interprété comme assistance (A79) ; cantine non reliée à Finance (A78) ; pas d'écrans ; migrations 006 à 016 non exécutées sur PostgreSQL.

## [Non publié] — Phase 16 (RH), v0.22.0 de la feuille de suivi (06/11/2026)
- Ajout : migration client 015 (dossiers, contrats, types de congé, jours fériés, demandes, rubriques de paie, campagnes, bulletins) ; `server/services/hr-calc.js` (jours ouvrés, congés, double autorisation, moteur de paie) ; `server/routes/hr.js` (`/api/hr`) ; documentation `docs/PHASE16_RH.md`.
- Sécurité : salaires visibles avec `payroll.read` seulement, jamais dans le journal d'audit ; congé et paie validés par une autre personne que celle qui a demandé / calculé ; campagne validée figée ; un seul contrat actif ; self-service limité au dossier rattaché au compte ; routes `/me` déclarées dans la cartographie (revue D-J).
- Tests : `tests/hr-calc.test.js` (12) et `tests/hr-routes.test.js` (16) exécutés ; `tests/hr-e2e.test.js` (7, PostgreSQL) écrit, NON exécuté. Défaut corrigé grâce aux tests : création d'un dossier sans nom ni prénom.
- Limites : moteur de paie générique sans barème légal ; pas de présences/planning/évaluations/sanctions du personnel ; pas d'écrans ; migrations 006 à 015 non exécutées sur PostgreSQL.

## [Non publié] — Phase 16 (Bibliothèque), v0.21.0 de la feuille de suivi (06/11/2026)
- Ajout : migration client 014 (`library_books`, `library_copies`, `library_loans`, `library_reservations`, `library_penalties`) ; `server/services/library-calc.js` (règles pures : ISBN, échéances, pénalités, plafonds, prolongation, file de réservations) ; `server/routes/library.js` (`/api/library` : catalogue, exemplaires, prêts, retours, prolongations, perte, réservations, pénalités, dossier d'emprunteur, statistiques, réglages). Documentation : `docs/PHASE16_BIBLIOTHEQUE.md`.
- Sécurité : un seul prêt ouvert par exemplaire (index unique partiel, verrou de ligne) ; annulation de pénalité réservée à `library.validate` ; réglages à `library.manage` ; actions auditées.
- Tests : `tests/library-calc.test.js` (9) et `tests/library-routes.test.js` (12) exécutés ; `tests/library-e2e.test.js` (7, PostgreSQL) écrit, NON exécuté.
- Limites : pas d'écrans ; élèves et parents sans accès au catalogue (D-I) ; pénalités non liées au module Finance ; « RH » et « Cantine, extrascolaire, tickets, réunions » restent à faire ; migrations 006 à 014 non exécutées sur PostgreSQL.

## [Non publié] — Phase 15 : enseignement en ligne (LMS), v0.20.0 de la feuille de suivi (06/11/2026)
- Base de travail : v0.19.0 (Phase 14 déjà faite) ; ma version parallèle de la Phase 14 (basée sur v0.17.0) est abandonnée et non livrée.
- Ajout : migration client 013 (`lms_courses`, `lms_items`, `lms_item_targets`, `lms_progress`, `lms_assignments`, `lms_assignment_targets`, `lms_submissions`, `lms_quizzes`, `lms_quiz_targets`, `lms_questions`, `lms_attempts`).
- Ajout : `server/services/lms-calc.js` (règles pures) et `server/routes/lms.js` (`/api/lms` : cours, contenus à publication ciblée, devoirs et remises, quiz à correction automatique, progression) ; notifications de catégorie `cours`. Documentation : `docs/PHASE15_LMS.md`.
- Sécurité : la bonne réponse d'une question n'est jamais envoyée à un élève ; un parent est en lecture seule ; un enseignant n'accède qu'à ses couples classe/matière ; un seul départ de tentative à la fois (index unique).
- Tests : `tests/lms-calc.test.js` (16) et `tests/lms-routes.test.js` (17) exécutés ; `tests/lms-e2e.test.js` (11, PostgreSQL) écrit, NON exécuté.
- Correction : `tests/routes.pg.test.js` « notes : saisie en lot » échouait déjà en v0.19.0 (verrouillage des notes de la Phase 11 non pris en compte par le test) ; corrigé.
- Limites : pas d'écrans, pas de dépôt de fichiers, pas de transfert des notes vers les bulletins ; droits LMS de l'élève en attente de décision (D-H) ; migrations 006 à 013 non exécutées sur PostgreSQL.

## [Non publié] — Phase 14 (suite) : messagerie de type WhatsApp, pièces jointes, vidéo par contrat, v0.19.0 de la feuille de suivi (03/11/2026)
- Ajout (client) : page `#/messages` dans le design existant — liste des discussions (avatar, pastille « en ligne », dernier message, heure, non lus), discussion avec bulles, séparateurs de date, coches ✓ / ✓✓ / ✓✓ bleues (« vu »), « en ligne » / « vu à … » / « écrit… », réponse à un message, infos « vu par », pièces jointes (photo avec visionneuse, lecteur vidéo, documents), liens cliquables, glisser-déposer et collage d'images, progression d'envoi, renvoi en cas d'échec, nouveau groupe, gestion des membres, médias / documents / liens. Entrée de menu « Communication › Messagerie » avec pastille de messages non lus. Connexion temps réel avec reconnexion automatique (proxy Vite `/ws` ajouté).
- Ajout : pièces jointes `/api/messaging/conversations/:id/attachments` (envoi binaire en flux, sans dépendance, type réel détecté sur le contenu, plafonds 10 / 20 Mo et vidéo selon le contrat), affichage par lien signé d'une heure `/api/files/m/:slug/:id`, médias d'une discussion, suppression d'une pièce non envoyée, purge des pièces orphelines après 24 h ; messages avec pièces jointes sans texte, réponses (`reply_to`), `GET /api/messaging/messages/:id/receipts` (vu par), `GET /api/messaging/features`.
- Ajout : fonctionnalités par contrat (`messaging_attachments`, `messaging_video`, `messaging_video_max_mb`) choisies par le superadmin à la création du client (`POST /api/superadmin/tenants` avec `features`) et modifiables (`POST /api/superadmin/tenants/:id/features`) ; migration plateforme 003 ; la vidéo est désactivée par défaut ; effet immédiat.
- Migration client 012 (`message_attachments`, `messages.reply_to_id`, message sans texte). Documentation : `docs/MESSAGERIE.md`.
- Tests : `tests/files.test.js` (9) et `tests/attachments-upload.test.js` (7, vrai serveur HTTP) exécutés ; `tests/messaging-files-e2e.test.js` (13, PostgreSQL) écrit, non exécuté. Le client a passé le contrôle de types TypeScript strict avec des déclarations React minimales ; `npm run build` (Vite) non exécuté.
- Limites : migrations 006 à 012 et tests e2e des Phases 9 à 14 NON exécutés sur PostgreSQL ; aucun écran superadmin (API seulement) ; pièces jointes absentes des sauvegardes de la base ; pas d'aperçu des liens (aucune requête sortante) ; HEIC non pris en charge.

## [Non publié] — Phase 14 : messagerie temps réel et centre de notifications, v0.18.0 de la feuille de suivi (03/11/2026)
- Base de travail : le projet fourni le 03/11/2026 (nouveau design « Centre de pilotage ») a servi de référence ; il contenait déjà les Phases 9 à 13. Seuls les fichiers de la Phase 14 y ont été ajoutés ; le design, le tableau de bord et `package.json` (dont `start:prod` pour Windows) n'ont pas été modifiés.
- Ajout : migration client 011 — `conversations` (directes à clé unique, groupes), `conversation_members` (admin / membre, départ), `messages`, `message_receipts` (délivré, lu), `user_presence`, `notifications.category` / `.link`, `notification_reads` (lu par utilisateur).
- Ajout : serveur WebSocket sans dépendance `server/services/ws.js` (RFC 6455 : poignée de main, trames masquées, ping/pong, fragmentation, limites de taille 64 Ko et de débit 30 messages / 10 s) sur `/ws?ticket=…` ; ticket à usage unique de 30 s délivré par `POST /api/messaging/ws-ticket` (donc dans le bon établissement) ; concentrateur de présence `server/services/realtime.js`.
- Ajout : `/api/messaging` — annuaire, conversations directes (idempotentes) et de groupe, messages (4 000 caractères), historique paginé, coches envoyé / délivré / lu (agrégées pour un groupe : « lu » seulement quand tous ont lu), lecture, saisie en cours, présence limitée aux interlocuteurs, gestion des membres (promotion automatique d'un administrateur au départ du dernier).
- Règles : un parent n'écrit qu'au personnel et ne crée pas de groupe ; un élève n'écrit pas ; on n'accède plus à un groupe après l'avoir quitté.
- Changement : l'état « lu » des notifications est désormais par utilisateur (avant : partagé par rôle) ; `PUT /api/notifications/:id/read` ; `GET /api/notifications/center` fusionne tâches à traiter (selon les droits : annulations de paiement, dépenses, justificatifs, évaluations soumises, alertes d'assiduité en échec, stock, maintenance, documents de transport), messages non lus et notifications. `tests/routes.pg.test.js` adapté.
- Tests : `tests/realtime.test.js` (14, sans base, avec de vrais WebSocket sur un serveur HTTP local — exécutés) ; `tests/messaging-e2e.test.js` (10, serveur réel + PostgreSQL) ajouté à `npm run test:platform`.
- Limites : migrations 006 à 011 et tests e2e des Phases 9 à 14 NON exécutés sur PostgreSQL ; aucun écran de messagerie ni de centre de notifications (API seulement) ; tickets et présence en mémoire (un seul processus) ; un reverse proxy doit transmettre l'en-tête `Upgrade` pour `/ws`.

## [Non publié] — Tableau de bord « Centre de pilotage » et nouveau thème de l'interface (03/11/2026)
- Changement : nouveau design de direction (menu latéral en 3 groupes Pilotage / Gestion scolaire / Gouvernance, en-tête, cartes, graphiques SVG) appliqué à tout le client ; la palette `blue` de Tailwind est remappée sur les couleurs du design (boutons, liens et menu des pages existantes harmonisés sans toucher à leur code).
- Ajout : `server/services/direction.js` et clé `direction` dans `GET /api/dashboard` : croissance des effectifs, courbe cumulée, répartition des résultats, assiduité par niveau, classes à surveiller, RH, recouvrement, flux encaissements/dépenses, budget, stock, équipements, transport, alertes (impayés > 30 j, absences répétées, décrochage, réapprovisionnement), registre de priorités et indice de santé. Chaque bloc n'est calculé que si le profil détient le droit de lecture du module (`finance.read`, `expenses.read`, `budgets.read`, `teachers.read`, `stock.read`, `equipment.read`, `maintenance.read`, `transport.read`) ; une erreur sur un bloc n'empêche pas les autres. Les clés existantes (`stats`, `charts`, `alerts`) sont inchangées.
- Changement : `client/src/pages/Dashboard.tsx` réécrit ; les graphiques et listes d'origine sont conservés (sections « Suivi nominatif » et « Analyses détaillées », les noms d'élèves renvoient maintenant vers leur fiche). Liens du menu `#/dashboard/<section>` (academique, finance, operations, transport, risques).
- Limite : aucune valeur fictive du prototype n'est reprise. Le sélecteur de période, le mode démonstration, le taux de présence du personnel et la ponctualité des trajets du prototype ne sont pas repris (aucune donnée correspondante dans la base). L'objectif de recouvrement est fixé à 90 % comme dans le design. Le client doit être reconstruit (`npm run build`) ; non exécuté ici (dépendances npm absentes).

## [Non publié] — Phase 13 : stock, équipements et maintenance, transport scolaire, v0.17.0 de la feuille de suivi (02/11/2026)
- Ajout : migration client 010 — `stock_items`, `stock_movements`, `stock_inventories` (+ lignes), `equipment`, `maintenance_orders`, `vehicles`, `drivers`, `transport_routes`, `transport_stops`, `transport_assignments` (un seul inventaire en cours, un seul ordre de maintenance en cours par équipement, un seul transport actif par élève : garantis par index uniques).
- Ajout : stock `/api/stock` — articles, mouvements (entrée / sortie / ajustement) sans jamais de stock négatif (article verrouillé), motif obligatoire hors entrée, historique, alerte « Stock bas » une seule fois au franchissement du seuil, inventaires (comptage, écarts régularisés en mouvements d'ajustement), valorisation.
- Ajout : équipements `/api/equipment` — fiches, périodicité de maintenance préventive et échéances (en retard / bientôt), déclaration de panne, ordres de maintenance (ouverte, en cours, terminée, annulée) avec compte rendu et coût, remise en service automatique, réforme motivée.
- Ajout : transport `/api/transport` — véhicules (assurance, visite technique), chauffeurs (permis), tournées avec arrêts (véhicule apte, permis valide, pas de conflit véhicule/chauffeur à la même heure), affectation des élèves avec contrôle de capacité, manifeste, alertes d'échéances.
- Calculs purs `server/services/logistics-calc.js`. Tests : `tests/logistics.test.js` (8, sans base) ; `tests/logistics-e2e.test.js` (14, serveur réel + PostgreSQL) ajouté à `npm run test:platform`.
- Limite : migrations 006 à 010 et tests e2e des Phases 9 à 13 NON exécutés sur PostgreSQL ; aucun écran.

## [Non publié] — Phase 12 : finance, caisses, dépenses, budgets, v0.16.0 de la feuille de suivi (02/11/2026)
- Ajout : migration client 009 — `receipt_counters` (numérotation continue par année, initialisée depuis les reçus existants), `payment_cancel_requests`, `cash_sessions` (+ `payments.cash_session_id`), `expense_categories` (6 catégories par défaut), `expenses`, `budgets`.
- Changement : numéro de reçu issu d'un compteur verrouillé dans la transaction (plus dérivé de l'identifiant du paiement) : pas de trou, jamais réutilisé après annulation.
- Ajout : annulation hiérarchique `/api/payments/:id/cancel-request`, `/api/payments/cancel-requests` (liste, approve, reject) ; le demandeur ne valide pas sa demande ; l'annulation directe reste réservée aux détenteurs de `finance.cancel`.
- Ajout : caisses `/api/cash` — ouverture avec fond de caisse (une session ouverte par utilisateur), encaissements en espèces rattachés automatiquement, clôture avec comptage et écart justifié (notification), rapport de période (encaissements par mode et par jour, annulations, dépenses validées, solde net).
- Ajout : dépenses `/api/expenses` (catégories, saisie, modification tant qu'en attente, validation/rejet motivé, résumé) ; le saisisseur ne valide pas sa propre dépense ; budgets `/api/budgets` (réalisé, engagé, reste) ; dépassement refusé sauf `accept_over_budget`.
- Calculs purs `server/services/finance-calc.js`. Tests : `tests/finance-calc.test.js` (5, sans base) ; `tests/finance-e2e.test.js` (9, serveur réel + PostgreSQL) ajouté à `npm run test:platform` ; `tests/routes.pg.test.js` adapté (compteur de reçus) sans avoir pu être exécuté.
- Limite : migrations 006 à 009 et tests e2e des Phases 9 à 12 NON exécutés sur PostgreSQL ; aucun écran.

## [Non publié] — Phase 11 : notes, calcul paramétrable, bulletins avec QR, v0.15.0 de la feuille de suivi (02/11/2026)
- Ajout : migration client 008 — cycle de vie des évaluations (`assessments.status` ouverte / soumise / validée, qui et quand), `grade_period_locks` (verrouillage d'une période par classe), `bulletin_issues` (émissions vérifiables).
- Ajout : `POST /api/grades/assessments/:id/submit|validate|reopen` (réouverture motivée et journalisée), `GET /api/grades/class/:id/periods`, `POST /api/grades/class/:id/periods/:p/lock|unlock` ; notes, suppression et création bloquées sur évaluation soumise/validée ou période verrouillée (le verrouillage exige que toutes les évaluations soient validées).
- Ajout : calcul paramétrable `server/services/grading.js` (décimales, moyenne de passage, notes manquantes ignorées ou comptées 0, classement 1-2-2-4 ou 1-2-2-3, mentions, option « seulement les évaluations validées ») ; `GET/PUT /api/grades/config`. Configuration par défaut = ancien comportement (vérifié par test).
- Ajout : bulletin PDF avec QR de vérification (code aléatoire, valeurs figées à l'édition, ancien QR signalé « remplacé » après une nouvelle édition différente) ; `GET /api/verify/bulletin/:slug/:code` public (prénom, initiale, classe, période, moyenne, rang) ; export Excel des résultats de classe `GET /api/bulletins/class/:id/xlsx`.
- Changement : mentions et seuil rouge du bulletin suivent la configuration.
- Tests : `tests/grading.test.js` (8, sans base) ; `tests/grades-e2e.test.js` (10, serveur réel + PostgreSQL) ajouté à `npm run test:platform`.
- Limite : migrations 006 à 008 et tests e2e des Phases 9 à 11 NON exécutés sur PostgreSQL ; le rendu PDF du bulletin (module qrcode, base) n'a pas tourné ici ; aucun écran.

## [Non publié] — Phase 10 : présences, alertes, justificatifs, v0.14.0 de la feuille de suivi (02/11/2026)
- Ajout : migration client 007 — `session_attendance` (appel par classe / matière / créneau, lié à la séance de l'emploi du temps), `attendance_alerts` (unique par élève, règle et période ; état en attente / envoyée / échec, essais, dernière erreur), `absence_justifications`.
- Ajout : `GET/PUT /api/attendance/session` (l'enseignant ne fait que l'appel de ses matières ; absent à toutes les séances du jour => absence journalière, sans écraser une saisie journalière).
- Ajout : règles d'alerte pures (`server/services/attendance-alerts.js`) : 5 absences non justifiées, 4 retards sur 30 jours, 3 jours d'école consécutifs d'absence ; `GET /api/attendance/alerts`, `POST /api/attendance/alerts/dispatch` (relance des échecs).
- Ajout : justificatifs `/api/attendance/justifications` (dépôt, refus des périodes qui se chevauchent, décision validé/refusé par un valideur différent du déposant ; la validation convertit les absences de la période en « absence justifiée »).
- Changement : l'ancienne notification isolée « Absence importante » (exactement 5 absences, dans l'appel journalier) est remplacée par le même mécanisme d'alertes dédupliquées.
- Tests : `tests/attendance-alerts.test.js` (8, sans base) ; `tests/attendance-e2e.test.js` (10, serveur réel + PostgreSQL) ajouté à `npm run test:platform`.
- Limite : migrations 006 et 007 et les tests e2e des Phases 9 et 10 n'ont PAS été exécutés sur PostgreSQL ; aucun écran ; alertes = notifications internes (pas de SMS ni de courriel).

## [Non publié] — Phase 9 : enseignants, programmes, emplois du temps, v0.13.0 de la feuille de suivi (02/11/2026)
- Ajout : migration client 006 — dossier enseignant (`contract_type`, `qualification`, `weekly_hours_max`), historique des classes `teacher_class_history` alimenté par triggers (affectations de matières et titulariats, rétro-rempli), `subject_programs`, `time_slots`, `teacher_unavailability`, `timetable_entries`, `class_subjects.weekly_hours`.
- Ajout : `GET /api/teachers/:id/history` (classes par année, titulariats, charge hebdomadaire).
- Ajout : programmes par matière `/api/subjects/:id/programs` (niveau, période, volume, statut, progression) ; `PUT /api/class-subjects/:id` (coefficient et volume horaire propres à la classe).
- Ajout : emploi du temps `/api/timetable` — grille horaire, indisponibilités, séances avec refus des conflits enseignant / classe / salle / indisponibilité (409), génération automatique (`dry_run=1` pour simuler, séances non placées signalées), validation refusée tant qu'un conflit subsiste, séances validées verrouillées (droit `timetable.validate`).
- Moteur pur et testable seul : `server/services/timetable.js`.
- Tests : `tests/timetable-engine.test.js` (10, sans base) ; `tests/timetable-e2e.test.js` (11, serveur réel + PostgreSQL) ajouté à `npm run test:platform`.
- Limite : le test e2e et la migration 006 n'ont PAS encore été exécutés sur PostgreSQL (non disponible dans l'environnement de rédaction) ; aucune interface (écran) pour la Phase 9.

## [Non publié] — Phase 8 : élèves, import, comptes élèves, cartes QR, v0.12.0 de la feuille de suivi (02/11/2026)
- Ajout : import en masse `POST /api/students/import` (CSV ou JSON, ≤ 2000 lignes, atomique par défaut, `dry_run=1`, `partial=1`, doublons, classe pleine, parents liés sans doublon).
- Ajout : compte élève (`POST /api/students/:id/account`, migration client 005, `users.student_id`) et périmètre `self` : l'élève ne voit que ses propres données (fiche, présences, notes, bulletins, carte) ; profil « élève » en lecture seule.
- Ajout : carte scolaire (`/api/students/:id/card`, `/card.svg`) avec QR signé par établissement (HMAC) et vérification publique minimale `/api/verify/student/:slug/:matricule/:signature` (dépendance `qrcode`).
- Tests : `tests/students-e2e.test.js` (13) ; matricule permanent, transferts, redoublement et passage vérifiés sur PostgreSQL réel.

## [Non publié] — Assistant de configuration et double validation des droits, v0.11.0 de la feuille de suivi (02/11/2026)
- Ajout : assistant de configuration guidée en 18 étapes (`/api/setup`, `server/services/setup.js`, migration client 003) : identité, année, périodes, niveaux, classes, matières, affectations/coefficients, notation (barème, mentions), absences, passage, frais, moyens de paiement, enseignants, comptes (mot de passe provisoire jamais conservé), notifications, bulletin, calendrier, clôture. Chaque étape est validée et appliquée dans une transaction, rejouable, journalisée ; réservé à `settings.manage`.
- Ajout : double validation des élargissements de droits (`/api/role-changes`, migration client 004) : demandeur ≠ approbateur ; réduction immédiate ; sans second administrateur, application signalée au journal.
- Tests : `setup-e2e` (13) et `rolechanges-e2e` (6) sur serveur réel, inclus dans `npm run test:platform`.

## [Non publié] — Profils et matrice de droits, v0.10.0 de la feuille de suivi (02/11/2026)
- Ajout : 19 profils par défaut et catalogue de 420 permissions (51 modules × 8 actions + codes historiques) dans `database/defaults.js` — PROPOSITION de moindre privilège à valider (D-G).
- Ajout : périmètre de données par profil (`roles.scope` : all / teacher / parent / none), migration client 002 ; les routes n'utilisent plus le nom du rôle (`scopeOf`). Un profil « professeur principal » obtient le même filtrage que l'enseignant ; le profil « élève » n'accède à aucune donnée élève.
- Modif : `init()` donne leur matrice aux nouveaux profils et permissions sans écraser les réglages existants.
- Tests : `tests/profiles.test.js` (12) et `tests/profiles-e2e.test.js` (9, serveur réel avec 19 utilisateurs).

## [Non publié] — Contexte client par requête, v0.9.0 de la feuille de suivi (01/11/2026)
- Ajout : mode multi-client `MULTI_TENANT=1` : connexion avec le champ `tenant`, jeton opaque haché lié au client (8 h), base du client fixée pour toute la requête (`database/pg.js` : `runWith`, AsyncLocalStorage), licence réévaluée à chaque requête (bloquée : 403 ; expirée : lecture seule), verrouillage par client et par compte (`server/middleware/tenant.js`, migration plateforme 002).
- Sécurité : le cache en mémoire est désormais cloisonné par schéma client ; l'état de licence n'est révélé qu'après authentification.
- Correction (bug v1.0 sous PostgreSQL) : alias SQL sans `AS` (`month` ×3 dans le tableau de bord, `year` dans la fiche élève) -> erreurs 500 ; `safe()` manquante dans la génération des bulletins -> erreur 500 (nom de fichier sans remontée de répertoire).
- Correction : les erreurs applicatives renvoient leur `code` (ex. `licence_bloquee`).
- Tests : `tests/multitenant-e2e.test.js` (serveur réel, 13 tests) et `tests/smoke-get.test.js` (35 requêtes GET, 0 erreur 5xx), inclus dans `npm run test:platform`.

## [Non publié] — Cœur plateforme multi-client, v0.8.0 de la feuille de suivi (01/11/2026)
- Ajout : schéma `platform` (clients, licences, packs, superadmins, sessions, audit en ajout seul) — `database/platform_migrations/001_platform.js`.
- Ajout : règles de licence AC-1/D-E/D3/D4 (`server/services/licence.js`) : expiration = lecture seule, suspendu/résilié/préparation = bloqué, résilié final, fin de journée locale.
- Ajout : `server/services/platform.js` — création d'un client (schéma PostgreSQL isolé `t_<slug>` + administrateur provisoire), activation, prolongation, renouvellement, changement de statut, packs sans rétroactivité, jetons opaques hachés (8 h), verrouillage 5 échecs / 15 min.
- Ajout : API `/api/superadmin` (`server/routes/superadmin.js`) et `npm run superadmin:create`.
- Ajout : `npm run test:platform` (18 tests sur PostgreSQL réel dont 3 d'isolation + 6 tests HTTP).
- Modif : `init()` accepte `adminPassword` ; `route-map` traite l'API Superadmin à part.
- Vérifié sur PostgreSQL 16.15 réel : `test:pg` 22/22, `test:platform` 24/24, `verify` vert. PostgreSQL 18 (cible) non encore testé.
- Limites connues : voir anomalies A7-A11 de la feuille de suivi (blocage par licence non branché sur les routes client, un seul rôle PostgreSQL, 19 profils non repris).

## [Non publié] — Phase 0 bis, P4 lot 2 (27/10/2026)
- Portage PostgreSQL : inscriptions, notifications, affectations, services `notify`, `access`, `family` (voir `docs/PORTAGE_POSTGRESQL.md` §7).
- `enroll` verrouille l'élève et la classe (`FOR UPDATE`) : plus de dépassement de capacité en cas de requêtes simultanées.
- Tests : 26 tests de routes et services sans serveur (`npm run test:pg-unit`).

## [Non publié] — Phase 0 (26/10/2026)
- Ajout : système de migrations versionnées PostgreSQL (`database/migrate.pg.js`, `database/migrations/`), `npm run db:migrate`, `npm run test:migrations`.
- Ajout : cartographie automatique des routes (`scripts/route-map.js`, `docs/CARTOGRAPHIE_ROUTES.md`), `npm run routes:check`.
- Ajout : script de vérification sur machine propre multiplateforme (`npm run verify`).
- Ajout : `docs/DECISIONS_ARCHITECTURE.md`, `docs/SUIVI_FEUILLE_DE_ROUTE.md`.
- Ajout : `database/schema.pg.sql` (schéma PostgreSQL 18, non validé sur serveur) et `docs/PORTAGE_POSTGRESQL.md` (inventaire et plan P1-P7).
- Aucune fonctionnalité de la v1.0 modifiée.

## P4q — Pré-vérification PostgreSQL 18
- Ajout de `npm run db:preflight` pour vérifier la connexion, la version PostgreSQL et les versions des utilitaires `pg_dump` / `pg_restore`.
- Ajout du client PostgreSQL 18 dans l'image Docker afin que le service de sauvegarde puisse lancer les binaires natifs.
- La pré-vérification échoue explicitement si le serveur n'est pas en version 18 ou si les utilitaires sont absents/trop anciens.
- Cette étape ne remplace pas une restauration réelle testée dans une base isolée.

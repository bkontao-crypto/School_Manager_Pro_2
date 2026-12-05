# Phase 16 — Bibliothèque (1re des 3 tâches de la phase) — v0.21.0

Portée : catalogue, exemplaires, prêts (élèves et enseignants), retours, prolongations, réservations avec file d'attente, pénalités. **API seulement** (aucun écran). Migration client `014_phase16_bibliotheque.js`, routes `/api/library`, règles pures `server/services/library-calc.js`.
Restent dans la Phase 16 : « RH : dossiers, congés, paie paramétrable » et « Cantine, extrascolaire, tickets, réunions ».

## Droits (matrice D-G inchangée)
Bibliothécaire `library.RCUDEP` (catalogue, prêts, retours, paiement de pénalité) ; enseignants `library.R` (consultation) ; **annulation d'une pénalité = `library.validate`** et **réglages = `library.manage`** (direction/administrateur). Élèves et parents n'ont aucun droit bibliothèque (voir D-I).

## Règles (valeurs par défaut modifiables par `PUT /api/library/settings`, à confirmer — A70)
Prêt de 14 jours (échéance = fin du jour) ; 3 prêts en cours pour un élève, 5 pour un enseignant ; 1 prolongation (pas si en retard ni si une réservation attend le titre) ; **pénalité de retard 0 par défaut** (aucune pénalité tant qu'un tarif n'est pas fixé), tarif × jours calendaires, plafond optionnel ; retenue d'une réservation prête : 3 jours ; un prêt en retard ou des pénalités impayées bloquent les nouveaux prêts (blocage des impayés désactivable).
Un exemplaire n'a qu'un prêt ouvert (index unique partiel : deux prêts simultanés → un seul réussit). Au retour, la plus ancienne réservation active est retenue pour l'exemplaire et l'emprunteur est notifié (`bibliotheque`). Perte : exemplaire « perdu », pénalité = prix de l'exemplaire (ou montant saisi). ISBN-10/13 contrôlés (clé de contrôle) et normalisés.

## Hors périmètre
Consultation du catalogue par élèves/parents et réservation en ligne (D-I), écrans, étiquettes et lecteur de codes-barres, import Excel/CSV du fonds, exemplaire retrouvé après perte, rappels automatiques de retard (Phase 17), lien des pénalités avec le module Finance (reçus, caisse).

## Vérification effectuée
`tests/library-calc.test.js` 9/9 et `tests/library-routes.test.js` 12/12 (base simulée) exécutés. `tests/library-e2e.test.js` (7 tests, PostgreSQL + HTTP réels) **écrit, non exécuté** : `DATABASE_URL=… node tests/library-e2e.test.js` (ou `npm run test:platform`).
Retour arrière : `DROP TABLE library_penalties, library_reservations, library_loans, library_copies, library_books;` après sauvegarde vérifiée.

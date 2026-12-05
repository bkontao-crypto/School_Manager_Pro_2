# Phase 16 — Cantine, tickets d'assistance, réunions (3e tâche de la phase, **partielle**) — v0.23.0

API seulement (aucun écran). Migration client `016_phase16_services.js`, routes `/api/canteen`, `/api/tickets`, `/api/meetings`, règles pures `server/services/services-calc.js`.
**L'extrascolaire n'est pas traité** : la matrice des droits n'a aucun module pour lui (A79 / D-K). La tâche de la feuille reste donc « En cours ».

## Cantine (droits `canteen` : responsable_cantine RCUDE, économe R)
Formules (forfait mensuel ou prix par repas, jours de la semaine servis), abonnement d'un élève (un seul en cours : index unique partiel ; suspendre / terminer), menus du jour (allergènes du plat seulement — **aucune allergie d'élève n'est enregistrée**, donnée de santé), liste du jour (abonnés attendus, servi ou non), repas servis en lot (refus motivés : sans abonnement, suspendu, hors période, jour non prévu, déjà servi ; pas de date future ; correction limitée à 7 jours), facturation du mois (forfait, sinon repas × prix). **Le calcul n'est relié ni au module Finance ni aux reçus** (A78).

## Tickets d'assistance (droits `tickets` : caissier RCU, informaticien RCUV) — hypothèse A79
La matrice donne `tickets` au caissier et à l'informaticien : je l'interprète comme des **demandes d'assistance** (à confirmer ; si ce sont des tickets de cantine/paiement, le module est à refaire). Un demandeur ouvre un ticket (catégorie, priorité → échéance 4 h / 24 h / 72 h / 168 h), ne voit **que les siens** et jamais les notes internes ; le service d'assistance (`tickets.validate`) voit tout, assigne (le ticket passe « en cours »), traite et clôt. États : ouvert → en cours → résolu → clos ; le demandeur peut rouvrir ou clore un ticket résolu ; un ticket clos est définitif. Le demandeur est notifié des réponses et de la résolution.

## Réunions (droits `meetings` : directeur des études, surveillant général, professeur principal, caissier RCU ; parent R)
Planification (type, créneau ≤ 12 h, lieu, ordre du jour), invitations notifiées, **conflit d'agenda refusé** (sans nommer les personnes en conflit), modification et déplacement (réponses remises à « invité », invités notifiés), annulation notifiée, réponse « excusé » avant le début, présences marquées après le début, « tenue » impossible avant le début, procès-verbal et décisions (responsable = participant) après la tenue. Un invité (parent compris) ne voit que **ses** réunions ; un parent ne voit ni les autres participants, ni le procès-verbal, ni les décisions.

## Hors périmètre
Extrascolaire (clubs, inscriptions : droit à créer, D-K) ; écrans ; lien cantine ↔ Finance ; rappels de réunion automatiques (Phase 17) ; pièces jointes de tickets ; réunions récurrentes ; visioconférence.

## Vérification effectuée
`tests/services-calc.test.js` 8/8 et `tests/services-routes.test.js` 14/14 (base simulée) exécutés. `tests/services-e2e.test.js` (4 tests, PostgreSQL + HTTP réels) **écrit, non exécuté**. Retour arrière : `DROP TABLE meeting_decisions, meeting_participants, meetings, support_comments, support_tickets, canteen_meals, canteen_menus, canteen_subscriptions, canteen_plans;` après sauvegarde vérifiée.

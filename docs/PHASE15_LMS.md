# Phase 15 — Enseignement en ligne (LMS) — v0.20.0

Portée : espaces de cours, contenus à publication ciblée, devoirs et remises, quiz à correction automatique, suivi de progression.
**API seulement** (aucun écran, comme les Phases 9 à 14 : voir A50/A66). Migration client `013_phase15_lms.js`, routes `/api/lms`, règles pures `server/services/lms-calc.js`.

## Qui voit et fait quoi
| Profil (périmètre) | Cours | Contenus, devoirs, quiz | Remises, tentatives |
|---|---|---|---|
| Personnel « all » (direction, informaticien…) | tous | tout (avec les bonnes réponses) | non |
| Enseignant (`teacher`) | ses couples classe/matière (`class_subjects`) et les cours qu'il a créés | création, publication, correction | non |
| Élève (`self`) | cours **publiés** de sa classe | seulement ce qui est publié, dans sa fenêtre et ciblé pour lui ; **jamais** les bonnes réponses | oui (ses propres) |
| Parent (`parent`) | cours publiés de la classe de ses enfants | lecture (devoirs/quiz seulement avec le droit correspondant) | non |

Les droits `lms_courses`, `lms_assignments`, `lms_quizzes` de la matrice D-G sont **inchangés** : l'élève n'en a aucun par défaut → voir **D-H** (proposition, en attente).

## Règles (définies par moi, à confirmer — A63)
- **Publication ciblée** : audience « classe » ou « élèves » (liste d'élèves de la classe) ; contenus : brouillon / publié + fenêtre `available_from` ≤ maintenant < `available_until`. Devoirs et quiz publiés ou clos restent consultables.
- **Devoir** : date limite incluse ; retard accepté seulement si autorisé (marqué « en retard ») ; remplacement possible avant correction (version +1) sauf interdiction ; une remise corrigée est figée ; note de 0 au barème, arrondie au centième ; élève et parents prévenus à la publication et à la correction (notification `cours`, lien `#/cours/<id>`).
- **Quiz** : types `unique`, `multiple`, `vrai_faux`, `courte`. Choix multiple : (bonnes cochées − mauvaises cochées) / nombre de bonnes, plancher 0. Réponse courte : égalité sans accents ni casse avec une réponse acceptée. Durée limitée et/ou clôture : échéance = la plus proche ; tolérance 30 s ; au-delà, tentative « en retard » notée 0. Une seule tentative ouverte par élève (index unique partiel). Note retenue : meilleure ou dernière. Résultats : immédiat / après clôture / jamais. Questions figées dès la première tentative.
- **Progression** : activités terminées (contenu marqué terminé, devoir rendu, quiz tenté) / activités visibles pour l'élève ; pourcentage par catégorie et global.
- Tous les instants sont en **UTC** (A65).

## Hors périmètre (à planifier)
Dépôt de fichiers et vidéos (service de pièces jointes de la messagerie non branché), classes virtuelles, transfert des notes vers le carnet/bulletins, banque de questions, mélange des questions, écrans (A64, A66).

## Vérification effectuée
`tests/lms-calc.test.js` 16/16 et `tests/lms-routes.test.js` 17/17 (base simulée) exécutés. `tests/lms-e2e.test.js` (11 tests, PostgreSQL + serveur HTTP réels) **écrit, non exécuté** : `DATABASE_URL=… node tests/lms-e2e.test.js` (ou `npm run test:platform`).
Retour arrière de la migration : `DROP TABLE lms_attempts, lms_questions, lms_quiz_targets, lms_quizzes, lms_submissions, lms_assignment_targets, lms_assignments, lms_progress, lms_item_targets, lms_items, lms_courses;` (après sauvegarde vérifiée).

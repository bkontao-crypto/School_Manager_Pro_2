# Phase 17 — Statistiques avancées, tableaux de bord, intelligence artificielle

**Version :** 0.25.0  
**Date :** 22 novembre 2026  
**Statut :** Développé (code + tests unitaires), non exécuté sur PostgreSQL réel pour l'instant.

## Objectifs
- Tableaux de bord consolidés par profil (« Centre de pilotage »).
- Alertes intelligentes et analyses désactivables.
- Assistant IA scolaire soumis au contrat (fonctionnalité `ai_assistant`).

## Réalisé
- Service `server/services/direction.js` : indicateurs académiques, financiers, stock, transport, RH, alertes et score de santé. Respect strict des droits du profil (blocs absents si pas de lecture). Tests : `tests/direction.test.js` (3/3).
- Service `server/services/ai-assistant.js` : insights déterministes (pas de modèle externe) et suggestions simples par mots-clés. Activé uniquement si `features.ai_assistant` et réglage `alerts_intelligent_enabled=1`.
- Route `server/routes/ai.js` : `/api/ai/insights`, `/api/ai/suggest`, `PUT /api/ai/alerts-enabled`.
- Intégration dans `/api/dashboard` : champ `ai` si la fonctionnalité est active.
- Client : `Dashboard.tsx` affiche le Centre de pilotage avec KPIs, graphiques et insights locaux ; prêt à afficher les insights serveur.
- Fonctionnalité contrat : `ai_assistant` dans `server/services/features.js` (défaut false, activable par superadmin ou `FEATURE_AI_ASSISTANT`).

## Règles
- Aucune donnée inventée : indicateur sans donnée = null / « — ».
- Analyses et suggestions désactivables globalement.
- Assistant soumis au contrat (bloqué 403 sinon).
- Insights basés uniquement sur les données accessibles au profil.

## Tests
- `tests/direction.test.js` : 3/3 exécutés.
- `tests/ai-assistant.test.js` : 4/4 exécutés.

## Limites / à faire
- Pas encore de vrai modèle de langage externe (règles déterministes uniquement).
- Interface Superadmin pour activer/désactiver `ai_assistant` par client (API existante, écran manquant — A18).
- Recette visuelle complète du tableau de bord sur navigateur réel.
- Migration et tests e2e non rejoués sur PostgreSQL 18.

## Prochaines améliorations possibles
- Suggestions plus contextuelles.
- Export des analyses.
- Alertes push temps réel (Phase 14).

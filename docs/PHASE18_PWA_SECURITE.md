# Phase 18 — PWA, hors ligne, sécurité renforcée, audits

**Version :** 0.28.0  
**Date :** 22 novembre 2026  
**Statut :** Développé (minimal viable), à recetter en conditions réelles.

## PWA
- `client/public/manifest.webmanifest` : nom, start_url, display standalone, theme_color, icônes.
- `client/public/sw.js` : Service Worker minimal.
  - Cache des assets statiques (cache-first).
  - Network-first pour `/api/` avec fallback cache.
  - Fallback vers `index.html` hors ligne pour la navigation.
- Enregistrement automatique dans `client/index.html`.
- Icônes placeholder dans `client/public/icons/` (à remplacer par des icônes de marque).

## Mode hors ligne
- Coquille de l'application disponible hors ligne.
- Dernières réponses API mises en cache.
- **Limite actuelle** : pas de file d'attente de synchronisation ni de résolution de conflits avancée (à planifier si besoin métier fort).

## Sécurité renforcée
- En-têtes existants conservés + ajoutés :
  - `Content-Security-Policy` (restrictif, autorise self + inline pour compatibilité actuelle).
  - `Permissions-Policy` (désactive géolocalisation, micro, caméra).
- Limitation de débit déjà en place.
- Journal des requêtes lentes et erreurs 5xx.

## Audits de sécurité
- Checklist minimale à exécuter avant pilote :
  - Vérifier absence de secrets dans les archives.
  - Tester les en-têtes avec securityheaders.com ou équivalent.
  - Rejouer les tests d'isolation multi-tenant.
  - Vérifier les permissions sensibles (double validation).
  - Scanner les dépendances (`npm audit`).
- Audit complet formel reste à planifier (Phase 19 ou externe).

## Tests
- Syntaxe du Service Worker et du manifeste vérifiée.
- Non testé dans un navigateur réel ici (installation PWA, mode avion).

## Limites
- Icônes placeholder.
- Pas de synchronisation offline avancée avec conflits.
- CSP peut nécessiter des ajustements selon les besoins (graphiques, etc.).
- Build client requis pour servir les fichiers public.

## Prochaines étapes possibles
- Icônes de marque.
- Background sync ou file d'attente pour les écritures hors ligne.
- Audit de sécurité externe.

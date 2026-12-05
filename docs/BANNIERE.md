# Bannière personnalisable de l'établissement — v0.24.0

Demande : une bannière en haut des pages, personnalisable depuis les paramètres (comme sur Station Manager Pro).

## Ce qu'on peut régler (Paramètres & sécurité → « Bannière du haut »)
Afficher ou masquer ; **titre** (par défaut le nom de l'établissement) ; **sous-titre** ; **bouton** (texte + destination : page interne ou lien https) ; **image de fond** (PNG, JPEG ou WebP, 2 Mo) ; **assombrissement** 0–80 % ; **couleur du texte** clair ou foncé (fond par défaut adapté) ; **hauteur** compacte / normale / grande ; **logo** (celui de l'établissement, JPEG). Un **aperçu en direct** reflète chaque changement avant l'enregistrement ; « Rétablir les valeurs par défaut » est proposé.

## Sécurité
Seul `users.manage` modifie la bannière, son image et le logo ; tout compte connecté la lit. L'image est **identifiée par ses octets** (le type annoncé n'est jamais cru) : **le SVG est refusé** (il peut contenir du script), ainsi que GIF et tout autre format ; 2 Mo au plus ; une seule image à la fois, écrite de façon atomique ; servie avec `nosniff`. Lien du bouton : `#/chemin` ou `https://…` seulement (jamais `javascript:`, `data:` ni `http`), sans identifiants dans l'adresse ; liens externes ouverts avec `noopener noreferrer`. Textes limités et nettoyés (caractères de contrôle). Modifications auditées (sans contenu d'image).

## Fichiers
`server/services/branding-calc.js` (règles pures), `server/routes/settings.js` (`PUT /api/settings/banner`, `PUT|DELETE|GET /api/settings/banner-image`, `GET /api/settings/logo` ; `GET /api/settings` renvoie aussi `banner`), `client/src/components/Banner.tsx`, `client/src/pages/Settings.tsx`, `client/src/components/Layout.tsx` (bannière au-dessus de la barre du haut), `client/src/api.ts` (`blobUrl`). Réglages stockés dans `settings` (clés `banner_*`) : aucune migration.

## Vérification effectuée
`tests/branding-calc.test.js` 5/5 et `tests/banner-routes.test.js` 7/7 exécutés (le chemin de lecture en flux du corps binaire a été éprouvé à part : 413 au-delà de la limite). Interface compilée avec esbuild et **vérifiée dans Chromium** (bureau et téléphone ; enregistrement, mise à jour immédiate de la bannière, refus d'un fichier non image, variantes sans image / texte foncé / lien externe).
Non vérifié : compilation `tsc` / `vite build` du projet complet, essai contre le vrai serveur et PostgreSQL (la bannière n'utilise que la table `settings` existante).

# Phase 16 — RH : dossiers, congés, paie paramétrable (2e des 3 tâches de la phase) — v0.22.0

API seulement (aucun écran). Migration client `015_phase16_rh.js`, routes `/api/hr`, règles pures `server/services/hr-calc.js`. Reste dans la Phase 16 : « Cantine, extrascolaire, tickets, réunions ».

## Droits et confidentialité (matrice D-G inchangée)
Seul `responsable_rh` (et l'administrateur) détient `hr` (RCUDE), `leaves` (RCUV) et `payroll` (RCUVEP). **Un salaire n'est visible qu'avec `payroll.read`** ; aucun montant n'est écrit dans le journal d'audit (seulement des identifiants, périodes et effectifs). Rattacher un compte à un dossier (`PUT /employees/:id/user`) et régler les jours ouvrés exigent `hr.manage` (administrateur).
**Double autorisation** : une demande de congé n'est pas validée par son demandeur ; une campagne de paie n'est pas validée par la personne qui l'a calculée → il faut **deux comptes** (A76). Une campagne validée est figée.
**Self-service (D-J)** : `/api/hr/me/...` (solde, demandes, demande de congé, bulletins des campagnes validées) pour un compte rattaché à un dossier ; l'identifiant d'employé fourni dans le corps est ignoré.

## Dossiers et contrats
Dossier (identité, fonction, service, qualifications, embauche, départ), matricule généré `PER-00001` ou saisi, création depuis un enseignant. Contrats CDI / CDD (fin obligatoire) / vacataire / stage, **un seul contrat actif** (index unique partiel), paie mensuelle ou horaire (le taux horaire est stocké dans `base_salary`). Départ : date obligatoire, contrat actif clos.

## Congés
Types (code, payé ou non, droit annuel), jours fériés, jours ouvrés (lundi–vendredi par défaut, réglable). Une demande : jours ouvrés hors fériés, une seule année civile, pas de chevauchement avec un autre congé demandé ou approuvé, solde contrôlé (droit annuel proratisé l'année d'embauche, mois entiers dès le mois d'embauche, **sans report** d'une année à l'autre). Décision : approuver (solde et chevauchements revérifiés) ou refuser (motif obligatoire) ; annulation possible tant que le congé n'a pas commencé.

## Paie paramétrable (moteur générique — pas de barème légal, A74)
Rubriques : gain ou retenue ; montant fixe, % du salaire de base ou % du brut (retenues seulement) ; ordre de calcul ; affectation par employé avec valeur individuelle. Bulletin : base + gains = brut ; retenues ; net = brut − retenues, jamais négatif (avertissement) ; congé sans solde déduit au prorata (base ÷ jours ouvrés du mois) ; arrondi 0 à 3 décimales. Campagne mensuelle : brouillon → calculée (recalculable) → validée (figée) ; salariés actifs avec un contrat actif couvrant le mois ; heures obligatoires pour les salariés horaires. Export CSV protégé contre l'injection de formule.

## Hors périmètre (A74, A75)
Barèmes légaux et cotisations par pays, impôt, ancienneté automatique, heures supplémentaires ; présences/retards du personnel, planning, évaluations, sanctions administratives, documents administratifs ; bulletins imprimables (PDF) ; paiement des salaires et lien avec la comptabilité ; écrans. Aucun type de congé n'est créé par défaut : à paramétrer.

## Vérification effectuée
`tests/hr-calc.test.js` 12/12 et `tests/hr-routes.test.js` 16/16 (base simulée) exécutés — le second a révélé et fait corriger la création d'un dossier sans nom. `tests/hr-e2e.test.js` (7 tests, PostgreSQL + HTTP réels) **écrit, non exécuté**. Retour arrière : `DROP TABLE hr_payslips, hr_pay_runs, hr_employee_components, hr_pay_components, hr_leave_requests, hr_holidays, hr_leave_types, hr_contracts, hr_employees;` après sauvegarde vérifiée.

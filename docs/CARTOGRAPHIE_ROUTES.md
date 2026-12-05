# Cartographie « route API → permission → module → action »

Générée par `node scripts/route-map.js` (analyse statique de `server/routes/*.js`). Base de travail de la Phase 1 : chaque ligne devra être rattachée à un couple module/action, à la chaîne de middleware (identité, organisation, licence, droit, périmètre) et à un test d'appel direct.

**347 routes recensées.** Statuts : *protégée* = au moins un code de permission ; *contrôle interne* = vérification de périmètre dans le gestionnaire ; *AUCUN CONTRÔLE SPÉCIFIQUE* = à examiner à la main (peut être légitime, par exemple « mon compte »).

| Méthode | Route | Permission(s) actuelle(s) | Module / action proposés | Statut |
|---|---|---|---|---|
| PUT | `/api/ai/alerts-enabled` | `users.manage` | utilisateurs / administrer | protégée |
| GET | `/api/ai/insights` | `dashboard.read` | tableau_de_bord / voir | protégée |
| POST | `/api/ai/suggest` | `dashboard.read` | tableau_de_bord / voir | protégée |
| GET | `/api/attendance/alerts` | `attendance.read` | presence / voir | protégée |
| POST | `/api/attendance/alerts/dispatch` | `attendance.write` | presence / modifier | protégée |
| GET | `/api/attendance/class/:id` | `attendance.read` | presence / voir | protégée |
| PUT | `/api/attendance/class/:id` | `attendance.write` | presence / modifier | protégée |
| GET | `/api/attendance/class/:id/summary` | `attendance.read` | presence / voir | protégée |
| GET | `/api/attendance/justifications` | `justifications.read` | justifications / voir | protégée |
| POST | `/api/attendance/justifications` | `justifications.create` | justifications / create | protégée |
| POST | `/api/attendance/justifications/:id/decision` | `justifications.validate` | justifications / validate | protégée |
| GET | `/api/attendance/session` | `attendance.read` | presence / voir | protégée |
| PUT | `/api/attendance/session` | `attendance.write` | presence / modifier | protégée |
| GET | `/api/attendance/student/:id` | `attendance.read` | presence / voir | protégée |
| GET | `/api/audit` | `audit.read` | audit / voir | protégée |
| GET | `/api/audit/:id` | `audit.read` | audit / voir | protégée |
| GET | `/api/audit/meta` | `audit.read` | audit / voir | protégée |
| POST | `/api/auth/login` | — | — | publique |
| POST | `/api/auth/logout` | — | — | contrôle interne |
| GET | `/api/auth/me` | — | — | contrôle interne |
| PUT | `/api/auth/password` | — | — | authentifié seul (par conception) : change le mot de passe du compte connecté (vérifie l'ancien mot de passe) |
| GET | `/api/backups` | `backup.manage` | sauvegarde / administrer | protégée |
| POST | `/api/backups` | `backup.manage` | sauvegarde / administrer | protégée |
| GET | `/api/backups/:id/download` | `backup.manage` | sauvegarde / administrer | protégée |
| POST | `/api/backups/:id/restore` | `backup.manage` | sauvegarde / administrer | protégée |
| GET | `/api/budgets` | `budgets.read` | budgets / voir | protégée |
| PUT | `/api/budgets` | `budgets.update` | budgets / update | protégée |
| GET | `/api/bulletins/archive` | `grades.read` | notes / voir | protégée |
| GET | `/api/bulletins/class/:id` | `bulletins.generate` | bulletins / imprimer | protégée |
| GET | `/api/bulletins/class/:id/list` | `bulletins.generate` | bulletins / imprimer | protégée |
| GET | `/api/bulletins/class/:id/xlsx` | `bulletins.generate` | bulletins / imprimer | protégée |
| GET | `/api/bulletins/file/:id` | `grades.read` | notes / voir | protégée |
| GET | `/api/bulletins/student/:id` | `grades.read` | notes / voir | protégée |
| PUT | `/api/bulletins/student/:id` | `bulletins.generate` | bulletins / imprimer | protégée |
| GET | `/api/canteen/billing` | `canteen.export` | canteen / export | protégée |
| GET | `/api/canteen/day/:day` | `canteen.read` | canteen / voir | protégée |
| POST | `/api/canteen/meals` | `canteen.create` | canteen / create | protégée |
| DELETE | `/api/canteen/meals/:student/:day` | `canteen.update` | canteen / update | protégée |
| GET | `/api/canteen/menus` | `canteen.read` | canteen / voir | protégée |
| PUT | `/api/canteen/menus/:day` | `canteen.create` | canteen / create | protégée |
| GET | `/api/canteen/plans` | `canteen.read` | canteen / voir | protégée |
| POST | `/api/canteen/plans` | `canteen.create` | canteen / create | protégée |
| PUT | `/api/canteen/plans/:id` | `canteen.update` | canteen / update | protégée |
| GET | `/api/canteen/subscriptions` | `canteen.read` | canteen / voir | protégée |
| POST | `/api/canteen/subscriptions` | `canteen.create` | canteen / create | protégée |
| PUT | `/api/canteen/subscriptions/:id/status` | `canteen.update` | canteen / update | protégée |
| GET | `/api/cash/report` | `finance.read` | finance / voir | protégée |
| GET | `/api/cash/sessions` | `cash.read`, `cash.update` | cash / voir ; cash / update | protégée |
| GET | `/api/cash/sessions/:id` | `cash.read` | cash / voir | protégée |
| POST | `/api/cash/sessions/:id/close` | `cash.read` | cash / voir | protégée |
| GET | `/api/cash/sessions/current` | `cash.read` | cash / voir | protégée |
| POST | `/api/cash/sessions/open` | `cash.create` | cash / create | protégée |
| POST | `/api/class-subjects` | `classes.write` | classes / modifier | protégée |
| DELETE | `/api/class-subjects/:id` | `classes.write` | classes / modifier | protégée |
| PUT | `/api/class-subjects/:id` | `classes.write` | classes / modifier | protégée |
| GET | `/api/classes` | `classes.read` | classes / voir | protégée |
| POST | `/api/classes` | `classes.write` | classes / modifier | protégée |
| DELETE | `/api/classes/:id` | `classes.write` | classes / modifier | protégée |
| GET | `/api/classes/:id` | `classes.read` | classes / voir | protégée |
| PUT | `/api/classes/:id` | `classes.write` | classes / modifier | protégée |
| POST | `/api/classes/:id/promote` | `classes.write` | classes / modifier | protégée |
| GET | `/api/dashboard` | `dashboard.read` | tableau_de_bord / voir | protégée |
| GET | `/api/discipline` | `discipline.read` | discipline / voir | protégée |
| POST | `/api/discipline` | `discipline.write` | discipline / modifier | protégée |
| PUT | `/api/discipline/:id` | `discipline.write` | discipline / modifier | protégée |
| GET | `/api/discipline/student/:id` | `discipline.read` | discipline / voir | protégée |
| POST | `/api/enrollments` | `students.write` | eleves / modifier | protégée |
| GET | `/api/equipment` | `equipment.read` | equipment / voir | protégée |
| POST | `/api/equipment` | `equipment.create` | equipment / create | protégée |
| PUT | `/api/equipment/:id` | `equipment.update` | equipment / update | protégée |
| POST | `/api/equipment/:id/report-breakdown` | `maintenance.create` | maintenance / create | protégée |
| POST | `/api/equipment/:id/retire` | `equipment.delete` | equipment / delete | protégée |
| GET | `/api/equipment/maintenance-due` | `equipment.read` | equipment / voir | protégée |
| GET | `/api/equipment/orders` | `maintenance.read` | maintenance / voir | protégée |
| POST | `/api/equipment/orders` | `maintenance.create` | maintenance / create | protégée |
| POST | `/api/equipment/orders/:id/cancel` | `maintenance.update` | maintenance / update | protégée |
| POST | `/api/equipment/orders/:id/complete` | `maintenance.update` | maintenance / update | protégée |
| POST | `/api/equipment/orders/:id/start` | `maintenance.update` | maintenance / update | protégée |
| GET | `/api/expenses` | `expenses.read` | expenses / voir | protégée |
| POST | `/api/expenses` | `expenses.create` | expenses / create | protégée |
| PUT | `/api/expenses/:id` | `expenses.update` | expenses / update | protégée |
| POST | `/api/expenses/:id/reject` | `expenses.validate` | expenses / validate | protégée |
| POST | `/api/expenses/:id/validate` | `expenses.validate` | expenses / validate | protégée |
| GET | `/api/expenses/categories` | `expenses.read` | expenses / voir | protégée |
| POST | `/api/expenses/categories` | `expenses.create` | expenses / create | protégée |
| GET | `/api/expenses/summary` | `expenses.read` | expenses / voir | protégée |
| GET | `/api/files/m/:slug/:id` | — | — | publique |
| POST | `/api/finance/class/:id/fees` | `finance.write` | finance / modifier | protégée |
| DELETE | `/api/finance/fees/:id` | `finance.write` | finance / modifier | protégée |
| PUT | `/api/finance/fees/:id` | `finance.write` | finance / modifier | protégée |
| GET | `/api/finance/student/:id` | `finance.read`, `student.finance` | finance / voir ; finance / voir (périmètre élève) | protégée |
| POST | `/api/finance/student/:id/fees` | `finance.write` | finance / modifier | protégée |
| POST | `/api/finance/student/:id/installments` | `finance.write` | finance / modifier | protégée |
| GET | `/api/grades/assessments` | `grades.read` | notes / voir | protégée |
| POST | `/api/grades/assessments` | `grades.write` | notes / modifier | protégée |
| DELETE | `/api/grades/assessments/:id` | `grades.write` | notes / modifier | protégée |
| GET | `/api/grades/assessments/:id` | `grades.read` | notes / voir | protégée |
| PUT | `/api/grades/assessments/:id/grades` | `grades.write` | notes / modifier | protégée |
| POST | `/api/grades/assessments/:id/reopen` | `grades.validate` | notes / validate | protégée |
| POST | `/api/grades/assessments/:id/submit` | `grades.write` | notes / modifier | protégée |
| POST | `/api/grades/assessments/:id/validate` | `grades.validate`, `grades.write` | notes / validate ; notes / modifier | protégée |
| GET | `/api/grades/class/:id/periods` | `grades.read` | notes / voir | protégée |
| POST | `/api/grades/class/:id/periods/:p/lock` | `grades.validate` | notes / validate | protégée |
| POST | `/api/grades/class/:id/periods/:p/unlock` | `grades.validate` | notes / validate | protégée |
| GET | `/api/grades/class/:id/results` | `grades.read` | notes / voir | protégée |
| GET | `/api/grades/config` | `grades.read` | notes / voir | protégée |
| PUT | `/api/grades/config` | `grades.validate` | notes / validate | protégée |
| GET | `/api/grades/students/:id/results` | `grades.read` | notes / voir | protégée |
| GET | `/api/health` | — | — | publique |
| PUT | `/api/hr/contracts/:id/end` | `payroll.update` | payroll / update | protégée |
| GET | `/api/hr/employees` | `hr.read` | hr / voir | protégée |
| POST | `/api/hr/employees` | `hr.create` | hr / create | protégée |
| GET | `/api/hr/employees/:id` | `hr.read` | hr / voir | protégée |
| PUT | `/api/hr/employees/:id` | `hr.update` | hr / update | protégée |
| GET | `/api/hr/employees/:id/components` | `payroll.read` | payroll / voir | protégée |
| PUT | `/api/hr/employees/:id/components` | `payroll.update` | payroll / update | protégée |
| POST | `/api/hr/employees/:id/contracts` | `payroll.create` | payroll / create | protégée |
| GET | `/api/hr/employees/:id/leave-balance` | `leaves.read` | leaves / voir | protégée |
| PUT | `/api/hr/employees/:id/status` | `hr.update` | hr / update | protégée |
| PUT | `/api/hr/employees/:id/user` | `hr.manage` | hr / administrer | protégée |
| POST | `/api/hr/employees/from-teacher/:tid` | `hr.create` | hr / create | protégée |
| GET | `/api/hr/holidays` | `leaves.read` | leaves / voir | protégée |
| POST | `/api/hr/holidays` | `leaves.update` | leaves / update | protégée |
| DELETE | `/api/hr/holidays/:day` | `leaves.update` | leaves / update | protégée |
| GET | `/api/hr/leave-requests` | `leaves.read` | leaves / voir | protégée |
| POST | `/api/hr/leave-requests` | `leaves.create` | leaves / create | protégée |
| PUT | `/api/hr/leave-requests/:id/cancel` | `leaves.update` | leaves / update | protégée |
| PUT | `/api/hr/leave-requests/:id/decision` | `leaves.validate` | leaves / validate | protégée |
| GET | `/api/hr/leave-types` | `leaves.read` | leaves / voir | protégée |
| POST | `/api/hr/leave-types` | `leaves.create` | leaves / create | protégée |
| PUT | `/api/hr/leave-types/:id` | `leaves.update` | leaves / update | protégée |
| GET | `/api/hr/me/leave-balance` | — | — | authentifié seul (par conception) : self-service : le dossier est celui rattaché au compte connecté (404 sinon), jamais un identifiant fourni (revue du 06/11/2026, D-J) |
| GET | `/api/hr/me/leave-requests` | — | — | authentifié seul (par conception) : self-service : uniquement les demandes du dossier rattaché au compte connecté |
| POST | `/api/hr/me/leave-requests` | — | — | authentifié seul (par conception) : self-service : demande pour le dossier rattaché au compte ; l'identifiant d'employé du corps est ignoré ; validée ensuite par une autre personne |
| GET | `/api/hr/me/payslips` | — | — | authentifié seul (par conception) : self-service : uniquement les bulletins des campagnes validées du dossier rattaché au compte connecté |
| GET | `/api/hr/payroll/components` | `payroll.read` | payroll / voir | protégée |
| POST | `/api/hr/payroll/components` | `payroll.create` | payroll / create | protégée |
| PUT | `/api/hr/payroll/components/:id` | `payroll.update` | payroll / update | protégée |
| GET | `/api/hr/payroll/payslips/:id` | `payroll.read` | payroll / voir | protégée |
| GET | `/api/hr/payroll/runs` | `payroll.read` | payroll / voir | protégée |
| POST | `/api/hr/payroll/runs` | `payroll.create` | payroll / create | protégée |
| GET | `/api/hr/payroll/runs/:id` | `payroll.read` | payroll / voir | protégée |
| POST | `/api/hr/payroll/runs/:id/calculate` | `payroll.create` | payroll / create | protégée |
| POST | `/api/hr/payroll/runs/:id/cancel` | `payroll.update` | payroll / update | protégée |
| GET | `/api/hr/payroll/runs/:id/export.csv` | `payroll.export` | payroll / export | protégée |
| POST | `/api/hr/payroll/runs/:id/validate` | `payroll.validate` | payroll / validate | protégée |
| GET | `/api/hr/settings` | `hr.read` | hr / voir | protégée |
| PUT | `/api/hr/settings` | `hr.manage` | hr / administrer | protégée |
| GET | `/api/library/books` | `library.read` | library / voir | protégée |
| POST | `/api/library/books` | `library.create` | library / create | protégée |
| DELETE | `/api/library/books/:id` | `library.delete` | library / delete | protégée |
| GET | `/api/library/books/:id` | `library.read` | library / voir | protégée |
| PUT | `/api/library/books/:id` | `library.update` | library / update | protégée |
| POST | `/api/library/books/:id/copies` | `library.create` | library / create | protégée |
| PUT | `/api/library/copies/:id` | `library.update` | library / update | protégée |
| GET | `/api/library/loans` | `library.read` | library / voir | protégée |
| POST | `/api/library/loans` | `library.create` | library / create | protégée |
| POST | `/api/library/loans/:id/lost` | `library.update` | library / update | protégée |
| POST | `/api/library/loans/:id/renew` | `library.update` | library / update | protégée |
| POST | `/api/library/loans/:id/return` | `library.update` | library / update | protégée |
| GET | `/api/library/penalties` | `library.read` | library / voir | protégée |
| PUT | `/api/library/penalties/:id/pay` | `library.read` | library / voir | protégée |
| GET | `/api/library/reservations` | `library.read` | library / voir | protégée |
| POST | `/api/library/reservations` | `library.create` | library / create | protégée |
| DELETE | `/api/library/reservations/:id` | `library.update` | library / update | protégée |
| GET | `/api/library/settings` | `library.read` | library / voir | protégée |
| PUT | `/api/library/settings` | `library.manage` | library / administrer | protégée |
| GET | `/api/library/stats` | `library.read` | library / voir | protégée |
| GET | `/api/lms/assignments/:id` | `lms_assignments.read` | lms_assignments / voir | protégée |
| PUT | `/api/lms/assignments/:id` | `lms_assignments.update` | lms_assignments / update | protégée |
| PUT | `/api/lms/assignments/:id/status` | `lms_assignments.update` | lms_assignments / update | protégée |
| GET | `/api/lms/assignments/:id/submissions` | `lms_assignments.read` | lms_assignments / voir | protégée |
| POST | `/api/lms/assignments/:id/submit` | `lms_assignments.create` | lms_assignments / create | protégée |
| PUT | `/api/lms/attempts/:id` | `lms_quizzes.create` | lms_quizzes / create | protégée |
| GET | `/api/lms/courses` | `lms_courses.read` | lms_courses / voir | protégée |
| POST | `/api/lms/courses` | `lms_courses.create` | lms_courses / create | protégée |
| GET | `/api/lms/courses/:id` | `lms_courses.read` | lms_courses / voir | protégée |
| PUT | `/api/lms/courses/:id` | `lms_courses.update` | lms_courses / update | protégée |
| POST | `/api/lms/courses/:id/assignments` | `lms_assignments.create` | lms_assignments / create | protégée |
| POST | `/api/lms/courses/:id/items` | `lms_courses.update` | lms_courses / update | protégée |
| GET | `/api/lms/courses/:id/progress` | `lms_courses.read` | lms_courses / voir | protégée |
| POST | `/api/lms/courses/:id/quizzes` | `lms_quizzes.create` | lms_quizzes / create | protégée |
| PUT | `/api/lms/courses/:id/status` | `lms_courses.update` | lms_courses / update | protégée |
| DELETE | `/api/lms/items/:id` | `lms_courses.update` | lms_courses / update | protégée |
| PUT | `/api/lms/items/:id` | `lms_courses.update` | lms_courses / update | protégée |
| DELETE | `/api/lms/items/:id/done` | `lms_courses.read` | lms_courses / voir | protégée |
| POST | `/api/lms/items/:id/done` | `lms_courses.read` | lms_courses / voir | protégée |
| PUT | `/api/lms/items/:id/status` | `lms_courses.update` | lms_courses / update | protégée |
| GET | `/api/lms/quizzes/:id` | `lms_quizzes.read` | lms_quizzes / voir | protégée |
| PUT | `/api/lms/quizzes/:id` | `lms_quizzes.update` | lms_quizzes / update | protégée |
| POST | `/api/lms/quizzes/:id/attempts` | `lms_quizzes.create` | lms_quizzes / create | protégée |
| GET | `/api/lms/quizzes/:id/results` | `lms_quizzes.read` | lms_quizzes / voir | protégée |
| PUT | `/api/lms/quizzes/:id/status` | `lms_quizzes.update` | lms_quizzes / update | protégée |
| PUT | `/api/lms/submissions/:id/grade` | `lms_assignments.update` | lms_assignments / update | protégée |
| GET | `/api/meetings` | `meetings.read` | meetings / voir | protégée |
| POST | `/api/meetings` | `meetings.create` | meetings / create | protégée |
| GET | `/api/meetings/:id` | `meetings.read` | meetings / voir | protégée |
| PUT | `/api/meetings/:id` | `meetings.update` | meetings / update | protégée |
| PUT | `/api/meetings/:id/attendance` | `meetings.update` | meetings / update | protégée |
| POST | `/api/meetings/:id/decisions` | `meetings.update` | meetings / update | protégée |
| PUT | `/api/meetings/:id/minutes` | `meetings.update` | meetings / update | protégée |
| PUT | `/api/meetings/:id/respond` | `meetings.read` | meetings / voir | protégée |
| PUT | `/api/meetings/:id/status` | `meetings.update` | meetings / update | protégée |
| PUT | `/api/meetings/decisions/:id` | `meetings.update` | meetings / update | protégée |
| DELETE | `/api/messaging/attachments/:id` | `messaging.create` | messaging / create | protégée |
| GET | `/api/messaging/conversations` | `messaging.read` | messaging / voir | protégée |
| POST | `/api/messaging/conversations` | `messaging.create` | messaging / create | protégée |
| POST | `/api/messaging/conversations/:id/attachments` | `messaging.create` | messaging / create | protégée |
| GET | `/api/messaging/conversations/:id/media` | `messaging.read` | messaging / voir | protégée |
| POST | `/api/messaging/conversations/:id/members` | `messaging.create` | messaging / create | protégée |
| DELETE | `/api/messaging/conversations/:id/members/:uid` | `messaging.create` | messaging / create | protégée |
| GET | `/api/messaging/conversations/:id/messages` | `messaging.read` | messaging / voir | protégée |
| POST | `/api/messaging/conversations/:id/messages` | `messaging.create` | messaging / create | protégée |
| POST | `/api/messaging/conversations/:id/read` | `messaging.read` | messaging / voir | protégée |
| GET | `/api/messaging/features` | `messaging.read` | messaging / voir | protégée |
| GET | `/api/messaging/messages/:id/receipts` | `messaging.read` | messaging / voir | protégée |
| GET | `/api/messaging/presence` | `messaging.read` | messaging / voir | protégée |
| GET | `/api/messaging/users` | `messaging.read` | messaging / voir | protégée |
| POST | `/api/messaging/ws-ticket` | `messaging.read` | messaging / voir | protégée |
| GET | `/api/notifications` | — | — | authentifié seul (par conception) : filtrées par utilisateur et par rôle dans la requête |
| PUT | `/api/notifications/:id/read` | — | — | authentifié seul (par conception) : vérifie que la notification est adressée à l'utilisateur ou à son rôle ; l'état lu est propre à l'utilisateur |
| GET | `/api/notifications/center` | — | — | authentifié seul (par conception) : chaque tâche n'est calculée que si l'utilisateur détient le droit correspondant ; messages et notifications limités à l'utilisateur |
| PUT | `/api/notifications/read-all` | — | — | authentifié seul (par conception) : n'agit que sur les notifications de l'utilisateur connecté |
| GET | `/api/parents` | `parents.read` | parents / voir | protégée |
| POST | `/api/parents` | `parents.write`, `parents.read` | parents / modifier ; parents / voir | protégée |
| DELETE | `/api/parents/:id` | `parents.write` | parents / modifier | protégée |
| GET | `/api/parents/:id` | `student.finance`, `users.manage` | finance / voir (périmètre élève) ; utilisateurs / administrer | protégée |
| PUT | `/api/parents/:id` | `parents.write` | parents / modifier | protégée |
| POST | `/api/parents/:id/account` | `users.manage` | utilisateurs / administrer | protégée |
| POST | `/api/parents/:id/children` | `parents.write` | parents / modifier | protégée |
| DELETE | `/api/parents/:id/children/:sid` | `parents.write` | parents / modifier | protégée |
| GET | `/api/parents/options` | `students.write` | eleves / modifier | protégée |
| GET | `/api/payments` | `finance.read` | finance / voir | protégée |
| POST | `/api/payments` | `finance.write` | finance / modifier | protégée |
| PUT | `/api/payments/:id/cancel` | `finance.cancel`, `finance.write`, `student.finance` | finance / annuler ; finance / modifier ; finance / voir (périmètre élève) | protégée |
| POST | `/api/payments/:id/cancel-request` | `finance.write` | finance / modifier | protégée |
| GET | `/api/payments/:id/receipt` | `finance.write`, `student.finance` | finance / modifier ; finance / voir (périmètre élève) | protégée |
| GET | `/api/payments/cancel-requests` | `finance.read` | finance / voir | protégée |
| POST | `/api/payments/cancel-requests/:rid/approve` | `finance.cancel` | finance / annuler | protégée |
| POST | `/api/payments/cancel-requests/:rid/reject` | `finance.cancel` | finance / annuler | protégée |
| GET | `/api/payments/debts` | `finance.read` | finance / voir | protégée |
| GET | `/api/payments/methods` | `finance.write` | finance / modifier | protégée |
| GET | `/api/reports` | `reports.read` | rapports / voir | protégée |
| GET | `/api/reports/:id` | `reports.read` | rapports / voir | protégée |
| GET | `/api/reports/:id/export` | `reports.read` | rapports / voir | protégée |
| GET | `/api/role-changes` | `users.manage` | utilisateurs / administrer | protégée |
| GET | `/api/roles` | `users.manage` | utilisateurs / administrer | protégée |
| PUT | `/api/roles/:id/permissions` | `users.manage` | utilisateurs / administrer | protégée |
| GET | `/api/school-years` | `classes.read` | classes / voir | protégée |
| POST | `/api/school-years` | `classes.write` | classes / modifier | protégée |
| PUT | `/api/school-years/:id/current` | `classes.write` | classes / modifier | protégée |
| GET | `/api/settings` | — | — | authentifié seul (par conception) : identité publique de l'école (nom, adresse, téléphone) ; l'écriture exige un droit |
| PUT | `/api/settings` | `users.manage` | utilisateurs / administrer | protégée |
| PUT | `/api/settings/banner` | `users.manage` | utilisateurs / administrer | protégée |
| DELETE | `/api/settings/banner-image` | `users.manage` | utilisateurs / administrer | protégée |
| GET | `/api/settings/banner-image` | — | — | authentifié seul (par conception) : image de bannière de l'établissement, non confidentielle ; type vérifié à l'écriture, servie avec nosniff ; l'écriture exige users.manage |
| PUT | `/api/settings/banner-image` | `users.manage` | utilisateurs / administrer | protégée |
| GET | `/api/settings/logo` | — | — | authentifié seul (par conception) : logo de l'établissement, non confidentiel (affiché dans la bannière à tout compte connecté) ; l'écriture exige users.manage |
| PUT | `/api/settings/logo` | `users.manage` | utilisateurs / administrer | protégée |
| GET | `/api/setup` | `settings.manage` | settings / administrer | protégée |
| GET | `/api/setup/:code` | `settings.manage` | settings / administrer | protégée |
| PUT | `/api/setup/:code` | `settings.manage` | settings / administrer | protégée |
| POST | `/api/setup/:code/skip` | `settings.manage` | settings / administrer | protégée |
| POST | `/api/setup/complete` | `settings.manage` | settings / administrer | protégée |
| GET | `/api/stock/alerts` | `stock.read` | stock / voir | protégée |
| GET | `/api/stock/inventories` | `stock.read` | stock / voir | protégée |
| POST | `/api/stock/inventories` | `stock.create` | stock / create | protégée |
| GET | `/api/stock/inventories/:id` | `stock.read` | stock / voir | protégée |
| POST | `/api/stock/inventories/:id/close` | `stock.update` | stock / update | protégée |
| PUT | `/api/stock/inventories/:id/lines` | `stock.update` | stock / update | protégée |
| GET | `/api/stock/items` | `stock.read` | stock / voir | protégée |
| POST | `/api/stock/items` | `stock.create` | stock / create | protégée |
| DELETE | `/api/stock/items/:id` | `stock.delete` | stock / delete | protégée |
| PUT | `/api/stock/items/:id` | `stock.update` | stock / update | protégée |
| GET | `/api/stock/items/:id/movements` | `stock.read` | stock / voir | protégée |
| POST | `/api/stock/items/:id/movements` | `stock.create`, `stock.update` | stock / create ; stock / update | protégée |
| GET | `/api/stock/valuation` | `stock.read` | stock / voir | protégée |
| GET | `/api/students` | `students.read` | eleves / voir | protégée |
| POST | `/api/students` | `students.write` | eleves / modifier | protégée |
| DELETE | `/api/students/:id` | `students.write` | eleves / modifier | protégée |
| GET | `/api/students/:id` | `students.read` | eleves / voir | protégée |
| PUT | `/api/students/:id` | `students.write` | eleves / modifier | protégée |
| POST | `/api/students/:id/account` | `users.manage` | utilisateurs / administrer | protégée |
| GET | `/api/students/:id/card` | `students.read` | eleves / voir | protégée |
| GET | `/api/students/:id/card.svg` | `students.read` | eleves / voir | protégée |
| PUT | `/api/students/:id/class` | `students.write` | eleves / modifier | protégée |
| POST | `/api/students/:id/parents` | `students.write` | eleves / modifier | protégée |
| DELETE | `/api/students/:id/parents/:pid` | `students.write` | eleves / modifier | protégée |
| GET | `/api/students/:id/photo` | `students.read` | eleves / voir | protégée |
| PUT | `/api/students/:id/photo` | `students.write` | eleves / modifier | protégée |
| POST | `/api/students/import` | `students.write` | eleves / modifier | protégée |
| GET | `/api/subjects` | `classes.read` | classes / voir | protégée |
| POST | `/api/subjects` | `classes.write` | classes / modifier | protégée |
| DELETE | `/api/subjects/:id` | `classes.write` | classes / modifier | protégée |
| GET | `/api/subjects/:id` | `classes.read` | classes / voir | protégée |
| PUT | `/api/subjects/:id` | `classes.write` | classes / modifier | protégée |
| GET | `/api/subjects/:id/programs` | `subjects.read` | subjects / voir | protégée |
| POST | `/api/subjects/:id/programs` | `subjects.create` | subjects / create | protégée |
| DELETE | `/api/subjects/:id/programs/:pid` | `subjects.update` | subjects / update | protégée |
| PUT | `/api/subjects/:id/programs/:pid` | `subjects.update` | subjects / update | protégée |
| GET | `/api/teachers` | `teachers.read` | enseignants / voir | protégée |
| POST | `/api/teachers` | `teachers.write` | enseignants / modifier | protégée |
| DELETE | `/api/teachers/:id` | `teachers.write` | enseignants / modifier | protégée |
| GET | `/api/teachers/:id` | `teachers.read` | enseignants / voir | protégée |
| PUT | `/api/teachers/:id` | `teachers.write` | enseignants / modifier | protégée |
| POST | `/api/teachers/:id/experience` | `teachers.write` | enseignants / modifier | protégée |
| DELETE | `/api/teachers/:id/experience/:eid` | `teachers.write` | enseignants / modifier | protégée |
| GET | `/api/teachers/:id/history` | `teachers.read` | enseignants / voir | protégée |
| GET | `/api/teachers/options` | `classes.read` | classes / voir | protégée |
| GET | `/api/tickets` | `tickets.read` | tickets / voir | protégée |
| POST | `/api/tickets` | `tickets.create` | tickets / create | protégée |
| GET | `/api/tickets/:id` | `tickets.read` | tickets / voir | protégée |
| PUT | `/api/tickets/:id/assign` | `tickets.validate` | tickets / validate | protégée |
| POST | `/api/tickets/:id/comments` | `tickets.create` | tickets / create | protégée |
| PUT | `/api/tickets/:id/status` | `tickets.create` | tickets / create | protégée |
| GET | `/api/timetable/availability/:teacherId` | `timetable.read` | timetable / voir | protégée |
| PUT | `/api/timetable/availability/:teacherId` | `timetable.update` | timetable / update | protégée |
| GET | `/api/timetable/conflicts` | `timetable.read` | timetable / voir | protégée |
| GET | `/api/timetable/entries` | `timetable.read` | timetable / voir | protégée |
| POST | `/api/timetable/entries` | `timetable.create` | timetable / create | protégée |
| DELETE | `/api/timetable/entries/:id` | `timetable.delete`, `timetable.validate` | timetable / delete ; timetable / validate | protégée |
| PUT | `/api/timetable/entries/:id` | `timetable.update`, `timetable.validate` | timetable / update ; timetable / validate | protégée |
| POST | `/api/timetable/generate` | `timetable.create` | timetable / create | protégée |
| GET | `/api/timetable/slots` | `timetable.read` | timetable / voir | protégée |
| PUT | `/api/timetable/slots` | `timetable.update` | timetable / update | protégée |
| POST | `/api/timetable/validate` | `timetable.validate` | timetable / validate | protégée |
| GET | `/api/transport/alerts` | `transport.read` | transport / voir | protégée |
| POST | `/api/transport/assignments/:id/end` | `transport.update` | transport / update | protégée |
| GET | `/api/transport/drivers` | `transport.read` | transport / voir | protégée |
| POST | `/api/transport/drivers` | `transport.create` | transport / create | protégée |
| PUT | `/api/transport/drivers/:id` | `transport.update` | transport / update | protégée |
| GET | `/api/transport/routes` | `transport.read` | transport / voir | protégée |
| POST | `/api/transport/routes` | `transport.create` | transport / create | protégée |
| PUT | `/api/transport/routes/:id` | `transport.update` | transport / update | protégée |
| POST | `/api/transport/routes/:id/assign` | `transport.update` | transport / update | protégée |
| GET | `/api/transport/routes/:id/manifest` | `transport.read` | transport / voir | protégée |
| POST | `/api/transport/routes/:id/stops` | `transport.update` | transport / update | protégée |
| DELETE | `/api/transport/routes/:id/stops/:sid` | `transport.delete` | transport / delete | protégée |
| GET | `/api/transport/vehicles` | `transport.read` | transport / voir | protégée |
| POST | `/api/transport/vehicles` | `transport.create` | transport / create | protégée |
| PUT | `/api/transport/vehicles/:id` | `transport.update` | transport / update | protégée |
| GET | `/api/users` | `users.manage` | utilisateurs / administrer | protégée |
| POST | `/api/users` | `users.manage` | utilisateurs / administrer | protégée |
| PUT | `/api/users/:id` | `users.manage` | utilisateurs / administrer | protégée |
| PUT | `/api/users/:id/password` | `users.manage` | utilisateurs / administrer | protégée |
| GET | `/api/verify/bulletin/:slug/:code` | — | — | publique |
| GET | `/api/verify/student/:slug/:matricule/:sig` | — | — | publique |

## Routes à examiner à la main (0)

Aucune.

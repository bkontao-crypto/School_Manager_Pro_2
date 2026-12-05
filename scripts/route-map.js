// Cartographie « route API -> permission -> module -> action » (Phase 0, étape 3).
// Analyse statique : lit server/index.js (points de montage) et server/routes/*.js. N'exécute rien.
// Usage : node scripts/route-map.js            -> écrit docs/CARTOGRAPHIE_ROUTES.md et docs/cartographie-routes.json
//         node scripts/route-map.js --check    -> échoue (code 1) si une route n'a ni permission ni contrôle explicite
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const index = fs.readFileSync(path.join(root, 'server/index.js'), 'utf8');

// Points de montage : app.use('/api/xxx', require('./routes/yyy'))
const mounts = {};
for (const m of index.matchAll(/app\.use\('([^']+)',\s*require\('\.\/routes\/([\w-]+)'\)\)/g)) mounts[m[2]] = m[1];

// Conversion proposée des 25 codes actuels en couples module/action (base de la Phase 1)
const ACTION = { read: 'voir', write: 'modifier', cancel: 'annuler', manage: 'administrer', generate: 'imprimer' };
const MODULE = {
  students: 'eleves', classes: 'classes', finance: 'finance', 'student.finance': 'finance', reports: 'rapports',
  users: 'utilisateurs', audit: 'audit', dashboard: 'tableau_de_bord', teachers: 'enseignants', grades: 'notes',
  bulletins: 'bulletins', attendance: 'presence', discipline: 'discipline', parents: 'parents', backup: 'sauvegarde',
};
const toModuleAction = code => {
  if (code === 'student.finance') return { module: 'finance', action: 'voir (périmètre élève)' };
  const [m, a] = code.split('.');
  return { module: MODULE[m] || m, action: ACTION[a] || a };
};

// Routes volontairement accessibles à tout compte authentifié (revue manuelle du 26/10/2026)
const AUTH_ONLY = {
  'PUT /api/auth/password': 'change le mot de passe du compte connecté (vérifie l\'ancien mot de passe)',
  'GET /api/notifications': 'filtrées par utilisateur et par rôle dans la requête',
  'PUT /api/notifications/read-all': 'n\'agit que sur les notifications de l\'utilisateur connecté',
  'PUT /api/notifications/:id/read': 'vérifie que la notification est adressée à l\'utilisateur ou à son rôle ; l\'état lu est propre à l\'utilisateur',
  'GET /api/notifications/center': 'chaque tâche n\'est calculée que si l\'utilisateur détient le droit correspondant ; messages et notifications limités à l\'utilisateur',
  'GET /api/settings/logo': 'logo de l\'établissement, non confidentiel (affiché dans la bannière à tout compte connecté) ; l\'écriture exige users.manage',
  'GET /api/settings/banner-image': 'image de bannière de l\'établissement, non confidentielle ; type vérifié à l\'écriture, servie avec nosniff ; l\'écriture exige users.manage',
  'GET /api/hr/me/leave-balance': 'self-service : le dossier est celui rattaché au compte connecté (404 sinon), jamais un identifiant fourni (revue du 06/11/2026, D-J)',
  'GET /api/hr/me/leave-requests': 'self-service : uniquement les demandes du dossier rattaché au compte connecté',
  'POST /api/hr/me/leave-requests': 'self-service : demande pour le dossier rattaché au compte ; l\'identifiant d\'employé du corps est ignoré ; validée ensuite par une autre personne',
  'GET /api/hr/me/payslips': 'self-service : uniquement les bulletins des campagnes validées du dossier rattaché au compte connecté',
  'GET /api/settings': 'identité publique de l\'école (nom, adresse, téléphone) ; l\'écriture exige un droit',
};
const rows = [];
const routesDir = path.join(root, 'server/routes');
// superadmin.js : API de la plateforme, autre domaine d'authentification (jetons Superadmin, sans permissions de client) ; couverte par tests/superadmin-http.test.js
for (const file of fs.readdirSync(routesDir).filter(f => f.endsWith('.js') && f !== 'superadmin.js').sort()) {
  const name = file.replace('.js', '');
  const src = fs.readFileSync(path.join(routesDir, file), 'utf8');
  const mount = mounts[name] || '(non monté)';
  // Chaque déclaration r.get('/x', ...) ; on lit jusqu'au premier « => » ou « function » du gestionnaire
  // Garde appliquée à tout le routeur : r.use(can('x'))
  const routerGuards = [...src.matchAll(/\br\.use\(\s*can\('([\w.]+)'\)\s*\)/g)].map(x => x[1]);
  const re = /\br\.(get|post|put|patch|delete)\(\s*(['"`])([^'"`]*)\2\s*,([\s\S]{0,400}?)(?:\(req|\(q,|async\s*\(|function)/g;
  for (const m of src.matchAll(re)) {
    const guards = [...m[4].matchAll(/can\('([\w.]+)'\)/g)].map(x => x[1]);
    // Contrôles explicites dans le corps du gestionnaire (perms.has, canAccessStudent, deny, role)
    const body = src.slice(m.index + m[0].length, m.index + m[0].length + 900);
    const inline = [...body.matchAll(/perms\.has\('([\w.]+)'\)/g)].map(x => x[1]);
    const scope = /canAccessStudent|scopeSql|\.role===|parent_id|teacher_id/.test(body);
    const full = (mount + (m[3] === '/' ? '' : m[3])).replace(/\/+$/, '') || '/';
    rows.push({
      method: m[1].toUpperCase(), path: full, file, guards: [...routerGuards, ...guards],
      inline: [...new Set(inline)], scope, public: full === '/api/auth/login' || full.startsWith('/api/verify/') || full.startsWith('/api/files/'),
    });
  }
}
// Routes montées directement dans index.js
rows.push({ method: 'GET', path: '/api/health', file: 'index.js', guards: [], inline: [], scope: false, public: true });

for (const r of rows) {
  const codes = [...r.guards, ...r.inline];
  r.codes = codes;
  r.mapped = codes.map(c => ({ code: c, ...toModuleAction(c) }));
  r.status = AUTH_ONLY[r.method + ' ' + r.path] ? 'authentifié seul (par conception) : ' + AUTH_ONLY[r.method + ' ' + r.path] : r.public ? 'publique' : codes.length ? 'protégée' : r.scope ? 'contrôle interne' : 'AUCUN CONTRÔLE SPÉCIFIQUE (authentification seule)';
}
rows.sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));

fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
fs.writeFileSync(path.join(root, 'docs/cartographie-routes.json'), JSON.stringify(rows, null, 1));
const esc = s => String(s).replace(/\|/g, '\\|');
let md = `# Cartographie « route API → permission → module → action »\n\n` +
  `Générée par \`node scripts/route-map.js\` (analyse statique de \`server/routes/*.js\`). Base de travail de la Phase 1 : chaque ligne devra être rattachée à un couple module/action, à la chaîne de middleware (identité, organisation, licence, droit, périmètre) et à un test d'appel direct.\n\n` +
  `**${rows.length} routes recensées.** Statuts : *protégée* = au moins un code de permission ; *contrôle interne* = vérification de périmètre dans le gestionnaire ; *AUCUN CONTRÔLE SPÉCIFIQUE* = à examiner à la main (peut être légitime, par exemple « mon compte »).\n\n` +
  `| Méthode | Route | Permission(s) actuelle(s) | Module / action proposés | Statut |\n|---|---|---|---|---|\n`;
for (const r of rows) md += `| ${r.method} | \`${esc(r.path)}\` | ${r.codes.map(c => '`' + c + '`').join(', ') || '—'} | ${r.mapped.map(x => `${x.module} / ${x.action}`).join(' ; ') || '—'} | ${r.status} |\n`;
const unk = rows.filter(r => r.status.startsWith('AUCUN'));
md += `\n## Routes à examiner à la main (${unk.length})\n\n` + (unk.map(r => `- ${r.method} \`${r.path}\` (${r.file})`).join('\n') || 'Aucune.') + '\n';
fs.writeFileSync(path.join(root, 'docs/CARTOGRAPHIE_ROUTES.md'), md);
console.log(`${rows.length} routes recensées ; ${unk.length} à examiner à la main.`);
if (process.argv.includes('--check') && unk.length) { unk.forEach(r => console.log('  ? ' + r.method + ' ' + r.path)); process.exit(1); }

// Crée le premier superadmin : node scripts/create-superadmin.js email "Nom complet" "motdepasse (12+ caractères)"
const [email, name, pw] = process.argv.slice(2);
if (!email || !name || !pw) { console.error('Usage : node scripts/create-superadmin.js email "Nom" "motdepasse"'); process.exit(1); }
require('../server/services/platform-instance').get().then(async (p) => { await p.createSuperadmin({ email, full_name: name, password: pw }); console.log('Superadmin créé : ' + email); await p.close(); }).catch((e) => { console.error(e.message); process.exit(1); });

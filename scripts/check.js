// Vérification de l’installation PostgreSQL avant mise en production : npm run check.
const fs=require('node:fs'),path=require('node:path');
const R=[];const add=(ok,msg,warn=false)=>R.push([ok?'OK ':warn?'⚠  ':'KO ',msg,ok||warn?0:1]);
const major=+process.versions.node.split('.')[0];add(major>=20,`Node.js ${process.versions.node} (20 ou plus requis)`);
add(!!(process.env.DATABASE_URL||process.env.PGHOST||process.env.PGHOSTADDR), 'Configuration PostgreSQL (DATABASE_URL ou PGHOST)', false);
add(!!process.env.JWT_SECRET,'JWT_SECRET défini dans l’environnement',true);
const up=path.join(__dirname,'../uploads');try{fs.mkdirSync(up,{recursive:true});fs.accessSync(up,fs.constants.W_OK);add(true,'Dossier uploads accessible en écriture');}catch{add(false,'Dossier uploads inaccessible');}
add(fs.existsSync(path.join(__dirname,'../client/dist/index.html')),'Interface web construite (client/dist) — sinon lancez npm run build',true);
(async()=>{try{const db=require('../database/pg');const ok=await db.health();add(ok,ok?'Connexion PostgreSQL réussie':'PostgreSQL inaccessible');if(ok){const n=await db.get('SELECT COUNT(*)::int n FROM users WHERE active=1');add(n.n>0,`${n.n} compte(s) utilisateur actif(s)`);const admin=await db.get("SELECT 1 FROM users u JOIN roles r ON r.id=u.role_id WHERE r.name='administrateur' AND u.active=1");add(!!admin,'Au moins un administrateur actif');}await db.close();}catch(e){add(false,'Connexion PostgreSQL : '+e.message);}
R.forEach(r=>console.log(r[0]+r[1]));const bad=R.filter(r=>r[2]).length;console.log(bad?`\n${bad} problème(s) bloquant(s)`:'\nVérification terminée. Contrôlez les avertissements avant la mise en production.');process.exit(bad?1:0);})();

// Chargement minimal du fichier .env (sans dépendance). Les variables déjà définies dans l'environnement restent prioritaires.
const fs=require('fs'),path=require('path');
const f=path.join(__dirname,'..','.env');
if(fs.existsSync(f))for(const line of fs.readFileSync(f,'utf8').split(/\r?\n/)){const m=line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);if(m&&!line.trim().startsWith('#')&&!(m[1] in process.env))process.env[m[1]]=m[2].replace(/^["']|["']$/g,'');}
exports.PROD=process.env.NODE_ENV==='production';
exports.VERSION=require('../package.json').version;

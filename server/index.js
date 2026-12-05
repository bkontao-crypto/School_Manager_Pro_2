require('./config');
const fs=require('fs'),path=require('path'),express=require('express'),e=require('./middleware/errors'),{PROD,VERSION}=require('./config'),db=require('../database/pg');
const app=express();app.disable&&app.disable('x-powered-by');app.set&&app.set('trust proxy',process.env.TRUST_PROXY==='1');
// ---- en-têtes de sécurité (+ pas de cache pour l'API)
app.use((req,res,next)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Permissions-Policy','geolocation=(), microphone=(), camera=()');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; font-src 'self'");if(req.url.startsWith('/api'))res.setHeader('Cache-Control','no-store');next();});
// ---- limitation de débit globale par adresse IP (protection contre les abus) ; la connexion a sa propre limitation
const hits=new Map(),LIMIT=+process.env.RATE_LIMIT_PER_MIN||1200;setInterval(()=>hits.clear(),60000).unref();
app.use('/api',(req,res,next)=>{const k=req.ip,n=(hits.get(k)||0)+1;hits.set(k,n);if(n>LIMIT)return res.status(429).json({error:'Trop de requêtes, réessayez dans une minute'});next();});
// ---- journal des requêtes lentes (> 1 s) et des erreurs serveur
app.use((req,res,next)=>{const t=Date.now();res.on('finish',()=>{const ms=Date.now()-t;if(req.url.startsWith('/api')&&(ms>1000||res.statusCode>=500))console.warn(`[${new Date().toISOString()}] ${req.method} ${req.url.split('?')[0]} -> ${res.statusCode} en ${ms} ms`);});next();});
// ---- invalidation du cache après toute écriture réussie
app.use((req,res,next)=>{if(req.method!=='GET'&&req.method!=='HEAD')res.on('finish',()=>{if(res.statusCode<400)require('./services/cache').bump(req.originalUrl||req.url);});next();});
app.use(express.json({limit:'1mb'}));
app.get('/api/health',async(q,s)=>{const ok=await db.health();s.status(ok?200:503).json({ok,database:'postgresql',version:VERSION,uptime:Math.round(process.uptime())});});
app.use('/api/verify',require('./routes/verify'));
app.use('/api/files',require('./routes/files'));
app.use('/api',require('./middleware/tenant').tenantContext(()=>require('./services/platform-instance').get()));
app.use('/api/auth',require('./routes/auth'));
app.use('/api/superadmin',require('./routes/superadmin'));
app.use('/api',require('./middleware/auth').authenticate);
app.use('/api',require('./routes/admin'));
app.use('/api/students',require('./routes/student-extras'));
app.use('/api/students',require('./routes/students'));
app.use('/api/payments',require('./routes/payment-cancellations'));
app.use('/api/payments',require('./routes/payments'));
app.use('/api/cash',require('./routes/cash'));
app.use('/api/expenses',require('./routes/expenses'));
app.use('/api/budgets',require('./routes/budgets'));
app.use('/api/stock',require('./routes/stock'));
app.use('/api/equipment',require('./routes/equipment'));
app.use('/api/transport',require('./routes/transport'));
app.use('/api/messaging',require('./routes/messaging'));
app.use('/api/finance',require('./routes/finance'));
app.use('/api/dashboard',require('./routes/dashboard'));
app.use('/api/ai',require('./routes/ai'));
app.use('/api/classes',require('./routes/classes'));
app.use('/api/enrollments',require('./routes/enrollments'));
app.use('/api/school-years',require('./routes/years'));
app.use('/api/teachers',require('./routes/teachers'));
app.use('/api/grades',require('./routes/grades'));
app.use('/api/bulletins',require('./routes/bulletins'));
app.use('/api/settings',require('./routes/settings'));
app.use('/api/setup',require('./routes/setup'));
app.use('/api/attendance',require('./routes/attendance-extras'));
app.use('/api/attendance',require('./routes/attendance'));
app.use('/api/discipline',require('./routes/discipline'));
app.use('/api/notifications',require('./routes/notifications'));
app.use('/api/lms',require('./routes/lms'));
app.use('/api/library',require('./routes/library'));
app.use('/api/hr',require('./routes/hr'));
app.use('/api/canteen',require('./routes/canteen'));
app.use('/api/tickets',require('./routes/tickets'));
app.use('/api/meetings',require('./routes/meetings'));
app.use('/api/parents',require('./routes/parents'));
app.use('/api/reports',require('./routes/reports'));
app.use('/api/backups',require('./routes/backups'));
app.use('/api/subjects',require('./routes/subjects'));
app.use('/api/class-subjects',require('./routes/assignments'));
app.use('/api/timetable',require('./routes/timetable'));
// ---- interface web (build du client) servie par le même serveur : un seul processus, un seul port
const dist=process.env.CLIENT_DIST||path.join(__dirname,'../client/dist');
if(express.static&&fs.existsSync(path.join(dist,'index.html'))){
 app.use(express.static(dist,{index:false,setHeaders:(res,p)=>res.setHeader('Cache-Control',/[\\/]assets[\\/]/.test(p)?'public, max-age=31536000, immutable':'no-cache')}));
 app.get(/^\/(?!api(\/|$)).*/,(req,res)=>{res.setHeader('Cache-Control','no-cache');res.sendFile(path.join(dist,'index.html'));});
}
app.use('/api',e.notFound);app.use(e.notFound);app.use(e.handler);
const port=process.env.PORT||3000;
const srv=app.listen(port,()=>{console.log(`School Manager Pro ${VERSION} démarré sur le port ${port} (${PROD?'production':'développement'})`);console.log('Base de données : PostgreSQL.');});
// ---- messagerie temps réel (WebSocket) : /ws?ticket=… ; le ticket est obtenu via POST /api/messaging/ws-ticket
{const rt=require('./services/realtime'),MS=require('./services/messaging'),W=require('./services/ws'),safe=p=>Promise.resolve(p).catch(e=>console.error('WebSocket :',e.message));
 W.attach(srv,{path:'/ws',authenticate:async t=>rt.consumeTicket(String(t||'')),
  onOpen:async c=>{const{slug,userId}=c.ctx,first=rt.hub.add(c);c.send({type:'ready',user_id:userId});await safe(rt.within(slug,async()=>{MS.pushDelivered(slug,userId,await MS.markDelivered(db,userId));await MS.touchPresence(db,userId);if(first)await MS.broadcastPresence(db,slug,userId,true);}));},
  onMessage:async(c,o)=>{const{slug,userId}=c.ctx,cid=Number(o.conversation_id);if(o.type==='ping')return c.send({type:'pong'});
   if(!['read','typing'].includes(o.type)||!Number.isInteger(cid)||cid<1)return c.send({type:'error',error:'Message non pris en charge'});
   await rt.within(slug,async()=>{if(!await MS.isMember(db,cid,userId))return c.send({type:'error',error:'Accès refusé'});
    if(o.type==='read'){const rows=await db.tx(t=>MS.markRead(t,userId,cid,o.up_to?Number(o.up_to):null));MS.pushRead(slug,userId,cid,rows);}
    else rt.hub.sendMany(slug,(await MS.members(db,cid)).map(m=>m.user_id).filter(x=>x!==userId),{type:'typing',conversation_id:cid,user_id:userId});});},
  onClose:async c=>{const{slug,userId}=c.ctx;if(rt.hub.remove(c))await safe(rt.within(slug,async()=>{await MS.touchPresence(db,userId);await MS.broadcastPresence(db,slug,userId,false);}));}});
 srv.on('close',()=>rt.hub.closeAll());}
// ---- arrêt propre (pm2, systemd, Docker) : termine les requêtes en cours puis ferme la base
const stop=sig=>{console.log(`${sig} reçu : arrêt en cours…`);const t=setTimeout(()=>process.exit(1),8000);t.unref();require('./services/realtime').hub.closeAll();srv.close(async()=>{try{await db.close();}catch(e){console.error('Fermeture PostgreSQL :',e.message);}process.exit(0);});};
process.on('SIGTERM',()=>stop('SIGTERM'));process.on('SIGINT',()=>stop('SIGINT'));
process.on('unhandledRejection',r=>console.error('Promesse rejetée non gérée :',r));
process.on('uncaughtException',err=>{console.error('Erreur fatale :',err);process.exit(1);});

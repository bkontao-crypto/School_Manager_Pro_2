// Service plateforme (Phases 4-5) : superadmins, sessions opaques, clients, licences, packs. Isolation : un schéma PostgreSQL par client.
const crypto = require('crypto');
const { createDb } = require('../../database/pg');
const migrate = require('../../database/migrate.pg');
const path = require('path');
const { init } = require('../../database/init.pg');
const { hashPassword, verifyPassword } = require('./auth');
const L = require('./licence');
const F = require('./features'), C = require('./platform-calc');

const SESSION_TTL_S = 8 * 3600;           // D-F : session 8 h
const MAX_FAILS = 5, LOCK_MIN = 15;       // verrouillage des tentatives
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const err = (status, message, code) => Object.assign(new Error(message), { status, code });

const PLATFORM_MIGRATIONS = path.join(__dirname, '../../database/platform_migrations');

exports.createPlatform = ({ platformDb, tenantDbFactory = (schema) => createDb({ schema }) } = {}) => {
  const P = platformDb || createDb({ schema: 'platform' });
  const tenants = new Map();
  const tenantDb = (schema) => { if (!tenants.has(schema)) tenants.set(schema, tenantDbFactory(schema)); return tenants.get(schema); };
  const audit = (t, actor, action, target, detail, ip) => (t || P).run('INSERT INTO platform_audit(actor,action,target,detail,ip) VALUES(?,?,?,?::jsonb,?)', actor || null, action, target || null, JSON.stringify(detail || {}), ip || null);

  const api = {
    db: P, tenantDb,
    setup: async () => { await P.ensureSchema(); return migrate.run(P, { dir: PLATFORM_MIGRATIONS, log: () => {} }); },

    // ---- superadmins -------------------------------------------------------------------------------------
    createSuperadmin: async ({ email, full_name, password }) => {
      if (typeof password !== 'string' || password.length < 12) throw err(400, 'Mot de passe : 12 caractères minimum');
      const id = await P.insert('INSERT INTO superadmins(email,full_name,password_hash) VALUES(?,?,?)', String(email).toLowerCase(), full_name, hashPassword(password));
      await audit(null, 'system', 'superadmin créé', email);
      return id;
    },
    // Réponse identique pour compte inconnu, mauvais mot de passe ou compte verrouillé (A8 : pas de divulgation d'existence).
    login: async (email, password, ip) => {
      const generic = () => err(401, 'Identifiants invalides ou compte verrouillé', 'identifiants');
      const u = await P.get('SELECT * FROM superadmins WHERE email=? AND active=1', String(email || '').toLowerCase());
      if (!u) { verifyPassword(String(password || ''), 's1$00$00'); await audit(null, String(email), 'connexion échouée', null, { raison: 'inconnu' }, ip); throw generic(); }
      if (u.locked_until && new Date(u.locked_until) > new Date()) { await audit(null, u.email, 'connexion refusée', null, { raison: 'verrouillé' }, ip); throw generic(); }
      if (!verifyPassword(String(password || ''), u.password_hash)) {
        const n = u.failed_count + 1, lock = n >= MAX_FAILS;
        await P.run(`UPDATE superadmins SET failed_count=?,locked_until=${lock ? "now()+interval '" + LOCK_MIN + " minutes'" : 'locked_until'} WHERE id=?`, lock ? 0 : n, u.id);
        await audit(null, u.email, lock ? 'compte verrouillé' : 'connexion échouée', null, { n }, ip);
        throw generic();
      }
      await P.run('UPDATE superadmins SET failed_count=0,locked_until=NULL WHERE id=?', u.id);
      const token = crypto.randomBytes(32).toString('base64url');      // jeton opaque : seul son hachage est stocké (D-D)
      await P.run("INSERT INTO platform_sessions(token_hash,superadmin_id,expires_at) VALUES(?,?,now()+(?||' seconds')::interval)", sha(token), u.id, String(SESSION_TTL_S));
      await audit(null, u.email, 'connexion', null, {}, ip);
      return { token, expires_in: SESSION_TTL_S, user: { id: u.id, email: u.email, full_name: u.full_name } };
    },
    authenticate: async (token) => {
      if (!token) return null;
      return (await P.get('SELECT s.id session_id,u.id,u.email,u.full_name FROM platform_sessions s JOIN superadmins u ON u.id=s.superadmin_id WHERE s.token_hash=? AND s.revoked=0 AND s.expires_at>now() AND u.active=1', sha(token))) || null;
    },
    logout: async (token) => (await P.run('UPDATE platform_sessions SET revoked=1 WHERE token_hash=?', sha(token))).changes,

    // ---- packs (contenu à fournir : décision D-C ; ici seulement le mécanisme) -------------------------------
    createPack: ({ code, name, description = null, modules = [], quotas = {}, price_monthly = null, duration_days = null, features = {} }) => P.insert('INSERT INTO packs(code,name,description,modules,quotas,price_monthly,duration_days,features) VALUES(?,?,?,?::jsonb,?::jsonb,?,?,?::jsonb)', code, name, description, JSON.stringify(modules), JSON.stringify(quotas), price_monthly, duration_days, JSON.stringify(F.normalize(features))),
    // Attribution SANS rétroactivité : la licence reçoit une copie des modules/quotas ; modifier ensuite le pack ne touche pas les licences existantes.
    assignPack: async (tenantId, packId, actor) => {
      const pack = await P.get('SELECT * FROM packs WHERE id=?', packId); if (!pack) throw err(404, 'Pack introuvable');
      const lic = await P.get('SELECT * FROM licences WHERE tenant_id=?', tenantId); if (!lic) throw err(404, 'Licence introuvable');
      if (lic.status === 'resilie') throw err(409, 'Licence résiliée : modification impossible');
      await P.tx(async (t) => {
        const feats = Object.keys(pack.features || {}).length ? { ...(lic.features || {}), ...pack.features } : (lic.features || {}); // un pack sans fonctionnalités ne touche pas au choix fait à la création du contrat
        await t.run('UPDATE licences SET pack_id=?,modules=?::jsonb,quotas=?::jsonb,features=?::jsonb,updated_at=now() WHERE id=?', pack.id, JSON.stringify(pack.modules), JSON.stringify(pack.quotas), JSON.stringify(feats), lic.id);
        await t.run('INSERT INTO licence_events(licence_id,action,detail,actor) VALUES(?,?,?::jsonb,?)', lic.id, 'pack attribué', JSON.stringify({ pack: pack.code }), actor || null);
      });
    },

    // ---- clients -----------------------------------------------------------------------------------------
    // Crée le client, son schéma PostgreSQL isolé (migrations + rôles + administrateur provisoire) et une licence « preparation ».
    createTenant: async ({ slug, name, timezone = 'Africa/Bamako', adminPassword, actor, features }) => {
      if (!/^[a-z][a-z0-9]{1,30}$/.test(slug || '')) throw err(400, 'Identifiant client invalide (minuscules/chiffres, 2 à 31 caractères)');
      const feats = F.normalize(features); // choisies par le superadmin à la création du contrat ; modifiables ensuite
      const schema = 't_' + slug;
      const pw = adminPassword || crypto.randomBytes(9).toString('base64url');
      let tid;
      try { tid = await P.tx(async (t) => {
        const id = await t.insert('INSERT INTO tenants(slug,name,schema_name,timezone) VALUES(?,?,?,?)', slug, name, schema, timezone);
        await t.insert('INSERT INTO licences(tenant_id,features) VALUES(?,?::jsonb)', id, JSON.stringify(feats));
        await audit(t, actor, 'client créé', slug, { features: F.resolve(feats) });
        return id;
      }); } catch (e) { if (e.code === '23505') throw err(409, 'Client déjà existant'); throw e; }
      const db = tenantDb(schema);
      await init(db, { log: () => {}, adminPassword: pw });
      return { id: tid, slug, schema, adminPassword: pw };
    },
    getTenantBySlug: (slug) => P.get('SELECT * FROM tenants WHERE slug=?', slug),
    // Base du client pour une requête : refuse l'accès selon la licence (AC-1). `write` = opération d'écriture.
    tenantAccess: async (slug, { write = false, now = new Date() } = {}) => {
      const row = await P.get('SELECT t.*,l.status,l.expires_at,l.features FROM tenants t JOIN licences l ON l.tenant_id=t.id WHERE t.slug=?', slug);
      if (!row) throw err(404, 'Client introuvable');
      const level = L.accessLevel(row, now);
      if (level === 'bloque') throw err(403, 'Licence non active : accès bloqué', 'licence_bloquee');
      if (level === 'limite' && write) throw err(403, 'Licence expirée : accès en lecture seule', 'licence_expiree');
      return { db: tenantDb(row.schema_name), level, tenant: row };
    },


    // ---- utilisateurs des clients : connexion, jeton opaque lié au client, contexte de requête --------------
    // Réponse identique (401) pour client inconnu, licence bloquée, compte inconnu, mauvais mot de passe ou verrouillage.
    tenantLogin: async (slug, username, password, ip) => {
      const generic = () => err(401, 'Identifiants invalides', 'identifiants');
      const uname = String(username || '').toLowerCase();
      const t = await P.get('SELECT t.*,l.status,l.expires_at FROM tenants t JOIN licences l ON l.tenant_id=t.id WHERE t.slug=?', String(slug || ''));
      if (!t) { verifyPassword(String(password || ''), 's1$00$00'); throw generic(); }
      const lvl = L.accessLevel(t);
      const att = await P.get('SELECT * FROM tenant_login_attempts WHERE tenant_id=? AND username=?', t.id, uname);
      if (att && att.locked_until && new Date(att.locked_until) > new Date()) throw generic();
      const db = tenantDb(t.schema_name);
      const u = await db.get('SELECT id,password_hash,active FROM users WHERE lower(username)=?', uname);
      if (!u || !u.active || !verifyPassword(String(password || ''), u.password_hash)) {
        const n = (att ? att.failed_count : 0) + 1, lock = n >= MAX_FAILS;
        await P.run(`INSERT INTO tenant_login_attempts(tenant_id,username,failed_count,locked_until) VALUES(?,?,?,${lock ? "now()+interval '" + LOCK_MIN + " minutes'" : 'NULL'}) ON CONFLICT(tenant_id,username) DO UPDATE SET failed_count=EXCLUDED.failed_count,locked_until=EXCLUDED.locked_until`, t.id, uname, lock ? 0 : n);
        await audit(null, uname, lock ? 'compte client verrouillé' : 'connexion client échouée', t.slug, { n }, ip);
        throw generic();
      }
      await P.run('DELETE FROM tenant_login_attempts WHERE tenant_id=? AND username=?', t.id, uname);
      // La licence n'est révélée qu'à quelqu'un qui a prouvé son identité.
      if (lvl === 'bloque') { await audit(null, uname, 'connexion refusée', t.slug, { raison: 'licence ' + t.status }, ip); throw err(403, 'Licence non active : accès bloqué', 'licence_bloquee'); }
      const token = crypto.randomBytes(32).toString('base64url');
      await P.run("INSERT INTO tenant_sessions(token_hash,tenant_id,user_id,expires_at) VALUES(?,?,?,now()+(?||' seconds')::interval)", sha(token), t.id, u.id, String(SESSION_TTL_S));
      return { token, expires_in: SESSION_TTL_S, userId: u.id, db, level: lvl };
    },
    // Jeton -> { db, userId, tenant, level } ; la licence est réévaluée à CHAQUE requête (suspension immédiate).
    tenantSession: async (token) => {
      if (!token) return null;
      const r = await P.get('SELECT s.user_id,t.id tenant_id,t.slug,t.schema_name,l.status,l.expires_at,l.features,l.quotas FROM tenant_sessions s JOIN tenants t ON t.id=s.tenant_id JOIN licences l ON l.tenant_id=t.id WHERE s.token_hash=? AND s.revoked=0 AND s.expires_at>now()', sha(token));
      if (!r) return null;
      return { userId: r.user_id, slug: r.slug, db: tenantDb(r.schema_name), level: L.accessLevel(r), features: F.resolve(r.features), quotas: r.quotas || {} };
    },
    tenantLogout: async (token) => (await P.run('UPDATE tenant_sessions SET revoked=1 WHERE token_hash=?', sha(token))).changes,

    // ---- licences ----------------------------------------------------------------------------------------
    activate: async (tenantId, days, { actor, now = new Date() } = {}) => {
      const lic = await P.get('SELECT l.*,t.timezone FROM licences l JOIN tenants t ON t.id=l.tenant_id WHERE l.tenant_id=?', tenantId);
      if (!lic) throw err(404, 'Licence introuvable');
      if (!L.canTransition(lic.status, 'actif')) throw err(409, `Transition ${lic.status} → actif interdite`);
      const exp = L.endOfLocalDay(now, days, lic.timezone);
      await P.tx(async (t) => {
        await t.run('UPDATE licences SET status=?,starts_at=?,expires_at=?,updated_at=now() WHERE id=?', 'actif', now, exp, lic.id);
        await t.run('INSERT INTO licence_events(licence_id,action,from_status,to_status,detail,actor) VALUES(?,?,?,?,?::jsonb,?)', lic.id, 'activation', lic.status, 'actif', JSON.stringify({ days, expires_at: exp }), actor || null);
      });
      return exp;
    },
    // Modification des fonctionnalités d'un contrat existant (effet immédiat : la licence est relue à chaque requête).
    setFeatures: async (tenantId, features, { actor } = {}) => {
      const feats = F.normalize(features), lic = await P.get('SELECT * FROM licences WHERE tenant_id=?', tenantId); if (!lic) throw err(404, 'Licence introuvable');
      if (lic.status === 'resilie') throw err(409, 'Licence résiliée : modification impossible');
      const next = { ...(lic.features || {}), ...feats }; F.normalize(next); // cohérence de l'ensemble (vidéo sans pièces jointes)
      await P.tx(async (t) => {
        await t.run('UPDATE licences SET features=?::jsonb,updated_at=now() WHERE id=?', JSON.stringify(next), lic.id);
        await t.run('INSERT INTO licence_events(licence_id,action,detail,actor) VALUES(?,?,?::jsonb,?)', lic.id, 'fonctionnalités modifiées', JSON.stringify({ avant: F.resolve(lic.features), après: F.resolve(next) }), actor || null);
      });
      return F.resolve(next);
    },
    setStatus: async (tenantId, to, { actor, reason } = {}) => {
      const lic = await P.get('SELECT * FROM licences WHERE tenant_id=?', tenantId);
      if (!lic) throw err(404, 'Licence introuvable');
      const from = L.effectiveStatus(lic);
      if (!L.canTransition(from, to)) throw err(409, `Transition ${from} → ${to} interdite`);
      await P.tx(async (t) => {
        await t.run('UPDATE licences SET status=?,updated_at=now() WHERE id=?', to, lic.id);
        await t.run('INSERT INTO licence_events(licence_id,action,from_status,to_status,detail,actor) VALUES(?,?,?,?,?::jsonb,?)', lic.id, 'changement de statut', from, to, JSON.stringify({ reason: reason || null }), actor || null);
      });
    },
    renew: async (tenantId, days, { actor, continuous = false, now = new Date() } = {}) => {
      const lic = await P.get('SELECT l.*,t.timezone FROM licences l JOIN tenants t ON t.id=l.tenant_id WHERE l.tenant_id=?', tenantId);
      if (!lic) throw err(404, 'Licence introuvable');
      const from = L.effectiveStatus(lic, now);
      if (!['actif', 'expire', 'attente_renouvellement'].includes(from)) throw err(409, `Renouvellement impossible depuis le statut ${from}`);
      const exp = L.renewedExpiry(lic, days, { now, continuous, tz: lic.timezone });
      await P.tx(async (t) => {
        await t.run('UPDATE licences SET status=?,expires_at=?,updated_at=now() WHERE id=?', 'actif', exp, lic.id);
        await t.run('INSERT INTO licence_events(licence_id,action,from_status,to_status,detail,actor) VALUES(?,?,?,?,?::jsonb,?)', lic.id, from === 'actif' ? 'prolongation' : 'renouvellement', from, 'actif', JSON.stringify({ days, continuous, expires_at: exp }), actor || null);
      });
      return exp;
    },

    // ---- v0.69 : packs (art. 7), quotas, essai, annonces, assistance, incidents, accès support, statistiques, audit (art. 5) -------------
    // Modifier un pack ne touche JAMAIS les licences existantes (copie à l'attribution).
    updatePack: async (id, input, actor) => {
      const cur = await P.get('SELECT * FROM packs WHERE id=?', id); if (!cur) throw err(404, 'Pack introuvable');
      const v = C.validatePack(input, { partial: true }), sets = [], vals = [];
      for (const k of C.PACK_FIELDS) if (v[k] !== undefined) { const json = ['modules', 'quotas', 'features'].includes(k); sets.push(`${k}=?${json ? '::jsonb' : ''}`); vals.push(json ? JSON.stringify(v[k]) : v[k]); }
      try { await P.run(`UPDATE packs SET ${sets.join(',')} WHERE id=?`, ...vals, id); } catch (e) { if (e.code === '23505') throw err(409, 'Code de pack déjà utilisé'); throw e; }
      await audit(null, actor, 'pack modifié', cur.code, { champs: Object.keys(v) });
      return P.get('SELECT * FROM packs WHERE id=?', id);
    },
    duplicatePack: async (id, { code, name } = {}, actor) => {
      const cur = await P.get('SELECT * FROM packs WHERE id=?', id); if (!cur) throw err(404, 'Pack introuvable');
      const v = C.duplicatePack(cur, { code, name });
      let nid; try { nid = await api.createPack(v); } catch (e) { if (e.code === '23505') throw err(409, 'Code de pack déjà utilisé'); throw e; }
      await audit(null, actor, 'pack dupliqué', cur.code, { copie: v.code }); return nid;
    },
    archivePack: async (id, archived, actor) => {
      const cur = await P.get('SELECT * FROM packs WHERE id=?', id); if (!cur) throw err(404, 'Pack introuvable');
      await P.run('UPDATE packs SET active=? WHERE id=?', archived ? 0 : 1, id);
      await audit(null, actor, archived ? 'pack archivé' : 'pack réactivé', cur.code);
    },
    startTrial: async (tenantId, days, { actor, now = new Date() } = {}) => {
      const lic = await P.get('SELECT l.*,t.timezone FROM licences l JOIN tenants t ON t.id=l.tenant_id WHERE l.tenant_id=?', tenantId); if (!lic) throw err(404, 'Licence introuvable');
      if (!L.canTransition(lic.status, 'essai')) throw err(409, `Transition ${lic.status} → essai interdite`);
      const exp = L.endOfLocalDay(now, days, lic.timezone);
      await P.tx(async (t) => {
        await t.run('UPDATE licences SET status=?,starts_at=?,expires_at=?,updated_at=now() WHERE id=?', 'essai', now, exp, lic.id);
        await t.run('INSERT INTO licence_events(licence_id,action,from_status,to_status,detail,actor) VALUES(?,?,?,?,?::jsonb,?)', lic.id, 'période d\'essai', lic.status, 'essai', JSON.stringify({ days, expires_at: exp }), actor || null);
      });
      return exp;
    },
    setQuotas: async (tenantId, quotas, { actor } = {}) => {
      const q = C.normalizeQuotas(quotas), lic = await P.get('SELECT * FROM licences WHERE tenant_id=?', tenantId); if (!lic) throw err(404, 'Licence introuvable');
      if (lic.status === 'resilie') throw err(409, 'Licence résiliée : modification impossible');
      const next = { ...(lic.quotas || {}), ...q };
      await P.tx(async (t) => {
        await t.run('UPDATE licences SET quotas=?::jsonb,updated_at=now() WHERE id=?', JSON.stringify(next), lic.id);
        await t.run('INSERT INTO licence_events(licence_id,action,detail,actor) VALUES(?,?,?::jsonb,?)', lic.id, 'quotas modifiés', JSON.stringify({ avant: lic.quotas || {}, après: next }), actor || null);
      });
      return next;
    },
    // Consommation réelle d'un client (comptes dans SON schéma) comparée à ses quotas.
    usage: async (tenantId) => {
      const t = await P.get('SELECT t.schema_name,l.quotas FROM tenants t JOIN licences l ON l.tenant_id=t.id WHERE t.id=?', tenantId); if (!t) throw err(404, 'Client introuvable');
      const u = await tenantDb(t.schema_name).get("SELECT (SELECT COUNT(*) FROM users)::int users,(SELECT COUNT(*) FROM students WHERE status NOT IN ('archivé','transféré','abandonné','diplômé'))::int students,(SELECT COUNT(*) FROM classes)::int classes");
      return { usage: { ...u, schools: 1 }, quotas: C.quotaReport(t.quotas || {}, { ...u, schools: 1 }) };
    },
    licenceHistory: (tenantId) => P.all('SELECT e.* FROM licence_events e JOIN licences l ON l.id=e.licence_id WHERE l.tenant_id=? ORDER BY e.id DESC LIMIT 200', tenantId),
    createAnnouncement: async (input, actor) => {
      const v = C.validateAnnouncement(input);
      const id = await P.insert('INSERT INTO platform_announcements(title,body,severity,tenant_ids,starts_at,ends_at,created_by) VALUES(?,?,?,?::jsonb,COALESCE(?::timestamptz,now()),?,?)', v.title, v.body, v.severity, JSON.stringify(v.tenant_ids), v.starts_at, v.ends_at, actor || null);
      await audit(null, actor, 'annonce publiée', String(id), { severity: v.severity, ciblage: v.tenant_ids.length ? v.tenant_ids : 'tous' }); return id;
    },
    listAnnouncements: ({ active } = {}) => P.all(`SELECT * FROM platform_announcements${active ? ' WHERE archived=0 AND starts_at<=now() AND (ends_at IS NULL OR ends_at>now())' : ''} ORDER BY id DESC LIMIT 200`),
    archiveAnnouncement: async (id, actor) => {
      const r = await P.run('UPDATE platform_announcements SET archived=1 WHERE id=?', id); if (!r.changes) throw err(404, 'Annonce introuvable');
      await audit(null, actor, 'annonce archivée', String(id));
    },
    createSupportRequest: async (input, actor) => {
      const v = C.validateSupportRequest(input);
      const id = await P.insert('INSERT INTO platform_support_requests(tenant_id,subject,body,priority,created_by) VALUES(?,?,?,?,?)', v.tenant_id, v.subject, v.body, v.priority, actor || null);
      await audit(null, actor, 'demande d\'assistance créée', String(id), { tenant_id: v.tenant_id, priority: v.priority }); return id;
    },
    listSupportRequests: ({ status } = {}) => (status ? P.all('SELECT * FROM platform_support_requests WHERE status=? ORDER BY id DESC LIMIT 200', status) : P.all('SELECT * FROM platform_support_requests ORDER BY id DESC LIMIT 200')),
    updateSupportRequest: async (id, input, actor) => {
      const cur = await P.get('SELECT * FROM platform_support_requests WHERE id=?', id); if (!cur) throw err(404, 'Demande introuvable');
      const v = C.validateSupportUpdate(input, cur), sets = [], vals = [];
      for (const [k, x] of Object.entries(v)) { sets.push(`${k}=?`); vals.push(x); }
      if (v.status === 'clos') sets.push('closed_at=now()');
      await P.run(`UPDATE platform_support_requests SET ${sets.join(',')},updated_at=now() WHERE id=?`, ...vals, id);
      await audit(null, actor, 'demande d\'assistance modifiée', String(id), v);
    },
    createIncident: async (input, actor) => {
      const v = C.validateIncident(input);
      const id = await P.insert('INSERT INTO platform_incidents(tenant_id,title,description,severity,created_by) VALUES(?,?,?,?,?)', v.tenant_id, v.title, v.description, v.severity, actor || null);
      await audit(null, actor, 'incident déclaré', String(id), { severity: v.severity }); return id;
    },
    listIncidents: ({ status } = {}) => (status ? P.all('SELECT * FROM platform_incidents WHERE status=? ORDER BY id DESC LIMIT 200', status) : P.all('SELECT * FROM platform_incidents ORDER BY id DESC LIMIT 200')),
    updateIncident: async (id, input, actor) => {
      const cur = await P.get('SELECT * FROM platform_incidents WHERE id=?', id); if (!cur) throw err(404, 'Incident introuvable');
      const v = C.validateIncidentUpdate(input, cur), sets = [], vals = [];
      for (const [k, x] of Object.entries(v)) { sets.push(`${k}=?`); vals.push(x); }
      if (v.status === 'resolu') sets.push('resolved_at=now()');
      await P.run(`UPDATE platform_incidents SET ${sets.join(',')} WHERE id=?`, ...vals, id);
      await audit(null, actor, 'incident modifié', String(id), v);
    },
    // Autorisation de support sur un client : motif obligatoire, durée limitée, tracée dans le journal d'audit (art. 5).
    grantSupportAccess: async (tenantId, input, actor) => {
      const t = await P.get('SELECT id,slug FROM tenants WHERE id=?', tenantId); if (!t) throw err(404, 'Client introuvable');
      const v = C.validateSupportAccess(input);
      const row = await P.get("INSERT INTO platform_support_access(superadmin,tenant_id,reason,scope,expires_at) VALUES(?,?,?,?,now()+(?||' minutes')::interval) RETURNING id,expires_at", actor, tenantId, v.reason, v.scope, String(v.minutes));
      await audit(null, actor, 'accès support autorisé', t.slug, { reason: v.reason, scope: v.scope, minutes: v.minutes });
      return { id: row.id, expires_at: row.expires_at, scope: v.scope };
    },
    stats: async () => ({
      licences: await P.all('SELECT status,COUNT(*)::int n FROM licences GROUP BY status ORDER BY status'),
      expirant_30j: await P.all("SELECT t.id,t.slug,t.name,l.status,l.expires_at FROM licences l JOIN tenants t ON t.id=l.tenant_id WHERE l.status IN('actif','essai','attente_renouvellement') AND l.expires_at<now()+interval '30 days' ORDER BY l.expires_at LIMIT 100"),
      assistance: await P.all("SELECT status,COUNT(*)::int n FROM platform_support_requests GROUP BY status ORDER BY status"),
      incidents_ouverts: await P.all("SELECT severity,COUNT(*)::int n FROM platform_incidents WHERE status<>'resolu' GROUP BY severity ORDER BY severity"),
      packs_actifs: (await P.get('SELECT COUNT(*)::int n FROM packs WHERE active=1')).n,
    }),
    auditSearch: (filters) => { const q = C.auditQuery(filters); return P.all(q.sql, ...q.values); },
    close: async () => { for (const d of tenants.values()) await d.close(); await P.close(); },
  };
  return api;
};

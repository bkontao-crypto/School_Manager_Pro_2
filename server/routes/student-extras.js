// Phase 8 : import en masse, comptes élèves, cartes scolaires (QR). Monté AVANT /api/students pour que « /import » ne soit pas pris pour un identifiant.
const r = require('../services/router')(), express = require('express'), db = require('../../database/pg'), audit = require('../services/audit'), { bad } = require('../middleware/errors'), { can, canAccessStudent } = require('../middleware/auth');
const { enroll } = require('../services/enrollment'), family = require('../services/family'), { validDate } = require('../services/access'), { hashPassword } = require('../services/auth'), cards = require('../services/cards'), crypto = require('crypto');
const MAX_ROWS = 2000;
const ALIAS = { nom: 'last_name', prenom: 'first_name', 'prénom': 'first_name', sexe: 'sex', date_naissance: 'birth_date', lieu_naissance: 'birth_place', classe: 'class', telephone: 'phone', 'téléphone': 'phone', adresse: 'address', nationalite: 'nationality', 'nationalité': 'nationality', parent_nom: 'parent_last_name', parent_prenom: 'parent_first_name', parent_telephone: 'parent_phone', parent_relation: 'parent_relation' };
const FIELDS = ['last_name', 'first_name', 'sex', 'birth_date', 'birth_place', 'nationality', 'address', 'phone', 'class', 'parent_last_name', 'parent_first_name', 'parent_phone', 'parent_relation'];

// CSV minimal (RFC 4180) : séparateur « , » ou « ; » détecté sur la ligne d'en-tête, guillemets doublés, retours à la ligne dans les champs.
const parseCsv = (text) => {
  text = String(text).replace(/^﻿/, ''); const first = text.split(/\r?\n/, 1)[0] || '', sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === sep) { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some((x) => x.trim() !== '')) rows.push(row); row = []; } else f += c; }
  row.push(f); if (row.some((x) => x.trim() !== '')) rows.push(row);
  if (q) throw bad('CSV invalide : guillemet non fermé');
  if (rows.length < 2) throw bad('CSV vide : en-tête et au moins une ligne requis');
  const head = rows[0].map((h) => { const k = h.trim().toLowerCase().replace(/\s+/g, '_'); return ALIAS[k] || k; });
  const unknown = head.filter((h) => h && !FIELDS.includes(h)); if (unknown.length) throw bad('Colonnes inconnues : ' + unknown.join(', '));
  return rows.slice(1).map((c) => Object.fromEntries(head.map((h, i) => [h, (c[i] ?? '').trim()])));
};

const DRY = Symbol('dry');
r.post('/import', can('students.write'), express.text({ type: 'text/csv', limit: '2mb' }), async (req, res) => {
  const partial = req.query.partial === '1', dry = req.query.dry_run === '1';
  const rows = typeof req.body === 'string' ? parseCsv(req.body) : req.body?.rows;
  if (!Array.isArray(rows) || !rows.length) throw bad('Lignes à importer requises (JSON { rows: [...] } ou CSV)'); if (rows.length > MAX_ROWS) throw bad(`${MAX_ROWS} lignes au plus par import`);
  const errors = []; let created = 0, parentsCreated = 0; const seen = new Set(); const classCache = new Map();
  try {
    await db.tx(async (t) => {
      const year = await t.get('SELECT id FROM school_years WHERE is_current=1');
      for (let i = 0; i < rows.length; i++) {
        const line = i + 2, x = Object.fromEntries(FIELDS.map((k) => [k, String(rows[i][k] ?? '').trim()]));
        const fail = (m) => errors.push({ line, error: m });
        if (!x.last_name || !x.first_name) { fail('Nom et prénom requis'); continue; }
        x.sex = x.sex.toUpperCase().replace(/^(MASCULIN|GARCON|GARÇON|H)$/, 'M').replace(/^(FEMININ|FÉMININ|FILLE)$/, 'F'); if (!['M', 'F'].includes(x.sex)) { fail('Sexe M ou F requis'); continue; }
        if (x.birth_date && !validDate(x.birth_date)) { fail('Date de naissance invalide (AAAA-MM-JJ, pas dans le futur)'); continue; }
        if (x.parent_last_name && !x.parent_first_name || !x.parent_last_name && x.parent_first_name) { fail('Parent : nom et prénom requis ensemble'); continue; }
        const key = [x.last_name, x.first_name, x.birth_date].join('|').toLowerCase();
        if (x.birth_date && seen.has(key)) { fail('Doublon dans le fichier (même nom, prénom et date de naissance)'); continue; } seen.add(key);
        if (x.birth_date && await t.get('SELECT 1 AS x FROM students WHERE lower(last_name)=? AND lower(first_name)=? AND birth_date=?', x.last_name.toLowerCase(), x.first_name.toLowerCase(), x.birth_date)) { fail('Élève déjà existant (même nom, prénom et date de naissance)'); continue; }
        let cid = null;
        if (x.class) { if (!year) { fail('Aucune année scolaire en cours'); continue; } if (!classCache.has(x.class)) classCache.set(x.class, (await t.get('SELECT id FROM classes WHERE school_year_id=? AND name=? AND archived=0', year.id, x.class))?.id ?? null); cid = classCache.get(x.class); if (!cid) { fail(`Classe inconnue : ${x.class}`); continue; } }
        try {
          await t.tx(async (rt) => {   // point de sauvegarde : l'échec d'une ligne n'annule que cette ligne
            await rt.get("SELECT pg_advisory_xact_lock(hashtext(?)) AS l", 'school-manager-pro:student-matricule');
            const n = (await rt.get('SELECT COALESCE(MAX(id),0)+1 n FROM students')).n, mat = `MAT-${new Date().getFullYear()}-${String(n).padStart(4, '0')}`;
            const sid = await rt.insert('INSERT INTO students(matricule,last_name,first_name,sex,birth_date,birth_place,nationality,address,phone) VALUES(?,?,?,?,?,?,?,?,?)', mat, x.last_name, x.first_name, x.sex, x.birth_date || null, x.birth_place || null, x.nationality || null, x.address || null, x.phone || null);
            if (cid) await enroll(rt, req, { student_id: sid, class_id: cid, type: 'inscription' });
            if (x.parent_last_name) {
              let p = await rt.get('SELECT id FROM parents WHERE lower(last_name)=? AND lower(first_name)=? AND COALESCE(phone,\'\')=? AND archived=0', x.parent_last_name.toLowerCase(), x.parent_first_name.toLowerCase(), x.parent_phone);
              if (!p) { p = { id: await rt.insert('INSERT INTO parents(last_name,first_name,phone) VALUES(?,?,?)', x.parent_last_name, x.parent_first_name, x.parent_phone || null) }; parentsCreated++; }
              const rel = family.REL.includes(x.parent_relation) ? x.parent_relation : 'tuteur'; await family.link(rt, req, sid, p.id, rel, 1);
            }
          }); created++;
        } catch (e) { if (e.status === 400 || e.status === 409 || e.code === '23505') fail(e.message || 'Ligne refusée'); else throw e; }
      }
      if (errors.length && !partial) throw Object.assign(new Error('Import refusé : corrigez les lignes en erreur (rien n\'a été importé) ou utilisez partial=1'), { status: 422, errors });
      if (dry) throw DRY;
      await audit(t, req, 'import en masse', 'students', null, null, { created, errors: errors.length });
    });
  } catch (e) {
    if (e === DRY) return res.json({ dry_run: true, would_create: created, errors });
    if (e.errors) return res.status(422).json({ error: e.message, errors: e.errors });
    throw e;
  }
  res.status(201).json({ created, parents_created: parentsCreated, errors });
});

r.post('/:id/account', can('users.manage'), async (req, res) => {
  const s = await db.get('SELECT * FROM students WHERE id=?', req.params.id); if (!s) throw bad('Élève introuvable');
  const username = String(req.body?.username || '').trim().toLowerCase(); if (!/^[a-z0-9._-]{3,40}$/.test(username)) throw bad('Identifiant invalide (3 à 40 caractères : lettres, chiffres, . _ -)');
  const role = await db.get("SELECT id FROM roles WHERE name='eleve'"); if (!role) throw bad('Profil élève introuvable');
  if (await db.get('SELECT 1 AS x FROM users WHERE student_id=?', s.id)) throw bad('Cet élève a déjà un compte');
  const pw = typeof req.body?.password === 'string' ? req.body.password : crypto.randomBytes(9).toString('base64url'); if (pw.length < 8) throw bad('Mot de passe : 8 caractères minimum');
  let id; try { id = await db.tx(async (t) => { const i = await t.insert('INSERT INTO users(username,password_hash,full_name,role_id,student_id) VALUES(?,?,?,?,?)', username, hashPassword(pw), `${s.first_name} ${s.last_name}`, role.id, s.id); await audit(t, req, 'création compte élève', 'users', i, null, { username, student_id: s.id }); return i; }); }
  catch (e) { if (db.isConstraint(e)) throw bad('Identifiant déjà utilisé'); throw e; }
  res.status(201).json({ id, username, ...(req.body?.password ? {} : { password_provisoire: pw }) });
});

const originOf = (req) => `${req.protocol}://${req.get('host')}`;
const cardData = async (req) => {
  const id = +req.params.id; if (!await canAccessStudent(req.user, id)) throw Object.assign(new Error('Accès refusé'), { status: 403 });
  const s = await db.get('SELECT id,matricule,last_name,first_name,birth_date,status FROM students WHERE id=?', id); if (!s) throw Object.assign(new Error('Élève introuvable'), { status: 404 });
  const e = await db.get('SELECT c.name AS class,y.label AS year FROM enrollments e JOIN classes c ON c.id=e.class_id JOIN school_years y ON y.id=e.school_year_id WHERE e.student_id=? AND e.active=1 ORDER BY e.id DESC LIMIT 1', id);
  const school = (await db.get("SELECT value FROM settings WHERE key='school_name'"))?.value || '';
  return { ...s, school, class: e?.class || null, year: e?.year || null, verify_url: await cards.verifyUrl(db, originOf(req), req.tenant?.slug || 'local', s.matricule) };
};
r.get('/:id/card', can('students.read'), async (req, res) => res.json(await cardData(req)));
r.get('/:id/card.svg', can('students.read'), async (req, res) => { const c = await cardData(req); res.type('image/svg+xml').send(await cards.qrSvg(c.verify_url)); });
module.exports = r;

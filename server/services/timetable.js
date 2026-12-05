// Moteur d'emploi du temps : fonctions PURES (sans base de données ni dépendance), testables seules.
// Une entrée : { id?, class_id, subject_id, teacher_id, day (1=lundi…7), start_time 'HH:MM', end_time 'HH:MM', room? }
const toMin = (t) => { const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(t || '')); if (!m) return NaN; return +m[1] * 60 + +m[2]; };
exports.toMin = toMin;
const overlap = (a, b) => a.day === b.day && toMin(a.start_time) < toMin(b.end_time) && toMin(b.start_time) < toMin(a.end_time);
exports.overlap = overlap;
const room = (e) => (e.room ? String(e.room).trim().toLowerCase() : '');
const DAYS = ['', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
exports.DAYS = DAYS;

// Conflits d'une entrée candidate avec une liste d'entrées existantes (l'entrée de même id est ignorée) et des indisponibilités d'enseignant.
exports.conflictsFor = (c, existing, unavailability = []) => {
  const out = [];
  for (const e of existing) {
    if (c.id != null && e.id === c.id) continue;
    if (!overlap(c, e)) continue;
    if (+e.teacher_id === +c.teacher_id) out.push({ type: 'enseignant', with: e.id ?? null, day: c.day, message: `L'enseignant a déjà cours le ${DAYS[c.day]} de ${e.start_time} à ${e.end_time}` });
    if (+e.class_id === +c.class_id) out.push({ type: 'classe', with: e.id ?? null, day: c.day, message: `La classe a déjà cours le ${DAYS[c.day]} de ${e.start_time} à ${e.end_time}` });
    if (room(c) && room(c) === room(e)) out.push({ type: 'salle', with: e.id ?? null, day: c.day, message: `La salle ${c.room} est déjà occupée le ${DAYS[c.day]} de ${e.start_time} à ${e.end_time}` });
  }
  for (const u of unavailability) if (+u.teacher_id === +c.teacher_id && overlap(c, u)) out.push({ type: 'indisponibilité', with: null, day: c.day, message: `Enseignant indisponible le ${DAYS[c.day]} de ${u.start_time} à ${u.end_time}${u.reason ? ' (' + u.reason + ')' : ''}` });
  return out;
};

// Tous les conflits d'un ensemble d'entrées (chaque paire n'est signalée qu'une fois).
exports.findConflicts = (entries, unavailability = []) => {
  const out = [];
  for (let i = 0; i < entries.length; i++) {
    const a = entries[i];
    for (let j = i + 1; j < entries.length; j++) {
      const b = entries[j]; if (!overlap(a, b)) continue;
      if (+a.teacher_id === +b.teacher_id) out.push({ type: 'enseignant', a: a.id ?? i, b: b.id ?? j, day: a.day });
      if (+a.class_id === +b.class_id) out.push({ type: 'classe', a: a.id ?? i, b: b.id ?? j, day: a.day });
      if (room(a) && room(a) === room(b)) out.push({ type: 'salle', a: a.id ?? i, b: b.id ?? j, day: a.day });
    }
    for (const u of unavailability) if (+u.teacher_id === +a.teacher_id && overlap(a, u)) out.push({ type: 'indisponibilité', a: a.id ?? i, b: null, day: a.day });
  }
  return out;
};

const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// Nombre de séances par semaine pour un volume horaire (1 séance = 1 créneau de la grille).
exports.sessionsFor = (weeklyHours, slotMinutes) => (weeklyHours > 0 && slotMinutes > 0 ? Math.max(1, Math.round((weeklyHours * 60) / slotMinutes)) : 0);

// Générateur glouton avec essais multiples (graine déterministe) : conserve l'essai qui place le plus de séances.
// requirements : [{ class_id, subject_id, teacher_id, sessions }]   grid : [{ start_time, end_time }] (hors pauses)
// fixed : entrées déjà posées (jamais déplacées)   classRoom : { class_id: 'salle' }   teacherMax : { teacher_id: nb max de séances/semaine }
exports.generate = ({ requirements, grid, days = [1, 2, 3, 4, 5], fixed = [], unavailability = [], classRoom = {}, teacherMax = {}, maxPerDay = 2, attempts = 30, seed = 1 }) => {
  const slots = [...grid].sort((a, b) => toMin(a.start_time) - toMin(b.start_time));
  let best = null;
  for (let k = 0; k < Math.max(1, attempts); k++) {
    const rand = rng(seed + k * 7919), placed = [], all = [...fixed], unplaced = [];
    const load = {}; for (const e of fixed) load[e.teacher_id] = (load[e.teacher_id] || 0) + 1;
    // les besoins les plus contraints d'abord (beaucoup de séances, enseignant indisponible), avec un léger désordre aux essais suivants
    const unavN = (t) => unavailability.filter((u) => +u.teacher_id === +t).length;
    const order = requirements.map((r) => ({ r, w: r.sessions * 10 + unavN(r.teacher_id) * 2 + (k ? rand() * 15 : 0) })).sort((x, y) => y.w - x.w).map((x) => x.r);
    for (const r of order) {
      let missing = r.sessions; const perDay = {};
      for (const e of all) if (+e.class_id === +r.class_id && +e.subject_id === +r.subject_id) perDay[e.day] = (perDay[e.day] || 0) + 1;
      const needed = Math.max(0, missing - Object.values(perDay).reduce((a, b) => a + b, 0)); missing = needed;
      while (missing > 0) {
        const cap = teacherMax[r.teacher_id]; if (cap != null && (load[r.teacher_id] || 0) >= cap) break;
        const cand = [];
        for (const d of days) { if ((perDay[d] || 0) >= maxPerDay) continue;
          for (const s of slots) { const c = { class_id: r.class_id, subject_id: r.subject_id, teacher_id: r.teacher_id, day: d, start_time: s.start_time, end_time: s.end_time, room: classRoom[r.class_id] || null };
            if (!exports.conflictsFor(c, all, unavailability).length) cand.push({ c, score: (perDay[d] || 0) * 100 + toMin(s.start_time) / 60 + (k ? rand() * 3 : 0) }); } }
        if (!cand.length) break;
        cand.sort((x, y) => x.score - y.score); const pick = cand[0].c;
        pick.source = 'généré'; placed.push(pick); all.push(pick); perDay[pick.day] = (perDay[pick.day] || 0) + 1; load[r.teacher_id] = (load[r.teacher_id] || 0) + 1; missing--;
      }
      if (missing > 0) unplaced.push({ class_id: r.class_id, subject_id: r.subject_id, teacher_id: r.teacher_id, missing });
    }
    const left = unplaced.reduce((a, u) => a + u.missing, 0);
    if (!best || left < best.left) best = { placed, unplaced, left, attempt: k + 1 };
    if (left === 0) break;
  }
  return { entries: best.placed, unplaced: best.unplaced, attempts: best.attempt };
};

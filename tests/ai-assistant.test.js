// Tests de l'assistant IA scolaire (règles déterministes, sans base réelle).
const assert = require('assert');

// Mock de la base avant le require du service
const pg = require('../database/pg');
let setting = '1';
const originalGet = pg.get;
pg.get = async (sql) => {
  if (typeof sql === 'string' && /settings/.test(sql)) return { value: setting };
  return originalGet ? await originalGet(sql) : null;
};

const ai = require('../server/services/ai-assistant');

let ok = 0, ko = 0;
const T = async (n, f) => { try { await f(); ok++; console.log('  OK  ' + n); } catch (e) { ko++; console.log('  KO  ' + n + ' — ' + e.message); } };

(async () => {
  await T('désactivé : aucun insight', async () => {
    setting = '0';
    const r = await ai.generateInsights({ direction: { academic: { results: { low: 50, ok: 10 } } }, stats: {}, user: {} });
    assert.strictEqual(r.enabled, false);
    assert.strictEqual(r.insights.length, 0);
  });

  await T('activé : insights académiques, finance, absences, stock', async () => {
    setting = '1';
    const direction = {
      academic: { growth: { pct: -5 }, results: { low: 40, ok: 30 }, watch_classes: [{ name: '6e A' }] },
      finance: { recovery: 55 },
      alerts: { overdue: 8, absences5: 12 },
      stock: { rupture: 2 }
    };
    const r = await ai.generateInsights({ direction, stats: {}, user: {} });
    assert.strictEqual(r.enabled, true);
    assert.ok(r.insights.length >= 5, 'au moins 5 insights');
    assert.ok(r.insights.some(i => i.category === 'académique' && i.level === 'urgent'));
    assert.ok(r.insights.some(i => i.category === 'stock' && i.level === 'urgent'));
    assert.ok(r.summary.includes('point'));
  });

  await T('suggest : réponses par mots-clés', async () => {
    setting = '1';
    let r = await ai.suggest('combien d\'élèves', { stats: { students: 245 } });
    assert.ok(r.answer.includes('245'));
    r = await ai.suggest('taux de recouvrement', { direction: { finance: { recovery: 82 } } });
    assert.ok(r.answer.includes('82'));
    r = await ai.suggest('bonjour');
    assert.ok(r.answer.includes('tableau de bord'));
  });

  await T('suggest désactivé', async () => {
    setting = '0';
    const r = await ai.suggest('effectif');
    assert.ok(r.answer.includes('désactivé'));
  });

  console.log(`\n${ok} réussis, ${ko} échoué(s)`);
  process.exit(ko ? 1 : 0);
})();

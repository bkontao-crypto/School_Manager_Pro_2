// Assistant IA scolaire : analyses et suggestions basées sur les données (règles déterministes, pas de modèle externe par défaut).
// Activé uniquement si la fonctionnalité 'ai_assistant' est accordée au contrat.
// Les suggestions sont désactivables via le réglage 'alerts_intelligent_enabled'.
const db = require('../../database/pg');

const num = (v) => +v || 0;

async function getSetting(key, def = '1') {
  const row = await db.get('SELECT value FROM settings WHERE key=?', key);
  return row ? row.value : def;
}

exports.isEnabled = async () => (await getSetting('alerts_intelligent_enabled', '1')) === '1';

// Génère des insights à partir des indicateurs de direction et des stats.
exports.generateInsights = async ({ direction, stats, user }) => {
  if (!(await exports.isEnabled())) return { enabled: false, insights: [], summary: 'Analyses intelligentes désactivées.' };

  const insights = [];
  const d = direction || {};

  // Académique
  if (d.academic) {
    const a = d.academic;
    if (a.growth && a.growth.pct != null && a.growth.pct < 0) {
      insights.push({ level: 'warning', category: 'académique', text: `Baisse des effectifs de ${Math.abs(a.growth.pct)} % sur la période récente.` });
    }
    if (a.results && a.results.low > a.results.ok) {
      insights.push({ level: 'urgent', category: 'académique', text: `Plus d'élèves en difficulté (${a.results.low}) que de bons résultats (${a.results.ok}).` });
    }
    if (a.watch_classes && a.watch_classes.length) {
      insights.push({ level: 'todo', category: 'académique', text: `${a.watch_classes.length} classe(s) sous surveillance (moyenne < 10).` });
    }
  }

  // Finance
  if (d.finance && d.finance.recovery != null && d.finance.recovery < 70) {
    insights.push({ level: 'warning', category: 'finance', text: `Taux de recouvrement faible : ${d.finance.recovery} %.` });
  }
  if (d.alerts && d.alerts.overdue > 0) {
    insights.push({ level: 'todo', category: 'finance', text: `${d.alerts.overdue} échéance(s) en retard.` });
  }

  // Absences
  if (d.alerts && d.alerts.absences5 > 0) {
    insights.push({ level: 'warning', category: 'présences', text: `${d.alerts.absences5} élève(s) avec 5 absences ou plus sur 30 jours.` });
  }

  // Stock / logistique
  if (d.stock && d.stock.rupture > 0) {
    insights.push({ level: 'urgent', category: 'stock', text: `${d.stock.rupture} article(s) en rupture.` });
  }

  const summary = insights.length
    ? `${insights.length} point(s) d'attention détecté(s) selon les droits du profil.`
    : 'Aucun signal particulier détecté pour le moment.';

  return { enabled: true, insights, summary, generated_at: new Date().toISOString() };
};

// Endpoint simple de suggestion (peut être étendu plus tard avec un vrai modèle).
exports.suggest = async (query, context) => {
  if (!(await exports.isEnabled())) return { answer: 'Assistant désactivé.' };
  // Placeholder déterministe : répond selon des mots-clés simples.
  const q = (query || '').toLowerCase();
  if (q.includes('effectif') || q.includes('élève')) return { answer: `Effectif actuel : ${context?.stats?.students || '—'} élèves.` };
  if (q.includes('finance') || q.includes('recouvrement')) return { answer: `Taux de recouvrement : ${context?.direction?.finance?.recovery ?? '—'} %.` };
  return { answer: 'Je peux analyser les indicateurs du tableau de bord. Posez une question sur les effectifs, les résultats ou les finances.' };
};

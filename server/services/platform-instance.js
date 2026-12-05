// Instance par défaut de la plateforme (schéma « platform », surchargeable par PLATFORM_SCHEMA). Migrée une seule fois au premier usage.
const { createPlatform } = require('./platform'), { createDb } = require('../../database/pg');
let p, ready;
exports.get = () => { if (!p) { require('../config'); p = createPlatform({ platformDb: createDb({ schema: process.env.PLATFORM_SCHEMA || 'platform' }) }); ready = p.setup(); } return ready.then(() => p); };

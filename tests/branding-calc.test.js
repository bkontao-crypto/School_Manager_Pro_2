// Bannière personnalisable : règles pures.
const assert = require('assert'), B = require('../server/services/branding-calc');
let ok = 0, ko = 0; const T = (n, f) => { try { f(); ok++; console.log('  OK  ' + n); } catch (e) { ko++; console.log('  KO  ' + n + ' — ' + (e.message || e)); } };
const st = (f) => { try { f(); return null; } catch (e) { return e.status || e.message; } };
T('lien du bouton : page interne ou https ; javascript:, data:, http, identifiants dans l\'adresse et chemins exotiques refusés', () => {
  for (const v of ['#/finance', '#/dashboard/finance', '#/', 'https://exemple.org/contact?a=1']) assert.ok(B.cleanLink(v), v); assert.strictEqual(B.cleanLink(''), ''); assert.strictEqual(B.cleanLink(null), '');
  for (const v of ['javascript:alert(1)', 'data:text/html,x', 'http://exemple.org', 'https://user:pw@exemple.org', '//exemple.org', '#/a b', '#/../x?', 'finance', 'https://' + 'a'.repeat(300) + '.org', '#/' + 'a'.repeat(81)]) assert.strictEqual(st(() => B.cleanLink(v)), 400, v);
});
T('réglages : valeurs normalisées (espaces, caractères de contrôle), limites de longueur, booléens, énumérations, assombrissement', () => {
  assert.deepStrictEqual(B.cleanBanner({ title: '  Station   Halimatou\u0000 ', subtitle: 'Soyez rassuré', enabled: '0', show_logo: true, overlay: '40', text: 'dark', height: 'large' }), { title: 'Station Halimatou', subtitle: 'Soyez rassuré', enabled: 0, show_logo: 1, overlay: 40, text: 'dark', height: 'large' });
  for (const b of [{ title: 'x'.repeat(61) }, { subtitle: 'x'.repeat(101) }, { cta_label: 'x'.repeat(31), cta_link: '#/' }, { enabled: 'peut-être' }, { overlay: 81 }, { overlay: -1 }, { overlay: 1.5 }, { overlay: '' }, { text: 'rouge' }, { height: 'énorme' }, { pirate: 1 }]) assert.strictEqual(st(() => B.cleanBanner(b)), 400, JSON.stringify(b));
  assert.deepStrictEqual(B.cleanBanner({}), {}); assert.deepStrictEqual(B.cleanBanner(null), {}); assert.strictEqual(B.cleanBanner({ title: 'x'.repeat(60) }).title.length, 60); assert.strictEqual(B.cleanBanner({ title: '😀'.repeat(60) }).title.length, 120);
});
T('le bouton exige un texte ET un lien ; on peut tout effacer d\'un coup', () => { assert.deepStrictEqual(B.cleanBanner({ cta_label: 'Accéder aux ventes', cta_link: '#/finance' }), { cta_label: 'Accéder aux ventes', cta_link: '#/finance' }); assert.deepStrictEqual(B.cleanBanner({ cta_label: '', cta_link: '' }), { cta_label: '', cta_link: '' }); assert.strictEqual(st(() => B.cleanBanner({ cta_label: 'Allez', cta_link: '' })), 400); assert.strictEqual(st(() => B.cleanBanner({ cta_label: '', cta_link: '#/finance' })), 400); });
T('lecture : défauts si rien n\'est stocké ; valeurs stockées illisibles ignorées ; bouton incomplet masqué ; image avec version', () => {
  assert.deepStrictEqual(B.readBanner([]), { ...B.DEFAULTS, image: null }); assert.deepStrictEqual(B.readBanner([{ key: 'school_name', value: 'X' }, { key: 'hr_work_days', value: '1' }]), { ...B.DEFAULTS, image: null });
  const r = B.readBanner([{ key: 'banner_title', value: 'Station' }, { key: 'banner_overlay', value: '999' }, { key: 'banner_text', value: 'rouge' }, { key: 'banner_enabled', value: '0' }, { key: 'banner_cta_label', value: 'Go' }, { key: 'banner_cta_link', value: 'javascript:x' }, { key: 'banner_image_ext', value: 'png' }, { key: 'banner_image_v', value: '1762400000000' }]);
  assert.deepStrictEqual([r.title, r.overlay, r.text, r.enabled, r.cta_label, r.cta_link, r.image], ['Station', 35, 'light', 0, '', '', { ext: 'png', v: '1762400000000' }]); assert.strictEqual(B.readBanner([{ key: 'banner_image_ext', value: 'exe' }]).image, null); assert.strictEqual(B.readBanner([{ key: 'banner_cta_label', value: 'Go' }, { key: 'banner_cta_link', value: '#/finance' }]).cta_link, '#/finance');
});
T('images : type réel par les octets (JPEG, PNG, WebP) ; faux types, trop court, trop lourd refusés', () => {
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(20)]), png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]), webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(10)]);
  assert.deepStrictEqual(B.detectImage(jpg), { ext: 'jpg', mime: 'image/jpeg' }); assert.deepStrictEqual(B.detectImage(png), { ext: 'png', mime: 'image/png' }); assert.deepStrictEqual(B.detectImage(webp), { ext: 'webp', mime: 'image/webp' });
  assert.strictEqual(B.detectImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')), null, 'SVG refusé'); assert.strictEqual(B.detectImage(Buffer.from('GIF89a' + 'x'.repeat(30))), null); assert.strictEqual(B.detectImage(Buffer.alloc(5)), null); assert.strictEqual(B.detectImage('texte'), null); assert.strictEqual(B.detectImage(Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE'), Buffer.alloc(10)])), null);
  assert.strictEqual(st(() => B.detectImage(Buffer.concat([jpg, Buffer.alloc(B.MAX_IMAGE)]))), 413);
});
console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);

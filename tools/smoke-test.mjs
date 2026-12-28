// Duman testi: her oyunu ses açıkken rastgele oynatır; konsol hatalarını,
// başarısız istekleri ve klibi olmayan cümleleri raporlar. Hata varsa çıkış kodu 1.
// Kullanım: CHROME=1 BASE=http://localhost:8090/site/index.html node tools/smoke-test.mjs [tr|en]
import { chromium } from 'playwright';
import { readFileSync } from 'fs';
import { clipKey, splitSentences } from '../src/core/voice.js';

const lang = process.argv[2] || 'tr';
const BASE = process.env.BASE || 'http://localhost:8080/';
const GAMES = ['hayvanlar','balonlar','sayilar','sekiller','hafiza','muzik','boyama','harfler','yapboz','oruntu','besle','saklambac','duygular','araclar','hava'];
const index = new Set(JSON.parse(readFileSync('voice/index.json', 'utf8')));

const b = await chromium.launch({ ...(process.env.CHROME ? { channel: 'chrome' } : {}), args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
const errors = [], badReq = [], clips = new Map(), real = new Map();
p.on('pageerror', e => errors.push('pageerror: ' + e.message));
p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
p.on('response', r => {
  const u = r.url();
  if (u.includes('/voice/') && u.endsWith('.mp3')) clips.set(u, r.status());
  const g = u.match(/audio\/((?:hayvan|arac|hava)-[a-z]+)\.mp3/);
  if (g) real.set(g[1], r.status());
  if (r.status() >= 400) badReq.push(r.status() + ' ' + u);
});
await p.addInitScript(() => { window.__lines = []; window.__collectVoice = o => window.__lines.push(o); });
await p.goto(BASE);
await p.click('.btn-start');
await p.evaluate(l => { const s = window.__macera.store.settings; s.voice = true; s.localVoice = false; s.lang = l; }, lang);
await p.waitForTimeout(1500);
for (const g of GAMES) {
  await p.evaluate(g => window.__macera.openGame(g), g);
  await p.waitForTimeout(800);
  for (let i = 0; i < 18; i++) {
    await p.evaluate(() => {
      const sel = '.choice,.num-btn,.lt-tile,.pt-opt,.mcard,.fd-fruit,.wx-item,.swatch,.cpage .rg,.xbar,.mole-pop,.fruit,.piece,.hole,.cdone,.balloon';
      const els = [...document.querySelectorAll(sel)].filter(e => e.offsetParent !== null);
      if (!els.length) return;
      const e = els[(Math.random() * els.length) | 0];
      e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 }));
      e.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 }));
      e.click && e.click();
    });
    await p.waitForTimeout(250);
  }
  await p.evaluate(() => { const c = document.querySelector('.overlay.cele .btn-sea'); c ? c.click() : document.querySelector('.game-screen .btn-sea')?.click(); });
  await p.waitForTimeout(600);
}
const lines = await p.evaluate(() => window.__lines);
await b.close();

const said = new Set();
for (const o of lines) for (const t of splitSentences(o.text)) if (o.lang === lang) said.add(t);
const missing = [...said].filter(t => !index.has(clipKey(lang, t)));
const okClips = [...clips.values()].filter(s => s < 400).length;
console.log(`oyun ${GAMES.length}, söylenen ${lang} cümle ${said.size}, klibi eksik ${missing.length}, indirilen klip ${okClips}/${clips.size}`);
console.log(`gerçek ses: ${[...real].map(([k, v]) => v < 400 ? k : k + '!' + v).join(', ') || 'yok'}`);
missing.slice(0, 20).forEach(t => console.log('  eksik:', t));
errors.forEach(e => console.log('  HATA', e));
badReq.forEach(e => console.log('  İSTEK', e));
process.exit(errors.length || badReq.length || (lang === 'tr' && missing.length) ? 1 : 0);

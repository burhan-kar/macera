// Oyunların kurabileceği bütün değişkenli cümleleri kaynak verilerden sayar.
// Rastgele oynatmanın kaçırdığı birleşimleri (ör. "File 2 kiraz ver!") de kapsar.
// Kullanım: node tools/all-lines.mjs [mevcut-liste.json] > liste.json
// Çıktı split-lines.mjs ile aynı biçimde: [{lang, text, key}], Türkçe önce.
// Not: Buradaki şablonlar src/games/*.js içindekilerle aynı olmalı; oyunda bir cümle değişirse burayı da güncelleyin.
import { readFileSync } from 'fs';
import { ANIMALS, FRUITS, SHAPES } from '../src/core/art.js';
import { EMOTIONS, VEHICLES, WEATHER, CLOTHES } from '../src/core/art2.js';
import { PAGES } from '../src/core/pages.js';
import { PRAISE } from '../src/core/ui.js';
import { clipKey, splitSentences } from '../src/core/voice.js';
import * as feed from '../src/games/feed.js';
import * as letters from '../src/games/letters.js';
import * as numbers from '../src/games/numbers.js';
import * as patterns from '../src/games/patterns.js';
import * as shapes from '../src/games/shapes.js';
import * as weather from '../src/games/weather.js';
import * as balloons from '../src/games/balloons.js';
import * as music from '../src/games/music.js';

const out = new Map();
const add = (lang, text) => {
  for (const t of splitSentences(text)) { const key = clipKey(lang, t); if (!out.has(key)) out.set(key, { lang, text: t, key }); }
};
const both = o => { add('tr', o.tr); add('en', o.en); };
const lowTR = s => s.toLocaleLowerCase('tr');
const capTR = s => s.charAt(0).toLocaleUpperCase('tr') + s.slice(1);
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

// Hayvanlar, Yapboz, Albüm: "Kedi! Miyav!", "Bu kedi. Köpeği bul!"
for (const a of ANIMALS) {
  both({ tr: `${a.name.tr}! ${a.sound.tr}`, en: `${a.name.en}! ${a.sound.en}` });
  both({ tr: `${a.acc.tr} bul!`, en: `Find ${a.acc.en}!` });
  both({ tr: `Bu ${a.name.tr}.`, en: `This is a ${a.name.en}.` });
  both(a.name);
  // Saklambaç
  both({ tr: `${a.acc.tr} yakala!`, en: `Catch ${a.acc.en}!` });
  both({ tr: `O ${lowTR(a.name.tr)}!`, en: `That's a ${a.name.en.toLowerCase()}!` });
  // Kutlama çıkartması
  both({ tr: `Sana yeni bir ${a.name.tr} çıkartması!`, en: `Here is a new ${a.name.en} sticker!` });
}
PRAISE.forEach(both);
for (const n of range(1, ANIMALS.length)) both({ tr: `${n} çıkartman var! Harika!`, en: `You have ${n} stickers! Great!` });

// Hayvanı Besle
const fn = feed.ROUNDS.map(r => r.n);
for (const a of ANIMALS.filter(a => feed.DAT[a.id])) both({ tr: `${a.name.tr} acıktı!`, en: `${a.acc.en.charAt(0).toUpperCase() + a.acc.en.slice(1)} is hungry!` });
for (const n of fn) for (const f of FRUITS) both({ tr: `Ona ${n} ${f.name.tr} ver!`, en: `Give it ${n} ${n === 1 ? f.en1 : f.name.en}!` });
for (const f of FRUITS) both({ tr: `Hayır, ben ${f.name.tr} istiyorum!`, en: `No, I want ${f.name.en}!` });
for (const n of fn) both({ tr: `${feed.NUM.tr[n]}! Mmm, çok doydum, teşekkürler!`, en: `${feed.NUM.en[n]}! Yum, I'm full, thank you!` });

// Sayılar
const nmax = Math.max(...numbers.RANGES.flat());
for (const f of FRUITS) {
  for (const n of range(1, nmax)) both({ tr: `Evet! ${numbers.NUM.tr[n]} ${f.name.tr}!`, en: `Yes! ${numbers.NUM.en[n]} ${n === 1 ? f.name.en.replace(/(ies|s)$/, m => (m === 'ies' ? 'y' : '')) : f.name.en}!` });
  both({ tr: `Kaç tane ${f.name.tr} var? Dokunarak say!`, en: `How many ${f.name.en}? Tap to count!` });
}

// Harfler (Türkçe ve İngilizce alfabe; "ikisi" ayarında Türkçe alfabe kullanılır)
for (const lng of ['tr', 'en']) {
  const ABC = lng === 'en' ? letters.EN_ABC : letters.TR_ABC;
  const sayL = l => (lng === 'en' ? l : letters.TR_SAY[l] || l);
  const firstOf = w => (lng === 'en' ? w.charAt(0).toUpperCase() : w.charAt(0).toLocaleUpperCase('tr'));
  for (const it of letters.ITEMS) {
    const word = it.word[lng];
    const L = firstOf(word);
    const lines = { tr: `${sayL(L)}! ${word}!`, en: `${sayL(L)}! ${word}!` };
    const ask = { tr: `${word}! ${word} hangi harfle başlar?`, en: `${word}! What letter does ${word} start with?` };
    // "İkisi" ayarında İngilizce kısım yalnızca kelimenin İngilizcesidir (say'in ikinci argümanı)
    if (lng === 'en') { add('en', lines.en); add('en', ask.en); } else { add('tr', lines.tr); add('tr', ask.tr); add('en', it.word.en); }
  }
  for (const l of ABC) {
    if (lng === 'en') add('en', `That is ${l}. Try again!`);
    else { add('tr', `Bu harf ${sayL(l)}. Bir daha dene!`); add('en', `That is ${l}. Try again!`); }
  }
}

// Örüntü
for (const it of [...patterns.fruitItems(), ...patterns.shapeItems()]) both({ tr: `Evet! Sırada ${it.name.tr} vardı!`, en: `Yes! Next comes the ${it.name.en}!` });

// Şekiller
for (const s of SHAPES) {
  both({ tr: `${shapes.ACC[s.id]} yerine koy!`, en: `Put the ${s.name.en.toLowerCase()} in its place!` });
  both({ tr: `${s.name.tr}!`, en: `${s.name.en}!` });
  both({ tr: `O bir ${lowTR(s.name.tr)}.`, en: `That is a ${s.name.en.toLowerCase()}.` });
  both({ tr: `Bu bir ${lowTR(s.name.tr)}!`, en: `This is a ${s.name.en.toLowerCase()}!` });
}

// Duygular
for (const e of EMOTIONS) {
  both({ tr: `${e.name.tr}! ${e.line.tr}`, en: `${e.name.en}! ${e.line.en}` });
  both({ tr: `Bu ${lowTR(e.name.tr)} bir yüz. ${e.name.tr} olanı bul!`, en: `This face is ${e.name.en.toLowerCase()}. Find the ${e.name.en.toLowerCase()} one!` });
  both({ tr: `${e.name.tr} olan hangisi?`, en: `Which one is ${e.name.en.toLowerCase()}?` });
}

// Araçlar
for (const v of VEHICLES) {
  both({ tr: `${v.name.tr}! ${v.sound.tr}`, en: `${v.name.en}! ${v.sound.en}` });
  both({ tr: `Bu ${lowTR(v.name.tr)}. ${v.acc.tr} bul! ${v.sound.tr}`, en: `This is a ${v.name.en.toLowerCase()}. Find ${v.acc.en}! ${v.sound.en}` });
}

// Hava Durumu
for (const w of WEATHER) {
  both({ tr: `Harika! ${w.name.tr} havada ${w.wear.tr} tam olur.`, en: `Great! On a ${w.name.en.toLowerCase()} day ${w.wear.en} is just right.` });
  both({ tr: `${weather.LOC[w.id].tr} Pofi ne giysin?`, en: `${weather.LOC[w.id].en} What should Pofi wear?` });
}
for (const c of Object.values(CLOTHES)) {
  both({ tr: `${capTR(c.tr)} bu havaya uymaz.`, en: `A ${c.en} is not right for this weather.` });
  both({ tr: `${c.tr}! Bir tane daha lazım.`, en: `${c.en}! One more is needed.` });
}

// Balonlar, Boyama, Müzik
for (const c of balloons.COLORS) both({ tr: `${capTR(c.name.tr)} balonları patlat!`, en: `Pop the ${c.name.en} balloons!` });
for (const p of PAGES) {
  both({ tr: `Harika bir ${lowTR(p.name.tr)} oldu!`, en: `What a great ${p.name.en.toLowerCase()}!` });
  both({ tr: `${p.name.tr} boyayalım! Bir renk seç, sonra resme dokun.`, en: `Let's color the ${p.name.en.toLowerCase()}! Pick a color, then tap the picture.` });
}
for (const s of music.SONGS) both({ tr: `${s.name.tr} şarkısını çalalım! Parlayan tuşa dokun.`, en: `Let's play ${s.name.en}! Tap the glowing bar.` });

// "İkisi" ayarında ikinci argümanla söylenen çıplak İngilizce adlar
for (const x of [...ANIMALS, ...VEHICLES, ...EMOTIONS, ...WEATHER, ...SHAPES, ...balloons.COLORS]) add('en', x.name.en);

// Oyunda toplanmış sabit cümleler (ör. önceki liste) de eklensin
if (process.argv[2]) for (const o of JSON.parse(readFileSync(process.argv[2], 'utf8'))) if (!out.has(o.key)) out.set(o.key, o);

const arr = [...out.values()].sort((a, b) => (a.lang === b.lang ? a.key.localeCompare(b.key) : a.lang === 'tr' ? -1 : 1));
process.stdout.write(JSON.stringify(arr, null, 1));
console.error('toplam', arr.length, '| tr:', arr.filter(a => a.lang === 'tr').length, '| en:', arr.filter(a => a.lang === 'en').length);

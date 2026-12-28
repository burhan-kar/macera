// Gerçek hayvan, araç ve hava sesleri: CC0 kaynaklardan indirir, kırpar, ses düzeyini eşitler.
// Çıktı: audio/<ad>.mp3 ve audio/KAYNAKLAR.txt (lisans listesi).
// Kullanım: node tools/real-sfx.mjs   (ffmpeg ve curl gerekir)
import { execFileSync } from 'child_process';
import { mkdirSync, existsSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const BSB = id => ({ url: `https://bigsoundbank.com/UPLOAD/mp3/${id}.mp3`, page: `https://bigsoundbank.com/sound-${id}.html`, by: 'Joseph Sardin / BigSoundBank.com', lic: 'CC0 1.0' });
const WC = (file, by = 'Wikimedia Commons') => ({ url: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}`, page: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, '_'))}`, by, lic: 'CC0 1.0' });

// kind: 'fx' kısa efekt (-16 LUFS), 'amb' ortam sesi (-24 LUFS, yumuşak giriş/çıkış)
// parts: [başlangıç, süre] parçaları; birden fazlaysa araya kısa boşlukla eklenir
const LIST = [
  { name: 'hayvan-kedi', src: BSB('0098'), parts: [[0.05, 1.9]], kind: 'fx', note: 'Small mewing of a cat' },
  { name: 'hayvan-kopek', src: BSB('0288'), parts: [[0.3, 1.5]], kind: 'fx', note: 'Barking Dogs' },
  { name: 'hayvan-kurbaga', src: BSB('0819'), parts: [[0.0, 1.15]], kind: 'fx', hp: 150, note: 'One frog' },
  { name: 'hayvan-ordek', src: BSB('0276'), parts: [[0.15, 1.9]], kind: 'fx', note: 'Ducks' },
  { name: 'hayvan-fil', src: WC('Elephant voice - trumpeting.ogg'), parts: [[0.12, 1.32]], kind: 'fx', hp: 180, note: 'Elephant voice - trumpeting' },
  { name: 'arac-araba', src: WC('Car Horn.wav'), parts: [[0.52, 0.42], [2.08, 0.45]], gap: 0.12, kind: 'fx', note: 'Car Horn' },
  { name: 'arac-otobus', src: BSB('3593'), parts: [[0.05, 1.6]], kind: 'fx', note: 'Bus horns' },
  { name: 'arac-itfaiye', src: BSB('0886'), parts: [[0.27, 3.6]], kind: 'fx', note: 'Gendarmerie, Outdoor Siren (iki tonlu siren)' },
  { name: 'arac-ucak', src: BSB('2478'), parts: [[4.0, 4.5]], kind: 'fx', fade: 0.6, note: 'Passage of Small Propeller Plane' },
  { name: 'arac-gemi', src: WC('Cruise ship Albatros ship horn.ogg'), parts: [[5.2, 3.2]], kind: 'fx', fade: 0.5, note: 'Cruise ship Albatros ship horn' },
  { name: 'arac-tren', src: BSB('3015'), parts: [[2.85, 1.65]], kind: 'fx', note: 'Steam locomotive, stop (düdük)' },
  { name: 'arac-helikopter', src: BSB('0113'), parts: [[4.0, 3.5]], kind: 'fx', fade: 0.5, note: 'Helicopter (Transition)' },
  { name: 'hava-gunesli', src: BSB('0100'), parts: [[25, 8]], kind: 'amb', note: 'Forest (kuş sesleri)' },
  { name: 'hava-yagmurlu', src: BSB('2679'), parts: [[3, 8]], kind: 'amb', note: 'Rain Under an Umbrella' },
  { name: 'hava-karli', src: BSB('0908'), parts: [[10, 8]], kind: 'amb', vol: -30, note: 'Wind in Tall Grass (hafif rüzgâr)' },
  { name: 'hava-bulutlu', src: BSB('0097'), parts: [[10, 8]], kind: 'amb', note: 'Countryside' },
  { name: 'hava-ruzgarli', src: BSB('0625'), parts: [[22, 8]], kind: 'amb', note: 'Strong Wind in a Village' },
  { name: 'hava-firtinali', src: BSB('1296'), parts: [[0, 9]], kind: 'amb', vol: -21, note: 'Thunder and Rain on Car Windshield' },
];

const tmp = join(tmpdir(), 'macera-real-sfx');
mkdirSync(tmp, { recursive: true });
const ff = args => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);

for (const s of LIST) {
  const raw = join(tmp, s.name + '.src');
  if (!existsSync(raw)) {
    execFileSync('curl', ['-sfL', '-A', 'MaceraAdasi/1.0 (educational game)', '-o', raw, s.src.url]);
  }
  const fade = s.fade ?? (s.kind === 'amb' ? 1.2 : 0.03);
  const pieces = s.parts.map(([ss, d], i) => {
    const p = join(tmp, `${s.name}-${i}.wav`);
    const af = [s.hp ? `highpass=f=${s.hp}` : 'highpass=f=60', `afade=t=in:d=${Math.min(fade, d / 4)}`, `afade=t=out:st=${d - Math.min(fade, d / 4)}:d=${Math.min(fade, d / 4)}`];
    ff(['-ss', String(ss), '-t', String(d), '-i', raw, '-ac', '1', '-ar', '44100', '-af', af.join(','), p]);
    return p;
  });
  let joined = pieces[0];
  if (pieces.length > 1) {
    joined = join(tmp, `${s.name}-all.wav`);
    const gap = s.gap ?? 0.1;
    const inputs = pieces.flatMap(p => ['-i', p]);
    const silence = `aevalsrc=0:d=${gap}:s=44100[g]`;
    const chain = pieces.map((_, i) => `[${i}:a]`).join('[g]');
    ff([...inputs, '-filter_complex', `${silence};${pieces.length > 2 ? '' : ''}${chain}concat=n=${pieces.length * 2 - 1}:v=0:a=1`, joined]);
  }
  const lufs = s.vol ?? (s.kind === 'amb' ? -24 : -16);
  ff(['-i', joined, '-af', `loudnorm=I=${lufs}:TP=-1.5:LRA=11`, '-ar', '44100', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', s.kind === 'amb' ? '64k' : '80k', `audio/${s.name}.mp3`]);
  console.log('hazır', s.name);
}

writeFileSync('audio/KAYNAKLAR.txt', [
  'Gerçek hayvan, araç ve hava sesleri (tools/real-sfx.mjs ile kırpılıp eşitlendi).',
  'Hepsi CC0 1.0 (kamu malı): ticari kullanım serbest, isim belirtmek zorunlu değil; teşekkür olarak listeleniyor.',
  '',
  ...LIST.map(s => `${s.name}.mp3 — "${s.note}" — ${s.src.by} — ${s.src.lic} — ${s.src.page}`),
  '',
].join('\n'));
console.log(LIST.length, 'ses, audio/KAYNAKLAR.txt yazıldı');

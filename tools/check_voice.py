"""Üretilen sesleri faster-whisper ile yazıya döküp metinle karşılaştırır.

    ~/.macera-tts/bin/python -I tools/check_voice.py liste.json wav_klasörü [tr|en] > rapor.json

Her ses için: söylenen metin, benzerlik (0-1), konuşmanın bittiği an ve dosya süresi.
Benzerlik düşükse ya da konuşmadan sonra uzun boşluk/ek ses varsa "sorun" işaretlenir.
"""
import json, os, re, sys, unicodedata, difflib
from faster_whisper import WhisperModel

liste, wavdir = sys.argv[1], sys.argv[2]
dil = sys.argv[3] if len(sys.argv) > 3 else None
items = [x for x in json.load(open(liste)) if (dil is None or x["lang"] == dil) and os.path.exists(f"{wavdir}/{x['key']}.wav")]
model = WhisperModel("small", device="cpu", compute_type="int8")


def sade(t):
    t = t.replace("I", "ı").replace("İ", "i").lower()
    t = unicodedata.normalize("NFD", t)
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9ı ]+", " ", t).split()


out = []
for n, it in enumerate(items, 1):
    segs, info = model.transcribe(f"{wavdir}/{it['key']}.wav", language=it["lang"], beam_size=3,
                                  word_timestamps=True, vad_filter=False)
    segs = list(segs)
    said = " ".join(s.text.strip() for s in segs).strip()
    words = [w for s in segs for w in (s.words or [])]
    end = words[-1].end if words else 0
    a, b = " ".join(sade(it["text"])), " ".join(sade(said))
    sim = difflib.SequenceMatcher(None, a, b).ratio()
    kisa = len(a.replace(" ", "")) <= 3
    sorun = bool((sim < (0.5 if kisa else 0.75)) or (info.duration - end > 1.2))
    out.append(dict(key=it["key"], text=it["text"], said=said, sim=round(sim, 2),
                    end=round(float(end), 2), dur=round(float(info.duration), 2), sorun=sorun))
    print(f"{n}/{len(items)} {sim:.2f} {'!!' if sorun else ''} {it['text']} → {said}", file=sys.stderr, flush=True)
json.dump(out, sys.stdout, ensure_ascii=False, indent=1)

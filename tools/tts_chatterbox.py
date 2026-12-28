"""Chatterbox Multilingual (MIT lisanslı, Resemble AI) ile cümle listesini seslendirir.
Her cümle için aday üretir, faster-whisper ile yazıya döküp metne en uygun adayı seçer.

    ~/.macera-tts/bin/python -I tools/tts_chatterbox.py liste.json wav_klasörü [--dil tr] [--yeniden anahtarlar.txt]

Var olan <anahtar>.wav atlanır (yarıda kalırsa yeniden çalıştırmak güvenli). --yeniden ile verilen
anahtarlar baştan üretilir. Her seçim wav_klasörü/rapor.jsonl dosyasına yazılır.

Kurulum (bir kez):
    brew install python@3.11
    python3.11 -m venv ~/.macera-tts
    ~/.macera-tts/bin/pip install chatterbox-tts faster-whisper "setuptools<81"
"""
import argparse, difflib, json, os, re, time, unicodedata
import torch, torchaudio

ap = argparse.ArgumentParser()
ap.add_argument("liste"); ap.add_argument("out")
ap.add_argument("--dil"); ap.add_argument("--yeniden")
A = ap.parse_args()
os.makedirs(A.out, exist_ok=True)

# Model dosyaları CUDA'da kaydedilmiş: Mac'te önce CPU'ya yükle
_load = torch.load
torch.load = lambda *a, **k: _load(*a, **{**k, "map_location": torch.device("cpu")})
from chatterbox.mtl_tts import ChatterboxMultilingualTTS
from faster_whisper import WhisperModel

dev = "mps" if torch.backends.mps.is_available() else "cpu"
tts = ChatterboxMultilingualTTS.from_pretrained(device=torch.device(dev))
asr = WhisperModel("small", device="cpu", compute_type="int8")
print("modeller hazır", dev, flush=True)

# Adaylar: önce neşeli, tutmazsa daha dengeli ayarlar (exaggeration, cfg_weight, tohum)
ADAYLAR = [(0.8, 0.35, 7), (0.8, 0.35, 11), (0.6, 0.5, 7), (0.6, 0.5, 11), (0.45, 0.5, 23), (0.7, 0.45, 42)]


def sade(t):
    t = t.replace("I", "ı").replace("İ", "i").lower()
    t = "".join(c for c in unicodedata.normalize("NFD", t) if unicodedata.category(c) != "Mn")
    return " ".join(re.sub(r"[^a-z0-9ı ]+", " ", t).split())


SAYI = {
    "tr": "sıfır bir iki üç dört beş altı yedi sekiz dokuz on".split(),
    "en": "zero one two three four five six seven eight nine ten".split(),
}


def yazi(text, lang):
    """Rakamları kelimeyle yazar: model "3"ü yanlış okuyor, Whisper da "üç" yerine "3" yazıyor."""
    sozluk = SAYI.get(lang, SAYI["en"])
    return re.sub(r"\b(10|\d)\b", lambda m: sozluk[int(m.group(1))], text)


def uret(text, lang, ex, cfg):
    """Tek sesli harfler ("a!") modelde hata verir: tekrarlı söyletip sonra ilk söylenişte keseriz."""
    text = yazi(text, lang)
    kok = text.rstrip("!.?")
    for metin, tekrar in ((text, False), (kok + ".", False), (kok.upper() + "!", False), (f"{kok}, {kok}!", True)):
        try:
            return tts.generate(metin, language_id=lang, exaggeration=ex, cfg_weight=cfg), tekrar
        except Exception:
            continue
    return None, False


def dinle(wav, lang):
    tmp = f"{A.out}/.aday.wav"
    torchaudio.save(tmp, wav.cpu(), tts.sr)
    segs, _ = asr.transcribe(tmp, language=lang, beam_size=3, word_timestamps=True)
    segs = list(segs)
    words = [w for s in segs for w in (s.words or [])]
    return " ".join(s.text.strip() for s in segs).strip(), words


items = json.load(open(A.liste))
if A.dil:
    items = [x for x in items if x["lang"] == A.dil]
redo = set(open(A.yeniden).read().split()) if A.yeniden else set()
todo = [x for x in items if x["key"] in redo or not os.path.exists(f"{A.out}/{x['key']}.wav")]
print(f"toplam {len(items)}, yapılacak {len(todo)}", flush=True)
rapor = open(f"{A.out}/rapor.jsonl", "a")
t0 = time.time()
for n, it in enumerate(todo, 1):
    hedef = sade(yazi(it["text"], it["lang"]))
    kisa = len(hedef.replace(" ", "")) <= 3
    esik = 0.66 if kisa else 0.88
    best = None
    for i, (ex, cfg, seed) in enumerate(ADAYLAR):
        torch.manual_seed(seed)
        wav, tekrar = uret(it["text"], it["lang"], ex, cfg)
        if wav is None:
            continue
        said, words = dinle(wav, it["lang"])
        if words:
            # Konuşma bitince kalan sesi (uzayan nefes, anlamsız ek) kes; tekrarlıysa ilk sözcükte kes
            son = (words[0].end if tekrar else words[-1].end) + 0.22
            wav = wav[..., : int(min(son, wav.shape[-1] / tts.sr) * tts.sr)]
            if tekrar:
                said = words[0].word.strip()
        sim = difflib.SequenceMatcher(None, hedef, sade(yazi(said, it["lang"]))).ratio()
        if best is None or sim > best[1]:
            best = (wav, sim, said, i + 1)
        if sim >= esik:
            break
    if best is None:
        print(f"{n}/{len(todo)} ATLANDI {it['key']}", flush=True)
        continue
    torchaudio.save(f"{A.out}/{it['key']}.wav", best[0].cpu(), tts.sr)
    iyi = best[1] >= esik
    rapor.write(json.dumps(dict(key=it["key"], text=it["text"], said=best[2], sim=round(best[1], 2),
                                aday=best[3], iyi=iyi), ensure_ascii=False) + "\n"); rapor.flush()
    print(f"{n}/{len(todo)} {best[1]:.2f} aday={best[3]} {'' if iyi else '!! '}{it['text']} → {best[2]}", flush=True)
print("bitti", round((time.time() - t0) / 60, 1), "dk", flush=True)

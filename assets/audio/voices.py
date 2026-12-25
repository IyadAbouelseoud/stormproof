"""The radio voices: speaks every call on the loop in English and Arabic, sends it through a radio, checks it, writes the clips.

    node assets/audio/lines.mjs > lines.json
    uv run --no-project --python 3.12 --with kokoro-onnx==0.6.1 --with onnxruntime==1.32.0 --with torch==2.16.0 \
        --with pocketsphinx==5.1.1 python assets/audio/voices.py lines.json [--only en|ar] [--check] [--fast]
    (through `sh qa/play/turn.sh heavy`; the models come from assets/audio/voices_fetch.py)

Spoken lines are kept in assets/audio/models/cache/, so a rerun only does what changed. --fast: only what is already spoken.
Clips go to web/public/audio/voice/, with index.json (which words are in which file) and manifest-voice.json (how each was made).
The game finds a clip by the words on the screen: change a subtitle and its old clip is silent until this has run again.

Five invented voices. English comes from Kokoro's stock voices. The Arabic model speaks in the voice of a clip, and that clip
is always our own: the English voice says a sentence, the model repeats an Arabic one in that voice, and from there on the
Arabic one is the reference. No recording of a person is used anywhere."""
import hashlib
import json
import re
import subprocess
import sys
import time
import wave
from pathlib import Path

import numpy as np

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
from voice_models import SR, Arabic, English  # noqa: E402

CACHE = HERE / "models" / "cache"
OUT = HERE.parents[1] / "web" / "public" / "audio" / "voice"
TAU = 2 * np.pi

# voice, speed; Arabic seconds a syllable; radio: band low, high, drive, hiss, a small box round the microphone (Hz)
WHO = {
    "systems-lead": dict(en=("bm_george", 1.10), ar=.158, radio=(250, 3300, .65, .0009, 620)),      # calm, unhurried
    "science": dict(en=("bf_emma", 1.10), ar=.156, radio=(280, 3400, .55, .0008, 780)),             # calm, interested
    "power-spacecraft": dict(en=("am_fenrir", 1.18), ar=.148, radio=(260, 3100, .85, .0011, 540)),  # quick, dry
    "orbit-comms": dict(en=("af_sarah", 1.18), ar=.146, radio=(300, 3250, .75, .0010, 900)),        # quick, light
    "ground": dict(en=("am_onyx", 1.08), ar=.160, radio=(270, 3000, 1.0, .0016, 480)),              # far away, on a worse set
}
REF_EN = "This is the control room. We hear you well, and all the numbers look good."
REF_AR = "هُنا غُرْفَةُ التَّحَكُّم. نَسْمَعُكُمْ بِوُضُوح، وَكُلُّ الأَرْقامِ تَبْدُو جَيِّدَة."


# ---- what to read ------------------------------------------------------------------------------
def english(text):
    """The subtitle as it is said. ~ marks a word the storm cuts off."""
    if "climb..." in text or "thr..." in text:
        text = text.replace("climb... ", "climbing~ ").replace("coming thr... ", "coming through~ ").replace("losing y... ", "losing you~ ").replace("we are los...", "we are losing~")
    text = re.sub(r"\bKp (\d)\.(\d)", r"K P \1 point \2", text)
    text = re.sub(r"\bKp\b", "K P", text)
    text = re.sub(r"\bkm\b", "kilometres", text)
    text = re.sub(r"\b(\d+)000\b", r"\1 thousand", text)
    return text if text[-1] in ".~" else text + "."


def arabic():
    out = {}
    for line in (HERE / "voices_ar.txt").read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        shown, said, *values = [x.strip() for x in line.split("|")]
        if not values:
            out[shown] = said
            continue
        for v in values[0].split(";"):
            k, w = v.strip().split("=")
            out[shown.replace("{}", k)] = said.replace("{}", w)
    return out


def syllables(text):
    marks = "ًٌٍَُِ"
    n = 0
    for w in re.sub(r"[.،~]", "", text).split():
        n += sum(c in marks for c in w)
        n += sum(c in "اآوي" and i > 0 and w[i - 1] not in marks + "ْاّ" and (i + 1 == len(w) or w[i + 1] not in marks + "ّْ") for i, c in enumerate(w))
    return max(1, n)


# ---- speaking ----------------------------------------------------------------------------------
def save(path, x, sr=SR):
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(sr)
        f.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())


def read(path):
    with wave.open(str(path), "rb") as f:
        return np.frombuffer(f.readframes(f.getnframes()), "<i2") / 32768


def trim(x, floor=-38, before=.012, after=.05):
    """Speech only: silence at both ends goes, and long gaps inside are shortened, as people on a loop do."""
    w = int(.01 * SR)
    e = np.array([np.sqrt(np.mean(c ** 2)) for c in np.array_split(x, max(1, len(x) // w))])
    on = e > np.max(e) * 10 ** (floor / 20)
    i = np.nonzero(on)[0]
    a, b = i[0], i[-1] + 1
    keep, quiet = [], 0
    for k in range(a, b):
        quiet = 0 if on[k] else quiet + 1
        if quiet <= 24:
            keep.append(x[k * w:(k + 1) * w])
    y = np.concatenate([x[max(0, a * w - int(before * SR)):a * w], *keep, x[b * w:b * w + int(after * SR)]])
    k = int(.006 * SR); y[:k] *= np.linspace(0, 1, k); y[-k:] *= np.linspace(1, 0, k)
    return y


class Speaker:
    def __init__(self, fast):
        self.fast, self.en, self.ar, self.made = fast, None, None, 0

    def keep(self, tag, make):
        f = CACHE / (hashlib.sha1(json.dumps(tag, ensure_ascii=False).encode()).hexdigest()[:20] + ".wav")
        if not f.exists():
            if self.fast:
                return None
            t = time.time()
            save(f, make())
            self.made += 1
            print(f"  spoken in {time.time() - t:5.1f} s:", *[str(x)[:70] for x in tag], flush=True)
        return read(f)

    def english(self, text, who, speed=None):
        v, s = WHO[who]["en"]
        s = speed or s
        def make():
            self.en = self.en or English()
            x = self.en.say(text, v, s)
            return x / np.max(np.abs(x)) * .9
        return self.keep(["en", v, s, text], make)

    def arabic(self, text, who, seed=1, ref=None):
        """ref: (sound, words). Without one, the voice's own Arabic reference."""
        pace = WHO[who]["ar"]
        said = re.sub("~", ".", text)
        sec = pace * syllables(said) + .28 * len(re.findall(r"[.،]", said[:-1])) + .30
        name = ref[2] if ref else f"{who}-4"
        ref = ref or self.reference(who)
        if ref is None:
            return None
        def make():
            self.ar = self.ar or Arabic()
            x = self.ar.say(said, sec, ref[0], ref[1], seed, steps=16)
            return x / np.max(np.abs(x)) * .9
        return self.keep(["ar", name, round(sec, 3), seed, said], make)

    def reference(self, who):
        a = self.english(REF_EN, who, 1.0)
        if a is None:
            return None
        b = self.arabic(REF_AR, who, SEED.get(who, 1), (trim(a), REF_EN, f"{who}-en"))
        return None if b is None else (trim(b), REF_AR)


SEED = {"ground": 2, "science": 2}          # which try at a voice's reference: the one nearest the English voice in pitch
# words -> seed, for a single line: takes the check could tell from all the others, where the first could not be told
RETRY = {
    "اِنْطَلَقَ الصّارُوخ.": 2,
    "تَوَقَّفَ المُحَرِّك. أَنْتَ فِي المَدار.": 3,
    "نَنْتَقِلُ إِلَى الوَضْعِ الآمِن. نَعُودُ بَعْدَ يَوْم.": 2,
    "نَحْنُ أَدْنَى مِنْ خَطِّ التَّوَقُّعاتِ بِـاِثْنَيْ عَشَرَ كِيلُومِتْرًا.": 2,
    "نَحْنُ أَدْنَى مِنْ خَطِّ التَّوَقُّعاتِ بِـمِئَةِ كِيلُومِتْر.": 2,
    "طَلَبُ تَصْوِيرٍ جَدِيد. خَمْسَة مِنْ سِتَّة. ثَلاثَةُ أَشْرِطَةٍ مَرَّةً أُخْرَى.": 2,
}


# ---- the radio ---------------------------------------------------------------------------------
def spec(x, curve, pad=4096):
    y = np.concatenate([x, np.zeros(pad)])
    f = np.maximum(1, np.fft.rfftfreq(len(y), 1 / SR))
    return np.fft.irfft(np.fft.rfft(y) * curve(f), len(y))[:len(x)]


def level(x, target=.16, window=.18):
    """Rides the level the way a set does: quiet words come up, loud ones down, gently."""
    w = int(window * SR)
    e = np.sqrt(np.convolve(x ** 2, np.hanning(w) / np.sum(np.hanning(w)), "same")) + 1e-9
    g = (target / np.maximum(e, .12 * np.max(e))) ** .55
    return x * g


def radio(x, who, r):
    lo, hi, drive, hiss, box = WHO[who]["radio"]
    band = lambda f: 1 / np.sqrt(1 + (lo / f) ** 6) / np.sqrt(1 + (f / hi) ** 10)
    # A lift where consonants live, a little of the microphone's own body.
    tone = lambda f: band(f) * (1 + .9 * np.exp(-(np.log2(f / 2300) / .75) ** 2)) * (1 + .35 * np.exp(-(np.log2(f / box) / .25) ** 2))
    y = level(spec(x, tone))
    y = y / (np.percentile(np.abs(y), 99.5) + 1e-9)
    y = np.tanh(y * drive * .8) / np.tanh(drive * .8)
    # The set opens before the word, closes after it, and in between there is always a little noise.
    head, tail = int(.075 * SR), int(.135 * SR)
    n = head + len(y) + tail
    noise = spec(r.standard_normal(n + 64), band)[:n]
    noise /= np.std(noise)
    gate = np.ones(n)
    k = int(.004 * SR); gate[:k] = np.linspace(0, 1, k)
    end = n - int(.105 * SR)                                   # the squelch tail: noise jumps up, then is cut
    lift = np.ones(n) * hiss * 4; lift[end:] = .085; lift[:int(.02 * SR)] = .05
    lift = np.convolve(lift, np.ones(48) / 48, "same")
    gate[-int(.012 * SR):] = np.linspace(1, 0, int(.012 * SR)) ** 2
    out = np.zeros(n); out[head:head + len(y)] = y
    out = spec(out, band)
    out = out / (np.max(np.abs(out)) + 1e-9) * .8 + noise * lift
    return out * gate


def broken(parts, who, r):
    """The storm's own line: each part ends in the middle of a word, and noise falls into the hole."""
    out = []
    for i, p in enumerate(parts):
        x = radio(p, who, r)[:-int(.125 * SR)]                 # no clean closing: it is cut
        n = int((.30 if i < len(parts) - 1 else .42) * SR)
        lo, hi = WHO[who]["radio"][:2]
        noise = spec(r.standard_normal(n), lambda f: 1 / np.sqrt(1 + (lo / f) ** 6) / np.sqrt(1 + (f / hi) ** 10))
        noise = noise / np.std(noise) * .10 * np.exp(-np.arange(n) / SR / .13) * (r.uniform(.3, 1, n // 400 + 1).repeat(400)[:n])
        crack = np.zeros(n)
        for at in r.integers(0, n // 2, 5): crack[at] = r.uniform(-.5, .5)
        out += [x, noise + spec(crack, lambda f: 1 / np.sqrt(1 + (f / hi) ** 6))]
    y = np.concatenate(out)
    k = int(.03 * SR); y[-k:] *= np.linspace(1, 0, k)
    return y


# ---- measuring ---------------------------------------------------------------------------------
def lufs(x, sr=SR):
    """ITU-R BS.1770-4 for one channel: K-weighting, 400 ms blocks, both gates."""
    f = np.fft.rfftfreq(len(x) + 4096, 1 / sr)
    y = np.fft.irfft(np.fft.rfft(x, len(x) + 4096) * k_weight(f, sr), len(x) + 4096)[:len(x)]
    w, h = int(.4 * sr), int(.1 * sr)
    if len(y) < w:
        y = np.concatenate([y, np.zeros(w - len(y))])
    p = np.array([np.mean(y[i:i + w] ** 2) for i in range(0, len(y) - w + 1, h)]) + 1e-12
    L = -.691 + 10 * np.log10(p)
    p = p[L > -70]
    if not len(p): return -70.0
    p = p[-.691 + 10 * np.log10(p) > -.691 + 10 * np.log10(np.mean(p)) - 10]
    return float(-.691 + 10 * np.log10(np.mean(p)))


def k_weight(f, sr):
    """The two filters of BS.1770 as published for 48 kHz, read off at any frequency."""
    z = np.exp(-1j * TAU * np.asarray(f) / 48000)
    a = (1.53512485958697 - 2.69169618940638 * z + 1.19839281085285 * z ** 2) / (1 - 1.69065929318241 * z + .73248077421585 * z ** 2)
    b = (1 - 2 * z + z ** 2) / (1 - 1.99004745483398 * z + .99007225036621 * z ** 2)
    return a * b


def true_peak(x):
    n = len(x)
    return float(np.max(np.abs(np.fft.irfft(np.fft.rfft(x), 4 * n) * 4)))


# ---- all of it ---------------------------------------------------------------------------------
LUFS, PEAK = -17.0, -2.5


def main():
    args = sys.argv[1:]
    only = args[args.index("--only") + 1] if "--only" in args else None
    lines = json.loads(Path(args[0]).read_text(encoding="utf-8"))
    ar = arabic()
    sp = Speaker("--fast" in args)
    OUT.mkdir(parents=True, exist_ok=True)
    index, entries, faults, silent = {"en": [], "ar": []}, [], [], []
    for ln in lines:
        lang, who, text = ln["lang"], ln["from"], ln["text"]
        if only and lang != only and not sp.fast:
            pass
        said = english(text) if lang == "en" else ar.get(text)
        if said is None:
            silent.append(text); continue
        parts = [p.strip() for p in said.split("~") if p.strip()] if "~" in said else None
        speak = (lambda s: sp.english(s, who)) if lang == "en" else (lambda s: sp.arabic(s, who, RETRY.get(s, 1)))
        if only and lang != only:
            hold, sp.fast = sp.fast, True
            raw = [speak(p) for p in (parts or [said])]
            sp.fast = hold
        else:
            raw = [speak(p) for p in (parts or [said])]
        if any(x is None for x in raw):
            silent.append(text); continue
        r = np.random.default_rng(int(hashlib.sha1((who + text).encode()).hexdigest()[:8], 16))
        raw = [trim(x) for x in raw]
        if parts:
            y = broken([x[:-int(c * SR)] for x, c in zip(raw, (.17, .10, .22))], who, r)
        else:
            y = radio(raw[0], who, r)
        y *= 10 ** ((LUFS - lufs(y)) / 20)
        over = 10 ** (PEAK / 20)
        for _ in range(2):
            y = np.where(np.abs(y) > .75 * over, np.sign(y) * (.75 * over + .25 * over * np.tanh((np.abs(y) - .75 * over) / (.25 * over))), y)
            y *= 10 ** (min(0, LUFS - lufs(y)) / 20)
        name = f"{lang}-{hashlib.sha1((who + text).encode()).hexdigest()[:8]}.mp3"
        dest = OUT / name
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-", "-map_metadata", "-1",
                        "-fflags", "+bitexact", "-flags:a", "+bitexact", "-c:a", "libmp3lame", "-b:a", "32k", str(dest)],
                       input=(np.clip(y, -1, 1) * 32767).round().astype("<i2").tobytes(), check=True)
        sec = len(y) / SR
        index[lang].append([text, who, name, round(sec, 2), ln["scene"]])
        L, P = lufs(y), 20 * np.log10(true_peak(y))
        entries.append(dict(file=f"voice/{name}", lang=lang, station=who, words=text, seconds=round(sec, 2), lufs=round(L, 1), peakDb=round(P, 1), bytes=dest.stat().st_size))
        n = syllables(said) if lang == "ar" else max(1, len(re.findall(r"[aeiouy]+", re.sub(r"\d", "ae", said.lower()))))
        rate = (sec - .21) / n
        if not .09 < rate < .34 and n > 2: faults.append(f"{lang} {rate:.2f} s a syllable: {text}")
        if P > -1: faults.append(f"{lang} peak {P:.1f}: {text}")
    keep = {e["file"].split("/")[1] for e in entries}
    for f in OUT.glob("*.mp3"):
        if f.name not in keep: f.unlink()
    (OUT / "index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (OUT.parent / "manifest-voice.json").write_text(json.dumps({
        "note": "Synthetic speech, made on this computer by assets/audio/voices.py. No recording of a person was used, not as a source and not as a reference. "
                "English: Kokoro-82M v1.0 (hexgrad, Apache-2.0; ONNX export by onnx-community, revision 1939ad2a), stock voices "
                + ", ".join(f"{k}: {v['en'][0]}" for k, v in WHO.items()) + ". Arabic: SILMA TTS v1 (silma-ai, Apache-2.0, revision 226dd7a6), speaking in the voice of a clip made with Kokoro; "
                "sound from its frames by Vocos (charactr/vocos-mel-24khz, MIT). The models do not ship. Radio sound added by the same script.",
        "made": time.strftime("%Y-%m-%d"), "licence": "Clips: made for this project. Models: Apache-2.0 (Kokoro, SILMA), MIT (Vocos).", "files": entries}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(len(entries), "clips,", sum(e["bytes"] for e in entries) // 1024, "KB,", sp.made, "newly spoken")
    if silent: print("silent:", len(silent), silent[:6])
    for f in faults: print("LOOK:", f)


if __name__ == "__main__":
    main()

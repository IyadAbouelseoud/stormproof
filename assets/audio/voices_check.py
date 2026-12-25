"""Listens to the voices without ears, as far as arithmetic can.

    uv run --no-project --python 3.12 --with pocketsphinx==5.1.1 --with numpy python assets/audio/voices_check.py lines.json

English: a small recogniser (PocketSphinx, its model comes inside the package) writes down what it hears; the share of the words
that came through is printed. It is a weak recogniser, so what counts is the comparison: with the radio and without it.
Arabic: no recogniser is to be had without a download, so the same one is taught our Arabic sentences, spelled in the nearest
English sounds, and has to say which of them all a clip is. English clips get the same test, to show what the test is worth.
This tells whether the right sounds are there in the right order. It cannot tell whether a line is well spoken.
Both: the voice's pitch and its spread, which is how we know that five people sound like five people."""
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
HERE = Path(__file__).parent
VOICE = HERE.parents[1] / "web" / "public" / "audio" / "voice"
SR = 16000


def decode(path):
    raw = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", str(path), "-ar", str(SR), "-ac", "1", "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, "<f4").astype(np.float64)


LETTERS = dict(zip("بتثجحخدذرزسشصضطظعغفقكلمنهويءأإؤئآ", "B T TH JH HH HH D DH R Z S SH S D T DH AA G F K K L M N HH W Y - - - - - -".split()))
SUN = "تثدذرزسشصضطظلن"


def sounds(word, last):
    """A vocalised Arabic word in the sounds of an English recogniser: near enough to tell one sentence from another."""
    w = re.sub(r"^([وبلف][َِ]?)?ا?[َِ]?لْ?(?=[%s])" % SUN, lambda m: (m.group(1) or "") + "ا", word) if re.match(r"^([وبف][َِ]?)?ال", word) else word
    w = w.replace("اً", "ً").replace("ًا", "ً")
    out = []
    for i, c in enumerate(w):
        after = w[i + 1:i + 2]
        if c in "َِ" + "ُ":
            if not (last and i == len(w) - 1): out.append({"َ": "AE", "ِ": "IH", "ُ": "UH"}[c])
        elif c in "ًٌٍ":
            out += ["AE", "N"] if c == "ً" else ["IH", "N"] if c == "ٍ" else ["UH", "N"]
        elif c == "ّ" or c == "ْ": pass
        elif c in "اىآ":
            if out and out[-1] == "AE": out[-1] = "AA"
            elif i == 0: out.append("AE" if after == "ل" else "IH")
            else: out.append("AA")
        elif c == "ة":
            if after and after in "ًٌٍَُِ" and not last: out.append("T")
        elif c == "و" and i and after not in tuple("ًٌٍَُِّْ") and out and out[-1] == "UH": out[-1] = "UW"
        elif c == "ي" and i and after not in tuple("ًٌٍَُِّْ") and out and out[-1] == "IH": out[-1] = "IY"
        else:
            p = LETTERS.get(c, "-")
            if p != "-": out.append(p)
    return out or ["AH"]


def grammar(dec, name, sentences):
    """Teaches the recogniser these sentences and no others. sentences: lists of words, each word a list of sounds or a plain word."""
    known, rows = {}, []
    for words in sentences:
        row = []
        for w in words:
            if isinstance(w, str): row.append(w); continue
            k = " ".join(w)
            if k not in known:
                known[k] = f"{name}w{len(known)}"; dec.add_word(known[k], k, True)
            row.append(known[k])
        rows.append(row)
    dec.add_jsgf_string(name, "#JSGF V1.0; grammar g; public <s> = " + " | ".join(" ".join(r) for r in rows) + " ;")
    return [" ".join(r) for r in rows]


def number(n):
    ones = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
    if n < 20: return ones[n]
    if n < 100: return "twenty thirty forty fifty sixty seventy eighty ninety".split()[n // 10 - 2] + (" " + ones[n % 10] if n % 10 else "")
    return ones[n // 100] + " hundred" + (" " + number(n % 100) if n % 100 else "")


def pitch(x):
    """The middle of the voice's pitch and how far it moves, in Hz, from autocorrelation on the louder half."""
    f = [x[i:i + 640] for i in range(0, len(x) - 640, 240)]
    e = np.array([np.std(q) for q in f]); out = []
    for q, a in zip(f, e):
        if a < np.percentile(e, 50): continue
        s = np.fft.irfft(np.abs(np.fft.rfft(q * np.hanning(640), 2048)) ** 1.2)[:300]
        k = 48 + int(np.argmax(s[48:230]))
        if s[k] > .25 * s[0]: out.append(SR / k)
    return (np.median(out), np.percentile(out, 85) - np.percentile(out, 15)) if len(out) > 4 else (0, 0)


def main():
    sys.path.insert(0, str(HERE))
    import voices as V
    index = json.loads((VOICE / "index.json").read_text(encoding="utf-8"))
    said_ar = V.arabic()

    from pocketsphinx import Decoder
    dec = Decoder(samprate=SR, loglevel="FATAL")
    dec.add_word("fairing", "F EH R IH NG", True)
    spell = {"km": "kilometers", "kilometres": "kilometers"}
    tokens = lambda s: [spell.get(w, w) for w in re.findall(r"[a-z']+", re.sub(r"\d+", " ", s.lower()))]
    quiet = np.random.default_rng(0).normal(0, 1e-3, 8000)
    def hears(x):
        dec.start_utt(); dec.process_raw((np.clip(np.concatenate([quiet[:4800], x * .8, quiet]), -1, 1) * 32767).astype("<i2").tobytes(), full_utt=True); dec.end_utt()
        return dec.hyp().hypstr if dec.hyp() else ""
    def share(want, got):
        want, got = tokens(want), tokens(got); hit = 0; j = 0
        for w in want:
            if w in got[j:]: j += got[j:].index(w) + 1; hit += 1
        return hit, len(want)
    sp = V.Speaker(True); a = b = n = 0; voices = {}
    for text, who, file, *_ in index["en"]:
        x = decode(VOICE / file); voices.setdefault(("en", who), []).append(x)
        if "..." in text: continue
        raw = sp.english(V.english(text), who)
        clean = np.interp(np.arange(0, len(raw) / V.SR, 1 / SR), np.arange(len(raw)) / V.SR, raw)
        said = V.english(text); g = hears(x)
        h, w = share(said, g); h0, _ = share(said, hears(clean)); a += h; b += h0; n += w
        if h < .5 * w: print(f"  heard {h}/{w} (clean {h0}): {said} -> {g}")
    print(f"English: words recognised through the radio {a}/{n} = {a / max(1, n):.0%}, without the radio {b}/{n} = {b / max(1, n):.0%}")

    # The harder question, the same for both languages: of all the sentences there are, which one is this?
    def which(name, items):
        texts = sorted({V.english(t) if name == "en" else said_ar[t] for t, *_ in items})
        parts = lambda t: [p for q in t.replace("~", ".").split(".") for p in q.split("،") if p.strip()]
        if name == "en":
            rows = [[w for w in re.findall(r"[a-z']+", re.sub(r"\d+", lambda m: " " + number(int(m[0])) + " ", t.lower()).replace("kilometres", "kilometers"))] for t in texts]
        else:
            rows = [[sounds(w, i == len(p.split()) - 1) for p in parts(t) for i, w in enumerate(p.split())] for t in texts]
        said = grammar(dec, name, rows); dec.activate_search(name); right = 0
        for text, who, file, *_ in items:
            want = said[texts.index(V.english(text) if name == "en" else said_ar[text])]; got = hears(decode(VOICE / file))
            # It may stop before the last word; what it has must then belong to this sentence and to no other.
            fits = {t for t in said if t == got or (got and t.startswith(got + " "))}
            fits = {got} if got in said else fits
            right += fits == {want}
            if fits != {want}: print(f"  not this one: {text}  ->  {texts[said.index(got)] if got in said else 'cannot tell'}")
        dec.activate_search()
        print(f"{name}: {right}/{len(items)} picked out of {len(texts)} sentences")
    if index["ar"]:
        for text, who, file, *_ in index["ar"]: voices.setdefault(("ar", who), []).append(decode(VOICE / file))
        which("ar", index["ar"])
    which("en", index["en"])
    for (lang, who), xs in sorted(voices.items()):
        p = pitch(np.concatenate(xs)); print(f"  {lang} {who:17s} pitch {p[0]:4.0f} Hz, moves {p[1]:3.0f} Hz")


if __name__ == "__main__":
    main()

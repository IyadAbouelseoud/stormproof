"""Measures the sound of the game: every cue by itself, and a whole mission as the mixer plays it.

    node assets/audio/dump.mjs > dump.json
    uv run --no-project --with numpy==2.4.0 --with pillow==12.0.0 python assets/audio/measure.py dump.json out-folder [--lang ar] [--audio folder] [--cues-only|--mix-only]

Prints: loudness (LUFS, ITU-R BS.1770-4), true peak (4x), the balance in six bands, faults (clicks at the ends, DC, loop
seams, dead air), cues that are too alike; then the mission scene by scene, and how far each voice stands clear of what lies
under it from 1 to 4 kHz. Draws the mission: spectrogram, loudness, launch in close-up. The mix is worked out here from the
same numbers the game uses (mix.ts, the cue tables, the launch's score, the composer), so nothing is played or recorded."""
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

sys.stdout.reconfigure(encoding="utf-8", errors="replace", line_buffering=True)
SR = 48000
ROOT = Path(__file__).resolve().parents[2]
BANDS = ((20, 80), (80, 250), (250, 1000), (1000, 4000), (4000, 8000), (8000, 20000))
dB = lambda x: 20 * np.log10(np.maximum(1e-9, x))
amp = lambda d: 10 ** (d / 20)


def decode(path):
    """Two channels. The browser gives one channel to both speakers as it is; ffmpeg would take 3 dB off, so it is asked not to."""
    raw = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", str(path), "-ar", str(SR), "-f", "wav", "-c:a", "pcm_f32le", "-bitexact", "-"], capture_output=True).stdout
    at = raw.find(b"data")
    if at < 0: return np.zeros((2, 0), np.float32)
    n = int.from_bytes(raw[22:24], "little"); x = np.frombuffer(raw[at + 8:len(raw) - (len(raw) - at - 8) % (4 * n)], "<f4").reshape(-1, n).T
    return np.repeat(x, 2, 0) if n == 1 else x[:2]


def fast(n):
    """The next length an FFT is quick with."""
    return min(k * 2 ** int(np.ceil(np.log2(n / k))) for k in (1, 3, 5, 9, 15))


def k_filter(x):
    """BS.1770 K-weighting, both stages, for 48 kHz."""
    n = fast(x.shape[-1] + 4800)
    z = np.exp(-2j * np.pi * np.fft.rfftfreq(n, 1))
    a = (1.53512485958697 - 2.69169618940638 * z + 1.19839281085285 * z ** 2) / (1 - 1.69065929318241 * z + .73248077421585 * z ** 2)
    b = (1 - 2 * z + z ** 2) / (1 - 1.99004745483398 * z + .99007225036621 * z ** 2)
    return np.fft.irfft(np.fft.rfft(x, n, axis=-1) * a * b, n, axis=-1)[..., :x.shape[-1]]


def loud(x, window=.4, hop=.1, weighted=False):
    """Loudness of each window. A single speaker's worth of a mono file is what the ear gets, so mono counts on both sides."""
    y = x if weighted else k_filter(x)
    p = np.concatenate([[0], np.cumsum(np.sum(y.astype(np.float64) ** 2, 0))])
    w, h = int(window * SR), int(hop * SR)
    if y.shape[-1] < w: return np.array([-.691 + 10 * np.log10(p[-1] / w + 1e-12)])
    i = np.arange(0, y.shape[-1] - w + 1, h)
    return -.691 + 10 * np.log10((p[i + w] - p[i]) / w + 1e-12)


def lufs(x, weighted=False):
    L = loud(x, weighted=weighted); L = L[L > -70]
    if not len(L): return -99.
    m = 10 * np.log10(np.mean(10 ** (L / 10))); L = L[L > m - 10]
    return 10 * np.log10(np.mean(10 ** (L / 10)))


def true_peak(x):
    best = 0
    for c in x:
        for i in range(0, len(c), 1 << 18):
            s = c[max(0, i - 64):i + (1 << 18) + 64]
            best = max(best, float(np.max(np.abs(np.fft.irfft(np.fft.rfft(s), 4 * len(s)) * 4)))) if np.max(np.abs(s), initial=0) > best * .5 else best
    return float(dB(best))


def bands(x):
    n = fast(x.shape[-1]); p = np.abs(np.fft.rfft(x.mean(0), n)) ** 2; f = np.fft.rfftfreq(n, 1 / SR)
    e = np.array([p[(f >= a) & (f < b)].sum() for a, b in BANDS]) + 1e-15
    return 10 * np.log10(e / e.sum())


def faults(x, loop):
    out = []; y = x.mean(0); p = np.max(np.abs(y)) + 1e-9
    if abs(np.mean(y)) > .004: out.append(f"DC {np.mean(y):.3f}")
    if loop:
        s = np.abs(np.diff(np.concatenate([y[-2400:], y[:2400]])))
        if s[2399] > 4 * np.percentile(s, 99) + 1e-5: out.append("seam clicks")
        a, b = np.std(y[-9600:]), np.std(y[:9600])
        if abs(dB(a) - dB(b)) > 9: out.append("seam jumps")
        e = np.array([np.std(c) for c in np.array_split(y, max(2, len(y) // 4800))])
        if np.min(e) < 1e-4: out.append("hole in the loop")
        if len(e) > 20 and (np.max(e[1:-1]) / (np.median(e) + 1e-9)) > 6: out.append("one thing in it gives the loop away")
    else:
        if np.abs(y[0]) > .2 * p: out.append("starts with a click")
        if np.max(np.abs(y[-24:])) > .02 * p: out.append("ends with a click")
        on = np.nonzero(np.abs(y) > .02 * p)[0]
        if (len(y) - on[-1]) / SR > .8: out.append(f"{(len(y) - on[-1]) / SR:.1f} s of nothing at the end")
    return out


def print_of(x):
    """A small picture of a sound, for finding twins: 16 bands by 12 moments."""
    y = x.mean(0); w = 1024
    if len(y) < w * 2: y = np.pad(y, (0, w * 2 - len(y)))
    i = np.linspace(0, min(len(y), SR * 2) - w, 12).astype(int); s = np.abs(np.fft.rfft(np.stack([y[k:k + w] for k in i]) * np.hanning(w), axis=1)); e = np.geomspace(2, 400, 17).astype(int)
    v = np.log(np.stack([s[:, a:max(a + 1, b)].mean(1) for a, b in zip(e, e[1:])], 1) + 1e-4).ravel(); v = v - v.mean()
    return v / (np.linalg.norm(v) + 1e-9)


class Desk:
    """The game's mixer, on paper."""
    def __init__(self, dump, wav, seconds):
        self.d, self.wav, self.n = dump, wav, int(seconds * SR)
        self.mix = dump.get("mix")
        names = ["music", "world", "effects", "interface", "voice", "world.out", "effects.out", *(f"send.{r}" for r in ("hall", "control", "pad"))]
        self.b = {k: np.zeros((2, self.n), np.float32) for k in names}
        self.talk, self.airs, self.rooms, self.r = [], [(0, 1.0)], [(0, "none")], np.random.default_rng(3)

    def put(self, bus, x, at, gain):
        i = int(at * SR); m = min(x.shape[1], self.n - i)
        if m > 0 and i >= 0: self.b[bus][:, i:i + m] += gain * x[:, :m]

    def cue(self, id, at, gain=1., dist=None, till=None, fade=.8, rate=1., bus=None):
        c = self.d["cues"].get(id)
        if not c: return
        x = self.wav[c["files"][int(self.r.integers(len(c["files"])))]]
        if rate != 1: i = np.arange(0, x.shape[1] - 1, rate); x = np.stack([np.interp(i, np.arange(x.shape[1]), q) for q in x]).astype(np.float32)
        g = c.get("gain", 1) * gain
        if dist: ref = c.get("refDistance", 2); g *= ref / max(ref, dist)
        out = bus or c["bus"]
        gone = self.mix and (id.startswith("pad.") or id in {f"launch.{k}" for k in ("vent", "water", "roar", "crackle", "rumble", "pass", "ignite", "clamps")})
        if till is not None:
            n = int((till - at + fade * 1.7) * SR); x = np.tile(x, (1, n // x.shape[1] + 1))[:, :n]; t = np.arange(n) / SR
            x = x * ((1 - np.exp(-t / (fade / 2.5))) * np.where(t > till - at, np.exp(-np.maximum(0, t - (till - at)) / (fade / 3)), 1)).astype(np.float32)
        self.put(out + ".out" if gone else out, x, at, g)
        if self.mix and out == "effects" and till is None:
            room = [r for t, r in self.rooms if t <= at][-1]
            if room != "none": self.put(f"send.{room}", x, at, g)

    def notes(self, notes, at, till=1e9, fade=3.2):
        for n in notes:
            key = min(self.d["music"]["keys"][n["on"]], key=lambda k: abs(k - n["key"])); t = at + n["at"]
            if t > till: continue
            f = self.d["cues"][f"note.{n['on']}.{key}"]; x = self.wav[f["files"][0]]; rate = 2 ** ((n["key"] - key) / 12)
            length = max(n["for"], 6.4) if "for" in n else x.shape[1] / SR / rate
            i = np.arange(int(length * SR)) * rate; i = (i + self.r.uniform(0, x.shape[1])) % (x.shape[1] - 1) if "for" in n else np.minimum(i, x.shape[1] - 1)
            k = i.astype(int); y = x[:, k] * (1 - (i - k)) + x[:, np.minimum(k + 1, x.shape[1] - 1)] * (i - k)
            u = np.arange(y.shape[1]) / SR
            e = np.sin(np.clip(np.minimum(u / 2.8, (length - u) / 3.6), 0, 1) * np.pi / 2) ** 2 if "for" in n else np.ones(len(u))
            e = e * np.where(u + t > till, np.exp(-np.maximum(0, u + t - till) / (fade / 3)), 1)
            self.put("music", (y * e).astype(np.float32), t, n["gain"] * f.get("gain", 1))

    def say(self, words, at, lang):
        for text, who, file, sec, _ in self.d.get("voices", {}).get(lang, []):
            if text == words: self.put("voice", self.wav["audio/voice/" + file], at + .03, self.mix["voice"]); self.talk.append((at, at + sec, words)); return
        if self.d.get("voices"): print("  no clip:", words)

    def finish(self):
        v, m, n = self.d["volumes"], self.mix, self.n
        t = np.arange(n) / SR
        talk = np.zeros(n, np.float32)
        for a, b, _ in self.talk: talk[int(a * SR):int(b * SR)] = 1
        hop, win = 512, 2048; w = np.hanning(win + 1)[:win].astype(np.float32) ** .5; f = np.fft.rfftfreq(win, 1 / SR)
        frames = (n - win) // hop; ft = (np.arange(frames) * hop + win / 2) / SR
        on = np.zeros(frames); y = 0.
        for i, k in enumerate(np.interp(ft, t[::256], talk[::256]) > .5):
            y += (float(k) - y) * (1 - np.exp(-hop / SR / ((m["duckIn"] if k else m["duckOut"]) if m else (.08 if k else .5)))); on[i] = y
        air = np.interp(ft, [a for a, _ in self.airs], [a for _, a in self.airs]) if self.airs else np.ones(frames)
        def shaped(x, gain):                                   # gain(frame range) -> frames by bins
            out = np.zeros_like(x)
            for c in range(2):
                for s in range(0, frames, 2000):
                    e = min(frames, s + 2000)
                    if not x[c, s * hop:e * hop + win].any(): continue
                    idx = np.arange(s, e)[:, None] * hop + np.arange(win)[None]
                    q = np.fft.irfft(np.fft.rfft(x[c][idx] * w, axis=1) * gain(s, e), win, axis=1).astype(np.float32) * w * .5
                    for k in range(4):                         # every fourth frame lies end to end
                        flat = q[k::4].reshape(-1); i = (s + k) * hop; out[c, i:i + len(flat)] += flat
            return out
        # The fall-off of a second-order low-pass, and of a peaking dip of the same width as the game's.
        def thin(s, e):
            hz = m["air"]["thinHz"] * (m["air"]["openHz"] / m["air"]["thinHz"]) ** air[s:e]; g = np.where(air[s:e] <= 0, 0, amp(m["air"]["thinDb"] * (1 - air[s:e])))
            return g[:, None] / np.sqrt(1 + (f[None] / hz[:, None]) ** 4)
        def dip(bus):
            shape = m["dip"]["db"] / (1 + ((f / m["dip"]["hz"] - m["dip"]["hz"] / np.maximum(f, 1)) / (1 / m["dip"]["q"]) * 1.0) ** 2 * amp(-m["dip"]["db"] / 2) ** .5)
            return lambda s, e: (1 + on[s:e, None] * (amp(m["duck"][bus]) - 1)) * amp(on[s:e, None] * shape[None])
        B = self.b
        if m:
            for k in ("world", "effects"): B[k] += shaped(B[k + ".out"], thin)
            for room in ("hall", "control", "pad"):
                s = B[f"send.{room}"]
                if not s.any(): continue
                q = m["rooms"][room]; k = np.arange(int(q["t60"] * SR)) / SR; r = np.random.default_rng(5)
                for c in range(2):
                    ir = r.standard_normal(len(k)) * np.exp(-6.91 * k / q["t60"]) * np.minimum(1, k / q["early"]); F = np.fft.rfftfreq(len(ir), 1 / SR); ir = np.fft.irfft(np.fft.rfft(ir) / (1 + (F / q["bright"]) ** 2) ** .5, len(ir)); ir /= np.sqrt(np.sum(ir ** 2))
                    N = 1 << 18; piece = N - len(ir); IR = np.fft.rfft(ir, N)
                    for i in range(0, n, piece):
                        y = s[c, i:i + piece]
                        if y.any(): y = np.fft.irfft(np.fft.rfft(y, N) * IR, N)[:n - i]; B["effects"][c, i:i + len(y)] += (q["wet"] * y).astype(np.float32)
            for k in ("music", "world", "effects", "interface"): B[k] = shaped(B[k], dip(k))
        else:
            g = np.interp(t, ft, 1 - on * .68).astype(np.float32)
            for k in ("music", "world"): B[k] = B[k] * g
        sq = lambda x: x * x
        under = sum(B[k] * sq(v[k]) for k in ("music", "world", "effects", "interface")) * sq(v["master"]); voice = B["voice"] * sq(v["voice"]) * sq(v["master"])
        x = under + voice
        # The browser's compressor, near enough: level in dB above the threshold, squeezed, fast down and slow up.
        L = m["limit"] if m else dict(threshold=-4, ratio=20, knee=3, attack=.002, release=.18)
        step = 48; e = np.abs(x).max(0)[:n // step * step].reshape(-1, step).max(1); over = np.maximum(0, dB(e) - L["threshold"]); want = -over * (1 - 1 / L["ratio"]); g = np.zeros(len(e)); y = 0.
        for i, q in enumerate(want): y += (q - y) * (1 - np.exp(-.001 / (L["attack"] if q < y else L["release"]))); g[i] = y
        full = L["threshold"] + L["knee"] / 2 + (-L["threshold"] - L["knee"] / 2) / L["ratio"]
        x = x * np.interp(np.arange(n), np.arange(len(g)) * step, amp(g)).astype(np.float32) * (1 if m else amp(-full * .6))
        if m: c = m["ceiling"]; k = .72 * c; a = np.abs(x); x = np.where(a > k, np.sign(x) * (k + (c - k) * np.tanh((a - k) / (c - k))), x)
        return x.astype(np.float32), under, voice, g


def mission(dump, lang):
    """One evening, as a player who does not dawdle would hear it. Returns the scenes, how long it is, and what plays it."""
    B, V = dump["beats"], lang
    new = "music" in dump
    T = dict(title=0, hall=22, hangar=48, plan=86, go=112, launch=134); L = T["launch"]; up = L + B["release"] + 3; orbit = up + 20
    storm, calm, last, room = orbit + 40, orbit + 62, orbit + 76, orbit + 76 + 21 + 3.4 + 1; end = room + 34
    scenes = [("title", 0, 22), ("hall", 22, 48), ("hangar", 48, 86), ("planning", 86, 112), ("go / no-go", 112, L), ("dawn", L, L + B["ignition"]), ("ignition, climb", L + B["ignition"], L + B["fall"]), ("air thins", L + B["fall"], L + B["engineOff"]),
              ("cut-off", L + B["engineOff"] + .3, L + B["staging"] - .1), ("parted, dark", L + B["staging"], L + B["fairing"]), ("the Sun", L + B["fairing"], L + B["release"]), ("release", L + B["release"], orbit), ("orbit", orbit, storm), ("storm", storm, calm), ("orbit again", calm, last),
              ("last minutes", last, last + 16.8), ("silence", last + 18, room - .3), ("debrief", room, end)]
    en = dict(brief="The ground is dry here. We need to see how far the green goes.", lock="Design locked. Send it to the calendar.", storm="Kp 8.3 and climb... losing y... say again, we are los...", safe="Going to safe mode. Back in a day.", send="Sending it down now.", hold="Holding. It stays on board until the next pass.",
              gap="We are 25 km below the line the forecast drew.", fall="It is getting thick down here. The frame is warming up.", go="Go", calls=[("range", 0, "Pad is clear. Sea is clear."), ("count", 0, "Ten seconds."), ("deluge", .3, "Water is on."), ("ignition", .15, "Ignition."), ("liftoff", .5, "Liftoff."), ("under", 1.2, "Clear of the tower."), ("track", 4.5, "On course."), ("down", 1.4, "The air is getting thin. Look how the flame spreads."),
              ("engineOff", .4, "First engines off."), ("staging", 1.3, "Stage separation."), ("relight", 1.1, "Second engine is lit."), ("sunrise", .9, "Fairing away. There is the Sun."), ("cutoff", .8, "Engine off. You are in orbit."), ("release", 4, "It is free."), ("release", 15.5, "Both wings locked."), ("release", 18, "We have a signal.")])
    if lang == "ar":
        en = dict(brief="الأرض جافة هنا. نريد أن نرى إلى أين تمتد الخضرة.", lock="أُقفل التصميم. إلى جدول الإطلاق.", storm="المؤشر Kp 8.3 ويرتف... أفقد الإشا... أعد، نحن نفق...", safe="ننتقل إلى الوضع الآمن. نعود بعد يوم.", send="نرسلها إلى الأرض الآن.", hold="ننتظر. تبقى على متن القمر حتى المرور التالي.",
                  gap="نحن أدنى من خط التوقعات بـ25 كم.", fall="الهواء يزداد كثافة، والهيكل بدأ يسخن.", go="انطلاق", calls=[(b, o, w) for (b, o, _), w in zip(en["calls"], ("المنصة خالية والبحر خالٍ.", "عشر ثوانٍ.", "فُتحت المياه.", "اشتعال المحركات.", "انطلق الصاروخ.", "تجاوز البرج.", "على المسار.", "الهواء يخف. انظر كيف يتسع اللهب.", "توقفت محركات المرحلة الأولى.", "انفصلت المرحلة الأولى.", "اشتعل محرك المرحلة الثانية.", "انفصل غطاء الحمولة. وها هي الشمس.", "توقف المحرك. أنت في المدار.", "انفصل القمر.", "ثُبّت الجناحان.", "التقطنا الإشارة."))])

    def play(d):
        c, s = d.cue, lambda w, at: d.say(w, at, V)
        d.rooms += [(0, "hall"), (86, "control"), (L, "pad"), (L + B["space"], "none"), (room, "control")]
        thin = lambda t: .62 * np.clip((t - B["track"] - 1) / (B["space"] - B["track"] - 1), 0, 1) if t < B["space"] else 1
        ss = lambda x: x * x * (3 - 2 * x)
        late = 280 / 343
        d.airs = [(L + t, (.4 if B["stand"] < t < B["ignition"] + late else 1) * (1 - (ss(thin(t) / .62) * .62 if t < B["space"] else 1))) for t in np.arange(0, B["release"], .1)] if new else []
        # beds
        c("hall.night", 0, till=22, fade=1.6); c("lamp.hum", 4, .25, till=22, fade=2); c("hall.vent", 22, till=L, fade=1.6); c("pad.wind", L, till=L + B["space"], fade=1.6); c("pad.sea", L, till=L + B["space"], fade=1.6)
        c("orbit.carrier", orbit, till=last + 16.8, fade=1.6); c("orbit.wheel", orbit, till=last + 16.8, fade=1.6); c("hall.vent", room, till=end, fade=1.6)
        # title, hall, bench
        c("lamp.switch", 4); c("lamp.warm", 4, .7); c("ui.confirm", 20); c("ui.page", 26); c("board.pin", 30); s(en["brief"], 31)
        for i, at in enumerate((50, 57, 64, 71)): c("part.lift", at); c("part.carry", at + .8); c("part.near", at + 2.1); c("part.slide", at + 2.5); c("part.seat", at + 3.2); c("fixture.answer", at + 3.22); c("part.latch", at + 3.7); [c("torque.click", at + 4.6 + .5 * k) for k in range(3)]
        c("power.relay", 78); c("panels.on", 78.2); c("wing.release", 80); c("wing.swing", 80.1); c("wing.lock", 81.5); c("wheel.spinup", 82, .5)
        # the table and the poll
        c("plan.take", 90); c("plan.air-2", 90, till=94, fade=.25); c("plan.leave", 94); [c("plan.click", 98 + .4 * k, .6) for k in range(5)]; c("plan.rocket", 103); c("ui.confirm", 109)
        for k in range(4): c(f"launch.go.{k + 1}", 113 + 1.25 * k); s(en["go"], 113.1 + 1.25 * k)
        c("launch.charge", 122); c("launch.commit", 123.9); s(en["lock"], 124.4); [c("ui.tick", 126 + .35 * k) for k in range(9)]
        # the launch, from the game's own list
        for b in dump["launch"]["beds"]: c(b["cue"], L + b["from"], b["gain"], till=L + b["to"], fade=b["fade"])
        for h in dump["launch"]["hits"]: c(h["cue"], L + h["at"], h.get("gain", 1))
        for beat, off, words in en["calls"]: c("radio.open", L + B[beat] + off, .5) if beat != "release" else None; s(words, L + B[beat] + off)
        c("launch.release", up); c("wing.release", up + 8); c("wing.swing", up + 8.1); c("wing.lock", up + 13); c("launch.signal", up + 15)
        # orbit
        for at in (orbit + 6, calm + 3): c("flight.slew", at); c("flight.lock", at + 3); c("flight.shutter", at + 6); c("flight.readout", at + 6.1)
        c("flight.downlink", orbit + 16); s(en["send"], orbit + 16.1); s(en["gap"], orbit + 28); c("ui.tick", orbit + 24)
        c("ui.warn", storm); c("flight.breakup", storm); c("flight.storm", storm, till=calm - 1, fade=1.4); s(en["storm"], storm + .1); c("flight.safe", storm + 12); s(en["safe"], storm + 12.1); c("radio.open", storm + 16)
        c("flight.fall", last); s(en["fall"], last + .1)
        c("debrief.promise", room + 3); [c("debrief.tick", room + 6 + .22 * k) for k in range(11)]; c("debrief.stop", room + 8.8); c("debrief.took", room + 13); c("ui.page", room + 24)
        if new:
            P, M = dump["music"]["phrases"], dump["music"]["moments"]
            c("room.gust", 8, .5, till=20, fade=9); c("room.pipe", 11, .6, dist=11); c("room.crane", 38, .7, dist=11); c("room.pipe", 60, .6, dist=11); c("room.rain", 50, .55, till=80, fade=12); c("room.tape", 92, .6, dist=9); c("room.tape", 107, .5, dist=9); c("room.kettle", 96, .7, dist=6); c("room.tape", room + 6, .6, dist=9)
            d.notes(P["hall"], 0, 86); d.notes(P["plan"], 86, L); d.notes(M["parted"], L + B["staging"]); d.notes(M["sun"], L + B["sunrise"] - .35); d.notes(M["released"], up); d.notes(M["signal"], up + 15)
            d.notes(P["orbit"], orbit, storm); d.notes(P["storm"], storm, calm - 1); d.notes(P["orbit"], calm - 1, last); d.notes([x for x in P["end"] if x["at"] < 21], last, last + 16.8, .35); d.notes([dict(x, at=x["at"] - 21) for x in P["end"] if x["at"] >= 21], room, end)
            r = np.random.default_rng(1); at = storm
            while at < calm - 1: at += r.exponential(1 / 5.5); c("orbit.hit", at, .25 + .75 * r.random() ** 2)
            for k in range(11): c("orbit.tick", orbit + 33 + .12 * k + .1 * k * k * r.random(), (.4 + .6 * r.random()) * (1 - k / 14))
            c("orbit.relay", orbit + 10, .6); c("orbit.relay", orbit + 35, .6); c("orbit.relay", calm + 8, .6)
        else:
            for f, a, b in (("audio/music/hall.mp3", 0, L), ("audio/music/launch.mp3", L + B["fairing"] - 54, orbit), ("audio/music-orbit.mp3", orbit, last), ("audio/music-end.mp3", last, end)):
                x = d.wav[f]; n = int((b - a) * SR); x = np.tile(x, (1, n // x.shape[1] + 1))[:, :n] if "launch" not in f else x[:, :n]; t = np.arange(x.shape[1]) / SR; d.put("music", x * np.clip(np.minimum(t / 2.4, (b - a - t) / 1.6), 0, 1).astype(np.float32), a, 1)
    return scenes, end, play


def draw(x, under, voice, scenes, dest, a=0, b=None, w=1900):
    from PIL import Image, ImageDraw
    b = b or x.shape[1] / SR; y = x.mean(0)[int(a * SR):int(b * SR)]; h = 380; win = 4096
    i = np.linspace(0, len(y) - win - 1, w).astype(int); s = dB(np.abs(np.fft.rfft(np.stack([y[k:k + win] for k in i]) * np.hanning(win), axis=1)) / win * 4)
    fr = np.geomspace(30, 18000, h); k = np.clip(fr / (SR / win), 1, win // 2).astype(int); g = np.clip((s[:, k].T[::-1] + 108) / 88, 0, 1)
    rgb = np.stack([np.clip(g * 1.7 - .25, 0, 1), np.clip(g * 1.6 - .75, 0, 1), np.clip(np.sin(g * 2.6) * .55 + np.maximum(0, g - .85) * 3, 0, 1)], -1)
    im = Image.new("RGB", (w, h + 250), (14, 15, 20)); im.paste(Image.fromarray((rgb * 255).astype("uint8")), (0, 22)); d = ImageDraw.Draw(im)
    px = lambda t: (t - a) / (b - a) * w; top = h + 30; py = lambda L: top + (0 - L) / 65 * 210
    for L in range(-60, 0, 10): d.line([(0, py(L)), (w, py(L))], fill=(40, 42, 52)); d.text((2, py(L) - 11), str(L), fill=(120, 124, 140))
    for sig, col in ((under, (90, 150, 220)), (voice, (250, 180, 70)), (x, (235, 235, 235))):
        L = loud(sig[:, int(a * SR):int(b * SR)], .4, max(.05, (b - a) / w)); p = [(q / len(L) * w, min(h + 248, py(max(-65, v)))) for q, v in enumerate(L)]
        d.line(p, fill=col, width=1)
    for name, s0, s1 in scenes:
        if a <= s0 < b: d.line([(px(s0), 0), (px(s0), h + 250)], fill=(110, 112, 130)); d.text((px(s0) + 3, 5), name, fill=(255, 255, 255))
    for f in (100, 1000, 10000): q = 22 + h - np.log(f / 30) / np.log(600) * h; d.text((w - 34, q - 6), f"{f // 1000}k" if f >= 1000 else str(f), fill=(200, 200, 210))
    im.save(dest)


def main():
    args = sys.argv[1:]; dump = json.loads(Path(args[0]).read_text(encoding="utf-8")); out = Path(args[1]); out.mkdir(parents=True, exist_ok=True)
    opt = lambda k, d: args[args.index(k) + 1] if k in args else d
    lang, pub = opt("--lang", "en"), Path(opt("--audio", ROOT / "web" / "public"))
    book = pub / "audio/voice/index.json"
    if book.exists() and "mix" in dump: dump["voices"] = json.loads(book.read_text(encoding="utf-8"))
    files = {f: c for c in dump["cues"].values() for f in c["files"]}
    names = [*files, *(f"audio/voice/{v[2]}" for v in dump.get("voices", {}).get(lang, [])), *(f for f in ("audio/music/hall.mp3", "audio/music/launch.mp3", "audio/music-orbit.mp3", "audio/music-end.mp3", "audio/music-storm.mp3") if "music" not in dump)]
    with ThreadPoolExecutor(12) as p: wav = dict(zip(names, p.map(lambda f: decode(pub / f), names)))
    for f, x in wav.items():
        if not x.shape[1]: print("MISSING", f); wav[f] = np.zeros((2, 4800), np.float32)
    v = dump["volumes"]; trim = lambda c: 40 * np.log10(v[c["bus"]] * v["master"]) + dB(c.get("gain", 1))
    if "--mix-only" not in args:
        print(f"{'file':28s} {'sec':>5s} {'LUFS':>6s} {'dBTP':>6s} {'in game':>7s}  " + " ".join(f"{a if a < 1000 else str(a // 1000) + 'k':>4}" for a, _ in BANDS))
        prints = {}; lines = []; nf = 0
        for f in files:
            x = wav[f]; c = files[f]; L = lufs(x); bad = faults(x, c.get("loop")); P = true_peak(x); at = L + trim(c)
            if P > -1: bad.append("over -1 dBTP")
            if c["bus"] == "interface" and at > -24 and "photo" not in f: bad.append("loud for an interface")
            nf += len(bad); prints[f] = (print_of(x), c)
            lines.append(f"{Path(f).stem[:28]:28s} {x.shape[1] / SR:5.1f} {L:6.1f} {P:6.1f} {at:7.1f}  " + " ".join(f"{q:4.0f}" for q in bands(x)) + ("   " + "; ".join(bad) if bad else ""))
        print("\n".join(lines)); print(len(files), "cues,", nf, "faults")
        k = list(prints)
        twins = [(float(prints[a][0] @ prints[b][0]), a, b) for i, a in enumerate(k) for b in k[i + 1:] if prints[a][1] is not prints[b][1]]
        for s, a, b in sorted(twins, reverse=True)[:12]:
            if s > .965: print(f"  alike {s:.3f}: {Path(a).stem} and {Path(b).stem}")
        if dump.get("voices"):
            L = [(lufs(wav[f'audio/voice/{q[2]}']) , true_peak(wav[f'audio/voice/{q[2]}'])) for q in dump["voices"][lang]]; print(f"voices {lang}: {len(L)} clips, LUFS {min(a for a, _ in L):.1f} to {max(a for a, _ in L):.1f}, in game {40 * np.log10(v['voice'] * v['master']):+.1f} dB, highest peak {max(b for _, b in L):.1f} dBTP")
    if "--cues-only" in args: return
    scenes, end, play = mission(dump, lang); d = Desk(dump, wav, end); play(d); x, under, voice, g = d.finish()
    K = k_filter(x)
    print(f"\n{'scene':18s} {'LUFS':>6s} {'loudest 3 s':>11s} {'quietest':>9s} {'dBTP':>6s} {'limiter':>8s}  " + " ".join(f"{a if a < 1000 else str(a // 1000) + 'k':>4}" for a, _ in BANDS))
    for name, a, b in scenes:
        s = slice(int(a * SR), int(b * SR)); L = loud(K[:, s], min(3, b - a - .2), .1, True)
        print(f"{name:18s} {lufs(K[:, s], True):6.1f} {L.max():11.1f} {loud(K[:, s], min(1, b - a - .1), .1, True).min():9.1f} {true_peak(x[:, s]):6.1f} {g[int(a * 1000):int(b * 1000)].min():8.1f}  " + " ".join(f"{q:4.0f}" for q in bands(x[:, s])))
    print(f"{'whole mission':18s} {lufs(K, True):6.1f}   true peak {true_peak(x):.1f} dBTP")
    if d.talk:
        F = np.fft.rfftfreq; rows = []
        for a, b, words in d.talk:
            s = slice(int((a + .12) * SR), int((b - .15) * SR)); n = fast(s.stop - s.start); f = F(n, 1 / SR); m = (f >= 1000) & (f < 4000)
            e = [np.sqrt(np.sum(np.abs(np.fft.rfft(q[:, s].mean(0), n)[m]) ** 2)) for q in (voice, under)]; rows.append((dB(e[0]) - dB(e[1]), words, a))
        rows.sort(); print(f"voices over what lies under them, 1 to 4 kHz: worst {rows[0][0]:.1f} dB, middle {rows[len(rows) // 2][0]:.1f} dB; in the mix {lufs(voice):.1f} LUFS")
        for r in rows[:6]: print(f"   {r[0]:5.1f} dB  at {r[2]:5.0f} s  {r[1]}")
    draw(x, under, voice, scenes, out / f"mission-{lang}.png"); L = next(s for n, s, _ in scenes if n == "dawn"); draw(x, under, voice, scenes, out / f"launch-{lang}.png", L + 8, L + 112)
    if "--wav" in args: x.T.astype("<f4").tofile(out / "mission.f32")


if __name__ == "__main__":
    main()

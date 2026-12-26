"""The trailer's new lines, in the game's own five voices (assets/audio/voices.py). Each line comes out twice, 48 kHz 24-bit:
<id>.wav through the radio, <id>-dry.wav as spoken; the mix leans on one or the other.

    uv run --no-project --python 3.12 --with kokoro-onnx==0.6.1 --with onnxruntime==1.32.0 --with scipy python trailer/voices.py <models folder>"""
import sys
from pathlib import Path

import numpy as np
from scipy.signal import resample_poly

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "assets" / "audio"))
import voice_models  # noqa: E402
voice_models.MODELS = Path(sys.argv[1])
import voices as v  # noqa: E402

OUT = HERE / "out" / "voice"
LINES = [  # id, who, words, speed
    ("wing", "orbit-comms", "One wing is gone.", 1.12),
    ("battery", "orbit-comms", "Battery is holding.", 1.12),
    ("hear", "orbit-comms", "I can still hear you.", 1.06),
    ("hall", "systems-lead", "The hall is yours.", .94),
    ("promise", "systems-lead", "The forecast promises: one thousand, two hundred and nineteen days.", 1.02),
    ("go-lead", "systems-lead", "Go.", 1.0), ("go-science", "science", "Go.", 1.0), ("go-power", "power-spacecraft", "Go.", 1.0), ("go-orbit", "orbit-comms", "Go.", 1.0),
    ("ignition", "ground", "Ignition.", 1.0),
    ("sun", "science", "There is the Sun.", .92),
    ("free", "orbit-comms", "It's free.", .95),
    ("lower", "orbit-comms", "We're lower than the plan.", 1.08),
    ("storm-1", "orbit-comms", "Big storm coming through", 1.2),
    ("storm-2", "orbit-comms", "losing you.", 1.2),
    ("storm-3", "orbit-comms", "Say again, we are losing", 1.22),
    ("again", "systems-lead", "Again, then.", .92),
    ("change", "systems-lead", "Change one thing.", .92),
    ("talking", "systems-lead", "Still talking to us.", .92),
    ("look", "systems-lead", "Look at that.", .88),
    ("still", "orbit-comms", "I can still hear you.", .90),
]


def write(name, x):
    y = resample_poly(x, 2, 1)
    y = np.clip(y / np.max(np.abs(y)) * .89, -1, 1)
    b = (y * 8388607).astype("<i4").view("u1").reshape(-1, 4)[:, :3].tobytes()
    import wave
    with wave.open(str(OUT / f"{name}.wav"), "wb") as f:
        f.setnchannels(1); f.setsampwidth(3); f.setframerate(48000); f.writeframes(b)
    return len(y) / 48000


OUT.mkdir(parents=True, exist_ok=True)
v.CACHE = HERE / "out" / "voice-cache"
sp = v.Speaker(False)
for i, (name, who, words, speed) in enumerate(LINES):
    x = v.trim(sp.english(words, who, speed))
    dry = write(name + "-dry", x)
    wet = write(name, v.radio(x, who, np.random.default_rng(i)))
    print(f"{name:12} dry {dry:.2f} s  radio {wet:.2f} s  {words}")

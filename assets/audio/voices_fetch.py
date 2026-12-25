"""Gets the speech models the radio voices are made with, and checks them against the published checksums. About 3 GB, once.
uv run --no-project python assets/audio/voices_fetch.py        (needs the network; the game and its build do not)

English: Kokoro-82M, Apache-2.0, https://huggingface.co/hexgrad/Kokoro-82M (ONNX export by onnx-community).
Arabic:  SILMA TTS v1, Apache-2.0, https://huggingface.co/silma-ai/silma-tts
         Its spectrograms are made into sound by Vocos, MIT, https://huggingface.co/charactr/vocos-mel-24khz
The models stay on this computer (git-ignored). Only the finished calls ship."""
import hashlib
import json
import urllib.request
from pathlib import Path

OUT = Path(__file__).parent / "models"
VOICES = ("am_michael", "am_fenrir", "am_onyx", "am_eric", "af_kore", "af_sarah", "af_aoede", "bm_george", "bm_lewis", "bf_emma", "bf_isabella")
MODELS = {
    "kokoro": ("onnx-community/Kokoro-82M-v1.0-ONNX", "1939ad2a8e416c0acfeecc08a694d14ef25f2231", ["onnx/model.onnx", "config.json", *[f"voices/{v}.bin" for v in VOICES]]),
    "silma": ("silma-ai/silma-tts", "226dd7a65cadf51f9a6dbe3953fc89003b3844d5", ["model.pt", "vocab.txt", "config.yaml"]),
    "vocos": ("charactr/vocos-mel-24khz", "0feb3fdd929bcd6649e0e7c5a688cf7dd012ef21", ["pytorch_model.bin", "config.yaml"]),
}

for name, (repo, rev, files) in MODELS.items():
    with urllib.request.urlopen(f"https://huggingface.co/api/models/{repo}/revision/{rev}?blobs=true", timeout=60) as r:
        info = {f["rfilename"]: f for f in json.load(r)["siblings"]}
    for f in files:
        to = OUT / name / f
        want = info[f].get("lfs", {}).get("sha256")
        size = info[f]["size"]
        if to.exists() and to.stat().st_size == size:
            print("have", name, f)
            continue
        to.parent.mkdir(parents=True, exist_ok=True)
        part = to.with_suffix(to.suffix + ".part")
        h = hashlib.sha256()
        with urllib.request.urlopen(f"https://huggingface.co/{repo}/resolve/{rev}/{f}", timeout=120) as r, open(part, "wb") as o:
            while chunk := r.read(1 << 20):
                h.update(chunk)
                o.write(chunk)
        if part.stat().st_size != size or (want and h.hexdigest() != want):
            part.unlink()
            raise SystemExit(f"{name}/{f} is not what was published: thrown away")
        part.replace(to)
        print("got", name, f, f"{size / 1e6:.1f} MB", "checksum ok" if want else "size ok", flush=True)

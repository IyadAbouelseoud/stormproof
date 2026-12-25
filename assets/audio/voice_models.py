"""The two speech models behind the radio voices, small enough to read. Both run on the processor, both are Apache-2.0, and
neither ships: assets/audio/voices_fetch.py puts them in assets/audio/models/.

English(): Kokoro-82M through onnxruntime. Phonemes come from espeak-ng.
Arabic():  SILMA TTS v1, a flow-matching transformer in the shape of F5-TTS, written out here so that nothing but torch is
needed to run it. It speaks in the voice of a reference clip: always one we made ourselves, never a recording of a person.
Its mel frames are turned into sound by Vocos (MIT)."""
from pathlib import Path

import numpy as np

MODELS = Path(__file__).parent / "models"
SR = 24000


class English:
    def __init__(self):
        import onnxruntime as ort
        from kokoro_onnx.tokenizer import Tokenizer
        self.net = ort.InferenceSession(str(MODELS / "kokoro/onnx/model.onnx"), providers=["CPUExecutionProvider"])
        self.tok = Tokenizer()

    def say(self, text, voice, speed=1.0):
        """`voice`: one name, or {name: share} for a mixture."""
        ids = self.tok.tokenize(self.tok.phonemize(text, "en-gb" if str(voice).startswith("b") else "en-us"))
        mix = voice if isinstance(voice, dict) else {voice: 1.0}
        style = sum(w * np.fromfile(MODELS / f"kokoro/voices/{v}.bin", "<f4").reshape(-1, 1, 256)[len(ids)] for v, w in mix.items())
        out = self.net.run(None, {"input_ids": np.array([[0, *ids, 0]], np.int64), "style": style.astype(np.float32), "speed": np.array([speed], np.float32)})
        return np.asarray(out[0], np.float64).reshape(-1)


def mel_bank(n_fft=1024, mels=100, sr=SR):
    """Triangles on the HTK mel scale, not normalised."""
    hz = np.linspace(0, sr / 2, n_fft // 2 + 1)
    m = np.linspace(0, 2595 * np.log10(1 + sr / 2 / 700), mels + 2)
    p = 700 * (10 ** (m / 2595) - 1)
    up = (hz[None] - p[:-2, None]) / (p[1:-1] - p[:-2])[:, None]
    down = (p[2:, None] - hz[None]) / (p[2:] - p[1:-1])[:, None]
    return np.maximum(0, np.minimum(up, down)).astype(np.float32)


class Arabic:
    HEADS, DEPTH, DIM = 12, 18, 768

    def __init__(self):
        import torch
        self.t = torch
        torch.set_grad_enabled(False)
        w = torch.load(MODELS / "silma/model.pt", weights_only=True, map_location="cpu", mmap=True)["model_state_dict"]
        self.w = {k.removeprefix("transformer."): v.float().clone() for k, v in w.items() if k.startswith("transformer.")}
        self.v = {k: v.float() for k, v in torch.load(MODELS / "vocos/pytorch_model.bin", weights_only=True, map_location="cpu").items() if not k.startswith("feature_")}
        self.vocab = {line.rstrip("\r\n"): i for i, line in enumerate(open(MODELS / "silma/vocab.txt", encoding="utf-8", newline="\n"))}
        self.bank = torch.from_numpy(mel_bank())
        self.win = torch.hann_window(1024)

    # ---- pieces
    def lin(self, x, name, w=None):
        w = w or self.w
        return self.t.nn.functional.linear(x, w[name + ".weight"], w[name + ".bias"])

    def norm(self, x):
        return self.t.nn.functional.layer_norm(x, x.shape[-1:], eps=1e-6)

    def text(self, ids, n, drop):
        t, F = self.t, self.t.nn.functional
        ids = F.pad(t.tensor(ids) + 1, (0, n - len(ids)))
        gone = (ids == 0)[None, :, None]
        x = self.w["text_embed.text_embed.weight"][t.zeros_like(ids) if drop else ids][None]
        f = 1 / 10000 ** (t.arange(0, 512, 2).float() / 512)
        f = t.outer(t.arange(n).float(), f)
        x = (x + t.cat([f.cos(), f.sin()], -1)[None]).masked_fill(gone, 0)
        for i in range(4):
            p = f"text_embed.text_blocks.{i}."
            y = F.conv1d(x.transpose(1, 2), self.w[p + "dwconv.weight"], self.w[p + "dwconv.bias"], padding=3, groups=512).transpose(1, 2)
            y = F.gelu(self.lin(F.layer_norm(y, (512,), self.w[p + "norm.weight"], self.w[p + "norm.bias"], 1e-6), p + "pwconv1"))
            g = y.norm(p=2, dim=1, keepdim=True)
            y = self.w[p + "grn.gamma"] * (y * (g / (g.mean(-1, keepdim=True) + 1e-6))) + self.w[p + "grn.beta"] + y
            x = (x + self.lin(y, p + "pwconv2")).masked_fill(gone, 0)
        return x

    def flow(self, x, cond, txt, when):
        """The direction from noise to speech at one moment, with the words and without, side by side."""
        t, F = self.t, self.t.nn.functional
        x = self.lin(t.cat([t.cat([x, x]), t.cat([cond, t.zeros_like(cond)]), txt], -1), "input_embed.proj")
        y = x.transpose(1, 2)
        for i in (0, 2):
            p = f"input_embed.conv_pos_embed.conv1d.{i}."
            y = F.mish(F.conv1d(y, self.w[p + "weight"], self.w[p + "bias"], padding=15, groups=16))
        x = x + y.transpose(1, 2)
        e = 1000 * when * t.exp(t.arange(128).float() * -(np.log(10000) / 127))
        e = self.lin(F.silu(self.lin(t.cat([e.sin(), e.cos()])[None], "time_embed.time_mlp.0")), "time_embed.time_mlp.2")
        e = F.silu(e)
        n = x.shape[1]
        a = t.outer(t.arange(n).float(), self.w["rotary_embed.inv_freq"]).repeat_interleave(2, -1)
        cos, sin = a.cos(), a.sin()
        def turn(q):
            half = t.stack([-q[..., 1::2], q[..., ::2]], -1).flatten(-2)
            return q * cos + half * sin
        for i in range(self.DEPTH):
            p = f"transformer_blocks.{i}."
            s1, k1, g1, s2, k2, g2 = self.lin(e, p + "attn_norm.linear").chunk(6, -1)
            h = self.norm(x) * (1 + k1[:, None]) + s1[:, None]
            q, k, v = (self.lin(h, p + f"attn.to_{c}").view(2, n, self.HEADS, 64).transpose(1, 2) for c in "qkv")
            h = F.scaled_dot_product_attention(turn(q), turn(k), v).transpose(1, 2).reshape(2, n, self.DIM)
            x = x + g1[:, None] * self.lin(h, p + "attn.to_out.0")
            h = self.norm(x) * (1 + k2[:, None]) + s2[:, None]
            x = x + g2[:, None] * self.lin(F.gelu(self.lin(h, p + "ff.ff.0.0"), approximate="tanh"), p + "ff.ff.2")
        k, s = self.lin(e, "norm_out.linear").chunk(2, -1)
        return self.lin(self.norm(x) * (1 + k[:, None]) + s[:, None], "proj_out")

    def mel(self, x):
        t = self.t
        s = t.stft(t.tensor(x, dtype=t.float32), 1024, 256, window=self.win, center=True, pad_mode="reflect", return_complex=True).abs()
        return (self.bank @ s).clamp(min=1e-5).log().T[None]

    def sound(self, mel):
        t, F, v = self.t, self.t.nn.functional, self.v
        x = F.conv1d(mel.transpose(1, 2), v["backbone.embed.weight"], v["backbone.embed.bias"], padding=3).transpose(1, 2)
        ln = lambda y, n: F.layer_norm(y, (512,), v[n + ".weight"], v[n + ".bias"], 1e-6)
        x = ln(x, "backbone.norm")
        for i in range(8):
            p = f"backbone.convnext.{i}."
            y = F.conv1d(x.transpose(1, 2), v[p + "dwconv.weight"], v[p + "dwconv.bias"], padding=3, groups=512).transpose(1, 2)
            y = self.lin(F.gelu(self.lin(ln(y, p + "norm"), p + "pwconv1", v)), p + "pwconv2", v)
            x = x + v[p + "gamma"] * y
        mag, ph = self.lin(ln(x, "backbone.final_layer_norm"), "head.out", v).transpose(1, 2).chunk(2, 1)
        return t.istft(mag.exp().clip(max=1e2) * t.exp(1j * ph), 1024, 256, window=self.win, center=True)[0].numpy().astype(np.float64)

    def ids(self, text):
        lost = {c for c in text if c not in self.vocab}
        if lost:
            raise ValueError(f"the Arabic model has no sign for {lost}")
        return [self.vocab[c] for c in text]

    def say(self, text, seconds, ref, ref_text, seed=1, steps=32, guide=2.0):
        """`ref`: sound at 24 kHz of the voice to speak in; `ref_text`: what it says."""
        t = self.t
        ref = np.asarray(ref) * (0.1 / max(1e-6, float(np.sqrt(np.mean(np.square(ref))))))
        cond = self.mel(ref)
        m = cond.shape[1]
        n = m + int(seconds * SR / 256)
        cond = t.nn.functional.pad(cond, (0, 0, 0, n - m))
        ids = self.ids(ref_text + " " + text)
        txt = t.cat([self.text(ids, n, False), self.text(ids, n, True)])
        t.manual_seed(seed)
        x = t.randn(1, n, 100)
        at = t.linspace(0, 1, steps + 1)
        at = at - (t.cos(np.pi / 2 * at) - 1 + at)
        for a, b in zip(at[:-1], at[1:]):
            yes, no = self.flow(x, cond, txt, a).chunk(2)
            x = x + (b - a) * (yes + (yes - no) * guide)
        return self.sound(x[:, m:])

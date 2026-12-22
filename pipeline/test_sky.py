"""The sky script's own judgement, and what it shipped. Run: cd pipeline && uv run --with pillow pytest -q test_sky.py"""
from __future__ import annotations

import datetime as dt
import json

import numpy as np
import pytest

Image = pytest.importorskip("PIL.Image")
import fetch_sky as f


def disc(px=f.SUN_PX, radius=960 / (f.SUN_FIELD["171"] / 2), at=(0, 0), level=90, glow=20) -> np.ndarray:
    y, x = (np.mgrid[0:px, 0:px] - (px - 1) / 2) / (px / 2)
    r = np.hypot(x - at[0], y - at[1])
    return np.where(r < radius, level, glow * np.exp(-(r - radius) * 12)).astype(np.uint8)


def fault(a: np.ndarray) -> str | None:
    return f.sun_fault(Image.fromarray(a).convert("RGB"), "171")


def test_a_clean_sun_passes():
    assert fault(disc()) is None


@pytest.mark.parametrize("broken", ["black", "half", "flat", "slid", "blocks"])
def test_bad_frames_are_caught(broken):
    a = disc()
    if broken == "black":
        a = a // 12
    elif broken == "half":
        a[:, :f.SUN_PX // 2] = 0
    elif broken == "flat":
        a[:] = 120
    elif broken == "slid":
        a = disc(at=(.35, 0))
    else:
        a[400:560, 400:700] = 0
    assert fault(a)


def test_every_storm_day_and_the_two_before_it_are_asked_for():
    want = dict(f.sun_wanted()["171"])
    for s in json.loads((f.ROOT / "storm_days.json").read_text())["days"]:
        for back in range(3):
            assert (dt.date.fromisoformat(s) - dt.timedelta(days=back)).isoformat() in want


def test_manifests_match_the_files_and_the_size():
    total = 0
    for g in ("sun", "earth", "sky", "target"):
        m = json.loads((f.IMG / g / "manifest.json").read_text(encoding="utf-8"))
        named = {x["file"] for x in m["files"]}
        there = {p.relative_to(f.IMG / g).as_posix() for p in (f.IMG / g).rglob("*") if p.is_file() and p.name != "manifest.json"}
        assert named == there, g
        for x in m["files"]:
            assert x["url"].startswith("https://")
            assert (f.IMG / g / x["file"]).stat().st_size == x["bytes"]
            total += x["bytes"]
    assert total < 32e6
    assert f.INDEX.stat().st_size < 60_000


def test_sun_dates_are_the_dates_of_the_pictures():
    m = json.loads((f.IMG / "sun" / "manifest.json").read_text(encoding="utf-8"))
    for x in m["files"]:
        assert x["file"][4:14] == x["taken"][:10]
        reach = 2 if x["for"] in ("storm", "before-storm") else 9
        assert abs((dt.date.fromisoformat(x["taken"][:10]) - dt.date.fromisoformat(x["asked"])).days) <= reach

"""Fetch NASA's Sun, Earth, stars and target areas once and bundle them for the game.

    uv run --with pillow --with openexr python fetch_sky.py sun earth detail stars targets index

Each group can run alone and resumes from the cache in raw/sky/ (never committed). Shipped files:
web/public/img/{sun,earth,sky,target}/ with a manifest.json each, and web/src/skyIndex.json, which the
game reads through web/src/skyData.ts. Terms, projections and credits: docs/handoff/sky.md.

Requests go out one at a time with a pause, under a generic User-Agent. Nothing personal is sent.
"""
from __future__ import annotations

import datetime as dt
import io
import json
import sys
import time
import urllib.parse
from pathlib import Path

import numpy as np
import requests
from PIL import Image, ImageFilter

Image.MAX_IMAGE_PIXELS = None
ROOT = Path(__file__).resolve().parent
RAW = ROOT / "raw" / "sky"
WEB = ROOT.parent / "web"
IMG = WEB / "public" / "img"
INDEX = WEB / "src" / "skyIndex.json"
UA = "stormproof-pipeline/1.0"

HV = "https://api.helioviewer.org/v2/"
GIBS = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi"
EO = "https://assets.science.nasa.gov/content/dam/science/esd/eo/images/"
SVS = "https://svs.gsfc.nasa.gov/vis/a000000/a004800/a004851/"
MONTHS = ("january february march april may june july august september october november december").split()

CREDIT_SUN = "Courtesy of NASA/SDO and the AIA, EVE, and HMI science teams, via Helioviewer.org"
CREDIT_EO = "NASA Earth Observatory"
CREDIT_GIBS = "NASA EOSDIS GIBS / Worldview"
CREDIT_HLS = "NASA EOSDIS GIBS / Worldview; HLS: NASA/USGS Harmonized Landsat Sentinel-2"
CREDIT_STARS = "NASA/Goddard Space Flight Center Scientific Visualization Studio. Gaia DR2: ESA/Gaia/DPAC"

# ---- polite, resumable downloads -----------------------------------------------------------------
PAUSE = {"api.helioviewer.org": 3.0}
_last: dict[str, float] = {}
_http = requests.Session()
_http.headers["User-Agent"] = UA


def fetch(url: str, cache: str) -> bytes:
    """One request at a time, a pause per host, three tries, then cached for good."""
    p = RAW / cache
    if p.exists() and p.stat().st_size:
        return p.read_bytes()
    host = urllib.parse.urlparse(url).netloc
    for attempt in range(3):
        wait = PAUSE.get(host, 1.0) - (time.monotonic() - _last.get(host, -1e9))
        if wait > 0:
            time.sleep(wait)
        try:
            r = _http.get(url, timeout=180)
            _last[host] = time.monotonic()
            if r.status_code == 200 and r.content and not r.content.lstrip()[:5] == b"<?xml":
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_bytes(r.content)
                return r.content
            why = f"HTTP {r.status_code}"
        except requests.RequestException as e:
            _last[host] = time.monotonic()
            why = type(e).__name__
        time.sleep(20 * (attempt + 1))
    raise RuntimeError(f"{why} from {host} for {cache}")


def gibs_url(layer: str, bbox: tuple, size: tuple[int, int], date: str | None, fmt="image/jpeg") -> str:
    q = {"SERVICE": "WMS", "REQUEST": "GetMap", "VERSION": "1.3.0", "LAYERS": layer, "STYLES": "", "FORMAT": fmt,
         "CRS": "EPSG:4326", "BBOX": ",".join(map(str, bbox)), "WIDTH": size[0], "HEIGHT": size[1]}
    if date:
        q["TIME"] = date
    return GIBS + "?" + urllib.parse.urlencode(q)


def picture(b: bytes, mode="RGB") -> Image.Image:
    return Image.open(io.BytesIO(b)).convert(mode)


def save(im: Image.Image, dest: Path, quality=82, lossless=False) -> int:
    dest.parent.mkdir(parents=True, exist_ok=True)
    im.save(dest, "WEBP", quality=quality, method=6, lossless=lossless)
    return dest.stat().st_size


def write_manifest(group: str, note: dict, files: list[dict]) -> None:
    files = sorted(files, key=lambda f: f["file"])
    (IMG / group / "manifest.json").write_text(
        json.dumps({**note, "files": files}, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


# ---- the Sun -------------------------------------------------------------------------------------
SUN_PX = 1024          # asked of Helioviewer
SUN_SHIP = {"171": 768, "hmi": 768}
SUN_FIELD = {"171": 2457.6, "hmi": 2048.0}   # arcseconds across; the disc is about 1,920 wide
SUN_SOURCE = {"171": 10, "hmi": 18}
SUN_LAST = "2026-12"


def sun_wanted() -> dict[str, list[tuple[str, str]]]:
    """(day asked for, why) for each wavelength. Months on the 15th; storm days and the two days before."""
    storms = json.loads((ROOT / "storm_days.json").read_text())["days"]
    months = [f"{y}-{m:02d}" for y in range(2015, 2027) for m in range(1, 13) if f"{y}-{m:02d}" <= SUN_LAST]
    a: dict[str, str] = {f"{m}-15": "month" for m in months}
    h: dict[str, str] = {f"{m}-15": "quarter" for m in months if m[5:] in ("02", "05", "08", "11")}
    for s in storms:
        d = dt.date.fromisoformat(s)
        for back in (2, 1):
            a.setdefault((d - dt.timedelta(days=back)).isoformat(), "before-storm")
        a[s] = h[s] = "storm"
    return {"171": sorted(a.items()), "hmi": sorted(h.items())}


def sun_fault(im: Image.Image, wl: str) -> str | None:
    """Why a frame cannot be used: black, washed out, partly missing, off centre. None when it is clean."""
    g = np.asarray(im.convert("L").resize((256, 256), Image.BOX), dtype=np.float32)
    full = np.asarray(im.convert("L"))
    n = 256
    y, x = np.mgrid[0:n, 0:n] - (n - 1) / 2
    r = np.hypot(x, y) / (n / 2) * SUN_FIELD[wl] / 2 / 960     # in solar radii, near enough
    disc, sky = r < 0.92, r > (1.25 if wl == "171" else 1.04)
    m = float(g[disc].mean())
    if m < 25:
        return f"dark ({m:.0f})"
    if m > (215 if wl == "171" else 250):
        return f"washed out ({m:.0f})"
    if float(g[sky].mean()) > 0.75 * m:
        return "no dark sky round the disc"
    quarters = [float(g[disc & (sx * x > 0) & (sy * y > 0)].mean()) for sx in (1, -1) for sy in (1, -1)]
    if min(quarters) < 0.45 * max(quarters):
        return "one quarter much darker"
    k = SUN_PX // 256
    inner = np.repeat(np.repeat(disc, k, 0), k, 1)
    holes = float((full[inner] <= 2).mean())
    if holes > 0.01:
        return f"missing blocks ({holes:.1%})"
    # A disc that has slid sideways leaves one limb darker than the other.
    ring = (r > 0.90) & (r < 0.97)
    halves = [float(g[ring & s].mean()) for s in (x > 60, x < -60, y > 60, y < -60)]
    if min(halves) < 0.4 * max(halves):
        return "disc off centre"
    return None


def sun_frame(wl: str, day: str) -> tuple[str, Image.Image, str]:
    """The picture nearest noon UTC on a day: its own time, the frame, and the address it came from."""
    q = urllib.parse.urlencode({"date": f"{day}T12:00:00Z", "sourceId": SUN_SOURCE[wl]})
    meta = json.loads(fetch(f"{HV}getClosestImage/?{q}", f"sun/{wl}/{day}.json"))
    taken = meta["date"].replace(" ", "T")[:19]
    f = SUN_FIELD[wl]
    q = urllib.parse.urlencode({
        "date": taken + "Z", "imageScale": f / SUN_PX, "layers": f"[{SUN_SOURCE[wl]},1,100]", "events": "",
        "eventLabels": "false", "scale": "false", "x0": 0, "y0": 0, "width": SUN_PX, "height": SUN_PX,
        "display": "true", "watermark": "false"})
    url = f"{HV}takeScreenshot/?{q}"
    return taken, picture(fetch(url, f"sun/{wl}/{taken[:10]}.png")), url


def sun() -> None:
    files, faults = [], []
    for wl, days in sun_wanted().items():
        done: set[str] = set()
        for i, (day, why) in enumerate(days):
            d0 = dt.date.fromisoformat(day)
            # The storm day and the days before it move by up to two days, a month by up to nine.
            reach = 9 if why in ("month", "quarter") else 2
            for step in [0] + [s * k for k in range(1, reach + 1) for s in (-1, 1)]:
                ask = (d0 + dt.timedelta(days=step)).isoformat()
                try:
                    taken, im, url = sun_frame(wl, ask)
                except (RuntimeError, KeyError, ValueError, OSError) as e:
                    faults.append(f"{wl} {ask}: {e}")
                    continue
                if abs((dt.date.fromisoformat(taken[:10]) - d0).days) > reach:
                    faults.append(f"{wl} {ask}: nearest picture is {taken[:10]}")
                    break
                bad = sun_fault(im, wl)
                if bad:
                    faults.append(f"{wl} {taken}: {bad}")
                    continue
                if taken[:10] != day:
                    faults.append(f"{wl} {day}: no picture that day, used {taken[:10]}")
                if taken[:10] not in done:
                    done.add(taken[:10])
                    rel = f"{wl}/{taken[:10]}.webp"
                    px = SUN_SHIP[wl]
                    if wl == "hmi":
                        im = im.convert("L")
                    size = save(im.resize((px, px), Image.LANCZOS), IMG / "sun" / rel, 80)
                    files.append({"file": rel, "taken": taken + "Z", "for": why, "asked": day, "bytes": size, "url": url})
                break
            else:
                faults.append(f"{wl} {day}: nothing usable, left out")
            if i % 40 == 39:
                print(f"sun {wl}: {i + 1}/{len(days)}", flush=True)
    write_manifest("sun", {
        "source": "Helioviewer.org API v2, takeScreenshot", "credit": CREDIT_SUN,
        "terms": "https://sdo.gsfc.nasa.gov/data/rules.php",
        "view": "Solar north up, east limb on the left, Sun centred. 171: 2457.6 arcsec across (disc about 78% of the "
                "width), SDO/AIA 171 angstrom in its customary gold false colour. hmi: 2048 arcsec across (disc about "
                "94%), SDO/HMI continuum, grey.",
        "date": "'taken' is the time of the picture itself, UTC", "retrieved": dt.date.today().isoformat(),
        "replaced": faults}, files)
    print("sun:", len(files), "pictures,", sum(f["bytes"] for f in files) // 1024, "KB,", len(faults), "faults")
    for f in faults:
        print("  ", f)


# ---- the Earth -----------------------------------------------------------------------------------
BIG, SMALL = (4096, 2048), (2048, 1024)
WORLD = (-90, -180, 90, 180)
CLOUD_DAY = "2019-09-23"      # an equinox, so both poles are lit; in September, so there is least snow and sea ice to mistake for cloud
CLOUD_LAYER = "VIIRS_SNPP_CorrectedReflectance_TrueColor"
WATER_LAYER = "MODIS_Terra_L3_Land_Water_Mask"


def bmng_url(m: int) -> str:
    return f"{EO}bmng/bmng-topography-bathymetry/{MONTHS[m - 1]}/world.topo.bathy.2004{m:02d}.3x5400x2700.jpg"


def clouds(sat: Image.Image, ground: Image.Image) -> Image.Image:
    """Cloud cover, 0 to 255: how much whiter the day's picture is than the cloud-free ground below it."""
    s = np.asarray(sat, np.float32); g = np.asarray(ground, np.float32)
    white, spread = s.min(2), s.max(2) - s.min(2)
    base = np.maximum(38.0, g.max(2) * 0.9)                    # sand and snow are bright without any cloud
    a = np.clip((white - base) / np.maximum(60.0, 232.0 - base), 0, 1)
    a *= np.clip(1.25 - spread / 70.0, 0, 1)                   # clouds are grey to white, never coloured
    empty = s.max(2) < 4                                       # beyond the last pass over each pole
    a[empty] = 0
    # The Sun's own glint on the sea is a smooth pale band under each pass. Cloud has edges and glint has none,
    # so take off the faint even background, but never touch a solid deck of cloud.
    h, w = a.shape
    k = w // 260
    low = Image.fromarray((255 * a).astype(np.uint8)).resize((w // 4, h // 4), Image.BOX)
    low = low.filter(ImageFilter.MinFilter(k // 4 * 2 + 1)).filter(ImageFilter.GaussianBlur(k / 5)).resize((w, h), Image.BICUBIC)
    bg = np.asarray(low, np.float32) / 255
    lat = 90 - (np.arange(h) + 0.5) / h * 180
    tropic = np.clip((50 - np.abs(lat)) / 10, 0, 1)[:, None]
    bg = bg * np.clip((0.65 - bg) / 0.25, 0, 1) * tropic
    a = np.clip((a - 1.15 * bg) / (1 - bg), 0, 1)
    # The day's mosaic stops short of the poles. Fold the last good rows back over each cap and let them
    # melt into their average towards the pole: filler, and said so in the manifest.
    for north in (True, False):
        v = a if north else a[::-1]
        gone = (empty if north else empty[::-1]).mean(1) > .02
        edge = int(np.argmin(gone)) + 6
        src = v[edge:2 * edge].copy()
        mean = float(v[edge:edge + 40].mean())
        t = (np.linspace(0, 1, edge) ** 1.6)[:, None]          # 0 at the pole, 1 at the edge
        v[:edge] = (np.roll(src[::-1], w // 7, 1) * t + mean * (1 - t))
        for i in range(24):                                    # soften the seam
            m = (i + .5) / 24
            v[edge + i] = v[edge + i] * m + v[max(0, edge - 1 - i)] * (1 - m)
    return Image.fromarray((255 * a ** 0.85).astype(np.uint8))


def earth() -> None:
    files = []

    def ship(im: Image.Image, name: str, q: int, **about) -> None:
        for size, folder in ((BIG, ""), (SMALL, "small/")):
            rel = folder + name
            n = save(im.resize(size, Image.LANCZOS), IMG / "earth" / rel, q)
            files.append({"file": rel, "size": list(size), "bytes": n, **about})

    for m in range(1, 13):
        url = bmng_url(m)
        im = picture(fetch(url, f"earth/bmng_{m:02d}.jpg"))
        ship(im, f"day-{m:02d}.webp", 76, date=f"2004-{m:02d}", credit=CREDIT_EO, url=url)
        if m == int(CLOUD_DAY[5:7]):
            ground = im.resize(BIG, Image.LANCZOS)
    url = EO + "imagerecords/144000/144898/BlackMarble_2016_3km.jpg"
    try:
        night = picture(fetch(url, "earth/night_3km.jpg"))
    except RuntimeError:
        url = EO + "imagerecords/144000/144898/BlackMarble_2016_01deg.jpg"
        night = picture(fetch(url, "earth/night_01deg.jpg"))
    ship(night, "night.webp", 80, date="2016", credit=CREDIT_EO, url=url)

    url = gibs_url(CLOUD_LAYER, WORLD, BIG, CLOUD_DAY)
    sat = picture(fetch(url, f"earth/clouds_viirs_{CLOUD_DAY}.jpg"))
    ship(clouds(sat, ground), "clouds.webp", 58, date=CLOUD_DAY, credit=CREDIT_GIBS + "; Suomi NPP VIIRS", url=url,
         made="cloud cover worked out from the day's true-colour mosaic against the Blue Marble of the same month; white = cloud (or sea ice near the poles). The Sun's glint is taken off, and the caps the satellite did not see in daylight are filled from the rows next to them")

    url = gibs_url(WATER_LAYER, WORLD, BIG, "2015-01-01", "image/png")
    w = np.asarray(picture(fetch(url, "earth/water.png"), "RGBA"), np.int16)
    ship(water(w, ground), "water.webp", 70, date="2015", credit=CREDIT_GIBS + "; MODIS Terra", url=url, made="white = water, black = land")
    write_manifest("earth", {
        "projection": "Plate carree (equirectangular). Left edge 180 W, centre 0, right edge 180 E; top row north pole. sRGB.",
        "sources": "Blue Marble Next Generation with topography and bathymetry; Black Marble 2016; GIBS WMS",
        "small": "small/ holds the same maps at 2048 x 1024 for phones", "retrieved": dt.date.today().isoformat()}, files)
    print("earth:", len(files), "maps,", sum(f["bytes"] for f in files) // 1024, "KB")


def water(w: np.ndarray, ground: Image.Image) -> Image.Image:
    """The mask layer draws water in blue and leaves land dark or empty."""
    wet = (w[..., 3] > 0) & (w[..., 2] > w[..., 0] + 40)
    # The mask has no Antarctica: there, whatever the day map shows as ice is not water.
    ice = np.asarray(ground).min(2) > 120
    ice[:int(len(ice) * 0.8)] = False
    return Image.fromarray(((wet & ~ice) * 255).astype(np.uint8))


# ---- the Earth close to -----------------------------------------------------------------------------
# From 500 km the day maps are 17 screen pixels to a dot. The fine part of the picture is grey (relief, rivers, coasts), so
# it ships once, as one grey map at twice the size, and is multiplied over the coloured map of any month. Grey maps cost
# the graphics chip a quarter of a coloured one.
DETAIL, HALF = (8192, 4096), (4096, 2048)
DETAIL_MONTHS = (1, 4, 7, 10)
LOG_RANGE = 1.6                                               # a dot in the grey map: 2 ** ((v / 255 - 0.5) * 2 * LOG_RANGE)
REGIONS = {"angola": (-27.0, 4.0, -7.0, 24.0), "jeddah-flood": (11.5, 29.0, 31.5, 49.0)}   # south, west, north, east
REGION_PX = 2048
BM500 = "BlueMarble_NextGeneration"


def grey(im: Image.Image) -> np.ndarray:
    a = (np.asarray(im.convert("RGB"), np.float32) / 255) ** 2.2
    return a @ np.array([0.2126, 0.7152, 0.0722], np.float32)


def ratio(fine: np.ndarray, coarse: np.ndarray) -> np.ndarray:
    """How much brighter a dot is than the smooth map below it, in stops. The floor keeps the dark sea quiet."""
    return np.log2((fine + 0.012) / (coarse + 0.012))


def pack_log(r: np.ndarray) -> Image.Image:
    return Image.fromarray(np.clip((r / (2 * LOG_RANGE) + 0.5) * 255 + 0.5, 0, 255).astype(np.uint8), "L")


def smooth_up(im: Image.Image, size: tuple[int, int]) -> np.ndarray:
    """The coarse map as the graphics chip will draw it: stretched with straight lines between dots."""
    return np.asarray(Image.fromarray(grey(im), "F").resize(size, Image.BILINEAR), np.float32)


def detail() -> None:
    files = []
    out = IMG / "earth" / "detail"

    def ship(im: Image.Image, name: str, q: int, half=True, **about) -> None:
        for size, folder in ((im.size, ""), *([(HALF, "small/")] if half else [])):
            rel = folder + name
            n = save(im if size == im.size else im.resize(size, Image.LANCZOS), out / rel, q)
            files.append({"file": rel, "size": list(size), "bytes": n, **about})
            print(" ", rel, n // 1024, "KB")

    fine = []
    for m in DETAIL_MONTHS:                                    # the middle of four seasons: snow and leaves come from the month's own map
        url = bmng_url(m).replace("5400x2700", "21600x10800")
        big = picture(fetch(url, f"earth/bmng_{m:02d}_21600.jpg"))
        small = big.resize(BIG, Image.LANCZOS)
        fine.append(ratio(grey(big.resize(DETAIL, Image.LANCZOS)), smooth_up(small, DETAIL)).astype(np.float16))
        del big
    r = np.median(np.stack(fine), 0).astype(np.float32)
    del fine
    ship(pack_log(r), "relief.webp", 72, date="2004", credit=CREDIT_EO, url=bmng_url(1).replace("5400x2700", "21600x10800"),
         made=f"what the finer Blue Marble adds to day-MM.webp, middle of four months, in stops: 2 ** ((v / 255 - 0.5) * {2 * LOG_RANGE})")
    del r

    sat = Image.new("RGB", DETAIL)                             # GIBS draws at most 4096 across: four quarters
    for i, (s, w) in enumerate(((0, -180), (0, 0), (-90, -180), (-90, 0))):
        url = gibs_url(CLOUD_LAYER, (s, w, s + 90, w + 180), HALF, CLOUD_DAY)
        sat.paste(picture(fetch(url, f"earth/clouds_viirs_{CLOUD_DAY}_q{i}.jpg")), ((i % 2) * HALF[0], (i // 2) * HALF[1]))
    url = gibs_url(CLOUD_LAYER, WORLD, BIG, CLOUD_DAY)
    m9 = int(CLOUD_DAY[5:7])
    ground = picture(fetch(bmng_url(m9), f"earth/bmng_{m9:02d}.jpg")).resize(DETAIL, Image.LANCZOS)
    ship(clouds(sat, ground), "clouds.webp", 60, date=CLOUD_DAY, credit=CREDIT_GIBS + "; Suomi NPP VIIRS", url=url, made="as ../clouds.webp, twice the size")
    del sat, ground

    url = EO + "imagerecords/144000/144898/BlackMarble_2016_3km.jpg"
    a = np.asarray(picture(fetch(url, "earth/night_3km.jpg")), np.float32)
    lamps = Image.fromarray(np.clip(a[..., 0] - a[..., 2] * 0.92, 0, 255).astype(np.uint8), "L")   # NASA lays the lamps over dim blue land: keep the lamps
    ship(lamps.resize(DETAIL, Image.LANCZOS), "lights.webp", 74, date="2016", credit=CREDIT_EO, url=url, made="lamps only, grey: red minus blue")

    ship(Image.open(IMG / "earth" / "water.webp").convert("L"), "water.webp", 80, date="2015", credit=CREDIT_GIBS + "; MODIS Terra", url=gibs_url(WATER_LAYER, WORLD, BIG, "2015-01-01", "image/png"), made="white = water, black = land", half=False)

    for key, box in REGIONS.items():
        url = gibs_url(BM500, box, (REGION_PX, REGION_PX), None)
        near = picture(fetch(url, f"earth/region_{key}.jpg"))
        s, w, n, e = box
        # The same box of the smooth map, then what the near one adds to it.
        world = near.resize((round(REGION_PX * 4096 / 360 * (e - w) / REGION_PX),) * 2, Image.LANCZOS)
        ship(pack_log(ratio(grey(near), smooth_up(world, near.size))), f"region-{key}.webp", 78, half=False, date="2004", credit=CREDIT_GIBS + "; Blue Marble Next Generation, MODIS Terra", url=url, bbox=list(box),
             made="as relief.webp for the land round the target, 1 km to a dot")
    (out / "manifest.json").write_text(json.dumps({
        "projection": "Plate carree, as ../manifest.json; regions carry their own box [south, west, north, east]. Grey values, not colours.",
        "retrieved": dt.date.today().isoformat(), "files": sorted(files, key=lambda f: f["file"])}, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print("detail:", len(files), "maps,", sum(f["bytes"] for f in files) // 1024, "KB")


# ---- the stars -----------------------------------------------------------------------------------
STAR_COUNT = 6000


def exr(b: bytes) -> np.ndarray:
    import tempfile

    import OpenEXR
    with tempfile.TemporaryDirectory() as d:
        p = Path(d) / "a.exr"
        p.write_bytes(b)
        with OpenEXR.File(str(p)) as f:
            c = f.channels()
            a = c["RGB"].pixels if "RGB" in c else np.stack([c[k].pixels for k in "RGB"], -1)
            return np.array(a, np.float32)


def bright_stars(a: np.ndarray, count: int) -> np.ndarray:
    """The brightest points of the bright-star map as rows of ra, dec (degrees), light, r, g, b.

    Each star is drawn over a few pixels, wider near the poles; its light is summed over them and set
    right for the stretching of the map, and its place is the centre of that light."""
    h, w, _ = a.shape
    lum = a @ np.array([.2126, .7152, .0722], np.float32)
    lat = (0.5 - (np.arange(h) + 0.5) / h) * np.pi
    peak = np.ones_like(lum, bool)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if dx or dy:
                n = np.roll(np.roll(lum, dy, 0), dx, 1)
                peak &= (lum > n) if (dy, dx) > (0, 0) else (lum >= n)
    ys, xs = np.nonzero(peak & (lum > np.quantile(lum, .98)))
    order = np.argsort(-lum[ys, xs])[:count * 3]
    taken = np.zeros_like(peak)
    out = []
    for y, x in zip(ys[order], xs[order]):
        rx = int(min(w // 6, max(2, round(2 / max(.03, np.cos(lat[y]))))))
        yy = np.clip(np.arange(y - 2, y + 3), 0, h - 1)
        xx = np.arange(x - rx, x + rx + 1) % w
        if taken[np.ix_(yy, xx)].any():
            continue
        box = lum[np.ix_(yy, xx)]
        total = float(box.sum())
        taken[y, x] = True
        cx = x + float((box.sum(0) * np.arange(-rx, rx + 1)).sum() / total)
        cy = float((box.sum(1) * yy).sum() / total)
        rgb = a[np.ix_(yy, xx)].sum((0, 1))
        ra = (0.5 - (cx + 0.5) / w) * 360 % 360                 # centre is 0 h, right ascension grows to the left
        out.append((ra, 90 - (cy + 0.5) / h * 180, total * np.cos(lat[y]), *(rgb / rgb.max())))
    out.sort(key=lambda s: -s[2])
    return np.array(out[:count])


def stars() -> None:
    files = []
    note = "linear light, exposed and gamma-encoded to sRGB"
    for name, src, gain, q in (("stars", "starmap_2020_4k.exr", 1.5, 82), ("milkyway", "milkyway_2020_4k.exr", 1.5, 82)):
        a = exr(fetch(SVS + src, f"sky/{src}"))
        im = Image.fromarray((255 * np.clip(a * gain, 0, 1) ** (1 / 2.2)).astype(np.uint8))
        for size, folder in ((BIG, ""), (SMALL, "small/")):
            if name == "milkyway" and size == BIG:
                continue
            n = save(im.resize(size, Image.LANCZOS), IMG / "sky" / (folder + name + ".webp"), q)
            files.append({"file": folder + name + ".webp", "size": list(size), "bytes": n, "date": "2020", "credit": CREDIT_STARS,
                          "url": SVS + src, "made": f"{note}, gain {gain}"})
    src = "hiptyc_2020_4k.exr"
    s = bright_stars(exr(fetch(SVS + src, f"sky/{src}")), STAR_COUNT)
    # Eight bytes a star: ra and dec as uint16, light as uint8 on a log scale, colour as three uint8.
    top = float(s[0, 2])
    # The map draws bright stars less bright than they are. Against stars of known magnitude from Rigel (0.1) to
    # HR 8799 (6.0) one step of its light is 1.7 magnitudes; Sirius and Canopus are at its ceiling and read as 0.
    mag = 1.7 * -2.5 * np.log10(s[:, 2] / top)
    b = np.zeros(len(s), dtype=[("ra", "<u2"), ("dec", "<u2"), ("mag", "u1"), ("rgb", "u1", 3)])
    b["ra"] = np.round(s[:, 0] / 360 * 65536).astype(np.int64) % 65536
    b["dec"] = np.round((s[:, 1] + 90) / 180 * 65535)
    b["mag"] = np.clip(np.round(mag * 25), 0, 255)
    b["rgb"] = np.round(255 * s[:, 3:6])
    (IMG / "sky" / "stars.bin").write_bytes(b.tobytes())
    files.append({"file": "stars.bin", "count": len(s), "bytes": b.nbytes, "date": "2020", "credit": CREDIT_STARS, "url": SVS + src,
                  "made": "the brightest points of the map: ra uint16 (360/65536 deg), dec uint16 (180/65535 deg, minus 90), "
                          "visual magnitude, approximate, uint8 (1/25), r g b uint8; little-endian, brightest first"})
    write_manifest("sky", {
        "projection": "Plate carree in celestial coordinates (ICRF/J2000). Centre is 0 h right ascension, which grows to the left; "
                      "top row is the north celestial pole. As seen from inside the sphere.",
        "source": "Deep Star Maps 2020, https://science.nasa.gov/svs/deep-star-maps-2020/", "credit": CREDIT_STARS,
        "retrieved": dt.date.today().isoformat()}, files)
    print("sky:", len(files), "files,", sum(f["bytes"] for f in files) // 1024, "KB; faintest star about magnitude", round(float(mag[-1]), 1))


# ---- the two target areas ------------------------------------------------------------------------
HLS_S, HLS_L = "HLS_S30_Nadir_BRDF_Adjusted_Reflectance", "HLS_L30_Nadir_BRDF_Adjusted_Reflectance"
RAIN = "IMERG_Precipitation_Rate_30min"
# Chosen by eye from the clearest days of 2016 to 2026 (cloud cover from NASA's CMR, then a contact sheet).
PLACES = {
    "angola": {
        "target": {"bbox": (-16.2, 13.3, -15.8, 13.7), "about": "the mission's target point, 16.0 S 13.5 E, in the middle",
                   "days": ["2024-01-27", "2022-03-18", "2018-04-23", "2017-05-23", "2017-07-17", "2016-08-16", "2018-10-05", "2019-12-09"]},
        "river": {"bbox": (-16.95, 14.79, -16.55, 15.19), "about": "the Cunene and Caculuvar rivers meeting near Xangongo, about 180 km south-east of the target point",
                  "days": ["2024-01-29", "2018-03-11", "2018-04-25", "2016-06-04", "2016-08-23", "2017-10-07", "2018-11-16"]},
    },
    "jeddah-flood": {
        "target": {"bbox": (21.35, 39.05, 21.75, 39.35), "about": "Jeddah and the Red Sea, the mission's target point included",
                   "days": ["2020-01-07", "2024-02-25", "2022-04-11", "2018-06-16", "2020-08-24", "2018-10-14", "2023-11-17", "2022-12-17"]},
    },
}
RAIN_BBOX = (20.0, 37.7, 23.0, 40.7)       # the same frame as fetch_gibs.py
RAIN_HAVE = ["2022-11-24T03", "2022-11-24T05", "2022-11-24T07", "2022-11-24T09", "2022-11-24T12", "2022-11-25T03"]
RAIN_MORE = ["2022-11-24T00", "2022-11-24T02", "2022-11-24T04", "2022-11-24T06", "2022-11-24T08", "2022-11-24T10", "2022-11-24T11", "2022-11-24T14"]


def targets() -> None:
    files = []
    for sid, places in PLACES.items():
        for place, p in places.items():
            la0, lo0, la1, lo1 = p["bbox"]
            # True shape on the ground: a degree of longitude is shorter than a degree of latitude.
            ratio = (la1 - la0) / ((lo1 - lo0) * np.cos(np.radians((la0 + la1) / 2)))
            w, h = (1024, round(1024 * ratio)) if ratio < 1 else (round(1200 / ratio), 1200)
            for d in p["days"]:
                url = gibs_url(HLS_S, p["bbox"], (w, h), d)
                im = picture(fetch(url, f"target/{sid}/{place}-{d}-{w}.jpg"))
                rel = f"{sid}/{place}-{d}.webp"
                n = save(im, IMG / "target" / rel, 78)
                a = np.asarray(im)
                files.append({"file": rel, "scenario": sid, "place": place, "date": d, "kind": "optical", "bbox": list(p["bbox"]), "about": p["about"],
                              "size": [w, h], "resolution_m": 30, "layer": HLS_S, "credit": CREDIT_HLS, "bytes": n, "url": url})
                gap = float((a.max(2) < 3).mean())
                if sid == "angola" and gap > .002:
                    print("  gap in", rel, f"{gap:.1%}")
    for t in RAIN_MORE:
        url = gibs_url(RAIN, RAIN_BBOX, (512, 512), t + ":00:00Z")
        im = picture(fetch(url, f"target/rain-{t}.jpg"))
        rel = f"jeddah-flood/rain-{t.replace('-', '').replace('T', '-')}z.webp"
        n = save(im, IMG / "target" / rel, 82)
        files.append({"file": rel, "scenario": "jeddah-flood", "place": "region", "date": t + ":00Z", "kind": "rain", "bbox": list(RAIN_BBOX), "size": [512, 512],
                      "resolution_m": 10000, "layer": RAIN, "credit": CREDIT_GIBS + "; NASA GPM IMERG (30 min)", "bytes": n, "url": url})
    write_manifest("target", {
        "projection": "Latitude and longitude box [south, west, north, east], north up. HLS frames are drawn to true shape on the ground.",
        "also": "The flood days (MODIS, 23 to 27 November 2022) and six more rain frames are in ../gibs/ with their own credits.json",
        "credit": CREDIT_HLS, "retrieved": dt.date.today().isoformat()}, files)
    print("target:", len(files), "pictures,", sum(f["bytes"] for f in files) // 1024, "KB")


# ---- the index the game reads --------------------------------------------------------------------
def index() -> None:
    """Small on purpose: shared words once, dates as lists. web/src/skyData.ts turns it back into full records."""
    man = {g: json.loads((IMG / g / "manifest.json").read_text(encoding="utf-8")) for g in ("sun", "earth", "sky", "target")}
    sun = {wl: sorted(f["taken"][:16] for f in man["sun"]["files"] if f["file"].startswith(wl + "/")) for wl in ("171", "hmi")}
    e = {f["file"]: f for f in man["earth"]["files"]}
    s = {f["file"]: f for f in man["sky"]["files"]}
    near = {f["file"]: f for f in json.loads((IMG / "earth" / "detail" / "manifest.json").read_text(encoding="utf-8"))["files"]}
    fine = lambda n: {"src": f"img/earth/detail/{n}", **({"small": f"img/earth/detail/small/{n}"} if f"small/{n}" in near else {}),
                      "date": near[n]["date"], "credit": near[n]["credit"], "link": near[n]["url"]}
    one = lambda g, f, small=True: {"src": f"img/{g}/{f['file']}", **({"small": f"img/{g}/small/{f['file']}"} if small else {}),
                                    "date": f["date"], "credit": f["credit"], "link": f["url"]}
    target: dict[str, list] = {}
    for f in man["target"]["files"]:
        d = f["date"]
        rec = {"src": f"img/target/{f['file']}", "date": d[:10], "kind": f["kind"], "place": f["place"], "bbox": f["bbox"], "credit": f["credit"], "link": f["url"]}
        if f["kind"] == "rain":
            rec["minuteUtc"] = int(d[11:13]) * 60 + int(d[14:16])
        target.setdefault(f["scenario"], []).append(rec)
    for c in json.loads((IMG / "gibs" / "credits.json").read_text(encoding="utf-8")):
        if c.get("scenario") != "jeddah-flood":
            continue
        rain = "IMERG" in c["layer"]
        rec = {"src": f"img/gibs/{c['file']}", "date": c["date"][:10], "kind": "rain" if rain else "optical", "place": "region" if rain else "flood",
               "bbox": c["bbox"], "credit": c["credit"], "link": c["url"]}
        if rain:
            rec["minuteUtc"] = int(c["date"][11:13]) * 60 + int(c["date"][14:16])
        target["jeddah-flood"].append(rec)
    for v in target.values():
        v.sort(key=lambda r: (r["kind"], r["date"], r.get("minuteUtc", 0)))
    out = {
        "sun": {"credit": man["sun"]["credit"], "171": sun["171"], "hmi": sun["hmi"]},
        "earthDay": [{"month": m, **one("earth", e[f"day-{m:02d}.webp"])} for m in range(1, 13)],
        "earthNight": one("earth", e["night.webp"]), "earthClouds": one("earth", e["clouds.webp"]), "earthWater": one("earth", e["water.webp"]),
        "earthRelief": fine("relief.webp"),
        "earthDetail": {"clouds": fine("clouds.webp"), "lights": fine("lights.webp"), "water": fine("water.webp"),
                        "regions": {k: {**fine(f"region-{k}.webp"), "bbox": near[f"region-{k}.webp"]["bbox"]} for k in REGIONS}},
        "stars": one("sky", s["stars.webp"]), "milkyWay": {**one("sky", s["small/milkyway.webp"], False)},
        "starList": {**one("sky", s["stars.bin"], False), "count": s["stars.bin"]["count"]},
        "target": target,
    }
    INDEX.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8")
    print("index:", INDEX.stat().st_size // 1024, "KB")


GROUPS = {"sun": sun, "earth": earth, "detail": detail, "stars": stars, "targets": targets, "index": index}

if __name__ == "__main__":
    for name in sys.argv[1:]:
        GROUPS[name]()

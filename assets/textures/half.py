"""Half-size copies of every surface picture and room light map, for Medium, Low and Lightest: those levels halved the full
picture after downloading it, so a phone fetched four times what it showed.

    uv run --no-project --with pillow python assets/textures/half.py

Writes <name>.half.webp beside each <name>.webp. Run it again after build.py, control.py, launch.py or a new light bake."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image

PUBLIC = Path(__file__).resolve().parents[2] / 'web' / 'public'
FILES = [f for d in ('textures', 'models') for f in sorted((PUBLIC / d).rglob('*.webp')) if not f.name.endswith('.half.webp')]


def half(path: Path) -> tuple[int, int]:
    im = Image.open(path)
    size = (max(1, im.width // 2), max(1, im.height // 2))
    # channel by channel: alpha is data here (ice, wear), and must not weigh on the colour
    out = Image.merge(im.mode, [c.resize(size, Image.Resampling.LANCZOS) for c in im.split()])
    to = path.with_suffix('.half.webp')
    out.save(to, 'WEBP', quality=88, alpha_quality=95, method=6, exact=True)
    return path.stat().st_size, to.stat().st_size


with ThreadPoolExecutor() as pool:
    sizes = list(pool.map(half, FILES))
print(f'{len(sizes)} pictures, {sum(a for a, _ in sizes) / 1e6:.1f} -> {sum(b for _, b in sizes) / 1e6:.1f} MB')

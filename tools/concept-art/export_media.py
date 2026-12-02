"""Export compressed README illustrations. Usage (needs Pillow): python3 export_media.py <repo root>, run from this folder with the images in out/."""
import os, sys
from PIL import Image
R = sys.argv[1]
os.makedirs(f"{R}/docs/media", exist_ok=True)
def img(n, v): return Image.open(f"out/{n}-v{v}.png").convert("RGB")
def save(im, name, w, q=78):
    im = im.copy(); im.thumbnail((w, w * 4)); p = f"{R}/docs/media/{name}"
    im.save(p, "JPEG", quality=q, optimize=True, progressive=True); print(name, os.path.getsize(p) // 1024, "KB")
def strip(parts, h, gap=0):
    ims = [img(n, v) for n, v in parts]; ims = [i.resize((int(i.width * h / i.height), h)) for i in ims]
    s = Image.new("RGB", (sum(i.width for i in ims) + gap * (len(ims) - 1), h), (243, 234, 216)); x = 0
    for i in ims: s.paste(i, (x, 0)); x += i.width + gap
    return s
save(img("13c-title-art-kinhold", 2), "title.jpg", 1600)
save(img("01-close-thistlewake", 1), "close-thistlewake.jpg", 1400)
save(img("02-lowkin-hamlet", 2), "lowkin-hamlet.jpg", 1400)
save(img("03b-tender-watcher", 2), "watcher.jpg", 1400)
save(strip([("06b-faction-latch", 1), ("07-faction-prisers", 1), ("08-faction-gleaners", 2), ("09-faction-furrow", 1)], 900, 12), "factions.jpg", 1800)
save(strip([("10-biome-ochre-steps", 2), ("11-biome-saltmeadow", 1), ("12-biome-lanternfell", 1)], 700, 12), "biomes.jpg", 1800)
for src, v, name, size in (("14-icon", 1, "icon.png", 512), ("14b-icon", 2, "icon-small.png", 256)):
    ic = img(src, v); ic.thumbnail((size, size)); ic.save(f"{R}/docs/media/{name}", optimize=True); print(name, os.path.getsize(f"{R}/docs/media/{name}") // 1024, "KB")

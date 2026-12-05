"""Assemble proof tiles rendered by render_figure_proof.py into PNG boards."""

import sys
from pathlib import Path
from PIL import Image, ImageDraw

BODIES = ("man", "woman")
VIEWS = ("front", "side", "back", "other-side")
SLIDERS = ("height", "build", "shoulders", "legs", "arms", "head")


def board(output, rows, width, height):
    count = max(map(len, rows))
    image = Image.new("RGB", (count * width, len(rows) * (height + 25)), "#282823")
    draw = ImageDraw.Draw(image)
    for row, tiles in enumerate(rows):
        for col, (file, title) in enumerate(tiles):
            x, y = col * width, row * (height + 25)
            tile = Image.open(file).convert("RGB")
            tile.thumbnail((width, height), Image.Resampling.LANCZOS)
            image.paste(tile, (x + (width - tile.width) // 2, y))
            draw.text((x + 7, y + height + 5), title, fill="#ffffff")
    image.save(output, optimize=True)


def figures(tiles, output):
    def tile(body, name, label):
        return tiles / f"proof-{body}" / f"{name}.png", label

    board(output / "character-idle-relaxed-rebuilt.png",
          [[tile(body, f"idle-{view}", f"{body.title()} · {view}") for view in VIEWS] for body in BODIES] +
          [[tile(body, f"idle-start-{view}", f"{body.title()} · first frame · {view}")
            for body in BODIES for view in ("front", "side")]],
          210, 310)
    board(output / "character-standing-clips-rebuilt.png", [
        [tile(body, name, f"{body.title()} · {name}") for name in ("FoldArms", "Talk", "HoldLantern", "Drink")]
        for body in BODIES
    ], 175, 250)
    board(output / "character-slider-extremes-rebuilt.png",
          [[tile(body, f"{slider}-{end}", f"{body.title()} · {slider.title()} {end}")
            for slider in SLIDERS for end in ("min", "max")] for body in BODIES],
          121, 185)
    for body in BODIES:
        board(output / f"character-detail-{body}-rebuilt.png", [
            [tile(body, f"raised-{view}", f"Arms raised · {view}") for view in VIEWS],
            [tile(body, f"neck-{slider}-{end}-back", f"Neck · {slider} {end}")
             for slider in ("build", "shoulders") for end in ("min", "max")],
            [tile(body, "hand", "Relaxed fingers")] +
            [tile(body, name, name) for name in ("Walk", "Run")],
        ], 175, 250)


if __name__ == "__main__":
    figures(*(Path(arg).resolve() for arg in sys.argv[1:]))

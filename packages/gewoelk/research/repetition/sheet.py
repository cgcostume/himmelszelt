"""Sheets of labelled panels from the study's pictures: python3 sheet.py <out.png> <columns> <label=picture.png> ...
CROP=left,top,right,bottom cuts every picture to that part first."""
import os
import sys
from PIL import Image, ImageDraw, ImageFont

out, columns, panels = sys.argv[1], int(sys.argv[2]), [a.split("=", 1) for a in sys.argv[3:]]
width = 2580 // columns
font = ImageFont.load_default(size=22)
tiles = []
for label, path in panels:
    picture = Image.open(path).convert("RGB")
    if os.environ.get("CROP"):
        picture = picture.crop(tuple(int(v) for v in os.environ["CROP"].split(",")))
    picture = picture.resize((width, round(picture.height * width / picture.width)), Image.LANCZOS)
    draw = ImageDraw.Draw(picture)
    box = draw.textbbox((0, 0), label, font=font)
    draw.rectangle((0, 0, box[2] + 20, box[3] + 16), fill=(16, 18, 22))
    draw.text((10, 6), label, font=font, fill=(240, 240, 240))
    tiles.append(picture)
rows = -(-len(tiles) // columns)
height = max(t.height for t in tiles)
sheet = Image.new("RGB", (width * columns, height * rows), (16, 18, 22))
for i, t in enumerate(tiles):
    sheet.paste(t, ((i % columns) * width, (i // columns) * height))
sheet.save(out, optimize=True)

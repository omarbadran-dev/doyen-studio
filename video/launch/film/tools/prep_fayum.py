# Prepares the Fayum material for the make + parade scenes (run with the scratch venv that has Pillow + fontTools):
#   portraits cropped and sized into assets/fayum/, a luma map for the dither shot, and the outlines of FAYUM.
import os, sys, json, base64
from PIL import Image, ImageOps
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen

HERE = os.path.dirname(os.path.abspath(__file__)); FILM = os.path.dirname(HERE)
SRC = os.path.join(FILM, "..", "material", "art", "fayum"); OUT = os.path.join(FILM, "assets", "fayum")
os.makedirs(OUT, exist_ok=True)
# name: (file, crop box as fractions l, t, r, b)
P = {
  "wreath":    ("A-young-man-in-a-gold-wreath---Google-Art-Project.jpg", (0.02, 0.0, 0.98, 0.92)),
  "cloak":     ("A-man-in-a-blue-cloak---Google-Art-Project.jpg", (0.0, 0.0, 1.0, 1.0)),
  "lady":      ("Anonym---Portrait-of-a-Young-Lady---Google-Art-Project.jpg", (0.03, 0.04, 0.97, 0.9)),
  "garland":   ("Boy-with-a-Floral-Garland-in-His-Hair---Google-Art-Project.jpg", (0.02, 0.02, 0.98, 0.95)),
  "beard":     ("Fayum-portrait-of-a-man---Google-Art-Project.jpg", (0.08, 0.02, 0.92, 0.95)),
  "necklace":  ("Mummy-Portrait--Woman-with-Necklace---Google-Art-Project.jpg", (0.08, 0.04, 0.92, 0.92)),
  "boy":       ("Mummy-Portrait-of-a-Boy---Google-Art-Project.jpg", (0.03, 0.03, 0.97, 0.95)),
  "veil":      ("Mummy-Portrait-of-a-Young-Man---Google-Art-Project.jpg", (0.06, 0.04, 0.94, 0.9)),
  "mantle":    ("Panel-painting-of-a-woman-in-a-blue-mantle-MET-DP310140.jpg", (0.06, 0.03, 0.94, 0.92)),
  "noble":     ("Portrait-of-a-Noblewoman---Google-Art-Project.jpg", (0.04, 0.04, 0.96, 0.92)),
  "gold":      ("Portrait-of-a-Woman---Google-Art-Project.jpg", (0.08, 0.06, 0.92, 0.9)),
}
def crop_to(im, box, ratio):
    w, h = im.size; l, t, r, b = box
    im = im.crop((int(l * w), int(t * h), int(r * w), int(b * h)))
    w, h = im.size
    if w / h > ratio:  # too wide: trim the sides
        nw = int(h * ratio); x = (w - nw) // 2; im = im.crop((x, 0, x + nw, h))
    else:              # too tall: keep the top (the face), trim the bottom
        nh = int(w / ratio); im = im.crop((0, 0, w, nh))
    return im
for name, (f, box) in P.items():
    im = Image.open(os.path.join(SRC, f)).convert("RGB")
    crop_to(im, box, 3 / 4).resize((540, 720), Image.LANCZOS).save(os.path.join(OUT, f"{name}.jpg"), quality=88)
# the hero: the young man in the gold wreath, in a tall arch window (ratio 0.62)
im = Image.open(os.path.join(SRC, P["wreath"][0])).convert("RGB")
crop_to(im, (0.0, 0.0, 1.0, 1.0), 0.62).resize((744, 1200), Image.LANCZOS).save(os.path.join(OUT, "hero.jpg"), quality=90)
# dither luma: the woman in the blue mantle, 270 x 360 cells
im = Image.open(os.path.join(SRC, P["mantle"][0])).convert("L")
lum = ImageOps.autocontrast(crop_to(im, P["mantle"][1], 3 / 4).resize((270, 360), Image.LANCZOS), cutoff=1)
open(os.path.join(OUT, "mantle-luma.b64"), "w").write(base64.b64encode(lum.tobytes()).decode())
# FAYUM outlines from League Gothic (OFL): path data in font units, y up, plus advances
font = TTFont(sys.argv[1]); gs = font.getGlyphSet(); cmap = font.getBestCmap()
glyphs = []
for ch in "FAYUM":
    gname = cmap[ord(ch)]; pen = SVGPathPen(gs); gs[gname].draw(pen)
    glyphs.append({"ch": ch, "d": pen.getCommands(), "adv": font["hmtx"][gname][0]})
os2 = font["OS/2"]
json.dump({"upm": font["head"].unitsPerEm, "cap": getattr(os2, "sCapHeight", 0), "glyphs": glyphs},
          open(os.path.join(HERE, "fayum_glyphs.json"), "w"), indent=1)
print("ok", len(P), "portraits; cap", getattr(os2, "sCapHeight", 0), "upm", font["head"].unitsPerEm, [g["adv"] for g in glyphs])

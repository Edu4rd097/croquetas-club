"""Ilustraciones generadas para los datos de demostración (no son fotos reales de animales)."""

import io
import random

from django.core.files.base import ContentFile
from PIL import Image, ImageDraw, ImageFont

BACKGROUNDS = ["#F2D7B5", "#B6D9C2", "#F0A66C", "#F5F7F2", "#FFF8ED", "#F49B45"]
FURS = ["#8B5E3C", "#D9A066", "#3B2F2F", "#F5E6CC", "#A0A0A0", "#C47A3A", "#FFFFFF", "#5A4636"]
BROWN = "#513D32"


def _font(size):
    for name in ("arialbd.ttf", "DejaVuSans-Bold.ttf", "Arial.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def draw_animal(species: str, seed: int, size: int = 800, caption: str | None = None) -> ContentFile:
    rnd = random.Random(seed)
    bg = rnd.choice(BACKGROUNDS)
    fur = rnd.choice(FURS)
    spot = rnd.choice([f for f in FURS if f != fur])
    img = Image.new("RGB", (size, size), bg)
    d = ImageDraw.Draw(img)
    s = size / 800

    # Plato de croquetas
    d.ellipse([200 * s, 640 * s, 600 * s, 740 * s], fill="#438B68")
    for _ in range(14):
        x, y = rnd.uniform(250, 550) * s, rnd.uniform(650, 690) * s
        d.ellipse([x, y, x + 22 * s, y + 16 * s], fill="#8B5E3C")

    cx, cy, r = 400 * s, 360 * s, 210 * s
    if species == "CAT":
        d.polygon([(cx - r * 0.95, cy - r * 0.2), (cx - r * 0.75, cy - r * 1.25), (cx - r * 0.2, cy - r * 0.85)],
                  fill=fur, outline=BROWN, width=int(6 * s))
        d.polygon([(cx + r * 0.95, cy - r * 0.2), (cx + r * 0.75, cy - r * 1.25), (cx + r * 0.2, cy - r * 0.85)],
                  fill=fur, outline=BROWN, width=int(6 * s))
    else:
        d.ellipse([cx - r * 1.25, cy - r * 0.7, cx - r * 0.6, cy + r * 0.6], fill=spot, outline=BROWN,
                  width=int(6 * s))
        d.ellipse([cx + r * 0.6, cy - r * 0.7, cx + r * 1.25, cy + r * 0.6], fill=spot, outline=BROWN,
                  width=int(6 * s))
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=fur, outline=BROWN, width=int(7 * s))
    if rnd.random() > 0.4:
        d.ellipse([cx + r * 0.1, cy - r * 0.8, cx + r * 0.75, cy - r * 0.05], fill=spot)
    # ojos
    for side in (-1, 1):
        ex = cx + side * r * 0.38
        d.ellipse([ex - 26 * s, cy - 50 * s, ex + 26 * s, cy + 8 * s], fill=BROWN)
        d.ellipse([ex - 8 * s, cy - 40 * s, ex + 6 * s, cy - 26 * s], fill="#FFFFFF")
    # hocico
    d.ellipse([cx - r * 0.42, cy + r * 0.15, cx + r * 0.42, cy + r * 0.7], fill="#FFF8ED", outline=BROWN,
              width=int(5 * s))
    d.polygon([(cx - 26 * s, cy + r * 0.25), (cx + 26 * s, cy + r * 0.25), (cx, cy + r * 0.42)], fill=BROWN)
    d.arc([cx - 40 * s, cy + r * 0.32, cx, cy + r * 0.6], 20, 160, fill=BROWN, width=int(5 * s))
    d.arc([cx, cy + r * 0.32, cx + 40 * s, cy + r * 0.6], 20, 160, fill=BROWN, width=int(5 * s))
    if species == "CAT":
        for side in (-1, 1):
            for dy in (-12, 8):
                d.line([cx + side * 60 * s, cy + r * 0.45 + dy * s, cx + side * 170 * s, cy + r * 0.4 + dy * 2 * s],
                       fill=BROWN, width=int(4 * s))
    else:
        d.ellipse([cx - 22 * s, cy + r * 0.55, cx + 22 * s, cy + r * 0.85], fill="#E86A6A")

    # Marca de demostración
    d.rounded_rectangle([20 * s, 20 * s, 190 * s, 80 * s], radius=18 * s, fill=BROWN)
    d.text((44 * s, 30 * s), "DEMO", fill="#FFF8ED", font=_font(int(36 * s)))
    if caption:
        d.text((40 * s, size - 60 * s), caption[:38], fill=BROWN, font=_font(int(30 * s)))

    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=82)
    return ContentFile(buf.getvalue(), name=f"demo-{species.lower()}-{seed}.jpg")


def draw_receipt(seed: int, amount: str, vendor: str) -> ContentFile:
    img = Image.new("RGB", (600, 800), "#FFFFFF")
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 600, 90], fill="#F2D7B5")
    d.text((30, 25), "TICKET DE DEMOSTRACIÓN", fill=BROWN, font=_font(30))
    d.text((30, 130), vendor, fill=BROWN, font=_font(28))
    rnd = random.Random(seed)
    y = 200
    for item in ("Croquetas adulto 4 kg", "Alimento húmedo x6", "Bolsa de transporte"):
        d.text((30, y), item, fill=BROWN, font=_font(22))
        d.text((430, y), f"${rnd.randint(20, 200)}.00", fill=BROWN, font=_font(22))
        y += 50
    d.line([30, y + 20, 570, y + 20], fill=BROWN, width=2)
    d.text((30, y + 40), "TOTAL", fill=BROWN, font=_font(30))
    d.text((400, y + 40), f"${amount}", fill=BROWN, font=_font(30))
    d.text((30, 720), "Documento ficticio para datos demo", fill="#8A8178", font=_font(20))
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=80)
    return ContentFile(buf.getvalue(), name=f"demo-receipt-{seed}.jpg")

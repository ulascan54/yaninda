"""Yanında marka varlıklarını referans logodan üretir.

Logo yeniden çizilmez: yalnızca orantılı (tek ölçekli) yeniden boyutlandırma, ortalama ve
gerekiyorsa opak zemin üzerine yerleştirme yapılır.
Kullanım: python make_assets.py <logo.png> <çıktı_klasörü>
"""

import sys
from pathlib import Path

from PIL import Image

CREAM = (0xFA, 0xF8, 0xF5, 255)

src = Image.open(sys.argv[1]).convert("RGBA")
out = Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)

# Görünür içerik sınırı (yarı saydam kenar kırıntılarını hesaba katmadan)
alpha = src.getchannel("A")
left, top, right, bottom = alpha.point(lambda v: 255 if v > 128 else 0).getbbox()
cx, cy = (left + right) / 2, (top + bottom) / 2
content = max(right - left, bottom - top)


def framed(size: int, fraction: float) -> Image.Image:
    """İçeriği `size` karenin `fraction` oranını kaplayacak şekilde ortalanmış, saydam kare."""
    side = content / fraction
    box = (cx - side / 2, cy - side / 2, cx + side / 2, cy + side / 2)
    box = tuple(round(v) for v in box)
    # Kaynak dışına taşan bölgeler saydam kalır
    canvas = Image.new("RGBA", (box[2] - box[0], box[3] - box[1]), (0, 0, 0, 0))
    canvas.paste(src, (-box[0], -box[1]))
    return canvas.resize((size, size), Image.Resampling.LANCZOS)


def on_cream(img: Image.Image) -> Image.Image:
    bg = Image.new("RGBA", img.size, CREAM)
    bg.alpha_composite(img)
    return bg.convert("RGB")  # iOS simgesi saydamlık içermemeli


# Uygulama içi logo (saydam)
framed(720, 0.96).save(out / "logo.png", optimize=True)
# iOS / genel uygulama simgesi: 1024x1024, opak
on_cream(framed(1024, 0.70)).save(out / "icon.png", optimize=True)
# Android adaptive icon ön planı: içerik ~%62 (66% güvenli alan içinde), saydam
framed(1024, 0.62).save(out / "android-icon-foreground.png", optimize=True)
# Açılış ekranı görseli (saydam; zemin rengi app.json'da)
framed(600, 0.96).save(out / "splash-icon.png", optimize=True)
# Web favicon
on_cream(framed(48, 0.86)).save(out / "favicon.png", optimize=True)

print("içerik kutusu:", (left, top, right, bottom), "merkez:", (cx, cy))

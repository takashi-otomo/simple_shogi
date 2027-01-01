"""休んでいる案内役の影（形だけの絵）を作る。

使い方（Pillow が要る）: python docs/guide-character-motion/silhouettes.py
画面の絵と重なるように、それぞれの VIEW（itoha/mesh.ts・kyoko/parts.ts）と同じ範囲を切り出す。
色は CSS で付けるので、絵は透明度だけを使う。
"""

from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

GUIDE = Path(__file__).resolve().parents[2] / "frontend/src/guide"
WIDTH = 320


def save(shape: Image.Image, name: str) -> None:
    shape = shape.resize((WIDTH, round(WIDTH * shape.height / shape.width)), Image.LANCZOS)
    out = Image.new("RGBA", shape.size, (0, 0, 0, 0))
    out.putalpha(shape)
    out.save(GUIDE / name / "parts/silhouette.webp", quality=60, alpha_quality=80, method=6)


def itoha() -> Image.Image:
    return Image.open(GUIDE / "itoha/parts/talk.webp").getchannel("A").crop((34, 78, 478, 504))


def kyoko() -> Image.Image:
    """背景が無地に近いので、上の左右の端から、色の近い所を塗りつぶして抜く"""
    base = Image.open(GUIDE / "kyoko/parts/base.webp").convert("RGB")
    key = (255, 0, 255)
    filled = base.filter(ImageFilter.GaussianBlur(1))
    for x in (2, base.width - 3):
        for y in (2, base.height // 3):
            if filled.getpixel((x, y)) != key:
                ImageDraw.floodfill(filled, (x, y), key, thresh=46)
    back = ImageChops.difference(filled, Image.new("RGB", base.size, key)).convert("L")
    shape = back.point(lambda v: 255 if v else 0)
    # 細い抜け残りと穴をならし、縁をやわらげる
    shape = shape.filter(ImageFilter.MedianFilter(7)).filter(ImageFilter.GaussianBlur(1))
    k = base.width / 1024
    return shape.crop(tuple(round(v * k) for v in (63, 116, 963, 1016)))


if __name__ == "__main__":
    save(itoha(), "itoha")
    save(kyoko(), "kyoko")

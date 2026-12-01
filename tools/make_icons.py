"""내 건강수첩 아이콘 만들기.

사용: python make_icons.py   (Pillow 필요)
icons 폴더에 192·512·마스크용 512·아이폰용 180 크기 PNG를 만든다.
"""
import math
import os

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "icons")
ACCENT = (98, 80, 214, 255)
WHITE = (255, 255, 255, 255)


def heart_points(cx, cy, s, n=240):
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n
        x = 16 * math.sin(t) ** 3
        y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((cx + x * s, cy - y * s))
    return pts


def draw_icon(size, full_bleed, content):
    """full_bleed: 모서리를 둥글리지 않고 꽉 채움(마스크·아이폰용). content: 하트가 차지하는 폭 비율."""
    S = size * 4  # 4배로 그린 뒤 줄여서 가장자리를 부드럽게
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if full_bleed:
        d.rectangle([0, 0, S, S], fill=ACCENT)
    else:
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.22), fill=ACCENT)
    hs = S * content / 32.0  # 하트 폭은 32단위
    cx = S / 2
    cy = S / 2 - 2 * hs  # 하트의 세로 중심(-2)을 캔버스 가운데에 맞춤
    d.polygon(heart_points(cx, cy, hs), fill=WHITE)
    # 하트를 가로지르는 맥박선
    mid = S / 2 + 0.5 * hs
    a = 9.5 * hs
    pts = [
        (cx - a, mid), (cx - a * 0.42, mid), (cx - a * 0.2, mid - a * 0.5),
        (cx + a * 0.06, mid + a * 0.42), (cx + a * 0.28, mid - a * 0.14), (cx + a * 0.44, mid), (cx + a, mid),
    ]
    d.line(pts, fill=ACCENT, width=max(4, int(1.7 * hs)), joint="curve")
    return img.resize((size, size), Image.LANCZOS)


def main():
    os.makedirs(OUT, exist_ok=True)
    draw_icon(192, False, 0.62).save(os.path.join(OUT, "icon-192.png"))
    draw_icon(512, False, 0.62).save(os.path.join(OUT, "icon-512.png"))
    draw_icon(512, True, 0.50).save(os.path.join(OUT, "icon-maskable-512.png"))
    draw_icon(180, True, 0.60).convert("RGB").save(os.path.join(OUT, "apple-touch-icon.png"))
    print("icons written to", OUT)


if __name__ == "__main__":
    main()

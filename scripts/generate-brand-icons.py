#!/usr/bin/env python3
"""Rasterize the LoftLife / Friendr mark into favicon, PWA, and social images."""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
BRAND = ROOT / "public" / "brand"
ICONS = ROOT / "public" / "icons"

PINK = (244, 114, 182, 255)
BLUE = (56, 189, 248, 255)
LAV = (167, 139, 250, 255)
NIGHT = (17, 24, 39, 255)

# Geometry taken from Friendr's mark.png (480x331, r=165.5, centers 165 and 314).
VB_W, VB_H = 480.0, 331.0
R = 165.5
CX_L, CX_R, CY = 165.0, 314.0, 165.5


def _in_circle(x: float, y: float, cx: float, cy: float, r: float) -> bool:
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def render_mark(width: int, height: int, scale: int = 3) -> Image.Image:
    """Draw the overlapping-circles mark with supersampling."""
    sw, sh = width * scale, height * scale
    img = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
    px = img.load()
    sx, sy = sw / VB_W, sh / VB_H
    for y in range(sh):
        # map pixel center to viewBox
        vy = (y + 0.5) / sy
        for x in range(sw):
            vx = (x + 0.5) / sx
            left = _in_circle(vx, vy, CX_L, CY, R)
            right = _in_circle(vx, vy, CX_R, CY, R)
            if left and right:
                px[x, y] = LAV
            elif left:
                px[x, y] = PINK
            elif right:
                px[x, y] = BLUE
    if scale != 1:
        img = img.resize((width, height), Image.Resampling.LANCZOS)
    return img


def icon_tile(size: int, mark_ratio: float = 0.72) -> Image.Image:
    tile = Image.new("RGBA", (size, size), NIGHT)
    mark_w = int(round(size * mark_ratio))
    mark_h = int(round(mark_w * VB_H / VB_W))
    mark = render_mark(mark_w, mark_h, scale=4 if size >= 180 else 6)
    x = (size - mark_w) // 2
    y = (size - mark_h) // 2
    tile.alpha_composite(mark, (x, y))
    return tile


def find_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        Path("/usr/share/fonts/truetype/sand-box/google/Quicksand/Quicksand-VariableFont_wght.ttf"),
        ROOT / "scripts" / ".brand-fonts" / "Quicksand-Bold.ttf",
        ROOT / "node_modules/@fontsource/quicksand/files/quicksand-latin-700-normal.woff",
        Path("/usr/share/fonts/truetype/quicksand/Quicksand-Bold.ttf"),
        Path("/usr/share/fonts/opentype/quicksand/Quicksand-Bold.otf"),
    ]
    # fontsource ships woff/woff2; Pillow may not open woff. Prefer a ttf if we unpack one.
    candidates.extend(sorted((ROOT / "scripts" / ".brand-fonts").glob("Quicksand-Bold.*")) if (ROOT / "scripts" / ".brand-fonts").exists() else [])
    for path in candidates:
        if path.exists() and path.suffix.lower() in {".ttf", ".otf"}:
            font = ImageFont.truetype(str(path), size=size)
            setter = getattr(font, "set_variation_by_axes", None)
            if callable(setter):
                try:
                    setter([700])
                except OSError:
                    pass
            return font
    # Last resort: try woff
    for path in candidates:
        if path.exists():
            try:
                return ImageFont.truetype(str(path), size=size)
            except OSError:
                continue
    raise FileNotFoundError("Quicksand Bold (.ttf or .otf) is required to draw the wordmark")


def gradient_text(text: str, font: ImageFont.ImageFont, colors: list[tuple[int, int, int]]) -> Image.Image:
    dummy = Image.new("L", (4, 4), 0)
    draw = ImageDraw.Draw(dummy)
    left, top, right, bottom = draw.textbbox((0, 0), text, font=font)
    w, h = max(1, right - left), max(1, bottom - top)
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).text((-left, -top), text, font=font, fill=255)
    grad = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gp = grad.load()
    stops = [(0.0, colors[0]), (0.5, colors[1]), (1.0, colors[2])]
    for x in range(w):
        t = x / max(1, w - 1)
        if t <= 0.5:
            u = t / 0.5
            c0, c1 = colors[0], colors[1]
        else:
            u = (t - 0.5) / 0.5
            c0, c1 = colors[1], colors[2]
        r = int(c0[0] + (c1[0] - c0[0]) * u)
        g = int(c0[1] + (c1[1] - c0[1]) * u)
        b = int(c0[2] + (c1[2] - c0[2]) * u)
        for y in range(h):
            a = mask.getpixel((x, y))
            if a:
                gp[x, y] = (r, g, b, a)
    return grad


def soft_blob(size: tuple[int, int], color: tuple[int, int, int], center: tuple[int, int], radius: int, alpha: int) -> Image.Image:
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    overlay = Image.new("L", size, 0)
    draw = ImageDraw.Draw(overlay)
    x, y = center
    draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=alpha)
    overlay = overlay.filter(ImageFilter.GaussianBlur(radius=radius * 0.55))
    color_img = Image.new("RGBA", size, color + (0,))
    color_img.putalpha(overlay)
    return color_img


def draw_og_image() -> Image.Image:
    w, h = 1200, 630
    canvas = Image.new("RGBA", (w, h), NIGHT)
    for blob in (
        soft_blob((w, h), (244, 114, 182), (220, 80), 420, 90),
        soft_blob((w, h), (167, 139, 250), (900, 140), 360, 70),
        soft_blob((w, h), (56, 189, 248), (980, 520), 400, 80),
    ):
        canvas = Image.alpha_composite(canvas, blob)

    mark = render_mark(420, int(420 * VB_H / VB_W), scale=3)
    font = find_font(148)
    word = gradient_text("LoftLife", font, [PINK[:3], LAV[:3], BLUE[:3]])
    try:
        sub_font = find_font(36)
    except FileNotFoundError:
        sub_font = font
    # Re-open a lighter size; Quicksand 700 is fine for the tagline at small size.
    tag = "World of Lofters"
    dummy = Image.new("L", (4, 4), 0)
    bbox = ImageDraw.Draw(dummy).textbbox((0, 0), tag, font=sub_font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    tag_img = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    ImageDraw.Draw(tag_img).text((-bbox[0], -bbox[1]), tag, font=sub_font, fill=(255, 255, 255, 200))

    gap = 36
    lockup_w = mark.width + gap + word.width
    lockup_h = max(mark.height, word.height)
    x0 = (w - lockup_w) // 2
    y0 = (h - lockup_h - 28 - tag_img.height) // 2
    canvas.alpha_composite(mark, (x0, y0 + (lockup_h - mark.height) // 2))
    canvas.alpha_composite(word, (x0 + mark.width + gap, y0 + (lockup_h - word.height) // 2))
    canvas.alpha_composite(tag_img, ((w - tag_img.width) // 2, y0 + lockup_h + 28))
    return canvas


def main() -> None:
    ICONS.mkdir(parents=True, exist_ok=True)
    BRAND.mkdir(parents=True, exist_ok=True)

    icon_tile(192).save(ICONS / "loftlife-192.png", optimize=True)
    icon_tile(512).save(ICONS / "loftlife-512.png", optimize=True)
    icon_tile(180).save(ICONS / "apple-touch-icon.png", optimize=True)
    icon_tile(32).save(ICONS / "loftlife-32.png", optimize=True)
    icon_tile(48).save(ICONS / "loftlife-48.png", optimize=True)
    # Transparent mark PNG for reuse (e.g. docs).
    render_mark(480, 331, scale=2).save(BRAND / "loftlife-mark.png", optimize=True)
    draw_og_image().convert("RGB").save(BRAND / "og-image.png", optimize=True, quality=95)
    print("Wrote brand icons and og-image.png")


if __name__ == "__main__":
    main()

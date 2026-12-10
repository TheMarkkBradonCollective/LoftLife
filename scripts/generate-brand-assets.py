#!/usr/bin/env python3
"""Generate the FRIENDR brand assets from the identity board.

Writes the vector logo set (symbol, wordmark and horizontal lockups in colour,
dark-on-light and white-on-dark), the app icons, the favicon, the PWA icons,
the transparent mark PNG and the social share image.

The wordmark is drawn from the Quicksand Bold glyph outlines, so every SVG
contains real vector paths and never depends on a font being installed.

Usage
-----
    scripts/.brand-fonts/Quicksand-Bold.ttf   (committed; OFL, see LICENSES.md)
    npm run brand:assets                      (needs Pillow + fonttools)

The palette is fixed by the board: pink #F8A5C2, blue #7ECBE3, lavender
#C9B6D9, dark #2D2D2D and white #FFFFFF. Do not add other colours.
"""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
BRAND = ROOT / "public" / "brand"
ICONS = ROOT / "public" / "icons"
FONT_DIR = ROOT / "scripts" / ".brand-fonts"
FONT_FILE = FONT_DIR / "Quicksand-Bold.ttf"

PINK = "#F8A5C2"
BLUE = "#7ECBE3"
LAVENDER = "#C9B6D9"
DARK = "#2D2D2D"
WHITE = "#FFFFFF"
SOFT_GREY = "#6B6B73"

# Symbol geometry: two overlapping circles in a 480 x 331 viewBox. The
# intersection (the lavender lens) is where two people meet.
VB_W, VB_H = 480.0, 331.0
R = 165.5
CX_L, CX_R, CY = 165.0, 314.0, 165.5
LENS_X = (CX_L + CX_R) / 2
LENS_Y = math.sqrt(R * R - ((CX_R - CX_L) / 2) ** 2)
LENS_TOP = CY - LENS_Y
LENS_BOTTOM = CY + LENS_Y
LENS_PATH = (
    f"M{LENS_X:.3f} {LENS_TOP:.3f}"
    f" A{R} {R} 0 0 1 {LENS_X:.3f} {LENS_BOTTOM:.3f}"
    f" A{R} {R} 0 0 1 {LENS_X:.3f} {LENS_TOP:.3f} Z"
)

WORDMARK = "friendr"
SLOGAN = "Our world. Our people."


# --------------------------------------------------------------------------
# Font outlines
# --------------------------------------------------------------------------
def load_font(size_px: float) -> TTFont:
    if not FONT_FILE.exists():
        raise FileNotFoundError(
            f"{FONT_FILE.relative_to(ROOT)} is missing. It is committed with the repo; "
            "restore it from git before regenerating brand assets."
        )
    return TTFont(str(FONT_FILE))


def text_path(
    font: TTFont, text: str, size_px: float, tracking_em: float = 0.0
) -> tuple[str, tuple[float, float, float, float], list[list[tuple[float, float]]]]:
    """Return (svg path, bbox, contours) for `text` sitting on a baseline at y=0.

    The y axis is flipped for SVG, so a glyph above the baseline gets a
    negative y, and the caller translates the path into place.
    """
    upem = font["head"].unitsPerEm
    scale = size_px / upem
    glyphs = font.getGlyphSet()
    cmap = font.getBestCmap()
    hmtx = font["hmtx"]

    x = 0.0
    commands: list[str] = []
    contours: list[list[tuple[float, float]]] = []
    minx = miny = math.inf
    maxx = maxy = -math.inf

    for char in text:
        name = cmap.get(ord(char))
        if name is None:
            x += size_px * 0.3
            continue
        glyph = glyphs[name]
        pen = SVGPathPen(glyphs)
        transform = (
            scale,
            0.0,
            0.0,
            -scale,
            x,
            0.0,
        )
        glyph.draw(TransformPen(pen, transform))
        segment = pen.getCommands()
        if segment:
            commands.append(segment)
        bounds = BoundsPen(glyphs)
        glyph.draw(TransformPen(bounds, transform))
        if bounds.bounds is not None:
            bx0, by0, bx1, by1 = bounds.bounds
            minx, miny = min(minx, bx0), min(miny, by0)
            maxx, maxy = max(maxx, bx1), max(maxy, by1)
        advance = hmtx[name][0] * scale
        x += advance + tracking_em * size_px

    if not math.isfinite(minx):
        raise ValueError(f"{text!r} has no drawable glyphs")
    return " ".join(commands), (minx, miny, maxx, maxy), contours


def gradient_defs(x0: float, x1: float, stops: list[tuple[float, str]]) -> str:
    inner = "".join(
        f'<stop offset="{offset:g}" stop-color="{color}"/>' for offset, color in stops
    )
    return (
        f'<linearGradient id="friendr-gradient" gradientUnits="userSpaceOnUse" '
        f'x1="{x0:.2f}" y1="0" x2="{x1:.2f}" y2="0">{inner}</linearGradient>'
    )


def wordmark_svg(
    *,
    color_mode: str = "gradient",
    size_px: float = 160.0,
    tracking_em: float = -0.012,
    padding: float = 8.0,
) -> tuple[str, float, float, str]:
    """Return (svg body markup, width, height, path) for the wordmark alone."""
    font = load_font(size_px)
    path, (minx, miny, maxx, maxy), _ = text_path(font, WORDMARK, size_px, tracking_em)
    width = (maxx - minx) + padding * 2
    height = (maxy - miny) + padding * 2
    dx, dy = padding - minx, padding - miny
    body = f'<g transform="translate({dx:.2f} {dy:.2f})">'
    if color_mode == "gradient":
        body += (
            f'<defs>{gradient_defs(minx, maxx, [(0.0, PINK), (0.5, LAVENDER), (1.0, BLUE)])}</defs>'
            f'<path d="{path}" fill="url(#friendr-gradient)"/>'
        )
    else:
        fill = DARK if color_mode == "dark" else WHITE
        body += f'<path d="{path}" fill="{fill}"/>'
    body += "</g>"
    return body, width, height, path


# --------------------------------------------------------------------------
# SVG writers
# --------------------------------------------------------------------------
def symbol_markup(mode: str) -> str:
    """The two circles and their lens, as SVG markup in the 480 x 331 viewBox."""
    if mode == "color":
        return (
            f'<circle cx="{CX_L}" cy="{CY}" r="{R}" fill="{PINK}"/>'
            f'<circle cx="{CX_R}" cy="{CY}" r="{R}" fill="{BLUE}"/>'
            f'<path d="{LENS_PATH}" fill="{LAVENDER}"/>'
        )
    if mode == "dark":
        # Dark circles with a light lens outline: the mono-on-light version.
        return (
            f'<circle cx="{CX_L}" cy="{CY}" r="{R}" fill="{DARK}"/>'
            f'<circle cx="{CX_R}" cy="{CY}" r="{R}" fill="{DARK}"/>'
            f'<path d="{LENS_PATH}" fill="none" stroke="{WHITE}" stroke-width="16"/>'
        )
    # White circles with a dark lens outline: the mono-on-dark version.
    return (
        f'<circle cx="{CX_L}" cy="{CY}" r="{R}" fill="{WHITE}"/>'
        f'<circle cx="{CX_R}" cy="{CY}" r="{R}" fill="{WHITE}"/>'
        f'<path d="{LENS_PATH}" fill="none" stroke="{DARK}" stroke-width="16"/>'
    )


def write_symbol(mode: str, filename: str) -> None:
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {VB_W:g} {VB_H:g}" '
        f'role="img" aria-label="FRIENDR">\n  {symbol_markup(mode)}\n</svg>\n'
    )
    (BRAND / filename).write_text(svg, encoding="utf-8")


def lockup_svg(mode: str, slogan: bool, filename: str) -> None:
    """Horizontal lockup: symbol + wordmark (+ optional slogan underneath)."""
    font = load_font(160.0)
    word_path, (minx, miny, maxx, maxy), _ = text_path(font, WORDMARK, 160.0, -0.012)
    word_w = maxx - minx

    mark_w = 300.0
    mark_h = mark_w * VB_H / VB_W
    gap = 54.0

    slogan_size = 30.0
    slogan_path, slogan_bounds = "", (0.0, 0.0, 0.0, 0.0)
    if slogan:
        slogan_font = load_font(slogan_size)
        slogan_path, slogan_bounds, _ = text_path(
            slogan_font, SLOGAN, slogan_size, 0.005
        )

    total_w = mark_w + gap + word_w
    text_h = maxy - miny
    content_h = text_h + (slogan_bounds[3] - slogan_bounds[1] + 30.0 if slogan else 0.0)
    height = max(mark_h, content_h) + 24.0
    mark_y = (height - mark_h) / 2
    text_top = (height - content_h) / 2

    # Scale the 480 x 331 symbol into the lockup slot.
    s = mark_w / VB_W
    colors = {
        "color": (PINK, BLUE, LAVENDER),
        "dark": (DARK, DARK, DARK),
        "light": (WHITE, WHITE, WHITE),
    }[mode]
    if mode == "color":
        mark = (
            f'<g transform="translate(6 {mark_y:.2f}) scale({s:.5f})">'
            f'<circle cx="{CX_L}" cy="{CY}" r="{R}" fill="{PINK}"/>'
            f'<circle cx="{CX_R}" cy="{CY}" r="{R}" fill="{BLUE}"/>'
            f'<path d="{LENS_PATH}" fill="{LAVENDER}"/>'
            f"</g>"
        )
    else:
        stroke = WHITE if mode == "dark" else DARK
        mark = (
            f'<g transform="translate(6 {mark_y:.2f}) scale({s:.5f})">'
            f'<circle cx="{CX_L}" cy="{CY}" r="{R}" fill="{colors[0]}"/>'
            f'<circle cx="{CX_R}" cy="{CY}" r="{R}" fill="{colors[1]}"/>'
            f'<path d="{LENS_PATH}" fill="none" stroke="{stroke}" stroke-width="16"/>'
            f"</g>"
        )

    word_x = mark_w + gap - minx
    word_y = text_top - miny
    if mode == "gradient" or mode == "color":
        fill = "url(#friendr-gradient)"
        defs = (
            f"<defs>{gradient_defs(mark_w + gap, mark_w + gap + word_w, [(0.0, PINK), (0.5, LAVENDER), (1.0, BLUE)])}</defs>"
        )
    else:
        fill = DARK if mode == "dark" else WHITE
        defs = ""

    parts = [defs, mark, f'<path transform="translate({word_x:.2f} {word_y:.2f})" d="{word_path}" fill="{fill}"/>']

    if slogan:
        sx = word_x - slogan_bounds[0]
        sy = text_top + text_h + 16.0 - slogan_bounds[1]
        slogan_fill = SOFT_GREY if mode in {"color", "dark"} else "#EDE9F2"
        parts.append(
            f'<path transform="translate({sx:.2f} {sy:.2f})" d="{slogan_path}" fill="{slogan_fill}"/>'
        )

    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total_w + 12:.2f} {height:.2f}" '
        f'role="img" aria-label="FRIENDR — {SLOGAN}">\n  ' + "\n  ".join(parts) + "\n</svg>\n"
    )
    (BRAND / filename).write_text(svg, encoding="utf-8")


def write_wordmark(mode: str, slogan: bool, filename: str) -> None:
    font = load_font(160.0)
    path, (minx, miny, maxx, maxy), _ = text_path(font, WORDMARK, 160.0, -0.012)
    width = maxx - minx
    height = maxy - miny

    parts: list[str] = []
    if mode == "gradient":
        parts.append(f"<defs>{gradient_defs(minx, maxx, [(0.0, PINK), (0.5, LAVENDER), (1.0, BLUE)])}</defs>")
        fill = "url(#friendr-gradient)"
    elif mode == "dark":
        fill = DARK
    else:
        fill = WHITE

    slogan_size = 30.0
    slogan_path, slogan_bounds = "", (0.0, 0.0, 0.0, 0.0)
    if slogan:
        slogan_font = load_font(slogan_size)
        slogan_path, slogan_bounds, _ = text_path(slogan_font, SLOGAN, slogan_size, 0.005)

    pad = 8.0
    total_h = height + (slogan_bounds[3] - slogan_bounds[1] + 22.0 if slogan else 0.0)
    parts.append(
        f'<path transform="translate({pad - minx:.2f} {pad - miny:.2f})" d="{path}" fill="{fill}"/>'
    )
    if slogan:
        slogan_fill = SOFT_GREY if mode in {"gradient", "dark"} else "#EDE9F2"
        parts.append(
            f'<path transform="translate({pad - slogan_bounds[0]:.2f} '
            f'{pad + height + 22.0 - slogan_bounds[1]:.2f})" d="{slogan_path}" fill="{slogan_fill}"/>'
        )
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width + pad * 2:.2f} {total_h + pad * 2:.2f}" '
        f'role="img" aria-label="FRIENDR">\n  ' + "\n  ".join(parts) + "\n</svg>\n"
    )
    (BRAND / filename).write_text(svg, encoding="utf-8")


# --------------------------------------------------------------------------
# Raster assets
# --------------------------------------------------------------------------
SS = 4  # supersampling for the circles


def render_symbol(width: int, mode: str = "color") -> Image.Image:
    """Transparent symbol, drawn with supersampling and painted by membership."""
    height = int(round(width * VB_H / VB_W))
    sw, sh = width * SS, height * SS
    img = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
    px = img.load()
    sx, sy = sw / VB_W, sh / VB_H

    def rgb(hex_color: str) -> tuple[int, int, int, int]:
        hex_color = hex_color.lstrip("#")
        return (
            int(hex_color[0:2], 16),
            int(hex_color[2:4], 16),
            int(hex_color[4:6], 16),
            255,
        )

    pink, blue, lav = rgb(PINK), rgb(BLUE), rgb(LAVENDER)
    dark, white = rgb(DARK), rgb(WHITE)

    for y in range(sh):
        vy = (y + 0.5) / sy
        for x in range(sw):
            vx = (x + 0.5) / sx
            left = (vx - CX_L) ** 2 + (vy - CY) ** 2 <= R * R
            right = (vx - CX_R) ** 2 + (vy - CY) ** 2 <= R * R
            if not (left or right):
                continue
            if mode == "color":
                px[x, y] = lav if (left and right) else pink if left else blue
            elif mode == "dark":
                px[x, y] = dark
            else:
                px[x, y] = white
    if SS != 1:
        img = img.resize((width, height), Image.Resampling.LANCZOS)

    if mode != "color":
        # Outline the lens so the mono mark keeps its "two people meeting" read.
        scale = width / VB_W
        overlay = Image.new("RGBA", (width, height), (0, 0, 0, 0))
        draw = ImageDraw.Draw(overlay)
        stroke = rgb(WHITE if mode == "dark" else DARK)
        lens = [
            (LENS_X * scale + math.cos(t) * R * scale, CY * scale + math.sin(t) * R * scale)
            for t in [math.radians(a) for a in range(0, 361)]
        ]
        # Left edge comes from the right circle, so keep only x <= lens axis.
        left_edge = [p for p in lens if p[0] <= LENS_X * scale + 0.5]
        right_circle = [
            (
                CX_R * scale + math.cos(t) * R * scale,
                CY * scale + math.sin(t) * R * scale,
            )
            for t in [math.radians(a) for a in range(0, 361)]
        ]
        right_edge = [p for p in right_circle if p[0] >= LENS_X * scale - 0.5]
        draw.line(left_edge, fill=stroke, width=max(1, int(round(16 * scale))), joint="curve")
        draw.line(right_edge, fill=stroke, width=max(1, int(round(16 * scale))), joint="curve")
        img = Image.alpha_composite(img, overlay)
    return img


def app_icon(size: int, *, background: str = WHITE, ratio: float = 0.56) -> Image.Image:
    """Rounded app icon: the symbol on a soft tile, mark at 56% of the width."""
    radius = int(round(size * 0.22))
    tile = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(tile).rounded_rectangle(
        (0, 0, size - 1, size - 1), radius=radius, fill=background
    )
    if background == WHITE:
        # A hairline keeps a white tile visible on a white browser chrome.
        ImageDraw.Draw(tile).rounded_rectangle(
            (0, 0, size - 1, size - 1),
            radius=radius,
            outline=(233, 226, 239, 255),
            width=max(1, size // 160),
        )
    mark_w = max(8, int(round(size * ratio)))
    mark = render_symbol(mark_w * SS, "color").resize(
        (mark_w, int(round(mark_w * VB_H / VB_W))), Image.Resampling.LANCZOS
    )
    tile.alpha_composite(mark, ((size - mark.width) // 2, (size - mark.height) // 2))
    return tile


def og_image() -> Image.Image:
    """1200 x 630 social card: aurora field, symbol, wordmark and slogan."""
    w, h = 1200, 630
    canvas = Image.new("RGBA", (w, h), (255, 255, 255, 255))

    def blob(color: str, center: tuple[int, int], radius: int, alpha: int) -> None:
        layer = Image.new("L", (w, h), 0)
        ImageDraw.Draw(layer).ellipse(
            (center[0] - radius, center[1] - radius, center[0] + radius, center[1] + radius),
            fill=alpha,
        )
        layer = layer.filter(ImageFilter.GaussianBlur(radius * 0.6))
        tint = Image.new("RGBA", (w, h), color)
        tint.putalpha(layer)
        canvas.alpha_composite(tint)

    blob(PINK, (-40, -60), 520, 120)
    blob(BLUE, (w + 60, h + 80), 460, 110)
    blob(LAVENDER, (w // 2, h // 2), 420, 45)

    font = load_font(210.0)
    path, (minx, miny, maxx, maxy), _ = text_path(font, WORDMARK, 210.0, -0.012)
    # Rasterise the wordmark by asking Pillow for the same font.
    word_font = _pillow_font(int(210))
    slogan_font = _pillow_font(38)

    mark = render_symbol(360, "color")
    gap = 34
    word_bbox = ImageDraw.Draw(canvas).textbbox((0, 0), WORDMARK, font=word_font)
    word_w = word_bbox[2] - word_bbox[0]
    slogan_bbox = ImageDraw.Draw(canvas).textbbox((0, 0), SLOGAN, font=slogan_font)
    slogan_w = slogan_bbox[2] - slogan_bbox[0]
    slogan_h = slogan_bbox[3] - slogan_bbox[1]

    lock_w = mark.width + gap + word_w
    lock_h = max(mark.height, word_bbox[3] - word_bbox[1])
    x0 = (w - lock_w) // 2
    y0 = (h - lock_h - slogan_h - 46) // 2

    canvas.alpha_composite(mark, (x0, y0 + (lock_h - mark.height) // 2))
    _gradient_text(
        canvas,
        WORDMARK,
        word_font,
        (x0 + mark.width + gap - word_bbox[0], y0 - word_bbox[1]),
        [(0.0, PINK), (0.5, LAVENDER), (1.0, BLUE)],
    )
    draw = ImageDraw.Draw(canvas)
    draw.text(
        ((w - slogan_w) // 2 - slogan_bbox[0], y0 + lock_h + 46 - slogan_bbox[1]),
        SLOGAN,
        font=slogan_font,
        fill=DARK,
    )
    return canvas


def _pillow_font(size: int):
    from PIL import ImageFont

    return ImageFont.truetype(str(FONT_FILE), size=size)


def _gradient_text(
    canvas: Image.Image,
    text: str,
    font,
    xy: tuple[int, int],
    stops: list[tuple[float, str]],
) -> None:
    bbox = canvas.getbbox()  # keep Pillow's lazy load predictable
    del bbox
    draw = ImageDraw.Draw(canvas)
    text_bbox = draw.textbbox((0, 0), text, font=font)
    tw, th = text_bbox[2] - text_bbox[0], text_bbox[3] - text_bbox[1]
    mask = Image.new("L", (tw, th), 0)
    ImageDraw.Draw(mask).text((-text_bbox[0], -text_bbox[1]), text, font=font, fill=255)

    def lerp(a: str, b: str, t: float) -> tuple[int, int, int]:
        a = a.lstrip("#")
        b = b.lstrip("#")
        return tuple(
            int(int(a[i : i + 2], 16) + (int(b[i : i + 2], 16) - int(a[i : i + 2], 16)) * t)
            for i in (0, 2, 4)
        )

    gradient = Image.new("RGBA", (tw, th))
    px = gradient.load()
    for x in range(tw):
        t = x / max(1, tw - 1)
        if t <= 0.5:
            rgb = lerp(stops[0][1], stops[1][1], t / 0.5)
        else:
            rgb = lerp(stops[1][1], stops[2][1], (t - 0.5) / 0.5)
        for y in range(th):
            px[x, y] = (*rgb, 255)
    canvas.paste(gradient, (xy[0], xy[1]), mask)


def write_pwa_icon_svg(size: int, filename: str) -> None:
    ratio = 0.56
    mark_w = size * ratio
    mark_h = mark_w * VB_H / VB_W
    x = (size - mark_w) / 2
    y = (size - mark_h) / 2
    radius = size * 0.22
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" role="img" aria-label="FRIENDR">\n'
        f'  <rect width="{size}" height="{size}" rx="{radius:.2f}" fill="{WHITE}"/>\n'
        f'  <rect x="0.5" y="0.5" width="{size - 1}" height="{size - 1}" rx="{radius:.2f}" fill="none" stroke="#E9E2EF"/>\n'
        f'  <svg x="{x:.2f}" y="{y:.2f}" width="{mark_w:.2f}" height="{mark_h:.2f}" viewBox="0 0 {VB_W:g} {VB_H:g}">\n'
        f"    {symbol_markup('color')}\n"
        f"  </svg>\n"
        f"</svg>\n"
    )
    (ICONS / filename).write_text(svg, encoding="utf-8")


def main() -> None:
    BRAND.mkdir(parents=True, exist_ok=True)
    ICONS.mkdir(parents=True, exist_ok=True)

    # --- Vector identity ---------------------------------------------------
    write_symbol("color", "friendr-symbol.svg")
    write_symbol("dark", "friendr-symbol-mono-dark.svg")
    write_symbol("light", "friendr-symbol-mono-light.svg")
    write_wordmark("gradient", True, "friendr-wordmark.svg")
    write_wordmark("dark", True, "friendr-wordmark-dark.svg")
    write_wordmark("light", False, "friendr-wordmark-light.svg")
    lockup_svg("color", True, "friendr-logo-light.svg")
    lockup_svg("dark", True, "friendr-logo-dark.svg")
    lockup_svg("light", True, "friendr-logo-white.svg")

    # --- Raster identity ---------------------------------------------------
    render_symbol(960, "color").save(BRAND / "friendr-symbol.png", optimize=True)
    app_icon(1024).save(BRAND / "friendr-app-icon-1024.png", optimize=True)
    app_icon(512, background=DARK, ratio=0.5).save(
        BRAND / "friendr-app-icon-1024-dark.png", optimize=True
    )
    og_image().convert("RGB").save(BRAND / "og-image.png", optimize=True)

    # --- Icons / PWA -------------------------------------------------------
    for size in (32, 48, 192, 512):
        app_icon(size).save(ICONS / f"friendr-{size}.png", optimize=True)
    app_icon(180).convert("RGB").save(ICONS / "apple-touch-icon.png", optimize=True)
    app_icon(48).save(ICONS / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    app_icon(180).save(ICONS / "friendr-maskable-180.png", optimize=True)
    app_icon(512, ratio=0.5).save(ICONS / "friendr-maskable-512.png", optimize=True)
    write_pwa_icon_svg(192, "friendr-192.svg")
    write_pwa_icon_svg(512, "friendr-512.svg")

    print("FRIENDR brand assets written to public/brand and public/icons")


if __name__ == "__main__":
    main()

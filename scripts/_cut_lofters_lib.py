#!/usr/bin/env python3
"""Seam cut, then color-reclaim borrowed limbs. Conservative foot-smoke cleanup."""

from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw

SRC = Path("/workspace/loftlife-crew-src/lineup.png")
OUT = Path("/tmp/loftlife-cutouts/v3")
DEBUG = OUT / "debug"

NAMES = [
    ["Dre", "Nia", "Kenji", "Sofia", "Rafael", "Myah", "Priya", "Amir", "Mei", "Kai"],
    ["Aisha", "Luca", "Jasmine", "Vikram", "Leilani", "DeShawn", "Elena", "Elias", "Yuki", "Mateo"],
    ["Fatima", "Arun", "Camila", "Jonah", "Sana", "Malik", "Tara", "Omar", "Quinn", "Dante"],
]
ROW_BANDS = [(40, 594), (628, 1180), (1211, 1766)]
TARGET_H = 600


def runs(mask):
    out, start, prev = [], None, False
    for i, v in enumerate(mask):
        if v and not prev:
            start = i
        if (not v) and prev:
            out.append((start, i - 1))
        prev = bool(v)
    if prev:
        out.append((start, len(mask) - 1))
    return out


def head_spans(alpha_row):
    h = alpha_row.shape[0]
    for frac, thr, minw in ((0.18, 80, 8), (0.18, 160, 8), (0.16, 80, 10), (0.20, 80, 8), (0.18, 40, 12)):
        head = alpha_row[: max(8, int(h * frac))]
        col = (head > thr).any(axis=0)
        spans = [(s, e) for s, e in runs(col) if (e - s + 1) >= minw]
        if len(spans) == 10:
            return spans
    raise SystemExit(f"expected 10 heads, got {len(spans)}")


def min_seam(cost):
    h, w = cost.shape
    dp = np.empty((h, w), dtype=np.float64)
    dp[0] = cost[0]
    back = np.zeros((h, w), dtype=np.int32)
    idx = np.arange(w)
    for y in range(1, h):
        prev = dp[y - 1]
        left = np.empty(w); left[0] = np.inf; left[1:] = prev[:-1]
        right = np.empty(w); right[-1] = np.inf; right[:-1] = prev[1:]
        stacked = np.vstack((left, prev, right))
        choice = np.argmin(stacked, axis=0)
        dp[y] = cost[y] + stacked[choice, idx]
        back[y] = np.clip(idx + (choice - 1), 0, w - 1)
    x = int(np.argmin(dp[-1]))
    seam = np.empty(h, dtype=np.int32)
    for y in range(h - 1, -1, -1):
        seam[y] = x
        if y:
            x = int(back[y, x])
    return seam


def seams_for_row(alpha, spans):
    h, w = alpha.shape
    centers = [0.5 * (s + e) for s, e in spans]
    seams = []
    for i in range(9):
        mid = 0.5 * (centers[i] + centers[i + 1])
        left = int(max(0, min(spans[i][1], mid) - 18))
        right = int(min(w - 1, max(spans[i + 1][0], mid) + 18))
        if right - left < 6:
            left, right = max(0, int(mid) - 8), min(w - 1, int(mid) + 8)
        win = alpha[:, left : right + 1].astype(np.float64)
        xs = np.arange(win.shape[1])
        cost = (win / 255.0) ** 1.4 * 80.0 + 0.35 * ((xs - (mid - left)) ** 2)
        cost = np.where(win < 12, cost * 0.05, cost)
        seams.append(min_seam(cost) + left)
    return seams


def labels_from_seams(h, w, seams, mask):
    labels = np.zeros((h, w), dtype=np.int32)
    for y in range(h):
        cuts = [int(seams[i][y]) for i in range(9)]
        for i in range(1, 9):
            if cuts[i] < cuts[i - 1]:
                cuts[i] = cuts[i - 1]
        lo = 0
        for i, cut in enumerate(cuts + [w]):
            labels[y, lo:cut] = i + 1
            lo = cut
    labels[~mask] = 0
    return labels


def prototypes(lab, mask, k=6):
    pts = lab[mask]
    if len(pts) == 0:
        return None
    if len(pts) > 4000:
        rng = np.random.default_rng(0)
        pts = pts[rng.choice(len(pts), 4000, replace=False)]
    pts = pts.astype(np.float32)
    kk = min(k, len(pts))
    criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 25, 1.0)
    _, _, centers = cv2.kmeans(pts, kk, None, criteria, 4, cv2.KMEANS_PP_CENTERS)
    return centers


def min_dist(pixels, centers):
    # pixels (N,3), centers (K,3) -> (N,)
    d = pixels[:, None, :] - centers[None, :, :]
    return np.sqrt((d * d).sum(axis=2)).min(axis=1)


def exclusive_mask(labels, spans, i, h, w):
    """Central corridor under the head plus the head itself — no neighbor limbs."""
    s, e = spans[i - 1]
    cx = 0.5 * (s + e)
    width = max(28, int(0.55 * (e - s + 1)))
    x0, x1 = int(max(0, cx - width / 2)), int(min(w, cx + width / 2))
    m = np.zeros((h, w), dtype=bool)
    m[:, x0:x1] = True
    head_h = int(h * 0.22)
    m[:head_h, max(0, s - 4) : min(w, e + 5)] = True
    return m & (labels == i)


def reclaim_by_color(labels, rgba, spans, rounds=60):
    lab = cv2.cvtColor(rgba[:, :, :3], cv2.COLOR_RGB2LAB).astype(np.float32)
    h, w = labels.shape
    protos = [None]
    excl = [None]
    for i in range(1, 11):
        ex = exclusive_mask(labels, spans, i, h, w)
        excl.append(ex)
        protos.append(prototypes(lab, ex if ex.any() else (labels == i)))

    kern = np.ones((3, 3), np.uint8)
    out = labels.copy()
    for _ in range(rounds):
        moved = 0
        for i, j in list(zip(range(1, 10), range(2, 11))) + list(zip(range(2, 11), range(1, 10))):
            # grow i into j
            if protos[i] is None or protos[j] is None:
                continue
            region = (out == i).astype(np.uint8)
            border = cv2.dilate(region, kern) & (out == j)
            if not border.any():
                continue
            ys, xs = np.where(border)
            pix = lab[ys, xs]
            di = min_dist(pix, protos[i])
            dj = min_dist(pix, protos[j])
            # Must look clearly more like i than j. Tight threshold avoids eating the neighbor's body.
            take = (di + 6.0 < dj) & (di < 28.0)
            if take.any():
                out[ys[take], xs[take]] = i
                moved += int(take.sum())
        if moved == 0:
            break
    return out


def remove_fringe_smoke(labels, rgba):
    """Only remove pale torn-paper fringe around the feet, never interior pixels."""
    out = labels.copy()
    hsv = cv2.cvtColor(rgba[:, :, :3], cv2.COLOR_RGB2HSV)
    s, v = hsv[:, :, 1], hsv[:, :, 2]
    hgt = labels.shape[0]
    pale = (v >= 190) & (s <= 35)
    for i in range(1, 11):
        mask = (out == i).astype(np.uint8)
        if mask.sum() == 0:
            continue
        dt = cv2.distanceTransform(mask, cv2.DIST_L2, 3)
        lower = np.zeros_like(mask, dtype=bool)
        lower[int(hgt * 0.58) :] = True
        # exterior pale fringe only
        cand = (mask == 1) & lower & pale & (dt < 5)
        if cand.sum() < 15:
            continue
        ncc, cc = cv2.connectedComponents(cand.astype(np.uint8))
        for k in range(1, ncc):
            frag = cc == k
            ys, xs = np.where(frag)
            height = ys.max() - ys.min() + 1
            area = int(frag.sum())
            bottomness = ys.mean() / hgt
            if bottomness > 0.88 and height < 0.14 * hgt and area < 4000:
                continue  # white sneaker edge
            out[frag] = 0
    return out


def tight_crop(rgba, pad=6):
    ys, xs = np.where(rgba[:, :, 3] > 8)
    if len(xs) == 0:
        return rgba
    y0, y1 = max(0, ys.min() - pad), min(rgba.shape[0], ys.max() + 1 + pad)
    x0, x1 = max(0, xs.min() - pad), min(rgba.shape[1], xs.max() + 1 + pad)
    return rgba[y0:y1, x0:x1]


def scale_to_height(rgba, height):
    im = Image.fromarray(rgba, "RGBA")
    w, h = im.size
    return im.resize((max(1, round(w * height / h)), height), Image.Resampling.LANCZOS)


def checker_bg(size, s=16):
    w, h = size
    arr = np.empty((h, w, 4), np.uint8)
    arr[:, :] = (200, 200, 200, 255)
    yy, xx = np.indices((h, w))
    arr[(((yy // s) + (xx // s)) % 2) == 0] = (240, 240, 240, 255)
    return Image.fromarray(arr, "RGBA")


def contact_sheet(results, path, bg, cols=10, cell_h=360):
    pad, label_h = 14, 30
    thumbs = []
    for name, im in results:
        nw = max(1, round(im.width * (cell_h / im.height)))
        thumbs.append((name, im.resize((nw, cell_h), Image.Resampling.LANCZOS)))
    rows = [thumbs[i : i + cols] for i in range(0, len(thumbs), cols)]
    width = max(sum(t.width for _, t in row) + pad * (len(row) + 1) for row in rows)
    height = len(rows) * (cell_h + label_h + pad) + pad
    sheet = Image.new("RGBA", (width, height), bg)
    draw = ImageDraw.Draw(sheet)
    color = (240, 240, 245) if bg[0] < 128 else (20, 20, 25)
    y = pad
    for row in rows:
        x = pad
        for name, t in row:
            sheet.alpha_composite(t, (x, y))
            draw.text((x + 4, y + cell_h + 4), name, fill=color)
            x += t.width + pad
        y += cell_h + label_h + pad
    sheet.convert("RGB").save(path, quality=95)
    print("wrote", path)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    DEBUG.mkdir(parents=True, exist_ok=True)
    src = np.array(Image.open(SRC))
    results = []
    for row_i, ((y0, y1), names) in enumerate(zip(ROW_BANDS, NAMES)):
        band = src[y0 : y1 + 1]
        alpha = band[:, :, 3]
        mask = alpha > 12
        spans = head_spans(alpha)
        seams = seams_for_row(alpha, spans)
        labels = labels_from_seams(*alpha.shape, seams, mask)
        labels = reclaim_by_color(labels, band, spans)
        labels = remove_fringe_smoke(labels, band)
        for i, name in enumerate(names, start=1):
            m = labels == i
            rgba = band.copy()
            rgba[~m, 3] = 0
            rgba[rgba[:, :, 3] == 0] = 0
            crop = tight_crop(rgba, pad=6)
            img = scale_to_height(crop, TARGET_H)
            img.save(OUT / f"{name.lower()}.webp", "WEBP", quality=92, method=6)
            results.append((name, img))
            bg = checker_bg((img.width + 40, img.height + 40))
            bg.alpha_composite(img, (20, 20))
            bg.save(DEBUG / f"{name.lower()}.png")
            print(f"  {name}: {img.size} crop={crop.shape[1]}x{crop.shape[0]} px={int(m.sum())}")
        print(f"row {row_i+1} done")
    contact_sheet(results, OUT / "sheet-gray.jpg", (40, 44, 55, 255))
    contact_sheet(results, OUT / "sheet-white.jpg", (255, 255, 255, 255))
    contact_sheet(results, OUT / "sheet-night.jpg", (11, 16, 32, 255), cell_h=320)



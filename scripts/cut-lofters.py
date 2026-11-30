#!/usr/bin/env python3
"""Cut Markk's 30-Lofter lineup into transparent WebP stills (~600px tall).

Reads the transparent lineup at /workspace/loftlife-crew-src/lineup.png
(or --src) and writes public/brand/lofters/{name}.webp.

Characters slightly overlap, so this traces min-cost vertical seams between
head spans, then applies a few surgical limb grafts (Dre/Nia, Amir/Mei,
Rafael jacket slivers) and a cautious row-3 smoke cleanup.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _cut_lofters_lib as H  # noqa: E402


def surgical(labels, rgba, spans, names, row_i):
    h, w = labels.shape
    out = labels.copy()
    name_i = {n: i + 1 for i, n in enumerate(names)}
    hsv = cv2.cvtColor(rgba[:, :, :3], cv2.COLOR_RGB2HSV)
    hh, ss, vv = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]
    metal = (ss <= 50) & (vv >= 110) & (vv <= 220)

    def move(src, dst, region, tag=""):
        if src not in name_i or dst not in name_i:
            return 0
        a, b = name_i[src], name_i[dst]
        m = (out == a) & region
        n = int(m.sum())
        out[m] = b
        if n:
            print(f"  {src}->{dst} {tag} moved={n}")
        return n

    if "Nia" in name_i:
        reg = np.zeros((h, w), dtype=bool)
        reg[int(h * 0.14) : int(h * 0.70), :215] = True
        move("Nia", "Dre", reg, "vertical")

    if "Mei" in name_i:
        i = name_i["Mei"]
        reg = np.zeros((h, w), dtype=bool)
        reg[int(h * 0.14) : int(h * 0.66), :1078] = True
        skin = (hh >= 8) & (hh <= 40) & (ss >= 70) & (ss <= 175) & (vv >= 55) & (vv <= 205)
        denim = (hh >= 80) & (hh <= 135) & (ss >= 25)
        black_cloth = (vv <= 55) & (ss <= 45)
        allow = reg & (out == i) & ~denim & ~black_cloth
        seeds = ((skin | metal) & allow).astype(np.uint8)
        k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
        filled = seeds.copy()
        allow_u = allow.astype(np.uint8)
        for _ in range(8):
            nxt = cv2.dilate(filled, k, iterations=1)
            nxt = np.where(allow_u == 1, nxt, 0).astype(np.uint8)
            if np.array_equal(nxt, filled):
                break
            filled = nxt
        filled = cv2.morphologyEx(filled, cv2.MORPH_CLOSE, k, iterations=2)
        filled = np.where(allow_u == 1, filled, 0).astype(np.uint8)
        move("Mei", "Amir", filled.astype(bool), "solid-arm")

    jacket = ((vv >= 180) & (ss <= 70)) | ((hh >= 115) & (hh <= 170) & (ss >= 20) & (vv >= 130))
    if "Sofia" in name_i:
        e = spans[name_i["Sofia"] - 1][1]
        reg = np.zeros((h, w), dtype=bool)
        reg[int(h * 0.12) : int(h * 0.75), e - 8 :] = True
        move("Sofia", "Rafael", reg & jacket, "jacket")
    if "Myah" in name_i:
        s0 = spans[name_i["Myah"] - 1][0]
        reg = np.zeros((h, w), dtype=bool)
        reg[int(h * 0.12) : int(h * 0.75), : s0 + 8] = True
        move("Myah", "Rafael", reg & jacket, "jacket")

    if "Kenji" in name_i:
        i = name_i["Kenji"]
        s0 = spans[i - 1][0]
        pink = ((hh >= 150) | (hh <= 15)) & (ss > 40) & (vv > 140)
        reg = np.zeros((h, w), dtype=bool)
        reg[int(h * 0.84) :, : s0 + 10] = True
        n = int(((out == i) & reg & pink).sum())
        out[(out == i) & reg & pink] = 0
        if n:
            print(f"  Kenji pink drop={n}")

    if row_i == 2:
        if "Malik" in name_i:
            s0 = spans[name_i["Malik"] - 1][0]
            blue = (hh >= 85) & (hh <= 130) & (ss >= 25) & (vv >= 100)
            reg = np.zeros((h, w), dtype=bool)
            reg[int(h * 0.18) : int(h * 0.70), : s0 + 2] = True
            move("Malik", "Sana", reg & blue, "hoodie")
        if "Omar" in name_i:
            s0 = spans[name_i["Omar"] - 1][0]
            tan = (hh >= 6) & (hh <= 28) & (ss >= 45) & (vv >= 70) & (vv <= 200)
            reg = np.zeros((h, w), dtype=bool)
            reg[int(h * 0.75) :, : s0 - 2] = True
            move("Omar", "Tara", reg & tan, "boot")
        alpha = rgba[:, :, 3] > 12
        bg = ~alpha
        pale = (vv >= 205) & (ss <= 28) & alpha
        lower = np.zeros((h, w), dtype=bool)
        lower[int(h * 0.52) :] = True
        kernel = np.ones((3, 3), np.uint8)
        bg_d = cv2.dilate(bg.astype(np.uint8), kernel, iterations=1).astype(bool)
        seeds = (pale & lower & bg_d).astype(np.uint8)
        grow = seeds.copy()
        pale_u = pale.astype(np.uint8)
        for _ in range(40):
            nxt = cv2.dilate(grow, kernel, iterations=1)
            nxt = np.where(pale_u == 1, nxt, 0).astype(np.uint8)
            if np.array_equal(nxt, grow):
                break
            grow = nxt
        smoke = grow.astype(bool) & lower
        bot = np.zeros((h, w), dtype=bool)
        bot[int(h * 0.82) :] = True
        dens = cv2.boxFilter(alpha.astype(np.uint8), -1, (11, 11), normalize=True)
        shoes = bot & (dens >= 0.70) & ((vv >= 200) | (vv <= 60))
        shoes = cv2.dilate(shoes.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)), 2).astype(bool)
        smoke = smoke & ~shoes
        n = int(smoke.sum())
        out[smoke] = 0
        print(f"  row3 smoke drop={n}")

    for i in range(1, 11):
        m = (out == i).astype(np.uint8)
        if m.sum() == 0:
            continue
        ncc, cc = cv2.connectedComponents(m)
        if ncc <= 2:
            continue
        counts = np.bincount(cc.ravel())
        counts[0] = 0
        keep = int(np.argmax(counts))
        for k in range(1, ncc):
            if k != keep and counts[k] < 400:
                out[cc == k] = 0
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--src", type=Path, default=Path("/workspace/loftlife-crew-src/lineup.png"))
    parser.add_argument(
        "--out",
        type=Path,
        default=Path(__file__).resolve().parents[1] / "public" / "brand" / "lofters",
    )
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    src = np.array(Image.open(args.src))
    for row_i, ((y0, y1), names) in enumerate(zip(H.ROW_BANDS, H.NAMES)):
        band = src[y0 : y1 + 1]
        alpha = band[:, :, 3]
        mask = alpha > 12
        spans = H.head_spans(alpha)
        seams = H.seams_for_row(alpha, spans)
        labels = H.labels_from_seams(*alpha.shape, seams, mask)
        labels = surgical(labels, band, spans, names, row_i)
        for i, name in enumerate(names, start=1):
            m = labels == i
            rgba = band.copy()
            rgba[~m, 3] = 0
            rgba[rgba[:, :, 3] == 0] = 0
            crop = H.tight_crop(rgba, pad=6)
            img = H.scale_to_height(crop, 600)
            dest = args.out / f"{name.lower()}.webp"
            img.save(dest, "WEBP", quality=92, method=6)
            print(f"  wrote {dest.name} {img.size}")
        print(f"row {row_i + 1} done")


if __name__ == "__main__":
    main()

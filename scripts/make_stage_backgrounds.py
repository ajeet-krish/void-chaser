"""Cover-crop and resize stage backgrounds into public/images/."""

import os

from PIL import Image

Image.MAX_IMAGE_PIXELS = None

TARGET_W = 4096
TARGET_H = 2048
TARGET_ASPECT = TARGET_W / TARGET_H
QUALITY = 88

JOBS = [
    ("assets/images/heic1215a.jpg", "public/images/stage-violet.jpg"),
    ("assets/images/potw2503a.jpg", "public/images/stage-emerald.jpg"),
    ("assets/images/sci26006a.jpg", "public/images/stage-ember.jpg"),
    ("assets/images/heic1012a.jpg", "public/images/stage-amber.jpg"),
    ("assets/images/heic1608a.jpg", "public/images/stage-ice.jpg"),
    ("assets/images/heic2414a.jpg", "public/images/stage-rose.jpg"),
    ("assets/images/heic1520a.jpg", "public/images/stage-silver.jpg"),
    ("assets/images/potw2221a.jpg", "public/images/stage-event.jpg"),
]


def cover_crop(img: Image.Image) -> Image.Image:
    w, h = img.size
    aspect = w / h
    if aspect > TARGET_ASPECT:
        new_w = round(h * TARGET_ASPECT)
        left = (w - new_w) // 2
        box = (left, 0, left + new_w, h)
    else:
        new_h = round(w / TARGET_ASPECT)
        top = (h - new_h) // 2
        box = (0, top, w, top + new_h)
    return img.crop(box)


def main() -> None:
    os.makedirs("public/images", exist_ok=True)
    rows = []
    for src, dst in JOBS:
        with Image.open(src) as im:
            src_dims = im.size
            rgb = im.convert("RGB")
        cropped = cover_crop(rgb)
        out = cropped.resize((TARGET_W, TARGET_H), Image.LANCZOS)
        out.save(dst, "JPEG", quality=QUALITY, progressive=True, optimize=True)
        out_size = out.size
        file_size = os.path.getsize(dst)
        rows.append((dst, src_dims, out_size, file_size))
    for dst, src_dims, out_size, file_size in rows:
        print(
            f"{dst}\tsrc={src_dims[0]}x{src_dims[1]}\tout={out_size[0]}x{out_size[1]}"
            f"\tsize={file_size / 1024 / 1024:.2f} MB"
        )
    total = sum(r[3] for r in rows)
    print(f"TOTAL={total / 1024 / 1024:.2f} MB")


if __name__ == "__main__":
    main()

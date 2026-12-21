"""AI 대각선 걷기 시트(가로4 x 세로2, 마젠타 배경) -> 기존 캐릭터 시트 아래에 2줄 붙이기 (12/18).
사용: python clean_diag.py diag.png "docs/그림/캐릭터 시트/NN.png"  (그다음 무손실 WebP로 바꿔 public/assets/chars/NN.webp)
줄: 0 왼쪽-아래 걷기(dl), 1 왼쪽-위 걷기(ul). 오른쪽은 게임에서 뒤집어 씀.
크기: 기존 시트의 '앞 걷기 2번째 칸' 키와 같게 맞춤. 이미 7줄이면 6·7줄을 바꿔 끼움.
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

src, sheet_p = sys.argv[1:3]
CW, CH = 64, 102

im = np.array(Image.open(src).convert("RGB")).astype(int)
r, g, b = im[..., 0], im[..., 1], im[..., 2]
fg = ~((r - g > 90) & (b - g > 90) & (np.abs(r - b) < 90))
fg = ndimage.binary_opening(fg, iterations=1)

def bands(proj, n):
    on = proj > 0
    segs, s = [], None
    for i, v in enumerate(on):
        if v and s is None: s = i
        if not v and s is not None: segs.append((s, i)); s = None
    if s is not None: segs.append((s, len(on)))
    segs.sort(key=lambda t: t[1] - t[0], reverse=True)
    return sorted(segs[:n])

boxes = []
for (y0, y1) in bands(fg.sum(1), 2):
    row = []
    for (x0, x1) in bands(fg[y0:y1].sum(0), 4):
        ys, xs = np.where(fg[y0:y1, x0:x1])
        row.append((y0 + ys.min(), y0 + ys.max() + 1, x0 + xs.min(), x0 + xs.max() + 1))
    assert len(row) == 4, f"칸이 4개가 아님: {len(row)}"
    boxes.append(row)
assert len(boxes) == 2, "줄이 2개가 아님"

sheet = Image.open(sheet_p).convert("RGBA")
a = np.array(sheet)[..., 3] > 0
ref = a[0:CH, CW:2 * CW]            # 앞 걷기 2번째 칸
ys = np.where(ref.any(1))[0]
ref_h = ys.max() - ys.min() + 1
b0 = boxes[0][1]
scale = ref_h / (b0[1] - b0[0])

def cut(box):
    y0, y1, x0, x1 = box
    crop = im[y0:y1, x0:x1].astype(np.uint8)
    m = fg[y0:y1, x0:x1]
    rgba = Image.fromarray(np.dstack([crop, m * 255]).astype(np.uint8), "RGBA")
    w = max(1, round((x1 - x0) * scale)); h = max(1, round((y1 - y0) * scale))
    s = np.array(rgba.resize((w, h), Image.BOX))
    al = s[..., 3] > 110
    q = Image.fromarray(s[..., :3]).quantize(colors=40, method=Image.Quantize.MAXCOVERAGE, dither=Image.Dither.NONE).convert("RGB")
    p = Image.fromarray(np.dstack([np.array(q), al * 255]).astype(np.uint8), "RGBA")
    cell = Image.new("RGBA", (CW, CH))
    cell.alpha_composite(p.crop(((w - CW) // 2, 0, (w - CW) // 2 + CW, h)) if w > CW else p,
                         (max(0, (CW - w) // 2), CH - h))
    return cell

base = sheet.crop((0, 0, CW * 4, CH * 5))
out = Image.new("RGBA", (CW * 4, CH * 7))
out.alpha_composite(base, (0, 0))
for j, row in enumerate(boxes):
    for i, bx in enumerate(row):
        out.alpha_composite(cut(bx), (i * CW, (5 + j) * CH))
out.save(sheet_p)
print(sheet_p, "키", ref_h, "배율", round(scale, 3), "->", out.size)

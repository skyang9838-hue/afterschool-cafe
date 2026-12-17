"""AI 캐릭터 시트(가로4 x 세로5, 마젠타 배경) -> 게임 프레임 + 걷는 미리보기 gif.
사용: python clean_char.py char.png props_dir outdir [키px=44]
줄: 0 앞 걷기, 1 왼쪽 걷기, 2 (무시, 1을 뒤집어 오른쪽), 3 뒤 걷기, 4 앉아 노트북(앞·왼·오·뒤)
"""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage

src, props, out = sys.argv[1:4]
H_PX = int(sys.argv[4]) if len(sys.argv) > 4 else 88
os.makedirs(out, exist_ok=True)
im = np.array(Image.open(src).convert("RGB")).astype(int)
r, g, b = im[..., 0], im[..., 1], im[..., 2]
fg = ~((r - g > 90) & (b - g > 90) & (np.abs(r - b) < 90))
fg = ndimage.binary_opening(fg, iterations=1)

# 줄·칸 경계: 전경 투영의 빈 구간으로 자르기
def bands(proj, n):
    on = proj > 0
    segs, s = [], None
    for i, v in enumerate(on):
        if v and s is None: s = i
        if not v and s is not None: segs.append((s, i)); s = None
    if s is not None: segs.append((s, len(on)))
    segs.sort(key=lambda t: t[1] - t[0], reverse=True)
    return sorted(segs[:n])

rows = bands(fg.sum(1), 5)
cells = []
for (y0, y1) in rows:
    cols = bands(fg[y0:y1].sum(0), 4)
    cells.append([(y0, y1, x0, x1) for x0, x1 in cols])

# 모든 칸 같은 배율: 앞 걷기 2번째 칸 키를 H_PX로
ref_h = None
frames = []
for row in cells:
    fr = []
    for (y0, y1, x0, x1) in row:
        m = fg[y0:y1, x0:x1]
        ys, xs = np.where(m)
        y0b, y1b, x0b, x1b = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        fr.append((y0 + y0b, y0 + y1b, x0 + x0b, x0 + x1b))
    frames.append(fr)
ref_h = frames[0][1][1] - frames[0][1][0]
scale = H_PX / ref_h
CW = 64; CH = int(np.ceil(H_PX * 1.15))  # 프레임 칸(발이 바닥에 맞게 아래 정렬)

def cut(box):
    y0, y1, x0, x1 = box
    crop = im[y0:y1, x0:x1].astype(np.uint8)
    m = fg[y0:y1, x0:x1]
    rgba = Image.fromarray(np.dstack([crop, m * 255]).astype(np.uint8), "RGBA")
    w = max(1, round((x1 - x0) * scale)); h = max(1, round((y1 - y0) * scale))
    s = np.array(rgba.resize((w, h), Image.BOX))
    a = s[..., 3] > 110
    q = Image.fromarray(s[..., :3]).quantize(colors=40, method=Image.Quantize.MAXCOVERAGE, dither=Image.Dither.NONE).convert("RGB")
    p = Image.fromarray(np.dstack([np.array(q), a * 255]).astype(np.uint8), "RGBA")
    cell = Image.new("RGBA", (max(CW, w), CH))
    cell.alpha_composite(p, ((cell.width - w) // 2, CH - h))
    return cell

names = ["down", "left", "right_raw", "up", "sit"]
F = {}
for name, row in zip(names, frames):
    F[name] = [cut(b) for b in row]
F["right"] = [f.transpose(Image.FLIP_LEFT_RIGHT) for f in F["left"]]

# 시트 저장 (줄: down, left, right, up, sit)
# 프레임 폭 고정 (게임에서 spritesheet로 읽음). 넓은 프레임은 가운데로 잘림
fw = CW
F = {k: [f.crop(((f.width - CW) // 2, 0, (f.width - CW) // 2 + CW, CH)) if f.width > CW else f for f in v] for k, v in F.items()}
sheet = Image.new("RGBA", (fw * 4, CH * 5))
for j, k in enumerate(["down", "left", "right", "up", "sit"]):
    for i, f in enumerate(F[k]):
        sheet.alpha_composite(f, (i * fw + (fw - f.width) // 2, j * CH))
sheet.save(f"{out}/char_sheet.png")
print("프레임", fw, "x", CH, "시트", sheet.size)

# 걷는 미리보기: 소품 미리보기 장면 위를 한 바퀴
scene = Image.open(f"{props}/_미리보기.png").convert("RGBA")
scene = scene.resize((scene.width * 2 // 3, scene.height * 2 // 3), Image.NEAREST)
path = []
def walk(d, x0, y0, x1, y1, n):
    for t in range(n):
        path.append((d, x0 + (x1 - x0) * t / n, y0 + (y1 - y0) * t / n))
walk("right", 180, 240, 460, 240, 36)
walk("up", 460, 240, 460, 80, 22)
walk("left", 460, 80, 180, 80, 36)
walk("down", 180, 80, 180, 240, 22)
gif = []
for i, (d, x, y) in enumerate(path):
    fr = scene.copy()
    f = F[d][(i // 3) % 4]
    fr.alpha_composite(f, (int(x) - f.width // 2, int(y) - CH))
    # 앉은 사람 (2인 테이블 옆)
    s = F["sit"][2]
    fr.alpha_composite(s, (72 - s.width // 2, 256 - CH))
    gif.append(fr.resize((fr.width * 3 // 2, fr.height * 3 // 2), Image.NEAREST).convert("RGB"))
gif[0].save(f"{out}/_걷기 미리보기.gif", save_all=True, append_images=gif[1:], duration=70, loop=0)

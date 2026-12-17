"""AI 소품 시트 -> 게임용 픽셀 조각.
사용: python clean_props.py sheet.png ref.png outdir
1) 마젠타 배경 지우기  2) 덩어리별로 자르기  3) 정한 게임 폭으로 줄이기(블록 평균)
4) 시안 색(32색)으로 줄이기  5) 미리보기(시안 바닥 위에 3배 확대) 저장
"""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage

sheet_p, ref_p, out = sys.argv[1:4]
# 4번째 인자: "이름:폭,이름:폭,..." (덩어리 순서 = 위->아래, 왼->오). 없으면 소품1 기본값
os.makedirs(out, exist_ok=True)

# 덩어리 순서(위->아래, 왼->오) 이름과 게임 폭(px, 타일 32)
SPEC = [("table4", 96), ("table2", 48), ("table_round", 48),
        ("laptop_front", 20), ("laptop_back", 20), ("lamp", 16), ("sofa", 80),
        ("chair", 24), ("plant", 28), ("bookshelf", 64), ("mug", 8)]
if len(sys.argv) > 4:
    SPEC = [(a, int(b)) for a, b in (t.split(":") for t in sys.argv[4].split(","))]
# 해상도 배율 (12/17 사용자 "화질 고퀄로" → 2배: 타일 64)
K = int(os.environ.get("ART_SCALE", "2"))
COLORS = int(os.environ.get("ART_COLORS", "48"))
SPEC = [(a, b * K) for a, b in SPEC]

im = np.array(Image.open(sheet_p).convert("RGB")).astype(int)
r, g, b = im[..., 0], im[..., 1], im[..., 2]
# 마젠타와 섞인 가장자리까지: r,b 높고 g 낮은 정도
mag = (r - g > 90) & (b - g > 90) & (np.abs(r - b) < 90)
fg = ~mag
fg = ndimage.binary_opening(fg, iterations=1)
lab, n = ndimage.label(ndimage.binary_dilation(fg, iterations=6))
objs = ndimage.find_objects(lab)
items = []
for i, sl in enumerate(objs):
    h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
    if h * w < 2000:
        continue
    items.append((sl, i + 1))
# 줄 단위 정렬: 세로 중심을 줄로 묶고 줄 안에서 가로
items.sort(key=lambda t: ((t[0][0].start + t[0][0].stop) // 2) // 300 * 10000 + t[0][1].start)
print("덩어리", len(items))

# 시안 팔레트 32색
ref = Image.open(ref_p).convert("RGB")
# 시안 + 소품 시트(배경 뺀 것)를 붙여 48색 — 파랑 화면·초록 잎이 살게
fgpix = im[fg].reshape(-1, 1, 3).astype(np.uint8)
side = int(np.sqrt(len(fgpix))) or 1
fgimg = Image.fromarray(fgpix[: side * side].reshape(side, side, 3))
mix = Image.new("RGB", (ref.width + side, max(ref.height, side)))
mix.paste(ref, (0, 0)); mix.paste(fgimg, (ref.width, 0))
pal_img = mix.quantize(colors=48, method=Image.Quantize.MEDIANCUT)

pieces = {}
for (sl, lid), (name, gw) in zip(items, SPEC):
    crop = im[sl].copy()
    m = (lab[sl] == lid) & fg[sl]
    hh, ww = m.shape
    gh = max(1, round(hh * gw / ww))
    # 블록 평균(알파 가중)
    rgba = np.dstack([crop, m * 255]).astype(np.uint8)
    pil = Image.fromarray(rgba, "RGBA")
    small = pil.resize((gw, gh), Image.BOX)
    a = np.array(small)
    alpha = a[..., 3] > 110
    rgb = Image.fromarray(a[..., :3])
    q = rgb.quantize(colors=COLORS, method=Image.Quantize.MAXCOVERAGE, dither=Image.Dither.NONE).convert("RGB")
    qa = np.dstack([np.array(q), alpha * 255]).astype(np.uint8)
    p = Image.fromarray(qa, "RGBA")
    p.save(f"{out}/{name}.png")
    pieces[name] = p
    print(name, p.size)

if len(sys.argv) > 4:
    sys.exit(0)
# 미리보기: 시안에서 바닥 조각을 깔고 소품 배치, 3배 확대
W, H = 320 * K, 180 * K
floor_src = ref.crop((700, 860 - 60, 700 + 60, 860)).resize((60, 60))  # 쓰지 않음(색만)
bg = Image.new("RGBA", (W, H), (74, 40, 24, 255))
# 나무 바닥 줄무늬
fa = np.array(bg)
for y in range(H):
    if y % (8 * K) < K:
        fa[y, :, :3] = (58, 30, 18)
for x in range(0, W, 48 * K):
    for y in range(H):
        if (y // (8 * K)) % 2 == 0:
            fa[y, x:x + K, :3] = (58, 30, 18)
bg = Image.fromarray(fa)

def put(name, x, y):
    p = pieces[name]
    bg.alpha_composite(p, (x * K, y * K))

put("bookshelf", 8, 6); put("plant", 76, 14); put("sofa", 200, 8)
put("table4", 110, 70)
put("laptop_back", 122, 64); put("laptop_back", 168, 64)
put("laptop_front", 122, 84); put("laptop_front", 168, 84)
put("lamp", 147, 56); put("mug", 192, 86)
put("chair", 20, 80); put("table2", 44, 92); put("laptop_front", 58, 90)
put("table_round", 250, 100); put("mug", 266, 104); put("lamp", 280, 92)
put("chair", 230, 130); put("plant", 290, 140)
bg.resize((W * 3 // K, H * 3 // K), Image.NEAREST).save(f"{out}/_미리보기.png")

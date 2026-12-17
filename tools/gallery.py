"""다듬은 캐릭터들을 한 화면에 모아 보는 HTML.
사용: python gallery.py <clean 폴더(캐릭터별 하위 폴더)> <출력 폴더>
각 캐릭터: 4방향 걷기 gif(확대) + 앉기 4칸. 출력 폴더에 gif·png 복사 후 index.html.
"""
import sys, os, shutil
from PIL import Image

src, out = sys.argv[1:3]
os.makedirs(out, exist_ok=True)
cards = []
for name in sorted(os.listdir(src)):
    d = os.path.join(src, name)
    sp = os.path.join(d, "char_sheet.png")
    if not os.path.isfile(sp):
        continue
    sheet = Image.open(sp).convert("RGBA")
    fw, fh = sheet.width // 4, sheet.height // 5
    Z = 3
    # 걷기 gif: 아래·왼·오·위 네 방향을 나란히, 4프레임
    frames = []
    for t in range(4):
        fr = Image.new("RGBA", (fw * 4, fh), (58, 34, 22, 255))
        for r in range(4):
            fr.alpha_composite(sheet.crop((t * fw, r * fh, t * fw + fw, r * fh + fh)), (r * fw, 0))
        frames.append(fr.resize((fr.width * Z, fr.height * Z), Image.NEAREST).convert("RGB"))
    frames[0].save(f"{out}/{name}_walk.gif", save_all=True, append_images=frames[1:], duration=140, loop=0)
    sit = Image.new("RGBA", (fw * 4, fh), (58, 34, 22, 255))
    sit.alpha_composite(sheet.crop((0, 4 * fh, 4 * fw, 5 * fh)), (0, 0))
    sit.resize((sit.width * 2, sit.height * 2), Image.NEAREST).save(f"{out}/{name}_sit.png")
    shutil.copy(sp, f"{out}/{name}_sheet.png")
    label = name.split("_", 2)[-1].replace("_", " ")
    cards.append(f'<div class="c"><div class="n">{name[:2]} · {label}</div><img src="{name}_walk.gif"><img class="s" src="{name}_sit.png"></div>')

html = f"""<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>캐릭터 모아 보기</title>
<style>body{{background:#1a120c;color:#f3e2cc;font-family:Pretendard,"맑은 고딕",sans-serif;margin:0;padding:24px}}
h1{{font-size:22px;margin:0 0 4px}}p{{color:#c9a882;margin:0 0 18px}}
.g{{display:grid;grid-template-columns:repeat(auto-fill,minmax(780px,1fr));gap:18px}}
.c{{background:#2a1c12;border-radius:10px;padding:12px}}.n{{font-weight:700;margin-bottom:6px}}
img{{image-rendering:pixelated;display:block;max-width:100%}}img.s{{margin-top:6px}}</style></head><body>
<h1>캐릭터 {len(cards)}명</h1><p>위: 앞·왼쪽·오른쪽·뒤 걷기 (게임 크기 3배) · 아래: 앉아서 노트북 (2배). 번호로 말해 주시면 빼거나 다시 뽑아요.</p>
<div class="g">{''.join(cards)}</div></body></html>"""
open(f"{out}/index.html", "w", encoding="utf-8").write(html)
print(len(cards), "명")

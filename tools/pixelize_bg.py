# 背景像素化：把原始背景圖轉成乾淨的像素圖（去掉柔光、三張共用同一套色票，預設 8 px 一格、32 色、加深色描邊）
# 用法：python3 tools/pixelize_bg.py <輸出資料夾> <名稱> <原圖> <銳化%> [<名稱> <原圖> <銳化%> ...]
# 例：python3 tools/pixelize_bg.py public/assets/bg bg_siwei 原圖/bg_siwei.png 0 bg_library 原圖/bg_library.png 0 bg_admin 原圖/bg_admin.png 0
# 原圖請用高解析度版本（1280×3840）；三張要一起轉，色票才會一致。銳化填 0 即可。
import sys
from PIL import Image, ImageFilter, ImageEnhance
import os
# 一格幾 px、色票幾色：可用環境變數調整，例：CELL=8 COLORS=24 python3 tools/pixelize_bg.py ...
CELL = int(os.environ.get("CELL", 8))
COLORS = int(os.environ.get("COLORS", 32))
OUT_W = 1280
def prep(src, sharpen):
    im = Image.open(src).convert('RGB')
    w, h = im.size
    gw, gh = OUT_W // CELL, round(h * OUT_W / w) // CELL
    if sharpen: im = im.filter(ImageFilter.UnsharpMask(radius=2, percent=sharpen, threshold=3))
    im = ImageEnhance.Contrast(im).enhance(1.06)
    return im.resize((gw, gh), Image.BOX)
OUTLINE = os.environ.get("OUTLINE", "1") == "1"

# 描邊：亮度落差大的邊界，較亮那一側不動、較暗那一側再壓暗一點，像手繪像素圖的深色輪廓
def outline(q, pal):
    w, h = q.size
    px = q.load()
    lum = lambda c: 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]
    out = q.copy()
    o = out.load()
    for y in range(h):
        for x in range(w):
            c = px[x, y]
            l = lum(c)
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and lum(px[nx, ny]) - l > 70:
                    o[x, y] = tuple(int(v * 0.62) for v in c)
                    break
    return out.quantize(palette=pal, dither=Image.Dither.NONE).convert('RGB')

def main(out_dir, *pairs):
    smalls = [(name, prep(src, int(sh))) for name, src, sh in zip(pairs[0::3], pairs[1::3], pairs[2::3])]
    W = max(s.width for _, s in smalls); H = sum(s.height for _, s in smalls)
    sheet = Image.new('RGB', (W, H)); y = 0
    for _, s in smalls: sheet.paste(s, (0, y)); y += s.height
    # 保留色：政大旗幟的藍色，避免被併進綠色系
    keep = [(36, 76, 140), (70, 112, 186)]
    ext = Image.new('RGB', (W, H + 60 * len(keep)))
    ext.paste(sheet, (0, 0))
    for i, c in enumerate(keep): ext.paste(Image.new('RGB', (W, 60), c), (0, H + 60 * i))
    sheet = ext
    pal = sheet.quantize(colors=COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    for name, s in smalls:
        q = s.quantize(palette=pal, dither=Image.Dither.NONE).convert('RGB').filter(ImageFilter.ModeFilter(3))
        q = q.quantize(palette=pal, dither=Image.Dither.NONE).convert('RGB')
        if OUTLINE: q = outline(q, pal)
        q.resize((q.width * CELL, q.height * CELL), Image.NEAREST).save(f'{out_dir}/{name}.png', optimize=True)
main(*sys.argv[1:])

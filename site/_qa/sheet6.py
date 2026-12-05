# 캡처 폴더의 p*.jpg 를 6장씩 2열 시트로 묶는다: python3 sheet6.py <폴더>
import glob, sys
from PIL import Image
d = sys.argv[1]; fs = sorted(glob.glob(d + '/p*.jpg')); W = 720
ims = [Image.open(f) for f in fs]; h = int(ims[0].height * W / ims[0].width)
for k in range(0, len(ims), 6):
    c = Image.new('RGB', (W * 2 + 6, h * 3 + 12), '#f0f')
    for i, im in enumerate(ims[k:k + 6]): c.paste(im.resize((W, h)), ((i % 2) * (W + 6), (i // 2) * (h + 6)))
    c.save(f'{d}/sheet{k // 6}.jpg', quality=82)
print(len(ims))

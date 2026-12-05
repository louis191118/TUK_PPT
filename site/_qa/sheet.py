import sys,glob,os
from PIL import Image
d=sys.argv[1]; fs=sorted(glob.glob(d+'/*.jpg')); W=900
for k in range(0,len(fs),4):
  ims=[Image.open(f) for f in fs[k:k+4]]
  h=int(ims[0].height*W/ims[0].width)
  c=Image.new('RGB',(W*2+8,h*2+8),'#f0f')
  for i,im in enumerate(ims): c.paste(im.resize((W,h)),((i%2)*(W+8),(i//2)*(h+8)))
  c.save(f'{d}/../sheet-{k//4}.jpg',quality=80)
print(len(fs))

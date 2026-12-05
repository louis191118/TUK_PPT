import sys,os,glob
from PIL import Image
src,dst=sys.argv[1],sys.argv[2]; os.makedirs(dst,exist_ok=True); tot=0
for p in sorted(glob.glob(src+'/f*.png')):
    im=Image.open(p).convert('RGBA')
    o=os.path.join(dst,os.path.basename(p)[:-4]+'.webp'); im.save(o,'WEBP',quality=80,method=6,alpha_quality=90); tot+=os.path.getsize(o)
print('total KB',tot//1024, 'n', len(glob.glob(dst+'/*.webp')))

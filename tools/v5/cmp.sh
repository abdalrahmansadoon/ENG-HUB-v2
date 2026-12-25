#!/bin/bash
# مقارنة صفحة: tools/v5/cmp.sh <1..46> <light|dark> <d|m>  -> يطبع نسبة التشابه ويكتب /tmp/v5/cmp/<name>.png (PDF | التطبيق | الفرق)
set -e
PG=$1; TH=${2:-light}; DV=${3:-d}
D=$(cd "$(dirname "$0")" && pwd); mkdir -p /tmp/v5/cmp
# ترتيب الملف: 1-46 كمبيوتر فاتح، 47-92 كمبيوتر داكن، 93-138 هاتف فاتح، 139-184 هاتف داكن
BASE=0; [ "$DV" = d ] && [ "$TH" = dark ] && BASE=46; [ "$DV" = m ] && [ "$TH" = light ] && BASE=92; [ "$DV" = m ] && [ "$TH" = dark ] && BASE=138
IDX=$((BASE+PG)); N=$(printf %03d $IDX)
pdftoppm -r 96 -f $IDX -l $IDX -png $D/design.pdf /tmp/v5/cmp/ref >/dev/null
REF=$(ls /tmp/v5/cmp/ref-*$N.png 2>/dev/null || ls /tmp/v5/cmp/ref-$IDX.png)
node $D/shot.mjs $PG $TH $DV /tmp/v5/cmp/app-$PG-$TH-$DV.png
python3 - "$REF" /tmp/v5/cmp/app-$PG-$TH-$DV.png /tmp/v5/cmp/c-$PG-$TH-$DV.png <<'PY'
import sys, numpy as np
from PIL import Image, ImageChops
r=Image.open(sys.argv[1]).convert('RGB'); a=Image.open(sys.argv[2]).convert('RGB')
w=min(r.width,a.width); h=min(r.height,a.height)
r=r.crop((0,0,w,h)); a=a.crop((0,0,w,h))
d=ImageChops.difference(r,a); arr=np.asarray(d).astype(float).sum(2)
score=100*(1-(arr>60).mean())   # نسبة البكسلات المتطابقة تقريباً
print(f'تشابه {score:.1f}%  (PDF {r.size})')
S=Image.new('RGB',(w*3+20,h),'gray'); S.paste(r,(0,0)); S.paste(a,(w+10,0)); S.paste(d.point(lambda v:255-min(255,v*3)),(2*w+20,0)); S.save(sys.argv[3])
PY

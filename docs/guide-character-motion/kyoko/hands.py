"""source/hand-*.webp から、手と前腕だけを切り出す。目と口の部品（parts.py）には触らない。

実行: python3 hands.py（numpy と Pillow が要る）。できた絵は frontend/src/guide/kyoko/parts/ に入る。
最後に出る値は、parts.ts の HANDS に写す
"""
import json,os
import numpy as np
from PIL import Image,ImageFilter
H=os.path.dirname(os.path.abspath(__file__)); F=H+'/source/'; W=H+'/../../../frontend/src/guide/kyoko/parts/'

# 手は緑の背景から抜く。値は、置く位置の調整
def blur(v,r):
    k=np.exp(-.5*(np.arange(-int(3*r)-1,int(3*r)+2)/r)**2); k/=k.sum()
    for axis in (0,1): v=np.apply_along_axis(lambda m:np.convolve(m,k,'same'),axis,v)
    return v
neck=np.median(np.asarray(Image.open(F+'base.webp').convert('RGB'))[640:700,470:560].reshape(-1,3),0); hands={}
for name,(dx,dy) in {'show':(-36,0),'point':(-36,0),'hello':(0,26),'clasp':(0,14)}.items():
    a=np.asarray(Image.open(f'{F}hand-{name}.webp').convert('RGB').resize((1024,1024),Image.LANCZOS)).astype(float)
    over=a[...,1]-np.maximum(a[...,0],a[...,2]); alpha=1-np.clip((over-12)/110,0,1); alpha[alpha<.12]=0
    skin=a[...,0]>a[...,2]+35; tone=neck/np.median(a[skin&(alpha>.99)],0); print(name,'肌の補正',tone.round(3))
    a=np.where(skin[...,None],a*(1+(tone-1)*.8),a)  # 肌の色を首もとに寄せる
    inner=(alpha>.97).astype(float); inner=np.asarray(Image.fromarray((inner*255).astype('uint8')).filter(ImageFilter.MinFilter(5))).astype(float)/255
    # 縁の色は、内側の色をのばして使う。緑の照り返しを残さない
    near=blur(inner,3)+1e-3*blur(inner,12)+1e-9; spread=np.dstack([(blur(a[...,c]*inner,3)+1e-3*blur(a[...,c]*inner,12))/near for c in range(3)])
    a=a*inner[...,None]+spread*(1-inner[...,None]); alpha=np.clip((blur(alpha,.8)-.35)/.6,0,1)
    ys,xs=np.where(alpha>.02); x0,y0,x1=max(0,xs.min()-4),ys.min()-4,min(1024,xs.max()+5)
    im=Image.fromarray(np.dstack([np.clip(a,0,255),alpha*255]).round().astype('uint8'),'RGBA').crop((x0,y0,x1,1024)); w,h=im.size
    im.resize((w//2,h//2),Image.LANCZOS).save(f'{W}hand-{name}.webp',quality=86,method=6)
    foot=np.where(alpha[1015]>.5)[0]; hands[name]=dict(x=int(x0+dx),y=int(y0+dy),w=w,h=h,pivot=[int(foot.mean()+dx),1060+dy])
print(json.dumps(hands))

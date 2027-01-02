"""source/ の絵から、差し替える目と口だけを切り出す。位置と色は、base.webp に合わせる。

実行: python3 parts.py（numpy と Pillow が要る）。できた絵は frontend/src/guide/kyoko/parts/ に入る。
最後に出る lids の値は、同じフォルダーの上の parts.ts の LIDS に写す
"""
import json,os
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
H=os.path.dirname(os.path.abspath(__file__)); F=H+'/source/'; W=H+'/../../../frontend/src/guide/kyoko/parts/'
base=Image.open(F+'base.webp').convert('RGB'); B=np.asarray(base).astype(float); lum=lambda a:a@[.3,.59,.11]
MOUTH=(436,480,594,568); EYES=((414,364,496,424),(530,364,612,424))
def load(n):
    q=Image.open(F+n).convert('RGB').resize((1024,1024),Image.LANCZOS); a=np.asarray(q).astype(float)
    # 鼻とほおで位置のずれを測る（1px 単位）
    r=(slice(420,482),slice(440,590)); best=min((np.abs(lum(np.roll(a,(dy,dx),(0,1)))[r]-lum(B)[r]).mean(),dx,dy) for dx in range(-4,5) for dy in range(-4,5))
    print(n,'ずれ',best[1:],'差',round(best[0],2)); return np.roll(a,(best[2],best[1]),(0,1))
def cut(a,box,name,shape,feather):
    m=Image.new('L',(1024,1024),0); ImageDraw.Draw(m).rounded_rectangle(shape,radius=min(shape[2]-shape[0],shape[3]-shape[1])//2,fill=255)
    m=m.filter(ImageFilter.GaussianBlur(feather)); M=np.asarray(m).astype(float)/255
    ring=(M>.05)&(M<.6); d=(B[ring]-a[ring]).mean(0); a=np.clip(a+d,0,255)
    im=Image.fromarray(np.dstack([a,M*255]).round().astype('uint8'),'RGBA').crop(box); im.save(f'{W}{name}.webp',quality=90,method=6); print(name,'色の差',d.round(1)); return a
lids=[]
for k in 'naiueo':
    a=B if k=='n' else load(k+'.webp'); a=cut(a,MOUTH,'mouth-'+k,(445,488,585,562),4)
c=load('closed.webp'); L=lum(c); Lb=lum(B)
for i,(x0,y0,x1,y1) in enumerate(EYES):
    cc=cut(c,(x0,y0,x1,y1),f'lid-{i}',(x0+5,369,x1-5,416),2.5)
    xs=np.arange(x0+13,x1-13); lo=[];up=[]
    for x in xs:
        lo.append(388+np.argmin(L[388:410,x])); col=Lb[372:396,x]; up.append(372+np.argmax(col<col.min()+.45*(col.max()-col.min())))
    fit=lambda v:np.polyfit(xs-(x0+x1)/2,v,3).round(6).tolist()
    lids.append({'x0':x0,'x1':x1,'open':fit(up),'closed':fit(lo)})
base.resize((512,512),Image.LANCZOS).save(W+'base.webp',quality=84,method=6); print(json.dumps(lids))

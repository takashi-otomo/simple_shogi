"""人物の演出（#490）で大きく見せる絵を書き出す（800px、背景は透明）。
使い方（Mac。numpy と Pillow が要る）: python3 frontend/scripts/design/scenes/scenes.py <ストーリー>/<id> …
  正面は bust.webp から、横顔と後ろ姿は side.webp・back.webp があれば、正面と頭の位置・大きさをそろえて作る。
  こもれび町は、喜怒哀楽の絵 emotions.webp から、対局中の表情とカットインの絵も切り出す。
  写真は髪の透け具合ごと抜く（matte.py）。イラストは、つながった地の色だけを抜く。
書き出したら、色の付いた地に重ねて、毛先・えり・髪の間を目で確かめる"""
import os,sys
from collections import deque
import numpy as np
from PIL import Image, ImageFilter
from matte import matte
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../../../..')); SIZE=800; Q=SIZE/348
# (頭の上, 頭の下の目印, 頭の中心の横)。348px に縮めた絵での位置。順に正面、横、後ろ。横と後ろで目印が違うときは、正面の値を 2 組持つ
KOMOREBI={'shino':((6,231,168),(8,216,180),(21,232,174)),
  'oto':((38,253,175),(53,253,175),(38,250,174)),
  'ifeoma':((8,230,173),(21,215,178),(21,232,174)),
  'yagura':((13,235,160),(8,213,178),(21,235,173)),
  'mujina':((2,207,165),(21,222,175),(25,240,174)),
  'chiyo':((15,173,185),(15,165,187),(21,182,175))}
FESTIVAL={'yuzu':((32,193,175),(16,203,175),(18,203,174)),
  'reina':((32,197,153),(20,175,178),(18,317,178),(32,310,153)),
  'kimie':((32,195,175),(20,201,180),(22,193,174)),
  'yuri':((26,175,173),(17,160,185),(17,265,172),(26,260,173)),
  'suyon':((35,205,165),(18,193,180),(18,168,174),(35,185,165)),
  'nagi':((30,187,177),(24,190,180),(22,203,174))}

def flat(im):
    """クリーム色の地を、外側からつながる所だけ抜く"""
    a=np.asarray(im.convert('RGB')).astype(float); h,w,_=a.shape; bg=np.median(a[:12].reshape(-1,3),0); d=np.sqrt(((a-bg)**2).sum(2)); ok=d<45; seen=np.zeros((h,w),bool)
    q=deque([(0,x) for x in range(w)]+[(y,x) for y in range(h) for x in (0,w-1)])
    while q:
        y,x=q.popleft()
        if 0<=y<h and 0<=x<w and ok[y,x] and not seen[y,x]: seen[y,x]=True; q.extend(((y+1,x),(y-1,x),(y,x+1),(y,x-1)))
    al=np.where(seen,0,255).astype('uint8'); al=Image.fromarray(al).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(.8)); o=im.convert('RGBA'); o.putalpha(al); return o

def placed(im,front,mark):
    """頭を、正面の絵と同じ位置と大きさに置く"""
    (ft,fb,fc),(t,b,c)=front,mark; s=(fb-ft)/(b-t); w=round(SIZE*s); o=Image.new('RGBA',(SIZE,SIZE)); o.paste(im.convert('RGBA').resize((w,w),Image.LANCZOS),(round((fc-c*s)*Q),round((ft-t*s)*Q))); return o

def gray(a):   # 三つ編みと首の間の、明るい灰色
    y,x=np.mgrid[0:800,0:800]; c=a[...,:3]; m=(((x>450)&(y>375)&(y<438)&(x<530))|((x>480)&(x<620)&(y>430)&(y<660)))&(c.min(2)>125)&(c.max(2)-c.min(2)<22)
    m=np.asarray(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1)))/255; a[...,3]*=1-m

def gap(im):
    """スヨンの正面だけ: 首と三つ編みの間に残る、灰色の地を抜く（白いえりと肌は残す）"""
    a=np.asarray(im).astype(float); y,x=np.mgrid[0:800,0:800]; c=a[...,:3]; m=(x>478)&(x<548)&(y>368)&(y<484)&~((x<510)&(y>422))&(c.min(2)>118)&(c.max(2)<212)&(c.max(2)-c.min(2)<16)
    m=np.asarray(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(1)))/255; a[...,3]*=1-m; return Image.fromarray(a.clip(0,255).astype('uint8'))

def collar(a,src):
    """れいなの横顔だけ: 髪とリボンの間の白いえりを、抜く前の絵から戻す"""
    y,x=np.mgrid[0:800,0:800]; box=(x>255)&(x<322)&(y>470)&(y<590); c=src[...,:3]
    m=box&(c.min(2)>150)&((c.sum(2)>640)|(c[...,0]-c[...,2]>8)); m=np.asarray(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(.7)))/255
    a[...,:3]=np.where((m>.3)[...,None],c,a[...,:3]); a[...,3]=np.maximum(a[...,3],m*255)

MOODS=('joy','anger','sorrow','fun')
def moods(target):
    """こもれび町の喜怒哀楽（2×2）から、対局者の欄の顔（120px）と、カットインの「怒」（512px）を切り出す"""
    n=target.split('/')[1]; e=Image.open(f'{ROOT}/design/characters/{n}/emotions.webp').convert('RGBA'); half=e.width//2
    for k,mood in enumerate(MOODS):
        x,y=k%2*half,k//2*half; c=e.crop((x,y,x+half,y+half)); a=np.asarray(c)[...,3]>40
        rows=np.where(a.sum(1)>40)[0]; top=int(rows[0]); h=int(rows[-1])-top   # 頭のあたりの中心に合わせて、正方形に切る
        xs=np.where(a[top+int(h*.2):top+int(h*.5)].mean(0)>.3)[0]; cx=(int(xs[0])+int(xs[-1]))/2; s=h*.74; t=top-h*.02
        c.crop((int(cx-s/2),int(t),int(cx+s/2),int(t+s))).resize((120,120),Image.LANCZOS).save(f'{ROOT}/frontend/src/assets/characters/komorebi/{n}-{mood}.webp',quality=86,method=6)
        if mood=='anger': c.save(f'{ROOT}/frontend/src/assets/scenes/komorebi/{n}-anger.webp',quality=84,method=6)

def main(targets):
    for target in targets:
        story,n=target.split('/'); photo=story!='komorebi'; d=f'{ROOT}/design/'+(f'stories/{story}/{n}/' if photo else f'characters/{n}/'); out=f'{ROOT}/frontend/src/assets/scenes/{story}'; os.makedirs(out,exist_ok=True)
        save=lambda im,view: im.save(f'{out}/{n}-{view}.webp',quality=82,method=6)
        bust=Image.open(d+'bust.webp'); front=(matte(bust.convert('RGB')) if photo else bust.convert('RGBA')).resize((SIZE,SIZE),Image.LANCZOS); save(gap(front) if n=='suyon' else front,'front')
        marks=(FESTIVAL if photo else KOMOREBI).get(n)
        for i,view in ((1,'side'),(2,'back')):
            if not marks or not os.path.exists(d+view+'.webp'): continue
            front=marks[3] if view=='back' and len(marks)>3 else marks[0]; src=Image.open(d+view+'.webp').convert('RGB'); im=placed(matte(src.resize((1024,1024),Image.LANCZOS)) if photo else flat(src),front,marks[i])
            if (n,view) in (('suyon','side'),('reina','side')):
                a=np.asarray(im).astype(float); gray(a) if n=='suyon' else collar(a,np.asarray(placed(src,front,marks[i])).astype(float)); im=Image.fromarray(a.clip(0,255).astype('uint8'))
            save(im,view)
        if not photo: moods(target)
        print(target,'書き出し')
if __name__=='__main__': main(sys.argv[1:])

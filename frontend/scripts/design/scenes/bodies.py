"""三面図 turnaround.webp を正面・側面・背面に切り分け、背景を透明にして書き出す（立ち去る演出 #490 で使う。高さ 640px）。
使い方（numpy と Pillow が要る）: python3 frontend/scripts/design/scenes/bodies.py <ストーリー>/<id> …
足の中心を絵の真ん中にそろえ、3 枚を同じ大きさにする"""
import os,sys
from collections import deque
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../../../..')); HEIGHT=640

def cut(im,photo):
    if not photo and im.mode=='RGBA' and np.asarray(im)[...,3].min()<10: return im
    lo,hi=(12,34) if photo else (14,60); a=np.asarray(im.convert('RGB')).astype(float); h,w,_=a.shape
    bg=np.median(np.concatenate([a[:20].reshape(-1,3),a[:,:12].reshape(-1,3),a[:,-12:].reshape(-1,3)]),0)
    d=np.sqrt(((a-bg)**2).sum(2)); ok=(d<hi)&(a.max(2)-a.min(2)<(16 if photo else 60)); seen=np.zeros((h,w),bool)
    q=deque([(y,x) for x in range(w) for y in (0,h-1)]+[(y,x) for y in range(h) for x in (0,w-1)])
    while q:
        y,x=q.popleft()
        if 0<=y<h and 0<=x<w and ok[y,x] and not seen[y,x]: seen[y,x]=True; q.extend(((y+1,x),(y-1,x),(y,x+1),(y,x-1)))
    if photo:   # 足の間や、腕と体の間に囲まれた背景。服の白を消さないよう、下の半分だけ
        hole=ok&~seen&(d<30); hole[:h//2]=False
        seen|=np.asarray(Image.fromarray((hole*255).astype('uint8')).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(7)))>0
    al=np.where(seen,np.clip((d-lo)/(hi-lo),0,1)**1.5,1.)
    core=Image.fromarray(((~seen)*255).astype('uint8')).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5)); al[np.asarray(core.filter(ImageFilter.MaxFilter(11)))==0]=0
    al=np.asarray(Image.fromarray((al*255).astype('uint8')).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(.7)))/255.
    fg=np.where(al[...,None]>.05,(a-bg*(1-al[...,None]))/np.maximum(al[...,None],.05),a); return Image.fromarray(np.dstack([np.clip(fg,0,255),al*255]).astype('uint8'))

def own(big,x0,x1):
    """[x0,x1) の人の、体につながっている所だけの印。隣の枠まで伸びたくちばしや鼻の先も入る。
    隣の人とくっついているときは None（まっすぐ切り分ける）"""
    ys,xs=np.where(big[:,x0:x1]); i=int(np.argmin(np.abs(xs-np.median(xs))+np.abs(ys-np.median(ys)))); m=Image.fromarray((big*255).astype('uint8')).convert('L')
    ImageDraw.floodfill(m,(x0+int(xs[i]),int(ys[i])),100); body=np.asarray(m)==100
    if body[:,x0:x1].sum()<body.sum()*.9: return None
    return np.asarray(Image.fromarray((body*255).astype('uint8')).filter(ImageFilter.MaxFilter(7)))>0

def main(targets):
    for target in targets:
        story,n=target.split('/'); photo=story!='komorebi'
        im=cut(Image.open(f'{ROOT}/design/'+(f'stories/{story}' if photo else 'characters')+f'/{n}/turnaround.webp'),photo); big=np.asarray(im)[...,3]>128; h,w=big.shape; c=big.sum(0)
        # 3 人の間のすき間。くっついている所は、いちばん細い列で分ける
        edge=[0]+[int(lo+np.argmin(np.convolve(c,np.ones(5),'same')[lo:hi])) for lo,hi in ((int(w*.24),int(w*.43)),(int(w*.57),int(w*.76)))]+[w]
        ys=np.where(big.sum(1)>4)[0]; t,b=int(ys[0]),int(ys[-1]); touch=[int(c[e]) for e in edge[1:3]]; H=b-t+20; W=int(H*.8)
        for view,x0,x1 in zip(('front','side','back'),edge,edge[1:]):
            feet=np.where(big[b-int(h*.06):b+1,x0:x1].any(0))[0]; cx=x0+int(feet[0]+feet[-1])//2; o=Image.new('RGBA',(W,H)); a=np.asarray(im).copy(); mine=own(big,x0,x1); others=np.zeros_like(big)
            for u0,u1 in zip(edge,edge[1:]):
                if u0!=x0 and (m:=own(big,u0,u1)) is not None: others|=m
            keep=np.zeros_like(big); keep[:,x0:x1]=True
            if mine is not None: keep=(keep&~others)|mine
            a[...,3][~keep]=0; o.paste(Image.fromarray(a).crop((cx-W//2,t-10,cx-W//2+W,t-10+H)),(0,0))
            o.resize((int(HEIGHT*.8),HEIGHT),Image.LANCZOS).save(f'{ROOT}/frontend/src/assets/scenes/{story}/{n}-body-{view}.webp',quality=82,method=6)
        print(target,'書き出し',f'（くっついている所 {touch}px）' if max(touch)>3 else '')
if __name__=='__main__': main(sys.argv[1:])

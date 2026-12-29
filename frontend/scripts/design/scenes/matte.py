"""写真の人物を、髪の透け具合ごと灰色の背景から抜く（closed-form matting を、箱型のぼかしと共役勾配法で解く）
使い方: from matte import matte; matte(PIL.Image) -> RGBA"""
import os,subprocess,tempfile
import numpy as np
from PIL import Image, ImageFilter
def box(a,r):
    """一辺 2r+1 の平均。端は、入る画素だけで平均する"""
    def ax(x):
        n=x.shape[0]; c=np.concatenate([np.zeros((1,)+x.shape[1:],x.dtype),np.cumsum(x,0)]); i=np.arange(n); lo=np.maximum(i-r,0); hi=np.minimum(i+r+1,n)
        return (c[hi]-c[lo])/(hi-lo).reshape((-1,)+(1,)*(x.ndim-1))
    return ax(ax(a).swapaxes(0,1)).swapaxes(0,1)
def morph(m,r,grow=True):
    v=box(m.astype(float),r); return v>1e-6 if grow else v>1-1e-6
def background(a):
    """端の色から、ゆるやかに変わる背景の色を 2 次式で当てる。人物の画素は外れ値として外す"""
    h,w,_=a.shape; y,x=np.mgrid[0:h,0:w]; X=np.stack([np.ones(h*w),*(v.ravel() for v in (x/w,y/h,(x/w)**2,(y/h)**2,x*y/w/h))],1)
    f=a.reshape(-1,3); e=np.zeros((h,w),bool); e[:max(8,h//40)]=1; e[:h//2,:max(8,w//30)]=1; e[:h//2,-max(8,w//30):]=1; use=e.ravel(); med=np.median(f[use],0); use=use&(np.abs(f-med).max(1)<25)
    for _ in range(5):
        k=np.linalg.lstsq(X[use][::7],f[use][::7],rcond=None)[0]; p=X@k; use=(np.abs(f-p).max(1)<7)
    return p.reshape(h,w,3)
def person(im):
    """Mac の Vision で、人物の範囲と、顔の下の端を調べる"""
    with tempfile.TemporaryDirectory() as t:
        subprocess.run(['swiftc','-O',os.path.dirname(os.path.abspath(__file__))+'/person.swift','-o',t+'/person'],check=True)
        im.convert('RGB').save(t+'/i.png'); o=subprocess.run([t+'/person',t+'/i.png',t+'/m.png'],capture_output=True,text=True,check=True).stdout
        return np.asarray(Image.open(t+'/m.png').convert('RGB').resize(im.size))[...,0]>127,float(o.split()[-1])
def matte(im,band=None,iters=140):
    a=np.asarray(im.convert('RGB')).astype(np.float64); h,w,_=a.shape; band=band or max(10,h//42)
    B=background(a); d=np.sqrt(((a-B)**2).sum(2)); ds=box(d,1)
    who,chin=person(im); head=np.arange(h)[:,None]<(chin+.16)*h     # 髪のすき間を探すのは、あごの少し下まで
    sure=~morph(~who,max(6,h//100));   # 輪郭から 1% より内側は、必ず人物
    near=(ds<9)&~sure; out=np.zeros((h,w),bool); out[0]=near[0]; out[:,0]=near[:,0]; out[:,-1]=near[:,-1]
    while True:                                   # 外側からつながる背景
        n=out
        for _ in range(12): n=morph(n,1)&near
        if n.sum()==out.sum(): break
        out=n
    # 髪や腕に囲まれたすき間。背景とほとんど同じ色で、模様がなく、ある程度の広さがある所だけ
    flat=box(((a-box(a,2))**2).sum(2),2)<14; hole=morph(morph((box(d,2)<7)&flat&~out&~sure,2,False),2); out|=hole
    solid=~morph(morph(~out,2,False),2)|hole            # 細い毛は「背景の側」に入れておく
    zone=morph(solid,band)&~solid                  # 人物のふちから band の幅
    haze=box(d,1)>6                                # 背景の側で、毛がありそうな所
    unk=zone|(solid&morph(haze&solid,3)&morph(~solid,band*3)); unk&=~morph(np.zeros((h,w),bool),1)
    pale=(a.max(2)-a.min(2)<13)&(a.mean(2)>B.mean(2)-16)&head      # 背景と同じか、それより白っぽい灰色（ふちに出る線）
    gap=morph(((d<16)|pale)&morph(solid,band*2),4); unk=(unk&gap)|(gap&~solid&head)
    unk&=~sure; fg=~solid&~unk;   # 奥にあって背景と違う色なら、透けない
    bg=solid&~unk
    # 近くの確かな人物の色から、割合の見当を付ける
    F=np.zeros_like(a); W=np.zeros((h,w))
    for r in (band//2,band,band*2,band*4):
        m=box(fg.astype(float),r); q=box(a*fg[...,None],r)/np.maximum(m,1e-6)[...,None]; t=(W==0)&(m>1e-3); F[t]=q[t]; W[t]=1
    F[W==0]=a[fg].mean(0); v=F-B; g=np.clip(((a-B)*v).sum(2)/np.maximum((v*v).sum(2),1),0,1); far=np.clip((d-7)/40,0,1)*~pale; g=np.where((v*v).sum(2)>900,np.maximum(g*np.clip((d-4)/8,0,1),far*.5),far)
    # 背景と髪の色を混ぜても作れない色（肌など）は、透けていない
    e=a-B-g[...,None]*v; e=np.sqrt(((e-e.mean(2,keepdims=True))**2).sum(2))*1.4;   # 明るさの差は見ない。ふちの白っぽい線を残さないため
    g=np.maximum(g,np.clip((e-9)/14,0,1)*np.clip((d-14)/14,0,1))
    skin=(a[...,0]-a[...,2]>26)&(a[...,0]>165)&(a[...,0]-a[...,1]>14)&morph(sure,max(8,h//60)); g=np.where(skin,1,g)   # 明るい肌の色は透かさない（横顔の鼻やあご）
    I=a/255; r=1; eps=1e-5; mu=box(I,r); S=box(I[...,:,None]*I[...,None,:],r)-mu[...,:,None]*mu[...,None,:]; inv=np.linalg.inv(S+eps/9*np.eye(3))
    def L(p):                                     # matting Laplacian と p の積
        mp=box(p,r); c=box(I*p[...,None],r)-mu*mp[...,None]; A=np.einsum('hwij,hwj->hwi',inv,c); b=mp-(A*mu).sum(2)
        return p-((box(A,r)*I).sum(2)+box(b,r))
    lam=np.where(unk,.12,10.); t=np.where(unk,g,fg.astype(float)); x=t.copy(); R=lam*t-(L(x)+lam*x); M=1/(1+lam); z=M*R; p=z.copy(); rz=(R*z).sum()
    for _ in range(iters):
        q=L(p)+lam*p; al=rz/(p*q).sum(); x+=al*p; R-=al*q; z=M*R; n=(R*z).sum()
        if n<1e-7*h*w*1e-2: break
        p=z+n/rz*p; rz=n
    x=np.clip((np.clip(x,0,1)-.03)/.94,0,1); x[bg]=0; x[fg]=1
    C=(a-B*(1-x[...,None]))/np.maximum(x[...,None],.08); k=np.clip(x/.35,0,1)[...,None]; C=np.clip(C,0,255)*k+F*(1-k)   # 混ざった灰色を引く
    return Image.fromarray(np.dstack([np.clip(C,0,255),x*255]).round().astype('uint8'),'RGBA')

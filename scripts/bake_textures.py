"""텍스처 베이크. 원본: ez-tree(MIT) 잎·껍질·흙, ambientCG(CC0) Grass001·Rock020. 나머지는 절차적 생성.
실행: python3 scripts/bake_textures.py  (결과물 public/tex 는 저장소에 포함되어 있어 평소엔 실행할 필요 없음)"""
import numpy as np, os
from PIL import Image, ImageFilter, ImageEnhance
R=os.path.join(os.path.dirname(__file__),'..'); E=R+'/node_modules/@dgreenheck/ez-tree/src/'; O=R+'/public/tex/'
rng=np.random.default_rng(7)
def save(a,n,q=88):
    a=np.clip(a,0,1); Image.fromarray((a*255).astype('uint8')).save(O+n,quality=q)
def fft_noise(N,lo,hi,seed,slope=0):
    r=np.random.default_rng(seed); f=np.fft.fft2(r.standard_normal((N,N)))
    k=np.fft.fftfreq(N)*N; K=np.hypot(*np.meshgrid(k,k)); K[0,0]=1
    m=((K>=lo)&(K<=hi))*K**slope; m[0,0]=0
    x=np.fft.ifft2(f*m).real; return x/x.std()
def normal(h,s):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*s; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*s
    n=np.stack([-dx,dy,np.ones_like(h)],-1); return n/np.linalg.norm(n,axis=-1,keepdims=True)*.5+.5
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def worley(N,P,seed,warp=0):
    r=np.random.default_rng(seed); p=r.random((P,2))*N
    y,x=np.mgrid[0:N,0:N].astype('float32')
    if warp: x=x+fft_noise(N,2,40,seed+1,-1.3)*warp; y=y+fft_noise(N,2,40,seed+2,-1.3)*warp
    f1=np.full((N,N),1e9,'float32'); f2=f1.copy(); idx=np.zeros((N,N),int)
    for i,(px,py) in enumerate(p):
        dx=np.abs(x-px)%N; dx=np.minimum(dx,N-dx); dy=np.abs(y-py)%N; dy=np.minimum(dy,N-dy); d=np.sqrt(dx*dx+dy*dy)
        c=d<f1; f2=np.where(c,f1,np.minimum(f2,d)); idx=np.where(c,i,idx); f1=np.where(c,d,f1)
    return f1,f2,idx
def blur(a,r):
    k=np.fft.fftfreq(a.shape[0]); K=np.exp(-2*(np.pi*r)**2*(k[:,None]**2+k[None]**2))
    return np.clip(np.fft.ifft2(np.fft.fft2(a,axes=(0,1))*K[...,None],axes=(0,1)).real,0,None)
# ---------- 잎 뭉치 (가지 이미지를 여러 겹 합성해 밀도 확보, 투명부 색 번짐 처리)
def cluster(src,out,n,scale,seed,spread=360,sat=1,bri=1,erode=0):
    r=np.random.default_rng(seed); im=Image.open(E+'lib/assets/leaves/'+src).convert('RGBA')
    a=im.getchannel('A')
    for _ in range(erode): a=a.filter(ImageFilter.MinFilter(3))
    im.putalpha(a); im=im.crop(a.getbbox()); C=1024; cv=Image.new('RGBA',(C,C),(0,0,0,0))
    for i in range(n):
        d=.62+.5*i/max(1,n-1); k=scale*r.uniform(.8,1.12)*C/im.height
        s=im.resize((int(im.width*k),int(im.height*k)),Image.LANCZOS)
        if r.random()<.5: s=s.transpose(Image.FLIP_LEFT_RIGHT)
        rgb=ImageEnhance.Brightness(s.convert('RGB')).enhance(d*bri); rgb.putalpha(s.getchannel('A')); s=rgb
        big=Image.new('RGBA',(C,C),(0,0,0,0)); big.paste(s,((C-s.width)//2,C//2-s.height+int(.07*C)))
        ang=(i*137.5+r.uniform(-25,25))%360 if spread==360 else r.uniform(-spread/2,spread/2)
        cv.alpha_composite(big.rotate(ang,Image.BICUBIC,center=(C//2,C//2)))
    cv=cv.resize((512,512),Image.LANCZOS); A=np.asarray(cv).astype('float32')/255
    rgb,al=A[...,:3],A[...,3:]; acc=rgb*al; w=al.copy()
    for rad in (2,4,8,16,32,64):
        b=blur(np.concatenate([rgb*al,al],-1),rad)
        k=(1-np.clip(w,0,1)); acc+=b[...,:3]/np.maximum(b[...,3:],1e-4)*k*(b[...,3:]>1e-3); w+=k*(b[...,3:]>1e-3)
    rgb=np.where(al>.6,rgb,acc/np.maximum(w,1e-4))
    im=Image.fromarray((np.clip(np.concatenate([rgb,al],-1),0,1)*255).astype('uint8')); 
    c=ImageEnhance.Color(im.convert('RGB')).enhance(sat); c.putalpha(im.getchannel('A')); c.save(O+out,quality=86,method=6,exact=True)
cluster('oak_color.png','leaf_oak.webp',9,.52,1,sat=.82)
cluster('ash_color.png','leaf_ash.webp',11,.55,2,sat=.85,bri=1.1)
cluster('aspen_color.png','leaf_aspen.webp',10,.52,3,sat=.95,erode=3)
cluster('pine_color.png','leaf_pine.webp',9,.5,4,sat=.8,bri=.92)
# ---------- 사진 소재 크기 조정
def photo(p,n,s=1024): Image.open(p).convert('RGB').resize((s,s),Image.LANCZOS).save(O+n,quality=86)
A=R+'/assets-src/'
photo(E+'app/public/grass.jpg','grass_dry.jpg'); photo(A+'Grass001_1K_Color.jpg','grass.jpg'); photo(A+'Grass001_1K_Normal.jpg','grass_n.jpg',512)
photo(E+'app/public/dirt_color.jpg','dirt.jpg'); photo(A+'Rock020_1K_Color.jpg','rock.jpg'); photo(A+'Rock020_1K_Normal.jpg','rock_n.jpg',512)
photo(E+'lib/assets/bark/pine_color_1k.jpg','bark_pine.jpg',512); photo(E+'lib/assets/bark/pine_normal_1k.jpg','bark_pine_n.jpg',512)
photo(E+'lib/assets/bark/oak_color_1k.jpg','bark_oak.jpg',512); photo(E+'lib/assets/bark/oak_normal_1k.jpg','bark_oak_n.jpg',512)
# ---------- 아스팔트 (2 m 타일): 골재 입자
N=1024
g=fft_noise(N,90,260,11); g2=fft_noise(N,40,120,12); fine=fft_noise(N,200,500,13); low=fft_noise(N,1,8,14,-1)
stone=ss(.2,1.3,g*.75+g2*.5); hue=fft_noise(N,60,150,15)
h=stone*.8+fine*.08; v=.30+.17*stone+.035*fine
v=np.where((stone>.8)&(hue>1.3),v+.16,v); v=np.where((g<-1.4),v*.72,v)
col=np.stack([v*(1+.025*hue),v*1.0,v*(.985-.02*hue)],-1); save(col,'asphalt.jpg',90); save(normal(h,1.3),'asphalt_n.jpg',88)
# ---------- 도로 상태 마스크 (12 m 타일) R:균열 G:얼룩 B:큰 노이즈
f1,f2,_=worley(N,34,21,16); lowm=fft_noise(N,1,5,23,-1); e=f2-f1
crack=(1-ss(.6,2.4,e))*ss(.1,.9,lowm)
f1,f2,_=worley(N,420,25,5); crack=np.maximum(crack,(1-ss(.4,1.6,f2-f1))*ss(1.35,1.9,lowm+.25*fft_noise(N,3,14,26)))
stain=ss(-.2,2.,fft_noise(N,2,60,27,-1.2)); save(np.stack([crack,stain,.5+.2*fft_noise(N,1,30,28,-1.1)],-1),'roadmask.png')
# ---------- 강자갈 (2.4 m 타일)
N2=512; f1,f2,ix=worley(N2,620,31,2); e=f2-f1; dome=np.sqrt(np.clip(e/14,0,1)); sh=np.random.default_rng(3).random(700)[ix]; tn=np.random.default_rng(4).random(700)[ix]
v=(.34+.4*sh)*(.35+.65*dome)*(1+.05*fft_noise(N2,60,250,33)); save(np.stack([v*(1+.07*tn),v,v*(1-.09*tn)],-1),'gravel.jpg',88); save(normal(dome,2.2),'gravel_n.jpg',88)
# ---------- 원경 수관 (72 m 타일): 나무 머리들
r=np.random.default_rng(41); H=np.zeros((N,N),'float32'); I=np.zeros((N,N),int); P=360; pts=r.random((P,2))*N; rad=r.uniform(38,66,P); y,x=np.mgrid[0:N,0:N].astype('float32')
bump=fft_noise(N,14,60,43); bump2=fft_noise(N,60,200,44)
for i in range(P):
    dx=np.abs(x-pts[i,0]); dx=np.minimum(dx,N-dx); dy=np.abs(y-pts[i,1]); dy=np.minimum(dy,N-dy)
    d=np.sqrt(dx*dx+dy*dy)/(rad[i]*(1+.1*bump)); h=np.sqrt(np.clip(1-d*d,0,1))*(.65+.35*rad[i]/66)+.25*(i%7)/7*(d<1); c=h>H; H=np.where(c,h,H); I=np.where(c,i,I)
H+=.05*bump*(H>0)+.035*bump2; hv=r.random(P)[I]; br=r.uniform(.72,1.2,P)[I]
pal=np.array([[.155,.205,.075],[.20,.235,.085],[.115,.17,.075],[.27,.25,.085],[.33,.23,.08]]); pi=np.digitize(hv,[.38,.68,.88,.965]); c=pal[pi]
ao=.22+.78*ss(.05,.95,H); save(np.sqrt(np.clip(c*br[...,None]*ao[...,None]*(1+.13*bump2[...,None]),0,1)),'canopy.jpg',90); save(normal(H,9),'canopy_n.jpg',88)
# ---------- 물결 노멀, 범용 노이즈
save(normal(fft_noise(512,3,60,51,-1.3)*.5+fft_noise(512,3,30,52,-1.5)*.5,5),'water_n.jpg',90)
save(np.stack([.5+.17*fft_noise(512,2,200,60+i,s) for i,s in enumerate((-1.2,-.7,-1.6))],-1),'noise.png')
print({f:os.path.getsize(O+f)//1024 for f in sorted(os.listdir(O))})

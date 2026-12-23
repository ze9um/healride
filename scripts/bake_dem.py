# 원경 산줄기: 공개 표고 타일(AWS Terrain Tiles, 한국 구간은 SRTM 등)을 한 장으로 굽는다. python3 scripts/bake_dem.py public/tex/dem_gurye.png
import math,sys,os,numpy as np
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
import subprocess
Z=12
def ll(la,lo): n=2**Z; return (lo+180)/360*n,(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n
def grid(la,lo,half,step):
    X,Y=ll(la,lo); mpp=40075016.7*math.cos(math.radians(la))/2**Z/256; r=half/mpp/256+.02
    x0,x1,y0,y1=int(X-r),int(X+r),int(Y-r),int(Y+r); os.makedirs('t',exist_ok=True)
    def g(q):
        f='t/%d_%d.png'%q
        if not os.path.exists(f): subprocess.run(['curl','-sSf','-m','40','--retry','3','-o',f,'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png'%(Z,*q)],check=True)
        a=np.asarray(Image.open(f).convert('RGB')).astype(float); return q,a[...,0]*256+a[...,1]+a[...,2]/256-32768
    T=dict(ThreadPoolExecutor(8).map(g,[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]))
    M=np.block([[T[x,y] for x in range(x0,x1+1)] for y in range(y0,y1+1)])
    n=int(2*half/step)+1; u=np.linspace(-half,half,n); px=(X-x0)*256+u/mpp-.5; py=(Y-y0)*256+u/mpp-.5
    k=max(1,int(round(step/mpp/1.2))); 
    if k>1:
        c=np.ones(k)/k; M=np.apply_along_axis(lambda v:np.convolve(v,c,'same'),0,M); M=np.apply_along_axis(lambda v:np.convolve(v,c,'same'),1,M)
    ix=np.clip(px.astype(int),0,M.shape[1]-2); iy=np.clip(py.astype(int),0,M.shape[0]-2); fx=(px-ix)[None];fy=(py-iy)[:,None]
    a=M[np.ix_(iy,ix)];b=M[np.ix_(iy,ix+1)];c=M[np.ix_(iy+1,ix)];d=M[np.ix_(iy+1,ix+1)]
    return (a*(1-fx)+b*fx)*(1-fy)+(c*(1-fx)+d*fx)*fy
if __name__=='__main__': # 구례 분지 가운데(북위 35.205, 동경 127.465)에서 사방 16 km, 62.5 m 간격
    H=grid(35.205,127.465,16000,62.5); v=np.clip((H+100)*20,0,65535).round().astype('uint16')
    out=sys.argv[1]; Image.fromarray(np.dstack([v>>8,v&255,np.zeros_like(v)]).astype('uint8')).save(out,optimize=True); print(H.shape,H.min(),H.max(),os.path.getsize(out))

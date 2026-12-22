import sys, cv2, numpy as np; HOUSE={'marchfolk':'#c18a2c','durn':'#96302a','sylren':'#35694a','tidekin':'#3b5f9c','orrok':'#5f4480'}
d,o,w,cols=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]); T=[]
for n in sys.argv[5:]:
    im=cv2.imread(f'{d}/{n}.png',-1)
    if im is None: im=np.zeros((w*5//4,w,4),np.uint8); m=im[...,0]
    else: m=cv2.imread(f'{d}/{n}-m.png',0)
    im=cv2.resize(im,(w,w*5//4),interpolation=cv2.INTER_AREA).astype(np.float32)/255; m=cv2.resize(m,(w,w*5//4),interpolation=cv2.INTER_AREA)[...,None]/255.; h=HOUSE[n.split('-')[0]]; c=np.array([int(h[i:i+2],16)/255 for i in (5,3,1)]); rgb=im[...,:3]*(1-m)+im[...,:3]*c*m; a=im[...,3:]; f=rgb*a+np.array([.13,.16,.19])*(1-a); f=(np.clip(f,0,1)*255).astype(np.uint8).copy(); cv2.putText(f,n,(4,14),0,.38,(200,200,200),1,cv2.LINE_AA); T.append(f)
while len(T)%cols: T.append(np.zeros_like(T[0]))
cv2.imwrite(o,np.vstack([np.hstack(T[i:i+cols]) for i in range(0,len(T),cols)]))

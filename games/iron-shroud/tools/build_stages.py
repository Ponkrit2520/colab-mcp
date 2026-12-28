"""Crop the front half of each Poly Haven (CC0) panorama. Usage: build_stages.py SRCDIR OUTDIR NAME"""
import sys, numpy as np, cv2
S=dict(skyline=('shanghai_bund',.61,(1.05,.95,1.1),1.15),ash=('burnt_warehouse',.44,(.95,.92,.95),1.02),platform=('metro_vijzelgracht',.315,(.86,.98,1.02),1.15),arches=('rostock_arches',.46,(1.02,.95,.9),1.25),roof=('rooftop_night',.5,(1.05,.95,1.08),1.1))
src,out,n=sys.argv[1:]; f,yaw,tint,g=S[n]
im=cv2.imread(f'{src}/{f}.jpg'); h,w=im.shape[:2]
im=np.roll(im,int((.5-yaw)*w),1)[int(h*(90-55)/180):int(h*(90+62)/180),w//4:3*w//4]
im=cv2.resize(im,(2560,round(2560*117/180)),interpolation=cv2.INTER_AREA).astype(np.float32)/255
im=im**g*np.array(tint[::-1],np.float32)
cv2.imwrite(f'{out}/stage_{n}.jpg',(im.clip(0,1)*255).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,80])

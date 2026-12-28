"""Cut each fighter render into riggable layers. Usage: build_fighters.py WORKDIR OUTDIR
WORKDIR holds sN.png (render) and mN.png (alpha matte)."""
import sys, json, numpy as np, cv2
from scipy import ndimage as nd
from PIL import Image
W,O=sys.argv[1],sys.argv[2]; S=.62; rng=np.random.default_rng(4)
LEGS={1:dict(poly=[(690,800),(745,738),(778,790),(799,860),(802,960),(795,1040),(808,1060),(808,1110),(797,1190),(792,1240),(780,1290),(782,1370),(787,1400),(820,1413),(826,1450),(832,1480),(856,1520),(900,1540),(918,1580),(916,1612),(850,1616),(770,1605),(735,1572),(695,1592),(624,1588),(621,1536),(646,1522),(641,1465),(674,1445),(641,1405),(641,1366),(660,1350),(651,1290),(624,1270),(616,1200),(636,1135),(654,1120),(648,1080),(652,1050),(637,1000),(624,920),(622,885),(690,865)],hip=(728,815),knee=(728,1105),ankle=(712,1460),toe=(880,1575),sole=1606),
 3:dict(poly=[(735,805),(762,828),(797,918),(797,1000),(783,1060),(800,1093),(800,1150),(787,1200),(777,1240),(774,1280),(762,1320),(757,1400),(770,1450),(793,1458),(799,1500),(839,1558),(885,1578),(903,1620),(900,1649),(800,1649),(715,1640),(690,1624),(620,1630),(588,1606),(605,1586),(645,1578),(611,1540),(616,1496),(646,1488),(611,1440),(621,1400),(651,1392),(647,1310),(616,1280),(604,1230),(616,1198),(641,1168),(636,1120),(638,1060),(634,1000),(638,935),(690,930),(715,885)],hip=(733,870),knee=(715,1140),ankle=(700,1480),toe=(870,1610),sole=1640),
 4:dict(poly=[(390,803),(440,775),(470,850),(545,862),(553,900),(532,990),(524,1040),(522,1080),(552,1108),(560,1150),(555,1180),(568,1190),(558,1240),(538,1290),(515,1330),(518,1380),(508,1398),(534,1408),(539,1450),(514,1500),(544,1508),(549,1545),(564,1570),(560,1594),(430,1594),(428,1574),(405,1605),(268,1616),(258,1573),(316,1552),(356,1498),(361,1460),(361,1408),(391,1392),(397,1360),(397,1220),(392,1160),(380,1100),(389,1050),(392,1020),(382,960),(382,860)],hip=(455,835),knee=(460,1110),ankle=(455,1440),toe=(300,1580),sole=1600),
 5:dict(poly=[(735,840),(778,835),(803,900),(817,1000),(803,1070),(820,1098),(820,1170),(798,1230),(785,1250),(778,1330),(768,1400),(778,1420),(803,1448),(814,1490),(854,1548),(914,1588),(939,1608),(934,1639),(760,1641),(720,1625),(620,1636),(588,1617),(636,1586),(651,1586),(586,1560),(586,1516),(626,1516),(636,1490),(601,1430),(611,1401),(646,1396),(631,1340),(611,1290),(596,1230),(616,1188),(651,1158),(647,1080),(647,962),(735,942)],hip=(745,890),knee=(730,1115),ankle=(705,1490),toe=(900,1605),sole=1635)}
F={ # rem: legs to take out, hands: arms to paint out, front: drawn over the legs
 1:dict(rem=[(500,725),(560,740),(640,870),(700,870),(725,760),(750,740),(802,860),(806,1050),(814,1060),(812,1180),(798,1240),(788,1400),(832,1420),(930,1560),(930,1645),(480,1685),(325,1685),(335,1440),(392,1300),(374,1230),(396,1125),(426,1080),(436,960),(448,915),(448,830),(475,795)],hem=1195,
  hands=[[(748,590),(792,590),(840,700),(856,785),(880,840),(876,908),(815,915),(796,880),(800,800),(765,700),(745,660)]],
  front=[(540,250),(700,250),(745,400),(750,560),(740,700),(725,762),(722,830),(690,872),(645,862),(628,780),(600,740),(520,700),(530,600)],
  neck=(625,300),shN=(560,455),shF=(730,440),hipN=(610,800),hipF=(712,800),pel=(660,790),leg=1,flip=0),
 2:dict(rem=[(385,890),(430,862),(537,797),(610,834),(675,895),(695,960),(698,1080),(722,1110),(752,1150),(757,1250),(770,1390),(800,1640),(600,1665),(560,1610),(285,1615),(285,1530),(385,1440),(402,1300),(396,1150),(380,1000)],hem=1200,hands=[],
  front=[(440,300),(700,300),(700,700),(672,888),(610,828),(537,790),(430,857),(390,890),(360,870),(400,500)],
  neck=(560,390),shN=(650,470),shF=(450,450),hipN=(600,830),hipF=(480,830),pel=(540,820),leg=4,flip=1),
 3:dict(rem=[(640,925),(715,900),(738,800),(768,822),(803,915),(804,1000),(806,1090),(794,1200),(782,1300),(776,1440),(804,1458),(915,1600),(915,1665),(570,1705),(370,1705),(378,1500),(425,1410),(455,1330),(462,1300),(486,1200),(512,1090),(545,1067),(606,945),(606,860)],hem=1310,
  hands=[[(745,725),(790,780),(845,900),(842,985),(790,985),(798,900),(760,800),(742,770)]],
  front=[(470,420),(760,430),(752,700),(742,800),(715,900),(650,927),(620,930),(545,1072),(500,1000),(470,700)],
  neck=(650,420),shN=(600,510),shF=(735,510),hipN=(640,870),hipF=(725,865),pel=(682,850),leg=3,flip=0),
 4:dict(rem=[(500,865),(470,800),(440,745),(398,740),(380,800),(379,1000),(374,1100),(390,1200),(388,1390),(350,1418),(345,1480),(250,1565),(250,1625),(560,1605),(630,1675),(825,1675),(835,1440),(800,1380),(806,1180),(786,1105),(735,1075),(727,1000),(730,900),(705,780),(640,735),(590,730),(560,790),(545,865)],hem=1330,
  hands=[[(385,600),(432,640),(400,790),(388,930),(315,940),(312,850),(345,780)],[(700,730),(780,730),(790,900),(750,925),(675,915),(675,850)]],
  front=[(440,300),(590,300),(600,600),(640,660),(700,690),(640,740),(590,740),(560,790),(545,862),(500,864),(470,800),(440,744),(425,690)],
  neck=(540,330),shN=(590,460),shF=(455,440),hipN=(610,820),hipF=(462,820),pel=(510,800),leg=4,flip=1),
 5:dict(rem=[(595,1002),(680,969),(770,943),(765,850),(782,836),(816,900),(819,1060),(829,1100),(826,1180),(793,1260),(784,1400),(820,1450),(950,1600),(950,1655),(620,1690),(335,1690),(340,1560),(365,1400),(408,1272),(500,1182),(590,1062)],hem=1190,hands=[],
  front=[(440,380),(720,400),(745,700),(768,940),(680,965),(640,966),(598,1000),(450,950),(420,700)],
  neck=(645,350),shN=(640,480),shF=(715,460),hipN=(665,890),hipF=(740,885),pel=(705,880),leg=5,flip=0)}
def pm(poly,f=1.2):
    m=np.zeros((1728,1152),np.uint8); cv2.fillPoly(m,[np.array(poly,np.int32)],255,cv2.LINE_AA)
    return cv2.GaussianBlur(m,(0,0),f).astype(np.float32)/255
def load(i):
    rgb=np.asarray(Image.open(f'{W}/s{i}.png').convert('RGB')).astype(np.float32)
    a=np.asarray(Image.open(f'{W}/m{i}.png').convert('L')).astype(np.float32)/255
    solid=nd.binary_closing(a>.35,iterations=4)
    core=nd.binary_erosion(solid,iterations=5); a=np.where(core,1,a)
    a=np.clip((a-.12)/.8,0,1)
    # pull edge colour from inside so no pale studio halo remains
    ins=nd.binary_erosion(a>.95,iterations=2); idx=nd.distance_transform_edt(~ins,return_distances=False,return_indices=True)
    rgb=np.where((a<.97)[...,None]|((~ins)&(a>0))[...,None],rgb[idx[0],idx[1]],rgb)
    return rgb,a
def grade(rgb,g=.8,k=1.08): return np.clip(((rgb/255)**g)*255*k,0,255)
def save(rgb,a,name,flip,meta):
    im=np.dstack([rgb,a*255]).clip(0,255).astype(np.uint8)
    ys,xs=np.where(a>.02); x0,x1,y0,y1=xs.min()-6,xs.max()+7,ys.min()-6,ys.max()+7
    x0=max(x0,0);y0=max(y0,0);x1=min(x1,a.shape[1]);y1=min(y1,a.shape[0])
    p=Image.fromarray(im[y0:y1,x0:x1]); w,h=p.size
    if flip: p=p.transpose(Image.FLIP_LEFT_RIGHT); x0,x1=1152-x1,1152-x0
    p.resize((round(w*S),round(h*S)),Image.LANCZOS).save(f'{O}/{name}.webp',quality=86,method=6)
    meta['box']=[int(x0),int(y0),int(x1),int(y1)]
def fill(rgb,a,m,hem=None,dark=.5):
    """replace masked area with shaded cloth interpolated across each row"""
    out=rgb.copy(); al=a.copy(); M=m>.03
    x=np.arange(1152); fold=.82+.18*np.sin(x/17+np.sin(x/41)*2)
    base=cv2.GaussianBlur(rgb,(0,0),5)
    ys=np.where(M.any(1))[0]; XS=[np.where(M[y])[0] for y in ys]
    def side(right):
        c=np.full((len(ys),3),np.nan); ok=np.zeros(len(ys))
        for n,(y,xs) in enumerate(zip(ys,XS)):
            q=min(xs[-1]+10,1151) if right else max(xs[0]-10,0)
            if a[y,q]>.9: c[n]=base[y,q]; ok[n]=1
        g=np.where(ok>0)[0]
        if len(g)==0: return None,ok
        c=np.stack([np.interp(np.arange(len(ys)),g,c[g,k]) for k in range(3)],1)
        return nd.gaussian_filter1d(c,28,axis=0,mode='nearest'),ok
    (cL,okL),(cR,okR)=side(0),side(1)
    if cL is None: cL=cR
    if cR is None: cR=cL
    for n,(y,xs) in enumerate(zip(ys,XS)):
        l,r=xs[0]-10,xs[-1]+10; t=(xs-l)/(r-l+1e-6); c=cL[n]*(1-t)[:,None]+cR[n]*t[:,None]
        edge=np.clip(np.minimum(xs-xs[0],xs[-1]-xs)/70,0,1)
        c=c*(1-(1-dark)*edge)[:,None]*(fold[xs]*edge+1-edge)[:,None]
        out[y,xs]=c
        if hem is None: al[y,xs]=np.maximum(al[y,xs],okL[n]*okR[n])
        else: al[y,xs]=(y<hem+42*np.abs(((xs/63)%2)-1)+9*np.sin(xs/9)).astype(np.float32)
    k=m[...,None]; return rgb*(1-k)+out*k, (a*(1-m)+cv2.GaussianBlur(al,(0,0),1)*m if hem else al)
def crimson(rgb,cape):
    l=rgb.mean(-1,keepdims=True)/255; w=(np.clip((l-.3)/.18,0,1)*cape[...,None])
    red=np.dstack([l[...,0]**1.15*236,l[...,0]**2.2*70,l[...,0]**2.1*66]); rgb=rgb*(1-w)+red*w
    g=np.clip((rgb[...,1]-rgb[...,0]-18)/40,0,1)[...,None]
    hot=np.dstack([rgb[...,1]*1.15,rgb[...,1]*.36,rgb[...,1]*.2]); return rgb*(1-g)+hot*g
J={}
def pt(p,f): return [1152-p[0] if f else p[0],p[1]]
def job(ni):
    name,i=ni
    f=F[i]; fl=f['flip']; rgb,a=load(i); rgb=grade(rgb,.8 if name!='abbot' else .9)
    R=pm(f['rem'],1.5); fr=pm(f['front'],2.5)
    if name=='cardinal':
        body=np.maximum(pm([(500,0),(700,0),(700,250),(738,400),(744,560),(764,600),(850,780),(880,910),(800,900),(806,1050),(815,1190),(790,1400),(930,1560),(930,1728),(325,1728),(335,1440),(378,1230),(440,960),(452,900),(500,720),(540,560),(556,420),(545,330),(528,262)],2),0)
        cape=np.clip(1-body+pm([(560,960),(640,960),(650,1210),(545,1240)],3),0,1)*(np.arange(1728)[:,None]>225); rgb=crimson(rgb,cape)
    full={}; save(rgb,a,name+'_full',fl,full)
    b,al=rgb,a
    for h in f['hands']: b,al=fill(b,al,pm(h,2),None,.6)
    front_rgb=b.copy(); front_a=al*fr
    b,al=fill(b,al,R,f['hem'],.3)
    m={'body':{},'front':{}}
    save(b,al,name+'_body',fl,m['body']); save(front_rgb,front_a,name+'_front',fl,m['front'])
    L=LEGS[f['leg']]; lr,la=load(f['leg']); lr=grade(lr,.74)
    if name=='cardinal': lr=crimson(lr,np.zeros(la.shape))
    m['leg']={}; lf=1 if f['leg']==4 else 0; save(lr,la*pm(L['poly'],1),name+'_leg',lf,m['leg'])
    for k in('hip','knee','ankle','toe'): m['leg'][k]=pt(L[k],lf)
    m['leg']['sole']=L['sole']
    for k in('neck','shN','shF','hipN','hipF','pel'): m[k]=pt(f[k],fl)
    ys=np.where(a.max(1)>.5)[0]; m['top']=int(ys.min()); return name,m
# shared arm, laid along +x. Forearm and fist from render 1, upper arm from the thigh plate of render 4
def limb(i,poly,p0,p1,scale,name,g,flipy=False):
    rgb,a=load(i); rgb=grade(rgb,g,1.12); a=a*pm(poly,1); ang=np.degrees(np.arctan2(p1[1]-p0[1],p1[0]-p0[0]))
    L=np.hypot(p1[0]-p0[0],p1[1]-p0[1])*scale; M=cv2.getRotationMatrix2D(p0,ang,scale); M[0,2]+=80-p0[0]; M[1,2]+=130-p0[1]
    im=cv2.warpAffine(np.dstack([rgb,a*255]),M,(int(L)+190,260),flags=cv2.INTER_AREA if scale<1 else cv2.INTER_CUBIC).clip(0,255).astype(np.uint8)
    if flipy: im=im[::-1]
    Image.fromarray(im).save(f'{O}/{name}.webp',quality=88,method=6); J[name]=dict(w=im.shape[1],h=260,ox=80,oy=130,len=float(L))
limb(1,[(750,628),(768,606),(794,640),(816,690),(839,760),(851,788),(873,833),(875,896),(852,911),(810,904),(799,870),(808,820),(801,797),(771,740),(752,690)],(770,640),(842,890),.72,'fore',.62,True)
limb(4,[(566,830),(580,798),(612,757),(652,778),(692,830),(702,900),(718,1040),(702,1068),(660,1012),(608,1000),(588,940)],(622,800),(690,1050),.62,'upper',.8)
from multiprocessing import Pool
with Pool(3) as p: J.update(p.map(job,dict(abbot=1,cardinal=1,xiu=2,moth=3,aster=4,kestrel=5).items()))
json.dump(J,open(f'{O}/rig.json','w'),separators=(',',':')); 

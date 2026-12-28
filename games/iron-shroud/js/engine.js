// WebGL2 renderer: panorama projected on ground and dome, skinned fighters, particles.
const K=.00128, TS=.62, lerp=(a,b,t)=>a+(b-a)*t, clamp=(v,a,b)=>v<a?a:v>b?b:v, sm=(a,b,v)=>{v=clamp((v-a)/(b-a),0,1);return v*v*(3-2*v)};
const hash=n=>{const s=Math.sin(n*127.1+31.7)*43758.5453;return s-Math.floor(s)};
const GFX={
  cam:{x:0,y:1.2,D:4,f:2,shake:0,roll:0}, dim:0, t:0, tex:{}, W:1,H:1,
  init(cv){
    this.cv=cv; const gl=this.gl=cv.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'}); if(!gl)return false;
    const V='#version 300 es\nprecision highp float;';
    this.pBg=this.prog(V+'in vec2 p;out vec2 n;void main(){n=p;gl_Position=vec4(p,0,1);}',V+`in vec2 n;out vec4 o;uniform sampler2D T;uniform vec3 C;uniform vec4 Q;uniform float dim,D0,t;
      void main(){float R=Q.x,asp=Q.y,f=Q.z,ro=Q.w;vec2 m=mat2(cos(ro),sin(ro),-sin(ro),cos(ro))*vec2(n.x*asp,n.y);
      vec3 d=normalize(vec3(m/f,-1.)),O=vec3(0,1.6,D0),P;vec3 q=C-O;float b=dot(q,d),c=dot(q,q)-R*R,h=-b+sqrt(max(b*b-c,0.));
      if(d.y<0.){float g=-C.y/d.y;h=min(h,g);}P=normalize(C+d*h-O);
      vec2 uv=vec2(.5+atan(P.x,-P.z)/3.14159265,(.9599-asin(P.y))/2.0420);
      vec3 c3=texture(T,uv).rgb;float l=dot(c3,vec3(.3,.6,.1));c3=mix(vec3(l),c3,1.06)*mix(1.,.1,dim);
      c3*=1.-.5*dot(n*vec2(.62,.5),n*vec2(.62,.5));o=vec4(c3*.96,1);}`);
    this.pF=this.prog(V+'in vec4 a;uniform vec4 C;uniform vec4 S;out vec2 u;out float wy;void main(){u=a.zw;wy=a.y;vec2 p=vec2(a.x,a.y*S.x);vec2 q=(p-C.xy)*C.z;float c=cos(S.y),s=sin(S.y);q=mat2(c,-s,s,c)*q;gl_Position=vec4(q.x/C.w,q.y,0,1);}',
      V+`in vec2 u;in float wy;out vec4 o;uniform sampler2D T;uniform vec3 L,Rm,G;uniform vec4 F;uniform vec4 E;uniform vec2 rd;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      void main(){vec4 c=texture(T,u);if(c.a<.01)discard;float al=F.y;vec3 k=c.rgb*L*F.z*(.62+.42*smoothstep(-.1,1.7,wy));
      float r=clamp(c.a-texture(T,u+rd).a,0.,1.);k+=Rm*r*.6*F.z*F.w;k=mix(k,c.a*mix(vec3(1),G,.35),F.x);
      if(E.x>0.){float q=ns(u*26.)*.6+ns(u*70.)*.4;float e=E.x*1.15-.05;if(q<e)discard;k+=G*smoothstep(.1,0.,q-e)*2.2*c.a;}
      if(E.y>0.){k=mix(k,G*c.a,E.y);}
      if(E.z>0.){float g=dot(k,vec3(.33));k=mix(k,vec3(g*.9),E.z);}
      o=vec4(k,c.a)*al;if(E.w>0.){o*=clamp(1.-wy/1.5,0.,1.);}}`);
    this.pP=this.prog(V+'in vec4 a;in vec4 c;in float k;uniform vec4 C;uniform vec4 S;out vec4 v;out vec2 u;flat out int K;void main(){v=c;u=a.zw;K=int(k+.5);vec2 q=(a.xy-C.xy)*C.z;float d=cos(S.y),s=sin(S.y);q=mat2(d,-s,s,d)*q;gl_Position=vec4(q.x/C.w,q.y,0,1);}',
      V+`in vec4 v;in vec2 u;flat in int K;out vec4 o;void main(){float r=length(u);if(K==0){float g=pow(max(1.-r,0.),2.2);o=vec4(v.rgb*v.a*g*(1.+2.*smoothstep(.45,0.,r)),0);}
      else if(K==1){float g=max(1.-abs(u.y),0.)*max(1.-abs(u.x),0.);o=vec4(v.rgb*v.a*g*2.,0);}
      else if(K==2){float g=smoothstep(1.,.75,r)*v.a;o=vec4(v.rgb*g,g);}
      else if(K==3){float g=smoothstep(.16,0.,abs(r-.82))*v.a;o=vec4(v.rgb*g,0);}
      else if(K==4){float g=pow(max(1.-r,0.),1.4)*v.a;o=vec4(v.rgb*g,g);}
      else{o=vec4(v.rgb*v.a*(.35+.65*u.x)*(1.-u.y*u.y),0);}}`);
    this.quad=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    const N=9000,ix=new Uint32Array(N*6);for(let i=0;i<N;i++)ix.set([0,1,2,2,1,3].map(v=>v+i*4),i*6);
    this.ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,ix,gl.STATIC_DRAW);
    this.vb=gl.createBuffer();this.pb=gl.createBuffer();this.pd=new Float32Array(N*4*9);this.pn=0;
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);return true;
  },
  prog(v,f){const gl=this.gl,p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(h));gl.attachShader(p,h)}
    gl.linkProgram(p);const u={},n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const a=gl.getActiveUniform(p,i).name;u[a]=gl.getUniformLocation(p,a)}
    const at={};for(const a of['p','a','c','k']){const l=gl.getAttribLocation(p,a);if(l>=0)at[a]=l}return{p,u,at}},
  async load(name,url,mip=true){ if(this.tex[name])return; const im=new Image();im.src=url;await im.decode();const gl=this.gl,t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);
    for(const[a,b]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,a,b);
    if(mip)gl.generateMipmap(gl.TEXTURE_2D);this.tex[name]={t,w:im.naturalWidth,h:im.naturalHeight}},
  drop(name){if(this.tex[name]){this.gl.deleteTexture(this.tex[name].t);delete this.tex[name]}},
  size(){const c=this.cv,d=Math.min(devicePixelRatio||1,2),w=Math.round(c.clientWidth*d),h=Math.round(c.clientHeight*d);if(w&&h&&(c.width!==w||c.height!==h)){c.width=w;c.height=h}this.W=c.width;this.H=c.height},
  get aspect(){return this.W/this.H},
  begin(stage){
    const gl=this.gl,c=this.cam,S=STAGES[stage];gl.viewport(0,0,this.W,this.H);
    const sx=c.shake?(Math.random()-.5)*c.shake:0,sy=c.shake?(Math.random()-.5)*c.shake:0;
    this.C=[c.x+sx,c.y+sy,c.f/c.D,this.aspect];this.S=S;
    const p=this.pBg;gl.useProgram(p.p);gl.bindTexture(gl.TEXTURE_2D,this.tex['stage_'+stage].t);
    gl.uniform3f(p.u.C,c.x+sx,c.y+sy,c.D);gl.uniform4f(p.u.Q,S.R,this.aspect,c.f,c.roll);gl.uniform1f(p.u.dim,this.dim);gl.uniform1f(p.u.D0,4);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.quad);this.attr(p,{p:[2,0]},8);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  },
  attr(p,m,st){const gl=this.gl;for(let i=0;i<3;i++)gl.disableVertexAttribArray(i);for(const k in m){const l=p.at[k];if(l==null)continue;gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,m[k][0],gl.FLOAT,false,st,m[k][1])}},
  // o: bright, alpha, flash, dissolve, solid, grey, reflect
  mesh(tex,data,cells,o){const gl=this.gl,p=this.pF,S=this.S,T=this.tex[tex];if(!T)return;gl.useProgram(p.p);gl.bindTexture(gl.TEXTURE_2D,T.t);
    gl.uniform4f(p.u.C,this.C[0],this.C[1],this.C[2],this.C[3]);gl.uniform4f(p.u.S,o.reflect?-1:1,this.cam.roll,0,0);
    const d=1-this.dim*.25,L=S.light;gl.uniform3f(p.u.L,L[0]*d,L[1]*d,L[2]*d);gl.uniform3fv(p.u.Rm,S.rim);gl.uniform3fv(p.u.G,o.glow);
    gl.uniform4f(p.u.F,o.flash||0,o.alpha??1,o.bright??1,o.rim??1);gl.uniform4f(p.u.E,o.dissolve||0,o.solid||0,o.grey||0,o.reflect?1:0);
    gl.uniform2f(p.u.rd,(o.dir||1)*-5/T.w,-4/T.h);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.vb);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.ib);this.attr(p,{a:[4,0]},16);
    gl.drawElements(gl.TRIANGLES,cells*6,gl.UNSIGNED_INT,0)},
  // sprite batch
  q(pts,c,a,kind){if(this.pn>8800)return;let i=this.pn++*36;const d=this.pd,uv=[-1,-1,1,-1,-1,1,1,1];for(let k=0;k<4;k++){d[i++]=pts[k*2];d[i++]=pts[k*2+1];d[i++]=uv[k*2];d[i++]=uv[k*2+1];d[i++]=c[0];d[i++]=c[1];d[i++]=c[2];d[i++]=a;d[i++]=kind}},
  dot(x,y,r,c,a,kind=0,ry=r){this.q([x-r,y-ry,x+r,y-ry,x-r,y+ry,x+r,y+ry],c,a,kind)},
  line(x0,y0,x1,y1,w,c,a){const dx=x1-x0,dy=y1-y0,l=Math.hypot(dx,dy)||1,nx=-dy/l*w,ny=dx/l*w;this.q([x0-nx,y0-ny,x1-nx,y1-ny,x0+nx,y0+ny,x1+nx,y1+ny],c,a,1)},
  bolt(x0,y0,x1,y1,w,c,a,j=.12){let px=x0,py=y0;const n=9;for(let i=1;i<=n;i++){const t=i/n,e=i<n?1:0,x=lerp(x0,x1,t)+(Math.random()-.5)*2*j*e,y=lerp(y0,y1,t)+(Math.random()-.5)*j*e;this.line(px,py,x,y,w*3.4,c,a*.5);this.line(px,py,x,y,w,[1,1,1],a);px=x;py=y}},
  flush(){if(!this.pn)return;const gl=this.gl,p=this.pP;gl.useProgram(p.p);gl.uniform4f(p.u.C,...this.C);gl.uniform4f(p.u.S,1,this.cam.roll,0,0);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.pb);gl.bufferData(gl.ARRAY_BUFFER,this.pd.subarray(0,this.pn*36),gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.ib);
    this.attr(p,{a:[4,0],c:[4,16],k:[1,32]},36);gl.drawElements(gl.TRIANGLES,this.pn*6,gl.UNSIGNED_INT,0);this.pn=0}
};

// ---- rig ----
let RIG;
const rot=(x,y,a)=>{const c=Math.cos(a),s=Math.sin(a);return[x*c-y*s,x*s+y*c]};
function ik(ax,ay,tx,ty,l1,l2,bend){let dx=tx-ax,dy=ty-ay,d=Math.hypot(dx,dy)||1e-4;const m=(l1+l2)*.998;if(d>m){dx*=m/d;dy*=m/d;d=m}const mn=Math.abs(l1-l2)+.02;if(d<mn){dx*=mn/d;dy*=mn/d;d=mn}
  const a=Math.atan2(dy,dx),b=Math.acos(clamp((l1*l1+d*d-l2*l2)/(2*l1*d),-1,1))*bend,t=a+b;const jx=ax+Math.cos(t)*l1,jy=ay+Math.sin(t)*l1;return{a1:t,a2:Math.atan2(ay+dy-jy,ax+dx-jx),jx,jy,ex:ax+dx,ey:ay+dy}}
function grid(box,nx,ny){const v=[];const[x0,y0,x1,y1]=box;for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)for(const[a,b]of[[0,0],[1,0],[0,1],[1,1]]){const u=(i+a)/nx,w=(j+b)/ny;v.push(lerp(x0,x1,u),lerp(y0,y1,w),u,w)}return new Float32Array(v)}
class Rig{
  constructor(id){this.id=id;const m=this.m=RIG[id],g=m.leg;this.mesh={body:grid(m.body.box,15,24),front:grid(m.front.box,6,12),leg:grid(g.box,5,26)};
    this.out={body:new Float32Array(this.mesh.body.length),front:new Float32Array(this.mesh.front.length),legN:new Float32Array(this.mesh.leg.length),legF:new Float32Array(this.mesh.leg.length),
      armN:[new Float32Array(16),new Float32Array(16)],armF:[new Float32Array(16),new Float32Array(16)]};
    this.Hr=(g.sole-g.hip[1]+(m.hipF[1]-m.pel[1]))*K;this.ankH=(g.sole-g.ankle[1])*K;
    const v=(a,b)=>[(b[0]-a[0])*K,-(b[1]-a[1])*K];this.b1=v(g.hip,g.knee);this.b2=v(g.knee,g.ankle);this.b3=v(g.ankle,g.toe);
    this.l1=Math.hypot(...this.b1);this.l2=Math.hypot(...this.b2);this.r1=Math.atan2(this.b1[1],this.b1[0]);this.r2=Math.atan2(this.b2[1],this.b2[0]);
    this.AS=K/TS*1.1;this.u=RIG.upper.len*this.AS;this.f=RIG.fore.len*this.AS;
    this.loc=p=>[(p[0]-m.pel[0])*K,-(p[1]-m.pel[1])*K];this.neck=this.loc(m.neck);this.shY=this.loc(m.shN)[1];
    this.cx=this.neck[0]*.6; this.tip={}}
  // body point (local metres from pelvis) -> deformed local
  bend(x,y,p,c,cloth){
    let ox=x,oy=y;const s=sm(-.05,.42,y);[x,y]=rot(x,y,-p.lean*s);
    const h=sm(this.neck[1]-.03,this.neck[1]+.14,oy);if(h>0){const n=rot(this.neck[0],this.neck[1],-p.lean);const q=rot(x-n[0],y-n[1],-p.head*h);x=n[0]+q[0];y=n[1]+q[1]}
    if(cloth){const d=clamp((this.shY-.05-oy)/1.05,0,1.3),w=Math.max(sm(.14,.42,Math.abs(ox-this.cx)),sm(-.1,-.3,oy))*sm(0,.25,d);
      const fl=(Math.sin(c.t*2.6+oy*4+ox*3)*.022+Math.sin(c.t*4.3+ox*9-oy*3)*.012)*(1+c.wind);
      x+=w*Math.pow(d,1.5)*(c.sx+fl*2.2)+w*d*p.lean*.1; y+=w*d*(c.sy+Math.abs(c.sx)*.32+fl*.5)+w*d*clamp(-p.y-.1,0,.4)*.75;
      x+=w*d*clamp(-p.y-.1,0,.4)*.5*Math.sign(ox-this.cx)}
    return[x,y]}
  build(f){ // f: x,y,dir,p(pose),cloth,shard
    const p=f.p,m=this.m,o=this.out,cr=Math.cos(p.rot),sr=Math.sin(p.rot),by=this.Hr+p.y+f.y,dir=f.dir,bx=f.x+p.x*dir,sh=f.shard;
    const W=(x,y)=>[bx+(x*cr-y*sr)*dir,by+x*sr+y*cr];
    const put=(src,dst,fn,seed)=>{for(let i=0;i<src.length;i+=16){const cx=(src[i]+src[i+12])/2;let hx=0,hy=0,ca=1,sa=0,mx=0,my=0;const pts=[];
        for(let k=0;k<4;k++){const q=fn(src[i+k*4],src[i+k*4+1]);const w=W(q[0],q[1]);if(!sh&&w[1]<.025)w[1]=.025+(w[1]-.025)*.04;pts.push(w);mx+=w[0]/4;my+=w[1]/4}
        if(sh){const r=hash(i+seed),r2=hash(i*1.7+seed+9),r3=hash(i*2.3+seed+4);let t=sh.t/60;
          if(sh.mode==='slice'){const top=my-f.y>1.02+(mx-f.x)*.55*dir;if(top){hx=-dir*Math.min(t*.55,1.1)*.8;hy=-Math.min(t*t*1.1,1.05);const a=Math.min(t*.5,1.35)*dir;for(const w of pts){const q=rot(w[0]-f.x,w[1]-1,a);w[0]=q[0]+f.x+hx;w[1]=Math.max(q[1]+1+hy,.03)}}else{const c=Math.max(0,t-.7);for(const w of pts)w[1]=Math.max(.03,w[1]*(1-Math.min(c*c*.8,.55)))}}
          else{let vx,vy,dl=0;if(sh.mode==='burst'){vx=(mx-f.x)*4.2+(r-.5)*3;vy=2.6+r2*6.5}else if(sh.mode==='crumble'){dl=(my/2.1)*-.9+.95+r*.3;vx=(r-.5)*1.3;vy=.2}else{vx=(mx-f.x)*3+(r-.5)*7;vy=1+r2*8}
            const tt=Math.max(0,t-dl);hx=vx*Math.min(tt,1.5)*.8;hy=vy*tt-6.2*tt*tt;const a=(r3-.5)*14*Math.min(tt,1.1);ca=Math.cos(a);sa=Math.sin(a);const s=1-Math.min(.35,tt*.4);
            const ny=Math.max(my+hy,.03+r*.03);for(const w of pts){const dx=(w[0]-mx)*s,dy=(w[1]-my)*s;w[0]=mx+hx+dx*ca-dy*sa;w[1]=ny+dx*sa+dy*ca}}}
        for(let k=0;k<4;k++){dst[i+k*4]=pts[k][0];dst[i+k*4+1]=pts[k][1];dst[i+k*4+2]=src[i+k*4+2];dst[i+k*4+3]=src[i+k*4+3]}}};
    const L=this.loc,cl=f.cloth;const bf=(x,y)=>{const q=L([x,y]);return this.bend(q[0],q[1],p,cl,true)};
    put(this.mesh.body,o.body,bf,1);put(this.mesh.front,o.front,bf,2);
    const g=m.leg;const leg=(hip,ft,dst,seed)=>{const h=L(hip),k=ik(h[0],h[1],ft[0],ft[1]-this.Hr-p.y+this.ankH,this.l1,this.l2,1);const a1=k.a1-this.r1,a2=k.a2-this.r2,a3=ft[2];
      put(this.mesh.leg,dst,(x,y)=>{const e=[(x-g.hip[0])*K,-(y-g.hip[1])*K];const A=rot(e[0],e[1],a1);const B=rot(e[0]-this.b1[0],e[1]-this.b1[1],a2);const C=rot(e[0]-this.b1[0]-this.b2[0],e[1]-this.b1[1]-this.b2[1],a3);
        const w=sm(g.knee[1]-55,g.knee[1]+45,y),z=sm(g.ankle[1]-34,g.ankle[1]+26,y);let X=lerp(h[0]+A[0],k.jx+B[0],w),Y=lerp(h[1]+A[1],k.jy+B[1],w);return[lerp(X,k.ex+C[0],z),lerp(Y,k.ey+C[1],z)]},seed);
      const t=rot(this.b3[0]*.7,this.b3[1]*.4,a3);return W(k.ex+t[0],k.ey+t[1])};
    this.tip.fN=leg(m.hipN,p.fN,o.legN,3);this.tip.fF=leg(m.hipF,p.fF,o.legF,4);
    const arm=(s,h,dst)=>{const q=L(s),a=this.bend(q[0],q[1],p,cl,false),k=ik(a[0],a[1],a[0]+h[0],a[1]+h[1],this.u,this.f,-1);
      const lay=(R,x,y,an,d,seed)=>{const src=[];for(const[u,w]of[[0,0],[1,0],[0,1],[1,1]])src.push(u*R.w,w*R.h,u,w);put(new Float32Array(src),d,(px,py)=>{const e=rot((px-R.ox)*this.AS,-(py-R.oy)*this.AS,an);return[x+e[0],y+e[1]]},seed)};
      lay(RIG.upper,a[0],a[1],k.a1,dst[0],5+seedOf(h));lay(RIG.fore,k.jx,k.jy,k.a2,dst[1],7+seedOf(h));return W(k.ex,k.ey)};
    const seedOf=h=>h===p.hN?0:11;
    this.tip.hN=arm(m.shN,p.hN,o.armN);this.tip.hF=arm(m.shF,p.hF,o.armF);
    this.tip.head=W(...this.bend(this.neck[0]+.04,this.neck[1]+.2,p,cl,false));this.tip.chest=W(...this.bend(.03,.33,p,cl,false));
  }
  draw(o){const O=this.out,id=this.id,b=o.bright??1,far={...o,bright:b*.66};
    GFX.mesh(id+'_body',O.body,360,o);
    GFX.mesh('fore',O.armF[1],1,far);GFX.mesh('upper',O.armF[0],1,far);
    GFX.mesh(id+'_leg',O.legF,130,{...o,bright:b*.74});GFX.mesh(id+'_leg',O.legN,130,o);
    GFX.mesh(id+'_front',O.front,72,{...o,rim:0});
    GFX.mesh('fore',O.armN[1],1,o);GFX.mesh('upper',O.armN[0],1,o)}
}

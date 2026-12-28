// Fight simulation, AI, effects, camera. UI lives in ui.js.
const DT=1/60, GRAV=17, WALL=4.6;
const G={mode:'attract',f:[],shots:[],pillars:[],parts:[],round:1,timer:60,phase:'none',pt:0,stop:0,slow:1,frame:0,stage:'skyline',diff:1,flash:0};
const RIGS={};
const newIn=()=>({l:0,r:0,u:0,d:0,p:0,k:0,b:0,s:0,x:0,buf:{},last:{}});
const inputs=[newIn(),newIn()];
const press=(i,k)=>{inputs[i].buf[k]=8};

class Fighter{
  constructor(id,i){this.id=id;this.i=i;this.d=FIGHTERS[id];this.rig=new Rig(id);this.wins=0;this.meter=0;this.reset()}
  reset(){this.x=this.i?1.25:-1.25;this.y=0;this.vx=0;this.vy=0;this.dir=this.i?-1:1;this.max=Math.round(1000*this.d.hp);this.hp=this.max;this.ghostHp=this.max;this.st='idle';this.t=0;this.mv=null;this.stun=0;this.inv=0;
    this.p={...P0,fN:[...P0.fN],fF:[...P0.fF],hN:[...P0.hN],hF:[...P0.hF]};this.cloth={sx:0,sy:0,vx:0,vy:0,t:Math.random()*9,wind:.6};this.combo=0;this.flash=0;this.trail=[];this.gait=0;this.shard=null;this.dissolve=0;this.solid=0;this.grey=0;this.alpha=1;this.ghosts=[];this.scale=1;this.juggle=0;this.shotCd=0}
  get op(){return G.f[1-this.i]}
  get grounded(){return this.y<=0&&this.vy<=0}
  get free(){return['idle','walk','crouch','block'].includes(this.st)}
  set(st){this.st=st;this.t=0}
  attack(id){const m=MOVES[id];this.set('atk');this.mv=m;this.mid=id;this.hitN=0;this.hitF=-99;this.conn=0;this.trail=[];if(m.inv)this.inv=Math.max(this.inv,m.inv);if(!m.air)this.vx*=.3;SND.play(m.rank>=2?'cast':'whoosh',m.heavy?1.2:.8)}
  special(slot){const k=this.d.sp[slot][0];if(MOVES[k].shot&&(G.shots.some(s=>s.o===this)||this.shotCd>0))return false;this.attack(k);return true}
  choose(I){ // pick a move from buffered buttons, return true when one started
    const b=I.buf,fwd=this.dir>0?I.r:I.l,back=this.dir>0?I.l:I.r,use=k=>{if(b[k]>0){b[k]=0;return true}return false};
    const cur=this.st==='atk'?this.mv:null,rank=cur?cur.rank??1:-1;
    if(cur&&!(this.conn&&this.t>=cur.s&&this.t<cur.s+cur.a+9))return false;
    if((b.x>0||(b.s>0&&I.b))&&this.meter>=100&&rank<3){b.x=b.s=0;this.meter=0;this.attack('sup');G.stop=34;G.flashSup=this;SND.play('gong');UI.say(this.d.sup,900,'sup',this.i);return true}
    if(rank<2&&b.s>0){b.s=0;const slot=I.d?'d':fwd?'f':back?'b':'n';if(this.special(slot))return true}
    if(cur&&cur.next&&use('p')){this.attack(cur.next);return true}
    if(rank<0&&b.p>0&&(I.b||(fwd&&Math.abs(this.op.x-this.x)<.72))&&Math.abs(this.op.x-this.x)<1.05&&this.op.grounded){b.p=0;this.attack('throw');return true}
    if(rank<1&&use('p')){this.attack(I.d?'upper':fwd?'cross':'jab');return true}
    if(rank<1&&use('k')){this.attack(I.d?'sweep':fwd?'side':'kick');return true}
    return false}
  update(I){
    this.t++;this.cloth.t+=DT;if(this.inv>0)this.inv--;if(this.flash>0)this.flash-=.12;if(this.shotCd>0)this.shotCd--;
    const op=this.op,can=G.phase==='fight'||(G.phase==='finish'&&this!==G.loser),fwd=can&&(this.dir>0?I.r:I.l),back=can&&(this.dir>0?I.l:I.r);let tgt='idle',rate=.24;
    if(this.free||this.st==='walk'){if(Math.abs(op.x-this.x)>.05)this.dir=op.x>this.x?1:-1}
    switch(this.st){
      case'idle':case'walk':case'crouch':case'block':{
        if(!can){this.st='idle';this.vx*=.7;break}
        if(this.choose(I))break;
        if(I.buf.u>0){I.buf.u=0;this.set('jump');this.vy=7.1;this.vx=(fwd?3.1:back?-2.7:0)*this.dir*this.d.spd;this.y=.01;SND.play('cloth');FX.dust(this.x,4);break}
        if(I.b){this.st='block';this.low=I.d;this.vx*=.6;tgt=I.d?'cblock':'block';rate=.5}
        else if(I.d){this.st='crouch';this.vx*=.6;tgt='crouch';rate=.35}
        else if(fwd||back){this.st='walk';const v=(fwd?2.5:-1.9)*this.d.spd;this.vx=lerp(this.vx,v*this.dir,.35);const o=this.gait;this.gait+=v*DT*4.4;if(Math.floor(o/Math.PI)!==Math.floor(this.gait/Math.PI))SND.play('step')}
        else{this.st='idle';this.vx*=.7}break}
      case'jump':{tgt=this.t<26?'jump':'jump';rate=.3;if(can&&this.t>3){const b=I.buf;if(b.p>0){b.p=0;this.attack('airP')}else if(b.k>0){b.k=0;this.attack('airK')}}break}
      case'atk':{const m=this.mv,t=this.t;let k=m.keys[0];for(const q of m.keys)if(t>=q[0])k=q;tgt=k[1];rate=k[2];
        if(can&&this.choose(I))break;
        const act=t>=m.s&&t<m.s+m.a;
        if(m.step&&t<m.s+m.a)this.vx=lerp(this.vx,m.step*this.dir,.4);else if(m.dash&&act)this.vx=(this.conn&&!m.sup?m.dash*.35:m.dash)*this.dir;else if(m.diveKick){if(t===3){this.vy=7.4;this.y=.01;this.vx=1.2*this.dir}if(t===m.s){this.vy=-9;this.vx=7.4*this.dir}}else if(this.grounded&&!m.air)this.vx*=.8;
        if(m.hop&&t===m.s+2){this.vy=m.hop;this.y=.01;this.vx=1.4*this.dir}
        if(t===m.s){if(m.shot)FX.shoot(this,m.shot);if(m.pillar)G.pillars.push({o:this,x:clamp(op.x,-WALL,WALL),t:0,hit:0});if(m.tele){FX.puff(this,24);this.x=clamp(op.x+(op.x>this.x?1:-1)*.85,-WALL,WALL);this.dir=op.x>this.x?1:-1;this.vx=0;FX.puff(this,24);SND.play('tele')}if(m.quake){SND.play('thunder',.7);GFX.cam.shake=.14;for(let i=0;i<30;i++)FX.add({x:this.x+(Math.random()*3-.5)*this.dir,y:.05,vx:(Math.random()-.5)*2,vy:1+Math.random()*4,g:9,life:30,r:.05,c:this.d.glow,k:0})}}
        if(m.ghost&&act&&t%3===0)this.ghosts.push({a:.42,o:this.snap()});
        if(act)G.hits.push(this);
        if(m.lim&&t>=m.s-3&&t<m.s+m.a+3){const q=this.rig.tip[m.lim];if(q)this.trail.push([q[0],q[1]])}else if(this.trail.length)this.trail.shift();if(this.trail.length>9)this.trail.shift();
        if(t>=m.s+m.a+m.r&&(this.grounded||m.air||m.hop)){if(!this.grounded){this.st='jump'}else this.set(m.low?'crouch':'idle');this.mv=null;this.trail=[]}break}
      case'hit':tgt=this.pain;rate=.5;this.vx*=.88;if(this.t>=this.stun){this.set('idle');op.combo=0}break;
      case'bs':tgt=this.low?'cblock':'block';rate=.6;this.vx*=.85;if(this.t>=this.stun)this.set('idle');break;
      case'air':tgt='air';rate=.2;if(this.grounded&&this.t>4){this.set('down');this.vx*=.35;SND.play('land');FX.dust(this.x,12);GFX.cam.shake=Math.max(GFX.cam.shake,.07)}break;
      case'down':tgt='down';rate=.38;this.vx*=.86;if(this.t>(G.phase==='fight'?30:9e9)&&this.hp>0){this.set('getup');this.inv=30;op.combo=0;this.juggle=0}break;
      case'getup':tgt='getup';rate=.16;this.vx=0;if(this.t>22)this.set('idle');break;
      case'held':tgt='hitHi';rate=.4;break;
      case'dizzy':tgt='dizzy';rate=.14;this.vx=0;break;
      case'win':tgt='proud';rate=.09;this.vx*=.7;break;
      case'cine':tgt=this.cpose||'idle';rate=this.crate||.2;this.vx=0;break;
      case'stand':tgt='stand';rate=.12;this.vx=0;break}
    // move
    if(!this.held){this.x+=this.vx*DT;this.y+=this.vy*DT;if(this.y>0||this.vy>0)this.vy-=GRAV*DT*(this.st==='air'?.86:1);
      if(this.y<=0&&this.vy<=0){if(this.y<0&&(this.st==='jump'||(this.st==='atk'&&(this.mv.air||this.mv.diveKick)&&this.t>this.mv.s))){this.set('idle');this.mv=null;this.trail=[];SND.play('land',.35);FX.dust(this.x,5)}this.y=0;this.vy=0}}
    this.x=clamp(this.x,-WALL,WALL);
    this.animate(tgt,rate);
    const c=this.cloth,loc=this.vx*this.dir;c.vx+=((-loc*.085-this.p.lean*.06)-c.sx)*.07;c.vx*=.86;c.sx=clamp(c.sx+c.vx,-.75,.6);c.vy+=(clamp(-this.vy*.075,-.1,.5)-c.sy)*.09;c.vy*=.84;c.sy+=c.vy;c.wind=lerp(c.wind,.7+Math.abs(this.vx)*.5,.1);
    this.ghostHp=this.op.combo?this.ghostHp:Math.max(this.hp,this.ghostHp-9);for(const g of this.ghosts)g.a-=.028;this.ghosts=this.ghosts.filter(g=>g.a>0)}
  snap(){const o=this.rig.out,c=a=>a.slice();return{body:c(o.body),front:c(o.front),legN:c(o.legN),legF:c(o.legF),armN:o.armN.map(c),armF:o.armF.map(c)}}
  animate(name,r){const T=POSES[name],p=this.p,br=Math.sin(this.cloth.t*2.4);for(const k of['x','y','lean','head','rot'])p[k]=lerp(p[k],T[k],r);
    for(const k of['fN','fF','hN','hF'])for(let i=0;i<T[k].length;i++)p[k][i]=lerp(p[k][i],T[k][i],r);
    if(['idle','block','proud','stand'].includes(name)){p.y+=br*.0022;p.hN[1]+=br*.0022;p.hF[1]-=br*.0018;p.lean+=br*.0012}
    if(name==='dizzy'){p.lean+=Math.sin(this.cloth.t*2)*.03;p.x+=Math.sin(this.cloth.t*1.6)*.012}
    if(this.st==='walk'){const g=this.gait;const ft=a=>[Math.cos(a)*.36-.04,Math.max(0,-Math.sin(a))*.17,Math.sin(a)*-.35*(Math.sin(a)<0?1:0)];const A=ft(g+Math.PI),B=ft(g);for(let i=0;i<3;i++){p.fN[i]=lerp(p.fN[i],A[i],.5);p.fF[i]=lerp(p.fF[i],B[i],.5)}p.y+=Math.abs(Math.sin(g))*.006}
    if(this.y>0&&this.st==='air')p.rot+=.012}
  hurt(){const low=['crouch'].includes(this.st)||(this.st==='block'&&this.low)||(this.mv&&(this.mv.low));if(this.st==='air')return[-.5,.5,this.y+.1,this.y+1.6];return[-.3,.32,this.y,this.y+(low?1.3:1.95)]}
  take(m,from,o={}){ // returns 'hit' | 'block' | 'parry'
    const src=o.x??from.x,ds=src>this.x?1:-1;
    if(this.st==='atk'&&this.mv.parry&&this.t>=3&&this.t<27&&m.lvl!=='throw'&&G.phase==='fight'){this.set('idle');SND.play('block');SND.play('gong',.4);this.flash=.8;G.stop=14;this.inv=26;FX.ring(this.x+this.dir*.4,1.3,this.d.glow);from.meter=Math.max(0,from.meter-10);this.attack('upper');this.t=4;this.meter=Math.min(100,this.meter+18);UI.say('Turned',500,'small');if(!o.shot){from.set('hit');from.pain='hitHi';from.stun=26;from.mv=null}return'parry'}
    const guard=(this.st==='block'||this.st==='bs')&&!m.sup&&(m.lvl==='mid'||(m.lvl==='low'&&this.low)||(m.lvl==='over'&&!this.low));
    const push=(m.push||2)*-ds;
    if(guard){this.set('bs');this.stun=m.bs||12;this.vx=push*.8;const chip=Math.round(m.dmg*.1);this.hp=Math.max(1,this.hp-chip);this.meter=Math.min(100,this.meter+3);from.meter=Math.min(100,from.meter+3);SND.play('block');FX.sparks(this.x-ds*-.34,1.35,ds,9,[.8,.9,1]);G.stop=4;return'block'}
    from.combo++;this.juggle+=this.st==='air'?1:0;const cb=from.combo,scale=Math.max(.28,Math.pow(.88,cb-1))*from.d.pow*(o.raw?1:1);const dmg=Math.max(4,Math.round(m.dmg*scale));
    if(!G.train||this.i===0||true)this.hp=Math.max(0,this.hp-dmg);from.cdmg=(cb===1?0:from.cdmg||0)+dmg;
    from.meter=Math.min(100,from.meter+5+m.dmg*.05);this.meter=Math.min(100,this.meter+m.dmg*.06);
    this.flash=.34;this.mv=null;this.trail=[];this.dir=ds;this.vx=push;const vy=o.vy??m.vy;
    const hy=o.y??1.3;const big=m.heavy||m.dmg>=70;SND.play(big?'heavy':'hit');FX.sparks(lerp(this.x,src,.3),hy,-ds,big?26:14,from.d.glow);FX.oil(this.x,hy,-ds,big?12:5);FX.ring(lerp(this.x,src,.3),hy,from.d.glow,big?1:.6);
    G.stop=Math.max(G.stop,big?9:5);GFX.cam.shake=Math.max(GFX.cam.shake,big?.09:.035);
    if(vy||this.st==='air'||this.y>0||this.hp<=0){this.set('air');this.vy=(vy||3.4)*Math.max(.45,1-this.juggle*.13);if(this.hp<=0&&!vy)this.vy=4.2;this.y=Math.max(this.y,.02)}
    else{this.set('hit');this.stun=m.stun||16;this.pain=m.lvl==='low'||hy<1.1?'hitLo':'hitHi'}
    if(cb>1)UI.combo(from.i,cb,from.cdmg);if(G.train&&this.hp<=0)this.hp=1;return'hit'}
}

// ---- effects ----
const FX={
  add(p){if(G.parts.length<650)G.parts.push({t:0,vx:0,vy:0,g:0,a:1,...p})},
  sparks(x,y,d,n,c){for(let i=0;i<n;i++){const a=(Math.random()-.5)*2.2,v=2+Math.random()*7;this.add({x,y,vx:Math.cos(a)*v*d,vy:Math.sin(a)*v+1.2,g:12,life:14+Math.random()*18,r:.012+Math.random()*.014,c:Math.random()<.45?[1,.95,.85]:c,k:1})}this.add({x,y,life:7,r:.62,c,k:0});this.add({x,y,life:4,r:.32,c:[1,1,1],k:0})},
  oil(x,y,d,n){for(let i=0;i<n;i++){const v=1+Math.random()*4;this.add({x,y,vx:v*d*(Math.random()*.9+.2),vy:Math.random()*4.4-.5,g:13,life:46,r:.006+Math.random()*.017,c:[.03,.028,.03],k:2,stick:1})}},
  dust(x,n){for(let i=0;i<n;i++)this.add({x:x+(Math.random()-.5)*.5,y:.05,vx:(Math.random()-.5)*2.4,vy:Math.random()*.7,life:26+Math.random()*16,r:.16+Math.random()*.16,c:[.36,.34,.35],k:4,a:.28,grow:.008})},
  ring(x,y,c,s=1){this.add({x,y,life:13,r:.12,grow:.055*s,c,k:3})},
  puff(f,n){for(let i=0;i<n;i++)this.add({x:f.x+(Math.random()-.5)*.6,y:Math.random()*2,vx:(Math.random()-.5)*2,vy:Math.random()*1.4,life:24+Math.random()*14,r:.12+Math.random()*.2,c:i%3?[.04,.045,.05]:f.d.glow,k:i%3?4:0,a:.8})},
  shoot(f,s){f.shotCd=26;const h=f.rig.tip.hN;G.shots.push({...s,o:f,x:f.x+f.dir*.8,y:s.y,vx:s.v*f.dir,t:0,c:f.d.glow,sx:h[0]})},
  tick(){for(const p of G.parts){p.t++;p.x+=p.vx*DT;p.y+=p.vy*DT;p.vy-=p.g*DT;if(p.grow)p.r+=p.grow;if(p.y<.02&&p.g){p.y=.02;if(p.stick){p.vx=p.vy=0;p.g=0;p.flat=1}else{p.vy*=-.35;p.vx*=.6}}}G.parts=G.parts.filter(p=>p.t<p.life);
    const air=STAGES[G.stage].air;if(air==='rain'&&G.frame%1===0)for(let i=0;i<2;i++)this.add({x:GFX.cam.x+(Math.random()-.5)*9,y:4.4,vx:-1.1,vy:-11,life:26,r:.004,c:[.6,.66,.85],k:1,a:.28,len:.035});
    if(air==='ash'&&G.frame%4===0)this.add({x:GFX.cam.x+(Math.random()-.5)*9,y:Math.random()*3.4,vx:.3+Math.random()*.4,vy:-.12+Math.random()*.4,life:150,r:.012+Math.random()*.014,c:Math.random()<.4?[1,.5,.16]:[.5,.46,.42],k:0,a:.8,fade:1});
    if(air==='dust'&&G.frame%9===0)this.add({x:GFX.cam.x+(Math.random()-.5)*8,y:Math.random()*3,vx:.1,vy:.05,life:190,r:.012,c:[.8,.8,.75],k:0,a:.4,fade:1})},
  draw(){for(const p of G.parts){const u=p.t/p.life,a=p.a*(p.fade?Math.sin(u*Math.PI):1-u*u);if(p.k===1){const l=p.len??.022;GFX.line(p.x,p.y,p.x-p.vx*l,p.y-p.vy*l,p.r,p.c,a)}else GFX.dot(p.x,p.y,p.r,p.c,a,p.k,p.flat?p.r*.3:p.r)}}
};

// ---- simulation ----
function boxHit(a,hb,b){const h=b.hurt(),x0=a.x+hb[0]*a.dir,x1=a.x+hb[1]*a.dir,l=Math.min(x0,x1),r=Math.max(x0,x1);return r>b.x+h[0]&&l<b.x+h[1]&&a.y+hb[3]>h[2]&&a.y+hb[2]<h[3]}
function resolve(a){const m=a.mv,b=a.op;if(!m||!m.hb||a.st!=='atk')return;
  if(m.multi){if(a.t-a.hitF<m.multi)return}else if(a.hitN)return;
  if(b.inv>0||b.shard||b.st==='down'||b.st==='getup'||b.st==='held')return;if(!boxHit(a,m.hb,b))return;
  if(m.grab){if(b.st==='air'||!b.grounded||b.st==='bs')return;a.hitN=1;startThrow(a,b);return}
  if(m.sup){a.hitN=1;if(G.phase==='finish'){a.hitN=1;startFin(a);return}startSuper(a,b);return}
  if(G.phase==='finish'&&b===G.loser){a.hitN=1;if(m.rank>=2)startFin(a);else{b.take(m,a,{vy:4.5});endFinish(false,a)}return}
  a.hitN++;a.hitF=a.t;a.conn=1;const last=m.multi&&a.t+m.multi>=m.s+m.a,q=m.lim&&a.rig.tip[m.lim];
  const r=b.take(m,a,{vy:m.multi?(m.hop?m.vy:last?m.vyLast:0):undefined,y:q?q[1]:(m.hb[2]+m.hb[3])/2});if(r==='block'){a.vx-=a.dir*1.6}
}
function startThrow(a,b){SND.play('hit');b.set('held');b.mv=null;b.held=a;G.cine={t:0,a,b,run(){const t=this.t++;a.st='cine';a.mv=null;b.dir=-a.dir;if(t<20){a.cpose=t<5?'grab':'hurlUp';a.crate=.3;const e=sm(5,20,t);b.x=a.x+a.dir*lerp(.75,-.15,e);b.y=lerp(0,1,e)}
    if(t===20){b.held=null;a.dir*=-1;a.cpose='slam';a.crate=.5;b.y=1;a.cdmg=0;a.combo=0;b.take({dmg:120,push:4.4,vy:2.4,lvl:'throw',heavy:1},a,{y:1.2,x:a.x});b.vx=a.dir*4.6;b.dir=-a.dir}if(t>38){a.set('idle');return true}}}}
function startSuper(a,b){const seq=['cross','kick','jab','upW','side','kickW','kick','cross','upW'];b.set('held');b.mv=null;G.cine={t:0,a,b,run(){const t=this.t++;GFX.dim=lerp(GFX.dim,.75,.1);a.st='cine';a.mv=null;a.crate=.6;b.dir=-a.dir;const n=Math.floor(t/8);
    if(n<9){a.cpose=seq[n];b.st='held';if(t%8===4&&n<8){b.hp=Math.max(1,b.hp-Math.round(23*a.d.pow));b.flash=.3;b.p.lean=(n%2?-.5:.5);b.x=clamp(b.x+a.dir*.05,-WALL,WALL);a.x=b.x-a.dir*.8;SND.play(n%3?'hit':'heavy');FX.sparks(b.x-a.dir*.15,.8+Math.random()*.9,a.dir,18,a.d.glow);FX.oil(b.x,1.3,a.dir,5);GFX.cam.shake=.06;G.stop=2;UI.combo(a.i,n+1,Math.round(23*a.d.pow)*(n+1))}
      if(t%2===0)a.ghosts.push({a:.4,o:a.snap()})}
    if(t===74){a.cpose='up';a.combo=0;a.cdmg=0;SND.play('thunder');FX.ring(b.x,1.3,a.d.glow,2.2);b.take({dmg:110,push:4,vy:8,lvl:'throw',heavy:1},a,{y:1.5});G.stop=16}
    if(t>98){a.set('idle');return true}}}}
function shotsTick(){for(const s of G.shots){s.t++;const b=s.o.op;if(s.home&&s.t<110)s.vx=lerp(s.vx,Math.sign(b.x-s.x)*s.v,.03);s.x+=s.vx*DT;if(s.home)s.y+=(b.y+1.2-s.y)*.02+Math.sin(s.t*.2)*.008;
    if(s.t>(s.life||130)||Math.abs(s.x)>WALL+1.4)s.dead=1;
    if(s.t%2===0&&!s.pull)FX.add({x:s.x,y:s.y+(Math.random()-.5)*s.r,vx:-s.vx*.12,vy:(Math.random()-.5),life:16,r:s.r*.5,c:s.c,k:0,a:.6});
    for(const q of G.shots)if(q!==s&&q.o!==s.o&&!q.dead&&!s.dead&&Math.abs(q.x-s.x)<.4&&Math.abs(q.y-s.y)<.6){q.dead=s.dead=1;FX.ring((q.x+s.x)/2,s.y,[1,1,1]);SND.play('block')}
    const h=b.hurt();if(!s.dead&&b.inv<=0&&!b.shard&&!['down','getup','held'].includes(b.st)&&s.x>b.x+h[0]-.12&&s.x<b.x+h[1]+.12&&s.y<h[3]&&s.y>h[2]){s.dead=1;
      if(G.phase==='finish'&&b===G.loser){startFin(s.o);return}
      const r=b.take({dmg:s.dmg,push:s.push||0,stun:s.pull?34:22,bs:14,lvl:'mid'},s.o,{y:s.y,x:s.x-Math.sign(s.vx),shot:1});if(r==='hit'&&s.pull){b.set('hit');b.pain='hitLo';b.stun=38;b.y=0;b.vy=0;b.vx=-Math.sign(s.vx)*Math.max(0,Math.abs(b.x-s.o.x)-.8)*9}}}
  G.shots=G.shots.filter(s=>!s.dead);
  for(const p of G.pillars){p.t++;const b=p.o.op;if(p.t===24){SND.play('thunder',.8);GFX.cam.shake=.11;if(b.inv<=0&&!b.shard&&!['down','getup','held'].includes(b.st)&&Math.abs(b.x-p.x)<.48&&b.y<1.7){if(G.phase==='finish')startFin(p.o);else b.take({dmg:86,push:1,vy:5.2,bs:16,lvl:'mid',heavy:1},p.o,{y:1,x:p.x-b.dir*.01})}}
    if(p.t>24&&p.t<46)for(let i=0;i<3;i++)FX.add({x:p.x+(Math.random()-.5)*.6,y:Math.random()*.5,vy:3+Math.random()*6,life:18,r:.05+Math.random()*.08,c:p.o.d.glow,k:0})}
  G.pillars=G.pillars.filter(p=>p.t<50)}

function sim(){
  G.frame++;G.hits=[];if(G.cine&&G.cine.run())G.cine=null;else if(!G.cine)GFX.dim=lerp(GFX.dim,G.phase==='finish'?.45:G.flashSup&&G.stop>0?.8:0,.08);
  if(G.train){for(const f of G.f){f.meter=100;if(f.op.combo===0&&f.free)f.hp=Math.min(f.max,f.hp+12)}}
  for(let i=0;i<2;i++){const f=G.f[i];if(G.cpu[i])think(f,inputs[i]);f.update(inputs[i])}
  for(const f of G.f)f.rig.build(f);
  for(const a of G.hits)resolve(a);
  // keep bodies apart
  const[a,b]=G.f,d=b.x-a.x,min=.66;if(!G.cine&&Math.abs(d)<min&&Math.abs(a.y-b.y)<1.25&&!['down','air'].includes(a.st)&&!['down','air'].includes(b.st)&&!(a.mv&&a.mv.tele)&&!(b.mv&&b.mv.tele)){const s=(d>=0?1:-1)*(min-Math.abs(d))/2;a.x=clamp(a.x-s,-WALL,WALL);b.x=clamp(b.x+s,-WALL,WALL)}
  const far=4.5;if(Math.abs(b.x-a.x)>far){const m=(a.x+b.x)/2,s=Math.sign(b.x-a.x);a.x=m-s*far/2;b.x=m+s*far/2}
  shotsTick();for(const I of inputs)for(const k in I.buf)if(I.buf[k]>0)I.buf[k]--;
  phase()}

function phase(){G.pt++;const[a,b]=G.f;
  if(G.phase==='intro'){if(G.pt===1)for(const f of G.f)f.set('stand');if(G.pt===14){UI.say(G.train?'Training':G.f[0].wins+G.f[1].wins===2?'Last round':'Round '+G.round,1000);SND.play('drum')}if(G.pt===66)for(const f of G.f)f.set('idle');if(G.pt===86){UI.say('Fight',650,'big');SND.play('gong');G.phase='fight';G.pt=0}}
  else if(G.phase==='fight'){if(!G.train&&G.pt%60===0&&G.timer>0)G.timer--;
    const ko=a.hp<=0||b.hp<=0;if((ko||G.timer<=0)&&!G.cine&&!G.train){G.shots=[];G.pillars=[];
      if(a.hp/a.max===b.hp/b.max){a.wins++;b.wins++;if(a.wins>=2&&b.wins>=2){a.wins=b.wins=1}G.winner=null;UI.say(ko?'Double knockout':'Draw',1500);G.phase='roundend';G.pt=0;return}
      const w=a.hp/a.max>b.hp/b.max?a:b;G.winner=w;G.loser=w.op;w.wins++;
      if(ko&&w.wins>=2){G.phase='finish';G.pt=0;SND.mode='finish';G.loser.set('dizzy');G.loser.y=0;G.loser.vy=0;G.loser.inv=26;if(!w.free&&w.grounded){w.set('idle')}G.stop=10;UI.say('Finish it',1700,'big');SND.play('gong');UI.finHint(w)}
      else{G.phase='roundend';G.pt=0;if(ko){G.slowT=60;SND.play('gong');UI.say('Knockout',1500,'big')}else UI.say('Time',1300,'big')}}}
  else if(G.phase==='finish'){if(!G.cine&&G.pt>330)endFinish(false,G.winner)}
  else if(G.phase==='roundend'){const w=G.winner;if(G.pt===70&&w&&w.grounded){w.set('win')}if(G.pt===96&&w)UI.say(w.d.name+' wins',1300);
    if(G.pt>190){if(w&&w.wins>=2)over();else nextRound()}}
  else if(G.phase==='fatal'){if(G.pt===110)G.winner.set('win');if(G.pt===120)UI.say(G.winner.d.fin[1],2200,'fin');if(G.pt>290)over()}}
function endFinish(fatal,w){UI.finHint(null);if(!fatal){const l=G.loser;if(l.st==='dizzy'){l.set('air');l.vy=2;l.vx=-w.dir*1.4;l.y=.02}G.phase='roundend';G.pt=20;SND.mode='fight'}}
function startFin(w){if(G.phase!=='finish')return;UI.finHint(null);G.phase='fatal';G.pt=0;G.shots=[];G.pillars=[];const l=G.loser,mode=w.d.fin[0],g=w.d.glow;
  const boom=(m)=>{l.shard={t:0,mode:m};FX.sparks(l.x,1.2,w.dir,60,g);FX.oil(l.x,1.3,w.dir,40);FX.oil(l.x,1.3,-w.dir,20);FX.ring(l.x,1.2,g,2.6);FX.ring(l.x,1.2,[1,1,1],1.6);SND.play('thunder');SND.play('shatter');GFX.cam.shake=.22;G.stop=8;G.flash=.8};
  G.cine={t:0,run(){const t=this.t++;G.pt=Math.min(G.pt,t-64);GFX.dim=lerp(GFX.dim,.88,.06);w.st='cine';w.mv=null;w.y=0;w.vy=0;l.st=l.shard?'cine':'dizzy';l.y=0;l.vy=0;w.crate=.18;w.dir=l.x>w.x?1:-1;l.dir=-w.dir;
      if(t<34){w.x=lerp(w.x,l.x-w.dir*(mode==='slice'?.9:1.35),.12);w.cpose='castW'}
      if(l.shard)l.shard.t++;const pull=(n,c=g)=>{for(let i=0;i<n;i++){const a=Math.random()*6.28,r=1.2+Math.random();FX.add({x:l.x+Math.cos(a)*r,y:1.1+Math.sin(a)*r,vx:-Math.cos(a)*r*2.4,vy:-Math.sin(a)*r*2.4,life:22,r:.05,c,k:0})}};
      if(mode==='burst'){if(t>34){w.cpose='raise'}if(t>34&&t<92){pull(3);l.solid=(t-34)/90;l.y=sm(40,90,t)*.55}if(t>=92)l.y=.55;if(t===92){w.cpose='slam';l.solid=0;boom('burst')}}
      else if(mode==='burn'){w.cpose=t>34?'cast':'castW';if(t>44&&t<150){l.dissolve=sm(56,150,t);for(let i=0;i<5;i++)FX.add({x:l.x+(Math.random()-.5)*.8,y:Math.random()*1.9*(1-l.dissolve*.6),vx:(Math.random()-.5),vy:1.4+Math.random()*2.6,life:34,r:.05+Math.random()*.11,c:Math.random()<.3?[1,.75,.3]:g,k:0});if(t%14===0)SND.play('cast',.5)}if(t===150)l.alpha=0}
      else if(mode==='crumble'){w.cpose=t>34?'cast':'castW';if(t>34&&t<100){l.grey=sm(36,84,t);pull(2)}if(t===104){w.cpose='slam';boom('crumble');G.flash=.2}if(t>104)w.cpose='slam'}
      else if(mode==='dust'){w.cpose=t>34?'raise':'castW';if(t>34&&t<150){l.dissolve=sm(50,146,t);for(let i=0;i<4;i++){const s=Math.random()*6;FX.add({x:l.x+(Math.random()-.5)*.8,y:.2+Math.random()*1.8,vx:w.dir*(1+Math.random()*3),vy:.6+Math.random()*2+Math.sin(s),life:60,r:.03+Math.random()*.04,c:i%2?[.03,.04,.05]:g,k:i%2?2:0})}if(t%16===0)SND.play('cloth')}if(t===150)l.alpha=0}
      else if(mode==='slice'){if(t>34&&t<58)w.cpose='crossW';if(t===58){w.x=l.x+w.dir*1.5;w.cpose='cross';SND.play('whoosh',1.6);G.cut={t:0,x:l.x,d:w.dir}}if(t>58){w.dir=-w.dir;w.dir=l.x>w.x?-1:1;w.crate=.35}if(t===80){l.shard={t:0,mode:'slice'};SND.play('heavy');SND.play('shatter');FX.oil(l.x,1.1,1,30);FX.oil(l.x,1.1,-1,30);FX.sparks(l.x,1.1,1,30,g);G.stop=6}}
      else{if(t>34)w.cpose='raise';if(t>40&&t<96&&t%9===0){FX.sparks(l.x,2,1,8,g);SND.play('hit',.5);G.strike={x:l.x+(Math.random()-.5)*.7,t:6}}if(t===98){G.strike={x:l.x,t:16,big:1};boom('blast')}}
      return t>=176}}}
function nextRound(){G.round++;G.timer=60;const m=G.f.map(f=>f.meter);G.f.forEach((f,i)=>{f.reset();f.meter=m[i];f.combo=0});G.shots=[];G.pillars=[];G.parts=[];G.cine=null;G.phase='intro';G.pt=0;SND.mode='fight';UI.pips()}
function over(){if(G.phase==='over')return;G.phase='over';SND.mode='menu';UI.pips();UI.results(G.winner)}

// ---- CPU ----
function think(f,I){const b=f.op,D=G.diff,d=Math.abs(b.x-f.x),A=f.ai||(f.ai={t:0,act:'',n:0});
  for(const k of['l','r','u','d','b'])I[k]=0;const fw=f.dir>0?'r':'l',bk=f.dir>0?'l':'r',tap=k=>I.buf[k]=6;
  if(G.train)return;if(G.phase==='finish'){if(f!==G.winner)return;if(G.pt<50)return;if(d>1.3)I[fw]=1;else if(D>0&&f.free&&!A.fin){A.fin=1;A.do=Math.random()<.8;}if(A.fin){if(A.do){tap('s');I[fw]=1}else tap('p')}return}
  if(G.phase!=='fight')return;A.fin=0;
  const skill=[.22,.5,.76,.93][D];
  // reactions
  const threat=(b.st==='atk'&&b.mv&&b.mv.hb&&b.t<b.mv.s+b.mv.a&&d<2)||G.shots.some(s=>s.o===b&&Math.abs(s.x-f.x)<1.7)||G.pillars.some(p=>p.o===b&&p.t<26);
  if(threat){if(A.seen!==b.mv||A.st!==b.t-1&&!G.shots.length){A.seen=b.mv;A.guard=Math.random()<skill*.86}A.st=b.t;if(A.guard){const m=b.mv;if(m&&m.sup&&f.grounded){tap('u');I[bk]=1;return}I.b=1;if(m&&m.lvl==='low')I.d=1;return}}
  if(f.st==='atk'&&f.conn){if(Math.random()<skill*.34){const m=f.mv;if(m.next&&Math.random()<.6)tap('p');else if(m.rank<1)tap('k');else if(m.rank<2){tap('s');I[Math.random()<.5?fw:'d']=1}}return}
  if(--A.t<=0){const r=Math.random();A.t=[34,22,15,10][D]+Math.random()*16;
    if(b.st==='down'||b.st==='getup')A.act=r<.5?'wait':r<.8?'back':'in';
    else if(d>2.5)A.act=r<.42?'in':r<.7?'shot':r<.8?'jumpin':r<.9?'wait':'low';
    else if(d>1.35)A.act=r<.4?'in':r<.55?'side':r<.68?'rush':r<.76?'jumpin':r<.88?'back':'sweep';
    else A.act=r<.34?'jab':r<.46?'kick':r<.58?'sweep':r<.68?'upper':r<.77?'throw':r<.88?'guard':'back';A.go=1;if(f.meter>=100&&d<1.9&&b.grounded&&Math.random()<skill*.55)A.act='super'}
  if(b.y>.5&&d<1.25&&Math.random()<skill*.12){I.d=1;tap('p');return}
  switch(A.act){case'in':I[fw]=d>.8?1:0;break;case'back':I[bk]=1;break;case'guard':I.b=1;break;case'wait':break;
    default:if(!A.go)return;if(!f.free)return;A.go=0;if(A.act==='jumpin'){tap('u');I[fw]=1;A.act='air';A.go=1;A.t=40}
      else if(A.act==='shot'){tap('s')}else if(A.act==='low'){tap('s');I[Math.random()<.5?'d':bk]=1}else if(A.act==='rush'){tap('s');I[fw]=1}else if(A.act==='side'){tap('k');I[fw]=1}else if(A.act==='sweep'){tap('k');I.d=1}else if(A.act==='kick')tap('k');else if(A.act==='jab')tap('p');else if(A.act==='upper'){tap('p');I.d=1}else if(A.act==='throw'){tap('p');I.b=1}else if(A.act==='super')tap('x')}
  if(f.st==='jump'&&A.act==='air'&&f.vy<1&&d<1.5){tap(Math.random()<.5?'p':'k');A.act='';A.go=0}}

// ---- drawing ----
function camera(){const c=GFX.cam,asp=GFX.aspect;let mx=0,half=1.6,top=0;if(G.f.length){const[a,b]=G.f;const fatal=G.phase==='fatal',cx=G.cine&&!fatal;mx=(a.x+b.x)/2;half=Math.abs(a.x-b.x)/2+(cx?.9:1.08);top=Math.max(a.y,b.y)*.35;if(fatal)half=Math.max(1.7,half*.9)}
  const D=clamp(Math.max(half*c.f/asp,3.15),3,8.5),hv=D/c.f;c.D=lerp(c.D,D,.07);const lim=Math.max(.2,WALL+1-c.D/c.f*asp);c.x=lerp(c.x,clamp(mx,-lim,lim),.1);c.y=lerp(c.y,hv*(asp<1.1?.62:.74)+top,.1);c.shake*=.86;if(c.shake<.004)c.shake=0;c.roll=lerp(c.roll,0,.1)}
function draw(){camera();GFX.begin(G.stage);const S=STAGES[G.stage];
  const order=G.f.slice().sort((a,b)=>(a.st==='atk'||a.st==='cine'?1:0)-(b.st==='atk'||b.st==='cine'?1:0));
  const opt=f=>({glow:f.dissolve||f.solid?f.op.d.glow:f.d.glow,dir:f.dir,flash:Math.max(0,f.flash),dissolve:f.dissolve,solid:f.solid,grey:f.grey,alpha:f.alpha});
  for(const f of order){if(f.alpha)f.rig.draw({...opt(f),reflect:1,alpha:Math.min(.6,S.refl*1.5)*f.alpha});}
  for(const f of order){if(!f.alpha)continue;const h=clamp(1-f.y*.35,.3,1),w=f.st==='down'?1.05:.72;if(!f.shard){GFX.dot(f.x,.02,w*h,[0,0,0],.72*h*(1-f.dissolve),4,.15*h);GFX.dot(f.x-.1*f.dir,.0,w*.5*h,[0,0,0],.7*h*(1-f.dissolve),4,.07)}}GFX.flush();
  for(const p of G.pillars){const u=p.t<24?p.t/24:1-(p.t-24)/26,c=p.o.d.glow;GFX.dot(p.x,.03,.6,c,u*.9,3,.1);GFX.dot(p.x,.03,.7,c,u*.7,0,.14);if(p.t>=24){GFX.q([p.x-.4*u,-.05,p.x-.4*u,4.6,p.x+.4*u,-.05,p.x+.4*u,4.6],c,u*1.1,1);GFX.dot(p.x,1.4,.5*u,c,u,0,2.4);GFX.dot(p.x,1.4,.2*u,[1,1,1],u,0,2.4);if(p.o.id==='kestrel')GFX.bolt(p.x+.3,4.6,p.x,0,.012,c,u,.3)}}
  for(const f of order){for(const g of f.ghosts){const t=f.rig.out;f.rig.out=g.o;f.rig.draw({glow:f.d.glow,dir:f.dir,alpha:g.a*.55,solid:.75,bright:.8});f.rig.out=t}if(f.alpha)f.rig.draw(opt(f));
    const T=f.trail,m=f.mv;if(T.length>2&&m){for(let i=1;i<T.length;i++){const a=T[i-1],b=T[i],u=i/T.length,w=(m.heavy?.13:.07)*u;const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1,nx=-dy/l*w,ny=dx/l*w;GFX.q([a[0]-nx,a[1]-ny,b[0]-nx,b[1]-ny,a[0]+nx,a[1]+ny,b[0]+nx,b[1]+ny],f.d.glow,u*.75,5)}const e=T[T.length-1];if(f.t>=m.s-1&&f.t<m.s+m.a)GFX.dot(e[0],e[1],m.heavy?.3:.16,f.d.glow,.6)}
    if(f.st==='atk'&&m&&m.rank>=2&&f.t<m.s&&!m.tele){const h=f.rig.tip.hN,g=f.rig.tip.hF,u=f.t/m.s;GFX.dot(h[0],h[1],.36*u,f.d.glow,u);GFX.dot(g[0],g[1],.26*u,f.d.glow,u)}
    if(f.st==='atk'&&m&&m.parry&&f.t<27){GFX.dot(f.x+.45*f.dir,1.25,.75,f.d.glow,.7,3,.95);GFX.dot(f.x+.45*f.dir,1.25,.7,f.d.glow,.25,0,.95)}
    if(f.meter>=100&&!f.shard&&f.alpha){const c=f.rig.tip.chest;GFX.dot(c[0],c[1],.5+Math.sin(G.frame*.1)*.06,f.d.glow,.2)}}
  for(const s of G.shots){const c=s.c;if(s.pull){const h=s.o.rig.tip.hN;for(let i=0;i<14;i++){const u=i/14,x=lerp(h[0],s.x,u),y=lerp(h[1],s.y,u)+Math.sin(u*9+s.t)*.03;GFX.line(x,y,lerp(h[0],s.x,u+.09),lerp(h[1],s.y,u+.09),.028,c,.9)}GFX.dot(s.x,s.y,.3,c,1);GFX.dot(s.x,s.y,.1,[1,1,1],1);continue}
    if(s.spin){for(let i=0;i<4;i++){const a=s.t*.5+i*Math.PI/4,r=.34;GFX.line(s.x-Math.cos(a)*r,s.y-Math.sin(a)*r,s.x+Math.cos(a)*r,s.y+Math.sin(a)*r,.05,i%2?c:[1,1,1],1)}GFX.dot(s.x,s.y,.4,c,.8);continue}
    if(s.home){for(let i=0;i<16;i++){const a=i*2.4+s.t*.13*(i%2?1:-1),r=.1+.26*hash(i);GFX.dot(s.x+Math.cos(a)*r*1.3,s.y+Math.sin(a*1.3)*r,.05+.03*Math.sin(s.t*.8+i),i%3?c:[1,1,1],1)}GFX.dot(s.x,s.y,.5,c,.4);continue}
    if(s.o.id==='kestrel')GFX.bolt(s.x-.35,s.y,s.x+.35,s.y,.012,c,1,.2);GFX.dot(s.x,s.y,.62,c,.55);GFX.dot(s.x,s.y,.3,c,1);GFX.dot(s.x,s.y,.15,[1,1,1],1);GFX.dot(s.x,.03,.7,c,.4,0,.12)}
  if(G.strike&&G.strike.t-->0){const s=G.strike;GFX.bolt(s.x+.4,5,s.x,.2,s.big?.05:.014,[1,.92,.5],1,.3);if(s.big)GFX.bolt(s.x-.5,5,s.x,.2,.03,[1,.95,.7],1,.4)}
  if(G.cut){const c=G.cut,u=1-c.t/26;c.t++;if(u>0){GFX.line(c.x-2*c.d,1.02-1.1,c.x+2*c.d,1.02+1.1,.05*u,[1,.8,.6],u*1.4);GFX.line(c.x-2*c.d,-.08,c.x+2*c.d,2.12,.012,[1,1,1],u)}else G.cut=null}
  FX.draw();GFX.flush()}

let acc=0,last=0;
function loop(now){requestAnimationFrame(loop);const e=Math.min(.05,(now-last)/1000||0);last=now;if(document.hidden||!GFX.gl)return;GFX.size();if(G.mode!=='fight'||G.paused||!G.f.length)return;
  const slow=G.slowT>0?.32:1;acc+=e*slow;let n=0;while(acc>=DT&&n++<4){acc-=DT;tick()}draw();UI.hud()}
function tick(){if(G.slowT>0)G.slowT--;GFX.t+=DT;if(G.stop>0){G.stop--;for(const f of G.f)if(f.flash>0)f.flash-=.05;FX.tick();if(G.flashSup){GFX.dim=lerp(GFX.dim,.8,.2);const c=G.flashSup.rig.tip.chest;if(c&&G.stop%3===0)FX.add({x:c[0],y:c[1],life:16,r:.5,grow:.06,c:G.flashSup.d.glow,k:0,a:.7})}return}G.flashSup=null;sim();FX.tick()}

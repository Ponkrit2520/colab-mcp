// Fighters, poses, moves, arenas. Units are metres and 60ths of a second.
const FIGHTERS = {
  abbot:   {name:'Abbot',   line:'Keeper of the grey order. Balanced at every range.', glow:[.24,1,.68], spd:1, pow:1, hp:1,
    sp:{n:['orb','Jade pulse'], f:['rush','Procession'], d:['rise','Bell rise'], b:['tele','Vesper step']}, sup:'Thousand bows', fin:['burst','Silent bell']},
  cardinal:{name:'Cardinal',line:'The order\'s exile, cloaked in cinder. Hits hard, guards poorly.', glow:[1,.36,.16], spd:1.02, pow:1.12, hp:.92,
    sp:{n:['orb','Cinder'], f:['rush','Red rush'], d:['pillar','Pyre'], b:['parry','Penance']}, sup:'Rite of ash', fin:['burn','Last confession']},
  xiu:     {name:'Xiu',     line:'A reef of lenses that sees every angle. Slow, heavy, hooks you in.', glow:[.62,.45,1], spd:.86, pow:1.15, hp:1.1,
    sp:{n:['pull','Violet tether'], f:['rush','Hull breach'], d:['quake','Seabed'], b:['parry','Shell']}, sup:'Undertow', fin:['crumble','Dead reef']},
  moth:    {name:'Moth',    line:'Eaten cloth, restless swarm. Appears where you are not looking.', glow:[.35,.95,.95], spd:1.08, pow:.94, hp:.95,
    sp:{n:['swarm','Lamp swarm'], f:['tele','Flit'], d:['rise','Updraft'], b:['pillar','Dust bloom']}, sup:'Night feeding', fin:['dust','Wing dust']},
  aster:   {name:'Aster',   line:'A duellist marked with a star. Fast cuts, long steps.', glow:[1,.62,.36], spd:1.14, pow:.95, hp:.95,
    sp:{n:['star','Thrown star'], f:['rush','Meridian cut'], d:['rise','Zenith'], b:['parry','Eclipse']}, sup:'Falling sky', fin:['slice','Clean meridian']},
  kestrel: {name:'Kestrel', line:'A raptor that fights from above. Owns the air.', glow:[.98,.9,.42], spd:1.06, pow:1, hp:.97,
    sp:{n:['orb','Static feather'], f:['dive','Stoop'], d:['pillar','Skyfall'], b:['rise','Thermal']}, sup:'Storm front', fin:['storm','Struck from the sky']}
};
const ORDER = Object.keys(FIGHTERS);

const STAGES = {
  skyline: {name:'Skyline deck',     R:34, light:[.86,.86,1.06], rim:[.62,.42,1],   refl:.34, air:'rain'},
  ash:     {name:'The ash hall',     R:6.5,light:[1.02,.97,.92], rim:[1,.72,.42],   refl:.07, air:'ash'},
  platform:{name:'Platform zero',    R:8,  light:[.9,1,1.02],    rim:[.55,.95,1],   refl:.26, air:'dust'},
  arches:  {name:'Under the arches', R:6,  light:[1.04,.97,.9],  rim:[1,.8,.55],    refl:.14, air:'dust'},
  roof:    {name:'Violet roof',      R:26, light:[1,.9,1.05],    rim:[1,.55,.85],   refl:.3,  air:'rain'}
};
const STAGE_ORDER = Object.keys(STAGES);

// Pose: y = pelvis drop, x = pelvis shift, lean/head forward +, rot = whole body (backward +),
// fN/fF = near/far foot [x, height, toe-up angle], hN/hF = near/far fist from its shoulder.
const P0 = {x:0,y:-.07,lean:.1,head:-.06,rot:0,fN:[-.36,0,0],fF:[.27,0,0],hN:[.36,-.12],hF:[.47,.04]};
const pose = o => ({...P0, ...o});
const POSES = {
  idle: P0,
  stand: pose({y:-.015,lean:0,head:0,fN:[-.16,0,0],fF:[.12,0,0],hN:[.08,-.66],hF:[.1,-.66]}),
  proud: pose({y:-.01,lean:-.08,head:-.14,fN:[-.2,0,0],fF:[.14,0,0],hN:[.12,-.62],hF:[.34,.6]}),
  crouch: pose({y:-.4,lean:.34,head:-.2,fN:[-.42,0,0],fF:[.33,0,0],hN:[.32,-.02],hF:[.4,.1]}),
  jump: pose({y:.02,lean:.16,fN:[-.24,.34,-.5],fF:[.2,.42,-.25],hN:[.2,-.2],hF:[.34,.12]}),
  block: pose({y:-.1,lean:-.02,head:.12,hN:[.3,.2],hF:[.38,.24]}),
  cblock: pose({y:-.4,lean:.2,head:.1,fN:[-.42,0,0],fF:[.33,0,0],hN:[.3,.2],hF:[.38,.26]}),
  hitHi: pose({x:-.08,lean:-.42,head:-.4,hN:[.12,-.34],hF:[.3,-.2],fN:[-.44,0,0]}),
  hitLo: pose({x:-.06,y:-.14,lean:.62,head:.36,hN:[.3,-.3],hF:[.36,-.24]}),
  air: pose({y:0,lean:-.35,head:-.3,rot:.9,fN:[.1,.3,-.3],fF:[.36,.36,-.3],hN:[.34,.3],hF:[.44,.36]}),
  down: pose({y:-.79,lean:-.06,head:-.1,rot:1.5,fN:[-.04,.1,-.5],fF:[.12,.02,-.5],hN:[.3,.44],hF:[.2,.5]}),
  getup: pose({y:-.45,lean:.6,head:.2,rot:.1,fN:[-.36,0,0],fF:[.34,0,0],hN:[.3,-.5],hF:[.36,-.4]}),
  dizzy: pose({y:-.1,lean:.28,head:.42,hN:[.06,-.62],hF:[.14,-.62],fN:[-.24,0,0],fF:[.2,0,0]}),
  jabW: pose({lean:.06,hF:[.24,-.04]}),
  jab: pose({x:.07,lean:.2,hF:[.86,.08],hN:[.26,-.08]}),
  crossW: pose({x:-.03,lean:-.05,hN:[.02,-.12]}),
  cross: pose({x:.16,lean:.36,head:-.2,hN:[.95,.02],hF:[.2,.02],fN:[-.56,0,-.1]}),
  upW: pose({y:-.38,lean:.5,hN:[.1,-.52],hF:[.42,.12],fN:[-.42,0,0],fF:[.3,0,0]}),
  up: pose({x:.14,y:.02,lean:-.2,head:-.25,hN:[.42,.74],hF:[.2,-.3],fN:[-.34,.03,-.4],fF:[.2,0,0]}),
  kickW: pose({y:-.05,lean:-.06,fF:[.3,.55,-.4],hN:[.2,-.1]}),
  kick: pose({x:.08,y:-.02,lean:-.42,head:.12,fF:[.92,1.2,.5],fN:[-.2,0,0],hN:[.12,-.3],hF:[.3,-.28]}),
  sideW: pose({x:-.06,y:-.1,lean:-.18,fF:[.3,.75,.3]}),
  side: pose({x:.24,y:-.08,lean:-.56,head:.2,fF:[1.02,.82,1.2],fN:[-.3,0,0],hN:[.1,-.26],hF:[.36,-.16]}),
  sweepW: pose({y:-.42,lean:.44,fF:[.1,.02,0]}),
  sweep: pose({y:-.47,lean:-.12,fF:[.98,.03,.35],fN:[-.3,0,0],hN:[-.1,-.5],hF:[.3,-.1]}),
  airP: pose({y:.02,lean:.62,fN:[-.34,.5,-.6],fF:[.1,.5,-.4],hN:[.62,-.56],hF:[.3,.1]}),
  airPW: pose({y:.02,lean:-.2,fN:[-.3,.5,-.6],fF:[.2,.5,-.3],hN:[-.1,.6]}),
  airK: pose({y:.02,lean:-.18,fF:[.88,.5,.35],fN:[-.12,.6,-.5],hN:[.1,-.2],hF:[.3,-.05]}),
  castW: pose({x:-.05,y:-.16,lean:-.12,hN:[-.12,-.14],hF:[.06,-.1]}),
  cast: pose({x:.1,y:-.12,lean:.3,hN:[.8,.1],hF:[.86,.06],fN:[-.5,0,0]}),
  hurl: pose({x:.1,y:-.08,lean:.4,hN:[.88,.04],hF:[.1,-.2],fN:[-.5,0,0]}),
  rush: pose({x:.1,y:-.16,lean:.82,head:-.6,hN:[.7,.02],hF:[.5,.2],fN:[-.66,.12,-.6],fF:[.36,0,0]}),
  slam: pose({y:-.34,lean:.72,head:-.3,hN:[.42,-.66],hF:[.46,-.62],fN:[-.44,0,0],fF:[.34,0,0]}),
  raise: pose({y:-.03,lean:-.12,head:-.2,hN:[.3,.7],hF:[.36,.74]}),
  parry: pose({y:-.12,lean:-.1,hN:[.5,.12],hF:[.6,.3]}),
  grab: pose({x:.14,lean:.24,hN:[.74,.08],hF:[.76,.16]}),
  hurlUp: pose({x:-.06,y:-.12,lean:-.4,hN:[-.1,.6],hF:[.1,.7]}),
  tuck: pose({y:.02,lean:.7,rot:.2,fN:[.05,.55,-.4],fF:[.22,.6,-.2],hN:[.2,-.2],hF:[.3,-.1]}),
  dive: pose({y:0,lean:.1,rot:-.75,fF:[.42,.1,.2],fN:[.0,.4,-.6],hN:[-.4,.1],hF:[-.3,.2]})
};

// s startup, a active, r recovery; hb = [x0,x1,y0,y1]; keys = [frame, pose, snap]
const MOVES = {
  jab:   {s:5,a:3,r:9, dmg:32,hb:[.1,1.02,1.15,1.75],lvl:'mid',stun:15,bs:9, push:1.6,lim:'hF',keys:[[0,'jabW',.6],[3,'jab',.75],[9,'idle',.3]],rank:0,next:'jab2'},
  jab2:  {s:5,a:3,r:11,dmg:36,hb:[.1,1.08,1.1,1.7],lvl:'mid',stun:17,bs:10,push:1.8,lim:'hN',keys:[[0,'crossW',.55],[3,'cross',.7],[10,'idle',.3]],rank:0,step:1,next:'cross'},
  cross: {s:9,a:4,r:15,dmg:62,hb:[.1,1.22,1.05,1.7],lvl:'mid',stun:21,bs:13,push:4.2,lim:'hN',keys:[[0,'crossW',.4],[6,'cross',.7],[17,'idle',.22]],rank:1,step:2.4,heavy:1},
  upper: {s:8,a:5,r:24,dmg:92,hb:[0,.95,.9,2.15],lvl:'mid',stun:30,bs:14,push:1.8,vy:6.4,lim:'hN',keys:[[0,'upW',.5],[6,'up',.62],[22,'idle',.18]],rank:1,step:1.2,heavy:1},
  kick:  {s:10,a:4,r:15,dmg:68,hb:[.15,1.3,.9,1.75],lvl:'mid',stun:20,bs:13,push:3.4,lim:'fF',keys:[[0,'kickW',.45],[7,'kick',.66],[16,'kickW',.35],[23,'idle',.3]],rank:1,heavy:1},
  side:  {s:13,a:5,r:19,dmg:84,hb:[.15,1.5,.6,1.4],lvl:'mid',stun:24,bs:15,push:7,vy:2.6,lim:'fF',keys:[[0,'sideW',.4],[10,'side',.68],[21,'sideW',.3],[28,'idle',.25]],rank:1,step:2.2,heavy:1},
  sweep: {s:9,a:4,r:20,dmg:52,hb:[.1,1.4,0,.5],lvl:'low',stun:20,bs:11,push:1.2,vy:3,lim:'fF',keys:[[0,'sweepW',.5],[6,'sweep',.66],[17,'crouch',.3]],rank:1,low:1},
  airP:  {s:6,a:9,r:9, dmg:60,hb:[-.1,.95,.5,1.6],lvl:'over',stun:20,bs:12,push:2.4,lim:'hN',keys:[[0,'airPW',.6],[4,'airP',.6]],air:1,heavy:1},
  airK:  {s:6,a:14,r:9,dmg:66,hb:[0,1.25,.3,1.2],lvl:'over',stun:20,bs:12,push:3,lim:'fF',keys:[[0,'airK',.5]],air:1,heavy:1},
  throw: {s:5,a:3,r:24,dmg:0,hb:[0,.98,.8,1.7],grab:1,lvl:'throw',keys:[[0,'grab',.6],[14,'idle',.25]],rank:1},
  // specials
  orb:   {s:15,a:1,r:22,shot:{v:7.2,dmg:78,r:.2,y:1.33,push:4},keys:[[0,'castW',.35],[12,'cast',.7],[28,'idle',.2]],rank:2},
  star:  {s:10,a:1,r:19,shot:{v:10.5,dmg:58,r:.17,y:1.36,push:3,spin:1},keys:[[0,'crossW',.5],[8,'hurl',.75],[21,'idle',.2]],rank:2},
  swarm: {s:16,a:1,r:18,shot:{v:3.9,dmg:74,r:.3,y:1.3,push:3,home:1,life:170},keys:[[0,'castW',.35],[12,'raise',.5],[26,'idle',.2]],rank:2},
  pull:  {s:14,a:1,r:30,shot:{v:13,dmg:40,r:.16,y:1.36,pull:1,life:26},keys:[[0,'crossW',.4],[11,'hurl',.75],[34,'idle',.2]],rank:2},
  rush:  {s:11,a:16,r:19,dmg:34,multi:6,hb:[.1,1.1,.6,1.8],lvl:'mid',stun:22,bs:13,push:3.4,vyLast:3.6,lim:'hN',keys:[[0,'castW',.35],[9,'rush',.6],[29,'idle',.2]],rank:2,dash:7.6,heavy:1,ghost:1},
  rise:  {s:5,a:15,r:30,dmg:48,multi:7,hb:[-.1,1,.7,2.3],lvl:'mid',stun:30,bs:14,push:1.4,vy:6.2,lim:'hN',keys:[[0,'upW',.6],[4,'up',.7],[34,'idle',.18]],rank:2,hop:5.4,inv:9,heavy:1,ghost:1},
  pillar:{s:20,a:1,r:24,pillar:1,dmg:86,keys:[[0,'castW',.35],[14,'raise',.6],[34,'idle',.2]],rank:2},
  quake: {s:20,a:4,r:26,dmg:80,hb:[-.6,2.5,0,.4],lvl:'low',stun:24,bs:15,push:3,vy:4.6,keys:[[0,'raise',.4],[15,'slam',.7],[38,'idle',.18]],rank:2,quake:1,heavy:1},
  tele:  {s:10,a:1,r:13,tele:1,keys:[[0,'crouch',.4],[11,'crossW',.6],[18,'idle',.3]],rank:2,inv:16},
  parry: {s:3,a:24,r:18,parry:1,keys:[[0,'parry',.6],[30,'idle',.2]],rank:2},
  dive:  {s:14,a:26,r:16,dmg:88,hb:[-.2,.9,.1,1.3],lvl:'over',stun:24,bs:15,push:5,vy:3.4,lim:'fF',keys:[[0,'tuck',.5],[13,'dive',.6]],rank:2,diveKick:1,heavy:1,ghost:1},
  sup:   {s:12,a:18,r:28,dmg:0,hb:[0,1.15,.4,1.9],lvl:'mid',sup:1,stun:30,bs:20,push:4,lim:'hN',keys:[[0,'castW',.4],[10,'rush',.65],[32,'idle',.2]],rank:3,dash:10,inv:16,heavy:1,ghost:1}
};

// Menus, HUD, input devices, flow.
const $=i=>document.getElementById(i),app=$('app'),store={get(k,d){try{return JSON.parse(localStorage.getItem('ironshroud.'+k))??d}catch(e){return d}},set(k,v){try{localStorage.setItem('ironshroud.'+k,JSON.stringify(v))}catch(e){}}};
const full=id=>`art/${id}_full.webp`,css=g=>`rgb(${g.map(v=>Math.round(Math.min(1,v)*255)).join()})`;
const SPK={n:'Special',f:'Forward + Special',d:'Down + Special',b:'Back + Special'};
const run={mode:'arcade',me:'abbot',op:'cardinal',stage:'skyline',ladder:[],at:0,step:0};G.cpu=[false,true];
const UI={
  say(t,ms=1000,c=''){const e=$('say');e.textContent=t;e.className='on '+c;if(!matchMedia('(prefers-reduced-motion:reduce)').matches)e.animate([{transform:'scale(1.7)',opacity:0},{transform:'scale(1)',opacity:1}],{duration:130,easing:'ease-out'});clearTimeout(this.st);this.st=setTimeout(()=>e.className='',ms)},
  combo(i,n,d){const e=$('c'+i);e.replaceChildren(Object.assign(document.createElement('b'),{textContent:n+' hits'}),d+' damage');e.classList.add('on');clearTimeout(this['t'+i]);this['t'+i]=setTimeout(()=>e.classList.remove('on'),900)},
  finHint(w){$('fh').textContent=w&&!G.cpu[w.i]?'Land any special to finish':''},
  pips(){G.f.forEach((f,i)=>{$('h'+i).querySelector('em').innerHTML=[0,1].map(n=>`<i class="${f.wins>n?'w':''}"></i>`).join('')})},
  hud(){G.f.forEach((f,i)=>{const h=$('h'+i),u=f.hp/f.max;h.querySelector('b').style.transform=`scaleX(${u})`;h.querySelector('s').style.transform=`scaleX(${f.ghostHp/f.max})`;h.querySelector('.bar').classList.toggle('low',u<.25);
      const m=$('m'+i);m.firstChild.style.transform=`scaleX(${f.meter/100})`;m.classList.toggle('full',f.meter>=100)});
    $('clock').textContent=G.train?'∞':G.timer;document.querySelector('#touch .x').classList.toggle('on',G.f[0].meter>=100)},
  results(w){const mine=w===G.f[0],arc=run.mode==='arcade',last=run.at>=run.ladder.length-1,L=$('ladder');L.hidden=!arc;
    $('rh').textContent=run.mode==='two'||!w?`${w.d.name} wins`:arc&&mine&&last?`${w.d.name} stands alone`:mine?'Victory':'Defeat';
    $('rp').textContent=arc?(mine?(last?'All five rivals are down. The arcade ladder is complete.':`Next: ${FIGHTERS[run.ladder[run.at+1]].name}. ${FIGHTERS[run.ladder[run.at+1]].line}`):`${w.d.name} ends the run at rival ${run.at+1} of ${run.ladder.length}. You can retry from here.`):`${w.d.name} takes the match against ${w.op.d.name}.`;
    const nx=run.at+(mine?1:0);L.innerHTML=run.ladder.map((id,i)=>`<i class="${i<nx?'won':i===nx?'nx':''}" style="background-image:url(${full(id)})"></i>`).join('');
    $('r1').textContent=arc?(mine?(last?'New run':'Next fight'):'Retry'):'Rematch';$('r2').textContent='Change fighter';
    $('r1').onclick=()=>{$('res').hidden=true;if(arc&&mine){if(last){newLadder()}else run.at++;}startMatch()};$('r2').onclick=()=>{$('res').hidden=true;openSelect(run.mode)};$('res').hidden=false;$('r1').focus({preventScroll:true})}
};
// ---- loading ----
async function boot(d){
  if(!GFX.init($('cv'))){$('ld').textContent='This browser has no WebGL2, which the arena needs. Try a current Safari, Chrome, Edge or Firefox.';return}
  $('line').innerHTML=[['xiu',36],['kestrel',93],['moth',49],['cardinal',82],['aster',61],['abbot',71]].map(([id,x])=>`<img src="${full(id)}" alt="" style="left:${x}%">`).join('');layLine();
  RIG=await(await fetch('art/rig.json')).json();
  const jobs=[['fore','art/fore.webp'],['upper','art/upper.webp']];for(const id of ORDER)for(const k of['body','front','leg'])jobs.push([`${id}_${k}`,`art/${id}_${k}.webp`]);jobs.push(['stage_skyline','art/stage_skyline.jpg',false]);
  let n=0;await Promise.all(jobs.map(j=>GFX.load(...j).then(()=>{$('ld').textContent=`Loading fighters, ${++n} of ${jobs.length}`})));
  $('ld').textContent='Six cloaked machines. One left standing.';$('menu').hidden=$('opts').hidden=false;if(matchMedia('(hover:none)').matches)$('two').hidden=true;
  if(d&&d.run&&FIGHTERS[d.run.me]){Object.assign(run,d.run);if(d.playing)startMatch()}
  requestAnimationFrame(loop)}
function layLine(){const t=innerWidth<innerHeight,o=t?[14,86,30,72,43,58]:innerHeight<460?[50,94,60,87,70,79]:[38,88,49,80,60,70];[...$('line').children].forEach((e,i)=>e.style.left=o[i]+'%')}
function layout(){app.classList.toggle('tall',innerHeight>innerWidth*1.15);layLine()}addEventListener('resize',layout);layout();
// ---- select ----
function openSelect(m){run.mode=m;run.step=0;show('sel');G.mode='menu';app.classList.remove('fight');
  $('tiles').innerHTML=ORDER.map(id=>`<button class="tile" data-id="${id}"><img src="${full(id)}" alt=""><span>${FIGHTERS[id].name}</span></button>`).join('');
  $('arenas').innerHTML=STAGE_ORDER.map(s=>`<button data-id="${s}" style="background-image:url(art/stage_${s}.jpg)">${STAGES[s].name}</button>`).join('');paintSel()}
function paintSel(){const s=run.step,duo=run.mode!=='arcade',sel=$('sel');sel.classList.toggle('duo',duo&&s>0);sel.classList.toggle('solo',!(duo&&s>0));
  $('sh').textContent=s===2?'Choose the arena':s===1?(run.mode==='two'?'Player 2, choose':'Choose your rival'):run.mode==='two'?'Player 1, choose':'Choose your fighter';
  $('p0').src=full(run.me);$('p1').src=full(run.op);$('p1').style.display=duo&&s>0?'':'none';
  const id=s===1?run.op:run.me,f=FIGHTERS[id];$('sn').textContent=s===2?'Versus':f.name;$('sl').textContent=s===2?`${FIGHTERS[run.me].name} against ${FIGHTERS[run.op].name}`:f.line;
  $('sm').innerHTML=s===2?'':Object.entries(f.sp).map(([k,v])=>`<div><dt>${SPK[k]}</dt><dd>${v[1]}</dd></div>`).join('')+`<div><dt>Overdrive</dt><dd>${f.sup}</dd></div>`;
  $('tiles').hidden=s===2;$('arenas').hidden=s!==2;$('go').textContent=(duo&&s<2)?'Next':'Fight';
  for(const t of $('tiles').children)t.classList.toggle('on',t.dataset.id===id);for(const t of $('arenas').children)t.classList.toggle('on',t.dataset.id===run.stage)}
const setSel=id=>{if(run.step===2)run.stage=id;else run[run.step?'op':'me']=id;SND.play('move');paintSel()};
$('tiles').onclick=$('arenas').onclick=e=>{const b=e.target.closest('button');if(b)setSel(b.dataset.id)};
const goSel=()=>{SND.play('pick');if(run.mode!=='arcade'&&run.step<2){run.step++;if(run.step===1&&run.op===run.me)run.op=ORDER.find(i=>i!==run.me);paintSel();return}if(run.mode==='arcade')newLadder();startMatch()};
$('go').onclick=goSel;$('back').onclick=()=>{if(run.step>0){run.step--;paintSel()}else home()};
function newLadder(){const a=ORDER.filter(i=>i!==run.me);for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}run.ladder=a;run.at=0}
// ---- flow ----
function show(id){for(const s of['title','sel','res','pause'])$(s).hidden=s!==id;const f=!id;$('hud').hidden=!f;$('touch').hidden=!f||!app.classList.contains('istouch')}
function home(){G.mode='menu';G.paused=false;SND.mode='menu';app.classList.remove('fight');show('title')}
async function startMatch(){const arc=run.mode==='arcade';if(arc){run.op=run.ladder[run.at];run.stage=STAGE_ORDER[run.at%5]}
  show(null);app.classList.add('fight');G.mode='loading';UI.say(STAGES[run.stage].name,1200);
  for(const s of STAGE_ORDER)if(s!==run.stage)GFX.drop('stage_'+s);await GFX.load('stage_'+run.stage,`art/stage_${run.stage}.jpg`,false);
  G.stage=run.stage;G.cpu=[false,run.mode!=='two'];G.train=run.mode==='train';G.diff=arc?Math.min(3,store.get('diff',1)+(run.at>=4?1:0)):store.get('diff',1);
  G.f=[new Fighter(run.me,0),new Fighter(run.op,1)];G.round=1;G.timer=60;G.phase='intro';G.pt=0;G.shots=[];G.pillars=[];G.parts=[];G.cine=null;G.paused=false;G.slowT=0;G.stop=0;G.cut=G.strike=G.flashSup=null;GFX.dim=0;GFX.cam.x=0;GFX.cam.D=6;
  G.f.forEach((f,i)=>{const h=$('h'+i);h.querySelector('.face').style.backgroundImage=`url(${full(f.id)})`;h.querySelector('strong').textContent=f.d.name;$('m'+i).style.setProperty('--g',css(f.d.glow))});$('c0').classList.remove('on');$('c1').classList.remove('on');UI.pips();UI.finHint(null);for(const I of inputs)I.buf={};
  SND.mode='fight';G.mode='fight'}
function pause(p){if(G.mode!=='fight'||G.phase==='over')return;G.paused=p;$('pause').hidden=!p;if(p){$('ph').textContent='Paused';controls(G.f[0].id);$('u1').textContent='Resume';$('u2').hidden=false}}
function controls(id){const t=app.classList.contains('istouch')||matchMedia('(hover:none)').matches,k=t?{}:{Punch:'J',Kick:'K',Special:'L',Block:'I',Overdrive:'O',Forward:'toward rival'},f=FIGHTERS[id];const sub=s=>s.replace(/Punch|Kick|Special|Block|Overdrive/g,m=>k[m]||m);
  const R=[...(t?[['Move, jump, crouch','Left pad']]:[['Move, jump, crouch','W A S D or arrows'],['Punch, Kick, Special, Block','J, K, L, I']]),['Jab combo','Punch, Punch, Punch'],['Launcher','Down + Punch'],['Long straight, long side kick','Forward + Punch or Kick'],['Sweep, block it low','Down + Kick'],['Throw, beats blocking','Block + Punch, close'],...Object.entries(f.sp).map(([a,v])=>[v[1],SPK[a]]),[f.sup+', full meter',t?'Overdrive':'Overdrive'],...(run.mode==='two'?[['Player 2 (arrows)','Num 1 2 3 0 or , . / M']]:[])];
  $('mv').innerHTML=R.map(([a,b])=>`<b>${a}</b><span>${sub(b)}</span>`).join('')}
$('pz').onclick=()=>pause(true);$('u1').onclick=()=>{if(G.mode==='fight')pause(false);else $('pause').hidden=true};$('u2').onclick=$('r3').onclick=home;
$('menu').onclick=e=>{const m=e.target.dataset.m;if(m){SND.start();SND.play('drum');openSelect(m)}};
$('how').onclick=()=>{controls(run.me);$('ph').textContent='Controls';$('u1').textContent='Close';$('u2').hidden=true;$('pause').hidden=false};
const paintOpt=()=>{[...$('diff').children].forEach((b,i)=>{b.classList.toggle('on',i===store.get('diff',1));b.setAttribute('aria-pressed',i===store.get('diff',1))});$('snd').textContent=SND.on?'Sound on':'Sound off'};
SND.on=store.get('sound',true);$('diff').onclick=e=>{const i=[...$('diff').children].indexOf(e.target);if(i>=0){store.set('diff',i);paintOpt()}};$('snd').onclick=()=>{SND.start();SND.mute(SND.on);store.set('sound',SND.on);paintOpt()};paintOpt();
addEventListener('pointerdown',()=>SND.start(),true);addEventListener('keydown',()=>SND.start(),true);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause(true)});addEventListener('blur',()=>{for(const I of inputs)for(const k of'lrudpkbsx')I[k]=0});
// ---- keyboard ----
const A={KeyA:'l',KeyD:'r',KeyW:'u',KeyS:'d',KeyJ:'p',KeyK:'k',KeyL:'s',KeyI:'b',KeyO:'x'},B={ArrowLeft:'l',ArrowRight:'r',ArrowUp:'u',ArrowDown:'d',Numpad1:'p',Numpad2:'k',Numpad3:'s',Numpad0:'b',NumpadEnter:'x',Comma:'p',Period:'k',Slash:'s',KeyM:'b',ShiftRight:'x'};
function key(e,on){if(G.mode==='fight'&&!G.paused&&G.phase!=='over'){let i=0,k=A[e.code];if(!k){k=B[e.code];i=run.mode==='two'?1:0}if(k){e.preventDefault();if(on&&!e.repeat){press(i,k)}inputs[i][k]=on?1:0}}
  if(!on)return;if(e.code==='Escape'){if(!$('pause').hidden)$('u1').click();else if(G.mode==='fight')pause(true);else if(!$('sel').hidden)$('back').click()}
  if(!$('sel').hidden){const L=run.step===2?STAGE_ORDER:ORDER,c=run.step===2?run.stage:run.step?run.op:run.me,d=/Left|KeyA/.test(e.code)?-1:/Right|KeyD/.test(e.code)?1:0;if(d){e.preventDefault();setSel(L[(L.indexOf(c)+d+L.length)%L.length])}if((e.code==='Enter'||e.code==='KeyJ')&&!e.repeat){e.preventDefault();goSel()}}}
addEventListener('keydown',e=>key(e,true));addEventListener('keyup',e=>key(e,false));
// ---- touch ----
function touchOn(){if(!app.classList.contains('istouch')){app.classList.add('istouch');if(G.mode==='fight')$('touch').hidden=false}}
if(matchMedia('(pointer:coarse)').matches)touchOn();addEventListener('touchstart',touchOn,{passive:true});
{const pad=$('pad'),nub=pad.firstElementChild;let id=null;const mv=e=>{const r=pad.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*2-1,y=(e.clientY-r.top)/r.height*2-1,l=Math.hypot(x,y)||1,q=Math.min(1,.62/l),I=inputs[0];nub.style.transform=`translate(${x*q*r.width/2}px,${y*q*r.height/2}px)`;
    I.l=x<-.3?1:0;I.r=x>.3?1:0;I.d=y>.42?1:0;const u=y<-.45?1:0;if(u&&!I.u)press(0,'u');I.u=u},up=e=>{if(e.pointerId!==id)return;id=null;nub.style.transform='';const I=inputs[0];I.l=I.r=I.u=I.d=0};
  pad.onpointerdown=e=>{id=e.pointerId;pad.setPointerCapture(id);mv(e)};pad.onpointermove=e=>{if(e.pointerId===id)mv(e)};pad.onpointerup=pad.onpointercancel=up;
  for(const b of document.querySelectorAll('#touch button')){const k=b.dataset.k;b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);b.classList.add('dn');press(0,k);inputs[0][k]=1};b.onpointerup=b.onpointercancel=()=>{b.classList.remove('dn');inputs[0][k]=0}}
  addEventListener('contextmenu',e=>e.preventDefault())}
// ---- gamepads ----
const pads=[{},{}];setInterval(()=>{let gp=[];try{gp=[...navigator.getGamepads()].filter(Boolean)}catch(e){}gp.slice(0,2).forEach((g,n)=>{const i=run.mode==='two'&&gp.length===1?1:run.mode==='two'?n:0,b=q=>g.buttons[q]?.pressed?1:0,x=g.axes[0]||0,y=g.axes[1]||0,now={l:b(14)||+(x<-.4),r:b(15)||+(x>.4),u:b(12)||+(y<-.55),d:b(13)||+(y>.5),p:b(2),k:b(0),s:b(3),b:b(7)||b(5),x:b(1)},o=pads[n];
  for(const k in now)if(now[k]!==(o[k]||0)){if(G.mode==='fight'){inputs[i][k]=now[k];if(now[k])press(i,k)}else if(now[k]&&!$('sel').hidden){const L=run.step===2?STAGE_ORDER:ORDER,c=run.step===2?run.stage:run.step?run.op:run.me;if(k==='l'||k==='r')setSel(L[(L.indexOf(c)+(k==='l'?-1:1)+L.length)%L.length]);if(k==='k')goSel()}}
  if(b(9)&&!o.st)pause(!G.paused);pads[n]={...now,st:b(9)}})},8);
const hot=window.claude?.hot;hot?.snapshot?.(()=>({run,playing:G.mode==='fight'}));if(hot?.ready)hot.ready(boot);else boot(hot?.data??{});

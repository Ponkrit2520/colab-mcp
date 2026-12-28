// All sound is synthesised: impacts, cloth, drums and a pentatonic score.
const SND={
  on:true, ctx:null,
  start(){if(this.ctx){if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{});return}
    try{const c=this.ctx=new(window.AudioContext||webkitAudioContext)();this.out=c.createGain();this.out.gain.value=this.on?.8:0;const k=c.createDynamicsCompressor();this.out.connect(k);k.connect(c.destination);
      this.mus=c.createGain();this.mus.gain.value=.42;this.mus.connect(this.out);
      const n=c.sampleRate*2,b=this.nb=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;
      const rl=c.sampleRate*1.8,r=c.createBuffer(2,rl,c.sampleRate);for(let ch=0;ch<2;ch++){const q=r.getChannelData(ch);for(let i=0;i<rl;i++)q[i]=(Math.random()*2-1)*Math.pow(1-i/rl,3)}
      this.rev=c.createConvolver();this.rev.buffer=r;const rg=c.createGain();rg.gain.value=.3;this.rev.connect(rg);rg.connect(this.out);
      this.next=c.currentTime+.1;this.step=0;setInterval(()=>this.tick(),60)}catch(e){this.ctx=null}},
  mute(m){this.on=!m;if(this.out)this.out.gain.setTargetAtTime(m?0:.8,this.ctx.currentTime,.03)},
  env(g,t,a,p,d){g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(p,t+a);g.gain.exponentialRampToValueAtTime(.0001,t+a+d)},
  noise(t,f,q,p,d,type='bandpass',to,wet,f2){const c=this.ctx,s=c.createBufferSource(),b=c.createBiquadFilter(),g=c.createGain();s.buffer=this.nb;s.loop=true;b.type=type;b.Q.value=q;b.frequency.setValueAtTime(f,t);if(f2)b.frequency.exponentialRampToValueAtTime(f2,t+d);
    this.env(g,t,.004,p,d);s.connect(b);b.connect(g);g.connect(to||this.out);if(wet)g.connect(this.rev);s.start(t,Math.random());s.stop(t+d+.1)},
  tone(t,f,f2,p,d,type='sine',to,wet){const c=this.ctx,o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);this.env(g,t,.004,p,d);o.connect(g);g.connect(to||this.out);if(wet)g.connect(this.rev);o.start(t);o.stop(t+d+.1)},
  ring(t,f,p,d){for(const[m,a]of[[1,1],[1.51,.6],[2.76,.45],[4.07,.25]])this.tone(t,f*m,0,p*a,d/Math.sqrt(m),'sine',null,true)},
  play(n,v=1){if(!this.ctx||!this.on)return;const t=this.ctx.currentTime,r=.92+Math.random()*.16;
    if(n==='hit'){this.noise(t,1500*r,.7,.7*v,.09);this.tone(t,170*r,48,.8*v,.16);this.ring(t,620*r,.06*v,.22)}
    else if(n==='heavy'){this.noise(t,900*r,.5,1*v,.2,'bandpass',null,true);this.tone(t,130*r,32,1.1*v,.34);this.ring(t,390*r,.13*v,.55);this.noise(t,4200,.8,.3,.06)}
    else if(n==='block'){this.ring(t,840*r,.13,.3);this.noise(t,3000,1,.25,.05);this.tone(t,220,120,.25,.07)}
    else if(n==='whoosh')this.noise(t,500*r,1.4,.2*v,.17,'bandpass',null,false,1900);
    else if(n==='cloth')this.noise(t,300*r,.8,.14,.2,'bandpass',null,false,700);
    else if(n==='step'){this.tone(t,85*r,42,.24*v,.07);this.noise(t,2300,1,.045,.03)}
    else if(n==='land'){this.tone(t,95,36,.6*v,.16);this.noise(t,500,.6,.24,.14);this.ring(t,300*r,.04,.3)}
    else if(n==='cast'){this.tone(t,220,880,.2,.3,'triangle',null,true);this.noise(t,900,2,.25,.3,'bandpass',null,true,4000)}
    else if(n==='thunder'){this.noise(t,2600,.4,1,.12);this.noise(t+.03,180,.5,1.2,.9,'lowpass',null,true);this.tone(t,80,26,.9,.7)}
    else if(n==='tele'){this.noise(t,3500,1.5,.3,.25,'bandpass',null,true,300)}
    else if(n==='gong'){this.ring(t,98,.42,3.4);this.ring(t+.01,146.3,.2,2.6);this.noise(t,500,.5,.3,.3,'bandpass',null,true)}
    else if(n==='drum'){this.tone(t,96,40,1.1,.5,'sine',null,true);this.noise(t,320,.7,.5,.08)}
    else if(n==='pick'){this.ring(t,523,.09,.35);this.noise(t,2400,1,.12,.04)}
    else if(n==='move')this.tone(t,700,520,.09,.05,'triangle');
    else if(n==='shatter')for(let i=0;i<14;i++){this.ring(t+i*.045+Math.random()*.03,300+Math.random()*1500,.05,.35);if(i%3===0)this.noise(t+i*.05,1800+Math.random()*2500,1.2,.3,.1)}
  },
  mode:'menu',
  tick(){const c=this.ctx;if(!this.on||c.state!=='running'||document.hidden){this.next=c.currentTime+.1;return}
    const fight=this.mode==='fight',bpm=this.mode==='finish'?66:fight?104:72,sx=60/bpm/4,M=this.mus;const sc=[0,1,5,7,8,12,13,17];const hz=n=>73.42*Math.pow(2,n/12);
    while(this.next<c.currentTime+.18){const t=this.next,s=this.step%16,bar=Math.floor(this.step/16),h=hash(this.step%128+bar%2*7);
      if(s===0&&bar%2===0){this.tone(t,hz(-12),0,.34,sx*30,'sawtooth',this.lp||(this.lp=(()=>{const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=190;f.connect(M);return f})()));this.tone(t,hz(-5+(bar%4?1:0)),0,.12,sx*28,'sine',M)}
      if(fight){if([0,3,6,10,12].includes(s))this.tone(t,s%6?118:92,38,s?.55:.9,.24,'sine',M);if([4,12].includes(s))this.noise(t,1300,.7,.38,.1,'bandpass',M);if(s%2===0||h>.7)this.noise(t,7200,1,.09,.03,'bandpass',M);
        if(s%4!==1&&h>.45)this.pluck(t,hz(sc[Math.floor(h*37)%5]),.16);if(bar%8===7&&s>=12)this.tone(t,100+s*8,45,.6,.14,'sine',M)}
      else{if(s===0||(s===10&&bar%2))this.tone(t,82,36,.6,.5,'sine',M);if(h>.76)this.pluck(t,hz(12+sc[Math.floor(h*53)%8]),.18)}
      this.next+=sx;this.step++}},
  pluck(t,f,p){this.tone(t,f*2.01,f*2,p,.5,'triangle',this.mus,true);this.tone(t,f*4,0,p*.3,.14,'square',this.mus)}
};

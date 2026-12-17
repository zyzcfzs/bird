'use strict';
(() => {
  const display = document.getElementById('game');
  const cabinet = document.getElementById('cabinet');
  const coast = document.getElementById('coast');
  const status = document.getElementById('status');
  const controls = Object.fromEntries(['action','pause','sound'].map(id => [id,document.getElementById(id)]));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const W = 256, X = 70, STEP = 1 / 120;
  const GRAVITY = 620, FLAP = -183, MAX_FALL = 300;
  const PIPE_WIDTH = 38, SPACING = 161;
  const BEST = 'puffin-post.best.v1', MUTE = 'puffin-post.mute.v1';
  const clamp = (n,lo,hi) => Math.min(hi,Math.max(lo,n));
  const randomInt = (a,b) => a + Math.floor(Math.random()*(b-a+1));
  let H = 432;
  let lastFrame = 0, accumulated = 0;

  function read(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function save(key,value) {
    try { localStorage.setItem(key,String(value)); } catch { /* Keep the session playable in private mode. */ }
  }
  const record = Number(read(BEST));
  const state = {
    mode:'ready', best:Number.isSafeInteger(record) && record>0 ? record : 0,
    previousBest:0, score:0, mail:0, streak:0, muted:read(MUTE)==='1',
    time:0, travel:0, y:0, vy:0, tilt:0, wingTime:0, pipes:[], sparks:[],
    pop:0, shake:0, hitTime:0, hover:'', pressed:'', trail:0
  };

  // Web Audio stays dormant until a player gesture. Each effect has a
  // short attack and release envelope to prevent clicks at the ends.
  let audio, master;
  function unlockAudio() {
    if(state.muted) return;
    try {
      if(!audio) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if(!AC) return;
        audio = new AC();
        master = audio.createGain();
        master.gain.value = .48;
        master.connect(audio.destination);
      }
      if(audio.state==='suspended'||audio.state==='interrupted') audio.resume().catch(()=>{});
    } catch { audio = null; master = null; }
  }
  function note(type,start,end,length,vol,delay=0) {
    if(state.muted || !audio || !master) return;
    const osc=audio.createOscillator(), gain=audio.createGain();
    const t=audio.currentTime+delay;
    osc.type=type;
    osc.frequency.setValueAtTime(start,t);
    osc.frequency.exponentialRampToValueAtTime(end,t+length);
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.exponentialRampToValueAtTime(vol,t+.008);
    gain.gain.exponentialRampToValueAtTime(.0001,t+length);
    osc.connect(gain); gain.connect(master);
    osc.start(t); osc.stop(t+length+.015);
    osc.onended=()=>{ osc.disconnect(); gain.disconnect(); };
  }
  function sound(kind) {
    if(kind==='flap') note('triangle',345,920,.122,.34);
    if(kind==='mail') note('sine',1175,1568,.115,.22);
    if(kind==='point') {
      note('square',784,784,.105,.11);
      note('square',1175,1175,.155,.12,.077);
    }
    if(kind==='hit') {
      note('sawtooth',180,38,.26,.29);
      note('triangle',290,49,.32,.35,.05);
    }
  }
  function toggleSound() {
    state.muted=!state.muted;
    save(MUTE,state.muted?1:0);
    unlockAudio();
    if(master && audio) master.gain.setTargetAtTime(state.muted?0:.48,audio.currentTime,.005);
    if(!state.muted) sound('point');
    syncControls();
  }

  function syncControls() {
    const label = {ready:'Click or Tap to Start',paused:'Resume',over:'Play Again'}[state.mode];
    const soundLabel=state.muted?'Unmute sound':'Mute sound';
    controls.sound.setAttribute('aria-label',soundLabel);
    controls.sound.title=soundLabel+' (M)';
    controls.sound.setAttribute('aria-pressed',String(state.muted));
    controls.pause.hidden=state.mode!=='playing';
    controls.action.hidden=!label;
    controls.action.textContent=label || '';
    for(const [key,b] of Object.entries(Art.layout(state.mode))) {
      Object.assign(controls[key].style,{
        left:b.x/W*100+'%',top:b.y/H*100+'%',width:b.w/W*100+'%',height:b.h/H*100+'%'
      });
    }
    state.hover='';
    state.pressed='';
  }

  // Keep the flight geometry constant during a run, including across
  // phone rotation and changes in the height of the browser toolbar.
  function resize() {
    const css=getComputedStyle(document.body);
    const width=document.documentElement.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight);
    const height=window.innerHeight-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom);
    const framed=width>540 && width/height>.69 && height>420;
    const inset=framed?Math.max(24,Math.round(height*.032)):0;
    const available=height-2*inset;
    if(state.mode==='ready') {
      H=framed?432:clamp(Math.round(W*available/width),400,534);
    }
    const scale=Math.min(width/W,available/H);
    const cw=Math.round(W*scale), ch=Math.round(H*scale);
    cabinet.style.width=cw+'px';
    cabinet.style.height=ch+'px';
    cabinet.classList.toggle('framed',framed);
    cabinet.style.setProperty('--step',Math.max(2,Math.round(scale*1.5))+'px');
    const showCoast=framed||width-cw>1||height-ch>1;
    coast.hidden=!showCoast;
    Art.configure(H,showCoast?Math.min(1920,Math.ceil(460*window.innerWidth/window.innerHeight)):0,460);
    syncControls();
    Art.draw(state);
  }

  function addPipe(x) {
    const last=state.pipes[state.pipes.length-1];
    const center0 = Math.round((H-38)*.5);
    const previous = last ? (last.top+last.bottom)/2 : center0;
    const reach = last ? 69 : 20;
    const center=randomInt(Math.max(106,previous-reach),Math.min(H-140,previous+reach));
    const halfGap=Math.max(48,56-Math.floor(state.score/3));
    state.pipes.push({x,w:PIPE_WIDTH,top:center-halfGap,bottom:center+halfGap,passed:false,collected:false});
  }
  function begin() {
    Object.assign(state,{
      mode:'playing', y:Math.round((H-38)*.5),vy:0,tilt:0,wingTime:0,
      previousBest:state.best,score:0,mail:0,streak:0,pop:0,shake:0,
      pipes:[],sparks:[],hitTime:0,trail:0
    });
    addPipe(W+6);
    status.textContent='Flight started. Score 0.';
    syncControls();
    flap();
  }
  function puff(x,y,kind,count) {
    if(reducedMotion.matches) return;
    for(let i=0;i<count;i++) {
      const isMail=kind==='mail', hit=kind==='hit', isStar=kind==='trail';
      state.sparks.push({
        x,y,vx:isMail||hit?randomInt(-72,72):randomInt(-95,-52),
        vy:isMail||hit?randomInt(-85,39):randomInt(-11,35),
        size:isStar?1:randomInt(1,2),life:(isMail || hit) ? .45 : .26,
        star:isMail||hit||isStar,
        color:i%2||isStar?'#ffcf39':'#fffef0'
      });
    }
  }
  function flap() {
    state.vy=FLAP;
    state.wingTime=0;
    state.tilt=-.31;
    puff(X-11,state.y+6,'flap',4);
    sound('flap');
  }
  function lose() {
    state.mode='hit';
    state.hitTime=0;
    state.shake=reducedMotion.matches?0:1;
    puff(X,state.y,'hit',10);
    sound('hit');
    syncControls();
  }
  function pause() {
    if(state.mode!=='playing') return;
    state.mode='paused';
    status.textContent='Paused. Click, tap or press Space to resume.';
    syncControls();
    Art.draw(state);
  }
  function resume() {
    state.mode='playing';
    lastFrame=0;
    accumulated=0;
    status.textContent='Resumed.';
    syncControls();
    flap();
  }

  function circleHitsRect(cx,cy,r,x,y,w,h) {
    const dx=cx-clamp(cx,x,x+w),dy=cy-clamp(cy,y,y+h);
    return dx*dx+dy*dy <= r*r;
  }
  function touchesPipe(p,bird) {
    // Separate tests for the narrower shaft and the striped collar.
    const hit=(x,y,w,h)=>circleHitsRect(bird.x,bird.y,bird.r,x,y,w,h);
    return hit(p.x,p.top-16,p.w,16) || hit(p.x,p.bottom,p.w,16)
      || hit(p.x+3,0,p.w-6,p.top-16) || hit(p.x+3,p.bottom+16,p.w-6,H-p.bottom-16);
  }
  function fly(dt) {
    const speed=Math.min(112,88+state.score*1.15);
    state.travel+=speed*dt;
    state.vy=Math.min(MAX_FALL,state.vy+GRAVITY*dt);
    state.y+=state.vy*dt;
    if(state.y<12) { state.y=12; state.vy=Math.max(0,state.vy); }
    state.wingTime+=dt;
    state.pop=Math.max(0,state.pop-dt);
    const target=clamp((state.vy-32)*.0055,-.31,1.25);
    state.tilt+=(target-state.tilt)*(1-Math.exp(-12*dt));

    // A forgiving circular body and a second small circle for the beak.
    // The wing tips, scarf and feet do not cost a life.
    const body={x:X,y:state.y,r:10};
    const beak={x:X+11*Math.cos(state.tilt),y:state.y+11*Math.sin(state.tilt),r:3};
    if(Math.max(state.y+10,beak.y+3)>=H-38) return lose();
    if(state.streak>=3) {
      state.trail-=dt;
      if(state.trail<=0) { puff(X-13,state.y,'trail',1); state.trail=.066; }
    }
    for(const p of state.pipes) {
      p.x-=speed*dt;
      if(touchesPipe(p,body) || touchesPipe(p,beak)) return lose();
      if(!p.passed && !p.collected &&
         circleHitsRect(X,state.y,11,p.x+p.w/2-7,(p.top+p.bottom)/2-5,15,11)) {
        p.collected=true;
        state.mail++;
        state.streak++;
        puff(p.x+p.w/2,(p.top+p.bottom)/2,'mail',9);
        sound('mail');
      }
      if(!p.passed && p.x+p.w<X-body.r) {
        p.passed=true;
        if(!p.collected) state.streak=0;
        state.score++;
        state.pop=.14;
        if(state.score>state.best) {
          state.best=state.score;
          save(BEST,state.best);
        }
        status.textContent='Score '+state.score+'. Letters '+state.mail+'.';
        sound('point');
      }
    }
    if(state.pipes[0].x+PIPE_WIDTH<0) state.pipes.shift();
    const end=state.pipes[state.pipes.length-1];
    if(!end || end.x<=W-SPACING) addPipe(end?end.x+SPACING:W);
  }
  function step(dt) {
    if(state.mode==='paused') return;
    state.time+=dt;
    if(state.mode==='ready') {
      state.travel+=dt*9;
    } else if(state.mode==='playing') {
      fly(dt);
    } else if(state.mode==='hit') {
      state.hitTime+=dt;
      state.shake=reducedMotion.matches?0:Math.max(0,1-state.hitTime/.22);
      if(state.hitTime>=.42) {
        state.mode='over';
        status.textContent='Game Over. Score '+state.score+'. Best '+state.best+'. Letters '+state.mail+'. Play Again.';
        syncControls();
      }
    }
    for(let i=state.sparks.length-1;i>=0;i--) {
      const p=state.sparks[i];
      p.x+=p.vx*dt; p.y+=p.vy*dt; p.vy+=dt*97;
      p.life-=dt;
      if(p.life<=0) state.sparks.splice(i,1);
    }
  }
  function frame(now) {
    if(!lastFrame) lastFrame=now;
    accumulated+=clamp((now-lastFrame)/1000,0,.1);
    lastFrame=now;
    while(accumulated>=STEP) {
      step(STEP);
      accumulated-=STEP;
    }
    Art.draw(state);
    requestAnimationFrame(frame);
  }

  function primary() {
    unlockAudio();
    if(state.mode==='ready'||state.mode==='over') begin();
    else if(state.mode==='paused') resume();
    else if(state.mode==='playing') flap();
  }
  display.addEventListener('pointerdown',e=>{
    if(!e.isPrimary || e.button!==0) return;
    e.preventDefault();
    if(document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
    if(state.mode!=='over') primary();
  });
  for(const [key,button] of Object.entries(controls)) {
    button.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse') state.hover=key;});
    button.addEventListener('pointerleave',()=>{state.hover='';state.pressed='';});
    button.addEventListener('pointerdown',()=>{state.pressed=key;});
    button.addEventListener('pointercancel',()=>{state.pressed='';});
    button.addEventListener('pointerup',()=>{state.pressed='';});
    button.addEventListener('click',e=>{
      if(e.detail>0) button.blur();
      if(key==='sound') toggleSound();
      else if(key==='pause') pause();
      else primary();
    });
  }
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey) return;
    if(e.code==='Space'||e.key===' ') {
      if(e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) return;
      e.preventDefault();
      if(!e.repeat) primary();
    } else if(!e.repeat && e.code==='KeyM') {
      toggleSound();
    } else if(!e.repeat && (e.code==='KeyP'||e.code==='Escape')) {
      if(state.mode==='playing') pause();
      else if(state.mode==='paused') primary();
    } else if(e.code==='Enter' && !e.repeat && !(e.target instanceof HTMLButtonElement) && state.mode!=='playing') {
      primary();
    }
  });
  window.addEventListener('contextmenu',e=>e.preventDefault());
  window.addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden) pause();
    lastFrame=0;
    accumulated=0;
  });
  window.addEventListener('blur',pause);
  window.addEventListener('storage',e=>{
    if(e.key===BEST && Number.isSafeInteger(Number(e.newValue))) state.best=Math.max(state.best,Number(e.newValue));
  });
  resize();
  requestAnimationFrame(frame);
})();

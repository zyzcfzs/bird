'use strict';
(() => {
  const display = document.getElementById('game');
  const cabinet = document.getElementById('cabinet');
  const coast = document.getElementById('coast');
  const status = document.getElementById('status');
  const controls = Object.fromEntries(['action','pause','sound','prev','next'].map(id => [id,document.getElementById(id)]));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const W = 256, X = 78, STEP = 1 / 120;
  // World units are independent of the screen's pixel density.
  const GRAVITY = 1240, FLAP = -298, MAX_FALL = 410;
  const PIPE_WIDTH = 38, SPACING = 154, SPEED = 114;
  // Keep the existing version's storage keys so returning players retain records.
  const BEST = 'puffin-post.best.v1', MUTE = 'puffin-post.mute.v1', SKIN = 'puffin-dash.skin.v1';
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
  const selected = Art.skinNames.indexOf(read(SKIN));
  const state = {
    mode:'ready', best:Number.isSafeInteger(record) && record>0 ? record : 0,
    previousBest:0, score:0, skin:Math.max(0,selected), muted:read(MUTE)==='1',
    time:0, travel:0, x:X, y:0, vy:0, tilt:0, wingTime:0, pipes:[], sparks:[],
    pop:0, shake:0, hitTime:0, hover:'', pressed:''
  };

  // Web Audio stays dormant until a player gesture. Each effect has a
  // short fade in and out to prevent clicks at the ends.
  let audio, master, flapBuffer;
  // One reusable triangle sweep for touch input. A new tap only needs
  // a lightweight source, with no frequency ramps or gain graph to set up.
  function prepareFlap() {
    const rate=24000, length=.122, attack=.008;
    const buffer=audio.createBuffer(1,Math.ceil(length*rate),rate);
    const samples=buffer.getChannelData(0);
    const pitchStep=(920/345)**(1/(length*rate));
    const up=(.34/.0001)**(1/(attack*rate));
    const down=(.0001/.34)**(1/((length-attack)*rate));
    let phase=0,pitch=345/rate,volume=.0001;
    for(let i=0;i<samples.length;i++) {
      samples[i]=(1-4*Math.abs(phase-.5))*volume;
      phase=(phase+pitch)%1;
      pitch*=pitchStep;
      volume*=i<attack*rate ? up : down;
    }
    return buffer;
  }
  function unlockAudio() {
    if(state.muted) return;
    try {
      if(!audio) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if(!AC) return;
        audio = new AC({latencyHint:'interactive'});
        master = audio.createGain();
        master.gain.value = .48;
        master.connect(audio.destination);
        if(Art.mobile && audio.createBuffer && audio.createBufferSource) {
          try { flapBuffer=prepareFlap(); } catch { flapBuffer=null; }
        }
      }
      if(audio.state==='suspended'||audio.state==='interrupted') audio.resume().catch(()=>{});
    } catch { audio = null; master = null; flapBuffer = null; }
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
    if(kind==='flap') {
      if(!audio || !master || state.muted) return;
      if(flapBuffer) {
        const source=audio.createBufferSource();
        source.buffer=flapBuffer;
        source.connect(master);
        source.start();
      } else note('triangle',345,920,.122,.34);
    }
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
    controls.prev.hidden=controls.next.hidden=!canChoose();
    controls.action.hidden=!label;
    controls.action.textContent=label || '';
    for(const [key,b] of Object.entries(Art.layout(state.mode))) {
      Object.assign(controls[key].style,{
        left:b.x/W*100+'%',top:b.y/H*100+'%',width:b.w/W*100+'%',height:b.h/H*100+'%'
      });
    }
    state.hover='';
    state.pressed='';
    invalidate();
  }

  function canChoose() {
    return state.mode==='ready' || state.mode==='over';
  }
  function choose(delta) {
    if(!canChoose()) return;
    const names=Art.skinNames;
    state.skin=(state.skin+delta+names.length)%names.length;
    save(SKIN,names[state.skin]);
    status.textContent=names[state.skin]+' selected. Skin '+(state.skin+1)+' of '+names.length+'.';
    invalidate();
  }

  // Keep the flight geometry constant during a run, including across
  // phone rotation and changes in the height of the browser toolbar.
  let lastWidth=0,lastHeight=0,resizeTimer;
  function onResize() {
    if(!Art.mobile) return resize();
    // Coalesce toolbar changes. An orientation change gets an immediate fit.
    clearTimeout(resizeTimer);
    if(document.documentElement.clientWidth!==lastWidth) resize();
    else resizeTimer=setTimeout(resize,95);
  }
  function resize() {
    const viewportWidth=document.documentElement.clientWidth;
    if(viewportWidth===lastWidth && window.innerHeight===lastHeight) return;
    lastWidth=viewportWidth;
    lastHeight=window.innerHeight;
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
    Art.configure(H,showCoast?Math.min(1920,Math.ceil(460*window.innerWidth/window.innerHeight)):0,460,PIPE_WIDTH);
    syncControls();
  }

  function addPipe(x) {
    const last=state.pipes[state.pipes.length-1];
    const center0 = Math.round((H-38)*.5);
    const previous = last ? (last.top+last.bottom)/2 : center0;
    // Bound the change between neighbors so the steepest climb is reachable.
    const reach = last ? 106 : 84;
    const center=randomInt(Math.max(90,previous-reach),Math.min(H-128,previous+reach));
    const halfGap=45-Math.min(3,Math.floor(state.score/5));
    state.pipes.push({x,w:PIPE_WIDTH,top:center-halfGap,bottom:center+halfGap,passed:false});
  }
  function begin() {
    Object.assign(state,{
      mode:'playing', y:Math.round((H-38)*.5),vy:0,tilt:0,wingTime:0,
      previousBest:state.best,score:0,pop:0,shake:0,
      pipes:[],sparks:[],hitTime:0
    });
    lastFrame=0;
    accumulated=0;
    addPipe(W+6);
    status.textContent='Flight started. Score 0.';
    syncControls();
    flap();
  }
  function puff(x,y,kind,count) {
    if(reducedMotion.matches) return;
    const hit=kind==='hit';
    if(Art.mobile && !hit) count=2;
    for(let i=0;i<count;i++) {
      state.sparks.push({
        x,y,vx:hit?randomInt(-72,72):randomInt(-95,-52),
        vy:hit?randomInt(-85,39):randomInt(-11,35),
        size:randomInt(1,2),life:hit ? .42 : .22,
        star:hit,color:i%2?'#ffcf39':'#fffef0'
      });
    }
  }
  function flap() {
    state.vy=FLAP;
    state.wingTime=0;
    state.tilt=-.31;
    puff(X-11,state.y+6,'flap',4);
    sound('flap');
    invalidate();
  }
  function lose() {
    state.mode='hit';
    persistBest();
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
  function touchesPipe(p,x,y,r) {
    // The outside edge of a collar is slightly wider than the shaft.
    if(x+r<p.x || x-r>p.x+p.w || (y-r>p.top && y+r<p.bottom)) return false;
    return circleHitsRect(x,y,r,p.x,p.top-16,p.w,16)
      || circleHitsRect(x,y,r,p.x,p.bottom,p.w,16)
      || circleHitsRect(x,y,r,p.x+3,0,p.w-6,p.top-16)
      || circleHitsRect(x,y,r,p.x+3,p.bottom+16,p.w-6,H-p.bottom-16);
  }
  function persistBest() {
    if(state.best>state.previousBest && !(Number(read(BEST))>=state.best)) save(BEST,state.best);
  }
  function fly(dt) {
    const distance=SPEED*dt;
    state.travel+=distance;
    state.vy=Math.min(MAX_FALL,state.vy+GRAVITY*dt);
    state.y+=state.vy*dt;
    if(state.y<12) { state.y=12; state.vy=Math.max(0,state.vy); }
    state.wingTime+=dt;
    state.pop=Math.max(0,state.pop-dt);
    const target=clamp((state.vy-40)*.004,-.31,1.25);
    state.tilt+=(target-state.tilt)*(1-Math.exp(-12*dt));

    // Hats, scarves, and wing positions never change either hit circle.
    const bodyR=10.5, beakX=X+11*Math.cos(state.tilt), beakY=state.y+11*Math.sin(state.tilt);
    if(Math.max(state.y+bodyR,beakY+3)>=H-38) return lose();
    for(const p of state.pipes) {
      p.x-=distance;
      if(p.passed) continue;
      if(touchesPipe(p,X,state.y,bodyR)||touchesPipe(p,beakX,beakY,3)) return lose();
      if(p.x+p.w<X-bodyR) {
        p.passed=true;
        state.score++;
        state.pop=.14;
        state.best=Math.max(state.best,state.score);
        status.textContent='Score '+state.score+'.';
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
        status.textContent='Game Over. Score '+state.score+'. Best '+state.best+'. Play Again.';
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
  // Paused and finished screens only redraw when an input changes them.
  // During a flight, take fixed physics steps and paint on the display clock.
  let queued=false,dirty=true,lastPaint=-Infinity;
  function queue() {
    if(queued || document.hidden) return;
    queued=true;
    requestAnimationFrame(frame);
  }
  function invalidate() {
    dirty=true;
    queue();
  }
  function frame(now) {
    queued=false;
    if(document.hidden) return;
    if(!lastFrame) lastFrame=now;
    const elapsed=clamp((now-lastFrame)/1000,0,.1);
    lastFrame=now;
    if(state.mode==='ready') {
      step(elapsed);
      if(!dirty && now-lastPaint<1000/30-.5) { queue(); return; }
    } else if(state.mode==='playing'||state.mode==='hit') {
      accumulated+=elapsed;
      while(accumulated>=STEP) {
        step(STEP);
        accumulated-=STEP;
      }
    }
    // During a partial tick, project the visible position by less than
    // 8.34 ms. Variable refresh rates do not change the collision tests.
    const partial=state.mode==='playing' ? accumulated : 0;
    Art.draw(state,SPEED*partial,state.vy*partial);
    lastPaint=now;
    dirty=false;
    if(state.mode!=='paused' && state.mode!=='over') queue();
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
  // Some browsers grant audio permission on release. Keep the flap on
  // contact and retry a suspended context without triggering another flap.
  window.addEventListener('pointerup',e=>{
    if(e.pointerType==='touch' && audio?.state==='suspended') unlockAudio();
  },{passive:true});
  for(const [key,button] of Object.entries(controls)) {
    let handledOnContact=false;
    button.addEventListener('pointerenter',e=>{
      if(e.pointerType==='mouse') { state.hover=key; invalidate(); }
    });
    button.addEventListener('pointerleave',()=>{state.hover='';state.pressed='';invalidate();});
    button.addEventListener('pointerdown',e=>{
      if(!e.isPrimary || e.button!==0) return;
      handledOnContact=key==='action' && e.pointerType==='touch';
      if(handledOnContact) {
        // Begin, resume, and retry on contact, like an ordinary flap.
        // The click handler below ignores a subsequent synthetic click.
        e.preventDefault();
        primary();
        return;
      }
      state.pressed=key;
      invalidate();
    });
    button.addEventListener('pointercancel',()=>{state.pressed='';invalidate();});
    button.addEventListener('pointerup',()=>{state.pressed='';invalidate();});
    button.addEventListener('click',e=>{
      if(e.detail>0) button.blur();
      if(handledOnContact && e.detail>0) return;
      if(key==='sound') toggleSound();
      else if(key==='pause') pause();
      else if(key==='next'||key==='prev') choose(key==='next'?1:-1);
      else if(!button.hidden) primary();
    });
  }
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey) return;
    if(canChoose() && (e.code==='ArrowLeft'||e.code==='ArrowRight')) {
      e.preventDefault();
      if(!e.repeat) choose(e.code==='ArrowLeft'?-1:1);
    } else if(e.code==='Space'||e.key===' ') {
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
  window.addEventListener('resize',onResize);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden) { pause(); persistBest(); }
    else invalidate();
    lastFrame=0;
    accumulated=0;
  });
  window.addEventListener('blur',pause);
  window.addEventListener('pagehide',persistBest);
  window.addEventListener('storage',e=>{
    if(e.key===BEST && Number.isSafeInteger(Number(e.newValue))) {
      state.best=Math.max(state.best,Number(e.newValue));
      invalidate();
    }
  });
  resize();
  status.textContent='Choose a skin with the arrows. '+Art.skinNames[state.skin]+' selected.';
})();

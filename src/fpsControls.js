// Input only. This module never derives a shot direction from the camera.
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
// Independent units: head radians/pixel, cue metres/pixel, body metres/second.
export const INPUT_TUNING=Object.freeze({look:.0022*.7,stroke:.0018,walk:1.15,aimWalk:1.15*.30});
export const wrapAngle = a => Math.atan2(Math.sin(a),Math.cos(a));
export function keyCode(e){
  if(e.code)return e.code;
  // Accessibility/virtual keyboards can send trusted events without a scan code.
  if(/^[wasd]$/i.test(e.key))return `Key${e.key.toUpperCase()}`;
  return ({' ':'Space',Spacebar:'Space',Shift:'ShiftLeft',Control:'ControlLeft',Escape:'Escape'})[e.key] || '';
}
export function inputIntent(keys) {
  const x=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
  const z=Number(keys.has('KeyW'))-Number(keys.has('KeyS'));
  return {x,z,mode:keys.has('ControlLeft') || keys.has('ControlRight') ? 'tip'
    :keys.has('ShiftLeft') || keys.has('ShiftRight') ? 'cue':'body'};
}
// Integral of the hold acceleration, so a tap and a held key are independent of FPS.
export function holdDistance(t,dt,slow,fast,ramp=1.2) {
  const integral=s=>slow*s+(fast-slow)*(s<ramp?s*s/(2*ramp):s-ramp/2);
  return integral(t+dt)-integral(t);
}
export function walkStep(p,dx,dz,table,radius=.18) {
  const ex=table.length/2+(table.railEndWidth??table.railWidth)+radius;
  const ez=table.width/2+table.railWidth+radius;
  const valid=(x,z)=>Math.abs(x)<=2.8 && z>=-2.25 && z<=2.25 &&
    !(Math.abs(x)<ex && Math.abs(z)<ez) &&
    ![-2.15,0,2.15].some(cx=>z>1.70 && x>cx-.75 && x<cx+.50);
  let x=p.x,z=p.z;
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.02));
  for(let i=0;i<n;i++) {
    if(valid(x+dx/n,z+dz/n)){x+=dx/n;z+=dz/n;}
    else {if(valid(x+dx/n,z))x+=dx/n;if(valid(x,z+dz/n))z+=dz/n;}
  }
  return {...p,x,z};
}
export class ManualStroke {
  constructor(g,time,sensitivity=INPUT_TUNING.stroke) {
    this.sensitivity=sensitivity;
    this.offset=Math.min(.015,g.maxBack);this.maxBack=g.maxBack;this.maxFollow=g.maxFollow;
    this.start=time;this.last=time;this.samples=[];this.back=this.offset;this.hit=false;
    this.speed=0;this.acceleration=0;this.follow=0;this.released=false;
    this.maxSpeed=Number.isFinite(g.maxSpeed)?g.maxSpeed:Infinity;
    this.contactTime=null;this.contactCount=0;
    this.inForward=false;this.forwardStartTime=time;this.forwardStart=this.offset;this.impactBack=null;
    this.samplePeriod=.008;
  }
  move(pixels,time) {
    if(!Number.isFinite(pixels)||!Number.isFinite(time)||time<=this.last)return null;
    const elapsed=(time-this.last)/1000,raw=pixels*this.sensitivity;
    const idle=elapsed>.12;
    // Mouse events cease while the hand is still. On resuming, the silence is
    // not an extremely slow stroke. Estimate the active packet interval from
    // recent input (not render FPS), allowing enough time for the speed cap.
    const dt=idle?Math.min(elapsed,Math.max(this.samplePeriod,Math.abs(raw)/this.maxSpeed)):elapsed;
    if(!idle&&elapsed<=.04)this.samplePeriod=this.samplePeriod*.5+elapsed*.5;
    const segmentStart=time-dt*1000,old=this.offset,previousSpeed=idle?0:this.speed;
    const displacement=clamp(raw,-this.maxSpeed*dt,this.maxSpeed*dt);
    const next=clamp(old+displacement,-this.maxFollow,this.maxBack);
    if(displacement>0||idle)this.inForward=false;
    if(displacement<0&&(!this.inForward||idle)){this.inForward=true;this.forwardStart=old;this.forwardStartTime=segmentStart;}
    // Contact lies inside this event's segment. Its incoming velocity must be
    // measured BEFORE the follow-through stop clips the remaining displacement.
    // Backward samples do not dilute a later forward segment.
    const crossing=old>=0 && next<=0 && displacement<0;
    const incoming=-displacement/dt;
    this.speed=crossing?incoming:(old-next)/dt;
    this.acceleration=(this.speed-previousSpeed)/dt;
    this.samples.push({time,offset:next,speed:this.speed,acceleration:this.acceleration});
    if(this.samples.length>120)this.samples.shift();
    if(crossing&&!this.hit){this.contactTime=segmentStart+dt*1000*old/-displacement;this.impactBack=Math.max(0,this.forwardStart);this.contactCount++;}
    this.last=time;this.offset=next;this.back=Math.max(this.back,next);this.follow=Math.max(this.follow,-next);
    return !this.hit && crossing ? Math.max(0,incoming) : null;
  }
}
export class FpsControls {
  constructor(canvas,menu,callbacks) {
    this.settings={};this.canvas=canvas;this.menu=menu;this.cb=callbacks;this.keys=new Set();
    this.yaw=0;this.pitch=0;this.ready=false;this.returning=false;this.stroke=null;
    this.hold=0;this.signature='';this.tipClock=0;this.moveClock=0;this.tipTravel=0;this.pendingTip=null;this.pendingMove=null;this.disposers=[];this.controlTime=performance.now();
    const on=(el,name,fn,options)=>{el.addEventListener(name,fn,options);this.disposers.push(()=>el.removeEventListener(name,fn,options));};
    const clear=()=>this.resetInput();
    on(document,'pointerlockchange',()=>{
      menu.hidden=this.locked;clear();callbacks.menu?.(!this.locked);
      if(this.locked){canvas.focus();this.ready=true;}
      else {navigator.keyboard?.unlock();document.exitFullscreen?.().catch(()=>{});}
    });
    on(document,'pointerlockerror',()=>{menu.hidden=false;menu.querySelector('[data-error]').textContent=
      document.hasFocus() ? '마우스 잠금을 시작하지 못했습니다. 게임 시작을 다시 눌러 주세요.'
        : '게임 창에 키보드 포커스가 없습니다. 이 창을 활성화하고 게임 시작을 눌러 주세요.';});
    on(window,'blur',clear);
    on(document,'visibilitychange',()=>{if(document.hidden)clear();});
    on(window,'keydown',e=>{
      this.lastKey={code:e.code,key:e.key,trusted:e.isTrusted};
      const code=keyCode(e);
      if(!this.locked){if(code==='Escape'){menu.hidden=false;callbacks.menu?.(true);}return;}
      if(['KeyW','KeyA','KeyS','KeyD','Space','ShiftLeft','ShiftRight','ControlLeft','ControlRight','Escape'].includes(code)){
        e.preventDefault();e.stopImmediatePropagation();
        if(code==='Escape'){document.exitPointerLock();return;}
        this.update(clamp((e.timeStamp-this.controlTime)/1000,0,.05),e.timeStamp);
        this.keys.add(code);
        if(code==='Space' && !e.repeat && !this.stroke){this.flushFineInput();callbacks.toggle();}
      }
    },true);
    on(window,'keyup',e=>{
      if(this.locked){e.preventDefault();e.stopImmediatePropagation();this.update(clamp((e.timeStamp-this.controlTime)/1000,0,.05),e.timeStamp);}
      if(this.locked)this.flushFineInput();
      this.keys.delete(keyCode(e));
    },true);
    on(window,'mousemove',e=>{
      if(!this.locked)return;
      this.pointerMotion(e.movementX,e.movementY,e.timeStamp);
    },true);
    on(window,'mousedown',e=>{
      if(!this.locked)return;
      e.preventDefault();e.stopImmediatePropagation();
      if(e.button===2 && !this.stroke && !callbacks.standing())this.returning=true;
      if(e.button===0)this.beginStroke(e.timeStamp);
    },true);
    on(window,'mouseup',e=>{if(this.locked){e.preventDefault();e.stopImmediatePropagation();if(e.button===0)this.endStroke();}},true);
    on(canvas,'contextmenu',e=>e.preventDefault());
    // No legacy pointer-drag listeners remain. Do not cancel pointerdown here:
    // cancelling it suppresses the compatibility mousedown needed by stroking.
    menu.querySelector('[data-start]').onclick=async()=>{
      callbacks.resume?.();
      canvas.focus();
      try {
        // Keyboard Lock in fullscreen also captures browser shortcuts such as Ctrl+W.
        // Unsupported browsers keep the warning visible; never silently claim support.
        // Pointer Lock checks activation without consuming it. Fullscreen consumes
        // activation, so it must be requested second, before awaiting either promise.
        const pointer=canvas.requestPointerLock();
        const full=document.fullscreenElement ? Promise.resolve() : document.documentElement.requestFullscreen?.();
        await full;
        await pointer;
        try {if(!navigator.keyboard?.lock)throw new Error('Keyboard Lock unavailable');await navigator.keyboard.lock(['KeyW','KeyA','KeyS','KeyD']);}
        catch {const warning='Ctrl 키 잠금을 사용할 수 없습니다. Ctrl+W는 탭을 닫을 수 있으므로 Chrome/Edge에서 키보드 잠금을 허용해 주세요.';
          menu.querySelector('[data-error]').textContent=warning;
          callbacks.warning?.(warning);
        }
      }catch(error){menu.querySelector('[data-error]').textContent=`게임 시작 실패: ${error.message}`;}
    };
  }
  get locked(){return document.pointerLockElement===this.canvas;}
  resetInput(){
    // Focus/lock transitions cancel queued movement, rather than replaying it
    // when a later keyup arrives in a different pose or menu.
    this.keys.clear();this.pendingTip=this.pendingMove=null;
    this.tipTravel=this.tipClock=this.moveClock=this.hold=0;this.signature='';
    this.returning=false;this.controlTime=performance.now();this.endStroke();
  }
  beginStroke(time){if(!this.stroke){this.flushFineInput();const g=this.cb.begin();if(g){this.returning=false;this.stroke=new ManualStroke(g,time,this.settings?.stroke??INPUT_TUNING.stroke);}}}
  pointerMotion(dx,dy,time){
    if(dx===0 && dy===0)return;
    if(this.stroke){
      if(dx===0)return;
      const speed=this.stroke.move(-dx,time);
      if(speed!==null && speed>=this.cb.minSpeed && !this.stroke.hit){
        this.stroke.contactBlocked=false;this.stroke.hit=true;this.stroke.impactSpeed=speed;this.cb.hit(speed,this.stroke);
      }else if(speed!==null && !this.stroke.hit){
        // Below the simulation's minimum valid speed, rest at the contact plane
        // instead of letting an unstruck cue pass through the cue ball.
        this.stroke.offset=0;this.stroke.follow=0;this.stroke.contactBlocked=true;
      }
    }else{
      this.returning=false;this.yaw-=dx*(this.settings?.look??INPUT_TUNING.look);this.pitch=clamp(this.pitch-dy*(this.settings?.look??INPUT_TUNING.look),-1.35,1.35);
      if(!this.cb.standing()){
        const a=this.cb.aimView();this.yaw=a.yaw+clamp(wrapAngle(this.yaw-a.yaw),-1.4,1.4);
        this.pitch=clamp(this.pitch,a.pitch-.8,a.pitch+.8);
      }
    }
  }
  endStroke(){if(this.stroke){const s=this.stroke;s.released=true;this.stroke=null;this.cb.end(s);}}
  setView(yaw,pitch){this.yaw=yaw;this.pitch=pitch;this.ready=true;}
  flushFineInput(){
    const tip=this.pendingTip,move=this.pendingMove;
    this.pendingTip=this.pendingMove=null;this.tipTravel=this.tipClock=this.moveClock=0;
    if(tip)this.cb.tip(...tip);
    if(move)this.cb.move(...move);
  }
  update(dt,now=performance.now()) {
    this.controlTime=now;
    if(!this.locked || this.stroke)return;
    this.stepInput(dt);
  }
  stepInput(dt) {
    if(this.stroke)return;
    if(this.returning){const a=this.cb.aimView(),k=1-Math.exp(-dt*12);
      this.yaw+=wrapAngle(a.yaw-this.yaw)*k;this.pitch+=(a.pitch-this.pitch)*k;
      if(Math.abs(wrapAngle(a.yaw-this.yaw))+Math.abs(a.pitch-this.pitch)<.001)this.returning=false;
    }
    if(!this.cb.canControl())return;
    const i=inputIntent(this.keys),signature=`${i.mode}/${i.x}/${i.z}`;
    if(signature!==this.signature){this.flushFineInput();this.hold=0;this.signature=signature;this.tipClock=this.moveClock=0;}
    if(!i.x && !i.z)return;
    if(i.mode==='cue')this.cb.cue(-i.x*holdDistance(this.hold,dt,.012,.20)*(this.settings?.cueYaw??.2)/.2,i.z*holdDistance(this.hold,dt,.6,12)*(this.settings?.cueAngle??12)/12);
    else if(i.mode==='tip'){
      this.tipClock+=dt;
      this.tipTravel+=holdDistance(this.hold,dt,.12,.35)*(this.settings?.tip??.35)/.35;
      this.pendingTip=[i.x*this.tipTravel,i.z*this.tipTravel];
      if(this.tipClock>=1/30)this.flushFineInput();
    }else{
      const n=Math.hypot(i.x,i.z),speed=this.cb.standing()?(this.settings?.walk??INPUT_TUNING.walk):(this.settings?.aimWalk??INPUT_TUNING.aimWalk);
      // yaw points along +Z, screen-right is (-cos(yaw),0,sin(yaw)).
      const yaw=this.cb.standing()?this.yaw:(this.cb.cueYaw?.()??this.yaw);
      const dx=(Math.sin(yaw)*i.z-Math.cos(yaw)*i.x)/n*speed;
      const dz=(Math.cos(yaw)*i.z+Math.sin(yaw)*i.x)/n*speed;
      if(this.cb.standing())this.cb.move(dx*dt,dz*dt);
      else {this.moveClock+=dt;this.pendingMove=[dx*this.moveClock,dz*this.moveClock];if(this.moveClock>=1/30)this.flushFineInput();}
    }
    this.hold+=dt;
  }
  applyCamera(camera){if(this.ready){camera.rotation.order='YXZ';camera.rotation.set(this.pitch,this.yaw+Math.PI,0,'YXZ');}}
  dispose(){this.endStroke();for(const off of this.disposers)off();navigator.keyboard?.unlock();}
}

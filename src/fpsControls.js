import { roomWalkable } from "./roomLayout.js";
// Input only. This module never derives a shot direction from the camera.
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
// Independent units: head radians/pixel, cue metres/pixel, body metres/second.
export const INPUT_TUNING=Object.freeze({look:.0022*.7,stroke:.0018,walk:1.15,aimWalk:1.15*.30});
export const wrapAngle = a => Math.atan2(Math.sin(a),Math.cos(a));
export function keyCode(e){
  if(e.code)return e.code;
  // Accessibility/virtual keyboards can send trusted events without a scan code.
  if(/^[wasdqerfz]$/i.test(e.key))return `Key${e.key.toUpperCase()}`;
  return ({' ':'Space',Spacebar:'Space',Shift:'ShiftLeft',Control:'ControlLeft',Escape:'Escape'})[e.key] || '';
}
const gameKeys = new Set(["KeyW","KeyA","KeyS","KeyD","KeyQ","KeyE","KeyR","KeyF",
  "ShiftLeft","ShiftRight","Space","Escape","KeyZ"]);
const tapSeconds = 1 / 60;

export function inputIntent(keys, standing = false) {
  const axis = (positive, negative) => Number(keys.has(positive)) - Number(keys.has(negative));
  const x = axis("KeyD", "KeyA"), z = axis("KeyW", "KeyS");
  const shift = keys.has("ShiftLeft") || keys.has("ShiftRight");
  return {
    move: shift && !standing ? [0,0] : [x,z],
    tip: shift && !standing ? [x,z] : [0,0],
    cue: standing ? [0,0] : [axis("KeyE","KeyQ"), axis("KeyR","KeyF")],
  };
}
// Integral of the hold acceleration, so a tap and a held key are independent of FPS.
export function holdDistance(t,dt,slow,fast,ramp=1.2) {
  const integral=s=>slow*s+(fast-slow)*(s<ramp?s*s/(2*ramp):s-ramp/2);
  return integral(t+dt)-integral(t);
}
export function walkStep(p,dx,dz,table,radius=.18) {
  const ex=table.length/2+(table.railEndWidth??table.railWidth)+radius;
  const ez=table.width/2+table.railWidth+radius;
  const valid=(x,z)=>roomWalkable(x,z,radius) && !(Math.abs(x)<ex && Math.abs(z)<ez);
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
    this.axisState={};this.disposers=[];this.controlTime=performance.now();
    const on=(el,name,fn,options)=>{el.addEventListener(name,fn,options);this.disposers.push(()=>el.removeEventListener(name,fn,options));};
    const clear=()=>this.resetInput();
    const resumeButton=menu.querySelector('[data-start]');
    on(document,'pointerlockchange',()=>{
      menu.hidden=this.locked;clear();callbacks.menu?.(!this.locked);
      if(this.locked){canvas.focus();this.ready=true;}
    });
    on(document,'pointerlockerror',()=>{
      menu.hidden=false;
      menu.querySelector('[data-error]').textContent=document.hasFocus()
        ? '마우스 잠금을 시작하지 못했습니다. 계속하기를 다시 눌러 주세요.'
        : '게임 창을 활성화한 뒤 계속하기를 눌러 주세요.';
      resumeButton.focus();
    });
    on(window,'blur',clear);
    on(document,'visibilitychange',()=>{if(document.hidden)clear();});
    on(window,'keydown',e=>{
      this.lastKey={code:e.code,key:e.key,trusted:e.isTrusted};
      const code=keyCode(e);
      if(!this.locked){if(code==='Escape'){menu.hidden=false;callbacks.menu?.(true);}return;}
      if (!gameKeys.has(code) || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (code === "Escape") { document.exitPointerLock(); return; }
      this.keyInput(code, true, e.timeStamp);
    },true);
    on(window,'keyup',e=>{
      const code=keyCode(e);
      if (!this.locked || !gameKeys.has(code)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.keyInput(code,false,e.timeStamp);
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
    resumeButton.onclick=async()=>{
      callbacks.resume?.();
      canvas.focus();
      try {
        const pointer=canvas.requestPointerLock();
        const full=document.fullscreenElement ? Promise.resolve() : document.documentElement.requestFullscreen?.();
        await Promise.all([pointer,full]);
      }catch(error){menu.querySelector('[data-error]').textContent=`게임 시작 실패: ${error.message}`;}
    };
  }
  get locked(){return document.pointerLockElement===this.canvas;}
  resetInput(){
    // Focus/lock transitions cancel queued movement, rather than replaying it
    // when a later keyup arrives in a different pose or menu.
    this.keys.clear();
    this.axisState={};
    this.returning=false;this.controlTime=performance.now();this.endStroke();
  }
  beginStroke(time){if(!this.stroke){this.tickKeys(time);const g=this.cb.begin();if(g){this.returning=false;this.stroke=new ManualStroke(g,time,this.settings?.stroke??INPUT_TUNING.stroke);}}}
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
  keyInput(code, down, time = performance.now()) {
    if (!gameKeys.has(code) || this.keys.has(code) === down) return;
    this.tickKeys(time);
    if (down) this.keys.add(code);
    else this.keys.delete(code);
    if (code === "KeyZ") {
      if (down && !this.stroke && this.cb.canControl()) this.cb.repeat?.();
      return;
    }
    if (down && code === "Space" && !this.stroke) this.cb.toggle();
    this.stepInput(0, down);
    if (!down && !this.stroke && this.cb.canControl()) this.cb.flush?.();
  }
  tickKeys(now = performance.now()) {
    const dt = clamp((now - this.controlTime) / 1000, 0, .05);
    this.controlTime = Math.max(this.controlTime, now);
    this.stepInput(dt, false, now);
  }
  update(_dt, now = performance.now()) {
    if (this.locked) this.tickKeys(now);
    else this.controlTime = now;
  }
  stepInput(dt, edge = false, time = this.controlTime) {
    if (this.stroke) { this.axisState = {}; return; }
    if (this.returning && dt > 0) {
      const a = this.cb.aimView(), k = 1-Math.exp(-dt*12);
      this.yaw += wrapAngle(a.yaw-this.yaw)*k;
      this.pitch += (a.pitch-this.pitch)*k;
      if (Math.abs(wrapAngle(a.yaw-this.yaw))+Math.abs(a.pitch-this.pitch)<.001) this.returning=false;
    }
    if (!this.cb.canControl()) { this.axisState = {}; return; }
    const standing = this.cb.standing();
    const intent = inputIntent(this.keys, standing), settings=this.settings ?? {};
    this.axisState ??= {};
    const travel = (name, value, slow, fast) => {
      const previous = this.axisState[name];
      if (!value) { delete this.axisState[name]; return 0; }
      const changed = previous?.value !== value;
      const state = changed ? {value, hold:0, credited:0} : previous;
      this.axisState[name] = state;
      const advance = edge && changed ? tapSeconds : dt;
      const elapsed = Math.max(0, advance - state.credited);
      state.credited = edge && changed ? tapSeconds : Math.max(0, state.credited - advance);
      const distance = value * holdDistance(state.hold, elapsed, slow, fast);
      state.hold += elapsed;
      return distance;
    };
    const yaw = travel("yaw",intent.cue[0],.012,.20) * (settings.cueYaw??.2)/.2;
    const elevation = travel("angle",intent.cue[1],.6,12) * (settings.cueAngle??12)/12;
    const tipX = travel("tipX",intent.tip[0],.12,.35) * (settings.tip??.35)/.35;
    const tipY = travel("tipY",intent.tip[1],.12,.35) * (settings.tip??.35)/.35;
    const speed = standing ? (settings.walk??INPUT_TUNING.walk) : (settings.aimWalk??INPUT_TUNING.aimWalk);
    const x = travel("moveX",intent.move[0],speed,speed), z = travel("moveZ",intent.move[1],speed,speed);
    const facing = standing ? this.yaw : (this.cb.cueYaw?.()??this.yaw??0);
    const n = Math.max(1,Math.hypot(...intent.move));
    const dx = (Math.sin(facing)*z-Math.cos(facing)*x)/n;
    const dz = (Math.cos(facing)*z+Math.sin(facing)*x)/n;
    if (!(yaw || elevation || tipX || tipY || dx || dz)) return;
    if (this.cb.input) this.cb.input({yaw,elevation,tipX,tipY,dx,dz,edge,time});
    else {
      if (yaw || elevation) this.cb.cue?.(yaw,elevation);
      if (tipX || tipY) this.cb.tip?.(tipX,tipY);
      if (dx || dz) this.cb.move?.(dx,dz);
    }
  }
  applyCamera(camera){if(this.ready){camera.rotation.order='YXZ';camera.rotation.set(this.pitch,this.yaw+Math.PI,0,'YXZ');}}
  dispose(){this.endStroke();for(const off of this.disposers)off();}
}

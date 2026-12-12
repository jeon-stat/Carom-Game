// Presentation only. No camera, posture, shot or physics state is written here.
import { inputIntent, keyCode } from './fpsControls.js';
const defaultNames=['흰 공','노란 공'];
export class GameHud {
  constructor(doc=document){
    this.doc=doc;this.nodes=new Map();this.values=new Map();this.held=new Set();this.pulses=new Map();
    this.lastLook=-Infinity;this.left=false;this.right=false;this.lastResult=null;this.resultUntil=0;this.noticeUntil=0;
    this.rows=[...doc.querySelectorAll('[data-control]')];this.aimRows=[...doc.querySelectorAll('[data-aim-only]')];
    this.disposers=[];const on=(el,name,fn)=>{el.addEventListener(name,fn,true);this.disposers.push(()=>el.removeEventListener(name,fn,true));};
    const guide=this.node('controlGuide');
    on(window,'keydown',e=>{
      if(e.code==='F1'||e.key==='F1'){
        e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)guide.hidden=!guide.hidden;return;
      }
      if(/INPUT|SELECT|TEXTAREA/.test(e.target?.tagName))return;
      const code=keyCode(e);this.held.add(code);
      const shift=this.held.has('ShiftLeft')||this.held.has('ShiftRight');
      const group=/^Key[WASD]$/.test(code)?(shift?'tip':'move')
        :/^Key[QE]$/.test(code)?'yaw':/^Key[RF]$/.test(code)?'angle'
        :code==='Space'?'posture':code==='Escape'?'menu':null;
      if(group)this.pulses.set(group,performance.now()+110);
    });
    on(window,'keyup',e=>this.held.delete(keyCode(e)));
    on(window,'mousemove',e=>{if((e.movementX||e.movementY)&&!this.left)this.lastLook=performance.now();});
    on(window,'mousedown',e=>{if(e.button===0)this.left=true;if(e.button===2){this.right=true;this.pulses.set('return',performance.now()+160);}});
    on(window,'mouseup',e=>{if(e.button===0)this.left=false;if(e.button===2)this.right=false;});
    const clear=()=>{this.held.clear();this.left=this.right=false;this.pulses.clear();};
    on(window,'blur',clear);on(doc,'pointerlockchange',clear);
  }
  node(id){if(!this.nodes.has(id))this.nodes.set(id,this.doc.getElementById(id));return this.nodes.get(id);}
  text(id,value){value=String(value);if(this.values.get(id)!==value){this.values.set(id,value);this.node(id).textContent=value;}}
  attr(node,key,value){value=String(value);if(node.getAttribute(key)!==value)node.setAttribute(key,value);}
  notice(text){this.text('hudNotice',text);this.noticeUntil=performance.now()+4500;}
  clearResult(last) {
    this.lastResult=last;
    this.resultUntil=0;
    this.text('hudResult','');
  }
  update({standing,phase,geometry:g,baseElevation,tip,match,fps,ready,pending,playerNames=defaultNames,mode='local',canRepeat=false},now=performance.now()){
    const observing=standing||phase==='playing',busy=['calculating','backswing','stroke','playing'].includes(phase);
    const keys=fps?.keys||this.held,has=k=>keys.has(k),stroke=!!fps?.stroke;
    const intent=inputIntent(keys,observing);
    const strokeHud=this.node('strokeHud');if(strokeHud.hidden===stroke)strokeHud.hidden=!stroke;
    if(stroke){
      const s=fps.stroke,total=Math.max(.001,s.maxBack+s.maxFollow),percent=v=>`${(Math.max(0,Math.min(1,v))*100).toFixed(2)}%`;
      const contact=percent(s.maxBack/total),position=percent((s.maxBack-s.offset)/total);
      if(this.values.get('strokeContact')!==contact){this.values.set('strokeContact',contact);this.node('strokeContact').style.left=contact;}
      if(this.values.get('strokeCursor')!==position){this.values.set('strokeCursor',position);this.node('strokeCursor').style.left=position;}
      this.text('strokePosition',s.offset>=0?`수구까지 ${(s.offset*100).toFixed(1)} cm`:`팔로우 ${(-s.offset*100).toFixed(1)} cm`);
      this.text('strokeSpeed',s.hit?`타격 ${s.impactSpeed.toFixed(1)} m/s`:`${Math.abs(s.speed).toFixed(1)} m/s`);
      this.text('strokeBack',`후퇴 ${(s.maxBack*100).toFixed(1)} cm`);
      this.text('strokeFront',`전진 ${(s.maxFollow*100).toFixed(1)} cm`);
      this.text('strokeHint',s.contactBlocked?'접촉점 · 조금 더 빠르게 밀어 주세요':
        s.maxBack<.04||s.maxFollow<.025?'공간이 좁습니다 · 놓은 뒤 WASD로 위치 조정':'노란 선: 수구 접촉 · 놓으면 스트로크 종료');
    }
    this.text('hudMove',observing?'이동':'위치 미세 조정');this.text('hudPosture',observing?'조준하기':'일어서기');
    const available=observing?'false':'true';for(const row of this.aimRows)this.attr(row,'data-available',available);
    const active={move:intent.move.some(Boolean)&&!stroke,look:now-this.lastLook<120&&!stroke,
      posture:has('Space'),yaw:!!intent.cue[0]&&!stroke,angle:!!intent.cue[1]&&!stroke,
      tip:intent.tip.some(Boolean)&&!stroke,return:this.right||!!fps?.returning,stroke,menu:has('Escape')};
    for(const row of this.rows){const name=row.dataset.control;this.attr(row,'data-active',!!active[name]||(this.pulses.get(name)||0)>now);}
    const angle=Number.isFinite(g?.elevation)?g.elevation:baseElevation;
    const number=angle.toFixed(2);if(this.values.get('angle')!==number){
      this.values.set('angle',number);this.text('hudAngleNumber',number);
      this.node('hudCueLine').setAttribute('transform',`rotate(${number} 142 116)`);
    }
    this.text('hudAuto',angle>baseElevation+.05?'자동 조절':'');
    this.attr(this.node('spinPad'),'data-cue',match.turn===0?'white':'yellow');
    this.text('hudCueName',match.turn===0?'흰 공':'노란 공');
    const point=`${tip.x.toFixed(4)}/${tip.y.toFixed(4)}`;
    if(this.values.get('point')!==point){this.values.set('point',point);const dot=this.node('spinThumb');dot.style.left=`${50+tip.x*50}%`;dot.style.top=`${50-tip.y*50}%`;}
    this.attr(this.node('spinPad'),'aria-label',`${match.turn===0?'흰 공':'노란 공'} 당점 · 좌우 ${tip.x.toFixed(2)}, 상하 ${tip.y.toFixed(2)}`);
    this.text('scoreWhite',match.scores[0]);this.text('scoreYellow',match.scores[1]);this.text('matchGoal',mode==='practice'?'∞':match.target);
    this.text('whiteName',playerNames[0]);this.text('yellowName',playerNames[1]);
    this.attr(this.node('hudWhite'),'data-active',match.turn===0);this.attr(this.node('hudYellow'),'data-active',match.turn===1);
    this.text('matchTurn',mode==='practice'?'자유 연습 · 같은 수구로 계속':match.winner!==null?`${playerNames[match.winner]} 승리`:`${playerNames[match.turn]} 차례 · 연속 ${match.streak}`);
    if(match.last!==this.lastResult){
      this.lastResult=match.last;this.resultUntil=now+5000;
      const practice=mode==='practice';
      const labels=practice
        ? {score:'득점 +1 · 참고',foul:'빡 −1 · 참고',miss:'무득점 · 계속 연습','off-table':'공 이탈 · 배치 초기화'}
        : {score:'득점 +1 · 연속 공격',foul:'빡 −1 · 턴 전환',miss:'무득점 · 턴 전환','off-table':'공 이탈 · 새 배치 필요'};
      this.text('hudResult',match.last?.cueFoul
        ? (practice?'타격 후 큐 접촉 · 빡 · 계속 연습':'타격 후 큐 접촉 · 빡 −1 · 턴 전환')
        : labels[match.last?.outcome]||'');
    }
    if(now>this.resultUntil)this.text('hudResult','');
    const repeat=this.node('hudRepeat');
    const showRepeat=mode==='practice' && canRepeat && Boolean(match.last) && now<=this.resultUntil;
    if(repeat.hidden===showRepeat) repeat.hidden=!showRepeat;
    if(now>this.noticeUntil){
      this.text('hudNotice',!observing&&!busy&&ready&&!pending&&g?.blocked?'현재 자세로 타격 불가 · Space로 자리를 옮기세요':'');
    }
  }
  dispose(){for(const off of this.disposers)off();}
}

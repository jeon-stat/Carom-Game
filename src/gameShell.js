import {defaultSettings,cleanSettings,players} from './session.js';
const fields=[['look','시선 감도',.0002,.004,.00001,1000,'mrad/px'],['walk','이동 속도',.2,3,.05,1,'m/s'],['aimWalk','조준 이동 속도',.05,1,.005,1,'m/s'],['cueYaw','큐 좌우 속도 (Q/E)',.02,.6,.005,57.2958,'°/s'],['cueAngle','큐 각도 속도 (R/F)',1,30,.5,1,'°/s'],['tip','당점 조절 속도 (Shift+WASD)',.05,1,.01,1,'R/s'],['stroke','스트로크 감도',.0003,.004,.0001,1000,'mm/px'],['volume','사운드 볼륨',0,1,.05,100,'%']];
export class GameShell{
 constructor(menu,callbacks){this.menu=menu;this.cb=callbacks;this.mode='local';this.active=false;this.roster=players();this.screen='main';
  try{this.settings=cleanSettings(JSON.parse(localStorage.getItem('carom-settings-v1')||'{}'));}catch{this.settings={...defaultSettings};}
  menu.className='game-shell';menu.innerHTML=`<div class="shell-layout"><header><span>KOREAN FOUR BALL</span><h1>CAROM</h1><p id="shellSubtitle"></p><h2 id="pauseTitle" tabindex="-1" hidden></h2><p class="pause-mode" hidden></p></header><button data-start hidden>계속하기</button><div id="shellContent"></div><p data-error role="status"></p><footer>몸과 큐를 직접 움직이는 당구</footer></div>`;
  this.content=menu.querySelector('#shellContent');this.start=menu.querySelector('[data-start]');menu.addEventListener('click',e=>{const a=e.target.closest('[data-action]')?.dataset.action;if(a)this.action(a);});
  menu.addEventListener('keydown',event=>{
   if(!this.active || event.key!=='Tab')return;
   const items=[...menu.querySelectorAll('button:not(:disabled),input,select')].filter(el=>el.getClientRects().length);
   const first=items[0],last=items.at(-1),focused=document.activeElement;
   if(event.shiftKey && (focused===first || !items.includes(focused))){event.preventDefault();last?.focus();}
   else if(!event.shiftKey && focused===last){event.preventDefault();first?.focus();}
  });
  this.render('main');
 }
 get paused(){return !this.bypass&&(!this.active||!this.menu.hidden||this.editorOpen);}
 render(screen){this.menu.querySelector('[data-error]').textContent='';this.screen=screen;this.menu.hidden=false;this.start.hidden=screen!=='pause';document.body.classList.toggle('shell-main',!this.active);document.body.classList.add('shell-open');
  const subtitle=this.menu.querySelector('#shellSubtitle');
  subtitle.textContent=({main:'한 수에 집중하는 시간',versus:'대결',local:'로컬 2인 대결',settings:'설정',controls:'조작법'})[screen]??'';
  const title=this.menu.querySelector('#pauseTitle'), mode=this.menu.querySelector('.pause-mode');
  this.menu.toggleAttribute('data-in-game',this.active);
  this.menu.dataset.screen=screen;
  this.menu.setAttribute('role',this.active?'dialog':'region');
  if(this.active){
   this.menu.setAttribute('aria-modal','true');this.menu.setAttribute('aria-labelledby',title.id);
  }else{
   this.menu.removeAttribute('aria-modal');this.menu.removeAttribute('aria-labelledby');
  }
  title.hidden=mode.hidden=!this.active;
  title.textContent=({pause:'일시정지',settings:'설정',controls:'조작법'})[screen]??'';
  mode.textContent=this.mode==='practice'?'자유 연습':'로컬 2인 대결';
  const b=(a,t)=>`<button data-action="${a}">${t}</button>`;
  const back=b(this.active?'pause':'main','돌아가기');
  if(screen==='main')this.content.innerHTML=b('practice','연습')+b('versus','대결')+b('settings','설정')+b('controls','조작법');
  if(screen==='versus')this.content.innerHTML=b('local','로컬 2인 대결')+'<p class="coming">AI 대결 <span>준비 중</span></p><p class="coming">온라인 대결 <span>준비 중</span></p>'+back;
  if(screen==='local'){this.content.innerHTML='<form id="localSetup"><label>흰 공 선수<input name="white" maxlength="24" value="흰 공" required></label><label>노란 공 선수<input name="yellow" maxlength="24" value="노란 공" required></label><label>목표 점수<input name="target" type="number" min="1" max="999" value="10" required></label><button type="submit">경기 시작</button></form>'+b('versus','돌아가기');this.content.querySelector('form').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);this.roster=players([f.get('white'),f.get('yellow')]);this.launch('local',Number(f.get('target')));};}
  if(screen==='pause'){
   const practice=this.mode==='practice';
   this.content.innerHTML=(practice
    ? b('editor','공 배치 편집')+
      '<button data-action="repeat" '+(this.cb.canRepeat()?'':'disabled')+'>이전 샷 배치 복원 <kbd>Z</kbd></button>'+
      b('restart','배치 초기화')
    : b('restart','다시 시작'))+b('settings','설정')+b('controls','조작법')+b('home','메인 메뉴로 돌아가기');
  }
  if(screen==='controls')this.content.innerHTML='<dl><dt>WASD</dt><dd>서서 시선 기준 이동 · 조준 중 큐 기준 이동</dd><dt>마우스 / 우클릭</dt><dd>고개 돌리기 / 큐 방향 보기</dd><dt>Space</dt><dd>조준 · 일어서기</dd><dt>Q / E</dt><dd>큐 좌우</dd><dt>R / F</dt><dd>큐 각도 높이기 / 낮추기</dd><dt>Shift + WASD</dt><dd>당점 상하좌우</dd><dt>좌클릭 유지 + 좌우</dt><dd>왼쪽 후퇴 · 오른쪽 전진과 타격</dd><dt>Z</dt><dd>연습 중 이전 샷 배치 복원</dd><dt>Esc / F1</dt><dd>일시정지 / HUD 조작 가이드</dd></dl>'+back;
  if(screen==='settings'){
   this.content.innerHTML='<div class="shell-settings">'+fields.map(([k,label,min,max,step,scale,unit])=>`<label>${label}<output id="setting-${k}"></output><input aria-label="${label}" data-setting="${k}" type="range" min="${min}" max="${max}" step="${step}" value="${this.settings[k]}"></label>`).join('')+`<label>그래픽 품질<select data-setting="quality" aria-label="그래픽 품질"><option value="high">높음</option><option value="medium">보통</option><option value="low">낮음</option></select></label></div>`+b('defaults','기본값 복원')+back;
   this.content.querySelector('select').value=this.settings.quality;
   const outputs=()=>fields.forEach(([k,l,a,z,s,scale,unit])=>this.content.querySelector('#setting-'+k).textContent=(this.settings[k]*scale).toFixed(k==='volume'?0:k==='aimWalk'?3:2)+' '+unit);outputs();
   this.content.querySelectorAll('[data-setting]').forEach(el=>el.oninput=()=>{this.settings[el.dataset.setting]=el.type==='range'?Number(el.value):el.value;outputs();this.save();});
  }
  if(this.active){
   this.menu.querySelector('.shell-layout').scrollTop=0;
   (screen==='pause'?this.start:title).focus();
  }
 }
 save(){try{localStorage.setItem('carom-settings-v1',JSON.stringify(this.settings));}catch{this.menu.querySelector('[data-error]').textContent='설정을 저장할 수 없습니다. 이번 실행에는 적용됩니다.';}this.cb.settings(this.settings);}
 launch(mode,target=10){this.mode=mode;this.active=true;if(mode==='practice')this.roster=players(['흰 공','연습']);this.cb.launch(mode,target);this.render('pause');if(this.bypass){this.menu.hidden=true;document.body.classList.remove('shell-open');}else void this.start.onclick?.();}
 action(a){if(a==='practice')return this.launch('practice');if(a==='defaults'){this.settings={...defaultSettings};this.save();return this.render('settings');}if(a==='restart'){this.cb.restart();return this.render('pause');}if(a==='repeat'){this.cb.repeat();return this.render('pause');}if(a==='editor'){this.editorOpen=true;this.menu.hidden=true;this.cb.editor();return;}if(a==='home'){this.active=false;this.cb.home();return this.render('main');}this.render(a);}
 lock(open){if(open){if(this.active)this.render('pause');else this.render('main');}else document.body.classList.remove('shell-open');}
}

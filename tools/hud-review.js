// Local review UI: invokes existing posture controls without replacing input,
// camera or physics. Not included in the Pages build.
export function mountHudReview(fps,menu){
  menu.hidden=true;
  const bar=document.createElement('nav');bar.id='hudReview';
  bar.style.cssText='position:fixed;bottom:12px;left:50%;transform:translateX(-50%);z-index:90;display:flex;gap:8px';
  bar.innerHTML='<button>자세 전환 · 검토 전용</button><button>입력 강조 재생</button><button>검토 도구 숨기기</button>';
  document.body.append(bar);
  const buttons=bar.querySelectorAll('button');buttons[0].onclick=()=>fps.cb.toggle();
  buttons[1].onclick=async()=>{
    const names=[['KeyW'],['ShiftLeft','KeyD'],['ControlLeft','KeyW']];
    for(const keys of names){fps.keys=new Set(keys);await new Promise(r=>setTimeout(r,450));fps.keys.clear();}
  };
  buttons[2].onclick=()=>{bar.hidden=true;};
}

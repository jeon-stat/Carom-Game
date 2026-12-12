import * as THREE from "../vendor/three.module.min.js";
import { roomFurniture } from "./roomLayout.js";

export function roomCanvas(width,height,draw) {
  const canvas=document.createElement("canvas");
  canvas.width=width;
  canvas.height=height;
  const c=canvas.getContext("2d");
  draw?.(c,width,height);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  return {c,map};
}

export function floorMaterial(table) {
  const {map}=roomCanvas(768,640,(c,w,h)=>{
    const tile=["#bdb9ad","#c7c2b6","#c2bdb0","#b9b6ab","#cac4b6"];
    c.fillStyle="#a8a59a";
    c.fillRect(0,0,w,h);
    for(let iy=0;iy<10;iy++) for(let ix=0;ix<12;ix++){
      c.fillStyle=tile[(ix*13+iy*17+ix*iy)%tile.length];
      c.fillRect(ix*64+1,iy*64+1,63,63);
      c.fillStyle="#fff4";
      c.fillRect(ix*64+2,iy*64+2,61,1);
    }
    let seed=487;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for(let i=0;i<18000;i++){
      const x=random()*w, y=random()*h, size=.45+random()*1.5;
      c.fillStyle=i%3?"#655a4511":"#fff8ea47";
      c.fillRect(x,y,size,size*.66);
    }
    function shade(x,z,sx,sz,alpha){
      c.save();
      c.translate((x/6+.5)*w,(z/5+.5)*h);
      c.scale(sx*w/6,sz*h/5);
      const g=c.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,`rgba(57,51,44,${alpha})`);
      g.addColorStop(.45,`rgba(57,51,44,${alpha*.76})`);
      g.addColorStop(1,"rgba(57,51,44,0)");
      c.fillStyle=g;
      c.fillRect(-1,-1,2,2);
      c.restore();
    }
    for(const f of Object.values(roomFurniture))
      shade(f.x,f.z,f.w*.72+.13,f.d*.72+.13,.29);
    shade(0,0,table.length*.8,table.width*.96,.30);
    for(const x of [-1.03,1.03]) for(const z of [-.43,.43]) shade(x,z,.35,.32,.31);
    for(const horizontal of [true,false]){
      const g=horizontal?c.createLinearGradient(0,0,w,0):c.createLinearGradient(0,0,0,h);
      g.addColorStop(0,"#53473357");
      g.addColorStop(.10,"#53473300");
      g.addColorStop(.90,"#53473300");
      g.addColorStop(1,"#53473357");
      c.fillStyle=g;c.fillRect(0,0,w,h);
    }
  });
  return new THREE.MeshStandardMaterial({map,roughness:.92});
}

const korean='"Malgun Gothic","Noto Sans KR",sans-serif';
const label = (c,text,x,y,size,color,weight=700)=>{
  c.font=`${weight} ${size}px ${korean}`;
  c.fillStyle=color;c.fillText(text,x,y);
};
function dot(c,x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();
}
export function roomSigns() {
  const cellW=256,cellH=192;
  const {map}=roomCanvas(cellW*3,cellH*2,c=>{
    c.textAlign="center";
    const backgrounds=["#53736b","#f1e5cb","#f6e8d2","#577770","#e9dcc5","#e6cfab"];
    for (let i=0;i<6;i++){
      c.save();
      c.translate(i%3*cellW,Math.floor(i/3)*cellH);
      c.beginPath();c.rect(0,0,cellW,cellH);c.clip();
      c.fillStyle=backgrounds[i];c.fillRect(0,0,cellW,cellH);
      if(i===0){
        for (let j=0;j<4;j++) dot(c,103+j*17,42,5,["#f6efe1","#eac45f","#b86f56","#b86f56"][j]);
        label(c,"동네당구",128,109,57,"#fff3d9",900);
        label(c,"사구  ·  캐롬",128,151,19,"#e1ca9e");
      }else if(i===1){
        label(c,"당구장 이용 안내",128,39,25,"#294a48");
        c.fillStyle="#b58a67";c.fillRect(26,54,204,2);
        for (const [j,line] of ["4구  /  10분","음료는 계산대로","큐는 사용 후 제자리에"].entries())
          label(c,line,128,86+j*30,j===0?23:17,"#455853");
      }else if(i===2){
        label(c,"동네 4구 모임",128,47,28,"#375954",900);
        c.save();c.translate(129,107);c.rotate(-.16);
        c.fillStyle="#7d5741";c.fillRect(-68,-37,136,74);
        c.fillStyle="#447dac";c.fillRect(-61,-30,122,60);
        for (const [x,y,color] of [[27,9,"#f0ca53"],[-8,-7,"#faf0d7"],[-32,15,"#d66b54"],[34,-13,"#d66b54"]])
          dot(c,x,y,5,color);
        c.restore();
        label(c,"오늘도 즐거운 한 게임",128,169,17,"#375954");
      }else if(i===3){
        label(c,"음료",128,101,54,"#f7e9cd",900);
        label(c,"차갑게 준비했어요",128,144,18,"#d9c7a3");
      }else if(i===4){
        c.strokeStyle="#536b64";c.lineWidth=3;
        for(let j=0;j<12;j++){
          const a=j*Math.PI/6;
          c.beginPath();c.moveTo(128+Math.sin(a)*93,96-Math.cos(a)*69);
          c.lineTo(128+Math.sin(a)*105,96-Math.cos(a)*78);c.stroke();
        }
        c.lineCap="round";c.lineWidth=5;
        c.beginPath();c.moveTo(87,68);c.lineTo(128,96);c.lineTo(169,55);c.stroke();
        dot(c,128,96,7,"#b8755c");
      }else{
        label(c,"계산대",128,104,48,"#385650",900);
        label(c,"커피  ·  종이컵",128,151,18,"#6f5748");
      }
      c.restore();
    }
  });
  return {map,cellW,cellH};
}

export function scoreDisplay() {
  const {map,c}=roomCanvas(512,256);
  let previous="";
  let visible;
  const setMatch=(match={scores:[0,0],turn:1,target:10},mode="local",roster=[])=>{
    const names=["흰 공","노란 공"].map((fallback,i)=>roster[i]?.name || fallback);
    const active=match.winner??match.turn;
    const outcome=match.last?.outcome;
    const headline=mode==="practice"?"자유 연습":`4구 대결  ·  목표 ${match.target}`;
    const result=match.winner!=null?"승리":
      ({score:"득점 +1",foul:mode==="practice" && match.last?.cueFoul?"빡 · 연습":"빡 −1",
        miss:"무득점","off-table":"공 이탈"})[outcome]||
      (mode==="practice"?"연습 중":"공격 중");
    const scores=match.scores.map(score=>score>0?String(score).padStart(2,"0"):score===0?"00":`−${-score}`);
    const next={headline,result,names,active,scores,practice:mode==="practice",winner:match.winner};
    const key=JSON.stringify(next);
    if(previous===key)return;
    previous=key;
    visible=next;
    c.fillStyle="#203437";c.fillRect(0,0,512,256);
    c.textAlign="center";
    label(c,headline,256,37,25,"#b5c3a8");
    c.fillStyle="#4e6158";c.fillRect(255,55,2,151);
    for(let i=0;i<2;i++){
      const x=128+i*256,color=i?"#efc364":"#f5ead7";
      if(active===i){
        c.fillStyle="#344e4c";c.fillRect(x-105,56,210,145);
        dot(c,x+85,76,6,color);
      }
      label(c,scores[i],x,143,79,mode==="practice" && active!==i?"#81948b":color);
      c.fillStyle="#b9c6b6";
      c.font=`700 24px ${korean}`;
      c.fillText(names[i],x,184,205);
    }
    label(c,result,256,231,23,outcome==="foul"?"#edac90":"#c5d4b9");
    map.needsUpdate=true;
  };
  setMatch();
  return {material:new THREE.MeshBasicMaterial({map}),setMatch,read:()=>visible};
}

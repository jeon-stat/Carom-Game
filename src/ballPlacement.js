// Table-local metres, X along the long rail; Z down in the overhead editor.
export function practiceOpening(table) {
  return {white:[-.375*table.length,0],red:[-.25*table.length,0],
    red2:[.25*table.length,0],yellow:[.25*table.length,-.08*table.width]};
}
export function dragPosition(id, point, positions, table, radius) {
  const next=point.map((v,i)=>Math.max(-(i?table.width:table.length)/2+radius,
    Math.min((i?table.width:table.length)/2-radius,v)));
  return Object.entries(positions).some(([other,p])=>other!==id&&Math.hypot(next[0]-p[0],next[1]-p[1])<2*radius+.0001)?null:next;
}
export class BallPlacement {
  constructor(canvas,table,radius,onChange){
    this.canvas=canvas;this.table=table;this.radius=radius;this.onChange=onChange;this.positions={};
    canvas.width=1000;canvas.height=Math.round(936*table.width/table.length)+64;
    canvas.addEventListener('pointerdown',e=>{
      if(e.button!==0||this.drag)return;const p=this.point(e),hit=Object.keys(this.positions).sort((a,b)=>this.distance(a,p)-this.distance(b,p))[0];
      if(!hit||this.distance(hit,p)>Math.max(radius*1.7,14/this.scale))return;
      e.preventDefault();this.selected=hit;this.drag={id:hit,pointer:e.pointerId,offset:this.positions[hit].map((v,i)=>v-p[i])};canvas.setPointerCapture(e.pointerId);this.draw();
    });
    canvas.addEventListener('pointermove',e=>{
      if(this.drag?.pointer!==e.pointerId)return;e.preventDefault();
      const p=this.point(e).map((v,i)=>v+this.drag.offset[i]),next=dragPosition(this.drag.id,p,this.positions,table,radius);
      if(next){this.positions[this.drag.id]=next;this.onChange(this.positions);this.draw();}
    });
    const end=e=>{if(this.drag?.pointer===e.pointerId){this.drag=null;if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);}};
    for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,end);
  }
  get scale(){return (this.canvas.width-64)/this.table.length;}
  point(e){const r=this.canvas.getBoundingClientRect(),s=this.scale;return [(e.clientX-r.left)*this.canvas.width/r.width/s-this.table.length/2-32/s,(e.clientY-r.top)*this.canvas.height/r.height/s-this.table.width/2-32/s];}
  distance(id,p){return Math.hypot(...this.positions[id].map((v,i)=>v-p[i]));}
  set(positions){this.drag=null;this.positions=structuredClone(positions);this.draw();}
  draw(){
    const c=this.canvas.getContext('2d'),s=this.scale,w=this.table.length*s,h=this.table.width*s;
    c.clearRect(0,0,this.canvas.width,this.canvas.height);c.fillStyle='#45372d';c.fillRect(0,0,this.canvas.width,this.canvas.height);
    c.fillStyle='#1585b3';c.fillRect(26,26,w+12,h+12);c.fillStyle='#086b98';c.fillRect(32,32,w,h);
    c.fillStyle='#f4edd9';for(let i=0;i<=8;i++)for(const y of [15,h+49]){c.beginPath();c.arc(32+w*i/8,y,3,0,Math.PI*2);c.fill();}
    for(const [id,p]of Object.entries(this.positions)){
      const x=32+(p[0]+this.table.length/2)*s,y=32+(p[1]+this.table.width/2)*s,r=this.radius*s;
      c.shadowColor='#0009';c.shadowBlur=6;c.shadowOffsetY=3;c.beginPath();c.arc(x,y,r,0,Math.PI*2);
      c.fillStyle=id==='white'?'#fff9e9':id==='yellow'?'#f3c52f':'#d52a30';c.fill();c.shadowBlur=0;c.shadowOffsetY=0;
      if(id===this.selected){c.strokeStyle='#fff';c.lineWidth=2;c.beginPath();c.arc(x,y,r+5,0,Math.PI*2);c.stroke();}
      c.fillStyle='#ffffff88';c.beginPath();c.arc(x-r*.3,y-r*.3,r*.24,0,Math.PI*2);c.fill();
    }
  }
}

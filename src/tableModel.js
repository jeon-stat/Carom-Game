import * as THREE from '../vendor/three.module.min.js';
import {cushionSection,railEndWidth,railTop,tableMarkers} from './tableGeometry.js';

// One closed rectangular sweep: adjacent cushions meet at the same miter
// vertices. No overlapping extruded end caps, corner holes or protruding bars.
export function rectangularSweep(length,width,section,material,cornerRadius=0,endInset=0){
  const vertices=[],uv=[],indices=[],n=20;
  for(const [d,y] of section){
    const a=length/2+d-endInset*Math.max(0,(d-.05)/.088),b=width/2+d;
    const r=Math.min(cornerRadius*Math.max(0,(d-.05)/.088),d*.8);
    for(let c=0;c<4;c++)for(let j=0;j<5;j++){
      const angle=Math.PI+c*Math.PI/2+j*Math.PI/8;
      // Four counterclockwise corners in the horizontal x/z plane.
      const q=[[-a+r,-b+r],[a-r,-b+r],[a-r,b-r],[-a+r,b-r]][c];
      vertices.push(q[0]+r*Math.cos(angle),y,q[1]+r*Math.sin(angle));
      uv.push((c*5+j)/n*2*(length+width)/length,(d+y)/width);
    }
  }
  // Use a consistent ring winding; double sided is unnecessary.
  for(let s=0;s<section.length;s++)for(let j=0;j<n;j++){
    const a=s*n+j,b=s*n+(j+1)%n,c=((s+1)%section.length)*n+j,e=((s+1)%section.length)*n+(j+1)%n;
    indices.push(a,c,b,b,c,e);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);
  // Rectangular profile loops have inward winding; renderer and shadow both
  // use the corrected outward triangles.
  const idx=g.index.array;for(let i=0;i<idx.length;i+=3){const v=idx[i+1];idx[i+1]=idx[i+2];idx[i+2]=v;}g.computeVertexNormals();
  const mesh=new THREE.Mesh(g,material);mesh.castShadow=mesh.receiveShadow=true;return mesh;
}
export function buildTableModel(world,profile,m){
  const t=profile.table,l=t.length,w=t.width,r=t.railWidth,h=railTop(t),end=r-railEndWidth(t);
  const add=mesh=>{world.add(mesh);return mesh;};
  const box=(x,y,z,mat,px,py,pz)=>{const b=add(new THREE.Mesh(new THREE.BoxGeometry(x,y,z),mat));b.position.set(px,py,pz);b.castShadow=b.receiveShadow=true;return b;};
  // 50mm stone and cloth edge are hidden under the continuous cushion ring.
  box(l+.10,.05,w+.10,m.frame,0,-.026,0);
  const cloth=add(new THREE.Mesh(new THREE.PlaneGeometry(l,w),m.cloth));cloth.rotation.x=-Math.PI/2;cloth.receiveShadow=true;
  add(rectangularSweep(l,w,cushionSection(t),m.cushion));
  const wood=[[.05,.003],[.05,h],[r-.004,h],[r,h-.004],[r,-.032],[.05,-.032]];
  add(rectangularSweep(l,w,wood,m.wood,.012,end));
  // Restrained seams mark the real miter joints without splitting the surfaces.
  const seam=[];for(const sx of [-1,1])for(const sz of [-1,1])seam.push(sx*(l/2+.05),h+.0001,sz*(w/2+.05),sx*(l/2+railEndWidth(t)-.009),h+.0001,sz*(w/2+r-.009));
  const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.Float32BufferAttribute(seam,3));add(new THREE.LineSegments(sg,new THREE.LineBasicMaterial({color:0x241a13,transparent:true,opacity:.55})));
  // Apron and inset cabinet follow the same outside footprint, below the rail.
  add(rectangularSweep(l,w,[[r-.003,-.032],[r-.003,-.17],[r-.018,-.185],[.055,-.185],[.055,-.032]],m.frame,.018,end));
  add(rectangularSweep(l,w,[[r-.004,-.055],[r-.004,-.059],[r-.008,-.059],[r-.008,-.055]],m.metal,.016,end));
  box(l-.08,.09,w-.08,m.frame,0,-.215,0);
  for(const x of [-l*.32,l*.32])for(const z of [-w*.31,w*.31]){
    const leg=new THREE.Mesh(new THREE.CylinderGeometry(.065,.085,t.height-.28,8),m.frame);leg.position.set(x,(-t.height-.28)/2,z);leg.castShadow=leg.receiveShadow=true;add(leg);
    const foot=new THREE.Mesh(new THREE.CylinderGeometry(.092,.096,.025,24),m.metal);foot.position.set(x,-t.height+.0125,z);add(foot);
  }
  const pointMat=new THREE.MeshStandardMaterial({color:0xe6dfc9,roughness:.3,metalness:.08});
  const pointGeo=new THREE.CylinderGeometry(.0045,.0045,.0005,16);
  for(const p of tableMarkers(t)){const dot=new THREE.Mesh(pointGeo,pointMat);dot.position.set(p.x,p.y,p.z);add(dot);}
  return world;
}

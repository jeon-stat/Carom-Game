import * as THREE from "../vendor/three.module.min.js";
import { mergeGeometries } from "../vendor/addons/BufferGeometryUtils.js";
import { roomFurniture } from "./roomLayout.js";
import { floorMaterial, roomSigns, scoreDisplay } from "./roomSurfaces.js";

const color = {
  cream:0xede2cc, ivory:0xe9e2cc, putty:0xbcb7a6, slate:0x5a6864,
  sage:0x91ada0, mint:0xa9c2ab, jade:0x4f7671, deep:0x354e4d,
  oak:0xb68356, honey:0xd2a47a, walnut:0x855e46,
  clay:0xc18163, rust:0xa7634a, gold:0xcaa16a,
  paper:0xefe6d2, sky:0x9ebfc1, glass:0x587d7f, black:0x303e3c,
};

// 6 face quads, 12 bevel strips and 8 corner triangles. Interpolated
// normals soften the edges while keeping the low-poly silhouette.
function softBox(w,h,d,radius) {
  const r=Math.min(radius,w*.49,h*.49,d*.49);
  if (r<=0) return new THREE.BoxGeometry(w,h,d);
  const half=[w/2,h/2,d/2], core=half.map(a=>a-r);
  const position=[],normal=[],uv=[],indices=[];
  function point(signs,axis){
    const n=[0,0,0];
    n[axis]=signs[axis];
    return {p:core.map((a,i)=>a*signs[i]+n[i]*r),n};
  }
  function face(points){
    const [a,b,c]=points.map(p=>new THREE.Vector3(...p.p));
    const outward=new THREE.Vector3(...points[0].n);
    if(b.sub(a).cross(c.sub(a)).dot(outward)<0)points.reverse();
    const base=position.length/3;
    for(const v of points){position.push(...v.p);normal.push(...v.n);uv.push(0,0);}
    indices.push(base,base+1,base+2);
    if(points.length===4)indices.push(base,base+2,base+3);
  }
  const signs=(i,a,j,b,k,c)=>{const s=[];s[i]=a;s[j]=b;s[k]=c;return s;};
  for(let i=0;i<3;i++){
    const j=(i+1)%3,k=(i+2)%3;
    for(const a of [-1,1]){
      face([[-1,-1],[1,-1],[1,1],[-1,1]].map(([b,c])=>point(signs(i,a,j,b,k,c),i)));
      for(const b of [-1,1]){
        const s1=signs(i,a,j,b,k,-1),s2=signs(i,a,j,b,k,1);
        face([point(s1,i),point(s1,j),point(s2,j),point(s2,i)]);
      }
    }
  }
  for(const a of [-1,1])for(const b of [-1,1])for(const c of [-1,1])
    face([0,1,2].map(i=>point([a,b,c],i)));
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(position,3));
  g.setAttribute("normal",new THREE.Float32BufferAttribute(normal,3));
  g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  return g;
}

export function buildBilliardRoom(scene, floorY, table) {
  const root=new THREE.Group();
  root.name="동네당구";
  root.position.y=floorY;
  scene.add(root);
  const models=new THREE.Group();
  const sections={
    plaster:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.94}),
    wood:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.70}),
    vinyl:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.58}),
    enamel:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.43,metalness:.12}),
    light:new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}),
    window:new THREE.MeshBasicMaterial({vertexColors:true}),
    ceiling:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.98,emissive:0x738579,emissiveIntensity:.23}),
    leaf:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.84,side:THREE.DoubleSide}),
  };
  const signs=roomSigns(), score=scoreDisplay();
  sections.sign=new THREE.MeshBasicMaterial({map:signs.map});
  const artwork=new THREE.Group();
  root.add(artwork);
  function group(x=0,y=0,z=0,yaw=0){
    const g=new THREE.Group();
    g.position.set(x,y,z);g.rotation.y=yaw;
    models.add(g);
    return g;
  }
  function solid(parent,geometry,shade,finish,x,y,z){
    const mesh=new THREE.Mesh(geometry,sections[finish]);
    mesh.position.set(x,y,z);mesh.userData.shade=shade;
    parent.add(mesh);
    return mesh;
  }
  function box(g,x,y,z,w,h,d,shade,r=0,finish="plaster"){
    return solid(g,softBox(w,h,d,r),shade,finish,x,y,z);
  }
  function cyl(g,x,y,z,r1,r2,h,shade,finish="enamel",sides=12){
    return solid(g,new THREE.CylinderGeometry(r1,r2,h,sides),shade,finish,x,y,z);
  }
  function rod(g,a,b,r1,r2,shade,finish="enamel",sides=8){
    const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b);
    const axis=end.clone().sub(start),middle=start.addScaledVector(axis,.5);
    const m=cyl(g,...middle,r1,r2,axis.length(),shade,finish,sides);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
    return m;
  }
  function print(g,x,y,z,w,h,index,frame=color.walnut){
    box(g,x,y,z,w+.036,h+.036,.037,frame,.013,"wood");
    const plane=new THREE.PlaneGeometry(w,h);
    const uv=plane.attributes.uv;
    for(let i=0;i<uv.count;i++)
      uv.setXY(i,(index%3+(3+uv.getX(i)*250)/256)/3,
        (1-Math.floor(index/3)+(3+uv.getY(i)*186)/192)/2);
    solid(g,plane,null,"sign",x,y,z+.020);
  }

  const floor=new THREE.Mesh(new THREE.PlaneGeometry(6,5),floorMaterial(table));
  floor.rotation.x=-Math.PI/2;
  root.add(floor);
  const ceiling=group();
  box(ceiling,0,2.92,0,6.1,.10,5.1,color.putty,0,"ceiling");
  const north=group(0,0,-2.46),south=group(0,0,2.46,Math.PI);
  const east=group(2.96,0,0,-Math.PI/2),west=group(-2.96,0,0,Math.PI/2);
  for(const [wall,length] of [[north,6],[south,6],[west,5],[east,5]]){
    box(wall,0,1.46,-.045,length,2.92,.09,color.cream);
    box(wall,0,.43,.014,length-.05,.86,.038,color.sage);
    box(wall,0,.075,.04,length-.06,.15,.052,color.deep,.005,"wood");
    box(wall,0,.88,.035,length-.06,.065,.060,color.honey,.012,"wood");
    box(wall,0,2.73,.13,length-.06,.18,.32,color.ivory,.02);
    box(wall,0,2.65,.248,length-.06,.031,.081,color.slate,.007);
    for(let x=-length/2+.5;x<length/2-.30;x+=.50)
      box(wall,x,.49,.036,.009,.63,.013,color.jade);
    for(let x=-length/2+.48;x<length/2-.20;x+=1.02){
      cyl(wall,x,2.637,.14,.055,.055,.020,color.slate);
      cyl(wall,x,2.622,.14,.042,.042,.016,0xffedcd,"light");
    }
  }
  for(const x of [-2.94,2.94]) for (const z of [-2.43,2.43]) {
    box(ceiling,x,1.82,z,.14,2.19,.14,color.ivory,.012);
    box(ceiling,x,.43,z,.14,.86,.14,color.jade,.009);
  }
  // A suspended rectangular light with a recessed reflector and separate tubes.
  // Leave clearance for the cue butt during a near-vertical backswing.
  const fixtureLift=.20;
  const fixture=group(0,fixtureLift,0);
  box(fixture,0,2.31,0,3.01,.089,1.29,color.deep,.030,"enamel");
  box(fixture,0,2.252,0,2.96,.053,1.25,color.oak,.018,"wood");
  box(fixture,0,2.222,0,2.85,.025,1.135,color.ivory,.015,"enamel");
  for(const z of [-.39,0,.39])
    box(fixture,0,2.203,z,2.69,.028,.17,0xfff2d6,.013,"light");
  for(const x of [-1.19,1.19]) for(const z of [-.45,.45]){
    rod(fixture,[x,2.35,z],[x,2.87-fixtureLift,z],.009,.009,color.slate);
    box(fixture,x,2.859-fixtureLift,z,.085,.025,.085,color.putty,.008,"enamel");
  }
  // Ceiling cassette with recessed slots and louvres.
  box(ceiling,-1.92,2.866,.54,.64,.072,.64,color.ivory,.025,"enamel");
  box(ceiling,-1.92,2.826,.54,.47,.014,.47,color.slate,.018,"enamel");
  for(let j=0;j<8;j++) box(ceiling,-1.92,2.812,.36+j*.05,.42,.014,.026,color.putty);

  // Long back wall: the club sign and working score panel are visible from play.
  print(north,-1.55,1.98,.053,1.39,.71,0,color.honey);
  print(north,-2.54,1.51,.052,.46,.60,2);
  box(north,.82,1.75,.059,.94,.52,.072,color.deep,.038,"enamel");
  const screen=new THREE.Mesh(new THREE.PlaneGeometry(.85,.435),score.material);
  screen.position.set(.82,1.75,-2.36);
  artwork.add(screen);
  box(north,1.20,1.516,.10,.048,.012,.009,color.gold,.002,"light");
  box(north,.82,1.38,.04,.019,.25,.025,color.deep,0,"enamel");
  // Backed rack with individual staggered shafts, wraps, and brass ferrules.
  box(north,2.18,1.04,.034,.86,1.55,.05,color.deep,.020,"wood");
  for(const y of [.32,1.69]) box(north,2.18,y,.12,.91,.085,.161,color.oak,.019,"wood");
  const gripColors=[color.walnut,color.jade,color.rust,color.black,color.walnut,color.deep];
  for(let i=0;i<6;i++){
    const x=1.86+i*.126,z=.118+i%2*.022,top=1.66+i%3*.019;
    rod(north,[x,.36,z],[x+.018,top,z],.007,.017,color.honey,"wood");
    rod(north,[x,.38,z],[x+.007,.76,z],.013,.018,gripColors[i],"vinyl");
    cyl(north,x+.018,top,.001+z,.007,.007,.027,color.ivory);
  }
  for(const x of [1.84,2.29]) box(north,x,.376,.190,.032,.026,.037,0x668ca3,.004);
  print(north,1.89,2.26,.055,.42,.30,4,color.deep);

  // Soft furniture: the cases, seats and backs are separately upholstered.
  const sofa=roomFurniture.sofa;
  const lounge=group(sofa.x,0,sofa.z);
  for(const x of [-.70,.70]) for(const z of [-.22,.23])
    rod(lounge,[x*1.05,.025,z*1.15],[x,.20,z],.028,.022,color.walnut,"wood");
  box(lounge,0,.23,.00,1.66,.23,.59,color.deep,.066,"vinyl");
  box(lounge,0,.56,-.257,1.62,.49,.144,color.jade,.064,"vinyl").rotation.x=-.07;
  for(const x of [-.372,.372]){
    box(lounge,x,.365,.032,.727,.15,.51,color.sage,.072,"vinyl");
    box(lounge,x,.60,-.198,.722,.385,.17,color.sage,.063,"vinyl").rotation.x=-.11;
    box(lounge,x,.335,.288,.57,.015,.013,color.jade,.005,"vinyl");
  }
  for(const x of [-.792,.792]) box(lounge,x,.42,.02,.136,.30,.60,color.jade,.066,"vinyl");
  const pillow=box(lounge,-.49,.56,-.064,.235,.226,.118,color.clay,.057,"vinyl");
  pillow.rotation.set(-.30,.14,-.17);
  const side=roomFurniture.sideTable, stand=group(side.x,0,side.z);
  cyl(stand,0,.043,0,.165,.184,.069,color.deep);
  cyl(stand,0,.274,0,.028,.039,.47,color.slate);
  box(stand,0,.53,0,.46,.062,.44,color.honey,.029,"wood");
  box(stand,-.073,.572,.060,.14,.018,.097,color.slate,.008,"enamel");
  box(stand,-.073,.585,.060,.048,.006,.043,color.sky,.003,"enamel");
  cup(stand,.105,.565,-.052,color.paper,.058);
  box(stand,.01,.578,-.135,.027,.019,.027,0x688a9c,.004);
  // Narrow bench under the frosted side windows.
  const bench=roomFurniture.bench,seat=group(bench.x,0,bench.z,Math.PI/2);
  for(const x of [-.61,.61]) for(const z of [-.18,.18])
    rod(seat,[x*1.06,.018,z*1.16],[x,.39,z],.031,.023,color.walnut,"wood");
  box(seat,0,.425,0,1.49,.101,.53,color.oak,.039,"wood");
  for(const x of [-.38,.38]) box(seat,x,.50,.002,.714,.103,.49,color.jade,.047,"vinyl");

  function windowUnit(wall,x,y,w,h){
    box(wall,x,y,.026,w,h,.065,color.walnut,.021,"wood");
    box(wall,x,y,.062,w-.086,h-.086,.021,0x9ab9b3,.014,"window");
    box(wall,x,y-.08,.076,w-.096,h*.36,.012,0xbed2c4,.012,"window");
    box(wall,x,y+.07,.075,w-.096,.026,.014,color.ivory,.004);
    for(const dx of [-w*.28,w*.22]){
      const sheen=box(wall,x+dx,y+.205,.076,.039,h*.325,.005,0xb6cbc3,0,"window");
      sheen.rotation.z=-.38;
    }
    box(wall,x,y,.082,.027,h-.054,.026,color.honey,.006,"wood");
    box(wall,x,y-h/2+.014,.105,w+.04,.051,.21,color.honey,.011,"wood");
  }
  windowUnit(south,.52,1.82,2.12,1.04);
  windowUnit(west,1.02,1.84,1.57,1.03);
  print(west,-.64,1.71,.061,.53,.68,2);
  print(west,-1.44,1.57,.061,.45,.57,1,color.deep);

  // Entry door with recessed glazing, crash strip, handle and small bell.
  const door=-2.07;
  box(south,door,1.135,.044,1.01,2.27,.086,color.walnut,.026,"wood");
  box(south,door,1.11,.092,.892,2.16,.043,color.jade,.017,"enamel");
  box(south,door,1.51,.122,.756,1.11,.018,color.glass,.024,"window");
  box(south,door,1.56,.135,.737,.65,.010,color.sky,.019,"window");
  box(south,door,1.425,.146,.737,.107,.010,color.ivory,.008);
  box(south,door+.327,1.07,.162,.034,.25,.045,color.gold,.012,"enamel");
  box(south,door,2.40,.074,.33,.105,.069,color.jade,.019,"enamel");
  box(south,door,2.398,.116,.245,.035,.008,0xdcdfb4,.006,"light");
  box(south,door,.012,.46,1.08,.019,.80,color.slate,.008,"vinyl");
  for(let i=0;i<6;i++) box(south,door,.024,.16+i*.109,1.025,.004,.014,color.jade);

  // Counter and fridge are built in local coordinates facing the playing area.
  const counter=roomFurniture.counter,bar=group(counter.x,0,counter.z,-Math.PI/2);
  box(bar,0,.45,0,1.43,.88,.56,color.jade,.044,"wood");
  box(bar,0,.067,.016,1.34,.13,.50,color.deep,.023,"wood");
  for(const x of [-.465,0,.465]){
    box(bar,x,.467,.278,.426,.66,.028,color.sage,.018,"wood");
    box(bar,x,.701,.298,.13,.022,.019,color.gold,.008,"enamel");
  }
  box(bar,0,.915,.010,1.47,.078,.592,color.honey,.028,"wood");
  const till=group(counter.x,0,counter.z-.38,-Math.PI/2);
  box(till,0,.968,.019,.254,.034,.22,color.slate,.009,"enamel");
  rod(till,[0,.975,-.028],[0,1.087,-.03],.024,.038,color.black);
  box(till,0,1.14,-.034,.253,.146,.040,color.deep,.016,"enamel").rotation.x=-.17;
  box(till,0,1.14,-.012,.211,.100,.012,color.sky,.009,"enamel").rotation.x=-.17;
  box(bar,-.21,1.011,.063,.176,.077,.115,color.rust,.015,"enamel");
  for(let i=0;i<5;i++){
    const pack=box(bar,-.272+i*.027,1.072,.064,.020,.084,.056,i%2?color.gold:color.paper,.003);
    pack.rotation.z=(i-2)*.11;
  }
  for(let j=0;j<4;j++) cup(bar,-.52,.957+j*.017,.066,color.paper,.070);
  cyl(bar,.53,.990,.006,.106,.106,.062,color.black,"enamel");
  cyl(bar,.53,1.112,.006,.090,.104,.21,color.ivory,"enamel");
  cyl(bar,.53,1.231,.006,.089,.096,.031,color.slate);
  rod(bar,[.625,1.074,.006],[.654,1.19,.006],.014,.015,color.slate);
  rod(bar,[.616,1.190,.006],[.654,1.19,.006],.014,.015,color.slate);
  rod(bar,[.625,1.074,.006],[.614,1.074,.006],.014,.015,color.slate);
  rod(bar,[.458,1.158,.052],[.403,1.202,.079],.019,.032,color.ivory);
  print(east,-.52,1.57,.075,.69,.43,5,color.honey);
  print(east,.50,1.49,.075,.48,.58,1,color.walnut);

  function cup(g,x,y,z,shade,h){
    cyl(g,x,y+h/2,z,.032,.024,h,shade,"plaster",12);
    cyl(g,x,y+h+.002,z,.034,.034,.010,color.ivory,"plaster",12);
    cyl(g,x,y+h+.007,z,.026,.026,.002,0xb9a58c,"plaster",10);
  }
  const cooler=roomFurniture.cooler,fridge=group(cooler.x,0,cooler.z,-Math.PI/2);
  box(fridge,0,.88,0,.677,1.76,.56,color.deep,.064,"enamel");
  box(fridge,0,.19,.285,.625,.26,.042,color.jade,.019,"enamel");
  box(fridge,0,.962,.274,.58,1.218,.020,0x334a4c,.013,"enamel");
  for(let j=0;j<5;j++) box(fridge,0,.116+j*.023,.308,.43,.010,.012,color.deep,.003);
  for(let row=0;row<3;row++){
    const sy=.43+row*.385;
    box(fridge,0,sy,.311,.53,.035,.055,color.ivory,.007,"enamel");
    const drinks=[color.mint,color.gold,color.clay,color.paper,color.jade];
    for(let j=0;j<5;j++){
      const x=-.203+j*.10,y=sy+.025, height=.117+(row+j)%3*.026;
      cyl(fridge,x,y+height/2,.315,.036,.037,height,drinks[(j+row)%5],"enamel",10);
      cyl(fridge,x,y+height*.54,.316,.037,.037,.040,j%2?color.ivory:color.deep,"enamel",10);
      cyl(fridge,x,y+height+.005,.315,.031,.032,.012,color.putty,"enamel",10);
    }
  }
  for(const x of [-.297,.297]) box(fridge,x,.957,.351,.036,1.25,.043,color.jade,.012,"enamel");
  box(fridge,.255,.986,.39,.022,.34,.035,color.ivory,.009,"enamel");
  print(fridge,0,1.64,.337,.535,.187,3,color.deep);

  // The plant's folded leaves have a central ridge and individual silhouettes.
  const plant=roomFurniture.plant, greens=group(plant.x,0,plant.z);
  cyl(greens,0,.145,0,.189,.136,.29,color.clay,"plaster",14);
  cyl(greens,0,.282,0,.202,.198,.045,color.rust,"plaster",14);
  cyl(greens,0,.302,0,.175,.174,.012,color.walnut,"plaster",12);
  for(let i=0;i<8;i++){
    const a=i*2.399,reach=.22+i%3*.067,y=.44+(i*3%7)*.057;
    const x=Math.cos(a)*reach,z=Math.sin(a)*reach;
    rod(greens,[0,.29,0],[x*.64,y,z*.64],.007,.010,color.jade,"plaster",5);
    const sx=Math.sin(a)*.08,sz=-Math.cos(a)*.08;
    const pos=[x*.38,y-.05,z*.38,
      x*.72+sx,y+.082,z*.72+sz,x*.77,y+.135,z*.77,
      x*1.30,y+.090,z*1.30,x*.72-sx,y+.082,z*.72-sz];
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute("uv",new THREE.Float32BufferAttribute(new Float32Array(10),2));
    g.setIndex([0,1,2,1,3,2,0,2,4,2,3,4]);
    g.computeVertexNormals();
    // Two slightly different greens across the cluster give a folded silhouette.
    solid(greens,g,i%2?0x7c9d70:0x527d5d,"leaf",0,0,0);
  }
  // Batch by surface finish. Position, normal and UV formats are consistent;
  // vertex colour preserves the palette without paying a draw call per prop.
  models.updateMatrixWorld(true);
  const batches=new Map();
  models.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const g=mesh.geometry.applyMatrix4(mesh.matrixWorld);
    if(mesh.userData.shade!==null){
      const shade=new THREE.Color(mesh.userData.shade);
      const data=new Float32Array(g.attributes.position.count*3);
      for(let i=0;i<data.length;i+=3){data[i]=shade.r;data[i+1]=shade.g;data[i+2]=shade.b;}
      g.setAttribute("color",new THREE.BufferAttribute(data,3));
    }
    if(!batches.has(mesh.material))batches.set(mesh.material,[]);
    batches.get(mesh.material).push(g);
  });
  for(const [material,list] of batches){
    const mesh=new THREE.Mesh(mergeGeometries(list),material);
    root.add(mesh);
    for(const geometry of list) geometry.dispose();
  }
  return {setMatch:score.setMatch,readScore:score.read};
}

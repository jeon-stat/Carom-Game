// Reproducible real placements, never switches that bypass the geometry solver.
// [x,z] in metres; direction yaw in radians, elevation in degrees.
export const presets = [
  { id: "center", name: "01 중앙 수구", white: [0, 0], yaw: 0 },
  { id: "long-rail", name: "02 장쿠션 밀착", white: [-0.3, -0.67925], yaw: 0 },
  {
    id: "short-rail",
    name: "03 단쿠션 밀착",
    white: [-1.38925, 0],
    yaw: Math.PI / 2,
  },
  {
    id: "corner",
    name: "04 코너",
    white: [-1.38925, -0.67925],
    yaw: Math.PI / 4,
  },
  {
    id: "behind",
    name: "05 수구 뒤 장애물",
    white: [0, -0.3],
    red: [0, -0.364],
    yaw: 0,
    elevation: 32,
  },
  {
    id: "ahead",
    name: "06 수구 앞 근접구",
    white: [0, -0.35],
    red: [0, -0.2875],
    yaw: 0,
  },
  {
    id: "side",
    name: "07 수구 옆 공",
    white: [0, -0.35],
    red: [0.066, -0.35],
    yaw: 0,
  },
  {
    id: "cluster",
    name: "08 밀집 배치",
    white: [0, -0.35],
    red: [0, -0.415],
    red2: [0.062, -0.39],
    yellow: [-0.065, -0.39],
    yaw: 0,
  },
  {
    id: "handed",
    name: "09 오른손 불가 · 왼손 가능",
    white: [0, -0.35],
    red: [0.04, -0.43],
    yaw: 0,
    elevation: 45,
  },
  {
    id: "unreachable",
    name: "10 단쿠션 깊은 도달",
    white: [0, 0],
    yaw: Math.PI / 2,
  },
  {
    id: "rail-bridge",
    name: "11 쿠션 브리지",
    white: [-0.2, -0.64],
    yaw: 0,
    elevation: 8,
  },
  {
    id: "high-bridge",
    name: "12 높은 브리지",
    white: [0, -0.35],
    red: [0, -0.47],
    yaw: 0,
    elevation: 24,
  },
  {
    id: "short-stroke",
    name: "13 제한된 백스윙",
    white: [0, -0.3],
    yaw: 0,
    elevation: 65,
  },
  {
    id: "legal-close",
    name: "14 얇은 근접구",
    white: [0, -0.35],
    red: [0, -0.2875],
    yaw: 0.95,
  },
  {
    id: "double-hit",
    name: "15 니꾸 위험",
    white: [0, -0.35],
    red: [0, -0.2835],
    yaw: 0,
    tip: [0, -0.1],
  },
  {
    id: "spectate",
    name: "16 타격 후 관전",
    white: [-0.72, -0.18],
    red: [0.32, 0.12],
    yaw: Math.atan2(1.04, 0.3),
  },
  {
    id: "swerve",
    name: "17 낮은 스워브",
    white: [0, -0.3],
    yaw: 0,
    elevation: 10,
    tip: [0.5, -0.25],
  },
  {
    id: "masse",
    name: "18 높은 맛세이",
    white: [0, -0.35],
    yaw: 0,
    elevation: 70,
    tip: [0.52, -0.2],
  },
  {
    id: "around",
    name: "19 장애물 우회 연습",
    white: [0, -0.35],
    red: [0, 0.02],
    yaw: 0,
    elevation: 65,
    tip: [0.52, -0.2],
  },
  {
    id: "bridge-change",
    name: "20 각도와 브리지 전환",
    white: [0, -0.35],
    yaw: 0,
    elevation: 60,
    tip: [0.35, 0],
  },
];
export function presetPositions(preset, profile = null) {
  const defaults = {
    white: [-0.72, -0.18],
    red: [0.62, 0.3],
    red2: [1.05, 0.45],
    yellow: [-0.85, 0.4],
  };
  const positions=Object.fromEntries(Object.entries(defaults).map(([id,pos])=>[id,[...(preset[id] || pos)]]));
  if(!profile || profile.table.length===2.84)return positions;
  // Port the old metre-valued developer fixtures to the smaller equipment.
  // Preserve each near-rail gap; ordinary spacing is not globally compressed.
  const R=profile.ball.radius,limits=[profile.table.length/2-R,profile.table.width/2-R];
  for(const p of Object.values(positions))for(let a=0;a<2;a++){
    const oldLimit=(a===0?2.84:1.42)/2-.03075;
    if(Math.abs(p[a])>limits[a]-.12){const gap=Math.max(0,oldLimit-Math.abs(p[a]));p[a]=Math.sign(p[a])*(limits[a]-gap);}
    p[a]=Math.max(-limits[a],Math.min(limits[a],p[a]));
  }
  // Larger 65.5mm balls need their authored small gaps preserved too.
  // Only test layouts are adapted here; user placements remain strict/unchanged.
  const ids=Object.keys(positions);
  for(let pass=0;pass<8;pass++)for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
    const a=positions[ids[i]],b=positions[ids[j]],dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz),minimum=2*R+.001;
    if(d<minimum){const ux=d>1e-9?dx/d:1,uz=d>1e-9?dz/d:0;b[0]=Math.max(-limits[0],Math.min(limits[0],a[0]+ux*minimum));b[1]=Math.max(-limits[1],Math.min(limits[1],a[1]+uz*minimum));}
  }
  return positions;
}
